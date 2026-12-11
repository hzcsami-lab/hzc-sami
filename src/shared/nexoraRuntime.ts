import type {
  AuditLogRecord,
  NotificationRecord,
  PlatformFeatureFlags,
  SecurityLogRecord,
  ServerRecord,
  SystemErrorLogRecord,
  WsServerEvent,
} from '../types.ts';
import {
  computeLevelFromXp,
  evaluateUserAchievements,
  isVerifiedOwnerAccount,
  SlidingWindowLimiter,
  toPublicUser,
  type DatabaseSchema,
  type StoredUser,
} from './nexoraCore.ts';

export interface NexoraRequest {
  method: string;
  pathname: string;
  query: URLSearchParams;
  headers: Record<string, string | undefined>;
  cookies: Record<string, string>;
  ip: string;
  userAgent: string;
  body: unknown;
  rawBody?: string;
}

export interface NexoraResponse {
  status: number;
  headers?: Record<string, string>;
  body: unknown;
  setCookie?: string;
  clearCookie?: boolean;
}

export interface ActiveCallSession {
  id: string;
  scope: 'dm' | 'group_dm' | 'voice_channel';
  targetId: string;
  initiatorId: string;
  mediaMode: 'audio' | 'video';
  participantIds: Set<string>;
  invitedIds: Set<string>;
  mediaStates: Map<string, { muted: boolean; cameraOn: boolean; screenSharing: boolean }>;
  startedAt: string;
}

export interface NexoraRuntimeAdapter {
  getDb(): DatabaseSchema;
  saveDb(db: DatabaseSchema): Promise<void> | void;
  getEnv(name: string): string | undefined;
  isSecureRequest(req: NexoraRequest): boolean;
  verifyFirebaseToken(idToken: string): Promise<{ uid: string; email?: string; name?: string; picture?: string }>;
  saveUpload(base64Bytes: Uint8Array, ext: string, mimeType: string): Promise<string>;
  saveApk?: (bytes: Uint8Array, fileName: string) => Promise<string>;
  readApk?: (storageKey: string) => Promise<Uint8Array | null>;
  deleteApk?: (storageKey: string) => Promise<void>;
  signSessionToken(payload: { uid: string; sid: string; exp: number }): Promise<string>;
  verifySessionToken(token: string): Promise<{ uid: string; sid?: string; exp: number } | null>;
  hashPassword(password: string, salt?: string): Promise<{ hash: string; salt: string }>;
  verifyPassword(password: string, hash: string, salt: string): Promise<boolean>;
  getOnlineUserIds(): Set<string>;
  broadcastToAll(event: WsServerEvent): void;
  broadcastToUsers(userIds: Iterable<string>, event: WsServerEvent): void;
  generateAiText(systemPrompt: string, userPrompt: string): Promise<string | null>;
}

export const GLOBAL_RATE_LIMITER = new SlidingWindowLimiter();

export class EphemeralCallStore {
  voiceRooms = new Map<string, Set<string>>();
  activeCalls = new Map<string, ActiveCallSession>();
  userVoiceChannel = new Map<string, string>();
}

export const CALL_STORE = new EphemeralCallStore();

export function jsonRes(status: number, body: unknown, extraHeaders?: Record<string, string>): NexoraResponse {
  return { status, body, headers: extraHeaders };
}

export function newId(prefix: string): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  let out = 'NX-';
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export function appendAuditLog(
  db: DatabaseSchema,
  actor: StoredUser,
  action: string,
  targetType: AuditLogRecord['targetType'],
  targetId: string,
  targetLabel: string,
  details: string
): AuditLogRecord {
  const rec: AuditLogRecord = {
    id: newId('aud'),
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorUsername: actor.username,
    actorRole: actor.platformRole,
    action,
    targetType,
    targetId,
    targetLabel,
    details,
  };
  db.auditLogs.unshift(rec);
  if (db.auditLogs.length > 500) db.auditLogs.length = 500;
  return rec;
}

