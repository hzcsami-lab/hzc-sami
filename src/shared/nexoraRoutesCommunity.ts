import type {
  BkashPaymentOrder,
  ChannelCategoryRecord,
  ChannelPermission,
  ChannelRecord,
  ChannelType,
  CommunityEventRecord,
  CopyrightComplaintRecord,
  GiveawayRecord,
  MarketplaceItemRecord,
  OwnerServerSummary,
  PlatformRole,
  PremiumFeatureKey,
  PurchaseRecord,
  RefundRequestRecord,
  ServerBoostRecord,
  ServerCategory,
  ServerPermissionFlag,
  ServerRecord,
  ServerRoleRecord,
  ServerStatus,
  ServerVisibility,
  StoreCategoryId,
  StoreProductRecord,
  StoreSku,
  SupportTicketRecord,
} from '../types.ts';
import {
  buildModerationPrompt,
  buildAiUserPrompt,
  buildTranslatePrompt,
  NEXORA_AI_SYSTEM_PROMPT,
} from './aiPrompts.ts';
import {
  ALL_PREMIUM_FEATURES,
  computeEffectiveEntitlements,
  evaluateUserAchievements,
  findEffectiveStoreProduct,
  getBoostLevelFromCount,
  getEffectiveStoreCatalog,
  hasServerPermission,
  isNitroActive,
  isUsableGeminiKey,
  isVerifiedOwnerAccount,
  sanitizeHttpUrl,
  sanitizeSlug,
  SERVER_COLOR_LIST,
  toPublicUser,
  unlockAchievement,
  type DatabaseSchema,
  type StoredUser,
} from './nexoraCore.ts';
import { applyProductBenefitsToUser } from './nexoraRoutesExtended.ts';
import {
  appendAuditLog,
  appendSecurityLog,
  authenticateRequest,
  createUserNotification,
  generateInviteCode,
  GLOBAL_RATE_LIMITER,
  grantXpServerSide,
  jsonRes,
  newId,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';
import { BKASH_PERSONAL_NUMBER, LEGACY_PREMIUM_CATALOG } from './storeCatalog.ts';

function buildOwnerServerSummary(db: DatabaseSchema, srv: ServerRecord): OwnerServerSummary {
  const owner = db.users.find((u) => u.id === srv.ownerId);
  return {
    id: srv.id,
    name: srv.name,
    iconUrl: srv.iconUrl,
    bannerUrl: srv.bannerUrl ?? null,
    iconColor: srv.iconColor,
    slug: srv.slug ?? null,
    ownerId: srv.ownerId,
    ownerUsername: owner?.username || 'Unknown',
    visibility: srv.visibility,
    status: srv.status,
    memberCount: srv.memberIds.length,
    channelCount: db.channels.filter((c) => c.serverId === srv.id).length,
    boostCount: srv.boostCount || 0,
    boostLevel: srv.boostLevel || 0,
    verifiedBadge: Boolean(srv.verifiedBadge),
    createdAt: srv.createdAt,
  };
}

function grantStoreProductToUser(
  db: DatabaseSchema,
  user: StoredUser,
  product: StoreProductRecord,
  adapter: NexoraRuntimeAdapter
): void {
  applyProductBenefitsToUser(db, user, product, adapter);
}

function cryptoRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  let val = 0;
  do {
    globalThis.crypto.getRandomValues(arr);
    val = arr[0];
  } while (val >= limit);
  return val % maxExclusive;
}

