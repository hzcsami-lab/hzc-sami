import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import type {
  AuditLogRecord,
  AvatarDecorationId,
  ChannelPermission,
  ChannelRecord,
  DmThreadRecord,
  FriendshipRecord,
  MessageRecord,
  MessageReplyRef,
  OwnerServerSummary,
  PlatformRole,
  PremiumCatalogItem,
  PremiumFeatureKey,
  PresenceStatus,
  ProfileThemeId,
  PublicUser,
  PurchaseRecord,
  ServerRecord,
  ServerStatus,
  ServerVisibility,
  StoreSku,
  WsServerEvent,
} from './src/types.ts';
import { verifyFirebaseIdToken } from './src/lib/firebaseVerify.ts';

interface StoredUser {
  id: string;
  firebaseUid?: string;
  username: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  avatarUrl: string;
  bannerUrl: string | null;
  profileTheme: ProfileThemeId;
  avatarDecoration: AvatarDecorationId;
  bio: string;
  platformRole: PlatformRole;
  entitlements: PremiumFeatureKey[];
  statusPreference: PresenceStatus;
  createdAt: string;
}

interface OwnerBootstrapRecord {
  passcodeHash: string;
  passcodeSalt: string;
  claimedByUserId: string;
  claimedAt: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  servers: ServerRecord[];
  channels: ChannelRecord[];
  messages: MessageRecord[];
  friendships: FriendshipRecord[];
  dmThreads: DmThreadRecord[];
  readTimestamps: Record<string, Record<string, string>>;
  auditLogs: AuditLogRecord[];
  ownerBootstrap: OwnerBootstrapRecord | null;
  verifiedOwnerIds: string[];
  purchases: PurchaseRecord[];
}

interface AuthenticatedRequest extends Request {
  user?: StoredUser;
}

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'nexora-store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const SESSION_COOKIE_NAME = 'nexora_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const SESSION_SECRET_FILE = path.join(DATA_DIR, 'session-secret.key');

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function isSecureRequest(req: http.IncomingMessage): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  if (process.env.APP_URL?.trim().startsWith('https://')) {
    return true;
  }
  return Boolean((req.socket as { encrypted?: boolean })?.encrypted);
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toUTCString();
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    `Expires=${expiresAt}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function isAllowedCorsOrigin(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return false;
  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(origin).origin;
  } catch {
    return false;
  }
  if (hostHeader) {
    if (normalizedOrigin === `https://${hostHeader}` || normalizedOrigin === `http://${hostHeader}`) {
      return true;
    }
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      if (normalizedOrigin === new URL(appUrl).origin) return true;
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const item of extra) {
    try {
      if (normalizedOrigin === new URL(item).origin) return true;
    } catch {
      if (normalizedOrigin === item) return true;
    }
  }
  return false;
}

function getEnvOwnerPasscode(): string | null {
  const val = process.env.PLATFORM_OWNER_PASSCODE;
  return val && val.trim().length > 0 ? val.trim() : null;
}

function getStripeSecretKey(): string | null {
  const val = process.env.STRIPE_SECRET_KEY;
  return val && val.trim().length > 0 ? val.trim() : null;
}

function getStripeWebhookSecret(): string | null {
  const val = process.env.STRIPE_WEBHOOK_SECRET;
  return val && val.trim().length > 0 ? val.trim() : null;
}

const ALL_PREMIUM_FEATURES: PremiumFeatureKey[] = [
  'custom_avatar',
  'profile_banner',
  'profile_theme',
  'profile_decoration',
];

const PREMIUM_CATALOG: PremiumCatalogItem[] = [
  {
    sku: 'premium_bundle',
    title: 'NEXORA Pro Pass',
    description:
      'Unlock all four customization suites together: custom profile picture uploads, custom profile banners, dual-tone profile themes, and geometric avatar decorations.',
    priceCents: 899,
    grants: ['custom_avatar', 'profile_banner', 'profile_theme', 'profile_decoration'],
    isBundle: true,
  },
  {
    sku: 'custom_avatar',
    title: 'Custom Profile Picture',
    description:
      'Upload your own PNG, JPG, WEBP, or GIF avatar instead of using the default NEXORA preset emblems.',
    priceCents: 299,
    grants: ['custom_avatar'],
    isBundle: false,
  },
  {
    sku: 'profile_banner',
    title: 'Custom Profile Banner',
    description:
      'Upload a custom widescreen profile banner or choose curated atmospheric backdrops on your profile card.',
    priceCents: 399,
    grants: ['profile_banner'],
    isBundle: false,
  },
  {
    sku: 'profile_theme',
    title: 'Profile Color Themes',
    description:
      'Personalize your profile card with Violet Aurora, Cobalt Midnight, Amethyst Velvet, or Sapphire Slate themes.',
    priceCents: 299,
    grants: ['profile_theme'],
    isBundle: false,
  },
  {
    sku: 'profile_decoration',
    title: 'Avatar Decorations',
    description:
      'Equip geometric Nexora Halo, Orbital Ring, Prism Frame, or Cobalt Crest frames around your avatar.',
    priceCents: 299,
    grants: ['profile_decoration'],
    isBundle: false,
  },
];

const VALID_THEMES: ProfileThemeId[] = [
  'default',
  'violet_aurora',
  'cobalt_midnight',
  'amethyst_velvet',
  'sapphire_slate',
];

const VALID_DECORATIONS: AvatarDecorationId[] = [
  'none',
  'nexora_halo',
  'orbital_ring',
  'prism_frame',
  'cobalt_crest',
];

const DEFAULT_DB: DatabaseSchema = {
  users: [],
  servers: [],
  channels: [],
  messages: [],
  friendships: [],
  dmThreads: [],
  readTimestamps: {},
  auditLogs: [],
  ownerBootstrap: null,
  verifiedOwnerIds: [],
  purchases: [],
};

function loadDatabase(): DatabaseSchema {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2));
    return structuredClone(DEFAULT_DB);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const users: StoredUser[] = Array.isArray(parsed.users)
      ? parsed.users.map((u) => ({
          ...u,
          bannerUrl: typeof u.bannerUrl === 'string' ? u.bannerUrl : null,
          profileTheme: VALID_THEMES.includes(u.profileTheme) ? u.profileTheme : 'default',
          avatarDecoration: VALID_DECORATIONS.includes(u.avatarDecoration)
            ? u.avatarDecoration
            : 'none',
          platformRole:
            u.platformRole === 'platform_owner' || u.platformRole === 'moderator'
              ? u.platformRole
              : 'member',
          entitlements: Array.isArray(u.entitlements)
            ? u.entitlements.filter((e): e is PremiumFeatureKey =>
                ALL_PREMIUM_FEATURES.includes(e as PremiumFeatureKey)
              )
            : [],
        }))
      : [];
    const servers: ServerRecord[] = Array.isArray(parsed.servers)
      ? parsed.servers.map((s) => ({
          ...s,
          visibility:
            s.visibility === 'public' || s.visibility === 'private'
              ? s.visibility
              : 'private',
          status:
            s.status === 'active' || s.status === 'suspended' || s.status === 'archived'
              ? s.status
              : 'active',
        }))
      : [];
    const ownerBootstrap =
      parsed.ownerBootstrap && typeof parsed.ownerBootstrap === 'object'
        ? parsed.ownerBootstrap
        : null;
    const verifiedOwnerIds = Array.isArray(parsed.verifiedOwnerIds)
      ? parsed.verifiedOwnerIds.filter((id): id is string => typeof id === 'string')
      : [];
    if (
      ownerBootstrap?.claimedByUserId &&
      !verifiedOwnerIds.includes(ownerBootstrap.claimedByUserId)
    ) {
      verifiedOwnerIds.push(ownerBootstrap.claimedByUserId);
    }

    return {
      users,
      servers,
      channels: Array.isArray(parsed.channels) ? parsed.channels : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
      dmThreads: Array.isArray(parsed.dmThreads) ? parsed.dmThreads : [],
      readTimestamps:
        parsed.readTimestamps && typeof parsed.readTimestamps === 'object' ? parsed.readTimestamps : {},
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      ownerBootstrap,
      verifiedOwnerIds,
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
    };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

const db: DatabaseSchema = loadDatabase();
let savePending = false;
let saveRunning = false;

function scheduleSave(): void {
  savePending = true;
  if (saveRunning) return;
  void flushSave();
}

async function flushSave(): Promise<void> {
  if (!savePending || saveRunning) return;
  saveRunning = true;
  while (savePending) {
    savePending = false;
    const tmpPath = `${DB_FILE}.${process.pid}.tmp`;
    const payload = JSON.stringify(db, null, 2);
    await fs.promises.writeFile(tmpPath, payload, 'utf8');
    await fs.promises.rename(tmpPath, DB_FILE);
  }
  saveRunning = false;
}