export function appendSecurityLog(
  db: DatabaseSchema,
  event: string,
  severity: SecurityLogRecord['severity'],
  details: string,
  user?: StoredUser,
  ip?: string
): SecurityLogRecord {
  const rec: SecurityLogRecord = {
    id: newId('sec'),
    timestamp: new Date().toISOString(),
    event,
    severity,
    userId: user?.id,
    username: user?.username,
    ip,
    details,
  };
  db.securityLogs.unshift(rec);
  if (db.securityLogs.length > 400) db.securityLogs.length = 400;
  return rec;
}

export function createUserNotification(
  db: DatabaseSchema,
  adapter: NexoraRuntimeAdapter,
  userIds: Iterable<string>,
  payload: {
    kind: NotificationRecord['kind'];
    title: string;
    body: string;
    linkSpace?: string;
    linkTargetId?: string;
  }
): void {
  const now = new Date().toISOString();
  const uniqueIds = Array.from(new Set(userIds));
  for (const uid of uniqueIds) {
    const rec: NotificationRecord = {
      id: newId('ntf'),
      userId: uid,
      kind: payload.kind,
      title: payload.title,
      body: payload.body,
      read: false,
      linkSpace: payload.linkSpace,
      linkTargetId: payload.linkTargetId,
      createdAt: now,
    };
    db.notifications.unshift(rec);
    const prefs = db.notificationPrefs[uid];
    if (!prefs?.dnd || payload.kind === 'emergency') {
      adapter.broadcastToUsers([uid], {
        type: 'notification:alert',
        title: rec.title,
        body: rec.body,
        kind: rec.kind,
        linkSpace: rec.linkSpace,
        notification: rec,
      });
    }
  }
  if (db.notifications.length > 3000) {
    db.notifications.length = 3000;
  }
}

export function getAccessibleServerIds(db: DatabaseSchema, userId: string): Set<string> {
  const set = new Set<string>();
  for (const s of db.servers) {
    if (s.memberIds.includes(userId)) set.add(s.id);
  }
  return set;
}

export function getServerChannelMemberIds(db: DatabaseSchema, server: ServerRecord): string[] {
  return server.memberIds;
}

export function getTargetRecipientIds(
  db: DatabaseSchema,
  targetType: 'channel' | 'dm' | 'group_dm',
  targetId: string
): string[] {
  if (targetType === 'channel') {
    const chn = db.channels.find((c) => c.id === targetId);
    if (!chn) return [];
    const srv = db.servers.find((s) => s.id === chn.serverId);
    return srv ? srv.memberIds : [];
  }
  if (targetType === 'dm') {
    const thread = db.dmThreads.find((d) => d.id === targetId);
    return thread ? thread.participantIds : [];
  }
  const grp = db.groupDms.find((g) => g.id === targetId);
  return grp ? grp.participantIds : [];
}

export function userCanAccessTarget(
  db: DatabaseSchema,
  userId: string,
  targetType: 'channel' | 'dm' | 'group_dm',
  targetId: string
): { allowed: boolean; server?: ServerRecord; error?: string } {
  if (targetType === 'channel') {
    const chn = db.channels.find((c) => c.id === targetId);
    if (!chn) return { allowed: false, error: 'Channel not found.' };
    const srv = db.servers.find((s) => s.id === chn.serverId);
    if (!srv || !srv.memberIds.includes(userId)) {
      return { allowed: false, error: 'You are not a member of this server.' };
    }
    return { allowed: true, server: srv };
  }
  if (targetType === 'dm') {
    const thread = db.dmThreads.find((d) => d.id === targetId);
    if (!thread || !thread.participantIds.includes(userId)) {
      return { allowed: false, error: 'Direct message conversation not found.' };
    }
    return { allowed: true };
  }
  const grp = db.groupDms.find((g) => g.id === targetId);
  if (!grp || !grp.participantIds.includes(userId)) {
    return { allowed: false, error: 'Group DM not found.' };
  }
  return { allowed: true };
}