export async function handleCommunityRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { method, pathname, query } = req;
  const db = adapter.getDb();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  if (pathname === '/api/apk/latest' || pathname.startsWith('/api/auth/password-reset/')) {
    return null;
  }

  const auth = await authenticateRequest(req, adapter);
  if (!auth) {
    return jsonRes(401, { error: 'Authentication required. Please sign in.' });
  }
  const currentUser = auth.user;
  const onlineIds = adapter.getOnlineUserIds();
  onlineIds.add(currentUser.id);
  const isOwner = isVerifiedOwnerAccount(db, currentUser);
  const isStaff = isOwner || currentUser.platformRole === 'moderator';

  // =========================================================================
  // OWNER STATUS, CLAIM, ELEVATION & GOVERNANCE
  // =========================================================================
  if (pathname === '/api/owner/status' && method === 'GET') {
    const envPasscodeConfigured = Boolean((adapter.getEnv('PLATFORM_OWNER_PASSCODE') || '').trim());
    return jsonRes(200, {
      platformRole: currentUser.platformRole,
      isVerifiedOwner: isOwner,
      canAccessDashboard: isOwner || currentUser.platformRole === 'moderator',
      canManageRoles: isOwner,
      canClaimFirstOwner: !db.ownerBootstrap && db.verifiedOwnerIds.length === 0 && !envPasscodeConfigured,
      envPasscodeConfigured,
    });
  }

  if (pathname === '/api/owner/claim' && method === 'POST') {
    const envPasscode = (adapter.getEnv('PLATFORM_OWNER_PASSCODE') || '').trim();
    if (envPasscode) {
      return jsonRes(403, { error: 'Platform Owner passcode is managed by environment secrets.' });
    }
    if (db.ownerBootstrap || db.verifiedOwnerIds.length > 0) {
      return jsonRes(409, { error: 'Platform Owner has already been initialized.' });
    }
    const passcode = String(body.passcode || '');
    if (passcode.length < 8 || passcode.length > 128) {
      return jsonRes(400, { error: 'Owner passcode must be 8–128 characters.' });
    }
    const { hash, salt } = await adapter.hashPassword(passcode);
    db.ownerBootstrap = {
      passcodeHash: hash,
      passcodeSalt: salt,
      claimedByUserId: currentUser.id,
      claimedAt: new Date().toISOString(),
    };
    currentUser.platformRole = 'platform_owner';
    if (!db.verifiedOwnerIds.includes(currentUser.id)) db.verifiedOwnerIds.push(currentUser.id);
    ALL_PREMIUM_FEATURES.forEach((f) => {
      if (!currentUser.entitlements.includes(f)) currentUser.entitlements.push(f);
    });
    appendAuditLog(db, currentUser, 'owner.bootstrap_claimed', 'security', currentUser.id, currentUser.username, 'Initialized Platform Owner governance.');
    await adapter.saveDb(db);
    const pub = toPublicUser(db, currentUser, onlineIds);
    adapter.broadcastToAll({ type: 'user:updated', user: pub });
    return jsonRes(200, { user: pub });
  }

  if (pathname === '/api/owner/elevate' && method === 'POST') {
    const passcode = String(body.passcode || '');
    if (!passcode) return jsonRes(400, { error: 'Passcode is required.' });
    const envPasscode = (adapter.getEnv('PLATFORM_OWNER_PASSCODE') || '').trim();
    let matched = false;
    if (envPasscode) {
      matched = passcode === envPasscode;
    } else if (db.ownerBootstrap) {
      matched = await adapter.verifyPassword(passcode, db.ownerBootstrap.passcodeHash, db.ownerBootstrap.passcodeSalt);
    }
    if (!matched) {
      appendAuditLog(db, currentUser, 'owner.elevation_denied', 'security', currentUser.id, currentUser.username, 'Invalid owner passcode attempt.');
      appendSecurityLog(db, 'owner.elevation_denied', 'warning', `Invalid owner passcode attempt by ${currentUser.username}`, currentUser, req.ip);
      await adapter.saveDb(db);
      return jsonRes(403, { error: 'Invalid Platform Owner passcode.' });
    }
    currentUser.platformRole = 'platform_owner';
    if (!db.verifiedOwnerIds.includes(currentUser.id)) db.verifiedOwnerIds.push(currentUser.id);
    ALL_PREMIUM_FEATURES.forEach((f) => {
      if (!currentUser.entitlements.includes(f)) currentUser.entitlements.push(f);
    });
    appendAuditLog(db, currentUser, 'owner.elevated', 'security', currentUser.id, currentUser.username, 'Verified Platform Owner access.');
    await adapter.saveDb(db);
    const pub = toPublicUser(db, currentUser, onlineIds);
    adapter.broadcastToAll({ type: 'user:updated', user: pub });
    return jsonRes(200, { user: pub });
  }

  if (pathname === '/api/owner/servers' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const vis = query.get('visibility') || 'all';
    const st = query.get('status') || 'all';
    const q = (query.get('q') || '').trim().toLowerCase();
    const list = db.servers
      .map((s) => buildOwnerServerSummary(db, s))
      .filter((s) => {
        if (vis !== 'all' && s.visibility !== vis) return false;
        if (st !== 'all' && s.status !== st) return false;
        if (q && !s.name.toLowerCase().includes(q) && !s.ownerUsername.toLowerCase().includes(q)) return false;
        return true;
      });
    return jsonRes(200, { servers: list });
  }

  const ownerSrvPatch = pathname.match(/^\/api\/owner\/servers\/([^/]+)$/);
  if (ownerSrvPatch && method === 'PATCH') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const srv = db.servers.find((s) => s.id === ownerSrvPatch[1]);
    if (!srv) return jsonRes(404, { error: 'Server not found.' });
    if (typeof body.status === 'string' && ['active', 'suspended', 'archived'].includes(body.status)) {
      srv.status = body.status as ServerStatus;
      appendAuditLog(db, currentUser, 'server.status_changed', 'server', srv.id, srv.name, `Status changed to ${srv.status}`);
    }
    if (typeof body.visibility === 'string' && ['public', 'private'].includes(body.visibility)) {
      srv.visibility = body.visibility as ServerVisibility;
      appendAuditLog(db, currentUser, 'server.visibility_changed', 'server', srv.id, srv.name, `Visibility changed to ${srv.visibility}`);
    }
    if (typeof body.verifiedBadge === 'boolean') {
      srv.verifiedBadge = body.verifiedBadge;
      srv.verificationLevel = body.verifiedBadge ? 'verified' : 'none';
      appendAuditLog(db, currentUser, 'server.verified_updated', 'server', srv.id, srv.name, `Verified badge set to ${body.verifiedBadge}`);
    }
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
    return jsonRes(200, { server: buildOwnerServerSummary(db, srv) });
  }

  if (pathname === '/api/owner/users' && method === 'GET') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    return jsonRes(200, { users: db.users.map((u) => toPublicUser(db, u, onlineIds)) });
  }

  const ownerRolePatch = pathname.match(/^\/api\/owner\/users\/([^/]+)\/role$/);
  if (ownerRolePatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const target = db.users.find((u) => u.id === ownerRolePatch[1]);
    if (!target) return jsonRes(404, { error: 'User not found.' });
    const nextRole = body.platformRole as PlatformRole;
    if (!['member', 'moderator', 'platform_owner'].includes(nextRole)) {
      return jsonRes(400, { error: 'Invalid platform role.' });
    }
    if (target.id === currentUser.id && nextRole !== 'platform_owner') {
      return jsonRes(400, { error: 'You cannot demote your own Platform Owner account.' });
    }
    target.platformRole = nextRole;
    if (nextRole === 'platform_owner') {
      if (!db.verifiedOwnerIds.includes(target.id)) db.verifiedOwnerIds.push(target.id);
    } else {
      db.verifiedOwnerIds = db.verifiedOwnerIds.filter((id) => id !== target.id);
    }
    appendAuditLog(db, currentUser, 'role.updated', 'user', target.id, target.username, `Assigned platformRole=${nextRole}`);
    await adapter.saveDb(db);
    const pub = toPublicUser(db, target, onlineIds);
    adapter.broadcastToAll({ type: 'user:updated', user: pub });
    return jsonRes(200, { user: pub });
  }

  const ownerBanPost = pathname.match(/^\/api\/owner\/users\/([^/]+)\/ban$/);
  if (ownerBanPost && method === 'POST') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const target = db.users.find((u) => u.id === ownerBanPost[1]);
    if (!target) return jsonRes(404, { error: 'User not found.' });
    if (isVerifiedOwnerAccount(db, target)) {
      return jsonRes(403, { error: 'Cannot suspend or ban a verified Platform Owner.' });
    }
    const action = String(body.action || 'suspend');
    const reason = String(body.reason || 'Policy violation').slice(0, 200);
    if (action === 'ban') {
      target.isBanned = true;
      target.bannedReason = reason;
      db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    } else if (action === 'unban') {
      target.isBanned = false;
      target.isSuspended = false;
      target.bannedReason = null;
      target.suspendedReason = null;
    } else if (action === 'suspend') {
      target.isSuspended = true;
      target.suspendedReason = reason;
    } else if (action === 'unsuspend') {
      target.isSuspended = false;
      target.suspendedReason = null;
    }
    appendAuditLog(db, currentUser, `user.${action}`, 'user', target.id, target.username, reason);
    appendSecurityLog(db, `moderation.user_${action}`, 'warning', `${currentUser.username} executed ${action} on ${target.username}: ${reason}`, currentUser, req.ip);
    await adapter.saveDb(db);
    const pub = toPublicUser(db, target, onlineIds);
    adapter.broadcastToAll({ type: 'user:updated', user: pub });
    return jsonRes(200, { user: pub });
  }

  if (pathname === '/api/owner/audit-logs' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const action = query.get('action') || '';
    const q = (query.get('q') || '').trim().toLowerCase();
    const logs = db.auditLogs.filter((l) => {
      if (action && l.action !== action) return false;
      if (
        q &&
        !l.actorUsername.toLowerCase().includes(q) &&
        !l.targetLabel.toLowerCase().includes(q) &&
        !l.details.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return jsonRes(200, { logs });
  }

  if (pathname === '/api/owner/security' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const analytics = {
      totalUsers: db.users.length,
      onlineUsers: onlineIds.size,
      totalServers: db.servers.length,
      totalMessages: db.messages.length,
      pendingBkashOrders: db.bkashOrders.filter((o) => o.status === 'PENDING').length,
      openSupportTickets: db.supportTickets.filter((t) => t.status === 'OPEN' || t.status === 'PENDING').length,
      openReports: db.userReports.filter((r) => r.status === 'OPEN').length,
      activeNitroUsers: db.users.filter((u) => isNitroActive(u)).length,
      totalServerBoosts: db.servers.reduce((acc, s) => acc + (s.boostCount || 0), 0),
    };
    return jsonRes(200, {
      analytics,
      securityLogs: db.securityLogs.slice(0, 120),
      loginHistory: db.loginHistory.slice(0, 120),
      reports: db.userReports.slice(0, 100),
    });
  }

  const ownerReportPost = pathname.match(/^\/api\/owner\/reports\/([^/]+)$/);
  if (ownerReportPost && method === 'POST') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const rep = db.userReports.find((r) => r.id === ownerReportPost[1]);
    if (!rep) return jsonRes(404, { error: 'Report not found.' });
    const status = body.status === 'DISMISSED' ? 'DISMISSED' : 'RESOLVED';
    rep.status = status;
    rep.resolvedBy = currentUser.username;
    appendAuditLog(db, currentUser, 'moderation.report_closed', 'security', rep.id, rep.targetLabel, `Marked ${status}`);
    await adapter.saveDb(db);
    return jsonRes(200, { report: rep });
  }

  // =========================================================================
  // STORE (520+ DECORATIONS + PLANS), EQUIP, UNEQUIP, OWNER CRUD & STRIPE
  // =========================================================================
  if (pathname === '/api/store/catalog' && method === 'GET') {
    const purchases = db.purchases.filter((p) => p.userId === currentUser.id);
    const bkashOrders = db.bkashOrders.filter((o) => o.userId === currentUser.id);
    const allProducts = getEffectiveStoreCatalog(db);
    return jsonRes(200, {
      catalog: LEGACY_PREMIUM_CATALOG,
      products: allProducts.filter((p) => p.active || isOwner),
      ranks: db.ranks,
      stripeConfigured: Boolean((adapter.getEnv('STRIPE_SECRET_KEY') || '').trim()),
      bkashNumber: BKASH_PERSONAL_NUMBER,
      balanceBdt: currentUser.balanceBdt || 0,
      entitlements: computeEffectiveEntitlements(db, currentUser),
      isVerifiedOwner: isOwner,
      purchases,
      bkashOrders,
    });
  }

  if (pathname === '/api/store/items' && method === 'GET') {
    const allProducts = getEffectiveStoreCatalog(db);
    return jsonRes(200, {
      products: allProducts.filter((p) => p.active || isOwner),
      bkashNumber: BKASH_PERSONAL_NUMBER,
      ownedStoreItemIds: currentUser.ownedStoreItemIds || [],
      isVerifiedOwner: isOwner,
    });
  }

  if (pathname === '/api/store/claim-free' && method === 'POST') {
    const productId = String(body.productId || '');
    const product = findEffectiveStoreProduct(db, productId);
    if (!product || (!product.active && !isOwner)) {
      return jsonRes(404, { error: 'Store item not found.' });
    }
    const isRepeatable = product.category === 'boost_packs' || product.category === 'nitro_plans';
    if (!isRepeatable && (currentUser.ownedStoreItemIds || []).includes(product.id)) {
      return jsonRes(409, { error: 'You already own this item. Equip it from your Inventory!' });
    }
    if (!product.isFree && product.priceBdt > 0 && !isOwner) {
      return jsonRes(403, { error: 'Paid store items require bKash or NEXORA Balance payment.' });
    }
    if (product.isLimited && typeof product.stock === 'number' && product.stock <= 0 && !isOwner) {
      return jsonRes(409, { error: 'This limited-edition item is sold out.' });
    }
    grantStoreProductToUser(db, currentUser, product, adapter);
    await adapter.saveDb(db);
    return jsonRes(200, { user: toPublicUser(db, currentUser, onlineIds, true), product });
  }

  if (pathname === '/api/store/equip' && method === 'POST') {
    const productId = String(body.productId || '');
    const product = findEffectiveStoreProduct(db, productId);
    if (!product || (!product.active && !isOwner)) {
      return jsonRes(404, { error: 'Item not found.' });
    }
    const owned =
      isOwner ||
      product.isFree ||
      isNitroActive(currentUser) ||
      (currentUser.ownedStoreItemIds || []).includes(product.id);
    if (!owned) {
      return jsonRes(403, { error: 'Unlock or purchase this decoration before equipping.' });
    }
    if (!currentUser.equippedItems) {
      currentUser.equippedItems = {
        nameEffect: currentUser.nameEffect ?? 'none',
        badgeIds: [],
        emojiPackIds: ['prod_emoji_cyber'],
        stickerPackIds: ['prod_sticker_starter'],
      };
    }
    if (product.category === 'avatar_frames') {
      currentUser.equippedItems.avatarFrameId = product.id;
      currentUser.avatarDecoration = product.grantDecoration || product.id;
    } else if (product.category === 'animated_frames') {
      currentUser.equippedItems.animatedDecorationId = product.id;
      currentUser.avatarDecoration = product.grantDecoration || product.id;
    } else if (product.grantDecoration) {
      currentUser.avatarDecoration = product.grantDecoration;
      currentUser.equippedItems.avatarFrameId = product.id;
    }
    if (product.category === 'profile_banners' || product.category === 'animated_banners') {
      currentUser.equippedItems.bannerItemId = product.id;
      if (product.imageUrl) {
        currentUser.bannerUrl = product.imageUrl;
      }
    }
    if (product.category === 'profile_effects') {
      currentUser.equippedItems.profileEffectId = product.id;
    }
    if (product.category === 'name_effects' || product.grantNameEffect) {
      const fx = product.grantNameEffect || product.id;
      currentUser.nameEffect = fx;
      currentUser.equippedItems.nameEffect = fx;
      currentUser.equippedItems.usernameEffectId = product.id;
    }
    if (product.category === 'name_colors') {
      currentUser.equippedItems.nameColorId = product.id;
    }
    if (product.category === 'profile_backgrounds') {
      currentUser.equippedItems.profileBackgroundId = product.id;
      if (product.imageUrl) {
        currentUser.profileBgUrl = product.imageUrl;
      }
    }
    if (product.category === 'chat_themes' || product.grantChatTheme) {
      const ct = product.grantChatTheme || product.id;
      currentUser.chatTheme = ct;
      currentUser.equippedItems.chatThemeId = product.id;
    }
    if (product.category === 'seasonal_decorations') {
      currentUser.equippedItems.seasonalItemId = product.id;
    }
    if (product.grantTheme) {
      currentUser.profileTheme = product.grantTheme;
      currentUser.equippedItems.themeItemId = product.id;
    }
    if (product.category === 'custom_badges') {
      if (!currentUser.badges.includes(product.previewValue)) {
        currentUser.badges.push(product.previewValue);
      }
      if (!Array.isArray(currentUser.equippedItems.badgeIds)) currentUser.equippedItems.badgeIds = [];
      if (!currentUser.equippedItems.badgeIds.includes(product.id)) {
        currentUser.equippedItems.badgeIds = [...currentUser.equippedItems.badgeIds, product.id].slice(-6);
      }
    }
    if (product.category === 'emoji_packs' && !currentUser.equippedItems.emojiPackIds.includes(product.id)) {
      currentUser.equippedItems.emojiPackIds.push(product.id);
    }
    if (product.category === 'sticker_packs' && !currentUser.equippedItems.stickerPackIds.includes(product.id)) {
      currentUser.equippedItems.stickerPackIds.push(product.id);
    }
    await adapter.saveDb(db);
    const pub = toPublicUser(db, currentUser, onlineIds, true);
    adapter.broadcastToAll({ type: 'user:updated', user: toPublicUser(db, currentUser, onlineIds, false) });
    return jsonRes(200, { user: pub });
  }

  if (pathname === '/api/store/unequip' && method === 'POST') {
    const slot = String(body.slot || '');
    const productId = typeof body.productId === 'string' ? body.productId : '';
    if (!currentUser.equippedItems) {
      currentUser.equippedItems = {
        nameEffect: currentUser.nameEffect ?? 'none',
        badgeIds: [],
        emojiPackIds: ['prod_emoji_cyber'],
        stickerPackIds: ['prod_sticker_starter'],
      };
    }

    const eq = currentUser.equippedItems;
    if (slot === 'avatarFrameId' || (productId && eq.avatarFrameId === productId)) {
      eq.avatarFrameId = null;
      currentUser.avatarDecoration = eq.animatedDecorationId || 'none';
    }
    if (slot === 'animatedDecorationId' || (productId && eq.animatedDecorationId === productId)) {
      eq.animatedDecorationId = null;
      currentUser.avatarDecoration = eq.avatarFrameId || 'none';
    }
    if (slot === 'bannerItemId' || (productId && eq.bannerItemId === productId)) {
      const oldBannerItem = findEffectiveStoreProduct(db, eq.bannerItemId);
      eq.bannerItemId = null;
      if (oldBannerItem?.imageUrl && currentUser.bannerUrl === oldBannerItem.imageUrl) {
        currentUser.bannerUrl = null;
      }
    }
    if (slot === 'profileEffectId' || (productId && eq.profileEffectId === productId)) {
      eq.profileEffectId = null;
    }
    if (slot === 'usernameEffectId' || (productId && eq.usernameEffectId === productId)) {
      eq.usernameEffectId = null;
      eq.nameEffect = 'none';
      currentUser.nameEffect = 'none';
    }
    if (slot === 'nameColorId' || (productId && eq.nameColorId === productId)) {
      eq.nameColorId = null;
    }
    if (slot === 'profileBackgroundId' || (productId && eq.profileBackgroundId === productId)) {
      const oldBgItem = findEffectiveStoreProduct(db, eq.profileBackgroundId);
      eq.profileBackgroundId = null;
      if (oldBgItem?.imageUrl && currentUser.profileBgUrl === oldBgItem.imageUrl) {
        currentUser.profileBgUrl = null;
      }
    }
    if (slot === 'chatThemeId' || (productId && eq.chatThemeId === productId)) {
      eq.chatThemeId = null;
      currentUser.chatTheme = 'obsidian';
    }
    if (slot === 'seasonalItemId' || (productId && eq.seasonalItemId === productId)) {
      eq.seasonalItemId = null;
    }
    if (slot === 'themeItemId' || (productId && eq.themeItemId === productId)) {
      eq.themeItemId = null;
      currentUser.profileTheme = 'default';
    }
    if (slot === 'badge' || slot === 'badgeIds' || (productId && (eq.badgeIds || []).includes(productId))) {
      if (productId) {
        eq.badgeIds = (eq.badgeIds || []).filter((id) => id !== productId);
        const prod = findEffectiveStoreProduct(db, productId);
        if (prod) {
          currentUser.badges = (currentUser.badges || []).filter((b) => b !== prod.previewValue);
        }
      } else {
        eq.badgeIds = [];
        currentUser.badges = [];
      }
    }

    await adapter.saveDb(db);
    const pub = toPublicUser(db, currentUser, onlineIds, true);
    adapter.broadcastToAll({ type: 'user:updated', user: toPublicUser(db, currentUser, onlineIds, false) });
    return jsonRes(200, { user: pub });
  }

  // Owner Store Product CRUD (supports both custom products and overrides on built-in 520+ decorations)
  if (pathname === '/api/owner/store/items' && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const title = String(body.title || '').trim().slice(0, 64);
    const description = String(body.description || '').trim().slice(0, 240);
    const category = (body.category as StoreCategoryId) || 'avatar_frames';
    const isFreeFlag = body.isFree === true;
    const priceBdt = isFreeFlag ? 0 : Math.max(0, Math.round(Number(body.priceBdt) || 0));
    const safeImageUrl = sanitizeHttpUrl(typeof body.imageUrl === 'string' ? body.imageUrl : null, true);
    if (!title) return jsonRes(400, { error: 'Decoration title is required.' });

    const previewMap: Partial<Record<StoreCategoryId, StoreProductRecord['previewType']>> = {
      avatar_frames: 'frame',
      animated_frames: 'animated_frame',
      profile_banners: 'banner',
      animated_banners: 'banner',
      profile_effects: 'profile_effect',
      name_effects: 'name_effect',
      name_colors: 'name_color',
      profile_backgrounds: 'profile_background',
      custom_badges: 'badge',
      chat_themes: 'chat_theme',
      seasonal_decorations: 'seasonal',
      profile_themes: 'theme',
      emoji_packs: 'pack',
      sticker_packs: 'pack',
    };

    const id = newId('dec_custom');
    const primary = typeof body.primary === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.primary) ? body.primary : '#6D5DF6';
    const secondary = typeof body.secondary === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.secondary) ? body.secondary : '#22D3EE';
    const accent = typeof body.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accent) ? body.accent : '#C084FC';

    const prod: StoreProductRecord = {
      id,
      category,
      title,
      description: description || 'Custom Owner-created NEXORA decoration.',
      priceBdt,
      isFree: priceBdt === 0,
      isLimited: Boolean(body.isLimited),
      limitedUntil: typeof body.limitedUntil === 'string' && body.limitedUntil.trim() ? body.limitedUntil.trim().slice(0, 40) : null,
      stock: typeof body.stock === 'number' && body.stock >= 0 ? Math.round(body.stock) : null,
      active: body.active !== false,
      animated: Boolean(body.animated || category === 'animated_frames' || category === 'profile_effects' || category === 'name_effects'),
      rarity: (body.rarity as StoreProductRecord['rarity']) || (priceBdt === 0 ? 'free' : 'epic'),
      collection: typeof body.collection === 'string' && body.collection.trim() ? body.collection.trim().slice(0, 48) : 'Owner Edition',
      popularity: 1200,
      imageUrl: safeImageUrl,
      renderConfig: {
        motif: typeof body.motif === 'string' && body.motif.trim() ? body.motif.trim().slice(0, 32) : 'zenith-ring',
        primary,
        secondary,
        accent,
        animation: Boolean(body.animated) ? 'pulse' : 'none',
        season: typeof body.season === 'string' ? body.season.trim().slice(0, 24) : undefined,
      },
      previewType: (body.previewType as StoreProductRecord['previewType']) || previewMap[category] || 'frame',
      previewValue: String(body.previewValue || id),
      grantFeature:
        category === 'avatar_frames' || category === 'animated_frames'
          ? 'profile_decoration'
          : category === 'profile_banners' || category === 'animated_banners'
          ? 'profile_banner'
          : undefined,
      createdAt: new Date().toISOString(),
    };
    db.storeProducts.unshift(prod);
    appendAuditLog(db, currentUser, 'store.product_created', 'store', prod.id, prod.title, `Category=${prod.category}, BDT ${prod.priceBdt}`);
    await adapter.saveDb(db);
    return jsonRes(201, { product: prod });
  }

  const ownerProdPatch = pathname.match(/^\/api\/owner\/store\/items\/([^/]+)$/);
  if (ownerProdPatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const itemId = ownerProdPatch[1];
    const existing = findEffectiveStoreProduct(db, itemId);
    if (!existing) return jsonRes(404, { error: 'Store product not found.' });

    const patch: Partial<StoreProductRecord> = {};
    if (typeof body.isFree === 'boolean') {
      patch.isFree = body.isFree;
      if (body.isFree) patch.priceBdt = 0;
    }
    if (typeof body.priceBdt === 'number') {
      patch.priceBdt = Math.max(0, Math.round(body.priceBdt));
      patch.isFree = patch.priceBdt === 0;
    }
    if (typeof body.active === 'boolean') patch.active = body.active;
    if (typeof body.animated === 'boolean') patch.animated = body.animated;
    if (typeof body.isLimited === 'boolean') patch.isLimited = body.isLimited;
    if (body.limitedUntil !== undefined) {
      patch.limitedUntil = typeof body.limitedUntil === 'string' && body.limitedUntil.trim() ? body.limitedUntil.trim().slice(0, 40) : null;
    }
    if (body.stock !== undefined) {
      patch.stock = body.stock === null || body.stock === '' ? null : Math.max(0, Math.round(Number(body.stock)));
    }
    if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim().slice(0, 64);
    if (typeof body.description === 'string') patch.description = body.description.trim().slice(0, 240);
    if (typeof body.rarity === 'string') patch.rarity = body.rarity as StoreProductRecord['rarity'];
    if (typeof body.collection === 'string') patch.collection = body.collection.trim().slice(0, 48);
    if (typeof body.category === 'string') patch.category = body.category as StoreCategoryId;
    if (body.imageUrl !== undefined) {
      patch.imageUrl = body.imageUrl === null || body.imageUrl === '' ? null : sanitizeHttpUrl(String(body.imageUrl), true);
    }

    const dbProd = db.storeProducts.find((p) => p.id === itemId);
    if (dbProd) {
      Object.assign(dbProd, patch);
    } else {
      if (!db.storeCatalogOverrides) db.storeCatalogOverrides = {};
      db.storeCatalogOverrides[itemId] = {
        ...(db.storeCatalogOverrides[itemId] || {}),
        ...patch,
      };
    }
    const updated = findEffectiveStoreProduct(db, itemId) || { ...existing, ...patch };
    appendAuditLog(db, currentUser, 'store.product_updated', 'store', updated.id, updated.title, `BDT ${updated.priceBdt}, active=${updated.active}`);
    await adapter.saveDb(db);
    return jsonRes(200, { product: updated });
  }

  if (ownerProdPatch && method === 'DELETE') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const itemId = ownerProdPatch[1];
    const existing = findEffectiveStoreProduct(db, itemId);
    if (!existing) return jsonRes(404, { error: 'Store product not found.' });

    db.storeProducts = db.storeProducts.filter((p) => p.id !== itemId);
    if (!db.storeCatalogDeletedIds) db.storeCatalogDeletedIds = [];
    if (!db.storeCatalogDeletedIds.includes(itemId)) {
      db.storeCatalogDeletedIds.push(itemId);
    }
    if (db.storeCatalogOverrides && db.storeCatalogOverrides[itemId]) {
      delete db.storeCatalogOverrides[itemId];
    }
    appendAuditLog(db, currentUser, 'store.product_deleted', 'store', itemId, existing.title, `Removed from store catalog`);
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true, id: itemId });
  }

  // Legacy Stripe Checkout compatibility
  if (pathname === '/api/store/checkout' && method === 'POST') {
    const stripeKey = (adapter.getEnv('STRIPE_SECRET_KEY') || '').trim();
    if (!stripeKey) {
      return jsonRes(503, {
        error: 'Stripe card checkout is not configured. Use bKash Personal (01320355950) checkout in the NEXORA Store.',
      });
    }
    const sku = String(body.sku || '') as StoreSku;
    const item = LEGACY_PREMIUM_CATALOG.find((c) => c.sku === sku);
    if (!item) return jsonRes(400, { error: 'Invalid SKU.' });
    const origin = (adapter.getEnv('APP_URL') || 'http://localhost:3000').replace(/\/+$/, '');
    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', `${origin}/?checkout_session_id={CHECKOUT_SESSION_ID}`);
    params.set('cancel_url', `${origin}/?checkout_cancelled=1`);
    params.set('line_items[0][price_data][currency]', 'usd');
    params.set('line_items[0][price_data][unit_amount]', String(item.priceCents));
    params.set('line_items[0][price_data][product_data][name]', item.title);
    params.set('line_items[0][quantity]', '1');
    params.set('metadata[userId]', currentUser.id);
    params.set('metadata[sku]', sku);
    const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const session = (await resp.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!resp.ok || !session.id || !session.url) {
      return jsonRes(502, { error: session.error?.message || 'Stripe checkout session creation failed.' });
    }
    return jsonRes(200, { checkoutUrl: session.url, sessionId: session.id });
  }

  if (pathname === '/api/store/verify-session' && method === 'POST') {
    const stripeKey = (adapter.getEnv('STRIPE_SECRET_KEY') || '').trim();
    if (!stripeKey) return jsonRes(503, { error: 'Stripe is not configured.' });
    const sessionId = String(body.sessionId || '').trim();
    const resp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${stripeKey}` },
    });
    const session = (await resp.json()) as {
      id?: string;
      payment_status?: string;
      amount_total?: number;
      currency?: string;
      metadata?: { userId?: string; sku?: StoreSku };
    };
    if (!resp.ok || session.payment_status !== 'paid' || session.metadata?.userId !== currentUser.id) {
      return jsonRes(402, { error: 'Stripe payment could not be verified as paid.' });
    }
    const sku = (session.metadata?.sku || 'premium_bundle') as StoreSku;
    const item = LEGACY_PREMIUM_CATALOG.find((c) => c.sku === sku) || LEGACY_PREMIUM_CATALOG[0];
    let purchase = db.purchases.find((p) => p.paymentSessionId === sessionId);
    if (!purchase) {
      purchase = {
        id: newId('pur'),
        userId: currentUser.id,
        sku,
        grants: item.grants,
        amountCents: session.amount_total || item.priceCents,
        currency: (session.currency || 'usd').toUpperCase(),
        paymentProvider: 'stripe',
        paymentSessionId: sessionId,
        status: 'verified',
        createdAt: new Date().toISOString(),
      };
      db.purchases.push(purchase);
      item.grants.forEach((g: PremiumFeatureKey) => {
        if (!currentUser.entitlements.includes(g)) currentUser.entitlements.push(g);
      });
      await adapter.saveDb(db);
    }
    return jsonRes(200, { user: toPublicUser(db, currentUser, onlineIds), purchase });
  }

  // =========================================================================
  // PHASE 7: BANGLADESH bKash (01320355950) PAYMENTS, WALLET & REFUNDS
  // =========================================================================
  if (pathname === '/api/payments/bkash/orders' && method === 'POST') {
    const itemType = (body.itemType as BkashPaymentOrder['itemType']) || 'store_product';
    const itemId = String(body.itemId || '').trim();
    const senderNumber = String(body.senderNumber || '').replace(/\s+/g, '').trim();
    const trxId = String(body.trxId || '').trim().toUpperCase();
    const notes = String(body.notes || '').trim().slice(0, 200);

    if (!/^(\+?88)?01[3-9]\d{8}$/.test(senderNumber)) {
      return jsonRes(400, { error: 'Enter a valid Bangladesh bKash mobile number (e.g., 01XXXXXXXXX).' });
    }
    if (!/^[A-Z0-9]{8,14}$/.test(trxId)) {
      return jsonRes(400, { error: 'Enter a valid bKash Transaction ID (TrxID, 8–14 alphanumeric characters).' });
    }
    if (db.bkashOrders.some((o) => o.trxId === trxId && o.status !== 'REJECTED') ||
        db.balanceDeposits.some((d) => d.trxId === trxId && d.status !== 'REJECTED') ||
        (db.topupOrders || []).some((t) => (t.trxId || '').toUpperCase() === trxId && t.status !== 'REJECTED')) {
      return jsonRes(409, { error: 'This bKash Transaction ID has already been submitted.' });
    }

    let itemTitle = '';
    let amountBdt = 0;

    if (itemType === 'marketplace_item') {
      const mkt = db.marketplaceItems.find((m) => m.id === itemId && m.status === 'APPROVED');
      if (!mkt) return jsonRes(404, { error: 'Marketplace item not found.' });
      itemTitle = mkt.title;
      amountBdt = mkt.priceBdt;
    } else if (itemType === 'rank') {
      const rank = db.ranks.find((r) => r.id === itemId && r.active && r.purchasable);
      if (!rank) return jsonRes(404, { error: 'Purchasable rank not found.' });
      itemTitle = `${rank.name} Rank`;
      amountBdt = rank.priceBdt;
    } else {
      const prod = findEffectiveStoreProduct(db, itemId);
      if (!prod || !prod.active) return jsonRes(404, { error: 'Store product not found.' });
      const isRepeatable = prod.category === 'boost_packs' || prod.category === 'nitro_plans';
      if (!isRepeatable && (currentUser.ownedStoreItemIds || []).includes(prod.id)) {
        return jsonRes(409, { error: 'You already own this item. Equip it from your Inventory!' });
      }
      if (prod.isLimited && typeof prod.stock === 'number' && prod.stock <= 0) {
        return jsonRes(409, { error: 'This limited item is out of stock.' });
      }
      itemTitle = prod.title;
      amountBdt = prod.priceBdt;
    }

    if (amountBdt <= 0) {
      return jsonRes(400, { error: 'Free items do not require bKash payment — claim them directly.' });
    }

    const orderRef = `NXB-${Math.floor(100000 + cryptoRandomInt(900000))}`;
    const order: BkashPaymentOrder = {
      id: newId('bko'),
      orderRef,
      userId: currentUser.id,
      username: currentUser.username,
      itemType,
      itemId,
      itemTitle,
      amountBdt,
      bkashReceiverNumber: BKASH_PERSONAL_NUMBER,
      senderNumber,
      trxId,
      notes: notes || undefined,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    db.bkashOrders.unshift(order);
    db.walletTransactions.unshift({
      id: newId('wtx'),
      userId: currentUser.id,
      kind: itemType === 'nitro' ? 'nitro' : itemType === 'server_boost' ? 'boost' : itemType === 'rank' ? 'rank' : 'purchase',
      title: `bKash: ${itemTitle}`,
      amountBdt,
      reference: `${orderRef} · TrxID ${trxId}`,
      status: 'PENDING',
      createdAt: order.createdAt,
    });
    appendSecurityLog(db, 'payment.bkash_submitted', 'info', `${currentUser.username} submitted bKash TrxID ${trxId} (৳${amountBdt}) for ${itemTitle}`, currentUser, req.ip);
    await adapter.saveDb(db);
    return jsonRes(201, { order });
  }

  if (pathname === '/api/wallet' && method === 'GET') {
    return jsonRes(200, {
      bkashNumber: BKASH_PERSONAL_NUMBER,
      balanceBdt: currentUser.balanceBdt || 0,
      totalCreditedBdt: currentUser.totalCreditedBdt || 0,
      totalSpentBdt: currentUser.totalSpentBdt || 0,
      orders: db.bkashOrders.filter((o) => o.userId === currentUser.id),
      deposits: db.balanceDeposits.filter((d) => d.userId === currentUser.id),
      transactions: db.walletTransactions.filter((t) => t.userId === currentUser.id),
      refunds: db.refundRequests.filter((r) => r.userId === currentUser.id),
      nitroTier: isOwner ? 'yearly' : isNitroActive(currentUser) ? currentUser.nitroTier : 'none',
      nitroExpiresAt: currentUser.nitroExpiresAt,
      boostCredits: currentUser.boostCredits || 0,
    });
  }

  if (pathname === '/api/wallet/refunds' && method === 'POST') {
    const orderId = String(body.orderId || '');
    const reason = String(body.reason || '').trim().slice(0, 300);
    const order = db.bkashOrders.find((o) => o.id === orderId && o.userId === currentUser.id);
    if (!order) return jsonRes(404, { error: 'Payment order not found.' });
    if (reason.length < 5) return jsonRes(400, { error: 'Provide a clear reason for the refund request.' });
    if (db.refundRequests.some((r) => r.orderId === order.id && r.status === 'PENDING')) {
      return jsonRes(409, { error: 'A refund request is already pending for this order.' });
    }
    const now = new Date().toISOString();
    const refReq: RefundRequestRecord = {
      id: newId('ref'),
      userId: currentUser.id,
      username: currentUser.username,
      orderId: order.id,
      orderRef: order.orderRef,
      amountBdt: order.amountBdt,
      reason,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };
    db.refundRequests.unshift(refReq);
    await adapter.saveDb(db);
    return jsonRes(201, { refund: refReq });
  }

  if (pathname === '/api/owner/payments' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    return jsonRes(200, {
      orders: db.bkashOrders,
      refunds: db.refundRequests,
    });
  }

  const approvePayMatch = pathname.match(/^\/api\/owner\/payments\/([^/]+)\/approve$/);
  if (approvePayMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Only Verified Platform Owner can approve bKash payments.' });
    const order = db.bkashOrders.find((o) => o.id === approvePayMatch[1]);
    if (!order) return jsonRes(404, { error: 'Order not found.' });
    if (order.status === 'APPROVED') return jsonRes(200, { order });

    const buyer = db.users.find((u) => u.id === order.userId);
    if (!buyer) return jsonRes(404, { error: 'Buyer account not found.' });

    order.status = 'APPROVED';
    order.reviewedBy = currentUser.username;
    order.reviewedAt = new Date().toISOString();

    if (order.itemType === 'marketplace_item') {
      const mkt = db.marketplaceItems.find((m) => m.id === order.itemId);
      if (mkt) {
        mkt.salesCount += 1;
        mkt.downloads += 1;
      }
      if (!buyer.ownedStoreItemIds.includes(order.itemId)) {
        buyer.ownedStoreItemIds.push(order.itemId);
      }
    } else if (order.itemType === 'rank') {
      const prod = getEffectiveStoreCatalog(db).find(
        (p) => p.grantRankId === order.itemId || p.id === order.itemId
      );
      if (prod) {
        grantStoreProductToUser(db, buyer, prod, adapter);
      }
    } else {
      const prod = findEffectiveStoreProduct(db, order.itemId);
      if (prod) grantStoreProductToUser(db, buyer, prod, adapter);
    }

    const wtx = db.walletTransactions.find((t) => t.userId === buyer.id && t.reference.includes(order.orderRef));
    if (wtx) wtx.status = 'COMPLETED';

    createUserNotification(db, adapter, [buyer.id], {
      kind: 'payment',
      title: 'bKash Payment Approved',
      body: `Your payment (${order.orderRef}) for ${order.itemTitle} has been approved!`,
      linkSpace: 'store',
    });
    appendAuditLog(
      db,
      currentUser,
      'payment.bkash_approved',
      'payment',
      order.id,
      `${order.orderRef} (${buyer.username})`,
      `Approved TrxID ${order.trxId} for ${order.itemTitle} (৳${order.amountBdt})`
    );
    await adapter.saveDb(db);
    return jsonRes(200, { order });
  }

  const rejectPayMatch = pathname.match(/^\/api\/owner\/payments\/([^/]+)\/reject$/);
  if (rejectPayMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Only Verified Platform Owner can reject payments.' });
    const order = db.bkashOrders.find((o) => o.id === rejectPayMatch[1]);
    if (!order) return jsonRes(404, { error: 'Order not found.' });
    const reason = String(body.reason || 'Transaction ID could not be matched').slice(0, 200);
    order.status = 'REJECTED';
    order.rejectReason = reason;
    order.reviewedBy = currentUser.username;
    order.reviewedAt = new Date().toISOString();

    const wtx = db.walletTransactions.find((t) => t.userId === order.userId && t.reference.includes(order.orderRef));
    if (wtx) wtx.status = 'REJECTED';

    createUserNotification(db, adapter, [order.userId], {
      kind: 'payment',
      title: 'bKash Payment Update',
      body: `Order ${order.orderRef} was rejected: ${reason}`,
      linkSpace: 'wallet',
    });
    appendAuditLog(db, currentUser, 'payment.bkash_rejected', 'payment', order.id, order.orderRef, reason);
    await adapter.saveDb(db);
    return jsonRes(200, { order });
  }

  const refundPatch = pathname.match(/^\/api\/owner\/refunds\/([^/]+)$/);
  if (refundPatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const ref = db.refundRequests.find((r) => r.id === refundPatch[1]);
    if (!ref) return jsonRes(404, { error: 'Refund request not found.' });
    const status = body.status === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    ref.status = status;
    ref.adminNote = String(body.adminNote || '').slice(0, 200);
    ref.updatedAt = new Date().toISOString();
    if (status === 'APPROVED') {
      db.walletTransactions.unshift({
        id: newId('wtx'),
        userId: ref.userId,
        kind: 'refund',
        title: `Refund Approved (${ref.orderRef})`,
        amountBdt: ref.amountBdt,
        reference: ref.id,
        status: 'COMPLETED',
        createdAt: ref.updatedAt,
      });
    }
    appendAuditLog(db, currentUser, 'payment.refund_updated', 'payment', ref.id, ref.orderRef, `Marked ${status}`);
    await adapter.saveDb(db);
    return jsonRes(200, { refund: ref });
  }

  // =========================================================================
  // PHASE 8: SUPPORT CENTER & PRIVATE TICKET THREADS
  // =========================================================================
  if (pathname === '/api/support/tickets' && method === 'GET') {
    return jsonRes(200, {
      tickets: db.supportTickets.filter((t) => t.userId === currentUser.id),
    });
  }

  if (pathname === '/api/owner/support/tickets' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Staff access required.' });
    return jsonRes(200, { tickets: db.supportTickets });
  }

  if (pathname === '/api/support/tickets' && method === 'POST') {
    const subject = String(body.subject || '').trim().slice(0, 120);
    const category = (body.category as SupportTicketRecord['category']) || 'General';
    const priority = (body.priority as SupportTicketRecord['priority']) || 'normal';
    const message = String(body.message || '').trim().slice(0, 2000);
    const attachmentUrl = sanitizeHttpUrl(typeof body.attachmentUrl === 'string' ? body.attachmentUrl : null, true);

    if (subject.length < 3 || message.length < 5) {
      return jsonRes(400, { error: 'Please include a subject (3+ chars) and detailed message (5+ chars).' });
    }
    const now = new Date().toISOString();
    const ticket: SupportTicketRecord = {
      id: newId('tkt'),
      ticketNumber: `TKT-${String(db.supportTickets.length + 101)}`,
      userId: currentUser.id,
      username: currentUser.username,
      category,
      priority,
      subject,
      status: 'OPEN',
      messages: [
        {
          id: newId('tm'),
          authorId: currentUser.id,
          authorUsername: currentUser.username,
          isStaff: false,
          content: message,
          attachmentUrl,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.supportTickets.unshift(ticket);
    await adapter.saveDb(db);
    return jsonRes(201, { ticket });
  }

  const ticketMsgPost = pathname.match(/^\/api\/support\/tickets\/([^/]+)\/messages$/);
  if (ticketMsgPost && method === 'POST') {
    const tkt = db.supportTickets.find((t) => t.id === ticketMsgPost[1]);
    if (!tkt) return jsonRes(404, { error: 'Ticket not found.' });
    if (tkt.userId !== currentUser.id && !isStaff) {
      return jsonRes(403, { error: 'You do not have permission to view this private support ticket.' });
    }
    const content = String(body.content || '').trim().slice(0, 2000);
    const attachmentUrl = sanitizeHttpUrl(typeof body.attachmentUrl === 'string' ? body.attachmentUrl : null, true);
    if (!content && !attachmentUrl) return jsonRes(400, { error: 'Message cannot be empty.' });
    const now = new Date().toISOString();
    tkt.messages.push({
      id: newId('tm'),
      authorId: currentUser.id,
      authorUsername: currentUser.username,
      isStaff: isStaff && tkt.userId !== currentUser.id,
      content,
      attachmentUrl,
      createdAt: now,
    });
    tkt.updatedAt = now;
    if (isStaff && tkt.userId !== currentUser.id && tkt.status === 'OPEN') {
      tkt.status = 'PENDING';
    }
    await adapter.saveDb(db);
    if (tkt.userId !== currentUser.id) {
      adapter.broadcastToUsers([tkt.userId], {
        type: 'notification:alert',
        title: `Support Reply · ${tkt.ticketNumber}`,
        body: `${currentUser.username} replied to "${tkt.subject}"`,
        kind: 'support',
        linkSpace: 'support',
      });
    }
    return jsonRes(201, { ticket: tkt });
  }

  const ticketStatusPatch = pathname.match(/^\/api\/support\/tickets\/([^/]+)\/status$/);
  if (ticketStatusPatch && method === 'PATCH') {
    const tkt = db.supportTickets.find((t) => t.id === ticketStatusPatch[1]);
    if (!tkt) return jsonRes(404, { error: 'Ticket not found.' });
    if (tkt.userId !== currentUser.id && !isStaff) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    const status = String(body.status || '') as SupportTicketRecord['status'];
    if (!['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'].includes(status)) {
      return jsonRes(400, { error: 'Invalid ticket status.' });
    }
    tkt.status = status;
    tkt.updatedAt = new Date().toISOString();
    await adapter.saveDb(db);
    return jsonRes(200, { ticket: tkt });
  }

  // =========================================================================
  // PHASE 9: XP, LEVELS, DAILY & WEEKLY REWARDS, LEADERBOARDS
  // =========================================================================
  if (pathname === '/api/xp/leaderboard' && method === 'GET') {
    const serverId = query.get('serverId');
    let pool = db.users.filter((u) => !u.isBanned);
    if (serverId) {
      const srv = db.servers.find((s) => s.id === serverId);
      if (!srv || !srv.memberIds.includes(currentUser.id)) {
        return jsonRes(403, { error: 'Server not accessible.' });
      }
      pool = pool.filter((u) => srv.memberIds.includes(u.id));
    }
    const sorted = [...pool]
      .sort((a, b) => (b.xp || 0) - (a.xp || 0))
      .slice(0, 30)
      .map((u, idx) => ({
        rank: idx + 1,
        user: toPublicUser(db, u, onlineIds),
      }));
    return jsonRes(200, { leaderboard: sorted });
  }

  if (pathname === '/api/xp/daily' && method === 'POST') {
    const nowMs = Date.now();
    const lastMs = currentUser.lastDailyClaimAt ? new Date(currentUser.lastDailyClaimAt).getTime() : 0;
    const elapsed = nowMs - lastMs;
    if (lastMs > 0 && elapsed < 20 * 60 * 60 * 1000) {
      const hoursLeft = Math.ceil((20 * 60 * 60 * 1000 - elapsed) / (60 * 60 * 1000));
      return jsonRes(429, { error: `Daily reward already claimed. Next claim in ~${hoursLeft}h.` });
    }
    const resetStreak = lastMs > 0 && elapsed > 48 * 60 * 60 * 1000;
    currentUser.streakDays = resetStreak ? 1 : (currentUser.streakDays || 0) + 1;
    currentUser.lastDailyClaimAt = new Date(nowMs).toISOString();
    const xpGain = 50 + Math.min(100, currentUser.streakDays * 10);
    const resXp = grantXpServerSide(db, currentUser, xpGain, adapter);
    db.walletTransactions.unshift({
      id: newId('wtx'),
      userId: currentUser.id,
      kind: 'reward',
      title: `Daily Login Streak (Day ${currentUser.streakDays}) · +${xpGain} XP`,
      amountBdt: 0,
      reference: `STREAK-${currentUser.streakDays}`,
      status: 'COMPLETED',
      createdAt: currentUser.lastDailyClaimAt,
    });
    await adapter.saveDb(db);
    return jsonRes(200, {
      user: toPublicUser(db, currentUser, onlineIds),
      xpGranted: xpGain,
      ...resXp,
    });
  }

  if (pathname === '/api/xp/weekly' && method === 'POST') {
    const nowMs = Date.now();
    const lastMs = currentUser.lastWeeklyClaimAt ? new Date(currentUser.lastWeeklyClaimAt).getTime() : 0;
    const elapsed = nowMs - lastMs;
    if (lastMs > 0 && elapsed < 6.5 * 24 * 60 * 60 * 1000) {
      return jsonRes(429, { error: 'Weekly community bonus already claimed this week.' });
    }
    currentUser.lastWeeklyClaimAt = new Date(nowMs).toISOString();
    const xpGain = 250;
    const resXp = grantXpServerSide(db, currentUser, xpGain, adapter);
    db.walletTransactions.unshift({
      id: newId('wtx'),
      userId: currentUser.id,
      kind: 'reward',
      title: `Weekly Community Bonus · +${xpGain} XP`,
      amountBdt: 0,
      reference: `WEEKLY-${new Date().toISOString().slice(0, 10)}`,
      status: 'COMPLETED',
      createdAt: currentUser.lastWeeklyClaimAt,
    });
    await adapter.saveDb(db);
    return jsonRes(200, {
      user: toPublicUser(db, currentUser, onlineIds),
      xpGranted: xpGain,
      ...resXp,
    });
  }

  // =========================================================================
  // PHASE 10: COMMUNITY EVENTS, TOURNAMENTS & GIVEAWAYS
  // =========================================================================
  if (pathname === '/api/community/events' && method === 'GET') {
    const myServers = new Set(db.servers.filter((s) => s.memberIds.includes(currentUser.id)).map((s) => s.id));
    const visible = db.events.filter((ev) => !ev.serverId || myServers.has(ev.serverId));
    return jsonRes(200, { events: visible });
  }

  if (pathname === '/api/community/events' && method === 'POST') {
    const serverId = typeof body.serverId === 'string' && body.serverId ? body.serverId : null;
    if (serverId) {
      const srv = db.servers.find((s) => s.id === serverId);
      if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_events')) {
        return jsonRes(403, { error: 'You lack permission to create events in this server.' });
      }
    } else if (!isStaff) {
      return jsonRes(403, { error: 'Only Platform Staff can host global events. Select a server you manage.' });
    }
    const title = String(body.title || '').trim().slice(0, 80);
    const description = String(body.description || '').trim().slice(0, 600);
    const startsAt = String(body.startsAt || new Date(Date.now() + 3600_000).toISOString());
    if (title.length < 3) return jsonRes(400, { error: 'Event title must be at least 3 characters.' });
    const ev: CommunityEventRecord = {
      id: newId('evt'),
      serverId,
      title,
      category: (body.category as CommunityEventRecord['category']) || 'Community',
      description,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: null,
      creatorId: currentUser.id,
      creatorUsername: currentUser.username,
      rsvpUserIds: [currentUser.id],
      winnerUserId: null,
      winnerUsername: null,
      badgeAwarded: typeof body.badgeAwarded === 'string' ? body.badgeAwarded.slice(0, 40) : null,
      status: 'upcoming',
      createdAt: new Date().toISOString(),
    };
    db.events.unshift(ev);
    await adapter.saveDb(db);
    return jsonRes(201, { event: ev });
  }

  const rsvpMatch = pathname.match(/^\/api\/community\/events\/([^/]+)\/rsvp$/);
  if (rsvpMatch && method === 'POST') {
    const ev = db.events.find((e) => e.id === rsvpMatch[1]);
    if (!ev) return jsonRes(404, { error: 'Event not found.' });
    if (ev.rsvpUserIds.includes(currentUser.id)) {
      ev.rsvpUserIds = ev.rsvpUserIds.filter((id) => id !== currentUser.id);
    } else {
      ev.rsvpUserIds.push(currentUser.id);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { event: ev });
  }

  const eventWinMatch = pathname.match(/^\/api\/community\/events\/([^/]+)\/winner$/);
  if (eventWinMatch && method === 'POST') {
    const ev = db.events.find((e) => e.id === eventWinMatch[1]);
    if (!ev) return jsonRes(404, { error: 'Event not found.' });
    if (ev.creatorId !== currentUser.id && !isStaff) {
      return jsonRes(403, { error: 'Only event organizer or Platform Staff can record winners.' });
    }
    const winnerId = String(body.winnerUserId || '');
    const winner = db.users.find((u) => u.id === winnerId);
    if (!winner) return jsonRes(404, { error: 'Winner user not found.' });
    ev.winnerUserId = winner.id;
    ev.winnerUsername = winner.username;
    ev.status = 'completed';
    unlockAchievement(winner, 'event_winner', 'Event Champion', `Won "${ev.title}" on NEXORA CHAT.`, '🏆');
    if (ev.badgeAwarded && !winner.badges.includes(ev.badgeAwarded)) {
      winner.badges.push(ev.badgeAwarded);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { event: ev });
  }

  if (pathname === '/api/community/giveaways' && method === 'GET') {
    const myServers = new Set(db.servers.filter((s) => s.memberIds.includes(currentUser.id)).map((s) => s.id));
    return jsonRes(200, {
      giveaways: db.giveaways.filter((g) => !g.serverId || myServers.has(g.serverId)),
    });
  }

  if (pathname === '/api/community/giveaways' && method === 'POST') {
    const serverId = typeof body.serverId === 'string' && body.serverId ? body.serverId : null;
    if (serverId) {
      const srv = db.servers.find((s) => s.id === serverId);
      if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_events')) {
        return jsonRes(403, { error: 'You lack permission to host giveaways in this server.' });
      }
    } else if (!isStaff) {
      return jsonRes(403, { error: 'Only Platform Staff can host global giveaways.' });
    }
    const title = String(body.title || '').trim().slice(0, 80);
    const prize = String(body.prize || '').trim().slice(0, 80);
    const description = String(body.description || '').trim().slice(0, 400);
    const winnerCount = Math.min(5, Math.max(1, Math.round(Number(body.winnerCount) || 1)));
    const endsAt = String(body.endsAt || new Date(Date.now() + 24 * 3600_000).toISOString());
    if (!title || !prize) return jsonRes(400, { error: 'Title and prize are required.' });
    const g: GiveawayRecord = {
      id: newId('giv'),
      serverId,
      title,
      prize,
      description,
      endsAt: new Date(endsAt).toISOString(),
      creatorId: currentUser.id,
      creatorUsername: currentUser.username,
      entrantIds: [],
      winnerCount,
      winnerIds: [],
      winnerUsernames: [],
      drawnAt: null,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    db.giveaways.unshift(g);
    await adapter.saveDb(db);
    return jsonRes(201, { giveaway: g });
  }

  const giveawayEnter = pathname.match(/^\/api\/community\/giveaways\/([^/]+)\/enter$/);
  if (giveawayEnter && method === 'POST') {
    const g = db.giveaways.find((x) => x.id === giveawayEnter[1]);
    if (!g) return jsonRes(404, { error: 'Giveaway not found.' });
    if (g.status !== 'active') return jsonRes(400, { error: 'Giveaway has already been drawn.' });
    if (g.entrantIds.includes(currentUser.id)) {
      return jsonRes(409, { error: 'You are already entered in this giveaway.' });
    }
    g.entrantIds.push(currentUser.id);
    await adapter.saveDb(db);
    return jsonRes(200, { giveaway: g });
  }

  const giveawayDraw = pathname.match(/^\/api\/community\/giveaways\/([^/]+)\/draw$/);
  if (giveawayDraw && method === 'POST') {
    const g = db.giveaways.find((x) => x.id === giveawayDraw[1]);
    if (!g) return jsonRes(404, { error: 'Giveaway not found.' });
    if (g.creatorId !== currentUser.id && !isStaff) {
      return jsonRes(403, { error: 'Only giveaway host or Platform Staff can draw winners.' });
    }
    if (g.status === 'drawn') return jsonRes(200, { giveaway: g });
    const pool = [...g.entrantIds];
    if (pool.length === 0) return jsonRes(400, { error: 'No participants have entered yet.' });
    const count = Math.min(g.winnerCount, pool.length);
    const winners: string[] = [];
    for (let i = 0; i < count; i++) {
      const pick = cryptoRandomInt(pool.length);
      winners.push(pool.splice(pick, 1)[0]);
    }
    g.winnerIds = winners;
    g.winnerUsernames = winners.map((id) => db.users.find((u) => u.id === id)?.username || 'Member');
    g.drawnAt = new Date().toISOString();
    g.status = 'drawn';
    for (const wid of winners) {
      const wUser = db.users.find((u) => u.id === wid);
      if (wUser) {
        unlockAchievement(wUser, 'event_winner', 'Event Champion', `Won giveaway "${g.title}".`, '🏆');
      }
    }
    appendAuditLog(db, currentUser, 'giveaway.drawn', 'community', g.id, g.title, `Winners: ${g.winnerUsernames.join(', ')}`);
    await adapter.saveDb(db);
    return jsonRes(200, { giveaway: g });
  }

  // =========================================================================
  // PHASE 11: NEXORA AI ASSISTANT (BACKEND-ONLY GEMINI)
  // =========================================================================
  if (pathname === '/api/ai/status' && method === 'GET') {
    const key = (adapter.getEnv('GEMINI_API_KEY') || '').trim();
    const available = isUsableGeminiKey(key);
    return jsonRes(200, { available, model: available ? 'gemini-4-hydrogen' : null });
  }

  if (pathname === '/api/ai/assist' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`ai:${currentUser.id}`, 12, 60 * 1000);
    if (!rl.allowed) return jsonRes(429, { error: `AI cooldown active (${rl.retryAfterSec}s).` });
    const prompt = String(body.prompt || '').trim().slice(0, 1200);
    const task = (body.task as 'chat' | 'server_setup' | 'rules_faq' | 'support_help') || 'chat';
    if (!prompt) return jsonRes(400, { error: 'Prompt is required.' });
    const answer = await adapter.generateAiText(
      NEXORA_AI_SYSTEM_PROMPT,
      buildAiUserPrompt(task, prompt, {
        serverName: typeof body.serverName === 'string' ? body.serverName : undefined,
        channelName: typeof body.channelName === 'string' ? body.channelName : undefined,
      })
    );
    if (answer === null) {
      return jsonRes(503, { error: 'NEXORA AI is disabled until GEMINI_API_KEY is configured in server environment secrets.' });
    }
    return jsonRes(200, { answer });
  }

  if (pathname === '/api/ai/translate' && method === 'POST') {
    const text = String(body.text || '').trim().slice(0, 1200);
    const targetLanguage = String(body.targetLanguage || 'English').trim().slice(0, 40);
    if (!text) return jsonRes(400, { error: 'Text to translate is required.' });
    const translated = await adapter.generateAiText(
      'You are an accurate translator for chat messages.',
      buildTranslatePrompt(text, targetLanguage)
    );
    if (translated === null) {
      return jsonRes(503, { error: 'Message translation requires GEMINI_API_KEY configured on the server.' });
    }
    return jsonRes(200, { translatedText: translated.trim(), targetLanguage });
  }

  if (pathname === '/api/ai/moderate-check' && method === 'POST') {
    const text = String(body.text || '').trim().slice(0, 1200);
    if (!text) return jsonRes(400, { error: 'Text is required.' });
    const raw = await adapter.generateAiText(
      'You are a community safety classifier.',
      buildModerationPrompt(text)
    );
    if (raw === null) {
      return jsonRes(503, { error: 'AI moderation check requires GEMINI_API_KEY configured on the server.' });
    }
    return jsonRes(200, { analysis: raw });
  }

  // =========================================================================
  // PHASE 12: NEXORA CREATOR MARKETPLACE & COPYRIGHT REPORTS
  // =========================================================================
  if (pathname === '/api/marketplace' && method === 'GET') {
    const items = db.marketplaceItems.filter(
      (i) => i.status === 'APPROVED' || i.creatorId === currentUser.id || isStaff
    );
    return jsonRes(200, {
      items,
      payoutsEnabled: false,
      payoutNotice: 'Automated creator payouts are disabled until an authorized payout processor is configured.',
    });
  }

  if (pathname === '/api/marketplace' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 64);
    const description = String(body.description || '').trim().slice(0, 300);
    const category = (body.category as StoreCategoryId) || 'avatar_frames';
    const priceBdt = Math.max(0, Math.round(Number(body.priceBdt) || 0));
    const previewUrl = sanitizeHttpUrl(typeof body.previewUrl === 'string' ? body.previewUrl : null, true);
    const previewCss = String(body.previewCss || 'linear-gradient(135deg,#6D5DF6,#06B6D4)').slice(0, 120);
    if (title.length < 3 || description.length < 6) {
      return jsonRes(400, { error: 'Title (3+ chars) and description (6+ chars) are required.' });
    }
    const item: MarketplaceItemRecord = {
      id: newId('mkt'),
      creatorId: currentUser.id,
      creatorUsername: currentUser.username,
      category,
      title,
      description,
      previewUrl,
      previewCss,
      priceBdt,
      isFree: priceBdt === 0,
      status: isOwner ? 'APPROVED' : 'PENDING_REVIEW',
      downloads: 0,
      salesCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.marketplaceItems.unshift(item);
    await adapter.saveDb(db);
    return jsonRes(201, { item });
  }

  const mktReportMatch = pathname.match(/^\/api\/marketplace\/([^/]+)\/report$/);
  if (mktReportMatch && method === 'POST') {
    const item = db.marketplaceItems.find((i) => i.id === mktReportMatch[1]);
    if (!item) return jsonRes(404, { error: 'Marketplace item not found.' });
    const reason = String(body.reason || '').trim().slice(0, 400);
    if (reason.length < 5) return jsonRes(400, { error: 'Provide details for your copyright or policy report.' });
    const rec: CopyrightComplaintRecord = {
      id: newId('dmca'),
      itemId: item.id,
      itemTitle: item.title,
      reporterId: currentUser.id,
      reporterUsername: currentUser.username,
      reason,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    db.copyrightComplaints.unshift(rec);
    await adapter.saveDb(db);
    return jsonRes(201, { complaint: rec });
  }

  const mktOwnerPatch = pathname.match(/^\/api\/owner\/marketplace\/([^/]+)$/);
  if (mktOwnerPatch && method === 'PATCH') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const item = db.marketplaceItems.find((i) => i.id === mktOwnerPatch[1]);
    if (!item) return jsonRes(404, { error: 'Marketplace item not found.' });
    item.status = body.status === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    if (body.rejectReason) item.rejectReason = String(body.rejectReason).slice(0, 200);
    appendAuditLog(db, currentUser, 'marketplace.reviewed', 'store', item.id, item.title, `Status set to ${item.status}`);
    await adapter.saveDb(db);
    return jsonRes(200, { item });
  }

  // =========================================================================
  // PHASE 3 & 5: SERVERS, CATEGORIES, VOICE/TEXT CHANNELS, ROLES, BOOSTS, BACKUP
  // =========================================================================
  if (pathname === '/api/servers/public' && method === 'GET') {
    const list = db.servers
      .filter((s) => s.visibility === 'public' && s.status === 'active')
      .map((s) => buildOwnerServerSummary(db, s));
    return jsonRes(200, { servers: list });
  }

  if (pathname === '/api/servers' && method === 'POST') {
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 48) {
      return jsonRes(400, { error: 'Server name must be 2–48 characters.' });
    }
    const visibility: ServerVisibility = body.visibility === 'public' ? 'public' : 'private';
    const iconColor = SERVER_COLOR_LIST.includes(String(body.iconColor || ''))
      ? String(body.iconColor)
      : SERVER_COLOR_LIST[db.servers.length % SERVER_COLOR_LIST.length];
    const iconUrl = sanitizeHttpUrl(typeof body.iconUrl === 'string' ? body.iconUrl : null, true);
    const now = new Date().toISOString();
    const category = ['Gaming', 'Education', 'Technology', 'Art & Design', 'Community'].includes(String(body.category))
      ? (body.category as ServerCategory)
      : 'Community';
    const description = String(body.description || '').trim().slice(0, 240);
    const server: ServerRecord = {
      id: newId('srv'),
      name,
      iconUrl,
      bannerUrl: null,
      iconColor,
      themeAccent: '#6D5DF6',
      slug: null,
      category,
      description: description || `Community space for ${name}.`,
      welcomeMessage: `Welcome to ${name}! Say hello in #general.`,
      rules: Array.isArray(body.rules) ? body.rules.map((r) => String(r).trim()).filter(Boolean).slice(0, 12) : [],
      requireRulesAcceptance: Boolean(body.requireRulesAcceptance),
      acceptedRulesUserIds: [currentUser.id],
      ownerId: currentUser.id,
      visibility,
      status: 'active',
      inviteCode: generateInviteCode(),
      memberIds: [currentUser.id],
      memberRoles: {},
      bannedIds: [],
      timeoutUntil: {},
      autoModKeywords: [],
      verificationLevel: 'none',
      boostCount: 0,
      boostLevel: 0,
      createdAt: now,
    };
    db.servers.push(server);

    const catText: ChannelCategoryRecord = {
      id: newId('cat'),
      serverId: server.id,
      name: 'Text Channels',
      position: 0,
      createdAt: now,
    };
    const catVoice: ChannelCategoryRecord = {
      id: newId('cat'),
      serverId: server.id,
      name: 'Voice Lounges',
      position: 1,
      createdAt: now,
    };
    db.categories.push(catText, catVoice);

    const defaultRole: ServerRoleRecord = {
      id: `role_default_${server.id}`,
      serverId: server.id,
      name: 'Member',
      color: '#94A3B8',
      position: 0,
      permissions: ['send_messages'],
      isDefault: true,
      createdAt: now,
    };
    db.serverRoles.push(defaultRole);

    const tpl = body.template === 'blank' ? 'blank' : 'community';
    const createdChannels: ChannelRecord[] = [
      {
        id: newId('chn'),
        serverId: server.id,
        categoryId: catText.id,
        type: 'text',
        name: 'general',
        description: `Welcome to ${name}.`,
        permission: 'everyone',
        createdAt: now,
      },
    ];
    if (tpl === 'community') {
      createdChannels.push(
        {
          id: newId('chn'),
          serverId: server.id,
          categoryId: catText.id,
          type: 'text',
          name: 'announcements',
          description: 'Official community announcements and updates.',
          permission: 'owner_only',
          createdAt: now,
        },
        {
          id: newId('chn'),
          serverId: server.id,
          categoryId: catText.id,
          type: 'text',
          name: 'media',
          description: 'Share screenshots, artwork, and links.',
          permission: 'everyone',
          createdAt: now,
        },
        {
          id: newId('chn'),
          serverId: server.id,
          categoryId: catVoice.id,
          type: 'voice',
          name: 'General Voice',
          description: 'Hangout audio & screen share room.',
          permission: 'everyone',
          createdAt: now,
        }
      );
    }
    db.channels.push(...createdChannels);
    currentUser.stats.serversJoined = db.servers.filter((s) => s.memberIds.includes(currentUser.id)).length;
    evaluateUserAchievements(db, currentUser);
    appendAuditLog(db, currentUser, 'server.created', 'server', server.id, server.name, `Visibility=${visibility}`);
    await adapter.saveDb(db);
    return jsonRes(201, {
      server,
      channels: createdChannels,
      categories: [catText, catVoice],
      roles: [defaultRole],
    });
  }

  if (pathname === '/api/servers/join' && method === 'POST') {
    const code = String(body.inviteCode || '').trim().toUpperCase();
    let srv = db.servers.find((s) => s.inviteCode.toUpperCase() === code || (s.slug && s.slug.toUpperCase() === code));
    let matchedInvite = null as (typeof db.serverInvites)[number] | null;
    if (!srv) {
      matchedInvite = db.serverInvites.find((inv) => inv.code.toUpperCase() === code) || null;
      if (matchedInvite) {
        if (matchedInvite.expiresAt && new Date(matchedInvite.expiresAt).getTime() <= Date.now()) {
          return jsonRes(410, { error: 'This invite link has expired.' });
        }
        if (matchedInvite.maxUses !== null && matchedInvite.uses >= matchedInvite.maxUses) {
          return jsonRes(410, { error: 'This invite link has reached its maximum uses.' });
        }
        srv = db.servers.find((s) => s.id === matchedInvite!.serverId);
      }
    }
    if (!srv) return jsonRes(404, { error: 'Invalid invite code or slug.' });
    if (srv.status !== 'active') return jsonRes(403, { error: `This server is currently ${srv.status}.` });
    if (srv.bannedIds?.includes(currentUser.id)) return jsonRes(403, { error: 'You are banned from this server.' });
    const alreadyMember = srv.memberIds.includes(currentUser.id);
    if (!alreadyMember) {
      if (matchedInvite) matchedInvite.uses += 1;
      srv.memberIds.push(currentUser.id);
      currentUser.stats.serversJoined = db.servers.filter((s) => s.memberIds.includes(currentUser.id)).length;
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, {
        type: 'server:member_joined',
        server: srv,
        member: toPublicUser(db, currentUser, onlineIds),
      });
    }
    const members = srv.memberIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u, onlineIds));
    return jsonRes(200, {
      server: srv,
      channels: db.channels.filter((c) => c.serverId === srv.id),
      categories: db.categories.filter((c) => c.serverId === srv.id),
      roles: db.serverRoles.filter((r) => r.serverId === srv.id),
      members,
      alreadyMember,
    });
  }

  const slugJoinMatch = pathname.match(/^\/api\/servers\/slug\/([^/]+)\/join$/);
  if (slugJoinMatch && method === 'POST') {
    const slug = sanitizeSlug(slugJoinMatch[1]);
    const srv = db.servers.find((s) => s.slug === slug);
    if (!srv) return jsonRes(404, { error: 'Vanity server link not found.' });
    if (srv.status !== 'active') return jsonRes(403, { error: `Server is ${srv.status}.` });
    if (srv.bannedIds?.includes(currentUser.id)) return jsonRes(403, { error: 'You are banned from this server.' });
    if (!srv.memberIds.includes(currentUser.id)) {
      srv.memberIds.push(currentUser.id);
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, {
        type: 'server:member_joined',
        server: srv,
        member: toPublicUser(db, currentUser, onlineIds),
      });
    }
    const members = srv.memberIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u, onlineIds));
    return jsonRes(200, {
      server: srv,
      channels: db.channels.filter((c) => c.serverId === srv.id),
      members,
    });
  }

  const joinPublicMatch = pathname.match(/^\/api\/servers\/([^/]+)\/join-public$/);
  if (joinPublicMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === joinPublicMatch[1] && s.visibility === 'public');
    if (!srv) return jsonRes(404, { error: 'Public server not found.' });
    if (srv.status !== 'active') return jsonRes(403, { error: `Server is ${srv.status}.` });
    if (srv.bannedIds?.includes(currentUser.id)) return jsonRes(403, { error: 'You are banned from this server.' });
    if (!srv.memberIds.includes(currentUser.id)) {
      srv.memberIds.push(currentUser.id);
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, {
        type: 'server:member_joined',
        server: srv,
        member: toPublicUser(db, currentUser, onlineIds),
      });
    }
    const members = srv.memberIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u, onlineIds));
    return jsonRes(200, {
      server: srv,
      channels: db.channels.filter((c) => c.serverId === srv.id),
      members,
    });
  }

  const srvLeaveMatch = pathname.match(/^\/api\/servers\/([^/]+)\/leave$/);
  if (srvLeaveMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === srvLeaveMatch[1]);
    if (!srv || !srv.memberIds.includes(currentUser.id)) return jsonRes(404, { error: 'Server not found.' });
    if (srv.ownerId === currentUser.id) return jsonRes(400, { error: 'Server owner cannot leave without deleting or transferring the server.' });
    srv.memberIds = srv.memberIds.filter((id) => id !== currentUser.id);
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, {
      type: 'server:member_left',
      serverId: srv.id,
      userId: currentUser.id,
    });
    return jsonRes(200, { left: true, serverId: srv.id });
  }

  const srvBoostMatch = pathname.match(/^\/api\/servers\/([^/]+)\/boost$/);
  if (srvBoostMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === srvBoostMatch[1]);
    if (!srv || !srv.memberIds.includes(currentUser.id)) return jsonRes(404, { error: 'Server not found.' });
    if ((currentUser.boostCredits || 0) < 1 && !isOwner) {
      return jsonRes(403, { error: 'You have 0 Server Boost credits. Purchase a Server Boost Pack in the Store.' });
    }
    if (!isOwner) currentUser.boostCredits = Math.max(0, (currentUser.boostCredits || 0) - 1);
    const boostRec: ServerBoostRecord = {
      id: newId('bst'),
      serverId: srv.id,
      userId: currentUser.id,
      boostCount: 1,
      createdAt: new Date().toISOString(),
    };
    db.serverBoosts.push(boostRec);
    srv.boostCount = (srv.boostCount || 0) + 1;
    srv.boostLevel = getBoostLevelFromCount(srv.boostCount);
    currentUser.stats.boostsGiven = (currentUser.stats.boostsGiven || 0) + 1;
    evaluateUserAchievements(db, currentUser);
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
    return jsonRes(200, {
      server: srv,
      user: toPublicUser(db, currentUser, onlineIds),
    });
  }

  const srvSingleMatch = pathname.match(/^\/api\/servers\/([^/]+)$/);
  if (
    srvSingleMatch &&
    (method === 'PATCH' || method === 'DELETE') &&
    !['discover', 'public', 'join'].includes(srvSingleMatch[1])
  ) {
    const srv = db.servers.find((s) => s.id === srvSingleMatch[1]);
    if (!srv) return jsonRes(404, { error: 'Server not found.' });
    if (srv.ownerId !== currentUser.id) return jsonRes(403, { error: 'Only the server owner can modify this server.' });

    if (method === 'PATCH') {
      if (typeof body.name === 'string') {
        const n = body.name.trim();
        if (n.length < 2 || n.length > 48) return jsonRes(400, { error: 'Server name must be 2–48 characters.' });
        srv.name = n;
      }
      if (body.iconUrl !== undefined) {
        srv.iconUrl = body.iconUrl ? sanitizeHttpUrl(String(body.iconUrl), true) : null;
      }
      if (body.bannerUrl !== undefined) {
        srv.bannerUrl = body.bannerUrl ? sanitizeHttpUrl(String(body.bannerUrl), true) : null;
      }
      if (typeof body.iconColor === 'string') srv.iconColor = body.iconColor.slice(0, 16);
      if (typeof body.themeAccent === 'string') srv.themeAccent = body.themeAccent.slice(0, 16);
      if (typeof body.welcomeMessage === 'string') srv.welcomeMessage = body.welcomeMessage.trim().slice(0, 300);
      if (typeof body.description === 'string') srv.description = body.description.trim().slice(0, 240);
      if (
        typeof body.category === 'string' &&
        ['Gaming', 'Education', 'Technology', 'Art & Design', 'Community'].includes(body.category)
      ) {
        srv.category = body.category as ServerCategory;
      }
      if (Array.isArray(body.rules)) {
        srv.rules = body.rules.map((r) => String(r).trim()).filter(Boolean).slice(0, 12);
      }
      if (typeof body.requireRulesAcceptance === 'boolean') {
        srv.requireRulesAcceptance = body.requireRulesAcceptance;
      }
      if (body.slug !== undefined) {
        if (!body.slug) {
          srv.slug = null;
        } else {
          const clean = sanitizeSlug(String(body.slug));
          if (clean.length < 3) return jsonRes(400, { error: 'Custom vanity slug must be at least 3 URL-safe characters.' });
          if (db.servers.some((o) => o.id !== srv.id && o.slug === clean)) {
            return jsonRes(409, { error: 'That custom server slug is already taken.' });
          }
          srv.slug = clean;
        }
      }
      if (Array.isArray(body.autoModKeywords)) {
        srv.autoModKeywords = body.autoModKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 40);
      }
      if (typeof body.visibility === 'string' && ['public', 'private'].includes(body.visibility)) {
        srv.visibility = body.visibility as ServerVisibility;
      }
      if (body.regenerateInvite) srv.inviteCode = generateInviteCode();
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
      return jsonRes(200, { server: srv });
    }

    if (method === 'DELETE') {
      const members = [...srv.memberIds];
      const deletedChannels = db.channels.filter((c) => c.serverId === srv.id).map((c) => c.id);
      db.servers = db.servers.filter((s) => s.id !== srv.id);
      db.channels = db.channels.filter((c) => c.serverId !== srv.id);
      db.categories = db.categories.filter((c) => c.serverId !== srv.id);
      db.serverRoles = db.serverRoles.filter((r) => r.serverId !== srv.id);
      db.messages = db.messages.filter((m) => !(m.targetType === 'channel' && deletedChannels.includes(m.targetId)));
      appendAuditLog(db, currentUser, 'server.deleted', 'server', srv.id, srv.name, 'Deleted by server owner.');
      await adapter.saveDb(db);
      adapter.broadcastToUsers(members, { type: 'server:deleted', serverId: srv.id });
      return jsonRes(200, { deleted: true, serverId: srv.id });
    }
  }

  // Server Categories
  const catCreateMatch = pathname.match(/^\/api\/servers\/([^/]+)\/categories$/);
  if (catCreateMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === catCreateMatch[1]);
    if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_channels')) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    const name = String(body.name || '').trim().slice(0, 40);
    if (!name) return jsonRes(400, { error: 'Category name is required.' });
    const cat: ChannelCategoryRecord = {
      id: newId('cat'),
      serverId: srv.id,
      name,
      position: db.categories.filter((c) => c.serverId === srv.id).length,
      createdAt: new Date().toISOString(),
    };
    db.categories.push(cat);
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, {
      type: 'category:updated',
      serverId: srv.id,
      categories: db.categories.filter((c) => c.serverId === srv.id),
    });
    return jsonRes(201, { category: cat });
  }

  // Server Roles & Member Moderation & Reaction Roles & Analytics & Backup
  const rolesMatch = pathname.match(/^\/api\/servers\/([^/]+)\/roles$/);
  if (rolesMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === rolesMatch[1]);
    if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_roles')) {
      return jsonRes(403, { error: 'You lack Manage Roles permission.' });
    }
    const name = String(body.name || '').trim().slice(0, 32);
    if (!name) return jsonRes(400, { error: 'Role name is required.' });
    const role: ServerRoleRecord = {
      id: newId('role'),
      serverId: srv.id,
      name,
      color: String(body.color || '#6D5DF6').slice(0, 16),
      position: db.serverRoles.filter((r) => r.serverId === srv.id).length,
      permissions: Array.isArray(body.permissions) ? (body.permissions as ServerPermissionFlag[]) : ['send_messages'],
      createdAt: new Date().toISOString(),
    };
    db.serverRoles.push(role);
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, {
      type: 'roles:updated',
      serverId: srv.id,
      roles: db.serverRoles.filter((r) => r.serverId === srv.id),
    });
    return jsonRes(201, { role });
  }

  const memberRoleAssign = pathname.match(/^\/api\/servers\/([^/]+)\/members\/([^/]+)\/roles$/);
  if (memberRoleAssign && method === 'POST') {
    const srv = db.servers.find((s) => s.id === memberRoleAssign[1]);
    const targetId = memberRoleAssign[2];
    if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_roles')) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    const roleIds = Array.isArray(body.roleIds) ? body.roleIds.map((r) => String(r)) : [];
    if (!srv.memberRoles) srv.memberRoles = {};
    srv.memberRoles[targetId] = roleIds;
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
    return jsonRes(200, { server: srv });
  }

  const memberModMatch = pathname.match(/^\/api\/servers\/([^/]+)\/members\/([^/]+)\/moderate$/);
  if (memberModMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === memberModMatch[1]);
    const targetId = memberModMatch[2];
    if (!srv) return jsonRes(404, { error: 'Server not found.' });
    if (targetId === srv.ownerId) return jsonRes(403, { error: 'Cannot moderate the server owner.' });
    const action = String(body.action || 'kick');
    const reqPerm: ServerPermissionFlag = action === 'ban' || action === 'unban' ? 'ban_members' : 'kick_members';
    if (!hasServerPermission(db, srv, currentUser.id, reqPerm)) {
      return jsonRes(403, { error: 'Missing moderation permission.' });
    }
    if (action === 'kick') {
      srv.memberIds = srv.memberIds.filter((id) => id !== targetId);
      adapter.broadcastToUsers([targetId, ...srv.memberIds], { type: 'server:member_left', serverId: srv.id, userId: targetId });
    } else if (action === 'ban') {
      srv.memberIds = srv.memberIds.filter((id) => id !== targetId);
      if (!srv.bannedIds) srv.bannedIds = [];
      if (!srv.bannedIds.includes(targetId)) srv.bannedIds.push(targetId);
      adapter.broadcastToUsers([targetId, ...srv.memberIds], { type: 'server:member_left', serverId: srv.id, userId: targetId });
    } else if (action === 'timeout') {
      const minutes = Math.min(1440, Math.max(1, Number(body.minutes) || 10));
      if (!srv.timeoutUntil) srv.timeoutUntil = {};
      srv.timeoutUntil[targetId] = new Date(Date.now() + minutes * 60_000).toISOString();
    } else if (action === 'unban') {
      srv.bannedIds = (srv.bannedIds || []).filter((id) => id !== targetId);
    }
    appendAuditLog(db, currentUser, `server.member_${action}`, 'server', srv.id, srv.name, `Target user ${targetId}`);
    await adapter.saveDb(db);
    return jsonRes(200, { server: srv });
  }

  const reactRolePost = pathname.match(/^\/api\/servers\/([^/]+)\/reaction-roles$/);
  if (reactRolePost && method === 'POST') {
    const srv = db.servers.find((s) => s.id === reactRolePost[1]);
    if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_roles')) {
      return jsonRes(403, { error: 'Manage Roles permission required.' });
    }
    const rr = {
      id: newId('rr'),
      serverId: srv.id,
      channelId: String(body.channelId || ''),
      messageId: String(body.messageId || ''),
      emoji: String(body.emoji || '').trim(),
      roleId: String(body.roleId || ''),
      createdAt: new Date().toISOString(),
    };
    if (!rr.messageId || !rr.emoji || !rr.roleId) {
      return jsonRes(400, { error: 'messageId, emoji, and roleId are required.' });
    }
    db.reactionRoles.push(rr);
    await adapter.saveDb(db);
    return jsonRes(201, { reactionRole: rr });
  }

  const srvAnalyticsMatch = pathname.match(/^\/api\/servers\/([^/]+)\/analytics$/);
  if (srvAnalyticsMatch && method === 'GET') {
    const srv = db.servers.find((s) => s.id === srvAnalyticsMatch[1]);
    if (!srv || !srv.memberIds.includes(currentUser.id)) return jsonRes(404, { error: 'Server not found.' });
    const srvChannels = db.channels.filter((c) => c.serverId === srv.id);
    const chIds = new Set(srvChannels.map((c) => c.id));
    const srvMessages = db.messages.filter((m) => m.targetType === 'channel' && chIds.has(m.targetId));
    const last24h = Date.now() - 24 * 60 * 60 * 1000;
    const messages24h = srvMessages.filter((m) => new Date(m.createdAt).getTime() >= last24h).length;
    return jsonRes(200, {
      analytics: {
        memberCount: srv.memberIds.length,
        channelCount: srvChannels.length,
        totalMessages: srvMessages.length,
        messages24h,
        boostCount: srv.boostCount || 0,
        boostLevel: srv.boostLevel || 0,
        rolesCount: db.serverRoles.filter((r) => r.serverId === srv.id).length,
      },
    });
  }

  const srvBackupMatch = pathname.match(/^\/api\/servers\/([^/]+)\/backup$/);
  if (srvBackupMatch && method === 'GET') {
    const srv = db.servers.find((s) => s.id === srvBackupMatch[1]);
    if (!srv || srv.ownerId !== currentUser.id) return jsonRes(403, { error: 'Only server owner can export backup.' });
    return jsonRes(200, {
      backup: {
        exportedAt: new Date().toISOString(),
        server: {
          name: srv.name,
          welcomeMessage: srv.welcomeMessage,
          iconColor: srv.iconColor,
          themeAccent: srv.themeAccent,
          autoModKeywords: srv.autoModKeywords,
        },
        categories: db.categories.filter((c) => c.serverId === srv.id),
        channels: db.channels.filter((c) => c.serverId === srv.id),
        roles: db.serverRoles.filter((r) => r.serverId === srv.id),
      },
    });
  }

  const srvRestoreMatch = pathname.match(/^\/api\/servers\/([^/]+)\/restore$/);
  if (srvRestoreMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === srvRestoreMatch[1]);
    if (!srv || srv.ownerId !== currentUser.id) return jsonRes(403, { error: 'Only server owner can restore backup.' });
    const backup = body.backup as {
      server?: { welcomeMessage?: string; iconColor?: string; autoModKeywords?: string[] };
      channels?: Array<{ name: string; description: string; type?: ChannelType; permission?: ChannelPermission }>;
    };
    if (!backup || typeof backup !== 'object') return jsonRes(400, { error: 'Invalid backup payload.' });
    if (backup.server?.welcomeMessage) srv.welcomeMessage = backup.server.welcomeMessage.slice(0, 300);
    if (backup.server?.iconColor) srv.iconColor = backup.server.iconColor.slice(0, 16);
    if (Array.isArray(backup.server?.autoModKeywords)) srv.autoModKeywords = backup.server.autoModKeywords.slice(0, 40);
    if (Array.isArray(backup.channels)) {
      const existingNames = new Set(db.channels.filter((c) => c.serverId === srv.id).map((c) => c.name));
      for (const ch of backup.channels.slice(0, 20)) {
        if (!ch.name || existingNames.has(ch.name)) continue;
        const created: ChannelRecord = {
          id: newId('chn'),
          serverId: srv.id,
          type: ch.type === 'voice' ? 'voice' : 'text',
          name: String(ch.name).slice(0, 32),
          description: String(ch.description || '').slice(0, 160),
          permission: ch.permission === 'owner_only' ? 'owner_only' : 'everyone',
          createdAt: new Date().toISOString(),
        };
        db.channels.push(created);
        adapter.broadcastToUsers(srv.memberIds, { type: 'channel:created', channel: created });
      }
    }
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
    return jsonRes(200, { restored: true, server: srv });
  }

  // Channels Create / Update / Delete (including Voice & Temporary channels)
  const chCreateMatch = pathname.match(/^\/api\/servers\/([^/]+)\/channels$/);
  if (chCreateMatch && method === 'POST') {
    const srv = db.servers.find((s) => s.id === chCreateMatch[1]);
    if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_channels')) {
      return jsonRes(403, { error: 'Only server owner or managers can create channels.' });
    }
    const type: ChannelType = body.type === 'voice' ? 'voice' : 'text';
    const rawName = String(body.name || '').trim();
    const name = type === 'text' ? rawName.toLowerCase().replace(/\s+/g, '-').slice(0, 32) : rawName.slice(0, 32);
    if (name.length < 1) return jsonRes(400, { error: 'Channel name is required.' });
    const isTemporary = Boolean(body.isTemporary);
    const ttlMinutes = Math.min(1440, Math.max(5, Number(body.ttlMinutes) || 60));
    const channel: ChannelRecord = {
      id: newId('chn'),
      serverId: srv.id,
      categoryId: typeof body.categoryId === 'string' && body.categoryId ? body.categoryId : null,
      type,
      name,
      description: String(body.description || '').trim().slice(0, 160),
      permission: body.permission === 'owner_only' ? 'owner_only' : 'everyone',
      isTemporary,
      expiresAt: isTemporary ? new Date(Date.now() + ttlMinutes * 60_000).toISOString() : null,
      createdAt: new Date().toISOString(),
    };
    db.channels.push(channel);
    appendAuditLog(db, currentUser, 'channel.created', 'channel', channel.id, `#${channel.name}`, `Server: ${srv.name} (${type})`);
    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, { type: 'channel:created', channel });
    return jsonRes(201, { channel });
  }

  const chSingleMatch = pathname.match(/^\/api\/channels\/([^/]+)$/);
  if (chSingleMatch && (method === 'PATCH' || method === 'DELETE')) {
    const chn = db.channels.find((c) => c.id === chSingleMatch[1]);
    if (!chn) return jsonRes(404, { error: 'Channel not found.' });
    const srv = db.servers.find((s) => s.id === chn.serverId);
    if (!srv || !hasServerPermission(db, srv, currentUser.id, 'manage_channels')) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    if (method === 'PATCH') {
      if (typeof body.name === 'string' && body.name.trim()) {
        chn.name =
          chn.type === 'text'
            ? body.name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 32)
            : body.name.trim().slice(0, 32);
      }
      if (typeof body.description === 'string') chn.description = body.description.trim().slice(0, 160);
      if (body.permission === 'everyone' || body.permission === 'owner_only') chn.permission = body.permission;
      if (body.categoryId !== undefined) chn.categoryId = body.categoryId ? String(body.categoryId) : null;
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, { type: 'channel:updated', channel: chn });
      return jsonRes(200, { channel: chn });
    }
    if (method === 'DELETE') {
      if (db.channels.filter((c) => c.serverId === srv.id).length <= 1) {
        return jsonRes(400, { error: 'A server must keep at least one channel.' });
      }
      db.channels = db.channels.filter((c) => c.id !== chn.id);
      db.messages = db.messages.filter((m) => !(m.targetType === 'channel' && m.targetId === chn.id));
      appendAuditLog(db, currentUser, 'channel.deleted', 'channel', chn.id, `#${chn.name}`, `Server: ${srv.name}`);
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, { type: 'channel:deleted', serverId: srv.id, channelId: chn.id });
      return jsonRes(200, { deleted: true, channelId: chn.id });
    }
  }

  return null;
}
