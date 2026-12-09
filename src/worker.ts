import { verifyFirebaseIdToken } from './lib/firebaseVerify.ts';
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
} from './types.ts';

interface CfWebSocket {
  accept?: () => void;
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  readonly readyState: number;
}

interface CfDurableObjectStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T = unknown>(key: string, value: T): Promise<void>;
  delete(key: string | string[]): Promise<boolean | number>;
}

interface CfDurableObjectState {
  storage: CfDurableObjectStorage;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
  acceptWebSocket(ws: CfWebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): CfWebSocket[];
}

interface CfDurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

interface CfDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): CfDurableObjectStub;
}

interface CfAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS?: CfAssetsFetcher;
  NEXORA_STORE?: CfDurableObjectNamespace;
  SESSION_SECRET?: string;
  PLATFORM_OWNER_PASSCODE?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  APP_URL?: string;
  ALLOWED_ORIGINS?: string;
}

const SESSION_COOKIE_NAME = 'nexora_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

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

declare const WebSocketPair: {
  new (): { 0: CfWebSocket; 1: CfWebSocket };
};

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

const PRESET_AVATARS = [
  '/src/assets/images/avatar_preset_indigo_1796781628004.jpg',
  '/src/assets/images/avatar_preset_cobalt_1796781626593.jpg',
  '/src/assets/images/avatar_preset_violet_1796781626933.jpg',
];

const SERVER_COLORS = ['#6D5DF6', '#3B82F6', '#7C3AED', '#2563EB', '#4F46E5', '#6366F1'];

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

const CHUNK_SIZE = 60_000;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const len = Math.floor(hex.length / 2);
  const buffer = new ArrayBuffer(len);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

async function hmacSha256Raw(secret: string, message: string): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return new Uint8Array(sig as ArrayBuffer);
}

async function hashPassword(password: string, existingSalt?: string): Promise<{ salt: string; hash: string }> {
  const saltBytes = existingSalt
    ? hexToBytes(existingSalt)
    : crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const salt = existingSalt || bytesToHex(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    salt,
    hash: `pbkdf2$${bytesToHex(new Uint8Array(bits))}`,
  };
}

async function verifyPassword(password: string, salt: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith('pbkdf2$')) return false;
  const derived = await hashPassword(password, salt);
  return constantTimeEqualStrings(derived.hash, storedHash);
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = crypto.getRandomValues(new Uint8Array(6));
  let out = 'NX-';
  for (let i = 0; i < 6; i++) {
    out += chars[rand[i] % chars.length];
  }
  return out;
}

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

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }
  return pathname;
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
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