export function grantXpServerSide(
  db: DatabaseSchema,
  user: StoredUser,
  amount: number,
  adapter: NexoraRuntimeAdapter
): { leveledUp: boolean; newLevel: number } {
  const prevLevel = computeLevelFromXp(user.xp || 0);
  const multiplier = user.nitroTier !== 'none' ? 2 : 1;
  user.xp = Math.max(0, (user.xp || 0) + Math.floor(amount * multiplier));
  const newLevel = computeLevelFromXp(user.xp);
  user.level = newLevel;
  const unlocked = evaluateUserAchievements(db, user);
  const leveledUp = newLevel > prevLevel;
  if (leveledUp || unlocked.length > 0) {
    adapter.broadcastToUsers([user.id], {
      type: 'xp:level_up',
      level: newLevel,
      xp: user.xp,
      unlockedAchievements: unlocked,
    });
  }
  return { leveledUp, newLevel };
}

export async function processDueScheduledAndTempItems(adapter: NexoraRuntimeAdapter): Promise<boolean> {
  const db = adapter.getDb();
  const now = Date.now();
  let mutated = false;

  // Materialize due scheduled messages
  for (const sm of db.scheduledMessages) {
    if (sm.status !== 'scheduled') continue;
    if (new Date(sm.deliverAt).getTime() <= now) {
      sm.status = 'delivered';
      const msg = {
        id: newId('msg'),
        targetType: sm.targetType,
        targetId: sm.targetId,
        authorId: sm.authorId,
        content: sm.content,
        imageUrl: sm.imageUrl ?? null,
        replyTo: null,
        reactions: [],
        editedAt: null,
        createdAt: new Date().toISOString(),
      };
      db.messages.push(msg);
      const author = db.users.find((u) => u.id === sm.authorId);
      if (author) {
        author.stats.messagesSent = (author.stats.messagesSent || 0) + 1;
      }
      if (sm.targetType === 'dm') {
        const dm = db.dmThreads.find((d) => d.id === sm.targetId);
        if (dm) dm.lastMessageAt = msg.createdAt;
      } else if (sm.targetType === 'group_dm') {
        const grp = db.groupDms.find((g) => g.id === sm.targetId);
        if (grp) grp.lastMessageAt = msg.createdAt;
      }
      const recipients = getTargetRecipientIds(db, sm.targetType, sm.targetId);
      const chn = sm.targetType === 'channel' ? db.channels.find((c) => c.id === sm.targetId) : undefined;
      adapter.broadcastToUsers(recipients, {
        type: 'message:created',
        message: msg,
        serverId: chn?.serverId,
      });
      mutated = true;
    }
  }

  // Clean up expired temporary channels
  const expiredChns = db.channels.filter(
    (c) => c.isTemporary && c.expiresAt && new Date(c.expiresAt).getTime() <= now
  );
  if (expiredChns.length > 0) {
    const expIds = new Set(expiredChns.map((c) => c.id));
    db.channels = db.channels.filter((c) => !expIds.has(c.id));
    for (const c of expiredChns) {
      const srv = db.servers.find((s) => s.id === c.serverId);
      if (srv) {
        adapter.broadcastToUsers(srv.memberIds, {
          type: 'channel:deleted',
          serverId: srv.id,
          channelId: c.id,
        });
      }
    }
    mutated = true;
  }

  // Unlock due Memory Capsules and notify creator + shared recipients idempotently
  for (const cap of db.memoryCapsules || []) {
    if (cap.unlockedNotifiedAt) continue;
    if (new Date(cap.unlockAt).getTime() <= now) {
      cap.unlockedNotifiedAt = new Date().toISOString();
      const creator = db.users.find((u) => u.id === cap.creatorId);
      const creatorName = creator?.username || 'A friend';
      const targetUserIds = new Set<string>([cap.creatorId]);
      if (cap.visibility === 'shared') {
        for (const rid of cap.recipientIds || []) {
          const creatorBlocked = (db.userBlocks[cap.creatorId] || []).includes(rid);
          const recipientBlocked = (db.userBlocks[rid] || []).includes(cap.creatorId);
          if (!creatorBlocked && !recipientBlocked) {
            targetUserIds.add(rid);
          }
        }
      }
      createUserNotification(db, adapter, targetUserIds, {
        kind: 'capsule',
        title: `Memory Capsule Unlocked: ${cap.title}`,
        body:
          cap.visibility === 'shared'
            ? `${creatorName}'s time-locked Memory Capsule is now open to view.`
            : 'Your personal Memory Capsule is now unlocked and ready to view.',
        linkSpace: 'capsules',
        linkTargetId: cap.id,
      });
      adapter.broadcastToUsers(targetUserIds, {
        type: 'capsule:unlocked',
        capsuleId: cap.id,
        title: cap.title,
        creatorUsername: creatorName,
      });
      mutated = true;
    }
  }

  if (mutated) {
    await adapter.saveDb(db);
  }
  return mutated;
}

