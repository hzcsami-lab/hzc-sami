import type {
  AvatarDecorationId,
  CallHistoryRecord,
  DmThreadRecord,
  FriendshipRecord,
  GroupDmRecord,
  MessageAttachment,
  MessagePoll,
  MessageRecord,
  MessageReplyRef,
  NameEffectId,
  PresenceStatus,
  ProfileThemeId,
  ServerRecord,
  UserReportRecord,
} from '../types.ts';
import {
  ALL_PREMIUM_FEATURES,
  checkAutoModKeywords,
  computeEffectiveEntitlements,
  computeLevelFromXp,
  createDefaultPlatformConfig,
  DEFAULT_PRIVACY_SETTINGS,
  DEFAULT_UI_PREFS,
  findEffectiveStoreProduct,
  formatNexoraId,
  getUserMaxUploadBytes,
  isNitroActive,
  isVerifiedOwnerAccount,
  PRESET_AVATAR_URLS,
  sanitizeHttpUrl,
  toPublicUser,
  VALID_DECORATIONS,
  VALID_NAME_EFFECTS,
  VALID_THEMES,
  validateMusicUrl,
  type DatabaseSchema,
  type StoredUser,
} from './nexoraCore.ts';
import { getActiveEmergencyAlertsForUser, getVisibleStoriesForUser } from './nexoraRoutesExtended.ts';
import {
  appendAuditLog,
  appendSecurityLog,
  authenticateRequest,
  buildPublicUsersForWorkspace,
  CALL_STORE,
  checkMaintenanceGate,
  createUserNotification,
  getAccessibleServerIds,
  getTargetRecipientIds,
  GLOBAL_RATE_LIMITER,
  grantXpServerSide,
  isFeatureEnabled,
  jsonRes,
  newId,
  processDueScheduledAndTempItems,
  userCanAccessTarget,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpSecret,
  sha256Hex,
  verifyTotpCode,
} from './totp.ts';

const ALLOWED_MIME_MAP: Record<string, { ext: string; kind: 'image' | 'audio' | 'file' | 'video' }> = {
  'image/png': { ext: 'png', kind: 'image' },
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/jpg': { ext: 'jpg', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'image/gif': { ext: 'gif', kind: 'image' },
  'audio/webm': { ext: 'webm', kind: 'audio' },
  'audio/ogg': { ext: 'ogg', kind: 'audio' },
  'audio/mpeg': { ext: 'mp3', kind: 'audio' },
  'audio/mp4': { ext: 'm4a', kind: 'audio' },
  'audio/wav': { ext: 'wav', kind: 'audio' },
  'video/mp4': { ext: 'mp4', kind: 'video' },
  'video/webm': { ext: 'webm', kind: 'video' },
  'application/pdf': { ext: 'pdf', kind: 'file' },
  'text/plain': { ext: 'txt', kind: 'file' },
  'application/zip': { ext: 'zip', kind: 'file' },
  'application/x-zip-compressed': { ext: 'zip', kind: 'file' },
  'application/json': { ext: 'json', kind: 'file' },
};

function recordLoginAttempt(
  db: DatabaseSchema,
  user: StoredUser,
  method: 'password' | 'firebase' | '2fa',
  req: NexoraRequest,
  success: boolean
) {
  db.loginHistory.unshift({
    id: newId('log'),
    userId: user.id,
    username: user.username,
    method,
    ip: req.ip,
    userAgent: req.userAgent.slice(0, 140),
    success,
    createdAt: new Date().toISOString(),
  });
  if (db.loginHistory.length > 500) db.loginHistory.length = 500;
}