function isSecureWorkerRequest(request: Request, env: WorkerEnv): boolean {
  const forwardedProto = request.headers.get('X-Forwarded-Proto');
  if (forwardedProto && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  try {
    if (new URL(request.url).protocol === 'https:') return true;
  } catch {
    // Ignore malformed URL
  }
  return Boolean(env.APP_URL?.trim().startsWith('https://'));
}

function sessionCookieHeader(
  request: Request,
  env: WorkerEnv,
  token: string,
  clear = false
): string {
  const secure = isSecureWorkerRequest(request, env);
  const expiresAt = clear
    ? 'Thu, 01 Jan 1970 00:00:00 GMT'
    : new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toUTCString();
  const attrs = [
    `${SESSION_COOKIE_NAME}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${clear ? 0 : SESSION_MAX_AGE_SECONDS}`,
    `Expires=${expiresAt}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure', 'Partitioned');
  }
  return attrs.join('; ');
}

function isAllowedWorkerCorsOrigin(
  origin: string | null,
  requestUrl: URL,
  env: WorkerEnv
): boolean {
  if (!origin) return false;
  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(origin).origin;
  } catch {
    return false;
  }
  if (normalizedOrigin === requestUrl.origin) {
    return true;
  }
  if (env.APP_URL?.trim()) {
    try {
      if (normalizedOrigin === new URL(env.APP_URL.trim()).origin) return true;
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const extra = (env.ALLOWED_ORIGINS || '')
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

function buildCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin');
  const url = new URL(request.url);
  if (!origin || !isAllowedWorkerCorsOrigin(origin, url, env)) {
    return {};
  }
  return {
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    'Access-Control-Max-Age': '86400',
  };
}

function withCors(response: Response, request: Request, env: WorkerEnv): Response {
  const cors = buildCorsHeaders(request, env);
  const entries = Object.entries(cors);
  if (entries.length === 0) return response;
  const headers = new Headers(response.headers);
  for (const [k, v] of entries) {
    if (k.toLowerCase() === 'vary') {
      headers.append(k, v);
    } else {
      headers.set(k, v);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function methodNotAllowed(allowed: string[]): Response {
  return jsonResponse(
    { error: `Method not allowed. Supported methods: ${allowed.join(', ')}` },
    405,
    { Allow: allowed.join(', ') }
  );
}

async function readJsonBody<T>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function putChunkedString(
  storage: CfDurableObjectStorage,
  prefix: string,
  value: string
): Promise<void> {
  const prevCount = (await storage.get<number>(`${prefix}:count`)) || 0;
  const totalChunks = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
  for (let i = 0; i < totalChunks; i++) {
    await storage.put(`${prefix}:${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
  }
  await storage.put(`${prefix}:count`, totalChunks);
  for (let i = totalChunks; i < prevCount; i++) {
    await storage.delete(`${prefix}:${i}`);
  }
}

async function getChunkedString(storage: CfDurableObjectStorage, prefix: string): Promise<string | null> {
  const count = await storage.get<number>(`${prefix}:count`);
  if (!count || count <= 0) return null;
  let result = '';
  for (let i = 0; i < count; i++) {
    const part = await storage.get<string>(`${prefix}:${i}`);
    if (typeof part !== 'string') return null;
    result += part;
  }
  return result;
}

export class NexoraStoreDO {
  private ctx: CfDurableObjectState;
  private env: WorkerEnv;
  private db: DatabaseSchema = structuredClone(DEFAULT_DB);
  private sessionSecret = '';
  private loaded = false;
  private saveQueue: Promise<void> = Promise.resolve();

  constructor(ctx: CfDurableObjectState, env: WorkerEnv) {
    this.ctx = ctx;
    this.env = env;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      if (this.loaded) return;
      const envSecret = this.env.SESSION_SECRET?.trim();
      if (envSecret && envSecret.length >= 16) {
        this.sessionSecret = envSecret;
      } else {
        const storedSecret = await this.ctx.storage.get<string>('nexora_session_secret');
        if (storedSecret && storedSecret.length >= 32) {
          this.sessionSecret = storedSecret;
        } else {
          const generated = bytesToHex(crypto.getRandomValues(new Uint8Array(new ArrayBuffer(32))));
          await this.ctx.storage.put('nexora_session_secret', generated);
          this.sessionSecret = generated;
        }
      }

      const rawDb = await getChunkedString(this.ctx.storage, 'nexora_db_v1');
      if (rawDb) {
        try {
          const parsed = JSON.parse(rawDb) as Partial<DatabaseSchema>;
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
                  s.visibility === 'public' || s.visibility === 'private' ? s.visibility : 'private',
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

          this.db = {
            users,
            servers,
            channels: Array.isArray(parsed.channels) ? parsed.channels : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
            friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
            dmThreads: Array.isArray(parsed.dmThreads) ? parsed.dmThreads : [],
            readTimestamps:
              parsed.readTimestamps && typeof parsed.readTimestamps === 'object'
                ? parsed.readTimestamps
                : {},
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
            ownerBootstrap,
            verifiedOwnerIds,
            purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
          };
        } catch {
          this.db = structuredClone(DEFAULT_DB);
        }
      }
      this.loaded = true;
    });
  }

  private async saveDb(): Promise<void> {
    const run = this.saveQueue.then(() =>
      putChunkedString(this.ctx.storage, 'nexora_db_v1', JSON.stringify(this.db))
    );
    this.saveQueue = run.catch(() => {});
    await run;
  }

  private isSocketOnline(userId: string): boolean {
    return this.ctx.getWebSockets(userId).length > 0;
  }

  private getEffectiveStatus(user: StoredUser): PresenceStatus {
    if (!this.isSocketOnline(user.id)) return 'offline';
    if (user.statusPreference === 'offline') return 'offline';
    return user.statusPreference || 'online';
  }

  private isVerifiedPlatformOwner(user: StoredUser): boolean {
    if (user.platformRole !== 'platform_owner') return false;
    return (
      this.db.verifiedOwnerIds.includes(user.id) ||
      this.db.ownerBootstrap?.claimedByUserId === user.id
    );
  }

  private getEffectiveEntitlements(user: StoredUser): PremiumFeatureKey[] {
    if (this.isVerifiedPlatformOwner(user)) {
      return [...ALL_PREMIUM_FEATURES];
    }
    return [...new Set(user.entitlements)];
  }

  private hasPremiumFeature(user: StoredUser, feature: PremiumFeatureKey): boolean {
    if (this.isVerifiedPlatformOwner(user)) return true;
    return user.entitlements.includes(feature);
  }

  private toPublicUser(user: StoredUser): PublicUser {
    return {
      id: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      bannerUrl: user.bannerUrl,
      profileTheme: user.profileTheme,
      avatarDecoration: user.avatarDecoration,
      bio: user.bio,
      platformRole: user.platformRole,
      isVerifiedOwner: this.isVerifiedPlatformOwner(user),
      entitlements: this.getEffectiveEntitlements(user),
      statusPreference: user.statusPreference,
      effectiveStatus: this.getEffectiveStatus(user),
      createdAt: user.createdAt,
    };
  }

  private getRelatedUserIds(userId: string): Set<string> {
    const related = new Set<string>([userId]);
    for (const srv of this.db.servers) {
      if (srv.memberIds.includes(userId)) {
        for (const m of srv.memberIds) related.add(m);
      }
    }
    for (const fr of this.db.friendships) {
      if (fr.requesterId === userId) related.add(fr.recipientId);
      if (fr.recipientId === userId) related.add(fr.requesterId);
    }
    for (const dm of this.db.dmThreads) {
      if (dm.participantIds.includes(userId)) {
        related.add(dm.participantIds[0]);
        related.add(dm.participantIds[1]);
      }
    }
    return related;
  }

  private sendToUsers(userIds: Iterable<string>, event: WsServerEvent): void {
    const encoded = JSON.stringify(event);
    const sent = new Set<string>();
    for (const uid of userIds) {
      if (sent.has(uid)) continue;
      sent.add(uid);
      for (const sock of this.ctx.getWebSockets(uid)) {
        try {
          sock.send(encoded);
        } catch {
          // Ignore stale sockets
        }
      }
    }
  }

  private async signToken(userId: string): Promise<string> {
    const payloadJson = JSON.stringify({ uid: userId, iat: Date.now() });
    const payload = toBase64Url(new TextEncoder().encode(payloadJson));
    const sigBytes = await hmacSha256Raw(this.sessionSecret, payload);
    return `${payload}.${toBase64Url(sigBytes)}`;
  }

  private async verifyToken(token: string): Promise<string | null> {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedBytes = await hmacSha256Raw(this.sessionSecret, payload);
    const expectedSig = toBase64Url(expectedBytes);
    if (!constantTimeEqualStrings(sig, expectedSig)) {
      return null;
    }
    try {
      const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as {
        uid?: string;
      };
      return typeof parsed.uid === 'string' ? parsed.uid : null;
    } catch {
      return null;
    }
  }

  private async authenticateRequest(
    request: Request
  ): Promise<{ user: StoredUser | null; csrfRejected?: boolean }> {
    const header = request.headers.get('Authorization') || '';
    const bearerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const cookies = parseCookies(request.headers.get('Cookie'));
    const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
    const token = bearerToken || cookieToken;
    if (!token) return { user: null };

    const method = request.method.toUpperCase();
    if (!bearerToken && cookieToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const requestedWith = request.headers.get('X-Requested-With');
      const origin = request.headers.get('Origin');
      if (
        requestedWith !== 'XMLHttpRequest' &&
        !isAllowedWorkerCorsOrigin(origin, new URL(request.url), this.env)
      ) {
        return { user: null, csrfRejected: true };
      }
    }

    const userId = await this.verifyToken(token);
    if (!userId) return { user: null };
    return { user: this.db.users.find((u) => u.id === userId) || null };
  }

  private recordAuditLog(params: {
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
    this.db.auditLogs.unshift(entry);
    if (this.db.auditLogs.length > 1000) {
      this.db.auditLogs.length = 1000;
    }
  }

  private canAccessTarget(
    userId: string,
    targetType: 'channel' | 'dm',
    targetId: string
  ): { allowed: boolean; server?: ServerRecord; channel?: ChannelRecord; dm?: DmThreadRecord } {
    if (targetType === 'channel') {
      const channel = this.db.channels.find((c) => c.id === targetId);
      if (!channel) return { allowed: false };
      const server = this.db.servers.find((s) => s.id === channel.serverId);
      if (!server || !server.memberIds.includes(userId)) return { allowed: false };
      return { allowed: true, server, channel };
    }
    const dm = this.db.dmThreads.find((d) => d.id === targetId);
    if (!dm || !dm.participantIds.includes(userId)) return { allowed: false };
    return { allowed: true, dm };
  }

  private computeUnreadCounts(userId: string): Record<string, number> {
    const userReads = this.db.readTimestamps[userId] || {};
    const counts: Record<string, number> = {};

    const memberServerIds = new Set(
      this.db.servers.filter((s) => s.memberIds.includes(userId)).map((s) => s.id)
    );
    const accessibleChannelIds = new Set(
      this.db.channels.filter((c) => memberServerIds.has(c.serverId)).map((c) => c.id)
    );
    const accessibleDmIds = new Set(
      this.db.dmThreads.filter((d) => d.participantIds.includes(userId)).map((d) => d.id)
    );

    for (const msg of this.db.messages) {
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

  private async verifyStripeSignatureHeader(
    rawBody: string,
    sigHeader: string,
    webhookSecret: string
  ): Promise<boolean> {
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

    const expectedHex = bytesToHex(await hmacSha256Raw(webhookSecret, `${timestampStr}.${rawBody}`));
    return signatures.some((sig) => constantTimeEqualStrings(sig.toLowerCase(), expectedHex));
  }

  private async grantVerifiedPurchase(params: {
    userId: string;
    sku: StoreSku;
    sessionId: string;
    amountTotal: number;
    currency: string;
  }): Promise<{ user: StoredUser; purchase: PurchaseRecord } | null> {
    const existingPurchase = this.db.purchases.find(
      (p) => p.paymentSessionId === params.sessionId
    );
    const user = this.db.users.find((u) => u.id === params.userId);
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

    this.db.purchases.unshift(purchase);
    this.recordAuditLog({
      actor: user,
      action: 'store.purchase_verified',
      targetType: 'store',
      targetId: purchase.id,
      targetLabel: item.title,
      details: `Verified Stripe payment (${(params.amountTotal / 100).toFixed(2)} ${params.currency.toUpperCase()}) for ${item.sku}.`,
    });
    await this.saveDb();

    const pub = this.toPublicUser(user);
    this.sendToUsers(this.getRelatedUserIds(user.id), { type: 'user:updated', user: pub });
    return { user, purchase };
  }

  private generateUniqueUsername(preferredRaw: string, emailFallback: string | null): string {
    const baseRaw = preferredRaw || (emailFallback ? emailFallback.split('@')[0] : 'member');
    let base = baseRaw
      .trim()
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 20);
    if (base.length < 2) base = 'nexora_user';
    if (!this.db.users.some((u) => u.username.toLowerCase() === base.toLowerCase())) {
      return base;
    }
    for (let i = 1; i <= 999; i++) {
      const candidate = `${base.slice(0, 19)}_${i}`;
      if (!this.db.users.some((u) => u.username.toLowerCase() === candidate.toLowerCase())) {
        return candidate;
      }
    }
    return `user_${crypto.randomUUID().slice(0, 8)}`;
  }

  async webSocketMessage(ws: CfWebSocket, message: string | ArrayBuffer): Promise<void> {
    try {
      const text =
        typeof message === 'string' ? message : new TextDecoder().decode(new Uint8Array(message));
      const parsed = JSON.parse(text) as { type?: string };
      if (parsed.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch {
      // Ignore malformed pings
    }
  }

  async webSocketClose(ws: CfWebSocket): Promise<void> {
    await this.ensureLoaded();
    for (const user of this.db.users) {
      const sockets = this.ctx.getWebSockets(user.id);
      if (sockets.length === 0) continue;
      // Check if remaining open sockets exist excluding ws
      const activeOthers = sockets.filter((s) => s !== ws && s.readyState === 1);
      if (sockets.includes(ws) && activeOthers.length === 0) {
        this.sendToUsers(this.getRelatedUserIds(user.id), {
          type: 'presence:changed',
          userId: user.id,
          effectiveStatus: 'offline',
        });
      }
    }
  }

  async webSocketError(ws: CfWebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  async fetch(request: Request): Promise<Response> {
    try {
      const response = await this.handleFetch(request);
      if (response.status === 101) return response;
      return withCors(response, request, this.env);
    } catch (err) {
      console.error('NexoraStoreDO unhandled error:', err);
      return withCors(
        jsonResponse({ error: 'Internal server error processing request.' }, 500),
        request,
        this.env
      );
    }
  }

  private async handleFetch(request: Request): Promise<Response> {
    await this.ensureLoaded();

    const url = new URL(request.url);
    const pathname = normalizePathname(url.pathname);
    const method = request.method.toUpperCase();

    // Handle CORS preflight cleanly for all API & upload routes
    if (method === 'OPTIONS' && (pathname.startsWith('/api/') || pathname === '/api' || pathname.startsWith('/uploads/'))) {
      return new Response(null, { status: 204 });
    }

    // WebSocket Upgrade
    if (pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return jsonResponse({ error: 'WebSocket upgrade required.' }, 426);
      }
      const cookies = parseCookies(request.headers.get('Cookie'));
      const token = url.searchParams.get('token') || cookies[SESSION_COOKIE_NAME] || '';
      const userId = await this.verifyToken(token);
      const user = userId ? this.db.users.find((u) => u.id === userId) : undefined;
      if (!user) {
        return jsonResponse({ error: 'Unauthorized WebSocket session.' }, 401);
      }

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      const wasOffline = !this.isSocketOnline(user.id);

      this.ctx.acceptWebSocket(server, [user.id]);

      if (wasOffline) {
        this.sendToUsers(this.getRelatedUserIds(user.id), {
          type: 'presence:changed',
          userId: user.id,
          effectiveStatus:
            user.statusPreference === 'offline' ? 'offline' : user.statusPreference || 'online',
        });
      }

      return new Response(null, {
        status: 101,
        webSocket: client,
      } as unknown as ResponseInit);
    }

    // Serve uploaded files from chunked Durable Object storage
    if (pathname.startsWith('/uploads/')) {
      if (method !== 'GET' && method !== 'HEAD') {
        return methodNotAllowed(['GET', 'HEAD']);
      }
      const filename = pathname.slice('/uploads/'.length);
      if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(filename)) {
        return jsonResponse({ error: 'Invalid filename' }, 400);
      }
      const meta = await this.ctx.storage.get<{ contentType: string }>(`upload_meta:${filename}`);
      const rawB64 = await getChunkedString(this.ctx.storage, `upload_data:${filename}`);
      if (!meta || !rawB64) {
        return jsonResponse({ error: 'File not found' }, 404);
      }
      const bytes = base64ToBytes(rawB64);
      return new Response(method === 'HEAD' ? null : bytes, {
        status: 200,
        headers: {
          'Content-Type': meta.contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    // Health & Auth Config
    if (pathname === '/api/health') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      return jsonResponse({ ok: true, service: 'nexora-chat', runtime: 'cloudflare-workers' });
    }

    if (pathname === '/api/auth/config') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      const projectId = (
        this.env.FIREBASE_PROJECT_ID ||
        this.env.VITE_FIREBASE_PROJECT_ID ||
        ''
      ).trim();
      return jsonResponse({ firebaseConfigured: Boolean(projectId) });
    }

    // Stripe Webhook
    if (pathname === '/api/store/webhook') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const webhookSecret = this.env.STRIPE_WEBHOOK_SECRET?.trim();
      const sigHeader = request.headers.get('stripe-signature') || '';
      const rawBody = await request.text();
      if (!webhookSecret || !sigHeader || !rawBody) {
        return jsonResponse({ error: 'Webhook verification unavailable' }, 400);
      }
      if (!(await this.verifyStripeSignatureHeader(rawBody, sigHeader, webhookSecret))) {
        return jsonResponse({ error: 'Invalid webhook signature' }, 400);
      }
      try {
        const evt = JSON.parse(rawBody) as {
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
            await this.grantVerifiedPurchase({
              userId: obj.metadata.userId,
              sku: obj.metadata.sku as StoreSku,
              sessionId: obj.id,
              amountTotal: obj.amount_total,
              currency: obj.currency || 'usd',
            });
          }
        }
        return jsonResponse({ received: true });
      } catch {
        return jsonResponse({ error: 'Malformed webhook payload' }, 400);
      }
    }

    // Auth: Register
    if (pathname === '/api/auth/register') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{
        username?: string;
        email?: string;
        password?: string;
        avatarUrl?: string;
      }>(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const username = (body.username || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const password = body.password || '';

      if (username.length < 2 || username.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
        return jsonResponse(
          {
            error:
              'Username must be 2–24 characters using letters, numbers, underscores, dots, or hyphens.',
          },
          400
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Please provide a valid email address.' }, 400);
      }
      if (password.length < 6 || password.length > 128) {
        return jsonResponse({ error: 'Password must be between 6 and 128 characters.' }, 400);
      }
      if (this.db.users.some((u) => u.email === email)) {
        return jsonResponse({ error: 'An account with this email already exists.' }, 409);
      }
      if (this.db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
        return jsonResponse({ error: 'That username is already taken.' }, 409);
      }

      const { salt, hash } = await hashPassword(password);
      const avatarChoice =
        body.avatarUrl && PRESET_AVATARS.includes(body.avatarUrl)
          ? body.avatarUrl
          : PRESET_AVATARS[this.db.users.length % PRESET_AVATARS.length];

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

      this.db.users.push(newUser);
      await this.saveDb();

      const token = await this.signToken(newUser.id);
      return jsonResponse(
        { token, user: this.toPublicUser(newUser) },
        201,
        { 'Set-Cookie': sessionCookieHeader(request, this.env, token) }
      );
    }

    // Auth: Login
    if (pathname === '/api/auth/login') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{ identifier?: string; password?: string }>(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const identifier = (body.identifier || '').trim().toLowerCase();
      const password = body.password || '';
      if (!identifier || !password) {
        return jsonResponse({ error: 'Email/username and password are required.' }, 400);
      }

      const user = this.db.users.find(
        (u) => u.email === identifier || u.username.toLowerCase() === identifier
      );
      if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) {
        return jsonResponse(
          { error: 'Invalid credentials. Please check your login details.' },
          401
        );
      }

      const token = await this.signToken(user.id);
      return jsonResponse(
        { token, user: this.toPublicUser(user) },
        200,
        { 'Set-Cookie': sessionCookieHeader(request, this.env, token) }
      );
    }

    // Auth: Firebase ID Token Exchange
    if (pathname === '/api/auth/firebase') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{
        idToken?: string;
        username?: string;
        avatarUrl?: string;
      }>(request);
      if (!body || !body.idToken) {
        return jsonResponse({ error: 'Firebase ID token is required.' }, 400);
      }
      const projectId = (
        this.env.FIREBASE_PROJECT_ID ||
        this.env.VITE_FIREBASE_PROJECT_ID ||
        ''
      ).trim();
      if (!projectId) {
        return jsonResponse(
          { error: 'FIREBASE_PROJECT_ID is not configured on the backend.' },
          503
        );
      }

      let verified;
      try {
        verified = await verifyFirebaseIdToken(body.idToken, projectId);
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Invalid Firebase token.' },
          401
        );
      }

      let user = this.db.users.find(
        (u) => u.firebaseUid === verified.uid || (verified.email && u.email === verified.email)
      );

      if (!user) {
        const chosenName = this.generateUniqueUsername(
          body.username || verified.name || '',
          verified.email
        );
        const avatarChoice =
          body.avatarUrl && PRESET_AVATARS.includes(body.avatarUrl)
            ? body.avatarUrl
            : PRESET_AVATARS[this.db.users.length % PRESET_AVATARS.length];
        const randomSecret = bytesToHex(crypto.getRandomValues(new Uint8Array(new ArrayBuffer(24))));
        const { salt, hash } = await hashPassword(randomSecret);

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
        this.db.users.push(user);
        await this.saveDb();
      } else if (!user.firebaseUid) {
        user.firebaseUid = verified.uid;
        await this.saveDb();
      }

      const token = await this.signToken(user.id);
      return jsonResponse(
        { token, user: this.toPublicUser(user) },
        200,
        { 'Set-Cookie': sessionCookieHeader(request, this.env, token) }
      );
    }

    // Auth: Logout (always clears persistent session cookie)
    if (pathname === '/api/auth/logout') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      return jsonResponse(
        { ok: true },
        200,
        { 'Set-Cookie': sessionCookieHeader(request, this.env, '', true) }
      );
    }

    // All remaining /api/* routes require authentication
    const authResult = await this.authenticateRequest(request);
    if (authResult.csrfRejected) {
      return jsonResponse({ error: 'Cross-site request rejected.' }, 403);
    }
    const user = authResult.user;
    if (!user) {
      return jsonResponse({ error: 'Authentication required' }, 401);
    }

    if (pathname === '/api/auth/me') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      return jsonResponse({ user: this.toPublicUser(user) });
    }

    // Uploads
    if (pathname === '/api/uploads') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{
        dataUrl?: string;
        purpose?: 'chat' | 'avatar' | 'banner' | 'server_icon';
      }>(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      if (body.purpose === 'avatar' && !this.hasPremiumFeature(user, 'custom_avatar')) {
        return jsonResponse(
          { error: 'Custom profile picture uploads require the Custom Profile Picture Premium feature.' },
          403
        );
      }
      if (body.purpose === 'banner' && !this.hasPremiumFeature(user, 'profile_banner')) {
        return jsonResponse(
          { error: 'Custom profile banner uploads require the Custom Profile Banner Premium feature.' },
          403
        );
      }

      const dataUrl = body.dataUrl || '';
      const match = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(
        dataUrl
      );
      if (!match) {
        return jsonResponse(
          { error: 'Unsupported image format. Please use PNG, JPG, WEBP, or GIF.' },
          400
        );
      }
      const mimeType = match[1];
      const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
      const bytes = base64ToBytes(match[3]);
      if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) {
        return jsonResponse({ error: 'Image must be smaller than 5 MB.' }, 400);
      }
      const filename = `${crypto.randomUUID().replace(/-/g, '')}.${ext}`;
      await this.ctx.storage.put(`upload_meta:${filename}`, { contentType: mimeType });
      await putChunkedString(this.ctx.storage, `upload_data:${filename}`, bytesToBase64(bytes));
      return jsonResponse({ url: `/uploads/${filename}` }, 201);
    }

    // Profile Update
    if (pathname === '/api/profile') {
      if (method !== 'PATCH') return methodNotAllowed(['PATCH']);
      const body = await readJsonBody<{
        username?: string;
        bio?: string;
        avatarUrl?: string;
        bannerUrl?: string | null;
        profileTheme?: ProfileThemeId;
        avatarDecoration?: AvatarDecorationId;
        statusPreference?: PresenceStatus;
      }>(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      if (typeof body.username === 'string') {
        const nextName = body.username.trim();
        if (nextName.length < 2 || nextName.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(nextName)) {
          return jsonResponse(
            {
              error:
                'Username must be 2–24 characters using letters, numbers, underscores, dots, or hyphens.',
            },
            400
          );
        }
        if (
          this.db.users.some(
            (u) => u.id !== user.id && u.username.toLowerCase() === nextName.toLowerCase()
          )
        ) {
          return jsonResponse({ error: 'That username is already taken.' }, 409);
        }
        user.username = nextName;
      }

      if (typeof body.bio === 'string') {
        user.bio = body.bio.trim().slice(0, 140);
      }

      if (typeof body.avatarUrl === 'string') {
        const avatarPath = body.avatarUrl.trim();
        if (PRESET_AVATARS.includes(avatarPath)) {
          user.avatarUrl = avatarPath;
        } else if (/^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(avatarPath)) {
          if (!this.hasPremiumFeature(user, 'custom_avatar')) {
            return jsonResponse(
              { error: 'Custom profile pictures require Premium or Platform Owner access.' },
              403
            );
          }
          user.avatarUrl = avatarPath;
        } else {
          return jsonResponse({ error: 'Invalid avatar image path.' }, 400);
        }
      }

      if (body.bannerUrl === null) {
        user.bannerUrl = null;
      } else if (typeof body.bannerUrl === 'string') {
        const bUrl = body.bannerUrl.trim();
        if (/^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(bUrl)) {
          if (!this.hasPremiumFeature(user, 'profile_banner')) {
            return jsonResponse(
              { error: 'Custom profile banners require Premium or Platform Owner access.' },
              403
            );
          }
          user.bannerUrl = bUrl;
        } else {
          return jsonResponse({ error: 'Invalid banner image path.' }, 400);
        }
      }

      if (typeof body.profileTheme === 'string') {
        if (!VALID_THEMES.includes(body.profileTheme)) {
          return jsonResponse({ error: 'Invalid profile theme.' }, 400);
        }
        if (body.profileTheme !== 'default' && !this.hasPremiumFeature(user, 'profile_theme')) {
          return jsonResponse(
            { error: 'Custom profile themes require Premium or Platform Owner access.' },
            403
          );
        }
        user.profileTheme = body.profileTheme;
      }

      if (typeof body.avatarDecoration === 'string') {
        if (!VALID_DECORATIONS.includes(body.avatarDecoration)) {
          return jsonResponse({ error: 'Invalid avatar decoration.' }, 400);
        }
        if (
          body.avatarDecoration !== 'none' &&
          !this.hasPremiumFeature(user, 'profile_decoration')
        ) {
          return jsonResponse(
            { error: 'Avatar decorations require Premium or Platform Owner access.' },
            403
          );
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

      await this.saveDb();
      const publicUser = this.toPublicUser(user);
      this.sendToUsers(this.getRelatedUserIds(user.id), { type: 'user:updated', user: publicUser });
      return jsonResponse({ user: publicUser });
    }

    // Premium Store
    if (pathname === '/api/store/catalog') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      const userPurchases = this.db.purchases.filter((p) => p.userId === user.id);
      return jsonResponse({
        catalog: PREMIUM_CATALOG,
        stripeConfigured: Boolean(this.env.STRIPE_SECRET_KEY?.trim()),
        entitlements: this.getEffectiveEntitlements(user),
        isVerifiedOwner: this.isVerifiedPlatformOwner(user),
        purchases: userPurchases,
      });
    }

    if (pathname === '/api/store/checkout') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      if (this.isVerifiedPlatformOwner(user)) {
        return jsonResponse(
          { error: 'Verified Platform Owners receive all Premium features free automatically.' },
          400
        );
      }
      const body = await readJsonBody<{ sku?: StoreSku }>(request);
      const item = PREMIUM_CATALOG.find((c) => c.sku === body?.sku);
      if (!item) {
        return jsonResponse({ error: 'Invalid Premium store item selected.' }, 400);
      }
      if (item.grants.every((g) => user.entitlements.includes(g))) {
        return jsonResponse(
          { error: 'You already own all features included in this item.' },
          400
        );
      }
      const stripeKey = this.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey) {
        return jsonResponse(
          {
            error:
              'Stripe checkout is not configured on the server yet. Set STRIPE_SECRET_KEY in secrets to enable verified purchases.',
          },
          503
        );
      }

      const baseOrigin =
        this.env.APP_URL && /^https?:\/\//.test(this.env.APP_URL)
          ? this.env.APP_URL.replace(/\/$/, '')
          : url.origin;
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
          return jsonResponse(
            { error: stripeData.error?.message || 'Unable to create Stripe Checkout session.' },
            502
          );
        }
        return jsonResponse({ checkoutUrl: stripeData.url, sessionId: stripeData.id });
      } catch {
        return jsonResponse(
          { error: 'Failed to communicate with payment verification provider.' },
          502
        );
      }
    }

    if (pathname === '/api/store/verify-session') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{ sessionId?: string }>(request);
      const sessionId = (body?.sessionId || '').trim();
      if (!sessionId || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
        return jsonResponse({ error: 'Valid Stripe checkout session ID is required.' }, 400);
      }
      const stripeKey = this.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey) {
        return jsonResponse({ error: 'Payment verification key is not configured.' }, 503);
      }

      try {
        const stripeRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
          { headers: { Authorization: `Bearer ${stripeKey}` } }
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
          return jsonResponse(
            { error: session.error?.message || 'Could not verify payment session with Stripe.' },
            402
          );
        }
        if (session.payment_status !== 'paid') {
          return jsonResponse({ error: 'Payment has not been completed for this session.' }, 402);
        }
        if (session.metadata?.userId !== user.id) {
          this.recordAuditLog({
            actor: user,
            action: 'store.verification_denied',
            targetType: 'security',
            targetId: session.id,
            targetLabel: user.username,
            details: 'Rejected payment session verification belonging to a different user ID.',
          });
          await this.saveDb();
          return jsonResponse(
            { error: 'This payment session does not belong to your account.' },
            403
          );
        }

        const result = await this.grantVerifiedPurchase({
          userId: user.id,
          sku: session.metadata?.sku as StoreSku,
          sessionId: session.id,
          amountTotal: typeof session.amount_total === 'number' ? session.amount_total : 0,
          currency: session.currency || 'usd',
        });

        if (!result) {
          return jsonResponse(
            { error: 'Payment amount or SKU mismatch during verification.' },
            400
          );
        }
        return jsonResponse({
          user: this.toPublicUser(result.user),
          purchase: result.purchase,
        });
      } catch {
        return jsonResponse({ error: 'Unable to verify payment with Stripe.' }, 502);
      }
    }

    // Owner Dashboard & RBAC
    if (pathname === '/api/owner/status') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      const envPasscodeConfigured = Boolean(this.env.PLATFORM_OWNER_PASSCODE?.trim());
      const canClaimFirstOwner = !envPasscodeConfigured && !this.db.ownerBootstrap;
      const verifiedOwner = this.isVerifiedPlatformOwner(user);
      return jsonResponse({
        platformRole: user.platformRole,
        isVerifiedOwner: verifiedOwner,
        canAccessDashboard: verifiedOwner || user.platformRole === 'moderator',
        canManageRoles: verifiedOwner,
        canClaimFirstOwner,
        envPasscodeConfigured,
      });
    }

    if (pathname === '/api/owner/claim') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      if (this.env.PLATFORM_OWNER_PASSCODE?.trim() || this.db.ownerBootstrap) {
        return jsonResponse({ error: 'Platform Owner bootstrap has already been configured.' }, 403);
      }
      const body = await readJsonBody<{ passcode?: string }>(request);
      const passcode = (body?.passcode || '').trim();
      if (passcode.length < 8 || passcode.length > 128) {
        return jsonResponse({ error: 'Owner passcode must be between 8 and 128 characters.' }, 400);
      }

      const { salt, hash } = await hashPassword(passcode);
      this.db.ownerBootstrap = {
        passcodeHash: hash,
        passcodeSalt: salt,
        claimedByUserId: user.id,
        claimedAt: new Date().toISOString(),
      };
      user.platformRole = 'platform_owner';
      if (!this.db.verifiedOwnerIds.includes(user.id)) {
        this.db.verifiedOwnerIds.push(user.id);
      }

      this.recordAuditLog({
        actor: user,
        action: 'owner.bootstrap_claimed',
        targetType: 'security',
        targetId: user.id,
        targetLabel: user.username,
        details: 'Claimed initial Platform Owner role and verified owner user ID.',
      });
      await this.saveDb();

      const publicUser = this.toPublicUser(user);
      this.sendToUsers(this.getRelatedUserIds(user.id), { type: 'user:updated', user: publicUser });
      return jsonResponse({ user: publicUser });
    }

    if (pathname === '/api/owner/elevate') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{ passcode?: string }>(request);
      const passcode = (body?.passcode || '').trim();
      if (!passcode) {
        return jsonResponse({ error: 'Owner passcode is required.' }, 400);
      }

      const envPasscode = this.env.PLATFORM_OWNER_PASSCODE?.trim();
      let verified = false;
      if (envPasscode) {
        const aHash = await sha256Hex(passcode);
        const bHash = await sha256Hex(envPasscode);
        verified = constantTimeEqualStrings(aHash, bHash);
      } else if (this.db.ownerBootstrap) {
        verified = await verifyPassword(
          passcode,
          this.db.ownerBootstrap.passcodeSalt,
          this.db.ownerBootstrap.passcodeHash
        );
      } else {
        return jsonResponse(
          { error: 'No owner passcode configured yet. Claim initial ownership first.' },
          400
        );
      }

      if (!verified) {
        this.recordAuditLog({
          actor: user,
          action: 'owner.elevation_denied',
          targetType: 'security',
          targetId: user.id,
          targetLabel: user.username,
          details: 'Rejected Platform Owner elevation attempt due to invalid passcode.',
        });
        await this.saveDb();
        return jsonResponse({ error: 'Invalid owner passcode.' }, 403);
      }

      user.platformRole = 'platform_owner';
      if (!this.db.verifiedOwnerIds.includes(user.id)) {
        this.db.verifiedOwnerIds.push(user.id);
      }
      this.recordAuditLog({
        actor: user,
        action: 'owner.elevated',
        targetType: 'security',
        targetId: user.id,
        targetLabel: user.username,
        details: 'Verified owner passcode and elevated session to Platform Owner.',
      });
      await this.saveDb();

      const publicUser = this.toPublicUser(user);
      this.sendToUsers(this.getRelatedUserIds(user.id), { type: 'user:updated', user: publicUser });
      return jsonResponse({ user: publicUser });
    }

    if (pathname === '/api/owner/servers') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      if (!this.isVerifiedPlatformOwner(user) && user.platformRole !== 'moderator') {
        return jsonResponse({ error: 'Platform Owner or Moderator permissions required.' }, 403);
      }
      const visibilityFilter = url.searchParams.get('visibility');
      const statusFilter = url.searchParams.get('status');
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();

      const summaries: OwnerServerSummary[] = this.db.servers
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
            const owner = this.db.users.find((u) => u.id === srv.ownerId);
            const matchName = srv.name.toLowerCase().includes(q);
            const matchOwner = owner?.username.toLowerCase().includes(q) || false;
            if (!matchName && !matchOwner) return false;
          }
          return true;
        })
        .map((srv) => {
          const owner = this.db.users.find((u) => u.id === srv.ownerId);
          const channelCount = this.db.channels.filter((c) => c.serverId === srv.id).length;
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

      return jsonResponse({ servers: summaries });
    }

    const ownerServerMatch = /^\/api\/owner\/servers\/([^/]+)$/.exec(pathname);
    if (ownerServerMatch) {
      if (method !== 'PATCH') return methodNotAllowed(['PATCH']);
      if (!this.isVerifiedPlatformOwner(user) && user.platformRole !== 'moderator') {
        return jsonResponse({ error: 'Platform Owner or Moderator permissions required.' }, 403);
      }
      const server = this.db.servers.find((s) => s.id === ownerServerMatch[1]);
      if (!server) return jsonResponse({ error: 'Server not found' }, 404);

      const body = await readJsonBody<{
        status?: ServerStatus;
        visibility?: ServerVisibility;
        reason?: string;
      }>(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 140) : '';
      let changed = false;

      if (body.status === 'active' || body.status === 'suspended' || body.status === 'archived') {
        if (server.status !== body.status) {
          const prev = server.status;
          server.status = body.status;
          changed = true;
          this.recordAuditLog({
            actor: user,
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
          changed = true;
          this.recordAuditLog({
            actor: user,
            action: 'server.visibility_changed',
            targetType: 'server',
            targetId: server.id,
            targetLabel: server.name,
            details: `Changed server visibility from ${prev} to ${body.visibility}${reason ? ` (${reason})` : ''}.`,
          });
        }
      }

      if (changed) {
        await this.saveDb();
        this.sendToUsers(server.memberIds, { type: 'server:updated', server });
      }

      const owner = this.db.users.find((u) => u.id === server.ownerId);
      return jsonResponse({
        server: {
          id: server.id,
          name: server.name,
          iconUrl: server.iconUrl,
          iconColor: server.iconColor,
          ownerId: server.ownerId,
          ownerUsername: owner?.username || 'Unknown',
          visibility: server.visibility,
          status: server.status,
          memberCount: server.memberIds.length,
          channelCount: this.db.channels.filter((c) => c.serverId === server.id).length,
          createdAt: server.createdAt,
        },
      });
    }

    if (pathname === '/api/owner/users') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      if (!this.isVerifiedPlatformOwner(user)) {
        return jsonResponse({ error: 'Verified Platform Owner permissions required.' }, 403);
      }
      const users = this.db.users
        .map((u) => this.toPublicUser(u))
        .sort((a, b) => a.username.localeCompare(b.username));
      return jsonResponse({ users });
    }

    const ownerUserRoleMatch = /^\/api\/owner\/users\/([^/]+)\/role$/.exec(pathname);
    if (ownerUserRoleMatch) {
      if (method !== 'PATCH') return methodNotAllowed(['PATCH']);
      if (!this.isVerifiedPlatformOwner(user)) {
        return jsonResponse({ error: 'Verified Platform Owner permissions required.' }, 403);
      }
      const targetUser = this.db.users.find((u) => u.id === ownerUserRoleMatch[1]);
      if (!targetUser) return jsonResponse({ error: 'User not found' }, 404);

      const body = await readJsonBody<{ platformRole?: PlatformRole }>(request);
      const nextRole = body?.platformRole;
      if (
        nextRole !== 'platform_owner' &&
        nextRole !== 'moderator' &&
        nextRole !== 'member'
      ) {
        return jsonResponse({ error: 'Invalid role selection.' }, 400);
      }

      if (this.isVerifiedPlatformOwner(targetUser) && nextRole !== 'platform_owner') {
        const ownerCount = this.db.users.filter((u) => this.isVerifiedPlatformOwner(u)).length;
        if (ownerCount <= 1) {
          return jsonResponse({ error: 'At least one Platform Owner must remain assigned.' }, 400);
        }
      }

      if (targetUser.platformRole !== nextRole) {
        const prevRole = targetUser.platformRole;
        targetUser.platformRole = nextRole;
        if (nextRole === 'platform_owner') {
          if (!this.db.verifiedOwnerIds.includes(targetUser.id)) {
            this.db.verifiedOwnerIds.push(targetUser.id);
          }
        } else {
          this.db.verifiedOwnerIds = this.db.verifiedOwnerIds.filter((id) => id !== targetUser.id);
        }
        this.recordAuditLog({
          actor: user,
          action: 'role.updated',
          targetType: 'user',
          targetId: targetUser.id,
          targetLabel: targetUser.username,
          details: `Changed role for ${targetUser.username} from ${prevRole} to ${nextRole}.`,
        });
        await this.saveDb();
        const pub = this.toPublicUser(targetUser);
        this.sendToUsers(this.getRelatedUserIds(targetUser.id), { type: 'user:updated', user: pub });
        return jsonResponse({ user: pub });
      }
      return jsonResponse({ user: this.toPublicUser(targetUser) });
    }

    if (pathname === '/api/owner/audit-logs') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      if (!this.isVerifiedPlatformOwner(user) && user.platformRole !== 'moderator') {
        return jsonResponse({ error: 'Platform Owner or Moderator permissions required.' }, 403);
      }
      const actionFilter = (url.searchParams.get('action') || '').trim();
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const logs = this.db.auditLogs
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
      return jsonResponse({ logs });
    }

    // Workspace bootstrap
    if (pathname === '/api/workspace') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      const servers = this.db.servers.filter((s) => s.memberIds.includes(user.id));
      const serverIds = new Set(servers.map((s) => s.id));
      const channels = this.db.channels.filter((c) => serverIds.has(c.serverId));
      const friendships = this.db.friendships.filter(
        (f) => f.requesterId === user.id || f.recipientId === user.id
      );
      const dmThreads = this.db.dmThreads.filter((d) => d.participantIds.includes(user.id));
      const relatedIds = this.getRelatedUserIds(user.id);
      const users = this.db.users
        .filter((u) => relatedIds.has(u.id))
        .map((u) => this.toPublicUser(u));
      const unreadCounts = this.computeUnreadCounts(user.id);

      return jsonResponse({
        token: await this.signToken(user.id),
        user: this.toPublicUser(user),
        servers,
        channels,
        users,
        friendships,
        dmThreads,
        unreadCounts,
      });
    }

    // Public Server Directory
    if (pathname === '/api/servers/public') {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      const publicServers = this.db.servers
        .filter((s) => s.visibility === 'public' && s.status === 'active')
        .map((srv) => {
          const owner = this.db.users.find((u) => u.id === srv.ownerId);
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
            channelCount: this.db.channels.filter((c) => c.serverId === srv.id).length,
            createdAt: srv.createdAt,
          };
        });
      return jsonResponse({ servers: publicServers });
    }

    const joinPublicMatch = /^\/api\/servers\/([^/]+)\/join-public$/.exec(pathname);
    if (joinPublicMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const server = this.db.servers.find((s) => s.id === joinPublicMatch[1]);
      if (!server || server.visibility !== 'public') {
        return jsonResponse({ error: 'Public server not found.' }, 404);
      }
      if (server.status !== 'active') {
        return jsonResponse({ error: `This server is currently ${server.status}.` }, 403);
      }
      const channels = this.db.channels.filter((c) => c.serverId === server.id);
      if (!server.memberIds.includes(user.id)) {
        server.memberIds.push(user.id);
        await this.saveDb();
        this.sendToUsers(server.memberIds, {
          type: 'server:member_joined',
          server,
          member: this.toPublicUser(user),
        });
      }
      const members = this.db.users
        .filter((u) => server.memberIds.includes(u.id))
        .map((u) => this.toPublicUser(u));
      return jsonResponse({ server, channels, members });
    }

    if (pathname === '/api/servers') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{
        name?: string;
        iconUrl?: string | null;
        iconColor?: string;
        visibility?: ServerVisibility;
        template?: 'community' | 'blank';
      }>(request);
      if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

      const name = (body.name || '').trim().slice(0, 48);
      if (name.length < 2) {
        return jsonResponse({ error: 'Server name must be at least 2 characters.' }, 400);
      }

      const iconUrl =
        typeof body.iconUrl === 'string' &&
        /^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(body.iconUrl)
          ? body.iconUrl
          : null;
      const iconColor =
        typeof body.iconColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.iconColor)
          ? body.iconColor
          : SERVER_COLORS[this.db.servers.length % SERVER_COLORS.length];
      const visibility: ServerVisibility = body.visibility === 'public' ? 'public' : 'private';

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

      this.db.servers.push(server);
      this.db.channels.push(...createdChannels);
      this.recordAuditLog({
        actor: user,
        action: 'server.created',
        targetType: 'server',
        targetId: server.id,
        targetLabel: server.name,
        details: `Created ${visibility} server "${server.name}" with ${createdChannels.length} channel(s).`,
      });
      await this.saveDb();

      this.sendToUsers([user.id], { type: 'server:created', server, channels: createdChannels });
      return jsonResponse({ server, channels: createdChannels }, 201);
    }

    if (pathname === '/api/servers/join') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{ inviteCode?: string }>(request);
      const code = (body?.inviteCode || '').trim().toUpperCase();
      if (!code) {
        return jsonResponse({ error: 'Please enter an invite code.' }, 400);
      }
      const server = this.db.servers.find((s) => s.inviteCode.toUpperCase() === code);
      if (!server) {
        return jsonResponse({ error: 'No server found with that invite code.' }, 404);
      }
      if (server.status !== 'active') {
        return jsonResponse(
          { error: `This server is currently ${server.status} and cannot accept new members.` },
          403
        );
      }
      const channels = this.db.channels.filter((c) => c.serverId === server.id);
      if (server.memberIds.includes(user.id)) {
        const members = this.db.users
          .filter((u) => server.memberIds.includes(u.id))
          .map((u) => this.toPublicUser(u));
        return jsonResponse({ server, channels, members, alreadyMember: true });
      }

      server.memberIds.push(user.id);
      await this.saveDb();
      const publicMember = this.toPublicUser(user);
      const members = this.db.users
        .filter((u) => server.memberIds.includes(u.id))
        .map((u) => this.toPublicUser(u));

      this.sendToUsers(server.memberIds, {
        type: 'server:member_joined',
        server,
        member: publicMember,
      });
      return jsonResponse({ server, channels, members });
    }

    const serverLeaveMatch = /^\/api\/servers\/([^/]+)\/leave$/.exec(pathname);
    if (serverLeaveMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const server = this.db.servers.find((s) => s.id === serverLeaveMatch[1]);
      if (!server || !server.memberIds.includes(user.id)) {
        return jsonResponse({ error: 'Server membership not found' }, 404);
      }
      if (server.ownerId === user.id) {
        return jsonResponse({ error: 'Server owners cannot leave; delete the server instead.' }, 400);
      }
      const notifyIds = [...server.memberIds];
      server.memberIds = server.memberIds.filter((id) => id !== user.id);
      await this.saveDb();
      this.sendToUsers(notifyIds, {
        type: 'server:member_left',
        serverId: server.id,
        userId: user.id,
      });
      return jsonResponse({ left: true, serverId: server.id });
    }

    const serverChannelsMatch = /^\/api\/servers\/([^/]+)\/channels$/.exec(pathname);
    if (serverChannelsMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const server = this.db.servers.find((s) => s.id === serverChannelsMatch[1]);
      if (!server) return jsonResponse({ error: 'Server not found' }, 404);
      if (server.ownerId !== user.id) {
        return jsonResponse({ error: 'Only the server owner can create channels.' }, 403);
      }
      const body = await readJsonBody<{
        name?: string;
        description?: string;
        permission?: ChannelPermission;
      }>(request);
      const name = sanitizeChannelName(body?.name || '');
      const description = (body?.description || '').trim().slice(0, 160);
      const permission: ChannelPermission =
        body?.permission === 'owner_only' ? 'owner_only' : 'everyone';

      const channel: ChannelRecord = {
        id: generateId('chn'),
        serverId: server.id,
        name,
        description,
        permission,
        createdAt: new Date().toISOString(),
      };
      this.db.channels.push(channel);
      this.recordAuditLog({
        actor: user,
        action: 'channel.created',
        targetType: 'channel',
        targetId: channel.id,
        targetLabel: `#${channel.name}`,
        details: `Created channel #${channel.name} (${permission}) in "${server.name}".`,
      });
      await this.saveDb();
      this.sendToUsers(server.memberIds, { type: 'channel:created', channel });
      return jsonResponse({ channel }, 201);
    }

    const serverItemMatch = /^\/api\/servers\/([^/]+)$/.exec(pathname);
    if (serverItemMatch) {
      const serverId = serverItemMatch[1];
      if (method === 'PATCH') {
        const server = this.db.servers.find((s) => s.id === serverId);
        if (!server) return jsonResponse({ error: 'Server not found' }, 404);
        if (server.ownerId !== user.id) {
          return jsonResponse({ error: 'Only the server owner can update server settings.' }, 403);
        }
        const body = await readJsonBody<{
          name?: string;
          iconUrl?: string | null;
          iconColor?: string;
          visibility?: ServerVisibility;
          regenerateInvite?: boolean;
        }>(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);

        if (typeof body.name === 'string') {
          const next = body.name.trim().slice(0, 48);
          if (next.length < 2) {
            return jsonResponse({ error: 'Server name must be at least 2 characters.' }, 400);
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
            this.recordAuditLog({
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
        await this.saveDb();
        this.sendToUsers(server.memberIds, { type: 'server:updated', server });
        return jsonResponse({ server });
      }
      if (method === 'DELETE') {
        const idx = this.db.servers.findIndex((s) => s.id === serverId);
        if (idx === -1) return jsonResponse({ error: 'Server not found' }, 404);
        const server = this.db.servers[idx];
        if (server.ownerId !== user.id) {
          return jsonResponse({ error: 'Only the server owner can delete this server.' }, 403);
        }
        const memberIds = [...server.memberIds];
        const channelIds = new Set(
          this.db.channels.filter((c) => c.serverId === server.id).map((c) => c.id)
        );
        this.db.servers.splice(idx, 1);
        this.db.channels = this.db.channels.filter((c) => c.serverId !== server.id);
        this.db.messages = this.db.messages.filter(
          (m) => !(m.targetType === 'channel' && channelIds.has(m.targetId))
        );
        this.recordAuditLog({
          actor: user,
          action: 'server.deleted',
          targetType: 'server',
          targetId: server.id,
          targetLabel: server.name,
          details: `Deleted server "${server.name}".`,
        });
        await this.saveDb();
        this.sendToUsers(memberIds, { type: 'server:deleted', serverId: server.id });
        return jsonResponse({ deleted: true, serverId: server.id });
      }
      return methodNotAllowed(['PATCH', 'DELETE']);
    }

    const channelItemMatch = /^\/api\/channels\/([^/]+)$/.exec(pathname);
    if (channelItemMatch) {
      const channelId = channelItemMatch[1];
      if (method === 'PATCH') {
        const channel = this.db.channels.find((c) => c.id === channelId);
        if (!channel) return jsonResponse({ error: 'Channel not found' }, 404);
        const server = this.db.servers.find((s) => s.id === channel.serverId);
        if (!server || server.ownerId !== user.id) {
          return jsonResponse({ error: 'Only the server owner can edit channel settings.' }, 403);
        }
        const body = await readJsonBody<{
          name?: string;
          description?: string;
          permission?: ChannelPermission;
        }>(request);
        if (typeof body?.name === 'string' && body.name.trim().length > 0) {
          channel.name = sanitizeChannelName(body.name);
        }
        if (typeof body?.description === 'string') {
          channel.description = body.description.trim().slice(0, 160);
        }
        if (body?.permission === 'everyone' || body?.permission === 'owner_only') {
          channel.permission = body.permission;
        }
        this.recordAuditLog({
          actor: user,
          action: 'channel.updated',
          targetType: 'channel',
          targetId: channel.id,
          targetLabel: `#${channel.name}`,
          details: `Updated channel #${channel.name} (${channel.permission}) in "${server.name}".`,
        });
        await this.saveDb();
        this.sendToUsers(server.memberIds, { type: 'channel:updated', channel });
        return jsonResponse({ channel });
      }
      if (method === 'DELETE') {
        const idx = this.db.channels.findIndex((c) => c.id === channelId);
        if (idx === -1) return jsonResponse({ error: 'Channel not found' }, 404);
        const channel = this.db.channels[idx];
        const server = this.db.servers.find((s) => s.id === channel.serverId);
        if (!server || server.ownerId !== user.id) {
          return jsonResponse({ error: 'Only the server owner can delete channels.' }, 403);
        }
        if (this.db.channels.filter((c) => c.serverId === server.id).length <= 1) {
          return jsonResponse({ error: 'A server must keep at least one channel.' }, 400);
        }
        this.db.channels.splice(idx, 1);
        this.db.messages = this.db.messages.filter(
          (m) => !(m.targetType === 'channel' && m.targetId === channel.id)
        );
        this.recordAuditLog({
          actor: user,
          action: 'channel.deleted',
          targetType: 'channel',
          targetId: channel.id,
          targetLabel: `#${channel.name}`,
          details: `Deleted channel #${channel.name} from "${server.name}".`,
        });
        await this.saveDb();
        this.sendToUsers(server.memberIds, {
          type: 'channel:deleted',
          serverId: server.id,
          channelId: channel.id,
        });
        return jsonResponse({ deleted: true, channelId: channel.id });
      }
      return methodNotAllowed(['PATCH', 'DELETE']);
    }

    // Messages
    const targetMessagesMatch = /^\/api\/messages\/(channel|dm)\/([^/]+)$/.exec(pathname);
    if (targetMessagesMatch) {
      const targetType = targetMessagesMatch[1] as 'channel' | 'dm';
      const targetId = targetMessagesMatch[2];
      const access = this.canAccessTarget(user.id, targetType, targetId);

      if (method === 'GET') {
        if (!access.allowed) {
          return jsonResponse({ error: 'You do not have access to this conversation.' }, 403);
        }
        const recent = this.db.messages
          .filter((m) => m.targetType === targetType && m.targetId === targetId)
          .slice(-150);
        if (!this.db.readTimestamps[user.id]) this.db.readTimestamps[user.id] = {};
        this.db.readTimestamps[user.id][targetId] = new Date().toISOString();
        await this.saveDb();
        return jsonResponse({ messages: recent });
      }

      if (method === 'POST') {
        if (!access.allowed) {
          return jsonResponse({ error: 'You do not have access to post here.' }, 403);
        }
        if (targetType === 'channel' && access.server && access.server.status !== 'active') {
          return jsonResponse(
            { error: `This server is currently ${access.server.status} and is read-only.` },
            403
          );
        }
        if (
          targetType === 'channel' &&
          access.channel?.permission === 'owner_only' &&
          access.server?.ownerId !== user.id
        ) {
          return jsonResponse(
            { error: 'This channel is restricted so only the server owner can send messages.' },
            403
          );
        }

        const body = await readJsonBody<{
          content?: string;
          imageUrl?: string | null;
          replyToId?: string | null;
          clientNonce?: string;
        }>(request);
        if (!body) return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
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
          return jsonResponse({ error: 'Message cannot be empty.' }, 400);
        }

        let replyTo: MessageReplyRef | null = null;
        if (body.replyToId) {
          const targetMsg = this.db.messages.find(
            (m) =>
              m.id === body.replyToId && m.targetType === targetType && m.targetId === targetId
          );
          if (targetMsg) {
            const replyAuthor = this.db.users.find((u) => u.id === targetMsg.authorId);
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

        this.db.messages.push(message);
        if (!this.db.readTimestamps[user.id]) this.db.readTimestamps[user.id] = {};
        this.db.readTimestamps[user.id][targetId] = now;
        if (targetType === 'dm' && access.dm) {
          access.dm.lastMessageAt = now;
        }
        await this.saveDb();

        const recipients =
          targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
        this.sendToUsers(recipients, {
          type: 'message:created',
          message,
          serverId: access.server?.id,
        });
        return jsonResponse({ message }, 201);
      }

      return methodNotAllowed(['GET', 'POST']);
    }

    const msgReactionMatch = /^\/api\/messages\/([^/]+)\/reactions$/.exec(pathname);
    if (msgReactionMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const message = this.db.messages.find((m) => m.id === msgReactionMatch[1]);
      if (!message) return jsonResponse({ error: 'Message not found' }, 404);
      const access = this.canAccessTarget(user.id, message.targetType, message.targetId);
      if (!access.allowed) return jsonResponse({ error: 'Access denied' }, 403);

      const body = await readJsonBody<{ emoji?: string }>(request);
      const emoji = (body?.emoji || '').trim().slice(0, 12);
      if (!emoji) return jsonResponse({ error: 'Emoji is required' }, 400);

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

      await this.saveDb();
      const recipients =
        message.targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
      this.sendToUsers(recipients, { type: 'message:updated', message });
      return jsonResponse({ message });
    }

    const messageItemMatch = /^\/api\/messages\/([^/]+)$/.exec(pathname);
    if (messageItemMatch) {
      const messageId = messageItemMatch[1];
      if (method === 'PATCH') {
        const message = this.db.messages.find((m) => m.id === messageId);
        if (!message) return jsonResponse({ error: 'Message not found' }, 404);
        if (message.authorId !== user.id) {
          return jsonResponse({ error: 'You can only edit your own messages.' }, 403);
        }
        const access = this.canAccessTarget(user.id, message.targetType, message.targetId);
        if (!access.allowed) return jsonResponse({ error: 'Access denied' }, 403);

        const body = await readJsonBody<{ content?: string }>(request);
        const nextContent = (body?.content || '').trim().slice(0, 2000);
        if (!nextContent && !message.imageUrl) {
          return jsonResponse({ error: 'Message content cannot be empty.' }, 400);
        }
        message.content = nextContent;
        message.editedAt = new Date().toISOString();
        await this.saveDb();
        const recipients =
          message.targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
        this.sendToUsers(recipients, { type: 'message:updated', message });
        return jsonResponse({ message });
      }
      if (method === 'DELETE') {
        const idx = this.db.messages.findIndex((m) => m.id === messageId);
        if (idx === -1) return jsonResponse({ error: 'Message not found' }, 404);
        const message = this.db.messages[idx];
        if (message.authorId !== user.id) {
          return jsonResponse({ error: 'You can only delete your own messages.' }, 403);
        }
        const access = this.canAccessTarget(user.id, message.targetType, message.targetId);
        if (!access.allowed) return jsonResponse({ error: 'Access denied' }, 403);

        this.db.messages.splice(idx, 1);
        await this.saveDb();
        const recipients =
          message.targetType === 'channel' ? access.server!.memberIds : access.dm!.participantIds;
        this.sendToUsers(recipients, {
          type: 'message:deleted',
          messageId: message.id,
          targetType: message.targetType,
          targetId: message.targetId,
        });
        return jsonResponse({ deleted: true, messageId: message.id });
      }
      return methodNotAllowed(['PATCH', 'DELETE']);
    }

    const readMatch = /^\/api\/read\/([^/]+)$/.exec(pathname);
    if (readMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      if (!this.db.readTimestamps[user.id]) this.db.readTimestamps[user.id] = {};
      this.db.readTimestamps[user.id][readMatch[1]] = new Date().toISOString();
      await this.saveDb();
      return jsonResponse({ ok: true, targetId: readMatch[1] });
    }

    // Friends & DMs
    if (pathname === '/api/friends/request') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{ username?: string }>(request);
      const targetName = (body?.username || '').trim().toLowerCase();
      if (!targetName) {
        return jsonResponse({ error: 'Enter a username to send a friend request.' }, 400);
      }
      const targetUser = this.db.users.find((u) => u.username.toLowerCase() === targetName);
      if (!targetUser) {
        return jsonResponse({ error: `No user found with username "${body?.username}".` }, 404);
      }
      if (targetUser.id === user.id) {
        return jsonResponse({ error: 'You cannot add yourself as a friend.' }, 400);
      }

      const existing = this.db.friendships.find(
        (f) =>
          (f.requesterId === user.id && f.recipientId === targetUser.id) ||
          (f.requesterId === targetUser.id && f.recipientId === user.id)
      );
      if (existing) {
        if (existing.status === 'accepted') {
          return jsonResponse({ error: `You are already friends with ${targetUser.username}.` }, 409);
        }
        if (existing.requesterId === user.id) {
          return jsonResponse(
            { error: `Friend request already sent to ${targetUser.username}.` },
            409
          );
        }
        existing.status = 'accepted';
        let dmThread = this.db.dmThreads.find(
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
          this.db.dmThreads.push(dmThread);
        }
        await this.saveDb();
        this.sendToUsers([user.id], {
          type: 'friend:updated',
          friendship: existing,
          user: this.toPublicUser(targetUser),
          dmThread,
        });
        this.sendToUsers([targetUser.id], {
          type: 'friend:updated',
          friendship: existing,
          user: this.toPublicUser(user),
          dmThread,
        });
        return jsonResponse({
          friendship: existing,
          targetUser: this.toPublicUser(targetUser),
          dmThread,
        });
      }

      const friendship: FriendshipRecord = {
        id: generateId('fr'),
        requesterId: user.id,
        recipientId: targetUser.id,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      this.db.friendships.push(friendship);
      await this.saveDb();
      this.sendToUsers([targetUser.id], {
        type: 'friend:requested',
        friendship,
        fromUser: this.toPublicUser(user),
      });
      return jsonResponse({ friendship, targetUser: this.toPublicUser(targetUser) }, 201);
    }

    const friendAcceptMatch = /^\/api\/friends\/([^/]+)\/accept$/.exec(pathname);
    if (friendAcceptMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const friendship = this.db.friendships.find((f) => f.id === friendAcceptMatch[1]);
      if (!friendship) return jsonResponse({ error: 'Friend request not found' }, 404);
      if (friendship.recipientId !== user.id) {
        return jsonResponse({ error: 'Only the recipient can accept this friend request.' }, 403);
      }
      friendship.status = 'accepted';
      let dmThread = this.db.dmThreads.find(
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
        this.db.dmThreads.push(dmThread);
      }
      await this.saveDb();

      const requester = this.db.users.find((u) => u.id === friendship.requesterId);
      if (requester) {
        this.sendToUsers([requester.id], {
          type: 'friend:updated',
          friendship,
          user: this.toPublicUser(user),
          dmThread,
        });
        this.sendToUsers([user.id], {
          type: 'friend:updated',
          friendship,
          user: this.toPublicUser(requester),
          dmThread,
        });
      }
      return jsonResponse({ friendship, dmThread });
    }

    const friendRejectMatch = /^\/api\/friends\/([^/]+)\/reject$/.exec(pathname);
    if (friendRejectMatch) {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const idx = this.db.friendships.findIndex((f) => f.id === friendRejectMatch[1]);
      if (idx === -1) return jsonResponse({ error: 'Friend request not found' }, 404);
      const friendship = this.db.friendships[idx];
      if (friendship.recipientId !== user.id && friendship.requesterId !== user.id) {
        return jsonResponse({ error: 'Access denied' }, 403);
      }
      this.db.friendships.splice(idx, 1);
      await this.saveDb();
      this.sendToUsers([friendship.requesterId], {
        type: 'friend:removed',
        friendshipId: friendship.id,
        otherUserId: friendship.recipientId,
      });
      this.sendToUsers([friendship.recipientId], {
        type: 'friend:removed',
        friendshipId: friendship.id,
        otherUserId: friendship.requesterId,
      });
      return jsonResponse({ removed: true, friendshipId: friendship.id });
    }

    const friendDeleteMatch = /^\/api\/friends\/([^/]+)$/.exec(pathname);
    if (friendDeleteMatch) {
      if (method !== 'DELETE') return methodNotAllowed(['DELETE']);
      const targetId = friendDeleteMatch[1];
      const idx = this.db.friendships.findIndex(
        (f) =>
          (f.requesterId === user.id && f.recipientId === targetId) ||
          (f.requesterId === targetId && f.recipientId === user.id)
      );
      if (idx === -1) return jsonResponse({ error: 'Friendship not found' }, 404);
      const friendship = this.db.friendships[idx];
      this.db.friendships.splice(idx, 1);
      await this.saveDb();
      this.sendToUsers([user.id], {
        type: 'friend:removed',
        friendshipId: friendship.id,
        otherUserId: targetId,
      });
      this.sendToUsers([targetId], {
        type: 'friend:removed',
        friendshipId: friendship.id,
        otherUserId: user.id,
      });
      return jsonResponse({ removed: true });
    }

    if (pathname === '/api/dms/open') {
      if (method !== 'POST') return methodNotAllowed(['POST']);
      const body = await readJsonBody<{ targetUserId?: string }>(request);
      const targetUserId = body?.targetUserId || '';
      const targetUser = this.db.users.find((u) => u.id === targetUserId);
      if (!targetUser || targetUser.id === user.id) {
        return jsonResponse({ error: 'Target user not found' }, 404);
      }
      const isFriend = this.db.friendships.some(
        (f) =>
          f.status === 'accepted' &&
          ((f.requesterId === user.id && f.recipientId === targetUserId) ||
            (f.requesterId === targetUserId && f.recipientId === user.id))
      );
      const sharesServer = this.db.servers.some(
        (s) => s.memberIds.includes(user.id) && s.memberIds.includes(targetUserId)
      );
      if (!isFriend && !sharesServer) {
        return jsonResponse(
          { error: 'You must be friends or share a server to open a direct message.' },
          403
        );
      }

      let thread = this.db.dmThreads.find(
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
        this.db.dmThreads.push(thread);
        await this.saveDb();
        this.sendToUsers([user.id, targetUserId], {
          type: 'dm:created',
          thread,
          users: [this.toPublicUser(user), this.toPublicUser(targetUser)],
        });
      }
      return jsonResponse({ thread, targetUser: this.toPublicUser(targetUser) });
    }

    return jsonResponse({ error: `API route not found: ${method} ${pathname}` }, 404);
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = normalizePathname(url.pathname);

    if (
      pathname.startsWith('/api/') ||
      pathname === '/api' ||
      pathname === '/ws' ||
      pathname.startsWith('/uploads/')
    ) {
      if (!env.NEXORA_STORE) {
        return withCors(
          jsonResponse(
            {
              error:
                'NEXORA_STORE Durable Object binding is missing. Deploy with wrangler.jsonc to enable API routes.',
            },
            503
          ),
          request,
          env
        );
      }
      const id = env.NEXORA_STORE.idFromName('global-workspace-v1');
      const stub = env.NEXORA_STORE.get(id);
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return jsonResponse({ error: 'Static assets binding (ASSETS) not configured.' }, 404);
  },
};
