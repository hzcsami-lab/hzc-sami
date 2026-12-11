import type {
  ActivityStatusRecord,
  ApkReleaseRecord,
  BalanceDepositRequest,
  ChatThemeId,
  CustomEmojiRecord,
  CustomStickerRecord,
  EduAiMessage,
  EduAiThreadRecord,
  EmergencyAlertRecord,
  NotificationPrefs,
  PrivacySettings,
  ProfileStoryRecord,
  PublicProfileStory,
  RankDefinition,
  ServerCategory,
  ServerInviteRecord,
  SocialLinks,
  StoreProductRecord,
} from '../types.ts';
import { buildEduAiPrompt, EDU_AI_SYSTEM_PROMPT } from './aiPrompts.ts';
import {
  ALL_PREMIUM_FEATURES,
  DEFAULT_PRIVACY_SETTINGS,
  evaluateUserAchievements,
  findEffectiveStoreProduct,
  hasServerPermission,
  isVerifiedOwnerAccount,
  pruneExpiredStories,
  sanitizeHttpUrl,
  toPublicStory,
  toPublicUser,
  VALID_CHAT_THEMES,
  type DatabaseSchema,
  type StoredUser,
} from './nexoraCore.ts';
import {
  appendAuditLog,
  appendSecurityLog,
  authenticateRequest,
  createUserNotification,
  getAccessibleServerIds,
  GLOBAL_RATE_LIMITER,
  jsonRes,
  newId,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';
import { BKASH_PERSONAL_NUMBER } from './storeCatalog.ts';
import { sha256Hex, verifyTotpCode } from './totp.ts';

function cryptoRandomToken(len = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function getSharedPeerIds(db: DatabaseSchema, userId: string): Set<string> {
  const peerIds = new Set<string>([userId]);
  for (const s of db.servers) {
    if (s.memberIds.includes(userId)) {
      s.memberIds.forEach((id) => peerIds.add(id));
    }
  }
  for (const f of db.friendships) {
    if (f.status === 'accepted') {
      if (f.requesterId === userId) peerIds.add(f.recipientId);
      if (f.recipientId === userId) peerIds.add(f.requesterId);
    }
  }
  return peerIds;
}

export function getVisibleStoriesForUser(db: DatabaseSchema, viewerId: string): PublicProfileStory[] {
  pruneExpiredStories(db);
  const blocked = new Set(db.userBlocks[viewerId] || []);
  const peers = getSharedPeerIds(db, viewerId);
  return db.stories
    .filter((s) => peers.has(s.userId) && !blocked.has(s.userId) && !(db.userBlocks[s.userId] || []).includes(viewerId))
    .map((s) => toPublicStory(db, s, viewerId));
}

export function getActiveEmergencyAlertsForUser(db: DatabaseSchema, userId: string): EmergencyAlertRecord[] {
  return db.emergencyAlerts.filter(
    (a) =>
      a.active &&
      !a.dismissedByIds.includes(userId) &&
      (a.targetUserIds === null || a.targetUserIds.includes(userId))
  );
}

export function grantRankToUser(
  db: DatabaseSchema,
  target: StoredUser,
  rank: RankDefinition,
  durationDaysOverride?: number | null
): void {
  if (!Array.isArray(target.rankIds)) target.rankIds = [];
  if (!target.rankExpiries) target.rankExpiries = {};
  if (!target.rankIds.includes(rank.id)) {
    target.rankIds.push(rank.id);
  }
  const days = durationDaysOverride !== undefined ? durationDaysOverride : rank.durationDays;
  if (typeof days === 'number' && days > 0) {
    const baseMs =
      target.rankExpiries[rank.id] && new Date(target.rankExpiries[rank.id]).getTime() > Date.now()
        ? new Date(target.rankExpiries[rank.id]).getTime()
        : Date.now();
    target.rankExpiries[rank.id] = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
  } else {
    delete target.rankExpiries[rank.id];
  }
}

export function applyProductBenefitsToUser(
  db: DatabaseSchema,
  user: StoredUser,
  product: StoreProductRecord,
  adapter: NexoraRuntimeAdapter
): void {
  if (!Array.isArray(user.ownedStoreItemIds)) user.ownedStoreItemIds = [];
  if (!user.ownedStoreItemIds.includes(product.id)) {
    user.ownedStoreItemIds.push(product.id);
  }
  if (!user.equippedItems) {
    user.equippedItems = {
      nameEffect: user.nameEffect ?? 'none',
      badgeIds: [],
      emojiPackIds: ['prod_emoji_cyber'],
      stickerPackIds: ['prod_sticker_starter'],
    };
  }
  if (!Array.isArray(user.equippedItems.badgeIds)) user.equippedItems.badgeIds = [];
  if (!Array.isArray(user.equippedItems.emojiPackIds)) user.equippedItems.emojiPackIds = [];
  if (!Array.isArray(user.equippedItems.stickerPackIds)) user.equippedItems.stickerPackIds = [];

  if (product.grantFeature && !user.entitlements.includes(product.grantFeature)) {
    user.entitlements.push(product.grantFeature);
  }
  if (product.category === 'avatar_frames') {
    user.equippedItems.avatarFrameId = product.id;
    user.avatarDecoration = product.grantDecoration || product.id;
  } else if (product.category === 'animated_frames') {
    user.equippedItems.animatedDecorationId = product.id;
    user.avatarDecoration = product.grantDecoration || product.id;
  } else if (product.grantDecoration) {
    user.avatarDecoration = product.grantDecoration;
    user.equippedItems.avatarFrameId = product.id;
  }
  if (product.category === 'profile_banners' || product.category === 'animated_banners') {
    user.equippedItems.bannerItemId = product.id;
    if (product.imageUrl) {
      user.bannerUrl = product.imageUrl;
    }
  }
  if (product.category === 'profile_effects') {
    user.equippedItems.profileEffectId = product.id;
  }
  if (product.category === 'name_effects' || product.grantNameEffect) {
    const fxId = product.grantNameEffect || product.id;
    user.nameEffect = fxId;
    user.equippedItems.nameEffect = fxId;
    user.equippedItems.usernameEffectId = product.id;
  }
  if (product.category === 'name_colors') {
    user.equippedItems.nameColorId = product.id;
  }
  if (product.category === 'profile_backgrounds') {
    user.equippedItems.profileBackgroundId = product.id;
    if (product.imageUrl) {
      user.profileBgUrl = product.imageUrl;
    }
  }
  if (product.category === 'chat_themes' || product.grantChatTheme) {
    const ctId = product.grantChatTheme || product.id;
    user.chatTheme = ctId as ChatThemeId;
    user.equippedItems.chatThemeId = product.id;
  }
  if (product.category === 'seasonal_decorations') {
    user.equippedItems.seasonalItemId = product.id;
  }
  if (product.grantTheme) {
    user.profileTheme = product.grantTheme;
    user.equippedItems.themeItemId = product.id;
  }
  if (product.grantRankId) {
    const rDef = db.ranks.find((r) => r.id === product.grantRankId);
    if (rDef) grantRankToUser(db, user, rDef);
  }
  if (product.category === 'nitro_plans' && product.nitroPlan) {
    const days = product.nitroPlan === 'yearly' ? 365 : 30;
    const baseMs =
      user.nitroExpiresAt && new Date(user.nitroExpiresAt).getTime() > Date.now()
        ? new Date(user.nitroExpiresAt).getTime()
        : Date.now();
    user.nitroTier = product.nitroPlan;
    user.nitroExpiresAt = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
    ALL_PREMIUM_FEATURES.forEach((f) => {
      if (!user.entitlements.includes(f)) user.entitlements.push(f);
    });
    if (product.nitroPlan === 'yearly') {
      user.boostCredits = (user.boostCredits || 0) + 2;
      if (!user.ownedStoreItemIds.includes('prod_anim_frame_aurora')) {
        user.ownedStoreItemIds.push('prod_anim_frame_aurora');
      }
    }
  }
  if (product.category === 'boost_packs' && product.boostPackAmount) {
    user.boostCredits = (user.boostCredits || 0) + product.boostPackAmount;
  }
  if (product.category === 'emoji_packs' && !user.equippedItems.emojiPackIds.includes(product.id)) {
    user.equippedItems.emojiPackIds.push(product.id);
  }
  if (product.category === 'sticker_packs' && !user.equippedItems.stickerPackIds.includes(product.id)) {
    user.equippedItems.stickerPackIds.push(product.id);
  }
  if (product.category === 'custom_badges') {
    if (!user.badges.includes(product.previewValue)) {
      user.badges.push(product.previewValue);
    }
    if (!user.equippedItems.badgeIds.includes(product.id)) {
      user.equippedItems.badgeIds = [...user.equippedItems.badgeIds, product.id].slice(-6);
    }
  }
  if (product.isLimited && typeof product.stock === 'number' && product.stock > 0) {
    const nextStock = product.stock - 1;
    const dbProd = db.storeProducts.find((p) => p.id === product.id);
    if (dbProd) {
      dbProd.stock = nextStock;
    } else {
      if (!db.storeCatalogOverrides) db.storeCatalogOverrides = {};
      db.storeCatalogOverrides[product.id] = {
        ...(db.storeCatalogOverrides[product.id] || {}),
        stock: nextStock,
      };
    }
  }
  evaluateUserAchievements(db, user);
  const onlineIds = adapter.getOnlineUserIds();
  adapter.broadcastToAll({ type: 'user:updated', user: toPublicUser(db, user, onlineIds) });
}

export async function handleExtendedRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { method, pathname, query } = req;
  const db = adapter.getDb();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  // =========================================================================
  // UNAUTHENTICATED PUBLIC ROUTES: PASSWORD RESET & LATEST APK METADATA
  // =========================================================================
  if (pathname === '/api/apk/latest' && method === 'GET') {
    return jsonRes(200, { apkRelease: db.apkRelease ?? null });
  }

  if (pathname === '/api/auth/password-reset/request' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`pwreq:${req.ip}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Too many reset requests. Retry in ${rl.retryAfterSec}s.` });
    }
    const identifier = String(body.identifier || '').trim().toLowerCase();
    if (!identifier) {
      return jsonRes(400, { error: 'Enter your username, email, or NEXORA ID.' });
    }
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === identifier ||
        u.username.toLowerCase() === identifier ||
        u.nexoraId.toLowerCase() === identifier
    );
    if (!user) {
      return jsonRes(404, { error: 'No NEXORA account matched that email, username, or NEXORA ID.' });
    }
    if (user.isBanned) {
      return jsonRes(403, { error: 'This account is banned and cannot reset its password.' });
    }
    return jsonRes(200, {
      ok: true,
      username: user.username,
      nexoraId: user.nexoraId,
      method: user.twoFactorEnabled ? '2fa' : 'owner_token',
      message: user.twoFactorEnabled
        ? 'Two-Factor Authentication is active on this account. Enter your 6-digit authenticator code (or a backup code) and your new password below.'
        : 'Ask a verified NEXORA Platform Owner to generate a one-time Password Reset Token for your account, or use Firebase email reset if your account uses Google/Firebase Auth.',
    });
  }

  if (pathname === '/api/auth/password-reset/confirm' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`pwconf:${req.ip}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Too many reset attempts. Retry in ${rl.retryAfterSec}s.` });
    }
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const resetCode = String(body.resetCode || '').trim();
    const newPassword = String(body.newPassword || '');
    if (!identifier || !resetCode || newPassword.length < 6 || newPassword.length > 128) {
      return jsonRes(400, { error: 'Identifier, verification/reset code, and a 6+ character new password are required.' });
    }
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === identifier ||
        u.username.toLowerCase() === identifier ||
        u.nexoraId.toLowerCase() === identifier
    );
    if (!user || user.isBanned) {
      return jsonRes(404, { error: 'Account not found or ineligible.' });
    }

    let verified = false;
    // Check 2FA / backup code if enabled
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (await verifyTotpCode(user.twoFactorSecret, resetCode, 1)) {
        verified = true;
      } else if (Array.isArray(user.backupCodeHashes) && user.backupCodeHashes.length > 0) {
        const hash = await sha256Hex(resetCode.toUpperCase());
        const idx = user.backupCodeHashes.indexOf(hash);
        if (idx !== -1) {
          user.backupCodeHashes.splice(idx, 1);
          verified = true;
        }
      }
    }
    // Check Owner-issued one-time reset token
    if (!verified) {
      const codeHash = await sha256Hex(resetCode.toUpperCase());
      const nowMs = Date.now();
      const tok = db.passwordResetTokens.find(
        (t) =>
          t.userId === user.id &&
          !t.usedAt &&
          new Date(t.expiresAt).getTime() > nowMs &&
          t.tokenHash === codeHash
      );
      if (tok) {
        tok.usedAt = new Date().toISOString();
        verified = true;
      }
    }

    if (!verified) {
      appendSecurityLog(db, 'auth.password_reset_failed', 'warning', `Invalid reset code for ${user.username}`, user, req.ip);
      await adapter.saveDb(db);
      return jsonRes(401, { error: 'Invalid or expired reset token / 2FA code.' });
    }

    const { hash, salt } = await adapter.hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    // Revoke existing sessions so attacker sessions cannot linger
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    appendSecurityLog(db, 'auth.password_reset_completed', 'info', `${user.username} reset their password`, user, req.ip);
    await adapter.saveDb(db);
    return jsonRes(200, { ok: true, message: 'Password updated successfully. You can now sign in with your new password.' });
  }

  // =========================================================================
  // AUTHENTICATION CHECK FOR ALL REMAINING EXTENDED ROUTES
  // =========================================================================
  const auth = await authenticateRequest(req, adapter);
  if (!auth) {
    return jsonRes(401, { error: 'Authentication required. Please sign in.' });
  }
  const currentUser = auth.user;
  const onlineIds = adapter.getOnlineUserIds();
  onlineIds.add(currentUser.id);
  const isOwner = isVerifiedOwnerAccount(db, currentUser);
  const isStaff = isOwner || currentUser.platformRole === 'moderator';

  // Owner generate 15-min one-time Password Reset Token for a user
  const ownerResetTokMatch = pathname.match(/^\/api\/owner\/users\/([^/]+)\/reset-token$/);
  if (ownerResetTokMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const target = db.users.find((u) => u.id === ownerResetTokMatch[1]);
    if (!target) return jsonRes(404, { error: 'User not found.' });
    const rawToken = `NXRP-${cryptoRandomToken(8)}`;
    const tokenHash = await sha256Hex(rawToken);
    const now = Date.now();
    db.passwordResetTokens.unshift({
      id: newId('pwr'),
      userId: target.id,
      tokenHash,
      createdBy: 'owner',
      expiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
      usedAt: null,
      createdAt: new Date(now).toISOString(),
    });
    if (db.passwordResetTokens.length > 200) db.passwordResetTokens.length = 200;
    appendAuditLog(db, currentUser, 'security.reset_token_issued', 'user', target.id, target.username, 'Issued 15-minute one-time password reset token.');
    await adapter.saveDb(db);
    return jsonRes(201, { token: rawToken, expiresInMinutes: 15, username: target.username });
  }

  // =========================================================================
  // PROFILE PRIVACY, EXTENDED SETTINGS (CHAT THEME, ACTIVITY, SOCIALS, GAMES)
  // =========================================================================
  if (pathname === '/api/profile/privacy' && method === 'PATCH') {
    const existing = currentUser.privacySettings ?? { ...DEFAULT_PRIVACY_SETTINGS };
    if (
      typeof body.friendRequestScope === 'string' &&
      ['everyone', 'server_members', 'none'].includes(body.friendRequestScope)
    ) {
      existing.friendRequestScope = body.friendRequestScope as PrivacySettings['friendRequestScope'];
    }
    if (typeof body.dmScope === 'string' && ['everyone', 'friends', 'server_members'].includes(body.dmScope)) {
      existing.dmScope = body.dmScope as PrivacySettings['dmScope'];
    }
    if (typeof body.hideLastActive === 'boolean') existing.hideLastActive = body.hideLastActive;
    if (typeof body.hideActivity === 'boolean') existing.hideActivity = body.hideActivity;
    currentUser.privacySettings = existing;
    await adapter.saveDb(db);
    adapter.broadcastToAll({ type: 'user:updated', user: toPublicUser(db, currentUser, onlineIds, false) });
    return jsonRes(200, {
      privacySettings: existing,
      user: toPublicUser(db, currentUser, onlineIds, true),
    });
  }

  if (pathname === '/api/profile/extended' && method === 'PATCH') {
    if (typeof body.chatTheme === 'string') {
      const ctItem = findEffectiveStoreProduct(db, body.chatTheme);
      const isLegacy = VALID_CHAT_THEMES.includes(body.chatTheme as ChatThemeId);
      if (!isLegacy && (!ctItem || ctItem.category !== 'chat_themes')) {
        return jsonRes(400, { error: 'Invalid chat theme.' });
      }
      currentUser.chatTheme = body.chatTheme as ChatThemeId;
      if (ctItem?.category === 'chat_themes') {
        currentUser.equippedItems.chatThemeId = ctItem.id;
      } else if (body.chatTheme === 'obsidian') {
        currentUser.equippedItems.chatThemeId = null;
      }
    }
    if (body.activityStatus !== undefined) {
      if (body.activityStatus === null) {
        currentUser.activityStatus = null;
      } else if (typeof body.activityStatus === 'object') {
        const rawAct = body.activityStatus as { type?: string; label?: string };
        const actType = ['playing', 'listening', 'studying', 'coding', 'custom'].includes(String(rawAct.type))
          ? (rawAct.type as ActivityStatusRecord['type'])
          : 'custom';
        const label = String(rawAct.label || '').trim().slice(0, 64);
        currentUser.activityStatus = label
          ? { type: actType, label, updatedAt: new Date().toISOString() }
          : null;
      }
    }
    if (body.socialLinks && typeof body.socialLinks === 'object') {
      const sl = body.socialLinks as Record<string, unknown>;
      const cleanLinks: SocialLinks = {};
      for (const k of ['github', 'youtube', 'discord', 'website', 'instagram'] as const) {
        if (typeof sl[k] === 'string' && sl[k].trim()) {
          cleanLinks[k] = sl[k].trim().slice(0, 120);
        }
      }
      currentUser.socialLinks = cleanLinks;
    }
    if (Array.isArray(body.favoriteGames)) {
      currentUser.favoriteGames = body.favoriteGames
        .map((g) => String(g).trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 8);
    }
    await adapter.saveDb(db);
    adapter.broadcastToAll({ type: 'user:updated', user: toPublicUser(db, currentUser, onlineIds, false) });
    return jsonRes(200, { user: toPublicUser(db, currentUser, onlineIds, true) });
  }

  // Update Notification Preferences (Browser Push flag)
  if (pathname === '/api/notifications/preferences' && method === 'PATCH') {
    const existing: NotificationPrefs = db.notificationPrefs[currentUser.id] || {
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

  // =========================================================================
  // PERSISTENT NOTIFICATIONS CENTER
  // =========================================================================
  if (pathname === '/api/notifications' && method === 'GET') {
    const items = db.notifications.filter((n) => n.userId === currentUser.id).slice(0, 100);
    return jsonRes(200, { notifications: items });
  }

  if (pathname === '/api/notifications/read-all' && method === 'POST') {
    for (const n of db.notifications) {
      if (n.userId === currentUser.id) n.read = true;
    }
    await adapter.saveDb(db);
    return jsonRes(200, { ok: true });
  }

  const notifReadMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'POST') {
    const item = db.notifications.find((n) => n.id === notifReadMatch[1] && n.userId === currentUser.id);
    if (!item) return jsonRes(404, { error: 'Notification not found.' });
    item.read = true;
    await adapter.saveDb(db);
    return jsonRes(200, { notification: item });
  }

  if (pathname === '/api/notifications' && method === 'DELETE') {
    db.notifications = db.notifications.filter((n) => n.userId !== currentUser.id);
    await adapter.saveDb(db);
    return jsonRes(200, { cleared: true });
  }

  // =========================================================================
  // RANKS SYSTEM (VIEW, OWNER CRUD, ASSIGN/REVOKE)
  // =========================================================================
  if (pathname === '/api/ranks' && method === 'GET') {
    return jsonRes(200, { ranks: db.ranks });
  }

  if (pathname === '/api/owner/ranks' && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const name = String(body.name || '').trim().toUpperCase().slice(0, 24);
    const icon = String(body.icon || '💠').trim().slice(0, 4);
    const color = String(body.color || '#A78BFA').slice(0, 16);
    const bgGradient = String(body.bgGradient || 'linear-gradient(135deg,#6D5DF6,#06B6D4)').slice(0, 100);
    const priceBdt = Math.max(0, Math.round(Number(body.priceBdt) || 0));
    const durationDays =
      typeof body.durationDays === 'number' && body.durationDays > 0 ? Math.round(body.durationDays) : null;
    const purchasable = Boolean(body.purchasable) && priceBdt > 0;
    const description = String(body.description || 'Custom NEXORA Identity Rank').trim().slice(0, 160);
    if (name.length < 2) return jsonRes(400, { error: 'Rank name must be at least 2 characters.' });

    const rank: RankDefinition = {
      id: newId('rank'),
      name,
      icon,
      color,
      bgGradient,
      priceBdt,
      durationDays,
      purchasable,
      active: true,
      isSystem: false,
      description,
      createdAt: new Date().toISOString(),
    };
    db.ranks.push(rank);
    if (purchasable) {
      db.storeProducts.push({
        id: `prod_${rank.id}`,
        category: 'ranks',
        title: `${rank.name} Rank${durationDays ? ` (${durationDays}d)` : ' (Lifetime)'}`,
        description,
        priceBdt,
        isFree: false,
        isLimited: false,
        stock: null,
        active: true,
        animated: true,
        previewType: 'rank',
        previewValue: rank.id,
        grantRankId: rank.id,
        createdAt: rank.createdAt,
      });
    }
    appendAuditLog(db, currentUser, 'rank.created', 'rank', rank.id, rank.name, `Price ৳${priceBdt}, purchasable=${purchasable}`);
    await adapter.saveDb(db);
    adapter.broadcastToAll({ type: 'ranks:updated', ranks: db.ranks });
    return jsonRes(201, { rank });
  }

  const rankPatchMatch = pathname.match(/^\/api\/owner\/ranks\/([^/]+)$/);
  if (rankPatchMatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const rank = db.ranks.find((r) => r.id === rankPatchMatch[1]);
    if (!rank) return jsonRes(404, { error: 'Rank not found.' });
    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      rank.name = body.name.trim().toUpperCase().slice(0, 24);
    }
    if (typeof body.icon === 'string' && body.icon.trim()) rank.icon = body.icon.trim().slice(0, 4);
    if (typeof body.color === 'string') rank.color = body.color.slice(0, 16);
    if (typeof body.bgGradient === 'string') rank.bgGradient = body.bgGradient.slice(0, 100);
    if (typeof body.priceBdt === 'number') rank.priceBdt = Math.max(0, Math.round(body.priceBdt));
    if (typeof body.purchasable === 'boolean') rank.purchasable = body.purchasable;
    if (typeof body.active === 'boolean') rank.active = body.active;
    const prod = db.storeProducts.find((p) => p.grantRankId === rank.id);
    if (prod) {
      prod.priceBdt = rank.priceBdt;
      prod.active = rank.active && rank.purchasable;
      prod.isFree = prod.priceBdt === 0;
    }
    appendAuditLog(db, currentUser, 'rank.updated', 'rank', rank.id, rank.name, `Active=${rank.active}, ৳${rank.priceBdt}`);
    await adapter.saveDb(db);
    adapter.broadcastToAll({ type: 'ranks:updated', ranks: db.ranks });
    return jsonRes(200, { rank });
  }

  const userRankAssignMatch = pathname.match(/^\/api\/owner\/users\/([^/]+)\/ranks$/);
  if (userRankAssignMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const target = db.users.find((u) => u.id === userRankAssignMatch[1]);
    if (!target) return jsonRes(404, { error: 'User not found.' });
    const rankId = String(body.rankId || '');
    const action = body.action === 'revoke' ? 'revoke' : 'assign';
    const rank = db.ranks.find((r) => r.id === rankId);
    if (!rank) return jsonRes(404, { error: 'Rank definition not found.' });

    if (action === 'assign') {
      const days = typeof body.durationDays === 'number' && body.durationDays > 0 ? body.durationDays : undefined;
      grantRankToUser(db, target, rank, days);
      createUserNotification(db, adapter, [target.id], {
        kind: 'rank',
        title: `New Rank Assigned: ${rank.icon} ${rank.name}`,
        body: `You received the ${rank.name} identity rank from the Platform Owner.`,
        linkSpace: 'home',
      });
    } else {
      target.rankIds = (target.rankIds || []).filter((id) => id !== rank.id);
      if (target.rankExpiries) delete target.rankExpiries[rank.id];
    }

    appendAuditLog(
      db,
      currentUser,
      `rank.${action}`,
      'rank',
      target.id,
      `${target.username} · ${rank.name}`,
      `${action === 'assign' ? 'Granted' : 'Removed'} rank ${rank.name}`
    );
    await adapter.saveDb(db);
    const pub = toPublicUser(db, target, onlineIds);
    adapter.broadcastToAll({ type: 'user:updated', user: pub });
    return jsonRes(200, { user: pub });
  }

  // =========================================================================
  // INTERNAL NEXORA BALANCE (bKash 01320355950 DEPOSITS, OWNER ADJUST, STORE SPEND)
  // NOTE: STRICTLY STORE CREDIT ONLY — NO WITHDRAWALS OR P2P TRANSFERS
  // =========================================================================
  if (pathname === '/api/wallet/deposits' && method === 'GET') {
    return jsonRes(200, {
      deposits: db.balanceDeposits.filter((d) => d.userId === currentUser.id),
    });
  }

  if (pathname === '/api/wallet/deposits' && method === 'POST') {
    const amountBdt = Math.round(Number(body.amountBdt) || 0);
    const senderNumber = String(body.senderNumber || '').replace(/\s+/g, '').trim();
    const trxId = String(body.trxId || '').trim().toUpperCase();
    const notes = String(body.notes || '').trim().slice(0, 200);

    if (amountBdt < 50 || amountBdt > 50000) {
      return jsonRes(400, { error: 'Deposit amount must be between ৳50 and ৳50,000.' });
    }
    if (!/^(\+?88)?01[3-9]\d{8}$/.test(senderNumber)) {
      return jsonRes(400, { error: 'Enter a valid Bangladesh bKash number (e.g., 01XXXXXXXXX).' });
    }
    if (!/^[A-Z0-9]{8,14}$/.test(trxId)) {
      return jsonRes(400, { error: 'Enter a valid bKash Transaction ID (TrxID, 8–14 alphanumeric characters).' });
    }
    if (
      db.balanceDeposits.some((d) => d.trxId === trxId && d.status !== 'REJECTED') ||
      db.bkashOrders.some((o) => o.trxId === trxId && o.status !== 'REJECTED') ||
      (db.topupOrders || []).some((t) => (t.trxId || '').toUpperCase() === trxId && t.status !== 'REJECTED')
    ) {
      return jsonRes(409, { error: 'This bKash Transaction ID has already been submitted.' });
    }

    const now = new Date().toISOString();
    const depositRef = `NXD-${Math.floor(100000 + Math.random() * 900000)}`;
    const dep: BalanceDepositRequest = {
      id: newId('dep'),
      depositRef,
      userId: currentUser.id,
      username: currentUser.username,
      amountBdt,
      bkashReceiverNumber: BKASH_PERSONAL_NUMBER,
      senderNumber,
      trxId,
      notes: notes || undefined,
      status: 'PENDING',
      createdAt: now,
    };
    db.balanceDeposits.unshift(dep);
    db.walletTransactions.unshift({
      id: newId('wtx'),
      userId: currentUser.id,
      kind: 'deposit',
      title: `bKash Balance Top-Up (${depositRef})`,
      amountBdt,
      reference: `${depositRef} · TrxID ${trxId}`,
      status: 'PENDING',
      createdAt: now,
    });
    appendSecurityLog(
      db,
      'wallet.deposit_submitted',
      'info',
      `${currentUser.username} submitted bKash deposit TrxID ${trxId} for ৳${amountBdt}`,
      currentUser,
      req.ip
    );
    await adapter.saveDb(db);
    return jsonRes(201, { deposit: dep });
  }

  if (pathname === '/api/owner/deposits' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Staff access required.' });
    return jsonRes(200, { deposits: db.balanceDeposits });
  }

  const approveDepMatch = pathname.match(/^\/api\/owner\/deposits\/([^/]+)\/approve$/);
  if (approveDepMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Only Verified Platform Owner can approve balance deposits.' });
    const dep = db.balanceDeposits.find((d) => d.id === approveDepMatch[1]);
    if (!dep) return jsonRes(404, { error: 'Deposit request not found.' });
    if (dep.status === 'APPROVED') return jsonRes(200, { deposit: dep });

    const buyer = db.users.find((u) => u.id === dep.userId);
    if (!buyer) return jsonRes(404, { error: 'User account not found.' });

    dep.status = 'APPROVED';
    dep.reviewedBy = currentUser.username;
    dep.reviewedAt = new Date().toISOString();

    buyer.balanceBdt = (buyer.balanceBdt || 0) + dep.amountBdt;
    buyer.totalCreditedBdt = (buyer.totalCreditedBdt || 0) + dep.amountBdt;

    const wtx = db.walletTransactions.find((t) => t.userId === buyer.id && t.reference.includes(dep.depositRef));
    if (wtx) wtx.status = 'COMPLETED';

    createUserNotification(db, adapter, [buyer.id], {
      kind: 'payment',
      title: `Balance Credited: +৳${dep.amountBdt}`,
      body: `Deposit ${dep.depositRef} (TrxID ${dep.trxId}) approved! New balance: ৳${buyer.balanceBdt}.`,
      linkSpace: 'wallet',
    });
    appendAuditLog(
      db,
      currentUser,
      'balance.deposit_approved',
      'balance',
      dep.id,
      `${buyer.username} (${dep.depositRef})`,
      `Approved +৳${dep.amountBdt} via bKash TrxID ${dep.trxId}`
    );
    await adapter.saveDb(db);
    adapter.broadcastToUsers([buyer.id], {
      type: 'wallet:updated',
      wallet: {
        balanceBdt: buyer.balanceBdt || 0,
        totalCreditedBdt: buyer.totalCreditedBdt || 0,
        totalSpentBdt: buyer.totalSpentBdt || 0,
      },
    });
    return jsonRes(200, { deposit: dep });
  }

  const rejectDepMatch = pathname.match(/^\/api\/owner\/deposits\/([^/]+)\/reject$/);
  if (rejectDepMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const dep = db.balanceDeposits.find((d) => d.id === rejectDepMatch[1]);
    if (!dep) return jsonRes(404, { error: 'Deposit request not found.' });
    const reason = String(body.reason || 'Transaction ID could not be verified').slice(0, 200);
    dep.status = 'REJECTED';
    dep.rejectReason = reason;
    dep.reviewedBy = currentUser.username;
    dep.reviewedAt = new Date().toISOString();
    const wtx = db.walletTransactions.find((t) => t.userId === dep.userId && t.reference.includes(dep.depositRef));
    if (wtx) wtx.status = 'REJECTED';
    createUserNotification(db, adapter, [dep.userId], {
      kind: 'payment',
      title: 'Deposit Request Rejected',
      body: `Deposit ${dep.depositRef} was rejected: ${reason}`,
      linkSpace: 'wallet',
    });
    appendAuditLog(db, currentUser, 'balance.deposit_rejected', 'balance', dep.id, dep.depositRef, reason);
    await adapter.saveDb(db);
    return jsonRes(200, { deposit: dep });
  }

  const ownerBalAdjustMatch = pathname.match(/^\/api\/owner\/users\/([^/]+)\/balance$/);
  if (ownerBalAdjustMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const target = db.users.find((u) => u.id === ownerBalAdjustMatch[1]);
    if (!target) return jsonRes(404, { error: 'User not found.' });
    const action = body.action === 'deduct' ? 'deduct' : 'add';
    const amountBdt = Math.round(Number(body.amountBdt) || 0);
    const reason = String(body.reason || '').trim().slice(0, 200);
    if (amountBdt <= 0 || amountBdt > 100000) {
      return jsonRes(400, { error: 'Amount must be between ৳1 and ৳100,000.' });
    }
    if (reason.length < 3) {
      return jsonRes(400, { error: 'Please provide an audit reason (3+ chars).' });
    }
    const currentBal = target.balanceBdt || 0;
    if (action === 'deduct' && currentBal < amountBdt) {
      return jsonRes(400, { error: `Cannot deduct ৳${amountBdt}; user only has ৳${currentBal} balance.` });
    }
    target.balanceBdt = action === 'add' ? currentBal + amountBdt : currentBal - amountBdt;
    if (action === 'add') {
      target.totalCreditedBdt = (target.totalCreditedBdt || 0) + amountBdt;
    }
    const now = new Date().toISOString();
    db.walletTransactions.unshift({
      id: newId('wtx'),
      userId: target.id,
      kind: action === 'add' ? 'admin_credit' : 'admin_debit',
      title: action === 'add' ? `Owner Credit: ${reason}` : `Owner Adjustment: ${reason}`,
      amountBdt,
      reference: `OWNER-${currentUser.username}`,
      status: 'COMPLETED',
      createdAt: now,
    });
    createUserNotification(db, adapter, [target.id], {
      kind: 'payment',
      title: action === 'add' ? `Balance Credited: +৳${amountBdt}` : `Balance Deducted: -৳${amountBdt}`,
      body: `${reason} (Updated balance: ৳${target.balanceBdt})`,
      linkSpace: 'wallet',
    });
    appendAuditLog(
      db,
      currentUser,
      `balance.${action}`,
      'balance',
      target.id,
      target.username,
      `${action === 'add' ? '+' : '-'}৳${amountBdt}: ${reason}`
    );
    await adapter.saveDb(db);
    adapter.broadcastToUsers([target.id], {
      type: 'wallet:updated',
      wallet: {
        balanceBdt: target.balanceBdt || 0,
        totalCreditedBdt: target.totalCreditedBdt || 0,
        totalSpentBdt: target.totalSpentBdt || 0,
      },
    });
    return jsonRes(200, { balanceBdt: target.balanceBdt, user: toPublicUser(db, target, onlineIds) });
  }

  if (pathname === '/api/store/purchase-with-balance' && method === 'POST') {
    const productId = String(body.productId || '');
    const product = findEffectiveStoreProduct(db, productId);
    if (!product || (!product.active && !isOwner)) {
      return jsonRes(404, { error: 'Store product not found.' });
    }
    const isRepeatable = product.category === 'boost_packs' || product.category === 'nitro_plans';
    if (!isRepeatable && (currentUser.ownedStoreItemIds || []).includes(product.id)) {
      return jsonRes(409, { error: 'You already own this item. Equip it from your Inventory!' });
    }
    if (product.isLimited && typeof product.stock === 'number' && product.stock <= 0 && !isOwner) {
      return jsonRes(409, { error: 'This limited-edition item is out of stock.' });
    }
    const effectiveCost = isOwner || product.isFree ? 0 : product.priceBdt;
    const balance = currentUser.balanceBdt || 0;
    if (balance < effectiveCost) {
      return jsonRes(402, {
        error: `Insufficient Internal Balance (৳${balance}). Need ৳${effectiveCost}. Top up via bKash in your Wallet or check out directly with bKash.`,
      });
    }

    currentUser.balanceBdt = balance - effectiveCost;
    currentUser.totalSpentBdt = (currentUser.totalSpentBdt || 0) + effectiveCost;
    applyProductBenefitsToUser(db, currentUser, product, adapter);

    const now = new Date().toISOString();
    const orderRef = `NXW-${Math.floor(100000 + Math.random() * 900000)}`;
    db.walletTransactions.unshift({
      id: newId('wtx'),
      userId: currentUser.id,
      kind: product.category === 'nitro_plans' ? 'nitro' : product.category === 'boost_packs' ? 'boost' : product.category === 'ranks' ? 'rank' : 'purchase',
      title: `Balance Purchase: ${product.title}`,
      amountBdt: effectiveCost,
      reference: orderRef,
      status: 'COMPLETED',
      createdAt: now,
    });
    createUserNotification(db, adapter, [currentUser.id], {
      kind: 'payment',
      title: `Unlocked: ${product.title}`,
      body: effectiveCost === 0 ? 'Unlocked free.' : `Purchased for ৳${effectiveCost} from your NEXORA Balance.`,
      linkSpace: 'store',
    });
    await adapter.saveDb(db);
    const wallet = {
      balanceBdt: currentUser.balanceBdt || 0,
      totalCreditedBdt: currentUser.totalCreditedBdt || 0,
      totalSpentBdt: currentUser.totalSpentBdt || 0,
    };
    adapter.broadcastToUsers([currentUser.id], { type: 'wallet:updated', wallet });
    return jsonRes(200, {
      user: toPublicUser(db, currentUser, onlineIds, true),
      wallet,
      product,
    });
  }

  // =========================================================================
  // SERVER DISCOVERY (PUBLIC ONLY), CUSTOM INVITES & SERVER RULES VERIFICATION
  // =========================================================================
  if (pathname === '/api/servers/discover' && method === 'GET') {
    const q = (query.get('q') || '').trim().toLowerCase();
    const cat = (query.get('category') || '').trim();
    const list = db.servers
      .filter((s) => s.visibility === 'public' && s.status === 'active')
      .filter((s) => {
        if (cat && cat !== 'All' && (s.category || 'Community') !== cat) return false;
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !(s.description || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((s) => {
        const owner = db.users.find((u) => u.id === s.ownerId);
        return {
          id: s.id,
          name: s.name,
          iconUrl: s.iconUrl,
          bannerUrl: s.bannerUrl ?? null,
          iconColor: s.iconColor,
          slug: s.slug ?? null,
          category: (s.category || 'Community') as ServerCategory,
          description: s.description || s.welcomeMessage || '',
          ownerId: s.ownerId,
          ownerUsername: owner?.username || 'Owner',
          memberCount: s.memberIds.length,
          boostCount: s.boostCount || 0,
          boostLevel: s.boostLevel || 0,
          verifiedBadge: Boolean(s.verifiedBadge),
          requireRulesAcceptance: Boolean(s.requireRulesAcceptance),
          rulesCount: (s.rules || []).length,
          alreadyMember: s.memberIds.includes(currentUser.id),
        };
      });
    return jsonRes(200, { servers: list });
  }

  const srvInvitesMatch = pathname.match(/^\/api\/servers\/([^/]+)\/invites$/);
  if (srvInvitesMatch) {
    const srv = db.servers.find((s) => s.id === srvInvitesMatch[1]);
    if (!srv || !srv.memberIds.includes(currentUser.id)) return jsonRes(404, { error: 'Server not found.' });
    if (method === 'GET') {
      return jsonRes(200, {
        invites: db.serverInvites.filter((inv) => inv.serverId === srv.id),
      });
    }
    if (method === 'POST') {
      if (!hasServerPermission(db, srv, currentUser.id, 'manage_channels') && srv.ownerId !== currentUser.id) {
        return jsonRes(403, { error: 'Only server owner or channel managers can create custom invites.' });
      }
      const maxUses = typeof body.maxUses === 'number' && body.maxUses > 0 ? Math.min(500, Math.round(body.maxUses)) : null;
      const hours = typeof body.expiresInHours === 'number' && body.expiresInHours > 0 ? Math.min(720, body.expiresInHours) : null;
      const inv: ServerInviteRecord = {
        id: newId('inv'),
        serverId: srv.id,
        code: `NX-${cryptoRandomToken(6)}`,
        creatorId: currentUser.id,
        maxUses,
        uses: 0,
        expiresAt: hours ? new Date(Date.now() + hours * 3600_000).toISOString() : null,
        createdAt: new Date().toISOString(),
      };
      db.serverInvites.unshift(inv);
      await adapter.saveDb(db);
      return jsonRes(201, { invite: inv });
    }
  }

  const srvInviteDelMatch = pathname.match(/^\/api\/servers\/([^/]+)\/invites\/([^/]+)$/);
  if (srvInviteDelMatch && method === 'DELETE') {
    const srv = db.servers.find((s) => s.id === srvInviteDelMatch[1]);
    if (!srv || (srv.ownerId !== currentUser.id && !hasServerPermission(db, srv, currentUser.id, 'manage_channels'))) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    db.serverInvites = db.serverInvites.filter((inv) => !(inv.serverId === srv.id && inv.id === srvInviteDelMatch[2]));
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true });
  }

  const acceptRulesMatch = pathname.match(/^\/api\/servers\/([^/]+)\/accept-rules$/);
  if (acceptRulesMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === acceptRulesMatch[1]);
    if (!srv || !srv.memberIds.includes(currentUser.id)) {
      return jsonRes(404, { error: 'Server membership not found.' });
    }
    if (!Array.isArray(srv.acceptedRulesUserIds)) srv.acceptedRulesUserIds = [];
    if (!srv.acceptedRulesUserIds.includes(currentUser.id)) {
      srv.acceptedRulesUserIds.push(currentUser.id);
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
    }
    return jsonRes(200, { server: srv });
  }

  // =========================================================================
  // TIKTOK-STYLE PROFILE STORIES (24H AUTO-EXPIRE, REAL VIEWER TRACKING)
  // =========================================================================
  if (pathname === '/api/stories' && method === 'GET') {
    return jsonRes(200, { stories: getVisibleStoriesForUser(db, currentUser.id) });
  }

  if (pathname === '/api/stories' && method === 'POST') {
    const mediaUrl = sanitizeHttpUrl(typeof body.mediaUrl === 'string' ? body.mediaUrl : null, true);
    const mediaType = body.mediaType === 'video' ? 'video' : 'image';
    const caption = String(body.caption || '').trim().slice(0, 180);
    if (!mediaUrl) return jsonRes(400, { error: 'Valid uploaded media URL is required for a story.' });

    const now = Date.now();
    const story: ProfileStoryRecord = {
      id: newId('sty'),
      userId: currentUser.id,
      mediaUrl,
      mediaType,
      caption,
      expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
      viewerIds: [],
      createdAt: new Date(now).toISOString(),
    };
    db.stories.unshift(story);
    pruneExpiredStories(db);
    await adapter.saveDb(db);
    const peers = getSharedPeerIds(db, currentUser.id);
    for (const pid of peers) {
      adapter.broadcastToUsers([pid], {
        type: 'story:created',
        story: toPublicStory(db, story, pid),
      });
    }
    return jsonRes(201, { story: toPublicStory(db, story, currentUser.id) });
  }

  const storyViewMatch = pathname.match(/^\/api\/stories\/([^/]+)\/view$/);
  if (storyViewMatch && method === 'POST') {
    pruneExpiredStories(db);
    const story = db.stories.find((s) => s.id === storyViewMatch[1]);
    if (!story) return jsonRes(404, { error: 'Story expired or not found.' });
    if (story.userId !== currentUser.id && !story.viewerIds.includes(currentUser.id)) {
      story.viewerIds.push(currentUser.id);
      await adapter.saveDb(db);
    }
    return jsonRes(200, { story: toPublicStory(db, story, currentUser.id) });
  }

  const storyDelMatch = pathname.match(/^\/api\/stories\/([^/]+)$/);
  if (storyDelMatch && method === 'DELETE') {
    const story = db.stories.find((s) => s.id === storyDelMatch[1]);
    if (!story) return jsonRes(404, { error: 'Story not found.' });
    if (story.userId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'You can only delete your own stories.' });
    }
    db.stories = db.stories.filter((s) => s.id !== story.id);
    await adapter.saveDb(db);
    adapter.broadcastToAll({ type: 'story:deleted', storyId: story.id, userId: story.userId });
    return jsonRes(200, { deleted: true, storyId: story.id });
  }

  // =========================================================================
  // OWNER-ONLY APK RELEASE MANAGEMENT
  // =========================================================================
  if (pathname === '/api/owner/apk' && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Only Verified Platform Owner can upload the NEXORA APK.' });
    if (!adapter.saveApk) return jsonRes(500, { error: 'APK storage adapter is unavailable on this runtime.' });

    const version = String(body.version || '').trim().slice(0, 32);
    const rawFileName = String(body.fileName || 'nexora-chat.apk').trim();
    const safeName = rawFileName.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80);
    const releaseNotes = String(body.releaseNotes || '').trim().slice(0, 600);
    const dataUrl = String(body.dataBase64 || '');

    if (!version) return jsonRes(400, { error: 'APK version (e.g., 2.4.0) is required.' });
    if (!safeName.toLowerCase().endsWith('.apk')) {
      return jsonRes(400, { error: 'Uploaded file must have a .apk extension.' });
    }
    const b64Part = dataUrl.includes('base64,') ? dataUrl.split('base64,')[1] : dataUrl;
    if (!b64Part) return jsonRes(400, { error: 'Invalid APK file payload.' });

    let binary: string;
    try {
      binary = atob(b64Part);
    } catch {
      return jsonRes(400, { error: 'Corrupted base64 APK payload.' });
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (bytes.byteLength < 1024 || bytes.byteLength > 14 * 1024 * 1024) {
      return jsonRes(400, { error: 'APK size must be between 1 KB and 14 MB for direct edge hosting.' });
    }

    const storageKey = await adapter.saveApk(bytes, safeName);
    const release: ApkReleaseRecord = {
      id: newId('apk'),
      version,
      fileName: safeName,
      sizeBytes: bytes.byteLength,
      releaseNotes: releaseNotes || 'Official NEXORA CHAT Android release.',
      uploadedByUserId: currentUser.id,
      uploadedByUsername: currentUser.username,
      uploadedAt: new Date().toISOString(),
      storageKey,
    };
    db.apkRelease = release;
    appendAuditLog(db, currentUser, 'apk.uploaded', 'apk', release.id, `${safeName} v${version}`, `${bytes.byteLength} bytes`);
    await adapter.saveDb(db);
    return jsonRes(201, { apkRelease: release });
  }

  if (pathname === '/api/owner/apk' && method === 'DELETE') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    if (db.apkRelease?.storageKey && adapter.deleteApk) {
      await adapter.deleteApk(db.apkRelease.storageKey);
    }
    db.apkRelease = null;
    appendAuditLog(db, currentUser, 'apk.deleted', 'apk', 'apk', 'Android APK', 'Removed active APK release');
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true });
  }

  // =========================================================================
  // OWNER-ONLY EMERGENCY ALERT BROADCAST SYSTEM
  // =========================================================================
  if (pathname === '/api/emergency-alerts' && method === 'GET') {
    return jsonRes(200, { alerts: getActiveEmergencyAlertsForUser(db, currentUser.id) });
  }

  if (pathname === '/api/owner/emergency-alerts' && method === 'GET') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    return jsonRes(200, { alerts: db.emergencyAlerts });
  }

  if (pathname === '/api/owner/emergency-alerts' && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Only Verified Platform Owner can issue emergency alerts.' });
    const title = String(body.title || '').trim().slice(0, 100);
    const message = String(body.message || '').trim().slice(0, 800);
    const severity = ['info', 'warning', 'critical'].includes(String(body.severity))
      ? (body.severity as EmergencyAlertRecord['severity'])
      : 'critical';
    const rawTargets = Array.isArray(body.targetUserIds) ? body.targetUserIds.map((x) => String(x)).filter(Boolean) : null;
    const targetUserIds = rawTargets && rawTargets.length > 0 ? rawTargets : null;

    if (title.length < 3 || message.length < 5) {
      return jsonRes(400, { error: 'Emergency alert title and message are required.' });
    }

    const alert: EmergencyAlertRecord = {
      id: newId('emg'),
      title,
      message,
      severity,
      targetUserIds,
      acknowledgedByIds: [],
      dismissedByIds: [],
      createdByUserId: currentUser.id,
      createdByUsername: currentUser.username,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.emergencyAlerts.unshift(alert);
    if (db.emergencyAlerts.length > 50) db.emergencyAlerts.length = 50;

    const recipients = targetUserIds ?? db.users.map((u) => u.id);
    createUserNotification(db, adapter, recipients, {
      kind: 'emergency',
      title: `[OWNER ALERT] ${title}`,
      body: message,
      linkSpace: 'home',
    });
    appendAuditLog(
      db,
      currentUser,
      'emergency.broadcast',
      'emergency',
      alert.id,
      title,
      `Severity=${severity}, targets=${targetUserIds ? targetUserIds.length : 'ALL'}`
    );
    await adapter.saveDb(db);
    adapter.broadcastToUsers(recipients, { type: 'emergency:alert', alert });
    return jsonRes(201, { alert });
  }

  const ownerEmgPatch = pathname.match(/^\/api\/owner\/emergency-alerts\/([^/]+)$/);
  if (ownerEmgPatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const alert = db.emergencyAlerts.find((a) => a.id === ownerEmgPatch[1]);
    if (!alert) return jsonRes(404, { error: 'Alert not found.' });
    if (typeof body.active === 'boolean') alert.active = body.active;
    await adapter.saveDb(db);
    adapter.broadcastToAll({ type: 'emergency:updated', alert });
    return jsonRes(200, { alert });
  }

  const emgAckMatch = pathname.match(/^\/api\/emergency-alerts\/([^/]+)\/ack$/);
  if (emgAckMatch && method === 'POST') {
    const alert = db.emergencyAlerts.find((a) => a.id === emgAckMatch[1]);
    if (!alert) return jsonRes(404, { error: 'Alert not found.' });
    if (!alert.acknowledgedByIds.includes(currentUser.id)) {
      alert.acknowledgedByIds.push(currentUser.id);
    }
    if (!alert.dismissedByIds.includes(currentUser.id)) {
      alert.dismissedByIds.push(currentUser.id);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { alert });
  }

  const emgDismissMatch = pathname.match(/^\/api\/emergency-alerts\/([^/]+)\/dismiss$/);
  if (emgDismissMatch && method === 'POST') {
    const alert = db.emergencyAlerts.find((a) => a.id === emgDismissMatch[1]);
    if (!alert) return jsonRes(404, { error: 'Alert not found.' });
    if (!alert.dismissedByIds.includes(currentUser.id)) {
      alert.dismissedByIds.push(currentUser.id);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { alert });
  }

  // =========================================================================
  // CUSTOM EMOJIS & STICKERS UPLOAD
  // =========================================================================
  if (pathname === '/api/custom-assets' && method === 'GET') {
    return jsonRes(200, {
      customEmojis: db.customEmojis,
      customStickers: db.customStickers,
    });
  }

  if (pathname === '/api/custom-assets' && method === 'POST') {
    const kind = body.kind === 'sticker' ? 'sticker' : 'emoji';
    const name = String(body.name || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
    const dataUrl = String(body.dataUrl || '');
    const serverId = typeof body.serverId === 'string' && body.serverId ? body.serverId : null;
    if (name.length < 2) return jsonRes(400, { error: 'Asset name must be 2–24 characters.' });

    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif))(?:;[^,]*)?;base64,(.+)$/i);
    if (!match) return jsonRes(400, { error: 'Upload a PNG, JPG, WEBP, or GIF image.' });
    const mime = match[1].toLowerCase();
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/gif' ? 'gif' : 'jpg';
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (bytes.byteLength > 2 * 1024 * 1024) {
      return jsonRes(400, { error: 'Custom emojis and stickers must be under 2 MB.' });
    }
    const imageUrl = await adapter.saveUpload(bytes, ext, mime);
    const now = new Date().toISOString();
    if (kind === 'sticker') {
      const st: CustomStickerRecord = {
        id: newId('cstk'),
        name,
        imageUrl,
        uploaderId: currentUser.id,
        serverId,
        createdAt: now,
      };
      db.customStickers.unshift(st);
    } else {
      const em: CustomEmojiRecord = {
        id: newId('cemj'),
        name,
        imageUrl,
        uploaderId: currentUser.id,
        serverId,
        createdAt: now,
      };
      db.customEmojis.unshift(em);
    }
    await adapter.saveDb(db);
    adapter.broadcastToAll({
      type: 'custom_assets:updated',
      customEmojis: db.customEmojis,
      customStickers: db.customStickers,
    });
    return jsonRes(201, { customEmojis: db.customEmojis, customStickers: db.customStickers });
  }

  const delAssetMatch = pathname.match(/^\/api\/custom-assets\/(emoji|sticker)\/([^/]+)$/);
  if (delAssetMatch && method === 'DELETE') {
    const [, kind, id] = delAssetMatch;
    if (kind === 'emoji') {
      const target = db.customEmojis.find((e) => e.id === id);
      if (!target) return jsonRes(404, { error: 'Custom emoji not found.' });
      if (target.uploaderId !== currentUser.id && !isOwner) return jsonRes(403, { error: 'Permission denied.' });
      db.customEmojis = db.customEmojis.filter((e) => e.id !== id);
    } else {
      const target = db.customStickers.find((s) => s.id === id);
      if (!target) return jsonRes(404, { error: 'Custom sticker not found.' });
      if (target.uploaderId !== currentUser.id && !isOwner) return jsonRes(403, { error: 'Permission denied.' });
      db.customStickers = db.customStickers.filter((s) => s.id !== id);
    }
    await adapter.saveDb(db);
    adapter.broadcastToAll({
      type: 'custom_assets:updated',
      customEmojis: db.customEmojis,
      customStickers: db.customStickers,
    });
    return jsonRes(200, { deleted: true });
  }

  // =========================================================================
  // AUTHORIZED PLATFORM SEARCH (NEVER EXPOSES PRIVATE CONVERSATIONS/SERVERS)
  // =========================================================================
  if (pathname === '/api/search' && method === 'GET') {
    const q = (query.get('q') || '').trim().toLowerCase();
    const authorFilter = (query.get('author') || '').trim().toLowerCase();
    const scope = (query.get('scope') || 'all').trim();
    const fromIso = query.get('from') || '';
    const toIso = query.get('to') || '';
    const fromMs = fromIso ? new Date(fromIso).getTime() : 0;
    const toMs = toIso ? new Date(toIso).getTime() : Infinity;

    const myServerIds = getAccessibleServerIds(db, currentUser.id);
    const myChannelMap = new Map(
      db.channels.filter((c) => myServerIds.has(c.serverId)).map((c) => [c.id, c])
    );
    const myDmIds = new Set(
      db.dmThreads.filter((d) => d.participantIds.includes(currentUser.id)).map((d) => d.id)
    );
    const myGroupDmIds = new Set(
      db.groupDms.filter((g) => g.participantIds.includes(currentUser.id)).map((g) => g.id)
    );
    const blocked = new Set(db.userBlocks[currentUser.id] || []);
    const userMap = new Map(db.users.map((u) => [u.id, u]));

    const messages = db.messages
      .filter((m) => {
        if (blocked.has(m.authorId)) return false;
        if (scope !== 'all' && m.targetType !== scope) return false;
        const allowed =
          (m.targetType === 'channel' && myChannelMap.has(m.targetId)) ||
          (m.targetType === 'dm' && myDmIds.has(m.targetId)) ||
          (m.targetType === 'group_dm' && myGroupDmIds.has(m.targetId));
        if (!allowed) return false;
        const ts = new Date(m.createdAt).getTime();
        if (ts < fromMs || ts > toMs) return false;
        const author = userMap.get(m.authorId);
        if (
          authorFilter &&
          !(author?.username.toLowerCase().includes(authorFilter) || author?.nexoraId.toLowerCase().includes(authorFilter))
        ) {
          return false;
        }
        if (q && !m.content.toLowerCase().includes(q)) return false;
        return Boolean(q || authorFilter);
      })
      .slice(-50)
      .reverse()
      .map((m) => {
        const author = userMap.get(m.authorId);
        const chn = m.targetType === 'channel' ? myChannelMap.get(m.targetId) : undefined;
        const srv = chn ? db.servers.find((s) => s.id === chn.serverId) : undefined;
        return {
          ...m,
          authorUsername: author?.username || 'Member',
          authorAvatarUrl: author?.avatarUrl || '',
          contextLabel: chn
            ? `${srv?.name || 'Server'} · #${chn.name}`
            : m.targetType === 'group_dm'
              ? db.groupDms.find((g) => g.id === m.targetId)?.name || 'Group DM'
              : 'Direct Message',
          serverId: srv?.id,
        };
      });

    const users = q
      ? db.users
          .filter(
            (u) =>
              !u.isBanned &&
              (u.username.toLowerCase().includes(q) || u.nexoraId.toLowerCase().includes(q))
          )
          .slice(0, 15)
          .map((u) => toPublicUser(db, u, onlineIds))
      : [];

    const servers = q
      ? db.servers
          .filter(
            (s) =>
              s.status === 'active' &&
              (s.visibility === 'public' || s.memberIds.includes(currentUser.id)) &&
              s.name.toLowerCase().includes(q)
          )
          .slice(0, 15)
          .map((s) => ({
            id: s.id,
            name: s.name,
            iconUrl: s.iconUrl,
            iconColor: s.iconColor,
            visibility: s.visibility,
            memberCount: s.memberIds.length,
            isMember: s.memberIds.includes(currentUser.id),
          }))
      : [];

    const cloudFiles = q
      ? (db.cloudFiles || [])
          .filter((f) => {
            if (f.ownerId === currentUser.id) return f.fileName.toLowerCase().includes(q) || f.folderName.toLowerCase().includes(q);
            if (blocked.has(f.ownerId) || (db.userBlocks[f.ownerId] || []).includes(currentUser.id)) return false;
            const isFriend = db.friendships.some(
              (fr) =>
                fr.status === 'accepted' &&
                ((fr.requesterId === currentUser.id && fr.recipientId === f.ownerId) ||
                  (fr.requesterId === f.ownerId && fr.recipientId === currentUser.id))
            );
            const shared =
              (f.shareMode === 'friends' && isFriend) ||
              (f.shareMode === 'specific_users' && f.sharedWithUserIds.includes(currentUser.id));
            return shared && (f.fileName.toLowerCase().includes(q) || f.folderName.toLowerCase().includes(q));
          })
          .slice(0, 15)
      : [];

    const events = q
      ? (db.events || [])
          .filter(
            (ev) =>
              (!ev.serverId || myServerIds.has(ev.serverId)) &&
              (ev.title.toLowerCase().includes(q) || ev.description.toLowerCase().includes(q))
          )
          .slice(0, 10)
      : [];

    return jsonRes(200, { messages, users, servers, cloudFiles, events });
  }

  // =========================================================================
  // EDUCATIONAL-ONLY AI STUDY TUTOR (PERSISTENT THREADS + GEMINI-4-HYDROGEN)
  // =========================================================================
  if (pathname === '/api/edu-ai/threads' && method === 'GET') {
    const threads = db.eduAiThreads
      .filter((t) => t.userId === currentUser.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return jsonRes(200, { threads });
  }

  if (pathname === '/api/edu-ai/threads' && method === 'POST') {
    const subject = String(body.subject || 'General Study').trim().slice(0, 48);
    const level = String(body.level || 'High School / College').trim().slice(0, 48);
    const language = body.language === 'bn' ? 'bn' : 'en';
    const title = String(body.title || `${subject} Study Session`).trim().slice(0, 80);
    const now = new Date().toISOString();
    const thread: EduAiThreadRecord = {
      id: newId('edu'),
      userId: currentUser.id,
      title,
      subject,
      level,
      language,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    db.eduAiThreads.unshift(thread);
    await adapter.saveDb(db);
    return jsonRes(201, { thread });
  }

  const eduDelMatch = pathname.match(/^\/api\/edu-ai\/threads\/([^/]+)$/);
  if (eduDelMatch && method === 'DELETE') {
    const t = db.eduAiThreads.find((x) => x.id === eduDelMatch[1] && x.userId === currentUser.id);
    if (!t) return jsonRes(404, { error: 'Study session not found.' });
    db.eduAiThreads = db.eduAiThreads.filter((x) => x.id !== t.id);
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true });
  }

  const eduAskMatch = pathname.match(/^\/api\/edu-ai\/threads\/([^/]+)\/ask$/);
  if (eduAskMatch && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`eduai:${currentUser.id}`, 15, 60 * 1000);
    if (!rl.allowed) return jsonRes(429, { error: `Study AI cooldown active (${rl.retryAfterSec}s).` });
    const thread = db.eduAiThreads.find((x) => x.id === eduAskMatch[1] && x.userId === currentUser.id);
    if (!thread) return jsonRes(404, { error: 'Study session not found.' });

    const prompt = String(body.prompt || '').trim().slice(0, 2000);
    const mode = body.mode === 'steps' || body.mode === 'quiz' ? body.mode : 'explain';
    if (!prompt) return jsonRes(400, { error: 'Enter a study question or topic.' });

    if (typeof body.subject === 'string' && body.subject.trim()) thread.subject = body.subject.trim().slice(0, 48);
    if (typeof body.level === 'string' && body.level.trim()) thread.level = body.level.trim().slice(0, 48);
    if (body.language === 'bn' || body.language === 'en') thread.language = body.language;

    const historyContext = thread.messages
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
      .join('\n\n');

    const fullUserPrompt = `${historyContext ? `Recent conversation:\n${historyContext}\n\n` : ''}${buildEduAiPrompt({
      subject: thread.subject,
      level: thread.level,
      language: thread.language,
      mode,
      prompt,
    })}`;

    const answer = await adapter.generateAiText(EDU_AI_SYSTEM_PROMPT, fullUserPrompt);
    if (answer === null) {
      return jsonRes(503, {
        error: 'NEXORA Study Tutor is disabled until GEMINI_API_KEY is configured in server environment secrets.',
      });
    }

    const now = new Date().toISOString();
    const userMsg: EduAiMessage = {
      id: newId('em'),
      role: 'user',
      content: prompt,
      mode,
      createdAt: now,
    };
    const aiMsg: EduAiMessage = {
      id: newId('em'),
      role: 'assistant',
      content: answer.trim(),
      mode,
      createdAt: new Date().toISOString(),
    };
    thread.messages.push(userMsg, aiMsg);
    if (thread.messages.length === 2 && thread.title.endsWith('Study Session')) {
      thread.title = `${thread.subject}: ${prompt.slice(0, 42)}`;
    }
    thread.updatedAt = aiMsg.createdAt;
    await adapter.saveDb(db);
    return jsonRes(200, { thread, answer: aiMsg });
  }

  return null;
}