async function issueUserSession(
  db: DatabaseSchema,
  user: StoredUser,
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<{ token: string; sessionId: string }> {
  const sessionId = newId('ses');
  const now = new Date();
  const expSeconds = Math.floor(now.getTime() / 1000) + 30 * 24 * 60 * 60;
  db.sessions.unshift({
    id: sessionId,
    userId: user.id,
    ip: req.ip,
    userAgent: req.userAgent.slice(0, 140),
    createdAt: now.toISOString(),
    lastActiveAt: now.toISOString(),
    expiresAt: new Date(expSeconds * 1000).toISOString(),
  });
  // Keep at most 15 sessions per user
  const userSessions = db.sessions.filter((s) => s.userId === user.id);
  if (userSessions.length > 15) {
    const keepIds = new Set(userSessions.slice(0, 15).map((s) => s.id));
    db.sessions = db.sessions.filter((s) => s.userId !== user.id || keepIds.has(s.id));
  }
  const token = await adapter.signSessionToken({ uid: user.id, sid: sessionId, exp: expSeconds });
  return { token, sessionId };
}

function getBlockedSet(db: DatabaseSchema, userId: string): Set<string> {
  return new Set(db.userBlocks[userId] || []);
}

function isBlockedBetween(db: DatabaseSchema, a: string, b: string): boolean {
  return (db.userBlocks[a] || []).includes(b) || (db.userBlocks[b] || []).includes(a);
}

function createDmPair(
  db: DatabaseSchema,
  userIdA: string,
  userIdB: string,
  adapter: NexoraRuntimeAdapter
): DmThreadRecord {
  const existing = db.dmThreads.find(
    (d) => d.participantIds.includes(userIdA) && d.participantIds.includes(userIdB)
  );
  if (existing) return existing;
  const now = new Date().toISOString();
  const thread: DmThreadRecord = {
    id: newId('dm'),
    participantIds: [userIdA, userIdB],
    lastMessageAt: now,
    createdAt: now,
  };
  db.dmThreads.push(thread);
  const onlineIds = adapter.getOnlineUserIds();
  const uA = db.users.find((u) => u.id === userIdA);
  const uB = db.users.find((u) => u.id === userIdB);
  const users = [uA, uB]
    .filter((u): u is StoredUser => Boolean(u))
    .map((u) => toPublicUser(db, u, onlineIds));
  adapter.broadcastToUsers([userIdA, userIdB], {
    type: 'dm:created',
    thread,
    users,
  });
  return thread;
}

export async function handleCoreRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { method, pathname } = req;
  const db = adapter.getDb();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  if (pathname === '/api/health' && method === 'GET') {
    return jsonRes(200, { ok: true, service: 'nexora-chat', version: '2.0' });
  }

  if (pathname === '/api/auth/config' && method === 'GET') {
    const apiKey = (adapter.getEnv('VITE_FIREBASE_API_KEY') || '').trim();
    const authDomain = (adapter.getEnv('VITE_FIREBASE_AUTH_DOMAIN') || '').trim();
    const projectId = (
      adapter.getEnv('FIREBASE_PROJECT_ID') ||
      adapter.getEnv('VITE_FIREBASE_PROJECT_ID') ||
      ''
    ).trim();
    const appId = (adapter.getEnv('VITE_FIREBASE_APP_ID') || '').trim();
    const firebaseEnabled = Boolean(apiKey && authDomain && projectId && appId);
    return jsonRes(200, {
      firebaseEnabled,
      firebaseConfig: firebaseEnabled ? { apiKey, authDomain, projectId, appId } : null,
    });
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`reg:${req.ip}`, 12, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Too many registration attempts. Retry in ${rl.retryAfterSec}s.` });
    }
    const username = String(body.username || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const rawAvatar = typeof body.avatarUrl === 'string' ? body.avatarUrl : '';

    if (username.length < 2 || username.length > 24 || !/^[a-zA-Z0-9_.\-\s]+$/.test(username)) {
      return jsonRes(400, {
        error: 'Username must be 2–24 characters using letters, numbers, spaces, dots, hyphens, or underscores.',
      });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonRes(400, { error: 'Please provide a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return jsonRes(400, { error: 'Password must be between 6 and 128 characters.' });
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return jsonRes(409, { error: 'An account with this email already exists.' });
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      return jsonRes(409, { error: 'That username is already taken.' });
    }

    const { hash, salt } = await adapter.hashPassword(password);
    const chosenAvatar = PRESET_AVATAR_URLS.includes(rawAvatar)
      ? rawAvatar
      : PRESET_AVATAR_URLS[db.users.length % PRESET_AVATAR_URLS.length];

    const seq = db.nextNexoraSeq || db.users.length + 1;
    db.nextNexoraSeq = seq + 1;

    const newUser: StoredUser = {
      id: newId('usr'),
      nexoraId: formatNexoraId(seq),
      username,
      email,
      passwordHash: hash,
      passwordSalt: salt,
      avatarUrl: chosenAvatar,
      bannerUrl: null,
      profileTheme: 'default',
      avatarDecoration: 'none',
      bio: '',
      nameEffect: 'none',
      badges: [],
      nitroTier: 'none',
      nitroExpiresAt: null,
      boostCredits: 0,
      xp: 0,
      level: 1,
      streakDays: 0,
      achievements: [],
      equippedItems: {
        nameEffect: 'none',
        badgeIds: [],
        emojiPackIds: ['prod_emoji_cyber'],
        stickerPackIds: ['prod_sticker_starter'],
      },
      stats: { messagesSent: 0, serversJoined: 0, voiceMinutes: 0, boostsGiven: 0 },
      twoFactorEnabled: false,
      platformRole: 'member',
      entitlements: [],
      ownedStoreItemIds: ['prod_frame_halo', 'prod_badge_pioneer', 'prod_emoji_cyber', 'prod_sticker_starter', 'prod_srv_icon_obsidian'],
      statusPreference: 'online',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    recordLoginAttempt(db, newUser, 'password', req, true);
    const { token } = await issueUserSession(db, newUser, req, adapter);
    await adapter.saveDb(db);

    const pub = toPublicUser(db, newUser, new Set([newUser.id]));
    return {
      status: 201,
      body: { token, user: pub },
      setCookie: token,
    };
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`login:${req.ip}`, 25, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s.` });
    }
    const identifier = String(body.identifier || body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!identifier || !password) {
      return jsonRes(400, { error: 'Email or username and password are required.' });
    }

    const user = db.users.find(
      (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
    );
    if (!user) {
      return jsonRes(401, { error: 'Invalid credentials.' });
    }
    if (user.isBanned) {
      appendSecurityLog(db, 'auth.login_blocked_banned', 'warning', `Banned user attempted login: ${user.username}`, user, req.ip);
      await adapter.saveDb(db);
      return jsonRes(403, { error: user.bannedReason || 'This account has been banned.' });
    }

    const valid = user.passwordHash ? await adapter.verifyPassword(password, user.passwordHash, user.passwordSalt) : false;
    if (!valid) {
      recordLoginAttempt(db, user, 'password', req, false);
      appendSecurityLog(db, 'auth.login_failed', 'info', `Failed password check for ${user.username}`, user, req.ip);
      await adapter.saveDb(db);
      return jsonRes(401, { error: 'Invalid credentials.' });
    }

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const challengeExp = Math.floor(Date.now() / 1000) + 300;
      const challengeToken = await adapter.signSessionToken({
        uid: user.id,
        sid: `2fa_${newId('chal')}`,
        exp: challengeExp,
      });
      await adapter.saveDb(db);
      return jsonRes(200, {
        requiresTwoFactor: true,
        challengeToken,
        username: user.username,
      });
    }

    recordLoginAttempt(db, user, 'password', req, true);
    const { token } = await issueUserSession(db, user, req, adapter);
    await adapter.saveDb(db);

    const onlineIds = adapter.getOnlineUserIds();
    onlineIds.add(user.id);
    return {
      status: 200,
      body: { token, user: toPublicUser(db, user, onlineIds) },
      setCookie: token,
    };
  }

  if (pathname === '/api/auth/2fa/verify-login' && method === 'POST') {
    const challengeToken = String(body.challengeToken || '').trim();
    const code = String(body.code || '').trim();
    if (!challengeToken || !code) {
      return jsonRes(400, { error: 'Verification code and challenge token are required.' });
    }
    const verified = await adapter.verifySessionToken(challengeToken);
    if (!verified || verified.exp * 1000 < Date.now() || !verified.sid?.startsWith('2fa_')) {
      return jsonRes(401, { error: 'Two-factor challenge expired. Sign in again.' });
    }
    const user = db.users.find((u) => u.id === verified.uid);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return jsonRes(401, { error: 'Invalid 2FA session.' });
    }

    let codeOk = await verifyTotpCode(user.twoFactorSecret, code, 1);
    if (!codeOk && Array.isArray(user.backupCodeHashes) && user.backupCodeHashes.length > 0) {
      const codeHash = await sha256Hex(code.toUpperCase());
      const idx = user.backupCodeHashes.indexOf(codeHash);
      if (idx !== -1) {
        user.backupCodeHashes.splice(idx, 1);
        codeOk = true;
        appendSecurityLog(db, 'security.backup_code_used', 'warning', `${user.username} signed in using a 2FA backup code`, user, req.ip);
      }
    }
    if (!codeOk) {
      recordLoginAttempt(db, user, '2fa', req, false);
      await adapter.saveDb(db);
      return jsonRes(401, { error: 'Invalid 6-digit authenticator or backup code.' });
    }

    recordLoginAttempt(db, user, '2fa', req, true);
    const { token } = await issueUserSession(db, user, req, adapter);
    await adapter.saveDb(db);
    const onlineIds = adapter.getOnlineUserIds();
    onlineIds.add(user.id);
    return {
      status: 200,
      body: { token, user: toPublicUser(db, user, onlineIds) },
      setCookie: token,
    };
  }

  if (pathname === '/api/auth/firebase' && method === 'POST') {
    const idToken = String(body.idToken || '').trim();
    if (!idToken) return jsonRes(400, { error: 'Firebase ID token is required.' });
    let fbUser: { uid: string; email?: string; name?: string; picture?: string };
    try {
      fbUser = await adapter.verifyFirebaseToken(idToken);
    } catch (err) {
      return jsonRes(401, { error: err instanceof Error ? err.message : 'Firebase token verification failed.' });
    }

    let user = db.users.find(
      (u) => u.firebaseUid === fbUser.uid || (fbUser.email && u.email.toLowerCase() === fbUser.email.toLowerCase())
    );
    if (user?.isBanned) {
      return jsonRes(403, { error: user.bannedReason || 'This account has been banned.' });
    }

    if (!user) {
      const baseUsername = String(body.username || fbUser.name || fbUser.email?.split('@')[0] || 'member')
        .replace(/[^a-zA-Z0-9_.\-\s]/g, '')
        .trim()
        .slice(0, 20) || 'nexora_member';
      let username = baseUsername;
      let suffix = 1;
      while (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
        username = `${baseUsername.slice(0, 18)}_${suffix++}`;
      }
      const seq = db.nextNexoraSeq || db.users.length + 1;
      db.nextNexoraSeq = seq + 1;
      const safeAvatar =
        sanitizeHttpUrl(typeof body.avatarUrl === 'string' ? body.avatarUrl : fbUser.picture, true) ||
        PRESET_AVATAR_URLS[db.users.length % PRESET_AVATAR_URLS.length];

      user = {
        id: newId('usr'),
        nexoraId: formatNexoraId(seq),
        firebaseUid: fbUser.uid,
        username,
        email: (fbUser.email || `${fbUser.uid}@firebase.local`).toLowerCase(),
        passwordHash: '',
        passwordSalt: '',
        avatarUrl: safeAvatar,
        bannerUrl: null,
        profileTheme: 'default',
        avatarDecoration: 'none',
        bio: '',
        nameEffect: 'none',
        badges: [],
        nitroTier: 'none',
        nitroExpiresAt: null,
        boostCredits: 0,
        xp: 0,
        level: 1,
        streakDays: 0,
        achievements: [],
        equippedItems: {
          nameEffect: 'none',
          badgeIds: [],
          emojiPackIds: ['prod_emoji_cyber'],
          stickerPackIds: ['prod_sticker_starter'],
        },
        stats: { messagesSent: 0, serversJoined: 0, voiceMinutes: 0, boostsGiven: 0 },
        twoFactorEnabled: false,
        platformRole: 'member',
        entitlements: [],
        ownedStoreItemIds: ['prod_frame_halo', 'prod_badge_pioneer', 'prod_emoji_cyber', 'prod_sticker_starter', 'prod_srv_icon_obsidian'],
        statusPreference: 'online',
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    } else if (!user.firebaseUid) {
      user.firebaseUid = fbUser.uid;
    }

    recordLoginAttempt(db, user, 'firebase', req, true);
    const { token } = await issueUserSession(db, user, req, adapter);
    await adapter.saveDb(db);

    const onlineIds = adapter.getOnlineUserIds();
    onlineIds.add(user.id);
    return {
      status: 200,
      body: { token, user: toPublicUser(db, user, onlineIds) },
      setCookie: token,
    };
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const auth = await authenticateRequest(req, adapter);
    if (auth?.sessionId) {
      db.sessions = db.sessions.filter((s) => s.id !== auth.sessionId);
      await adapter.saveDb(db);
    }
    return { status: 200, body: { ok: true }, clearCookie: true };
  }

  // Allow public extended routes through without forcing 401 in handleCoreRoutes
  if (pathname === '/api/apk/latest' || pathname.startsWith('/api/auth/password-reset/')) {
    return null;
  }

  // All subsequent Core routes require authentication
  const auth = await authenticateRequest(req, adapter);
  if (!auth) {
    return jsonRes(401, { error: 'Authentication required. Please sign in.' });
  }
  const currentUser = auth.user;
  currentUser.lastActiveAt = new Date().toISOString();
  const onlineIds = adapter.getOnlineUserIds();
  onlineIds.add(currentUser.id);
  const isOwner = isVerifiedOwnerAccount(db, currentUser);

  const maintenanceBlock = checkMaintenanceGate(req, db, currentUser);
  if (maintenanceBlock) return maintenanceBlock;

  if (pathname === '/api/auth/me' && method === 'GET') {
    return jsonRes(200, { user: toPublicUser(db, currentUser, onlineIds, true) });
  }

  // Phase 13: User Security (2FA, Active Sessions, Login History)
  if (pathname === '/api/security/overview' && method === 'GET') {
    const sessions = db.sessions
      .filter((s) => s.userId === currentUser.id)
      .map((s) => ({ ...s, isCurrent: s.id === auth.sessionId }));
    const loginHistory = db.loginHistory.filter((l) => l.userId === currentUser.id).slice(0, 20);
    return jsonRes(200, {
      twoFactorEnabled: Boolean(currentUser.twoFactorEnabled),
      backupCodesRemaining: (currentUser.backupCodeHashes || []).length,
      sessions,
      loginHistory,
    });
  }

  if (pathname === '/api/security/2fa/setup' && method === 'POST') {
    const secret = generateTotpSecret();
    currentUser.twoFactorPendingSecret = secret;
    await adapter.saveDb(db);
    return jsonRes(200, {
      secret,
      otpauthUri: buildOtpAuthUri(secret, `${currentUser.username} (${currentUser.nexoraId})`),
    });
  }

  if (pathname === '/api/security/2fa/enable' && method === 'POST') {
    const code = String(body.code || '').trim();
    const secret = currentUser.twoFactorPendingSecret;
    if (!secret) {
      return jsonRes(400, { error: 'Initialize 2FA setup first.' });
    }
    const ok = await verifyTotpCode(secret, code, 1);
    if (!ok) {
      return jsonRes(400, { error: 'Invalid 6-digit authenticator code.' });
    }
    const backupCodes = generateBackupCodes(6);
    const hashes = await Promise.all(backupCodes.map((c) => sha256Hex(c.toUpperCase())));
    currentUser.twoFactorEnabled = true;
    currentUser.twoFactorSecret = secret;
    currentUser.twoFactorPendingSecret = null;
    currentUser.backupCodeHashes = hashes;
    appendSecurityLog(db, 'security.2fa_enabled', 'info', `${currentUser.username} enabled Two-Factor Authentication`, currentUser, req.ip);
    await adapter.saveDb(db);
    return jsonRes(200, {
      enabled: true,
      backupCodes,
      user: toPublicUser(db, currentUser, onlineIds),
    });
  }

  if (pathname === '/api/security/2fa/disable' && method === 'POST') {
    const code = String(body.code || '').trim();
    if (!currentUser.twoFactorEnabled || !currentUser.twoFactorSecret) {
      return jsonRes(400, { error: '2FA is not currently enabled.' });
    }
    const ok = await verifyTotpCode(currentUser.twoFactorSecret, code, 1);
    if (!ok) {
      return jsonRes(400, { error: 'Enter a valid 6-digit authenticator code to disable 2FA.' });
    }
    currentUser.twoFactorEnabled = false;
    currentUser.twoFactorSecret = null;
    currentUser.twoFactorPendingSecret = null;
    currentUser.backupCodeHashes = [];
    appendSecurityLog(db, 'security.2fa_disabled', 'warning', `${currentUser.username} disabled Two-Factor Authentication`, currentUser, req.ip);
    await adapter.saveDb(db);
    return jsonRes(200, { enabled: false, user: toPublicUser(db, currentUser, onlineIds) });
  }

  const revokeSesMatch = pathname.match(/^\/api\/security\/sessions\/([^/]+)$/);
  if (revokeSesMatch && method === 'DELETE') {
    const sesId = revokeSesMatch[1];
    const target = db.sessions.find((s) => s.id === sesId && s.userId === currentUser.id);
    if (!target) return jsonRes(404, { error: 'Session not found.' });
    db.sessions = db.sessions.filter((s) => s.id !== sesId);
    appendSecurityLog(db, 'security.session_revoked', 'info', `${currentUser.username} revoked session ${sesId}`, currentUser, req.ip);
    await adapter.saveDb(db);
    return jsonRes(200, { revoked: true, sessionId: sesId });
  }

  // Uploads (Images, Audio voice messages, and Safe Documents)
  if (pathname === '/api/uploads' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`upload:${currentUser.id}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Upload rate limit reached. Try again in ${rl.retryAfterSec}s.` });
    }
    const dataUrl = String(body.dataUrl || '');
    const purpose = String(body.purpose || 'chat');
    const match = dataUrl.match(/^data:([a-zA-Z0-9.+/-]+)(?:;[^,]*)?;base64,(.+)$/);
    if (!match) {
      return jsonRes(400, { error: 'Invalid file upload format.' });
    }
    const mime = match[1].toLowerCase();
    const mimeMeta = ALLOWED_MIME_MAP[mime];
    if (!mimeMeta || (mimeMeta.kind === 'video' && purpose !== 'story' && purpose !== 'capsule')) {
      return jsonRes(400, {
        error: 'Unsupported file type. Allowed: PNG, JPG, WEBP, GIF, WEBM/OGG/MP3/WAV/M4A audio, PDF, TXT, ZIP, JSON (MP4/WEBM video allowed for Stories & Memory Capsules).',
      });
    }

    const effEntitlements = computeEffectiveEntitlements(db, currentUser);
    if (purpose === 'store' && !isOwner) {
      return jsonRes(403, { error: 'Only Verified Platform Owner can upload store decoration assets.' });
    }
    if (purpose === 'avatar' && !effEntitlements.includes('custom_avatar')) {
      return jsonRes(403, { error: 'Custom Profile Picture requires unlocking in the NEXORA Store or Nitro.' });
    }
    if (purpose === 'banner' && !effEntitlements.includes('profile_banner')) {
      return jsonRes(403, { error: 'Profile Banner requires unlocking in the NEXORA Store or Nitro.' });
    }

    const rawB64 = match[2];
    const binary = atob(rawB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const maxBytes = getUserMaxUploadBytes(currentUser, isOwner);
    if (bytes.byteLength > maxBytes) {
      const limitMb = Math.round(maxBytes / (1024 * 1024));
      return jsonRes(400, {
        error: `File exceeds your ${limitMb} MB upload limit.${!isNitroActive(currentUser) ? ' Upgrade to NEXORA Nitro for 12 MB uploads.' : ''}`,
      });
    }

    const url = await adapter.saveUpload(bytes, mimeMeta.ext, mime);
    return jsonRes(201, { url, mimeType: mime, sizeBytes: bytes.byteLength, kind: mimeMeta.kind });
  }

  // Profile Update (Phase 4 + Backward Compatibility)
  if (pathname === '/api/profile' && method === 'PATCH') {
    const effEntitlements = computeEffectiveEntitlements(db, currentUser);

    if (typeof body.username === 'string') {
      const nextName = body.username.trim();
      if (nextName.length < 2 || nextName.length > 24 || !/^[a-zA-Z0-9_.\-\s]+$/.test(nextName)) {
        return jsonRes(400, { error: 'Username must be 2–24 characters.' });
      }
      if (db.users.some((u) => u.id !== currentUser.id && u.username.toLowerCase() === nextName.toLowerCase())) {
        return jsonRes(409, { error: 'That username is already in use.' });
      }
      currentUser.username = nextName;
    }

    if (typeof body.bio === 'string') {
      currentUser.bio = body.bio.trim().slice(0, 220);
    }
    if (body.customStatusEmoji !== undefined) {
      currentUser.customStatusEmoji = body.customStatusEmoji ? String(body.customStatusEmoji).trim().slice(0, 8) : null;
    }
    if (body.customStatusText !== undefined) {
      currentUser.customStatusText = body.customStatusText ? String(body.customStatusText).trim().slice(0, 80) : null;
    }

    if (typeof body.avatarUrl === 'string') {
      const nextAv = sanitizeHttpUrl(body.avatarUrl, true);
      if (!nextAv) return jsonRes(400, { error: 'Invalid avatar URL.' });
      if (!PRESET_AVATAR_URLS.includes(nextAv) && !effEntitlements.includes('custom_avatar')) {
        return jsonRes(403, { error: 'Custom avatar requires Custom Profile Picture or Nitro.' });
      }
      currentUser.avatarUrl = nextAv;
    }

    if (body.bannerUrl !== undefined) {
      if (body.bannerUrl === null || body.bannerUrl === '') {
        currentUser.bannerUrl = null;
      } else {
        if (!effEntitlements.includes('profile_banner')) {
          return jsonRes(403, { error: 'Custom Profile Banner requires unlocking in the Store or Nitro.' });
        }
        const safeBanner = sanitizeHttpUrl(String(body.bannerUrl), true);
        if (!safeBanner) return jsonRes(400, { error: 'Invalid banner URL.' });
        currentUser.bannerUrl = safeBanner;
      }
    }

    if (body.profileBgUrl !== undefined) {
      if (body.profileBgUrl === null || body.profileBgUrl === '') {
        currentUser.profileBgUrl = null;
      } else {
        if (!isOwner && !isNitroActive(currentUser)) {
          return jsonRes(403, { error: 'Custom profile background requires NEXORA Nitro.' });
        }
        const safeBg = sanitizeHttpUrl(String(body.profileBgUrl), true);
        if (!safeBg) return jsonRes(400, { error: 'Invalid profile background URL.' });
        currentUser.profileBgUrl = safeBg;
      }
    }

    if (body.profileMusicUrl !== undefined) {
      if (body.profileMusicUrl === null || body.profileMusicUrl === '') {
        currentUser.profileMusicUrl = null;
      } else {
        const safeMusic = validateMusicUrl(String(body.profileMusicUrl));
        if (!safeMusic) {
          return jsonRes(400, { error: 'Profile music link must be a valid HTTPS link from Spotify, YouTube, SoundCloud, or Apple Music.' });
        }
        currentUser.profileMusicUrl = safeMusic;
      }
    }

    if (typeof body.profileTheme === 'string') {
      const themeItem = findEffectiveStoreProduct(db, body.profileTheme);
      const isLegacyTheme = VALID_THEMES.includes(body.profileTheme as ProfileThemeId);
      if (!isLegacyTheme && (!themeItem || themeItem.category !== 'profile_themes')) {
        return jsonRes(400, { error: 'Invalid profile theme.' });
      }
      const themeAllowed =
        body.profileTheme === 'default' ||
        isOwner ||
        effEntitlements.includes('profile_theme') ||
        (themeItem && (themeItem.isFree || (currentUser.ownedStoreItemIds || []).includes(themeItem.id)));
      if (!themeAllowed) {
        return jsonRes(403, { error: 'Profile themes require unlocking in the NEXORA Store or Nitro.' });
      }
      currentUser.profileTheme = body.profileTheme as ProfileThemeId;
    }

    if (typeof body.avatarDecoration === 'string') {
      const decoItem = findEffectiveStoreProduct(db, body.avatarDecoration);
      const isLegacyDeco = VALID_DECORATIONS.includes(body.avatarDecoration as AvatarDecorationId);
      const isValidDecoItem =
        decoItem && (decoItem.category === 'avatar_frames' || decoItem.category === 'animated_frames');
      if (!isLegacyDeco && !isValidDecoItem) {
        return jsonRes(400, { error: 'Invalid avatar decoration.' });
      }
      const decoAllowed =
        body.avatarDecoration === 'none' ||
        isOwner ||
        effEntitlements.includes('profile_decoration') ||
        (decoItem && (decoItem.isFree || (currentUser.ownedStoreItemIds || []).includes(decoItem.id)));
      if (!decoAllowed) {
        return jsonRes(403, { error: 'Avatar decorations require unlocking in the Store or Nitro.' });
      }
      currentUser.avatarDecoration = body.avatarDecoration as AvatarDecorationId;
      if (body.avatarDecoration === 'none') {
        currentUser.equippedItems.avatarFrameId = null;
        currentUser.equippedItems.animatedDecorationId = null;
      } else if (decoItem?.category === 'animated_frames') {
        currentUser.equippedItems.animatedDecorationId = decoItem.id;
      } else if (decoItem?.category === 'avatar_frames') {
        currentUser.equippedItems.avatarFrameId = decoItem.id;
      }
    }

    if (typeof body.nameEffect === 'string') {
      const fxItem = findEffectiveStoreProduct(db, body.nameEffect);
      const isLegacyFx = VALID_NAME_EFFECTS.includes(body.nameEffect as NameEffectId);
      if (!isLegacyFx && (!fxItem || fxItem.category !== 'name_effects')) {
        return jsonRes(400, { error: 'Invalid name effect.' });
      }
      currentUser.nameEffect = body.nameEffect as NameEffectId;
      currentUser.equippedItems.nameEffect = currentUser.nameEffect;
      if (fxItem?.category === 'name_effects') {
        currentUser.equippedItems.usernameEffectId = fxItem.id;
      } else if (body.nameEffect === 'none') {
        currentUser.equippedItems.usernameEffectId = null;
      }
    }

    let presenceChanged = false;
    if (typeof body.statusPreference === 'string') {
      const nextSt = body.statusPreference as PresenceStatus;
      if (!['online', 'idle', 'dnd', 'offline'].includes(nextSt)) {
        return jsonRes(400, { error: 'Invalid status preference.' });
      }
      currentUser.statusPreference = nextSt;
      presenceChanged = true;
    }

    await adapter.saveDb(db);
    const pub = toPublicUser(db, currentUser, onlineIds);
    adapter.broadcastToAll({ type: 'user:updated', user: pub });
    if (presenceChanged) {
      adapter.broadcastToAll({
        type: 'presence:changed',
        userId: currentUser.id,
        effectiveStatus: pub.effectiveStatus,
      });
    }
    return jsonRes(200, { user: pub });
  }

  // Notification Preferences
  if (pathname === '/api/notifications/preferences' && method === 'PATCH') {
    const existing = db.notificationPrefs[currentUser.id] || {
      dnd: false,
      soundEnabled: true,
      mutedTargetIds: [],
      browserPushEnabled: false,
    };
    if (typeof body.dnd === 'boolean') existing.dnd = body.dnd;
    if (typeof body.soundEnabled === 'boolean') existing.soundEnabled = body.soundEnabled;
    if (typeof body.browserPushEnabled === 'boolean') existing.browserPushEnabled = body.browserPushEnabled;
    if (typeof body.toggleMuteTargetId === 'string') {
      const tid = body.toggleMuteTargetId;
      if (existing.mutedTargetIds.includes(tid)) {
        existing.mutedTargetIds = existing.mutedTargetIds.filter((x) => x !== tid);
      } else {
        existing.mutedTargetIds.push(tid);
      }
    }
    db.notificationPrefs[currentUser.id] = existing;
    await adapter.saveDb(db);
    return jsonRes(200, { notificationPrefs: existing });
  }

  // Workspace Snapshot
  if (pathname === '/api/workspace' && method === 'GET') {
    await processDueScheduledAndTempItems(adapter);
    const userServers = db.servers.filter((s) => s.memberIds.includes(currentUser.id));
    const userServerIds = new Set(userServers.map((s) => s.id));
    const userChannels = db.channels.filter((c) => userServerIds.has(c.serverId));
    const userCategories = db.categories.filter((c) => userServerIds.has(c.serverId));
    const userRoles = db.serverRoles.filter((r) => userServerIds.has(r.serverId));
    const userReactionRoles = db.reactionRoles.filter((rr) => userServerIds.has(rr.serverId));
    const userFriendships = db.friendships.filter(
      (f) => f.requesterId === currentUser.id || f.recipientId === currentUser.id
    );
    const userDmThreads = db.dmThreads.filter((d) => d.participantIds.includes(currentUser.id));
    const userGroupDms = db.groupDms.filter((g) => g.participantIds.includes(currentUser.id));
    const userBookmarks = db.bookmarks.filter((b) => b.userId === currentUser.id);
    const blockedUserIds = db.userBlocks[currentUser.id] || [];
    const notificationPrefs = db.notificationPrefs[currentUser.id] || {
      dnd: false,
      soundEnabled: true,
      mutedTargetIds: [],
      browserPushEnabled: false,
    };

    const userReads = db.readTimestamps[currentUser.id] || {};
    const unreadCounts: Record<string, number> = {};
    const validTargets = new Set<string>([
      ...userChannels.map((c) => c.id),
      ...userDmThreads.map((d) => d.id),
      ...userGroupDms.map((g) => g.id),
    ]);

    for (const msg of db.messages) {
      if (!validTargets.has(msg.targetId) || msg.authorId === currentUser.id) continue;
      if (getBlockedSet(db, currentUser.id).has(msg.authorId)) continue;
      const lastRead = userReads[msg.targetId];
      if (!lastRead || msg.createdAt > lastRead) {
        unreadCounts[msg.targetId] = (unreadCounts[msg.targetId] || 0) + 1;
      }
    }

    const voiceOccupancy: Record<string, string[]> = {};
    for (const chn of userChannels) {
      if (chn.type === 'voice') {
        voiceOccupancy[chn.id] = Array.from(CALL_STORE.voiceRooms.get(chn.id) || []);
      }
    }

    return jsonRes(200, {
      user: toPublicUser(db, currentUser, onlineIds, true),
      wallet: {
        balanceBdt: currentUser.balanceBdt || 0,
        totalCreditedBdt: currentUser.totalCreditedBdt || 0,
        totalSpentBdt: currentUser.totalSpentBdt || 0,
      },
      privacySettings: currentUser.privacySettings ?? { ...DEFAULT_PRIVACY_SETTINGS },
      ranks: db.ranks,
      notifications: db.notifications.filter((n) => n.userId === currentUser.id).slice(0, 80),
      emergencyAlerts: getActiveEmergencyAlertsForUser(db, currentUser.id),
      stories: getVisibleStoriesForUser(db, currentUser.id),
      customEmojis: db.customEmojis,
      customStickers: db.customStickers,
      apkRelease: db.apkRelease ?? null,
      servers: userServers,
      channels: userChannels,
      categories: userCategories,
      serverRoles: userRoles,
      reactionRoles: userReactionRoles,
      users: buildPublicUsersForWorkspace(db, currentUser, onlineIds),
      friendships: userFriendships,
      dmThreads: userDmThreads,
      groupDms: userGroupDms,
      blockedUserIds,
      bookmarks: userBookmarks,
      notificationPrefs,
      unreadCounts,
      voiceOccupancy,
      uiPrefs: db.uiPrefsByUser[currentUser.id] || DEFAULT_UI_PREFS,
      platformConfig: db.platformConfig || createDefaultPlatformConfig(),
    });
  }

  // Calls & WebRTC ICE Config (/api/calls/config and /api/webrtc/ice-servers)
  if ((pathname === '/api/calls/config' || pathname === '/api/webrtc/ice-servers') && method === 'GET') {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ];
    const turnUrls = (adapter.getEnv('TURN_URLS') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const turnUsername = (adapter.getEnv('TURN_USERNAME') || '').trim();
    const turnCredential = (adapter.getEnv('TURN_CREDENTIAL') || '').trim();
    if (turnUrls.length > 0) {
      iceServers.push({
        urls: turnUrls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
    return jsonRes(200, {
      iceServers,
      turnConfigured: turnUrls.length > 0,
      turnStatus: turnUrls.length > 0 ? 'CONFIGURED' : 'NOT CONFIGURED (STUN-only P2P)',
    });
  }

  if (pathname === '/api/calls/history' && method === 'GET') {
    const accessibleServers = getAccessibleServerIds(db, currentUser.id);
    const history = db.callHistory
      .filter(
        (c) =>
          c.participantIds.includes(currentUser.id) ||
          c.initiatorId === currentUser.id ||
          (c.scope === 'voice_channel' &&
            accessibleServers.has(db.channels.find((ch) => ch.id === c.targetId)?.serverId || ''))
      )
      .slice(0, 60);
    return jsonRes(200, { history });
  }

  if (pathname === '/api/calls/start' && method === 'POST') {
    const scope = (body.scope as 'dm' | 'group_dm' | 'voice_channel') || 'dm';
    const targetId = String(body.targetId || '');
    const mediaMode = body.mediaMode === 'video' ? 'video' : 'audio';
    const callId = String(body.callId || newId('call'));
    const rec: CallHistoryRecord = {
      id: callId,
      scope,
      targetId,
      initiatorId: currentUser.id,
      mediaMode,
      participantIds: [currentUser.id],
      status: 'active',
      startedAt: new Date().toISOString(),
      endedAt: null,
      durationSeconds: 0,
    };
    db.callHistory.unshift(rec);
    if (db.callHistory.length > 200) db.callHistory.length = 200;
    await adapter.saveDb(db);
    return jsonRes(201, { call: rec });
  }

  const endCallMatch = pathname.match(/^\/api\/calls\/([^/]+)\/end$/);
  if (endCallMatch && method === 'POST') {
    const callId = endCallMatch[1];
    const rec = db.callHistory.find((c) => c.id === callId);
    if (rec && !rec.endedAt) {
      rec.endedAt = new Date().toISOString();
      rec.status = 'ended';
      rec.durationSeconds = Math.max(
        0,
        Math.round((new Date(rec.endedAt).getTime() - new Date(rec.startedAt).getTime()) / 1000)
      );
      await adapter.saveDb(db);
    }
    return jsonRes(200, { ok: true, call: rec || null });
  }

  // Group DMs
  if (pathname === '/api/group-dms' && method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 48);
    const rawParticipants = Array.isArray(body.participantIds) ? body.participantIds : [];
    const participantIds = Array.from(
      new Set<string>([currentUser.id, ...rawParticipants.map((id) => String(id))])
    ).filter((id) => db.users.some((u) => u.id === id && !u.isBanned));

    if (participantIds.length < 2) {
      return jsonRes(400, { error: 'Select at least one other member for a Group DM.' });
    }
    if (participantIds.length > 20) {
      return jsonRes(400, { error: 'Group DMs support up to 20 participants.' });
    }
    const now = new Date().toISOString();
    const grp: GroupDmRecord = {
      id: newId('grp'),
      name:
        name ||
        participantIds
          .map((id) => db.users.find((u) => u.id === id)?.username || '')
          .filter(Boolean)
          .slice(0, 3)
          .join(', '),
      iconUrl: null,
      ownerId: currentUser.id,
      participantIds,
      lastMessageAt: now,
      createdAt: now,
    };
    db.groupDms.push(grp);
    await adapter.saveDb(db);
    const pubUsers = participantIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u, onlineIds));
    adapter.broadcastToUsers(participantIds, { type: 'group_dm:created', group: grp, users: pubUsers });
    return jsonRes(201, { group: grp, users: pubUsers });
  }

  const groupDmPatchMatch = pathname.match(/^\/api\/group-dms\/([^/]+)$/);
  if (groupDmPatchMatch && method === 'PATCH') {
    const groupId = groupDmPatchMatch[1];
    const grp = db.groupDms.find((g) => g.id === groupId);
    if (!grp || !grp.participantIds.includes(currentUser.id)) {
      return jsonRes(404, { error: 'Group DM not found.' });
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      grp.name = body.name.trim().slice(0, 48);
    }
    if (typeof body.addUserId === 'string') {
      const target = db.users.find((u) => u.id === body.addUserId && !u.isBanned);
      if (target && !grp.participantIds.includes(target.id)) {
        grp.participantIds.push(target.id);
      }
    }
    if (typeof body.removeUserId === 'string' && grp.ownerId === currentUser.id && body.removeUserId !== grp.ownerId) {
      grp.participantIds = grp.participantIds.filter((id) => id !== body.removeUserId);
      adapter.broadcastToUsers([String(body.removeUserId)], { type: 'group_dm:removed', groupId });
    }
    await adapter.saveDb(db);
    const pubUsers = grp.participantIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u, onlineIds));
    adapter.broadcastToUsers(grp.participantIds, { type: 'group_dm:updated', group: grp, users: pubUsers });
    return jsonRes(200, { group: grp, users: pubUsers });
  }

  const groupDmLeaveMatch = pathname.match(/^\/api\/group-dms\/([^/]+)\/leave$/);
  if (groupDmLeaveMatch && method === 'POST') {
    const groupId = groupDmLeaveMatch[1];
    const grp = db.groupDms.find((g) => g.id === groupId);
    if (!grp || !grp.participantIds.includes(currentUser.id)) {
      return jsonRes(404, { error: 'Group DM not found.' });
    }
    grp.participantIds = grp.participantIds.filter((id) => id !== currentUser.id);
    if (grp.participantIds.length === 0) {
      db.groupDms = db.groupDms.filter((g) => g.id !== groupId);
    } else {
      if (grp.ownerId === currentUser.id) grp.ownerId = grp.participantIds[0];
      const pubUsers = grp.participantIds
        .map((id) => db.users.find((u) => u.id === id))
        .filter((u): u is StoredUser => Boolean(u))
        .map((u) => toPublicUser(db, u, onlineIds));
      adapter.broadcastToUsers(grp.participantIds, { type: 'group_dm:updated', group: grp, users: pubUsers });
    }
    await adapter.saveDb(db);
    return jsonRes(200, { left: true, groupId });
  }

  // Bookmarks
  if (pathname === '/api/bookmarks' && method === 'GET') {
    return jsonRes(200, { bookmarks: db.bookmarks.filter((b) => b.userId === currentUser.id) });
  }

  if (pathname === '/api/bookmarks' && method === 'POST') {
    const messageId = String(body.messageId || '');
    const msg = db.messages.find((m) => m.id === messageId);
    if (!msg || !userCanAccessTarget(db, currentUser.id, msg.targetType, msg.targetId).allowed) {
      return jsonRes(404, { error: 'Message not found.' });
    }
    const existing = db.bookmarks.find((b) => b.userId === currentUser.id && b.messageId === messageId);
    if (existing) return jsonRes(200, { bookmark: existing });
    const author = db.users.find((u) => u.id === msg.authorId);
    const bm = {
      id: newId('bm'),
      userId: currentUser.id,
      messageId: msg.id,
      targetType: msg.targetType,
      targetId: msg.targetId,
      authorUsername: author?.username || 'Member',
      snippet: msg.content.slice(0, 140) || (msg.imageUrl ? '[Image]' : '[Attachment]'),
      createdAt: new Date().toISOString(),
    };
    db.bookmarks.unshift(bm);
    await adapter.saveDb(db);
    return jsonRes(201, { bookmark: bm });
  }

  const bookmarkDeleteMatch = pathname.match(/^\/api\/bookmarks\/([^/]+)$/);
  if (bookmarkDeleteMatch && method === 'DELETE') {
    const bmId = bookmarkDeleteMatch[1];
    db.bookmarks = db.bookmarks.filter((b) => !(b.userId === currentUser.id && (b.id === bmId || b.messageId === bmId)));
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true });
  }

  // Scheduled Messages
  if (pathname === '/api/scheduled-messages' && method === 'GET') {
    await processDueScheduledAndTempItems(adapter);
    const items = db.scheduledMessages.filter((s) => s.authorId === currentUser.id && s.status === 'scheduled');
    return jsonRes(200, { scheduledMessages: items });
  }

  if (pathname === '/api/scheduled-messages' && method === 'POST') {
    const targetType = body.targetType as 'channel' | 'dm' | 'group_dm';
    const targetId = String(body.targetId || '');
    const content = String(body.content || '').trim();
    const deliverAt = String(body.deliverAt || '');
    if (!userCanAccessTarget(db, currentUser.id, targetType, targetId).allowed) {
      return jsonRes(403, { error: 'Cannot schedule message for this target.' });
    }
    if (!content || content.length > 2000) {
      return jsonRes(400, { error: 'Message content must be 1–2000 characters.' });
    }
    const deliverMs = new Date(deliverAt).getTime();
    if (Number.isNaN(deliverMs) || deliverMs <= Date.now() + 5000) {
      return jsonRes(400, { error: 'Scheduled delivery time must be at least 5 seconds in the future.' });
    }
    const rec = {
      id: newId('sched'),
      authorId: currentUser.id,
      targetType,
      targetId,
      content,
      imageUrl: null,
      deliverAt: new Date(deliverMs).toISOString(),
      status: 'scheduled' as const,
      createdAt: new Date().toISOString(),
    };
    db.scheduledMessages.push(rec);
    await adapter.saveDb(db);
    return jsonRes(201, { scheduledMessage: rec });
  }

  const schedDelMatch = pathname.match(/^\/api\/scheduled-messages\/([^/]+)$/);
  if (schedDelMatch && method === 'DELETE') {
    const id = schedDelMatch[1];
    const item = db.scheduledMessages.find((s) => s.id === id && s.authorId === currentUser.id);
    if (!item) return jsonRes(404, { error: 'Scheduled message not found.' });
    item.status = 'cancelled';
    await adapter.saveDb(db);
    return jsonRes(200, { cancelled: true });
  }

  // Blocks & Reports
  if (pathname === '/api/blocks' && method === 'GET') {
    return jsonRes(200, { blockedUserIds: db.userBlocks[currentUser.id] || [] });
  }

  if (pathname === '/api/blocks' && method === 'POST') {
    const targetUserId = String(body.targetUserId || '');
    if (!targetUserId || targetUserId === currentUser.id) {
      return jsonRes(400, { error: 'Invalid user to block.' });
    }
    const list = db.userBlocks[currentUser.id] || [];
    if (!list.includes(targetUserId)) {
      list.push(targetUserId);
      db.userBlocks[currentUser.id] = list;
      await adapter.saveDb(db);
    }
    return jsonRes(200, { blockedUserIds: list });
  }

  const blockDelMatch = pathname.match(/^\/api\/blocks\/([^/]+)$/);
  if (blockDelMatch && method === 'DELETE') {
    const targetUserId = blockDelMatch[1];
    db.userBlocks[currentUser.id] = (db.userBlocks[currentUser.id] || []).filter((id) => id !== targetUserId);
    await adapter.saveDb(db);
    return jsonRes(200, { blockedUserIds: db.userBlocks[currentUser.id] });
  }

  if (pathname === '/api/reports' && method === 'POST') {
    const targetType = (body.targetType as 'user' | 'message' | 'server') || 'user';
    const targetId = String(body.targetId || '');
    const targetLabel = String(body.targetLabel || targetId).slice(0, 80);
    const reason = String(body.reason || '').trim().slice(0, 500);
    if (!targetId || reason.length < 4) {
      return jsonRes(400, { error: 'Provide a clear reason (at least 4 characters) for your report.' });
    }
    const rep: UserReportRecord = {
      id: newId('rep'),
      reporterId: currentUser.id,
      reporterUsername: currentUser.username,
      targetType,
      targetId,
      targetLabel,
      reason,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    db.userReports.unshift(rep);
    appendSecurityLog(db, 'moderation.report_submitted', 'info', `${currentUser.username} reported ${targetType} (${targetLabel})`, currentUser, req.ip);
    await adapter.saveDb(db);
    return jsonRes(201, { report: rep });
  }

  // Messages: Fetch, Send, Edit, Delete, React, Pin, Forward, Poll Vote, Read
  const msgTargetMatch = pathname.match(/^\/api\/messages\/(channel|dm|group_dm)\/([^/]+)$/);
  if (msgTargetMatch) {
    const targetType = msgTargetMatch[1] as 'channel' | 'dm' | 'group_dm';
    const targetId = msgTargetMatch[2];
    const access = userCanAccessTarget(db, currentUser.id, targetType, targetId);
    if (!access.allowed) {
      return jsonRes(403, { error: access.error || 'Access denied.' });
    }

    if (method === 'GET') {
      await processDueScheduledAndTempItems(adapter);
      const blocked = getBlockedSet(db, currentUser.id);
      const msgs = db.messages.filter(
        (m) => m.targetType === targetType && m.targetId === targetId && !blocked.has(m.authorId)
      );
      if (!db.readTimestamps[currentUser.id]) db.readTimestamps[currentUser.id] = {};
      db.readTimestamps[currentUser.id][targetId] = new Date().toISOString();

      // Update read receipts on latest messages by others
      const now = new Date().toISOString();
      let receiptsChanged = false;
      for (const m of msgs.slice(-15)) {
        if (m.authorId === currentUser.id) continue;
        if (!Array.isArray(m.seenBy)) m.seenBy = [];
        if (!m.seenBy.some((s) => s.userId === currentUser.id)) {
          m.seenBy.push({ userId: currentUser.id, readAt: now });
          receiptsChanged = true;
          adapter.broadcastToUsers([m.authorId], { type: 'message:updated', message: m });
        }
      }
      if (receiptsChanged) await adapter.saveDb(db);
      return jsonRes(200, { messages: msgs });
    }

    if (method === 'POST') {
      const rl = GLOBAL_RATE_LIMITER.check(`msg:${currentUser.id}`, 40, 30 * 1000);
      if (!rl.allowed) {
        return jsonRes(429, { error: `You are sending messages too quickly. Wait ${rl.retryAfterSec}s.` });
      }
      if (currentUser.isSuspended) {
        return jsonRes(403, { error: 'Your account is temporarily suspended from sending messages.' });
      }
      if (targetType === 'channel' && access.server) {
        const srv = access.server;
        if (srv.status !== 'active') {
          return jsonRes(403, { error: `This server is currently ${srv.status}. Messaging is disabled.` });
        }
        const timeoutIso = srv.timeoutUntil?.[currentUser.id];
        if (timeoutIso && new Date(timeoutIso).getTime() > Date.now()) {
          return jsonRes(403, { error: `You are timed out in this server until ${new Date(timeoutIso).toLocaleTimeString()}.` });
        }
        if (
          srv.requireRulesAcceptance &&
          srv.ownerId !== currentUser.id &&
          !(srv.acceptedRulesUserIds || []).includes(currentUser.id)
        ) {
          return jsonRes(403, { error: 'Please accept the server rules before sending messages here.' });
        }
        const chn = db.channels.find((c) => c.id === targetId);
        if (chn?.permission === 'owner_only' && srv.ownerId !== currentUser.id) {
          return jsonRes(403, { error: 'Only the server owner can post in this channel.' });
        }
      } else if (targetType === 'dm') {
        const dm = db.dmThreads.find((d) => d.id === targetId);
        const peerId = dm?.participantIds.find((id) => id !== currentUser.id);
        if (peerId && isBlockedBetween(db, currentUser.id, peerId)) {
          return jsonRes(403, { error: 'Direct messages are blocked between these accounts.' });
        }
      }

      const content = typeof body.content === 'string' ? body.content.trim() : '';
      const imageUrl = sanitizeHttpUrl(typeof body.imageUrl === 'string' ? body.imageUrl : null, true);
      const stickerUrl = typeof body.stickerUrl === 'string' ? body.stickerUrl.slice(0, 64) : null;
      const rawAttachments = Array.isArray(body.attachments) ? (body.attachments as MessageAttachment[]) : [];
      const attachments: MessageAttachment[] = rawAttachments
        .filter((a) => a && typeof a.url === 'string' && sanitizeHttpUrl(a.url, true))
        .slice(0, 4)
        .map((a) => ({
          id: String(a.id || newId('att')),
          url: sanitizeHttpUrl(a.url, true)!,
          name: String(a.name || 'attachment').slice(0, 80),
          mimeType: String(a.mimeType || 'application/octet-stream').slice(0, 64),
          sizeBytes: Number(a.sizeBytes) || 0,
          kind: a.kind === 'audio' ? 'audio' : a.kind === 'image' ? 'image' : 'file',
          durationSec: typeof a.durationSec === 'number' ? a.durationSec : undefined,
        }));

      let poll: MessagePoll | null = null;
      if (body.poll && typeof body.poll === 'object') {
        const p = body.poll as { question?: string; options?: string[]; multiSelect?: boolean };
        const q = String(p.question || '').trim().slice(0, 140);
        const opts = Array.isArray(p.options)
          ? p.options.map((o) => String(o).trim().slice(0, 60)).filter(Boolean).slice(0, 6)
          : [];
        if (q && opts.length >= 2) {
          poll = {
            question: q,
            options: opts.map((text, idx) => ({ id: `opt_${idx + 1}`, text, voterIds: [] })),
            multiSelect: Boolean(p.multiSelect),
            endsAt: null,
          };
        }
      }

      if (!content && !imageUrl && attachments.length === 0 && !poll && !stickerUrl) {
        return jsonRes(400, { error: 'Message cannot be empty.' });
      }
      if (content.length > 2000) {
        return jsonRes(400, { error: 'Message exceeds 2,000 characters.' });
      }

      if (targetType === 'channel' && access.server && content) {
        const hit = checkAutoModKeywords(content, access.server.autoModKeywords);
        if (hit && access.server.ownerId !== currentUser.id) {
          return jsonRes(400, { error: `Message blocked by server Auto-Mod filter ("${hit}").` });
        }
      }

      const clientNonce =
        typeof body.clientNonce === 'string' && body.clientNonce.trim().length <= 64
          ? body.clientNonce.trim()
          : undefined;
      if (clientNonce) {
        const dup = db.messages.find(
          (m) =>
            m.authorId === currentUser.id &&
            m.targetType === targetType &&
            m.targetId === targetId &&
            m.clientNonce === clientNonce
        );
        if (dup) return jsonRes(200, { message: dup });
      }

      let replyTo: MessageReplyRef | null = null;
      if (typeof body.replyToId === 'string' && body.replyToId) {
        const targetMsg = db.messages.find(
          (m) => m.id === body.replyToId && m.targetType === targetType && m.targetId === targetId
        );
        if (targetMsg) {
          const repAuthor = db.users.find((u) => u.id === targetMsg.authorId);
          replyTo = {
            id: targetMsg.id,
            authorId: targetMsg.authorId,
            authorUsername: repAuthor?.username || 'Member',
            content: targetMsg.content.slice(0, 140),
            hasImage: Boolean(targetMsg.imageUrl || (targetMsg.attachments && targetMsg.attachments.length > 0)),
          };
        }
      }

      const now = new Date().toISOString();
      const message: MessageRecord = {
        id: newId('msg'),
        targetType,
        targetId,
        authorId: currentUser.id,
        content,
        imageUrl,
        attachments: attachments.length > 0 ? attachments : undefined,
        stickerUrl: stickerUrl || undefined,
        poll,
        replyTo,
        reactions: [],
        seenBy: [{ userId: currentUser.id, readAt: now }],
        editedAt: null,
        createdAt: now,
        clientNonce,
      };
      db.messages.push(message);
      if (db.messages.length > 15000) {
        db.messages = db.messages.slice(-15000);
      }

      currentUser.stats.messagesSent = (currentUser.stats.messagesSent || 0) + 1;
      // Server-side anti-spam XP cooldown: at most 1 chat XP award per 30s
      const lastXpMs = currentUser.lastChatXpAt ? new Date(currentUser.lastChatXpAt).getTime() : 0;
      if (Date.now() - lastXpMs >= 30_000) {
        currentUser.lastChatXpAt = now;
        grantXpServerSide(db, currentUser, 10, adapter);
      }

      if (targetType === 'dm') {
        const dm = db.dmThreads.find((d) => d.id === targetId);
        if (dm) dm.lastMessageAt = now;
      } else if (targetType === 'group_dm') {
        const grp = db.groupDms.find((g) => g.id === targetId);
        if (grp) grp.lastMessageAt = now;
      }

      if (!db.readTimestamps[currentUser.id]) db.readTimestamps[currentUser.id] = {};
      db.readTimestamps[currentUser.id][targetId] = now;

      const recipients = getTargetRecipientIds(db, targetType, targetId).filter(
        (uid) => !getBlockedSet(db, uid).has(currentUser.id)
      );

      // Persistent notifications for DMs & @username mentions
      if (targetType === 'dm') {
        const peerIds = recipients.filter((id) => id !== currentUser.id);
        if (peerIds.length > 0) {
          createUserNotification(db, adapter, peerIds, {
            kind: 'dm',
            title: `Message from ${currentUser.username}`,
            body: content ? content.slice(0, 100) : '[Attachment]',
            linkSpace: 'home',
            linkTargetId: targetId,
          });
        }
      } else if (content.includes('@')) {
        const mentionIds = recipients.filter((uid) => {
          if (uid === currentUser.id) return false;
          const u = db.users.find((x) => x.id === uid);
          return u && content.toLowerCase().includes(`@${u.username.toLowerCase()}`);
        });
        if (mentionIds.length > 0) {
          createUserNotification(db, adapter, mentionIds, {
            kind: 'mention',
            title: `${currentUser.username} mentioned you`,
            body: content.slice(0, 100),
            linkSpace: access.server?.id || 'home',
            linkTargetId: targetId,
          });
        }
      }

      await adapter.saveDb(db);

      adapter.broadcastToUsers(recipients, {
        type: 'message:created',
        message,
        serverId: access.server?.id,
      });

      // Execute enabled AI Bots bound to this server on matching triggers
      if (targetType === 'channel' && access.server && content && isFeatureEnabled(db, 'aiBots')) {
        const lowerContent = content.toLowerCase();
        const matchingBots = (db.aiBots || []).filter(
          (b) =>
            b.enabled &&
            b.serverId === access.server!.id &&
            ((b.triggerType === 'prefix' && lowerContent.startsWith(b.triggerValue.toLowerCase())) ||
              (b.triggerType === 'keyword' &&
                b.triggerValue.trim().length > 0 &&
                lowerContent.includes(b.triggerValue.trim().toLowerCase())))
        );
        for (const bot of matchingBots.slice(0, 2)) {
          let botReply = bot.responseTemplate
            .replace(/\{user\}/gi, currentUser.username)
            .replace(/\{server\}/gi, access.server.name);
          if (bot.useAiEnhance) {
            try {
              const aiAns = await adapter.generateAiText(
                `You are "${bot.name}", a helpful community automation bot in "${access.server.name}". Keep replies under 350 characters.`,
                `Base response: ${botReply}\nUser ${currentUser.username} wrote: ${content}`
              );
              if (aiAns && aiAns.trim()) botReply = aiAns.trim().slice(0, 600);
            } catch {
              // fall back to template cleanly
            }
          }
          bot.triggerCount = (bot.triggerCount || 0) + 1;
          const botMsg: MessageRecord = {
            id: newId('msg'),
            targetType: 'channel',
            targetId,
            authorId: bot.ownerId,
            content: `🤖 [${bot.name}] ${botReply}`,
            imageUrl: null,
            replyTo: {
              id: message.id,
              authorId: currentUser.id,
              authorUsername: currentUser.username,
              content: content.slice(0, 100),
              hasImage: false,
            },
            reactions: [],
            seenBy: [],
            editedAt: null,
            createdAt: new Date().toISOString(),
          };
          db.messages.push(botMsg);
          await adapter.saveDb(db);
          adapter.broadcastToUsers(recipients, {
            type: 'message:created',
            message: botMsg,
            serverId: access.server.id,
          });
        }
      }

      return jsonRes(201, { message });
    }
  }

  // Edit / Delete Message
  const msgSingleMatch = pathname.match(/^\/api\/messages\/([^/]+)$/);
  if (msgSingleMatch) {
    const msgId = msgSingleMatch[1];
    const msg = db.messages.find((m) => m.id === msgId);
    if (!msg) return jsonRes(404, { error: 'Message not found.' });

    if (method === 'PATCH') {
      if (msg.authorId !== currentUser.id) {
        return jsonRes(403, { error: 'You can only edit your own messages.' });
      }
      const nextContent = String(body.content || '').trim();
      if (!nextContent && !msg.imageUrl && !(msg.attachments && msg.attachments.length)) {
        return jsonRes(400, { error: 'Message content cannot be empty.' });
      }
      msg.content = nextContent.slice(0, 2000);
      msg.editedAt = new Date().toISOString();
      await adapter.saveDb(db);
      const recipients = getTargetRecipientIds(db, msg.targetType, msg.targetId);
      adapter.broadcastToUsers(recipients, { type: 'message:updated', message: msg });
      return jsonRes(200, { message: msg });
    }

    if (method === 'DELETE') {
      let canDelete = msg.authorId === currentUser.id;
      if (!canDelete && msg.targetType === 'channel') {
        const chn = db.channels.find((c) => c.id === msg.targetId);
        const srv = chn ? db.servers.find((s) => s.id === chn.serverId) : undefined;
        if (srv && srv.ownerId === currentUser.id) canDelete = true;
      }
      if (!canDelete) {
        return jsonRes(403, { error: 'You can only delete your own messages.' });
      }
      db.messages = db.messages.filter((m) => m.id !== msgId);
      await adapter.saveDb(db);
      const recipients = getTargetRecipientIds(db, msg.targetType, msg.targetId);
      adapter.broadcastToUsers(recipients, {
        type: 'message:deleted',
        messageId: msgId,
        targetType: msg.targetType,
        targetId: msg.targetId,
      });
      return jsonRes(200, { deleted: true, messageId: msgId });
    }
  }

  // Reactions + Reaction Roles
  const reactMatch = pathname.match(/^\/api\/messages\/([^/]+)\/reactions$/);
  if (reactMatch && method === 'POST') {
    const msgId = reactMatch[1];
    const emoji = String(body.emoji || '').trim().slice(0, 16);
    if (!emoji) return jsonRes(400, { error: 'Emoji is required.' });
    const msg = db.messages.find((m) => m.id === msgId);
    if (!msg || !userCanAccessTarget(db, currentUser.id, msg.targetType, msg.targetId).allowed) {
      return jsonRes(404, { error: 'Message not found.' });
    }
    let reaction = msg.reactions.find((r) => r.emoji === emoji);
    let added = false;
    if (!reaction) {
      reaction = { emoji, userIds: [currentUser.id] };
      msg.reactions.push(reaction);
      added = true;
    } else if (reaction.userIds.includes(currentUser.id)) {
      reaction.userIds = reaction.userIds.filter((id) => id !== currentUser.id);
      if (reaction.userIds.length === 0) {
        msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
      }
    } else {
      reaction.userIds.push(currentUser.id);
      added = true;
    }

    // Apply Reaction Role if bound to this message + emoji
    if (msg.targetType === 'channel') {
      const rr = db.reactionRoles.find((b) => b.messageId === msg.id && b.emoji === emoji);
      if (rr) {
        const srv = db.servers.find((s) => s.id === rr.serverId);
        if (srv && srv.memberIds.includes(currentUser.id)) {
          if (!srv.memberRoles) srv.memberRoles = {};
          const cur = srv.memberRoles[currentUser.id] || [];
          if (added && !cur.includes(rr.roleId)) {
            srv.memberRoles[currentUser.id] = [...cur, rr.roleId];
          } else if (!added) {
            srv.memberRoles[currentUser.id] = cur.filter((id) => id !== rr.roleId);
          }
          adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
        }
      }
    }

    await adapter.saveDb(db);
    const recipients = getTargetRecipientIds(db, msg.targetType, msg.targetId);
    adapter.broadcastToUsers(recipients, { type: 'message:updated', message: msg });
    return jsonRes(200, { message: msg });
  }

  // Pin / Unpin Message
  const pinMatch = pathname.match(/^\/api\/messages\/([^/]+)\/pin$/);
  if (pinMatch && method === 'POST') {
    const msgId = pinMatch[1];
    const msg = db.messages.find((m) => m.id === msgId);
    const access = msg ? userCanAccessTarget(db, currentUser.id, msg.targetType, msg.targetId) : { allowed: false };
    if (!msg || !access.allowed) return jsonRes(404, { error: 'Message not found.' });
    msg.pinned = !msg.pinned;
    msg.pinnedBy = msg.pinned ? currentUser.username : null;
    msg.pinnedAt = msg.pinned ? new Date().toISOString() : null;
    await adapter.saveDb(db);
    const recipients = getTargetRecipientIds(db, msg.targetType, msg.targetId);
    adapter.broadcastToUsers(recipients, { type: 'message:updated', message: msg });
    return jsonRes(200, { message: msg });
  }

  // Forward Message
  const fwdMatch = pathname.match(/^\/api\/messages\/([^/]+)\/forward$/);
  if (fwdMatch && method === 'POST') {
    const msgId = fwdMatch[1];
    const source = db.messages.find((m) => m.id === msgId);
    if (!source || !userCanAccessTarget(db, currentUser.id, source.targetType, source.targetId).allowed) {
      return jsonRes(404, { error: 'Source message not found.' });
    }
    const targetType = body.targetType as 'channel' | 'dm' | 'group_dm';
    const targetId = String(body.targetId || '');
    const destAccess = userCanAccessTarget(db, currentUser.id, targetType, targetId);
    if (!destAccess.allowed) {
      return jsonRes(403, { error: 'You cannot forward to this destination.' });
    }
    const srcAuthor = db.users.find((u) => u.id === source.authorId);
    const now = new Date().toISOString();
    const forwarded: MessageRecord = {
      id: newId('msg'),
      targetType,
      targetId,
      authorId: currentUser.id,
      content: source.content,
      imageUrl: source.imageUrl,
      attachments: source.attachments,
      forwardedFrom: {
        originalMessageId: source.id,
        originalAuthorUsername: srcAuthor?.username || 'Member',
        originalTargetLabel:
          source.targetType === 'channel'
            ? `#${db.channels.find((c) => c.id === source.targetId)?.name || 'channel'}`
            : 'Direct Message',
      },
      replyTo: null,
      reactions: [],
      seenBy: [{ userId: currentUser.id, readAt: now }],
      editedAt: null,
      createdAt: now,
    };
    db.messages.push(forwarded);
    await adapter.saveDb(db);
    const recipients = getTargetRecipientIds(db, targetType, targetId);
    adapter.broadcastToUsers(recipients, {
      type: 'message:created',
      message: forwarded,
      serverId: destAccess.server?.id,
    });
    return jsonRes(201, { message: forwarded });
  }

  // Poll Vote
  const pollMatch = pathname.match(/^\/api\/messages\/([^/]+)\/poll-vote$/);
  if (pollMatch && method === 'POST') {
    const msgId = pollMatch[1];
    const optionId = String(body.optionId || '');
    const msg = db.messages.find((m) => m.id === msgId);
    if (!msg || !msg.poll || !userCanAccessTarget(db, currentUser.id, msg.targetType, msg.targetId).allowed) {
      return jsonRes(404, { error: 'Poll not found.' });
    }
    const opt = msg.poll.options.find((o) => o.id === optionId);
    if (!opt) return jsonRes(400, { error: 'Invalid poll option.' });
    const already = opt.voterIds.includes(currentUser.id);
    if (!msg.poll.multiSelect) {
      for (const o of msg.poll.options) {
        o.voterIds = o.voterIds.filter((id) => id !== currentUser.id);
      }
      if (!already) opt.voterIds.push(currentUser.id);
    } else {
      if (already) {
        opt.voterIds = opt.voterIds.filter((id) => id !== currentUser.id);
      } else {
        opt.voterIds.push(currentUser.id);
      }
    }
    await adapter.saveDb(db);
    const recipients = getTargetRecipientIds(db, msg.targetType, msg.targetId);
    adapter.broadcastToUsers(recipients, { type: 'message:updated', message: msg });
    return jsonRes(200, { message: msg });
  }

  // Mark Read
  const readMatch = pathname.match(/^\/api\/read\/([^/]+)$/);
  if (readMatch && method === 'POST') {
    const targetId = readMatch[1];
    if (!db.readTimestamps[currentUser.id]) db.readTimestamps[currentUser.id] = {};
    db.readTimestamps[currentUser.id][targetId] = new Date().toISOString();
    await adapter.saveDb(db);
    return jsonRes(200, { ok: true });
  }

  // Friends & 1:1 DMs
  if (pathname === '/api/friends/request' && method === 'POST') {
    const identifier = String(body.username || '').trim().toLowerCase();
    if (!identifier) return jsonRes(400, { error: 'Username or NEXORA ID is required.' });
    const target = db.users.find(
      (u) =>
        (u.username.toLowerCase() === identifier || u.nexoraId.toLowerCase() === identifier) &&
        !u.isBanned
    );
    if (!target) return jsonRes(404, { error: 'No user found with that username or NEXORA ID.' });
    if (target.id === currentUser.id) return jsonRes(400, { error: 'You cannot add yourself as a friend.' });
    if (isBlockedBetween(db, currentUser.id, target.id)) {
      return jsonRes(403, { error: 'Cannot send friend request due to block settings.' });
    }

    const scope = target.privacySettings?.friendRequestScope || 'everyone';
    if (scope === 'none') {
      return jsonRes(403, { error: `${target.username} is not accepting friend requests.` });
    }
    if (scope === 'server_members') {
      const sharesServer = db.servers.some(
        (s) => s.memberIds.includes(currentUser.id) && s.memberIds.includes(target.id)
      );
      if (!sharesServer) {
        return jsonRes(403, { error: `${target.username} only accepts friend requests from shared server members.` });
      }
    }

    const existing = db.friendships.find(
      (f) =>
        (f.requesterId === currentUser.id && f.recipientId === target.id) ||
        (f.requesterId === target.id && f.recipientId === currentUser.id)
    );
    if (existing) {
      if (existing.status === 'accepted') {
        return jsonRes(409, { error: `You are already friends with ${target.username}.` });
      }
      if (existing.recipientId === currentUser.id) {
        existing.status = 'accepted';
        const thread = createDmPair(db, currentUser.id, target.id, adapter);
        createUserNotification(db, adapter, [target.id], {
          kind: 'friend_request',
          title: 'Friend Request Accepted',
          body: `${currentUser.username} accepted your friend request.`,
          linkSpace: 'home',
        });
        await adapter.saveDb(db);
        const pubCur = toPublicUser(db, currentUser, onlineIds);
        const pubTarget = toPublicUser(db, target, onlineIds);
        adapter.broadcastToUsers([target.id], {
          type: 'friend:updated',
          friendship: existing,
          user: pubCur,
          dmThread: thread,
        });
        return jsonRes(200, { friendship: existing, targetUser: pubTarget, dmThread: thread });
      }
      return jsonRes(409, { error: 'Friend request already pending.' });
    }

    const friendship: FriendshipRecord = {
      id: newId('fr'),
      requesterId: currentUser.id,
      recipientId: target.id,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.friendships.push(friendship);
    createUserNotification(db, adapter, [target.id], {
      kind: 'friend_request',
      title: 'New Friend Request',
      body: `${currentUser.username} (${currentUser.nexoraId}) sent you a friend request.`,
      linkSpace: 'home',
    });
    await adapter.saveDb(db);
    const pubCur = toPublicUser(db, currentUser, onlineIds);
    const pubTarget = toPublicUser(db, target, onlineIds);
    adapter.broadcastToUsers([target.id], {
      type: 'friend:requested',
      friendship,
      fromUser: pubCur,
    });
    return jsonRes(201, { friendship, targetUser: pubTarget });
  }

  const acceptMatch = pathname.match(/^\/api\/friends\/([^/]+)\/accept$/);
  if (acceptMatch && method === 'POST') {
    const fid = acceptMatch[1];
    const fr = db.friendships.find((f) => f.id === fid && f.recipientId === currentUser.id);
    if (!fr) return jsonRes(404, { error: 'Friend request not found.' });
    fr.status = 'accepted';
    const dmThread = createDmPair(db, fr.requesterId, fr.recipientId, adapter);
    createUserNotification(db, adapter, [fr.requesterId], {
      kind: 'friend_request',
      title: 'Friend Request Accepted',
      body: `${currentUser.username} accepted your friend request.`,
      linkSpace: 'home',
    });
    await adapter.saveDb(db);
    const requester = db.users.find((u) => u.id === fr.requesterId);
    if (requester) {
      adapter.broadcastToUsers([fr.requesterId], {
        type: 'friend:updated',
        friendship: fr,
        user: toPublicUser(db, currentUser, onlineIds),
        dmThread,
      });
    }
    return jsonRes(200, { friendship: fr, dmThread });
  }

  const rejectMatch = pathname.match(/^\/api\/friends\/([^/]+)\/reject$/);
  if (rejectMatch && method === 'POST') {
    const fid = rejectMatch[1];
    const fr = db.friendships.find(
      (f) => f.id === fid && (f.recipientId === currentUser.id || f.requesterId === currentUser.id)
    );
    if (!fr) return jsonRes(404, { error: 'Friend request not found.' });
    db.friendships = db.friendships.filter((f) => f.id !== fid);
    await adapter.saveDb(db);
    const otherId = fr.requesterId === currentUser.id ? fr.recipientId : fr.requesterId;
    adapter.broadcastToUsers([otherId], {
      type: 'friend:removed',
      friendshipId: fid,
      otherUserId: currentUser.id,
    });
    return jsonRes(200, { removed: true });
  }

  const delFriendMatch = pathname.match(/^\/api\/friends\/([^/]+)$/);
  if (delFriendMatch && method === 'DELETE') {
    const otherId = delFriendMatch[1];
    const fr = db.friendships.find(
      (f) =>
        (f.requesterId === currentUser.id && f.recipientId === otherId) ||
        (f.requesterId === otherId && f.recipientId === currentUser.id)
    );
    if (!fr) return jsonRes(404, { error: 'Friendship not found.' });
    db.friendships = db.friendships.filter((f) => f.id !== fr.id);
    await adapter.saveDb(db);
    adapter.broadcastToUsers([otherId], {
      type: 'friend:removed',
      friendshipId: fr.id,
      otherUserId: currentUser.id,
    });
    return jsonRes(200, { removed: true });
  }

  if (pathname === '/api/dms/open' && method === 'POST') {
    const targetUserId = String(body.targetUserId || '');
    const target = db.users.find((u) => u.id === targetUserId && !u.isBanned);
    if (!target || target.id === currentUser.id) {
      return jsonRes(404, { error: 'User not found.' });
    }
    if (isBlockedBetween(db, currentUser.id, target.id)) {
      return jsonRes(403, { error: 'Cannot message a blocked user.' });
    }
    const existingDm = db.dmThreads.find(
      (d) => d.participantIds.includes(currentUser.id) && d.participantIds.includes(target.id)
    );
    if (!existingDm) {
      const dmScope = target.privacySettings?.dmScope || 'everyone';
      const isFriend = db.friendships.some(
        (f) =>
          f.status === 'accepted' &&
          ((f.requesterId === currentUser.id && f.recipientId === target.id) ||
            (f.requesterId === target.id && f.recipientId === currentUser.id))
      );
      if (dmScope === 'friends' && !isFriend) {
        return jsonRes(403, { error: `${target.username} only accepts Direct Messages from friends.` });
      }
      if (dmScope === 'server_members' && !isFriend) {
        const sharesServer = db.servers.some(
          (s) => s.memberIds.includes(currentUser.id) && s.memberIds.includes(target.id)
        );
        if (!sharesServer) {
          return jsonRes(403, { error: `${target.username} only accepts DMs from friends or shared server members.` });
        }
      }
    }
    const thread = createDmPair(db, currentUser.id, target.id, adapter);
    await adapter.saveDb(db);
    return jsonRes(200, { thread, targetUser: toPublicUser(db, target, onlineIds) });
  }

  return null;
}