export async function authenticateRequest(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<{ user: StoredUser; sessionId?: string } | null> {
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies['nexora_session']) {
    token = req.cookies['nexora_session'];
  }
  if (!token) return null;
  const verified = await adapter.verifySessionToken(token);
  if (!verified || verified.exp * 1000 < Date.now()) return null;

  const db = adapter.getDb();
  const user = db.users.find((u) => u.id === verified.uid);
  if (!user || user.isBanned) return null;

  if (verified.sid) {
    const session = db.sessions.find((s) => s.id === verified.sid && s.userId === user.id);
    // If sessions list contains sessions for this user and this sid was explicitly revoked, reject
    if (session) {
      session.lastActiveAt = new Date().toISOString();
    } else if (db.sessions.some((s) => s.userId === user.id)) {
      // Allow legacy stateless tokens created before session tracking if sid starts with 'legacy'
      if (!verified.sid.startsWith('legacy')) return null;
    }
  }
  return { user, sessionId: verified.sid };
}

export function buildPublicUsersForWorkspace(
  db: DatabaseSchema,
  currentUser: StoredUser,
  onlineIds: Set<string>
): ReturnType<typeof toPublicUser>[] {
  const relevantUserIds = new Set<string>([currentUser.id]);
  for (const s of db.servers) {
    if (s.memberIds.includes(currentUser.id)) {
      s.memberIds.forEach((id) => relevantUserIds.add(id));
    }
  }
  for (const f of db.friendships) {
    if (f.requesterId === currentUser.id || f.recipientId === currentUser.id) {
      relevantUserIds.add(f.requesterId);
      relevantUserIds.add(f.recipientId);
    }
  }
  for (const d of db.dmThreads) {
    if (d.participantIds.includes(currentUser.id)) {
      d.participantIds.forEach((id) => relevantUserIds.add(id));
    }
  }
  for (const g of db.groupDms) {
    if (g.participantIds.includes(currentUser.id)) {
      g.participantIds.forEach((id) => relevantUserIds.add(id));
    }
  }
  return db.users
    .filter((u) => relevantUserIds.has(u.id))
    .map((u) => toPublicUser(db, u, onlineIds));
}