const userSockets = new Map<string, Set<WebSocket>>();

function isSocketOnline(userId: string): boolean {
  const sockets = userSockets.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

function getEffectiveStatus(user: StoredUser): PresenceStatus {
  if (!isSocketOnline(user.id)) return 'offline';
  if (user.statusPreference === 'offline') return 'offline';
  return user.statusPreference || 'online';
}

// Secure Owner identification: requires BOTH server-side platformRole === 'platform_owner'
// AND verified owner user ID stored in server-side verifiedOwnerIds / ownerBootstrap.
function isVerifiedPlatformOwner(user: StoredUser): boolean {
  if (user.platformRole !== 'platform_owner') return false;
  return (
    db.verifiedOwnerIds.includes(user.id) ||
    db.ownerBootstrap?.claimedByUserId === user.id
  );
}

function getEffectiveEntitlements(user: StoredUser): PremiumFeatureKey[] {
  if (isVerifiedPlatformOwner(user)) {
    return [...ALL_PREMIUM_FEATURES];
  }
  return [...new Set(user.entitlements)];
}

function hasPremiumFeature(user: StoredUser, feature: PremiumFeatureKey): boolean {
  if (isVerifiedPlatformOwner(user)) return true;
  return user.entitlements.includes(feature);
}

function toPublicUser(user: StoredUser): PublicUser {
  const isOwner = isVerifiedPlatformOwner(user);
  return {
    id: user.id,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl,
    profileTheme: user.profileTheme,
    avatarDecoration: user.avatarDecoration,
    bio: user.bio,
    platformRole: user.platformRole,
    isVerifiedOwner: isOwner,
    entitlements: getEffectiveEntitlements(user),
    statusPreference: user.statusPreference,
    effectiveStatus: getEffectiveStatus(user),
    createdAt: user.createdAt,
  };
}

function sendToUsers(userIds: Iterable<string>, event: WsServerEvent): void {
  const encoded = JSON.stringify(event);
  const sent = new Set<string>();
  for (const uid of userIds) {
    if (sent.has(uid)) continue;
    sent.add(uid);
    const sockets = userSockets.get(uid);
    if (!sockets) continue;
    for (const sock of sockets) {
      if (sock.readyState === 1) {
        sock.send(encoded);
      }
    }
  }
}

function getRelatedUserIds(userId: string): Set<string> {
  const related = new Set<string>([userId]);
  for (const srv of db.servers) {
    if (srv.memberIds.includes(userId)) {
      for (const m of srv.memberIds) related.add(m);
    }
  }
  for (const fr of db.friendships) {
    if (fr.requesterId === userId) related.add(fr.recipientId);
    if (fr.recipientId === userId) related.add(fr.requesterId);
  }
  for (const dm of db.dmThreads) {
    if (dm.participantIds.includes(userId)) {
      related.add(dm.participantIds[0]);
      related.add(dm.participantIds[1]);
    }
  }
  return related;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (candidate.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candidate, storedBuf);
}

function timingSafeSecretCompare(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { uid?: string };
    return typeof parsed.uid === 'string' ? parsed.uid : null;
  } catch {
    return null;
  }
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'NX-';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function recordAuditLog(params: {
  actor: StoredUser;
  action: string;
  targetType: 'server' | 'channel' | 'user' | 'security' | 'store';
  targetId: string;
  targetLabel: string;
  details: string;
}): void {
  const entry: AuditLogRecord = {
    id: generateId('aud'),
    timestamp: new Date().toISOString(),
    actorId: params.actor.id,
    actorUsername: params.actor.username,
    actorRole: params.actor.platformRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    targetLabel: params.targetLabel.slice(0, 80),
    details: params.details.slice(0, 240),
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 1000) {
    db.auditLogs.length = 1000;
  }
}

const PRESET_AVATARS = [
  '/src/assets/images/avatar_preset_indigo_1796781628004.jpg',
  '/src/assets/images/avatar_preset_cobalt_1796781626593.jpg',
  '/src/assets/images/avatar_preset_violet_1796781626933.jpg',
];

const SERVER_COLORS = ['#6D5DF6', '#3B82F6', '#7C3AED', '#2563EB', '#4F46E5', '#6366F1'];

function sanitizeChannelName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return cleaned || 'general';
}

function canAccessTarget(
  userId: string,
  targetType: 'channel' | 'dm',
  targetId: string
): { allowed: boolean; server?: ServerRecord; channel?: ChannelRecord; dm?: DmThreadRecord } {
  if (targetType === 'channel') {
    const channel = db.channels.find((c) => c.id === targetId);
    if (!channel) return { allowed: false };
    const server = db.servers.find((s) => s.id === channel.serverId);
    if (!server || !server.memberIds.includes(userId)) return { allowed: false };
    return { allowed: true, server, channel };
  }
  const dm = db.dmThreads.find((d) => d.id === targetId);
  if (!dm || !dm.participantIds.includes(userId)) return { allowed: false };
  return { allowed: true, dm };
}

function computeUnreadCounts(userId: string): Record<string, number> {
  const userReads = db.readTimestamps[userId] || {};
  const counts: Record<string, number> = {};

  const memberServerIds = new Set(
    db.servers.filter((s) => s.memberIds.includes(userId)).map((s) => s.id)
  );
  const accessibleChannelIds = new Set(
    db.channels.filter((c) => memberServerIds.has(c.serverId)).map((c) => c.id)
  );
  const accessibleDmIds = new Set(
    db.dmThreads.filter((d) => d.participantIds.includes(userId)).map((d) => d.id)
  );

  for (const msg of db.messages) {
    if (msg.authorId === userId) continue;
    const isRelevant =
      (msg.targetType === 'channel' && accessibleChannelIds.has(msg.targetId)) ||
      (msg.targetType === 'dm' && accessibleDmIds.has(msg.targetId));
    if (!isRelevant) continue;
    const lastRead = userReads[msg.targetId];
    if (!lastRead || msg.createdAt > lastRead) {
      counts[msg.targetId] = (counts[msg.targetId] || 0) + 1;
    }
  }
  return counts;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const bearerToken = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || null;
  const token = bearerToken || cookieToken;
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  // CSRF defense for cookie-authenticated state-changing requests
  const method = req.method.toUpperCase();
  if (!bearerToken && cookieToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const requestedWith = req.headers['x-requested-with'];
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : undefined;
    if (requestedWith !== 'XMLHttpRequest' && !isAllowedCorsOrigin(originHeader, hostHeader)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
  }

  const userId = verifyToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  req.user = user;
  next();
}

function requireDashboardAccess(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!isVerifiedPlatformOwner(user) && user.platformRole !== 'moderator') {
    res.status(403).json({ error: 'Platform Owner or Moderator permissions required.' });
    return;
  }
  next();
}

function requirePlatformOwner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = req.user;
  if (!user || !isVerifiedPlatformOwner(user)) {
    res.status(403).json({ error: 'Verified Platform Owner permissions required.' });
    return;
  }
  next();
}

function verifyStripeSignatureHeader(
  rawBody: Buffer,
  sigHeader: string,
  webhookSecret: string
): boolean {
  const parts = sigHeader.split(',').reduce<Record<string, string[]>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) {
      if (!acc[k]) acc[k] = [];
      acc[k].push(v);
    }
    return acc;
  }, {});
  const timestampStr = parts.t?.[0];
  const signatures = parts.v1 || [];
  if (!timestampStr || signatures.length === 0) return false;

  const ts = Number(timestampStr);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return false;
  }
  const signedPayload = `${timestampStr}.${rawBody.toString('utf8')}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  return signatures.some((sig) => {
    try {
      const sigBuf = Buffer.from(sig, 'hex');
      return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

function grantVerifiedPurchase(params: {
  userId: string;
  sku: StoreSku;
  sessionId: string;
  amountTotal: number;
  currency: string;
}): { user: StoredUser; purchase: PurchaseRecord } | null {
  const existingPurchase = db.purchases.find((p) => p.paymentSessionId === params.sessionId);
  const user = db.users.find((u) => u.id === params.userId);
  if (!user) return null;
  if (existingPurchase) {
    return { user, purchase: existingPurchase };
  }

  const item = PREMIUM_CATALOG.find((c) => c.sku === params.sku);
  if (!item || params.amountTotal < item.priceCents) return null;

  for (const grant of item.grants) {
    if (!user.entitlements.includes(grant)) {
      user.entitlements.push(grant);
    }
  }

  const purchase: PurchaseRecord = {
    id: generateId('pur'),
    userId: user.id,
    sku: item.sku,
    grants: [...item.grants],
    amountCents: params.amountTotal,
    currency: params.currency.toLowerCase(),
    paymentProvider: 'stripe',
    paymentSessionId: params.sessionId,
    status: 'verified',
    createdAt: new Date().toISOString(),
  };

  db.purchases.unshift(purchase);
  recordAuditLog({
    actor: user,
    action: 'store.purchase_verified',
    targetType: 'store',
    targetId: purchase.id,
    targetLabel: item.title,
    details: `Verified Stripe payment (${(params.amountTotal / 100).toFixed(2)} ${params.currency.toUpperCase()}) for ${item.sku}.`,
  });
  scheduleSave();

  const pub = toPublicUser(user);
  sendToUsers(getRelatedUserIds(user.id), { type: 'user:updated', user: pub });
  return { user, purchase };
}

async function startServer(): Promise<void> {
  const app = express();

  // Stripe Webhook must parse raw body BEFORE express.json()
  app.post(
    '/api/store/webhook',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const webhookSecret = getStripeWebhookSecret();
      const sigHeader = req.headers['stripe-signature'];
      if (!webhookSecret || typeof sigHeader !== 'string' || !Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Webhook verification unavailable' });
        return;
      }
      if (!verifyStripeSignatureHeader(req.body, sigHeader, webhookSecret)) {
        res.status(400).json({ error: 'Invalid webhook signature' });
        return;
      }
      try {
        const evt = JSON.parse(req.body.toString('utf8')) as {
          type?: string;
          data?: {
            object?: {
              id?: string;
              payment_status?: string;
              amount_total?: number;
              currency?: string;
              metadata?: { userId?: string; sku?: string };
            };
          };
        };
        if (evt.type === 'checkout.session.completed') {
          const obj = evt.data?.object;
          if (
            obj?.id &&
            obj.payment_status === 'paid' &&
            obj.metadata?.userId &&
            obj.metadata?.sku &&
            typeof obj.amount_total === 'number'
          ) {
            grantVerifiedPurchase({
              userId: obj.metadata.userId,
              sku: obj.metadata.sku as StoreSku,
              sessionId: obj.id,
              amountTotal: obj.amount_total,
              currency: obj.currency || 'usd',
            });
          }
        }
        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'Malformed webhook payload' });
      }
    }
  );

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
      const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
      if (origin && isAllowedCorsOrigin(origin, host)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With'
        );
        res.setHeader('Access-Control-Max-Age', '86400');
      }
      if (req.method.toUpperCase() === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'nexora-chat', runtime: 'node' });
  });

  app.get('/api/auth/config', (_req, res) => {
    const projectId = (
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      ''
    ).trim();
    res.json({ firebaseConfigured: Boolean(projectId) });
  });

  // Serve validated image uploads safely with path confinement
  app.get('/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.sendFile(resolved);
  });

  // Auth: Register (strictly 'member' role with free preset avatar only)
  app.post('/api/auth/register', (req, res) => {
    const body = req.body as {
      username?: string;
      email?: string;
      password?: string;
      avatarUrl?: string;
    };
    const username = (body.username || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (username.length < 2 || username.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      res.status(400).json({
        error: 'Username must be 2–24 characters using letters, numbers, underscores, dots, or hyphens.',
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const avatarChoice =
      body.avatarUrl && PRESET_AVATARS.includes(body.avatarUrl)
        ? body.avatarUrl
        : PRESET_AVATARS[db.users.length % PRESET_AVATARS.length];

    const newUser: StoredUser = {
      id: generateId('usr'),
      username,
      email,
      passwordHash: hash,
      passwordSalt: salt,
      avatarUrl: avatarChoice,
      bannerUrl: null,
      profileTheme: 'default',
      avatarDecoration: 'none',
      bio: '',
      platformRole: 'member',
      entitlements: [],
      statusPreference: 'online',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    scheduleSave();

    const token = signToken(newUser.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  // Auth: Login
  app.post('/api/auth/login', (req, res) => {
    const body = req.body as { identifier?: string; password?: string };
    const identifier = (body.identifier || '').trim().toLowerCase();
    const password = body.password || '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email/username and password are required.' });
      return;
    }

    const user = db.users.find(
      (u) => u.email === identifier || u.username.toLowerCase() === identifier
    );
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials. Please check your login details.' });
      return;
    }

    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: toPublicUser(user) });
  });

  // Auth: Firebase ID Token Exchange (when Firebase Auth is configured)
  app.post('/api/auth/firebase', async (req, res) => {
    const body = req.body as {
      idToken?: string;
      username?: string;
      avatarUrl?: string;
    };
    const idToken = (body.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }

    const projectId = (
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      ''
    ).trim();
    if (!projectId) {
      res.status(503).json({ error: 'FIREBASE_PROJECT_ID is not configured on the server.' });
      return;
    }

    let verified;
    try {
      verified = await verifyFirebaseIdToken(idToken, projectId);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid Firebase token.',
      });
      return;
    }

    let user = db.users.find(
      (u) => u.firebaseUid === verified.uid || (verified.email && u.email === verified.email)
    );

    if (!user) {
      const baseRaw =
        body.username ||
        verified.name ||
        (verified.email ? verified.email.split('@')[0] : 'member');
      let base = baseRaw
        .trim()
        .replace(/[^a-zA-Z0-9_.-]/g, '_')
        .slice(0, 20);
      if (base.length < 2) base = 'nexora_user';
      let chosenName = base;
      if (db.users.some((u) => u.username.toLowerCase() === chosenName.toLowerCase())) {
        for (let i = 1; i <= 999; i++) {
          const candidate = `${base.slice(0, 19)}_${i}`;
          if (!db.users.some((u) => u.username.toLowerCase() === candidate.toLowerCase())) {
            chosenName = candidate;
            break;
          }
        }
      }

      const avatarChoice =
        body.avatarUrl && PRESET_AVATARS.includes(body.avatarUrl)
          ? body.avatarUrl
          : PRESET_AVATARS[db.users.length % PRESET_AVATARS.length];
      const { salt, hash } = hashPassword(crypto.randomBytes(24).toString('hex'));

      user = {
        id: generateId('usr'),
        firebaseUid: verified.uid,
        username: chosenName,
        email: verified.email || `${verified.uid}@firebase.local`,
        passwordHash: hash,
        passwordSalt: salt,
        avatarUrl: avatarChoice,
        bannerUrl: null,
        profileTheme: 'default',
        avatarDecoration: 'none',
        bio: '',
        platformRole: 'member',
        entitlements: [],
        statusPreference: 'online',
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      scheduleSave();
    } else if (!user.firebaseUid) {
      user.firebaseUid = verified.uid;
      scheduleSave();
    }

    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: toPublicUser(user) });
  });

  // Auth: Logout (clears persistent HttpOnly session cookie)
  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Upload image with permission enforcement for Premium avatars & banners
  app.post('/api/uploads', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as {
      dataUrl?: string;
      purpose?: 'chat' | 'avatar' | 'banner' | 'server_icon';
    };

    if (body.purpose === 'avatar' && !hasPremiumFeature(user, 'custom_avatar')) {
      res.status(403).json({
        error: 'Custom profile picture uploads require the Custom Profile Picture Premium feature.',
      });
      return;
    }
    if (body.purpose === 'banner' && !hasPremiumFeature(user, 'profile_banner')) {
      res.status(403).json({
        error: 'Custom profile banner uploads require the Custom Profile Banner Premium feature.',
      });
      return;
    }

    const dataUrl = body.dataUrl || '';
    const match = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Unsupported image format. Please use PNG, JPG, WEBP, or GIF.' });
      return;
    }
    const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
    const buf = Buffer.from(match[3], 'base64');
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be smaller than 5 MB.' });
      return;
    }
    const filename = `${crypto.randomUUID().replace(/-/g, '')}.${ext}`;
    const dest = path.resolve(UPLOADS_DIR, filename);
    if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Invalid destination' });
      return;
    }
    await fs.promises.writeFile(dest, buf);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // Current user profile & Premium Customization updates (strict server-side permission checks)
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.user!) });
  });

  app.patch('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as {
      username?: string;
      bio?: string;
      avatarUrl?: string;
      bannerUrl?: string | null;
      profileTheme?: ProfileThemeId;
      avatarDecoration?: AvatarDecorationId;
      statusPreference?: PresenceStatus;
    };

    if (typeof body.username === 'string') {
      const nextName = body.username.trim();
      if (nextName.length < 2 || nextName.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(nextName)) {
        res.status(400).json({
          error: 'Username must be 2–24 characters using letters, numbers, underscores, dots, or hyphens.',
        });
        return;
      }
      if (
        db.users.some(
          (u) => u.id !== user.id && u.username.toLowerCase() === nextName.toLowerCase()
        )
      ) {
        res.status(409).json({ error: 'That username is already taken.' });
        return;
      }
      user.username = nextName;
    }

    if (typeof body.bio === 'string') {
      user.bio = body.bio.trim().slice(0, 140);
    }

    if (typeof body.avatarUrl === 'string') {
      const url = body.avatarUrl.trim();
      if (PRESET_AVATARS.includes(url)) {
        user.avatarUrl = url;
      } else if (/^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(url)) {
        if (!hasPremiumFeature(user, 'custom_avatar')) {
          res.status(403).json({
            error: 'Custom profile pictures require Premium or Platform Owner access.',
          });
          return;
        }
        user.avatarUrl = url;
      } else {
        res.status(400).json({ error: 'Invalid avatar image path.' });
        return;
      }
    }

    if (body.bannerUrl === null) {
      user.bannerUrl = null;
    } else if (typeof body.bannerUrl === 'string') {
      const bUrl = body.bannerUrl.trim();
      if (/^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(bUrl)) {
        if (!hasPremiumFeature(user, 'profile_banner')) {
          res.status(403).json({
            error: 'Custom profile banners require Premium or Platform Owner access.',
          });
          return;
        }
        user.bannerUrl = bUrl;
      } else {
        res.status(400).json({ error: 'Invalid banner image path.' });
        return;
      }
    }

    if (typeof body.profileTheme === 'string') {
      if (!VALID_THEMES.includes(body.profileTheme)) {
        res.status(400).json({ error: 'Invalid profile theme.' });
        return;
      }
      if (body.profileTheme !== 'default' && !hasPremiumFeature(user, 'profile_theme')) {
        res.status(403).json({
          error: 'Custom profile themes require Premium or Platform Owner access.',
        });
        return;
      }
      user.profileTheme = body.profileTheme;
    }

    if (typeof body.avatarDecoration === 'string') {
      if (!VALID_DECORATIONS.includes(body.avatarDecoration)) {
        res.status(400).json({ error: 'Invalid avatar decoration.' });
        return;
      }
      if (body.avatarDecoration !== 'none' && !hasPremiumFeature(user, 'profile_decoration')) {
        res.status(403).json({
          error: 'Avatar decorations require Premium or Platform Owner access.',
        });
        return;
      }
      user.avatarDecoration = body.avatarDecoration;
    }

    if (
      body.statusPreference === 'online' ||
      body.statusPreference === 'idle' ||
      body.statusPreference === 'dnd' ||
      body.statusPreference === 'offline'
    ) {
      user.statusPreference = body.statusPreference;
    }

    scheduleSave();
    const publicUser = toPublicUser(user);
    sendToUsers(getRelatedUserIds(user.id), { type: 'user:updated', user: publicUser });
    res.json({ user: publicUser });
  });

  // Premium Store Routes (Authoritative catalog + Stripe payment verification)
  app.get('/api/store/catalog', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const userPurchases = db.purchases.filter((p) => p.userId === user.id);
    res.json({
      catalog: PREMIUM_CATALOG,
      stripeConfigured: Boolean(getStripeSecretKey()),
      entitlements: getEffectiveEntitlements(user),
      isVerifiedOwner: isVerifiedPlatformOwner(user),
      purchases: userPurchases,
    });
  });

  app.post('/api/store/checkout', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (isVerifiedPlatformOwner(user)) {
      res.status(400).json({
        error: 'Verified Platform Owners receive all Premium features free automatically.',
      });
      return;
    }

    const body = req.body as { sku?: StoreSku; returnUrl?: string };
    const item = PREMIUM_CATALOG.find((c) => c.sku === body.sku);
    if (!item) {
      res.status(400).json({ error: 'Invalid Premium store item selected.' });
      return;
    }

    const alreadyOwned = item.grants.every((g) => user.entitlements.includes(g));
    if (alreadyOwned) {
      res.status(400).json({ error: 'You already own all features included in this item.' });
      return;
    }

    const stripeKey = getStripeSecretKey();
    if (!stripeKey) {
      res.status(503).json({
        error:
          'Stripe checkout is not configured on the server yet. Set STRIPE_SECRET_KEY in environment secrets to enable verified purchases.',
      });
      return;
    }

    // Build safe success/cancel URLs from trusted server origin / APP_URL
    const baseOrigin =
      process.env.APP_URL && /^https?:\/\//.test(process.env.APP_URL)
        ? process.env.APP_URL.replace(/\/$/, '')
        : `${req.protocol}://${req.get('host')}`;
    const successUrl = `${baseOrigin}/?checkout_session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseOrigin}/?checkout_cancelled=1`;

    try {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('success_url', successUrl);
      form.set('cancel_url', cancelUrl);
      form.set('line_items[0][quantity]', '1');
      form.set('line_items[0][price_data][currency]', 'usd');
      form.set('line_items[0][price_data][unit_amount]', String(item.priceCents));
      form.set('line_items[0][price_data][product_data][name]', `NEXORA CHAT — ${item.title}`);
      form.set('line_items[0][price_data][product_data][description]', item.description);
      form.set('metadata[userId]', user.id);
      form.set('metadata[sku]', item.sku);

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const stripeData = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };
      if (!stripeRes.ok || !stripeData.url || !stripeData.id) {
        res.status(502).json({
          error: stripeData.error?.message || 'Unable to create Stripe Checkout session.',
        });
        return;
      }

      res.json({ checkoutUrl: stripeData.url, sessionId: stripeData.id });
    } catch {
      res.status(502).json({ error: 'Failed to communicate with payment verification provider.' });
    }
  });

  app.post('/api/store/verify-session', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as { sessionId?: string };
    const sessionId = (body.sessionId || '').trim();
    if (!sessionId || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Valid Stripe checkout session ID is required.' });
      return;
    }

    const stripeKey = getStripeSecretKey();
    if (!stripeKey) {
      res.status(503).json({ error: 'Payment verification key is not configured.' });
      return;
    }

    try {
      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${stripeKey}` },
        }
      );
      const session = (await stripeRes.json()) as {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        currency?: string;
        metadata?: { userId?: string; sku?: string };
        error?: { message?: string };
      };

      if (!stripeRes.ok || !session.id) {
        res.status(402).json({
          error: session.error?.message || 'Could not verify payment session with Stripe.',
        });
        return;
      }

      if (session.payment_status !== 'paid') {
        res.status(402).json({ error: 'Payment has not been completed for this session.' });
        return;
      }

      if (session.metadata?.userId !== user.id) {
        recordAuditLog({
          actor: user,
          action: 'store.verification_denied',
          targetType: 'security',
          targetId: session.id,
          targetLabel: user.username,
          details: 'Rejected payment session verification belonging to a different user ID.',
        });
        scheduleSave();
        res.status(403).json({ error: 'This payment session does not belong to your account.' });
        return;
      }

      const sku = session.metadata?.sku as StoreSku;
      const result = grantVerifiedPurchase({
        userId: user.id,
        sku,
        sessionId: session.id,
        amountTotal: typeof session.amount_total === 'number' ? session.amount_total : 0,
        currency: session.currency || 'usd',
      });

      if (!result) {
        res.status(400).json({ error: 'Payment amount or SKU mismatch during verification.' });
        return;
      }

      res.json({
        user: toPublicUser(result.user),
        purchase: result.purchase,
      });
    } catch {
      res.status(502).json({ error: 'Unable to verify payment with Stripe.' });
    }
  });

  // Platform Owner Status, First-Run Claim & Elevation
  app.get('/api/owner/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const envPasscodeConfigured = Boolean(getEnvOwnerPasscode());
    const canClaimFirstOwner = !envPasscodeConfigured && !db.ownerBootstrap;
    const verifiedOwner = isVerifiedPlatformOwner(user);
    res.json({
      platformRole: user.platformRole,
      isVerifiedOwner: verifiedOwner,
      canAccessDashboard: verifiedOwner || user.platformRole === 'moderator',
      canManageRoles: verifiedOwner,
      canClaimFirstOwner,
      envPasscodeConfigured,
    });
  });

  app.post('/api/owner/claim', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (getEnvOwnerPasscode() || db.ownerBootstrap) {
      res.status(403).json({
        error: 'Platform Owner bootstrap has already been configured.',
      });
      return;
    }
    const body = req.body as { passcode?: string };
    const passcode = (body.passcode || '').trim();
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({
        error: 'Owner passcode must be between 8 and 128 characters.',
      });
      return;
    }

    const { salt, hash } = hashPassword(passcode);
    db.ownerBootstrap = {
      passcodeHash: hash,
      passcodeSalt: salt,
      claimedByUserId: user.id,
      claimedAt: new Date().toISOString(),
    };
    user.platformRole = 'platform_owner';
    if (!db.verifiedOwnerIds.includes(user.id)) {
      db.verifiedOwnerIds.push(user.id);
    }

    recordAuditLog({
      actor: user,
      action: 'owner.bootstrap_claimed',
      targetType: 'security',
      targetId: user.id,
      targetLabel: user.username,
      details: 'Claimed initial Platform Owner role and verified owner user ID.',
    });
    scheduleSave();

    const publicUser = toPublicUser(user);
    sendToUsers(getRelatedUserIds(user.id), { type: 'user:updated', user: publicUser });
    res.json({ user: publicUser });
  });

  app.post('/api/owner/elevate', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as { passcode?: string };
    const passcode = (body.passcode || '').trim();
    if (!passcode) {
      res.status(400).json({ error: 'Owner passcode is required.' });
      return;
    }

    const envPasscode = getEnvOwnerPasscode();
    let verified = false;
    if (envPasscode) {
      verified = timingSafeSecretCompare(passcode, envPasscode);
    } else if (db.ownerBootstrap) {
      verified = verifyPassword(
        passcode,
        db.ownerBootstrap.passcodeSalt,
        db.ownerBootstrap.passcodeHash
      );
    } else {
      res.status(400).json({
        error: 'No owner passcode configured yet. Claim initial ownership first.',
      });
      return;
    }

    if (!verified) {
      recordAuditLog({
        actor: user,
        action: 'owner.elevation_denied',
        targetType: 'security',
        targetId: user.id,
        targetLabel: user.username,
        details: 'Rejected Platform Owner elevation attempt due to invalid passcode.',
      });
      scheduleSave();
      res.status(403).json({ error: 'Invalid owner passcode.' });
      return;
    }

    user.platformRole = 'platform_owner';
    if (!db.verifiedOwnerIds.includes(user.id)) {
      db.verifiedOwnerIds.push(user.id);
    }

    recordAuditLog({
      actor: user,
      action: 'owner.elevated',
      targetType: 'security',
      targetId: user.id,
      targetLabel: user.username,
      details: 'Verified owner passcode and elevated session to Platform Owner.',
    });
    scheduleSave();

    const publicUser = toPublicUser(user);
    sendToUsers(getRelatedUserIds(user.id), { type: 'user:updated', user: publicUser });
    res.json({ user: publicUser });
  });

  // Owner Dashboard: Servers Directory (metadata only)
  app.get(
    '/api/owner/servers',
    requireAuth,
    requireDashboardAccess,
    (req: AuthenticatedRequest, res) => {
      const visibilityFilter = req.query.visibility;
      const statusFilter = req.query.status;
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const summaries: OwnerServerSummary[] = db.servers
        .filter((srv) => {
          if (visibilityFilter === 'public' || visibilityFilter === 'private') {
            if (srv.visibility !== visibilityFilter) return false;
          }
          if (
            statusFilter === 'active' ||
            statusFilter === 'suspended' ||
            statusFilter === 'archived'
          ) {
            if (srv.status !== statusFilter) return false;
          }
          if (q) {
            const owner = db.users.find((u) => u.id === srv.ownerId);
            const matchName = srv.name.toLowerCase().includes(q);
            const matchOwner = owner?.username.toLowerCase().includes(q) || false;
            if (!matchName && !matchOwner) return false;
          }
          return true;
        })
        .map((srv) => {
          const owner = db.users.find((u) => u.id === srv.ownerId);
          const channelCount = db.channels.filter((c) => c.serverId === srv.id).length;
          return {
            id: srv.id,
            name: srv.name,
            iconUrl: srv.iconUrl,
            iconColor: srv.iconColor,
            ownerId: srv.ownerId,
            ownerUsername: owner?.username || 'Unknown',
            visibility: srv.visibility,
            status: srv.status,
            memberCount: srv.memberIds.length,
            channelCount,
            createdAt: srv.createdAt,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ servers: summaries });
    }
  );

  app.patch(
    '/api/owner/servers/:serverId',
    requireAuth,
    requireDashboardAccess,
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const server = db.servers.find((s) => s.id === req.params.serverId);
      if (!server) {
        res.status(404).json({ error: 'Server not found' });
        return;
      }

      const body = req.body as {
        status?: ServerStatus;
        visibility?: ServerVisibility;
        reason?: string;
      };
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 140) : '';
      const changes: string[] = [];

      if (
        body.status === 'active' ||
        body.status === 'suspended' ||
        body.status === 'archived'
      ) {
        if (server.status !== body.status) {
          const prev = server.status;
          server.status = body.status;
          changes.push(`status: ${prev} -> ${body.status}`);
          recordAuditLog({
            actor,
            action: 'server.status_changed',
            targetType: 'server',
            targetId: server.id,
            targetLabel: server.name,
            details: `Changed server status from ${prev} to ${body.status}${reason ? ` (${reason})` : ''}.`,
          });
        }
      }

      if (body.visibility === 'public' || body.visibility === 'private') {
        if (server.visibility !== body.visibility) {
          const prev = server.visibility;
          server.visibility = body.visibility;
          changes.push(`visibility: ${prev} -> ${body.visibility}`);
          recordAuditLog({
            actor,
            action: 'server.visibility_changed',
            targetType: 'server',
            targetId: server.id,
            targetLabel: server.name,
            details: `Changed server visibility from ${prev} to ${body.visibility}${reason ? ` (${reason})` : ''}.`,
          });
        }
      }

      if (changes.length > 0) {
        scheduleSave();
        sendToUsers(server.memberIds, { type: 'server:updated', server });
      }

      const owner = db.users.find((u) => u.id === server.ownerId);
      const summary: OwnerServerSummary = {
        id: server.id,
        name: server.name,
        iconUrl: server.iconUrl,
        iconColor: server.iconColor,
        ownerId: server.ownerId,
        ownerUsername: owner?.username || 'Unknown',
        visibility: server.visibility,
        status: server.status,
        memberCount: server.memberIds.length,
        channelCount: db.channels.filter((c) => c.serverId === server.id).length,
        createdAt: server.createdAt,
      };
      res.json({ server: summary });
    }
  );

  // Owner Dashboard: Role Management
  app.get(
    '/api/owner/users',
    requireAuth,
    requirePlatformOwner,
    (_req: AuthenticatedRequest, res) => {
      const users = db.users
        .map(toPublicUser)
        .sort((a, b) => a.username.localeCompare(b.username));
      res.json({ users });
    }
  );

  app.patch(
    '/api/owner/users/:userId/role',
    requireAuth,
    requirePlatformOwner,
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const targetUser = db.users.find((u) => u.id === req.params.userId);
      if (!targetUser) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const body = req.body as { platformRole?: PlatformRole };
      const nextRole = body.platformRole;
      if (
        nextRole !== 'platform_owner' &&
        nextRole !== 'moderator' &&
        nextRole !== 'member'
      ) {
        res.status(400).json({ error: 'Invalid role selection.' });
        return;
      }

      if (isVerifiedPlatformOwner(targetUser) && nextRole !== 'platform_owner') {
        const ownerCount = db.users.filter((u) => isVerifiedPlatformOwner(u)).length;
        if (ownerCount <= 1) {
          res.status(400).json({
            error: 'At least one Platform Owner must remain assigned.',
          });
          return;
        }
      }

      if (targetUser.platformRole !== nextRole) {
        const prevRole = targetUser.platformRole;
        targetUser.platformRole = nextRole;
        if (nextRole === 'platform_owner') {
          if (!db.verifiedOwnerIds.includes(targetUser.id)) {
            db.verifiedOwnerIds.push(targetUser.id);
          }
        } else {
          db.verifiedOwnerIds = db.verifiedOwnerIds.filter((id) => id !== targetUser.id);
        }

        recordAuditLog({
          actor,
          action: 'role.updated',
          targetType: 'user',
          targetId: targetUser.id,
          targetLabel: targetUser.username,
          details: `Changed role for ${targetUser.username} from ${prevRole} to ${nextRole}.`,
        });
        scheduleSave();
        const pub = toPublicUser(targetUser);
        sendToUsers(getRelatedUserIds(targetUser.id), { type: 'user:updated', user: pub });
        res.json({ user: pub });
        return;
      }

      res.json({ user: toPublicUser(targetUser) });
    }
  );

  // Owner Dashboard: Immutable Audit Logs
  app.get(
    '/api/owner/audit-logs',
    requireAuth,
    requireDashboardAccess,
    (req: AuthenticatedRequest, res) => {
      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const logs = db.auditLogs
        .filter((entry) => {
          if (actionFilter && entry.action !== actionFilter) return false;
          if (q) {
            return (
              entry.actorUsername.toLowerCase().includes(q) ||
              entry.targetLabel.toLowerCase().includes(q) ||
              entry.action.toLowerCase().includes(q) ||
              entry.details.toLowerCase().includes(q)
            );
          }
          return true;
        })
        .slice(0, 250);

      res.json({ logs });
    }
  );

  // Workspace bootstrap
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const servers = db.servers.filter((s) => s.memberIds.includes(user.id));
    const serverIds = new Set(servers.map((s) => s.id));
    const channels = db.channels.filter((c) => serverIds.has(c.serverId));
    const friendships = db.friendships.filter(
      (f) => f.requesterId === user.id || f.recipientId === user.id
    );
    const dmThreads = db.dmThreads.filter((d) => d.participantIds.includes(user.id));
    const relatedIds = getRelatedUserIds(user.id);
    const users = db.users.filter((u) => relatedIds.has(u.id)).map(toPublicUser);
    const unreadCounts = computeUnreadCounts(user.id);

    res.json({
      token: signToken(user.id),
      user: toPublicUser(user),
      servers,
      channels,
      users,
      friendships,
      dmThreads,
      unreadCounts,
    });
  });

  // Public Server Directory
  app.get('/api/servers/public', requireAuth, (_req: AuthenticatedRequest, res) => {
    const publicServers = db.servers
      .filter((s) => s.visibility === 'public' && s.status === 'active')
      .map((srv) => {
        const owner = db.users.find((u) => u.id === srv.ownerId);
        return {
          id: srv.id,
          name: srv.name,
          iconUrl: srv.iconUrl,
          iconColor: srv.iconColor,
          ownerId: srv.ownerId,
          ownerUsername: owner?.username || 'Unknown',
          visibility: srv.visibility,
          status: srv.status,
          memberCount: srv.memberIds.length,
          channelCount: db.channels.filter((c) => c.serverId === srv.id).length,
          createdAt: srv.createdAt,
        };
      });
    res.json({ servers: publicServers });
  });

  app.post('/api/servers/:serverId/join-public', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || server.visibility !== 'public') {
      res.status(404).json({ error: 'Public server not found.' });
      return;
    }
    if (server.status !== 'active') {
      res.status(403).json({ error: `This server is currently ${server.status}.` });
      return;
    }
    const channels = db.channels.filter((c) => c.serverId === server.id);
    if (!server.memberIds.includes(user.id)) {
      server.memberIds.push(user.id);
      scheduleSave();
      sendToUsers(server.memberIds, {
        type: 'server:member_joined',
        server,
        member: toPublicUser(user),
      });
    }
    const members = db.users.filter((u) => server.memberIds.includes(u.id)).map(toPublicUser);
    res.json({ server, channels, members });
  });

  // Servers CRUD & membership
  app.post('/api/servers', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as {
      name?: string;
      iconUrl?: string | null;
      iconColor?: string;
      visibility?: ServerVisibility;
      template?: 'community' | 'blank';
    };
    const name = (body.name || '').trim().slice(0, 48);
    if (name.length < 2) {
      res.status(400).json({ error: 'Server name must be at least 2 characters.' });
      return;
    }

    const iconUrl =
      typeof body.iconUrl === 'string' &&
      /^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(body.iconUrl)
        ? body.iconUrl
        : null;
    const iconColor =
      typeof body.iconColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.iconColor)
        ? body.iconColor
        : SERVER_COLORS[db.servers.length % SERVER_COLORS.length];
    const visibility: ServerVisibility =
      body.visibility === 'public' ? 'public' : 'private';

    const now = new Date().toISOString();
    const server: ServerRecord = {
      id: generateId('srv'),
      name,
      iconUrl,
      iconColor,
      ownerId: user.id,
      visibility,
      status: 'active',
      inviteCode: generateInviteCode(),
      memberIds: [user.id],
      createdAt: now,
    };

    const createdChannels: ChannelRecord[] = [
      {
        id: generateId('chn'),
        serverId: server.id,
        name: 'general',
        description: `Welcome to ${name}. Open discussion for everyone.`,
        permission: 'everyone',
        createdAt: now,
      },
    ];

    if (body.template === 'community') {
      createdChannels.push(
        {
          id: generateId('chn'),
          serverId: server.id,
          name: 'announcements',
          description: 'Important updates from the server owner.',
          permission: 'owner_only',
          createdAt: now,
        },
        {
          id: generateId('chn'),
          serverId: server.id,
          name: 'media-showcase',
          description: 'Share screenshots, artwork, and projects.',
          permission: 'everyone',
          createdAt: now,
        }
      );
    }

    db.servers.push(server);
    db.channels.push(...createdChannels);
    recordAuditLog({
      actor: user,
      action: 'server.created',
      targetType: 'server',
      targetId: server.id,
      targetLabel: server.name,
      details: `Created ${visibility} server "${server.name}" with ${createdChannels.length} channel(s).`,
    });
    scheduleSave();

    sendToUsers([user.id], { type: 'server:created', server, channels: createdChannels });
    res.status(201).json({ server, channels: createdChannels });
  });

  app.patch('/api/servers/:serverId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    if (server.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the server owner can update server settings.' });
      return;
    }
    const body = req.body as {
      name?: string;
      iconUrl?: string | null;
      iconColor?: string;
      visibility?: ServerVisibility;
      regenerateInvite?: boolean;
    };
    if (typeof body.name === 'string') {
      const next = body.name.trim().slice(0, 48);
      if (next.length < 2) {
        res.status(400).json({ error: 'Server name must be at least 2 characters.' });
        return;
      }
      server.name = next;
    }
    if (body.iconUrl === null) {
      server.iconUrl = null;
    } else if (
      typeof body.iconUrl === 'string' &&
      /^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(body.iconUrl)
    ) {
      server.iconUrl = body.iconUrl;
    }
    if (typeof body.iconColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.iconColor)) {
      server.iconColor = body.iconColor;
    }
    if (body.visibility === 'public' || body.visibility === 'private') {
      if (server.visibility !== body.visibility) {
        const prev = server.visibility;
        server.visibility = body.visibility;
        recordAuditLog({
          actor: user,
          action: 'server.visibility_changed',
          targetType: 'server',
          targetId: server.id,
          targetLabel: server.name,
          details: `Server owner changed visibility from ${prev} to ${body.visibility}.`,
        });
      }
    }
    if (body.regenerateInvite) {
      server.inviteCode = generateInviteCode();
    }

    scheduleSave();
    sendToUsers(server.memberIds, { type: 'server:updated', server });
    res.json({ server });
  });

  app.delete('/api/servers/:serverId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const idx = db.servers.findIndex((s) => s.id === req.params.serverId);
    if (idx === -1) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    const server = db.servers[idx];
    if (server.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the server owner can delete this server.' });
      return;
    }

    const memberIds = [...server.memberIds];
    const channelIds = new Set(
      db.channels.filter((c) => c.serverId === server.id).map((c) => c.id)
    );

    db.servers.splice(idx, 1);
    db.channels = db.channels.filter((c) => c.serverId !== server.id);
    db.messages = db.messages.filter(
      (m) => !(m.targetType === 'channel' && channelIds.has(m.targetId))
    );
    recordAuditLog({
      actor: user,
      action: 'server.deleted',
      targetType: 'server',
      targetId: server.id,
      targetLabel: server.name,
      details: `Deleted server "${server.name}".`,
    });
    scheduleSave();

    sendToUsers(memberIds, { type: 'server:deleted', serverId: server.id });
    res.json({ deleted: true, serverId: server.id });
  });

  app.post('/api/servers/join', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as { inviteCode?: string };
    const code = (body.inviteCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Please enter an invite code.' });
      return;
    }
    const server = db.servers.find((s) => s.inviteCode.toUpperCase() === code);
    if (!server) {
      res.status(404).json({ error: 'No server found with that invite code.' });
      return;
    }
    if (server.status !== 'active') {
      res.status(403).json({ error: `This server is currently ${server.status} and cannot accept new members.` });
      return;
    }
    const channels = db.channels.filter((c) => c.serverId === server.id);
    if (server.memberIds.includes(user.id)) {
      const members = db.users
        .filter((u) => server.memberIds.includes(u.id))
        .map(toPublicUser);
      res.json({ server, channels, members, alreadyMember: true });
      return;
    }

    server.memberIds.push(user.id);
    scheduleSave();

    const publicMember = toPublicUser(user);
    const members = db.users
      .filter((u) => server.memberIds.includes(u.id))
      .map(toPublicUser);

    sendToUsers(server.memberIds, {
      type: 'server:member_joined',
      server,
      member: publicMember,
    });

    res.json({ server, channels, members });
  });

  app.post('/api/servers/:serverId/leave', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server || !server.memberIds.includes(user.id)) {
      res.status(404).json({ error: 'Server membership not found' });
      return;
    }
    if (server.ownerId === user.id) {
      res.status(400).json({ error: 'Server owners cannot leave; delete the server instead.' });
      return;
    }
    const notifyIds = [...server.memberIds];
    server.memberIds = server.memberIds.filter((id) => id !== user.id);
    scheduleSave();
    sendToUsers(notifyIds, {
      type: 'server:member_left',
      serverId: server.id,
      userId: user.id,
    });
    res.json({ left: true, serverId: server.id });
  });

  // Channels CRUD
  app.post('/api/servers/:serverId/channels', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const server = db.servers.find((s) => s.id === req.params.serverId);
    if (!server) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    if (server.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the server owner can create channels.' });
      return;
    }

    const body = req.body as {
      name?: string;
      description?: string;
      permission?: ChannelPermission;
    };
    const name = sanitizeChannelName(body.name || '');
    const description = (body.description || '').trim().slice(0, 160);
    const permission: ChannelPermission =
      body.permission === 'owner_only' ? 'owner_only' : 'everyone';

    const channel: ChannelRecord = {
      id: generateId('chn'),
      serverId: server.id,
      name,
      description,
      permission,
      createdAt: new Date().toISOString(),
    };
    db.channels.push(channel);
    recordAuditLog({
      actor: user,
      action: 'channel.created',
      targetType: 'channel',
      targetId: channel.id,
      targetLabel: `#${channel.name}`,
      details: `Created channel #${channel.name} (${permission}) in "${server.name}".`,
    });
    scheduleSave();

    sendToUsers(server.memberIds, { type: 'channel:created', channel });
    res.status(201).json({ channel });
  });

  app.patch('/api/channels/:channelId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const channel = db.channels.find((c) => c.id === req.params.channelId);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    const server = db.servers.find((s) => s.id === channel.serverId);
    if (!server || server.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the server owner can edit channel settings.' });
      return;
    }

    const body = req.body as {
      name?: string;
      description?: string;
      permission?: ChannelPermission;
    };
    if (typeof body.name === 'string' && body.name.trim().length > 0) {
      channel.name = sanitizeChannelName(body.name);
    }
    if (typeof body.description === 'string') {
      channel.description = body.description.trim().slice(0, 160);
    }
    if (body.permission === 'everyone' || body.permission === 'owner_only') {
      channel.permission = body.permission;
    }

    recordAuditLog({
      actor: user,
      action: 'channel.updated',
      targetType: 'channel',
      targetId: channel.id,
      targetLabel: `#${channel.name}`,
      details: `Updated channel #${channel.name} (${channel.permission}) in "${server.name}".`,
    });
    scheduleSave();
    sendToUsers(server.memberIds, { type: 'channel:updated', channel });
    res.json({ channel });
  });

  app.delete('/api/channels/:channelId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const idx = db.channels.findIndex((c) => c.id === req.params.channelId);
    if (idx === -1) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    const channel = db.channels[idx];
    const server = db.servers.find((s) => s.id === channel.serverId);
    if (!server || server.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the server owner can delete channels.' });
      return;
    }
    const siblingCount = db.channels.filter((c) => c.serverId === server.id).length;
    if (siblingCount <= 1) {
      res.status(400).json({ error: 'A server must keep at least one channel.' });
      return;
    }

    db.channels.splice(idx, 1);
    db.messages = db.messages.filter(
      (m) => !(m.targetType === 'channel' && m.targetId === channel.id)
    );
    recordAuditLog({
      actor: user,
      action: 'channel.deleted',
      targetType: 'channel',
      targetId: channel.id,
      targetLabel: `#${channel.name}`,
      details: `Deleted channel #${channel.name} from "${server.name}".`,
    });
    scheduleSave();

    sendToUsers(server.memberIds, {
      type: 'channel:deleted',
      serverId: server.id,
      channelId: channel.id,
    });
    res.json({ deleted: true, channelId: channel.id });
  });

  // Messages
  app.get('/api/messages/:targetType/:targetId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const targetType = req.params.targetType;
    const targetId = req.params.targetId;
    if (targetType !== 'channel' && targetType !== 'dm') {
      res.status(400).json({ error: 'Invalid target type' });
      return;
    }
    const access = canAccessTarget(user.id, targetType, targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'You do not have access to this conversation.' });
      return;
    }

    const filtered = db.messages.filter(
      (m) => m.targetType === targetType && m.targetId === targetId
    );
    const recent = filtered.slice(-150);

    if (!db.readTimestamps[user.id]) db.readTimestamps[user.id] = {};
    db.readTimestamps[user.id][targetId] = new Date().toISOString();
    scheduleSave();

    res.json({ messages: recent });
  });

  app.post('/api/messages/:targetType/:targetId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const targetType = req.params.targetType;
    const targetId = req.params.targetId;
    if (targetType !== 'channel' && targetType !== 'dm') {
      res.status(400).json({ error: 'Invalid target type' });
      return;
    }
    const access = canAccessTarget(user.id, targetType, targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'You do not have access to post here.' });
      return;
    }
    if (targetType === 'channel' && access.server && access.server.status !== 'active') {
      res.status(403).json({
        error: `This server is currently ${access.server.status} and is read-only.`,
      });
      return;
    }
    if (
      targetType === 'channel' &&
      access.channel?.permission === 'owner_only' &&
      access.server?.ownerId !== user.id
    ) {
      res.status(403).json({
        error: 'This channel is restricted so only the server owner can send messages.',
      });
      return;
    }

    const body = req.body as {
      content?: string;
      imageUrl?: string | null;
      replyToId?: string | null;
      clientNonce?: string;
    };
    const content = (body.content || '').trim().slice(0, 2000);
    const imageUrl =
      typeof body.imageUrl === 'string' &&
      /^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(body.imageUrl)
        ? body.imageUrl
        : null;
    const clientNonce =
      typeof body.clientNonce === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(body.clientNonce)
        ? body.clientNonce
        : undefined;

    if (!content && !imageUrl) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    let replyTo: MessageReplyRef | null = null;
    if (body.replyToId) {
      const targetMsg = db.messages.find(
        (m) => m.id === body.replyToId && m.targetType === targetType && m.targetId === targetId
      );
      if (targetMsg) {
        const replyAuthor = db.users.find((u) => u.id === targetMsg.authorId);
        replyTo = {
          id: targetMsg.id,
          authorId: targetMsg.authorId,
          authorUsername: replyAuthor?.username || 'Member',
          content: targetMsg.content.slice(0, 140),
          hasImage: Boolean(targetMsg.imageUrl),
        };
      }
    }

    const now = new Date().toISOString();
    const message: MessageRecord = {
      id: generateId('msg'),
      ...(clientNonce ? { clientNonce } : {}),
      targetType,
      targetId,
      authorId: user.id,
      content,
      imageUrl,
      replyTo,
      reactions: [],
      editedAt: null,
      createdAt: now,
    };

    db.messages.push(message);
    if (!db.readTimestamps[user.id]) db.readTimestamps[user.id] = {};
    db.readTimestamps[user.id][targetId] = now;

    if (targetType === 'dm' && access.dm) {
      access.dm.lastMessageAt = now;
    }
    scheduleSave();

    const recipients =
      targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;

    sendToUsers(recipients, {
      type: 'message:created',
      message,
      serverId: access.server?.id,
    });

    res.status(201).json({ message });
  });

  app.patch('/api/messages/:messageId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const message = db.messages.find((m) => m.id === req.params.messageId);
    if (!message) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    if (message.authorId !== user.id) {
      res.status(403).json({ error: 'You can only edit your own messages.' });
      return;
    }
    const access = canAccessTarget(user.id, message.targetType, message.targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const body = req.body as { content?: string };
    const nextContent = (body.content || '').trim().slice(0, 2000);
    if (!nextContent && !message.imageUrl) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return;
    }

    message.content = nextContent;
    message.editedAt = new Date().toISOString();
    scheduleSave();

    const recipients =
      message.targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
    sendToUsers(recipients, { type: 'message:updated', message });
    res.json({ message });
  });

  app.delete('/api/messages/:messageId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const idx = db.messages.findIndex((m) => m.id === req.params.messageId);
    if (idx === -1) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    const message = db.messages[idx];
    if (message.authorId !== user.id) {
      res.status(403).json({ error: 'You can only delete your own messages.' });
      return;
    }
    const access = canAccessTarget(user.id, message.targetType, message.targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    db.messages.splice(idx, 1);
    scheduleSave();

    const recipients =
      message.targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
    sendToUsers(recipients, {
      type: 'message:deleted',
      messageId: message.id,
      targetType: message.targetType,
      targetId: message.targetId,
    });
    res.json({ deleted: true, messageId: message.id });
  });

  app.post('/api/messages/:messageId/reactions', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const message = db.messages.find((m) => m.id === req.params.messageId);
    if (!message) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    const access = canAccessTarget(user.id, message.targetType, message.targetId);
    if (!access.allowed) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const body = req.body as { emoji?: string };
    const emoji = (body.emoji || '').trim().slice(0, 12);
    if (!emoji) {
      res.status(400).json({ error: 'Emoji is required' });
      return;
    }

    let existingReaction = message.reactions.find((r) => r.emoji === emoji);
    if (!existingReaction) {
      existingReaction = { emoji, userIds: [user.id] };
      message.reactions.push(existingReaction);
    } else if (existingReaction.userIds.includes(user.id)) {
      existingReaction.userIds = existingReaction.userIds.filter((id) => id !== user.id);
      if (existingReaction.userIds.length === 0) {
        message.reactions = message.reactions.filter((r) => r.emoji !== emoji);
      }
    } else {
      existingReaction.userIds.push(user.id);
    }

    scheduleSave();
    const recipients =
      message.targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
    sendToUsers(recipients, { type: 'message:updated', message });
    res.json({ message });
  });

  app.post('/api/read/:targetId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const targetId = req.params.targetId;
    if (!db.readTimestamps[user.id]) db.readTimestamps[user.id] = {};
    db.readTimestamps[user.id][targetId] = new Date().toISOString();
    scheduleSave();
    res.json({ ok: true, targetId });
  });

  // Friends & Direct Messages
  app.post('/api/friends/request', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as { username?: string };
    const targetName = (body.username || '').trim().toLowerCase();
    if (!targetName) {
      res.status(400).json({ error: 'Enter a username to send a friend request.' });
      return;
    }
    const targetUser = db.users.find((u) => u.username.toLowerCase() === targetName);
    if (!targetUser) {
      res.status(404).json({ error: `No user found with username "${body.username}".` });
      return;
    }
    if (targetUser.id === user.id) {
      res.status(400).json({ error: 'You cannot add yourself as a friend.' });
      return;
    }

    const existing = db.friendships.find(
      (f) =>
        (f.requesterId === user.id && f.recipientId === targetUser.id) ||
        (f.requesterId === targetUser.id && f.recipientId === user.id)
    );
    if (existing) {
      if (existing.status === 'accepted') {
        res.status(409).json({ error: `You are already friends with ${targetUser.username}.` });
        return;
      }
      if (existing.requesterId === user.id) {
        res.status(409).json({ error: `Friend request already sent to ${targetUser.username}.` });
        return;
      }
      existing.status = 'accepted';
      let dmThread = db.dmThreads.find(
        (d) => d.participantIds.includes(user.id) && d.participantIds.includes(targetUser.id)
      );
      if (!dmThread) {
        const now = new Date().toISOString();
        dmThread = {
          id: generateId('dm'),
          participantIds: [user.id, targetUser.id],
          lastMessageAt: now,
          createdAt: now,
        };
        db.dmThreads.push(dmThread);
      }
      scheduleSave();
      sendToUsers([user.id], {
        type: 'friend:updated',
        friendship: existing,
        user: toPublicUser(targetUser),
        dmThread,
      });
      sendToUsers([targetUser.id], {
        type: 'friend:updated',
        friendship: existing,
        user: toPublicUser(user),
        dmThread,
      });
      res.json({ friendship: existing, targetUser: toPublicUser(targetUser), dmThread });
      return;
    }

    const friendship: FriendshipRecord = {
      id: generateId('fr'),
      requesterId: user.id,
      recipientId: targetUser.id,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.friendships.push(friendship);
    scheduleSave();

    sendToUsers([targetUser.id], {
      type: 'friend:requested',
      friendship,
      fromUser: toPublicUser(user),
    });

    res.status(201).json({ friendship, targetUser: toPublicUser(targetUser) });
  });

  app.post('/api/friends/:friendshipId/accept', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const friendship = db.friendships.find((f) => f.id === req.params.friendshipId);
    if (!friendship) {
      res.status(404).json({ error: 'Friend request not found' });
      return;
    }
    if (friendship.recipientId !== user.id) {
      res.status(403).json({ error: 'Only the recipient can accept this friend request.' });
      return;
    }
    friendship.status = 'accepted';
    let dmThread = db.dmThreads.find(
      (d) =>
        d.participantIds.includes(friendship.requesterId) &&
        d.participantIds.includes(friendship.recipientId)
    );
    if (!dmThread) {
      const now = new Date().toISOString();
      dmThread = {
        id: generateId('dm'),
        participantIds: [friendship.requesterId, friendship.recipientId],
        lastMessageAt: now,
        createdAt: now,
      };
      db.dmThreads.push(dmThread);
    }
    scheduleSave();

    const requester = db.users.find((u) => u.id === friendship.requesterId);
    if (requester) {
      sendToUsers([requester.id], {
        type: 'friend:updated',
        friendship,
        user: toPublicUser(user),
        dmThread,
      });
      sendToUsers([user.id], {
        type: 'friend:updated',
        friendship,
        user: toPublicUser(requester),
        dmThread,
      });
    }
    res.json({ friendship, dmThread });
  });

  app.post('/api/friends/:friendshipId/reject', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const idx = db.friendships.findIndex((f) => f.id === req.params.friendshipId);
    if (idx === -1) {
      res.status(404).json({ error: 'Friend request not found' });
      return;
    }
    const friendship = db.friendships[idx];
    if (friendship.recipientId !== user.id && friendship.requesterId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    db.friendships.splice(idx, 1);
    scheduleSave();

    sendToUsers([friendship.requesterId], {
      type: 'friend:removed',
      friendshipId: friendship.id,
      otherUserId: friendship.recipientId,
    });
    sendToUsers([friendship.recipientId], {
      type: 'friend:removed',
      friendshipId: friendship.id,
      otherUserId: friendship.requesterId,
    });

    res.json({ removed: true, friendshipId: friendship.id });
  });

  app.delete('/api/friends/:friendUserId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const targetId = req.params.friendUserId;
    const idx = db.friendships.findIndex(
      (f) =>
        (f.requesterId === user.id && f.recipientId === targetId) ||
        (f.requesterId === targetId && f.recipientId === user.id)
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Friendship not found' });
      return;
    }
    const friendship = db.friendships[idx];
    db.friendships.splice(idx, 1);
    scheduleSave();

    sendToUsers([user.id], {
      type: 'friend:removed',
      friendshipId: friendship.id,
      otherUserId: targetId,
    });
    sendToUsers([targetId], {
      type: 'friend:removed',
      friendshipId: friendship.id,
      otherUserId: user.id,
    });
    res.json({ removed: true });
  });

  app.post('/api/dms/open', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const body = req.body as { targetUserId?: string };
    const targetUserId = body.targetUserId || '';
    const targetUser = db.users.find((u) => u.id === targetUserId);
    if (!targetUser || targetUser.id === user.id) {
      res.status(404).json({ error: 'Target user not found' });
      return;
    }

    const isFriend = db.friendships.some(
      (f) =>
        f.status === 'accepted' &&
        ((f.requesterId === user.id && f.recipientId === targetUserId) ||
          (f.requesterId === targetUserId && f.recipientId === user.id))
    );
    const sharesServer = db.servers.some(
      (s) => s.memberIds.includes(user.id) && s.memberIds.includes(targetUserId)
    );
    if (!isFriend && !sharesServer) {
      res.status(403).json({
        error: 'You must be friends or share a server to open a direct message.',
      });
      return;
    }

    let thread = db.dmThreads.find(
      (d) => d.participantIds.includes(user.id) && d.participantIds.includes(targetUserId)
    );
    if (!thread) {
      const now = new Date().toISOString();
      thread = {
        id: generateId('dm'),
        participantIds: [user.id, targetUserId],
        lastMessageAt: now,
        createdAt: now,
      };
      db.dmThreads.push(thread);
      scheduleSave();
      sendToUsers([user.id, targetUserId], {
        type: 'dm:created',
        thread,
        users: [toPublicUser(user), toPublicUser(targetUser)],
      });
    }

    res.json({ thread, targetUser: toPublicUser(targetUser) });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname !== '/ws') {
      return;
    }
    const cookies = parseCookies(request.headers.cookie);
    const token = reqUrl.searchParams.get('token') || cookies[SESSION_COOKIE_NAME] || '';
    const userId = verifyToken(token);
    const user = userId ? db.users.find((u) => u.id === userId) : undefined;
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, user);
    });
  });

  wss.on('connection', (ws: WebSocket, user: StoredUser) => {
    let sockets = userSockets.get(user.id);
    const wasOffline = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set<WebSocket>();
      userSockets.set(user.id, sockets);
    }
    sockets.add(ws);

    if (wasOffline) {
      sendToUsers(getRelatedUserIds(user.id), {
        type: 'presence:changed',
        userId: user.id,
        effectiveStatus: getEffectiveStatus(user),
      });
    }

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string };
        if (parsed.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed pings
      }
    });

    ws.on('close', () => {
      const current = userSockets.get(user.id);
      if (current) {
        current.delete(ws);
        if (current.size === 0) {
          userSockets.delete(user.id);
          sendToUsers(getRelatedUserIds(user.id), {
            type: 'presence:changed',
            userId: user.id,
            effectiveStatus: 'offline',
          });
        }
      }
    });
  });

  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status) || 500
        : 500;
    const message =
      status === 400
        ? 'Malformed JSON request payload.'
        : err instanceof Error && status < 500
        ? err.message
        : 'Internal server error.';
    res.status(status).json({ error: message });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXORA CHAT server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