export function handleWebSocketMessage(
  userId: string,
  rawMsg: string,
  adapter: NexoraRuntimeAdapter
): void {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(rawMsg) as Record<string, unknown>;
  } catch {
    return;
  }
  const db = adapter.getDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.isBanned) return;
  const type = String(msg.type || '');
  const onlineIds = adapter.getOnlineUserIds();

  if (type === 'typing:start' || type === 'typing:stop') {
    const targetType = msg.targetType as 'channel' | 'dm' | 'group_dm';
    const targetId = String(msg.targetId || '');
    if (!userCanAccessTarget(db, userId, targetType, targetId).allowed) return;
    const recipients = getTargetRecipientIds(db, targetType, targetId).filter((id) => id !== userId);
    adapter.broadcastToUsers(recipients, {
      type: 'typing:update',
      targetType,
      targetId,
      userId,
      username: user.username,
      isTyping: type === 'typing:start',
    });
    return;
  }

  if (type === 'voice:join') {
    const channelId = String(msg.channelId || '');
    const chn = db.channels.find((c) => c.id === channelId && c.type === 'voice');
    if (!chn) return;
    const srv = db.servers.find((s) => s.id === chn.serverId);
    if (!srv || !srv.memberIds.includes(userId)) return;

    // Leave any previous voice channel
    const prevChannel = CALL_STORE.userVoiceChannel.get(userId);
    if (prevChannel && prevChannel !== channelId) {
      const prevSet = CALL_STORE.voiceRooms.get(prevChannel);
      prevSet?.delete(userId);
      const prevChn = db.channels.find((c) => c.id === prevChannel);
      const prevSrv = prevChn ? db.servers.find((s) => s.id === prevChn.serverId) : undefined;
      if (prevSrv) {
        adapter.broadcastToUsers(prevSrv.memberIds, {
          type: 'voice:occupancy',
          channelId: prevChannel,
          userIds: Array.from(prevSet || []),
        });
      }
    }

    let set = CALL_STORE.voiceRooms.get(channelId);
    if (!set) {
      set = new Set<string>();
      CALL_STORE.voiceRooms.set(channelId, set);
    }
    set.add(userId);
    CALL_STORE.userVoiceChannel.set(userId, channelId);
    adapter.broadcastToUsers(srv.memberIds, {
      type: 'voice:occupancy',
      channelId,
      userIds: Array.from(set),
    });
    return;
  }

  if (type === 'voice:leave') {
    const channelId = String(msg.channelId || CALL_STORE.userVoiceChannel.get(userId) || '');
    if (!channelId) return;
    CALL_STORE.userVoiceChannel.delete(userId);
    const set = CALL_STORE.voiceRooms.get(channelId);
    set?.delete(userId);
    const chn = db.channels.find((c) => c.id === channelId);
    const srv = chn ? db.servers.find((s) => s.id === chn.serverId) : undefined;
    if (srv) {
      adapter.broadcastToUsers(srv.memberIds, {
        type: 'voice:occupancy',
        channelId,
        userIds: Array.from(set || []),
      });
    }
    return;
  }

  if (type === 'voice:heartbeat') {
    const channelId = CALL_STORE.userVoiceChannel.get(userId);
    if (channelId && CALL_STORE.voiceRooms.get(channelId)?.has(userId)) {
      user.stats.voiceMinutes = (user.stats.voiceMinutes || 0) + 1;
      grantXpServerSide(db, user, 12, adapter);
      void adapter.saveDb(db);
    }
    return;
  }

  // Real WebRTC P2P Call Signaling
  if (type === 'call:invite') {
    const callId = String(msg.callId || newId('call'));
    const scope = msg.scope as 'dm' | 'group_dm' | 'voice_channel';
    const targetId = String(msg.targetId || '');
    const mediaMode = msg.mediaMode === 'video' ? 'video' : 'audio';
    const recipients =
      scope === 'voice_channel'
        ? Array.from(CALL_STORE.voiceRooms.get(targetId) || []).filter((id) => id !== userId)
        : getTargetRecipientIds(db, scope === 'group_dm' ? 'group_dm' : 'dm', targetId).filter(
            (id) => id !== userId
          );
    let session = CALL_STORE.activeCalls.get(callId);
    if (!session) {
      session = {
        id: callId,
        scope,
        targetId,
        initiatorId: userId,
        mediaMode,
        participantIds: new Set([userId]),
        invitedIds: new Set(recipients),
        mediaStates: new Map([[userId, { muted: false, cameraOn: mediaMode === 'video', screenSharing: false }]]),
        startedAt: new Date().toISOString(),
      };
      CALL_STORE.activeCalls.set(callId, session);
    }
    const fromUser = toPublicUser(db, user, onlineIds);
    adapter.broadcastToUsers(recipients, {
      type: 'call:invite',
      callId,
      scope,
      targetId,
      mediaMode,
      fromUser,
      participantIds: Array.from(session.participantIds),
    });
    return;
  }

  if (type === 'call:accept' || type === 'call:join') {
    const callId = String(msg.callId || '');
    let session = CALL_STORE.activeCalls.get(callId);
    if (!session && msg.scope === 'voice_channel' && msg.targetId) {
      session = {
        id: callId,
        scope: 'voice_channel',
        targetId: String(msg.targetId),
        initiatorId: userId,
        mediaMode: msg.mediaMode === 'video' ? 'video' : 'audio',
        participantIds: new Set(),
        invitedIds: new Set(),
        mediaStates: new Map(),
        startedAt: new Date().toISOString(),
      };
      CALL_STORE.activeCalls.set(callId, session);
    }
    if (!session) return;
    const existingIds = Array.from(session.participantIds).filter((id) => id !== userId);
    session.participantIds.add(userId);
    session.mediaStates.set(userId, {
      muted: Boolean(msg.muted),
      cameraOn: Boolean(msg.cameraOn),
      screenSharing: false,
    });
    const pubUser = toPublicUser(db, user, onlineIds);
    // Notify everyone in the call (including newcomer) that this user joined
    adapter.broadcastToUsers(Array.from(session.participantIds), {
      type: 'call:participant_joined',
      callId,
      user: pubUser,
    });
    // Also inform newcomer about existing participants & their media states
    for (const existingId of existingIds) {
      const existingUser = db.users.find((u) => u.id === existingId);
      if (existingUser) {
        adapter.broadcastToUsers([userId], {
          type: 'call:participant_joined',
          callId,
          user: toPublicUser(db, existingUser, onlineIds),
        });
        const mState = session.mediaStates.get(existingId);
        if (mState) {
          adapter.broadcastToUsers([userId], {
            type: 'call:media_state',
            callId,
            userId: existingId,
            ...mState,
          });
        }
      }
    }
    return;
  }

  if (type === 'call:reject') {
    const callId = String(msg.callId || '');
    const session = CALL_STORE.activeCalls.get(callId);
    if (!session) return;
    adapter.broadcastToUsers(Array.from(session.participantIds), {
      type: 'call:rejected',
      callId,
      userId,
    });
    return;
  }

  if (type === 'call:leave' || type === 'call:end') {
    const callId = String(msg.callId || '');
    const session = CALL_STORE.activeCalls.get(callId);
    if (!session) return;
    session.participantIds.delete(userId);
    session.mediaStates.delete(userId);
    const allTargets = new Set([...session.participantIds, ...session.invitedIds]);
    if (type === 'call:end' || session.participantIds.size === 0) {
      adapter.broadcastToUsers(allTargets, {
        type: 'call:ended',
        callId,
        reason: type === 'call:end' ? 'Call ended' : 'All participants left',
      });
      CALL_STORE.activeCalls.delete(callId);
    } else {
      adapter.broadcastToUsers(session.participantIds, {
        type: 'call:participant_left',
        callId,
        userId,
      });
    }
    return;
  }

  if (type === 'call:media_state') {
    const callId = String(msg.callId || '');
    const session = CALL_STORE.activeCalls.get(callId);
    if (!session || !session.participantIds.has(userId)) return;
    const state = {
      muted: Boolean(msg.muted),
      cameraOn: Boolean(msg.cameraOn),
      screenSharing: Boolean(msg.screenSharing),
    };
    session.mediaStates.set(userId, state);
    adapter.broadcastToUsers(
      Array.from(session.participantIds).filter((id) => id !== userId),
      {
        type: 'call:media_state',
        callId,
        userId,
        ...state,
      }
    );
    return;
  }

  if (type === 'webrtc:offer' || type === 'webrtc:answer' || type === 'webrtc:ice') {
    const callId = String(msg.callId || '');
    const toUserId = String(msg.toUserId || '');
    if (!toUserId) return;
    if (type === 'webrtc:offer') {
      adapter.broadcastToUsers([toUserId], {
        type: 'webrtc:offer',
        callId,
        fromUserId: userId,
        sdp: msg.sdp,
      });
    } else if (type === 'webrtc:answer') {
      adapter.broadcastToUsers([toUserId], {
        type: 'webrtc:answer',
        callId,
        fromUserId: userId,
        sdp: msg.sdp,
      });
    } else {
      adapter.broadcastToUsers([toUserId], {
        type: 'webrtc:ice',
        callId,
        fromUserId: userId,
        candidate: msg.candidate,
      });
    }
  }
}

export function handleUserDisconnect(userId: string, adapter: NexoraRuntimeAdapter): void {
  const chId = CALL_STORE.userVoiceChannel.get(userId);
  if (chId) {
    CALL_STORE.userVoiceChannel.delete(userId);
    const set = CALL_STORE.voiceRooms.get(chId);
    set?.delete(userId);
    const db = adapter.getDb();
    const chn = db.channels.find((c) => c.id === chId);
    const srv = chn ? db.servers.find((s) => s.id === chn.serverId) : undefined;
    if (srv) {
      adapter.broadcastToUsers(srv.memberIds, {
        type: 'voice:occupancy',
        channelId: chId,
        userIds: Array.from(set || []),
      });
    }
  }
  for (const [callId, session] of CALL_STORE.activeCalls.entries()) {
    if (session.participantIds.has(userId)) {
      session.participantIds.delete(userId);
      if (session.participantIds.size === 0) {
        adapter.broadcastToUsers(session.invitedIds, {
          type: 'call:ended',
          callId,
          reason: 'Disconnected',
        });
        CALL_STORE.activeCalls.delete(callId);
      } else {
        adapter.broadcastToUsers(session.participantIds, {
          type: 'call:participant_left',
          callId,
          userId,
        });
      }
    }
  }
}

export function isBlockedBetween(db: DatabaseSchema, userA: string, userB: string): boolean {
  if (!userA || !userB || userA === userB) return false;
  return (
    (db.userBlocks[userA] || []).includes(userB) ||
    (db.userBlocks[userB] || []).includes(userA)
  );
}

export function areAcceptedFriends(db: DatabaseSchema, userA: string, userB: string): boolean {
  if (userA === userB) return true;
  return db.friendships.some(
    (f) =>
      f.status === 'accepted' &&
      ((f.requesterId === userA && f.recipientId === userB) ||
        (f.requesterId === userB && f.recipientId === userA))
  );
}

export function isFeatureEnabled(db: DatabaseSchema, flag: keyof PlatformFeatureFlags): boolean {
  return db.platformConfig?.featureFlags?.[flag] !== false;
}

export function checkFeatureGate(
  db: DatabaseSchema,
  flag: keyof PlatformFeatureFlags,
  label: string
): NexoraResponse | null {
  if (!isFeatureEnabled(db, flag)) {
    return jsonRes(403, { error: `${label} is temporarily disabled by Platform Owner governance.` });
  }
  return null;
}

export function checkMaintenanceGate(
  req: NexoraRequest,
  db: DatabaseSchema,
  user?: StoredUser | null
): NexoraResponse | null {
  if (!db.platformConfig?.maintenanceMode) return null;
  if (user && isVerifiedOwnerAccount(db, user)) return null;
  const p = req.pathname;
  if (
    p.startsWith('/api/auth/') ||
    p === '/api/workspace' ||
    p === '/api/owner/status' ||
    p === '/api/owner/claim' ||
    p === '/api/owner/elevate' ||
    p === '/api/calls/config' ||
    p === '/api/webrtc/ice-servers' ||
    p === '/api/push/config' ||
    p === '/api/preferences'
  ) {
    return null;
  }
  if (req.method === 'GET' && (p === '/api/notifications' || p === '/api/emergency-alerts')) {
    return null;
  }
  return jsonRes(503, {
    maintenanceMode: true,
    error:
      db.platformConfig.maintenanceMessage ||
      'NEXORA CHAT is currently in maintenance mode. Please try again later.',
  });
}

export function recordSystemError(
  db: DatabaseSchema,
  source: string,
  path: string,
  statusCode: number,
  message: string,
  userId?: string
): void {
  if (!Array.isArray(db.systemErrorLogs)) db.systemErrorLogs = [];
  const rec: SystemErrorLogRecord = {
    id: newId('err'),
    timestamp: new Date().toISOString(),
    source,
    path,
    statusCode,
    message: message.slice(0, 300),
    userId,
  };
  db.systemErrorLogs.unshift(rec);
  if (db.systemErrorLogs.length > 250) db.systemErrorLogs.length = 250;
}

