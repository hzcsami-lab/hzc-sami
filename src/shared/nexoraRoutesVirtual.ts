import type {
  CardTradeHistoryRecord,
  CardTradeRecord,
  ConstellationFriendNode,
  ConstellationPrefs,
  ConstellationThemeId,
  MemoryCapsuleAttachment,
  MemoryCapsuleRecord,
  OwnedTradingCard,
  PlanetOrbitStyle,
  PopulatedOwnedTradingCard,
  PublicMemoryCapsule,
  ServerRecord,
  TradingCardCategory,
  TradingCardDefinition,
  TradingCardRarity,
  UniversePlanetSummary,
} from '../types.ts';
import {
  DEFAULT_CONSTELLATION_PREFS,
  PLANET_ICONS,
  PLANET_ORBIT_STYLES,
  PLANET_THEMES,
} from './cardCatalog.ts';
import {
  formatNexoraId,
  hasServerPermission,
  isVerifiedOwnerAccount,
  sanitizeHttpUrl,
  sanitizeSlug,
  SERVER_COLOR_LIST,
  toPublicUser,
  type DatabaseSchema,
  type StoredUser,
} from './nexoraCore.ts';
import {
  appendAuditLog,
  authenticateRequest,
  createUserNotification,
  generateInviteCode,
  GLOBAL_RATE_LIMITER,
  grantXpServerSide,
  jsonRes,
  newId,
  processDueScheduledAndTempItems,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';

function isBlockedBetween(db: DatabaseSchema, a: string, b: string): boolean {
  const aBlocked = db.userBlocks[a] || [];
  const bBlocked = db.userBlocks[b] || [];
  return aBlocked.includes(b) || bBlocked.includes(a);
}

function areAcceptedFriends(db: DatabaseSchema, a: string, b: string): { isFriend: boolean; friendshipId?: string; createdAt?: string } {
  const rec = db.friendships.find(
    (f) =>
      f.status === 'accepted' &&
      ((f.requesterId === a && f.recipientId === b) || (f.requesterId === b && f.recipientId === a))
  );
  if (!rec) return { isFriend: false };
  return { isFriend: true, friendshipId: rec.id, createdAt: rec.createdAt };
}

function buildPlanetSummary(
  db: DatabaseSchema,
  srv: ServerRecord,
  currentUserId: string,
  onlineIds: Set<string>
): UniversePlanetSummary {
  const owner = db.users.find((u) => u.id === srv.ownerId);
  const channelIds = new Set(db.channels.filter((c) => c.serverId === srv.id).map((c) => c.id));
  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  let recentMessageCount24h = 0;
  for (const msg of db.messages) {
    if (msg.targetType === 'channel' && channelIds.has(msg.targetId)) {
      if (new Date(msg.createdAt).getTime() >= cutoff24h) {
        recentMessageCount24h++;
      }
    }
  }
  let onlineCount = 0;
  for (const mid of srv.memberIds) {
    const member = db.users.find((u) => u.id === mid);
    if (member && onlineIds.has(mid) && member.statusPreference !== 'offline') {
      onlineCount++;
    }
  }
  const modIds = Array.isArray(srv.planetModeratorIds) ? srv.planetModeratorIds : [];
  const isOwner = srv.ownerId === currentUserId;
  const isModerator =
    !isOwner &&
    (modIds.includes(currentUserId) ||
      hasServerPermission(db, srv, currentUserId, 'manage_channels'));

  return {
    server: srv,
    ownerUsername: owner?.username || 'Community Lead',
    memberCount: srv.memberIds.length,
    onlineCount,
    recentMessageCount24h,
    isMember: srv.memberIds.includes(currentUserId),
    canCustomize: isOwner || isModerator,
    isOwner,
    isModerator,
    planetTheme: srv.planetTheme || PLANET_THEMES[0].id,
    planetIcon: srv.planetIcon || PLANET_ICONS[0],
    planetBackdrop: srv.planetBackdrop || 'deep_space',
    planetOrbitStyle: (srv.planetOrbitStyle as PlanetOrbitStyle) || 'ringed',
    planetModeratorIds: modIds,
  };
}

function toPublicCapsule(
  db: DatabaseSchema,
  cap: MemoryCapsuleRecord,
  nowMs: number
): PublicMemoryCapsule {
  const creator = db.users.find((u) => u.id === cap.creatorId);
  const isLocked = new Date(cap.unlockAt).getTime() > nowMs;
  const recipients = (cap.recipientIds || [])
    .map((rid) => db.users.find((u) => u.id === rid))
    .filter((u): u is StoredUser => Boolean(u))
    .map((u) => ({
      id: u.id,
      username: u.username,
      avatarUrl: u.avatarUrl,
      nexoraId: u.nexoraId,
    }));

  return {
    id: cap.id,
    creatorId: cap.creatorId,
    creatorUsername: creator?.username || 'NEXORA Member',
    creatorAvatarUrl: creator?.avatarUrl || '',
    creatorNexoraId: creator?.nexoraId || 'NXR-00000',
    title: cap.title,
    description: cap.description,
    visibility: cap.visibility,
    recipients,
    unlockAt: cap.unlockAt,
    createdAt: cap.createdAt,
    isLocked,
    attachmentCount: cap.attachments.length,
    hasTextContent: Boolean(cap.content && cap.content.trim().length > 0),
    content: isLocked ? null : cap.content,
    attachments: isLocked ? [] : cap.attachments,
  };
}

function populateOwnedCards(
  db: DatabaseSchema,
  ownerId: string
): PopulatedOwnedTradingCard[] {
  const defMap = new Map(db.tradingCards.map((c) => [c.id, c]));
  const result: PopulatedOwnedTradingCard[] = [];
  for (const owned of db.userTradingCards || []) {
    if (owned.ownerUserId !== ownerId) continue;
    const def = defMap.get(owned.cardId);
    if (!def) continue;
    result.push({ ...owned, definition: def });
  }
  return result.sort((a, b) => b.acquiredAt.localeCompare(a.acquiredAt));
}

function isCardClaimWindowOpen(card: TradingCardDefinition, nowMs: number): boolean {
  if (!card.active) return false;
  if (card.releaseStartsAt && new Date(card.releaseStartsAt).getTime() > nowMs) return false;
  if (card.releaseEndsAt && new Date(card.releaseEndsAt).getTime() < nowMs) return false;
  if (card.maxSupply !== null && card.claimedCount >= card.maxSupply) return false;
  return true;
}

const VALID_CARD_CATEGORIES: TradingCardCategory[] = [
  'member',
  'achievement',
  'event',
  'seasonal',
  'special_edition',
  'community',
];

const VALID_CARD_RARITIES: TradingCardRarity[] = [
  'common',
  'rare',
  'epic',
  'legendary',
  'exclusive',
];

const VALID_CONSTELLATION_THEMES: ConstellationThemeId[] = [
  'nebula_violet',
  'deep_azure',
  'solar_gold',
  'polar_cyan',
];

export async function handleVirtualRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { method, pathname } = req;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const db = adapter.getDb();

  const auth = await authenticateRequest(req, adapter);
  if (!auth) {
    if (
      pathname.startsWith('/api/universe') ||
      pathname.startsWith('/api/constellation') ||
      pathname.startsWith('/api/capsules') ||
      pathname.startsWith('/api/cards') ||
      pathname.startsWith('/api/owner/cards')
    ) {
      return jsonRes(401, { error: 'Authentication required.' });
    }
    return null;
  }

  const currentUser = auth.user;
  const isOwner = isVerifiedOwnerAccount(db, currentUser);
  const onlineIds = adapter.getOnlineUserIds();

  // =========================================================================
  // PHASE 1 — NEXORA UNIVERSE
  // =========================================================================
  if (pathname === '/api/universe/planets' && method === 'GET') {
    const planets: UniversePlanetSummary[] = db.servers
      .filter((srv) => {
        if (srv.status !== 'active') return false;
        if ((srv.bannedIds || []).includes(currentUser.id)) return false;
        return srv.visibility === 'public' || srv.memberIds.includes(currentUser.id);
      })
      .map((srv) => buildPlanetSummary(db, srv, currentUser.id, onlineIds))
      .sort((a, b) => {
        if (a.isMember !== b.isMember) return a.isMember ? -1 : 1;
        return b.memberCount - a.memberCount;
      });

    return jsonRes(200, {
      planets,
      themes: PLANET_THEMES,
      icons: PLANET_ICONS,
      orbitStyles: PLANET_ORBIT_STYLES,
    });
  }

  if (pathname === '/api/universe/planets' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`planet:create:${currentUser.id}`, 6, 60 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Please wait ${rl.retryAfterSec}s before creating another planet.` });
    }

    const name = String(body.name || '').trim();
    const description = String(body.description || '').trim().slice(0, 260);
    const visibility = body.visibility === 'private' ? 'private' : 'public';
    const planetTheme = PLANET_THEMES.some((t) => t.id === body.planetTheme)
      ? String(body.planetTheme)
      : PLANET_THEMES[0].id;
    const planetIcon =
      typeof body.planetIcon === 'string' && PLANET_ICONS.includes(body.planetIcon)
        ? body.planetIcon
        : PLANET_ICONS[0];
    const planetOrbitStyle = PLANET_ORBIT_STYLES.some((o) => o.id === body.planetOrbitStyle)
      ? (String(body.planetOrbitStyle) as PlanetOrbitStyle)
      : 'ringed';

    if (name.length < 2 || name.length > 36) {
      return jsonRes(400, { error: 'Planet name must be between 2 and 36 characters.' });
    }

    const themeObj = PLANET_THEMES.find((t) => t.id === planetTheme) || PLANET_THEMES[0];
    const srvId = newId('srv');
    const createdAt = new Date().toISOString();
    const slug = `${sanitizeSlug(name) || 'planet'}-${srvId.slice(-4)}`;

    const server: ServerRecord = {
      id: srvId,
      name,
      iconUrl: null,
      iconColor: SERVER_COLOR_LIST[db.servers.length % SERVER_COLOR_LIST.length],
      themeAccent: themeObj.id,
      slug,
      category: 'Community',
      description: description || `${name} community planet in NEXORA Universe.`,
      ownerId: currentUser.id,
      visibility,
      status: 'active',
      inviteCode: generateInviteCode(),
      memberIds: [currentUser.id],
      memberRoles: {},
      bannedIds: [],
      timeoutUntil: {},
      autoModKeywords: [],
      rules: [],
      acceptedRulesUserIds: [currentUser.id],
      boostCount: 0,
      boostLevel: 0,
      planetTheme,
      planetIcon,
      planetBackdrop: 'deep_space',
      planetOrbitStyle,
      planetModeratorIds: [],
      createdAt,
    };

    const catGeneral = {
      id: newId('cat'),
      serverId: srvId,
      name: 'Planet Deck',
      position: 0,
      createdAt,
    };
    const defaultRole = {
      id: `role_default_${srvId}`,
      serverId: srvId,
      name: 'Member',
      color: '#94A3B8',
      position: 0,
      permissions: ['send_messages'] as const,
      isDefault: true,
      createdAt,
    };
    const chGeneral = {
      id: newId('chn'),
      serverId: srvId,
      categoryId: catGeneral.id,
      type: 'text' as const,
      name: 'general-orbit',
      description: `Main lounge for ${name}.`,
      permission: 'everyone' as const,
      position: 0,
      createdAt,
    };
    const chVoice = {
      id: newId('chn'),
      serverId: srvId,
      categoryId: catGeneral.id,
      type: 'voice' as const,
      name: 'orbital-voice',
      description: 'Live planet voice comms.',
      permission: 'everyone' as const,
      position: 1,
      createdAt,
    };

    db.servers.push(server);
    db.categories.push(catGeneral);
    db.serverRoles.push({ ...defaultRole, permissions: [...defaultRole.permissions] });
    db.channels.push(chGeneral, chVoice);
    currentUser.stats.serversJoined = (currentUser.stats.serversJoined || 0) + 1;
    grantXpServerSide(db, currentUser, 35, adapter);
    await adapter.saveDb(db);

    adapter.broadcastToUsers([currentUser.id], {
      type: 'server:created',
      server,
      channels: [chGeneral, chVoice],
      categories: [catGeneral],
      roles: [{ ...defaultRole, permissions: [...defaultRole.permissions] }],
    });

    return jsonRes(201, {
      planet: buildPlanetSummary(db, server, currentUser.id, onlineIds),
      server,
      channels: [chGeneral, chVoice],
    });
  }

  const planetUpdateMatch = pathname.match(/^\/api\/universe\/planets\/([^/]+)$/);
  if (planetUpdateMatch && method === 'PATCH') {
    const serverId = planetUpdateMatch[1];
    const srv = db.servers.find((s) => s.id === serverId && s.status === 'active');
    if (!srv) return jsonRes(404, { error: 'Planet space not found.' });

    const isPlanetOwner = srv.ownerId === currentUser.id;
    const isPlanetMod =
      (srv.planetModeratorIds || []).includes(currentUser.id) ||
      hasServerPermission(db, srv, currentUser.id, 'manage_channels');

    if (!isPlanetOwner && !isPlanetMod) {
      return jsonRes(403, { error: 'Only the planet owner or authorized moderators can customize this planet.' });
    }

    if (typeof body.name === 'string') {
      const nextName = body.name.trim();
      if (nextName.length < 2 || nextName.length > 36) {
        return jsonRes(400, { error: 'Planet name must be 2–36 characters.' });
      }
      srv.name = nextName;
    }
    if (typeof body.description === 'string') {
      srv.description = body.description.trim().slice(0, 260);
    }
    if (body.visibility === 'public' || body.visibility === 'private') {
      if (!isPlanetOwner) {
        return jsonRes(403, { error: 'Only the planet owner can switch public/private access.' });
      }
      srv.visibility = body.visibility;
    }
    if (typeof body.planetTheme === 'string' && PLANET_THEMES.some((t) => t.id === body.planetTheme)) {
      srv.planetTheme = body.planetTheme;
    }
    if (typeof body.planetIcon === 'string' && PLANET_ICONS.includes(body.planetIcon)) {
      srv.planetIcon = body.planetIcon;
    }
    if (typeof body.planetBackdrop === 'string') {
      srv.planetBackdrop = body.planetBackdrop.trim().slice(0, 32) || 'deep_space';
    }
    if (
      typeof body.planetOrbitStyle === 'string' &&
      PLANET_ORBIT_STYLES.some((o) => o.id === body.planetOrbitStyle)
    ) {
      srv.planetOrbitStyle = body.planetOrbitStyle as PlanetOrbitStyle;
    }
    if (Array.isArray(body.planetModeratorIds)) {
      if (!isPlanetOwner) {
        return jsonRes(403, { error: 'Only the planet owner can assign or remove planet moderators.' });
      }
      const allowedMembers = new Set(srv.memberIds.filter((id) => id !== srv.ownerId));
      srv.planetModeratorIds = Array.from(
        new Set(body.planetModeratorIds.map((id) => String(id)).filter((id) => allowedMembers.has(id)))
      ).slice(0, 12);
    }

    await adapter.saveDb(db);
    adapter.broadcastToUsers(srv.memberIds, { type: 'server:updated', server: srv });
    return jsonRes(200, {
      planet: buildPlanetSummary(db, srv, currentUser.id, onlineIds),
    });
  }

  const planetJoinMatch = pathname.match(/^\/api\/universe\/planets\/([^/]+)\/join$/);
  if (planetJoinMatch && method === 'POST') {
    const serverId = planetJoinMatch[1];
    const srv = db.servers.find((s) => s.id === serverId && s.status === 'active');
    if (!srv) return jsonRes(404, { error: 'Planet space not found.' });
    if ((srv.bannedIds || []).includes(currentUser.id)) {
      return jsonRes(403, { error: 'You are restricted from entering this planet.' });
    }

    if (srv.memberIds.includes(currentUser.id)) {
      const channels = db.channels.filter((c) => c.serverId === srv.id);
      return jsonRes(200, {
        alreadyMember: true,
        server: srv,
        channels,
        planet: buildPlanetSummary(db, srv, currentUser.id, onlineIds),
      });
    }

    if (srv.visibility === 'private') {
      const suppliedCode = String(body.inviteCode || '').trim().toUpperCase();
      if (!suppliedCode) {
        return jsonRes(403, { error: 'This is a private planet. An invitation code is required to enter.' });
      }
      const directMatch = srv.inviteCode.toUpperCase() === suppliedCode;
      const customInv = db.serverInvites.find(
        (i) => i.serverId === srv.id && i.code.toUpperCase() === suppliedCode
      );
      if (!directMatch && !customInv) {
        return jsonRes(403, { error: 'Invalid invitation code for this private planet.' });
      }
      if (customInv) {
        if (customInv.expiresAt && new Date(customInv.expiresAt).getTime() <= Date.now()) {
          return jsonRes(410, { error: 'This invitation code has expired.' });
        }
        if (customInv.maxUses !== null && customInv.uses >= customInv.maxUses) {
          return jsonRes(410, { error: 'This invitation code has reached its usage limit.' });
        }
        customInv.uses += 1;
      }
    }

    srv.memberIds.push(currentUser.id);
    currentUser.stats.serversJoined = (currentUser.stats.serversJoined || 0) + 1;
    grantXpServerSide(db, currentUser, 15, adapter);
    await adapter.saveDb(db);

    const channels = db.channels.filter((c) => c.serverId === srv.id);
    const categories = db.categories.filter((c) => c.serverId === srv.id);
    const roles = db.serverRoles.filter((r) => r.serverId === srv.id);
    const pubMember = toPublicUser(db, currentUser, onlineIds);
    adapter.broadcastToUsers(srv.memberIds, {
      type: 'server:member_joined',
      server: srv,
      member: pubMember,
    });

    return jsonRes(200, {
      server: srv,
      channels,
      categories,
      roles,
      planet: buildPlanetSummary(db, srv, currentUser.id, onlineIds),
    });
  }

  // Join any private planet purely by invite code directly from Universe Galaxy
  if (pathname === '/api/universe/join-by-code' && method === 'POST') {
    const rawCode = String(body.inviteCode || '').trim().toUpperCase();
    if (!rawCode) return jsonRes(400, { error: 'Invitation code is required.' });

    let srv = db.servers.find((s) => s.status === 'active' && s.inviteCode.toUpperCase() === rawCode);
    let customInv = undefined as (typeof db.serverInvites)[number] | undefined;
    if (!srv) {
      customInv = db.serverInvites.find((i) => i.code.toUpperCase() === rawCode);
      if (customInv) {
        srv = db.servers.find((s) => s.id === customInv!.serverId && s.status === 'active');
      }
    }
    if (!srv) return jsonRes(404, { error: 'No planet found matching that invitation code.' });
    if ((srv.bannedIds || []).includes(currentUser.id)) {
      return jsonRes(403, { error: 'You are restricted from entering this planet.' });
    }
    if (customInv) {
      if (customInv.expiresAt && new Date(customInv.expiresAt).getTime() <= Date.now()) {
        return jsonRes(410, { error: 'This invitation code has expired.' });
      }
      if (customInv.maxUses !== null && customInv.uses >= customInv.maxUses) {
        return jsonRes(410, { error: 'This invitation code has reached its usage limit.' });
      }
    }
    if (!srv.memberIds.includes(currentUser.id)) {
      if (customInv) customInv.uses += 1;
      srv.memberIds.push(currentUser.id);
      currentUser.stats.serversJoined = (currentUser.stats.serversJoined || 0) + 1;
      grantXpServerSide(db, currentUser, 15, adapter);
      await adapter.saveDb(db);
      adapter.broadcastToUsers(srv.memberIds, {
        type: 'server:member_joined',
        server: srv,
        member: toPublicUser(db, currentUser, onlineIds),
      });
    }
    const channels = db.channels.filter((c) => c.serverId === srv.id);
    return jsonRes(200, {
      server: srv,
      channels,
      planet: buildPlanetSummary(db, srv, currentUser.id, onlineIds),
    });
  }

  // =========================================================================
  // PHASE 2 — FRIEND CONSTELLATION
  // =========================================================================
  if (pathname === '/api/constellation' && method === 'GET') {
    const acceptedFriendships = db.friendships.filter(
      (f) =>
        f.status === 'accepted' &&
        (f.requesterId === currentUser.id || f.recipientId === currentUser.id)
    );

    const nodes: ConstellationFriendNode[] = [];
    const validFriendList: Array<{ user: StoredUser; friendshipId: string; connectedSince: string }> = [];

    for (const f of acceptedFriendships) {
      const friendId = f.requesterId === currentUser.id ? f.recipientId : f.requesterId;
      if (isBlockedBetween(db, currentUser.id, friendId)) continue;
      const friendUser = db.users.find((u) => u.id === friendId && !u.isBanned);
      if (!friendUser) continue;
      validFriendList.push({ user: friendUser, friendshipId: f.id, connectedSince: f.createdAt });
    }

    // Sort online friends closer/earlier, deterministic layout angles (no location tracking)
    validFriendList.sort((a, b) => a.user.username.localeCompare(b.user.username));
    const total = Math.max(1, validFriendList.length);
    for (let i = 0; i < validFriendList.length; i++) {
      const item = validFriendList[i];
      const pub = toPublicUser(db, item.user, onlineIds, false);
      const isOnline = pub.effectiveStatus !== 'offline';
      const angleDeg = (i / total) * 360 - 90;
      const ringOffset = (i % 3) * 0.14;
      const distanceRatio = isOnline ? 0.38 + ringOffset * 0.7 : 0.62 + ringOffset;
      nodes.push({
        user: pub,
        friendshipId: item.friendshipId,
        connectedSince: item.connectedSince,
        angleDeg,
        distanceRatio: Math.min(0.92, distanceRatio),
      });
    }

    const prefs: ConstellationPrefs =
      db.constellationPrefsByUser[currentUser.id] || { ...DEFAULT_CONSTELLATION_PREFS };

    return jsonRes(200, {
      centerUser: toPublicUser(db, currentUser, onlineIds, true),
      friends: nodes,
      prefs,
    });
  }

  if (pathname === '/api/constellation/preferences' && method === 'PUT') {
    const existing = db.constellationPrefsByUser[currentUser.id] || { ...DEFAULT_CONSTELLATION_PREFS };
    const nextTheme = VALID_CONSTELLATION_THEMES.includes(body.theme as ConstellationThemeId)
      ? (body.theme as ConstellationThemeId)
      : existing.theme;
    const showLines = typeof body.showLines === 'boolean' ? body.showLines : existing.showLines;
    const starSize =
      body.starSize === 'compact' || body.starSize === 'standard' || body.starSize === 'large'
        ? body.starSize
        : existing.starSize;

    const updated: ConstellationPrefs = { theme: nextTheme, showLines, starSize };
    db.constellationPrefsByUser[currentUser.id] = updated;
    await adapter.saveDb(db);
    return jsonRes(200, { prefs: updated });
  }

  // =========================================================================
  // PHASE 3 — MEMORY CAPSULE
  // =========================================================================
  if (pathname === '/api/capsules' && method === 'GET') {
    await processDueScheduledAndTempItems(adapter);
    const nowMs = Date.now();

    const visibleCapsules = (db.memoryCapsules || [])
      .filter((cap) => {
        if (cap.creatorId === currentUser.id) return true;
        if (cap.visibility === 'shared' && (cap.recipientIds || []).includes(currentUser.id)) {
          return !isBlockedBetween(db, cap.creatorId, currentUser.id);
        }
        return false;
      })
      .sort((a, b) => new Date(a.unlockAt).getTime() - new Date(b.unlockAt).getTime())
      .map((cap) => toPublicCapsule(db, cap, nowMs));

    return jsonRes(200, { capsules: visibleCapsules });
  }

  if (pathname === '/api/capsules' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`capsule:create:${currentUser.id}`, 12, 60 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Rate limit reached. Try again in ${rl.retryAfterSec}s.` });
    }

    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim().slice(0, 280);
    const content = String(body.content || '').trim().slice(0, 4000);
    const visibility = body.visibility === 'shared' ? 'shared' : 'private';
    const unlockAtRaw = String(body.unlockAt || '').trim();

    if (title.length < 2 || title.length > 80) {
      return jsonRes(400, { error: 'Capsule title must be between 2 and 80 characters.' });
    }
    const unlockDate = new Date(unlockAtRaw);
    if (!unlockAtRaw || Number.isNaN(unlockDate.getTime())) {
      return jsonRes(400, { error: 'Please select a valid future unlock date and time.' });
    }
    if (unlockDate.getTime() <= Date.now() + 30 * 1000) {
      return jsonRes(400, { error: 'Unlock time must be at least 1 minute in the future.' });
    }

    const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 5) : [];
    const attachments: MemoryCapsuleAttachment[] = [];
    for (const item of rawAttachments) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const url = sanitizeHttpUrl(typeof obj.url === 'string' ? obj.url : null, true);
      if (!url) return jsonRes(400, { error: 'Invalid uploaded media URL in capsule.' });
      const mimeType = String(obj.mimeType || '').toLowerCase();
      const allowedImage = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(mimeType);
      const allowedVideo = ['video/mp4', 'video/webm'].includes(mimeType);
      if (!allowedImage && !allowedVideo) {
        return jsonRes(400, { error: 'Memory Capsules only accept PNG, JPG, WEBP, GIF images or MP4/WEBM videos.' });
      }
      attachments.push({
        id: newId('catt'),
        url,
        name: String(obj.name || 'memory-media').slice(0, 80),
        mimeType,
        sizeBytes: Number(obj.sizeBytes || 0),
        mediaType: allowedVideo ? 'video' : 'image',
      });
    }

    if (!content && attachments.length === 0) {
      return jsonRes(400, { error: 'Add a written message or upload a photo/video to seal your capsule.' });
    }

    let recipientIds: string[] = [];
    if (visibility === 'shared') {
      const requestedIds = Array.isArray(body.recipientIds)
        ? Array.from(new Set(body.recipientIds.map((id) => String(id))))
        : [];
      for (const rid of requestedIds) {
        if (rid === currentUser.id) continue;
        if (isBlockedBetween(db, currentUser.id, rid)) continue;
        if (areAcceptedFriends(db, currentUser.id, rid).isFriend) {
          recipientIds.push(rid);
        }
      }
      recipientIds = recipientIds.slice(0, 20);
      if (recipientIds.length === 0) {
        return jsonRes(400, { error: 'Shared capsules require at least one accepted friend recipient.' });
      }
    }

    const record: MemoryCapsuleRecord = {
      id: newId('cap'),
      creatorId: currentUser.id,
      title,
      description,
      content,
      attachments,
      visibility,
      recipientIds,
      unlockAt: unlockDate.toISOString(),
      createdAt: new Date().toISOString(),
      unlockedNotifiedAt: null,
    };

    db.memoryCapsules.unshift(record);
    grantXpServerSide(db, currentUser, 20, adapter);

    if (visibility === 'shared' && recipientIds.length > 0) {
      createUserNotification(db, adapter, recipientIds, {
        kind: 'capsule',
        title: `New Shared Memory Capsule from ${currentUser.username}`,
        body: `"${title}" is sealed until ${unlockDate.toLocaleDateString()}.`,
        linkSpace: 'capsules',
        linkTargetId: record.id,
      });
    }

    await adapter.saveDb(db);
    return jsonRes(201, { capsule: toPublicCapsule(db, record, Date.now()) });
  }

  const capsuleDeleteMatch = pathname.match(/^\/api\/capsules\/([^/]+)$/);
  if (capsuleDeleteMatch && method === 'DELETE') {
    const capId = capsuleDeleteMatch[1];
    const cap = db.memoryCapsules.find((c) => c.id === capId);
    if (!cap) return jsonRes(404, { error: 'Memory Capsule not found.' });
    if (cap.creatorId !== currentUser.id) {
      return jsonRes(403, { error: 'Only the creator of a Memory Capsule can delete it.' });
    }
    db.memoryCapsules = db.memoryCapsules.filter((c) => c.id !== capId);
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true, capsuleId: capId });
  }

  // =========================================================================
  // PHASE 4 — DIGITAL TRADING CARDS
  // =========================================================================
  if (pathname === '/api/cards/catalog' && method === 'GET') {
    const nowMs = Date.now();
    const myOwned = populateOwnedCards(db, currentUser.id);
    const ownedCardIds = new Set(myOwned.map((c) => c.cardId));
    const cards = (db.tradingCards || []).filter((c) => c.active || ownedCardIds.has(c.id));

    return jsonRes(200, {
      cards: cards.map((card) => ({
        ...card,
        ownedCount: myOwned.filter((o) => o.cardId === card.id).length,
        isAvailableNow: card.claimable && isCardClaimWindowOpen(card, nowMs),
      })),
      totalActiveCards: (db.tradingCards || []).filter((c) => c.active).length,
      uniqueCollectedCount: ownedCardIds.size,
    });
  }

  if (pathname === '/api/cards/collection' && method === 'GET') {
    const collection = populateOwnedCards(db, currentUser.id);
    const trades = (db.cardTrades || [])
      .filter((t) => t.requesterId === currentUser.id || t.recipientId === currentUser.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const history = (db.cardTradeHistory || [])
      .filter((h) => h.requesterId === currentUser.id || h.recipientId === currentUser.id)
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt));

    return jsonRes(200, {
      collection,
      featuredCardIds: currentUser.featuredCardIds || [],
      trades,
      history,
    });
  }

  const friendCardsMatch = pathname.match(/^\/api\/cards\/friends\/([^/]+)$/);
  if (friendCardsMatch && method === 'GET') {
    const friendId = friendCardsMatch[1];
    if (isBlockedBetween(db, currentUser.id, friendId)) {
      return jsonRes(403, { error: 'Cannot view cards for a blocked account.' });
    }
    if (!areAcceptedFriends(db, currentUser.id, friendId).isFriend) {
      return jsonRes(403, { error: 'You can only browse tradable collections of accepted friends.' });
    }
    const friend = db.users.find((u) => u.id === friendId && !u.isBanned);
    if (!friend) return jsonRes(404, { error: 'Friend not found.' });

    const cards = populateOwnedCards(db, friendId).filter(
      (c) => c.definition.tradable && !c.lockedInTradeId
    );
    return jsonRes(200, {
      friend: toPublicUser(db, friend, onlineIds),
      cards,
    });
  }

  const cardClaimMatch = pathname.match(/^\/api\/cards\/([^/]+)\/claim$/);
  if (cardClaimMatch && method === 'POST') {
    const cardId = cardClaimMatch[1];
    const card = db.tradingCards.find((c) => c.id === cardId);
    if (!card || !card.active) {
      return jsonRes(404, { error: 'This trading card is unavailable or does not exist.' });
    }
    if (!card.claimable) {
      return jsonRes(403, { error: 'This special card can only be distributed by NEXORA Platform Administration.' });
    }
    const nowMs = Date.now();
    if (card.releaseStartsAt && new Date(card.releaseStartsAt).getTime() > nowMs) {
      return jsonRes(403, { error: 'This limited release has not started yet.' });
    }
    if (card.releaseEndsAt && new Date(card.releaseEndsAt).getTime() < nowMs) {
      return jsonRes(410, { error: 'This limited-time card release has ended.' });
    }
    if (card.maxSupply !== null && card.claimedCount >= card.maxSupply) {
      return jsonRes(409, { error: 'All limited supply copies of this card have been claimed.' });
    }
    const alreadyOwned = db.userTradingCards.some(
      (o) => o.ownerUserId === currentUser.id && o.cardId === card.id
    );
    if (alreadyOwned) {
      return jsonRes(409, { error: 'You have already collected this card.' });
    }

    card.claimedCount += 1;
    const minted: OwnedTradingCard = {
      id: newId('ucard'),
      cardId: card.id,
      ownerUserId: currentUser.id,
      serialNumber: card.claimedCount,
      acquiredVia: 'claim',
      acquiredAt: new Date().toISOString(),
      lockedInTradeId: null,
    };
    db.userTradingCards.push(minted);
    grantXpServerSide(db, currentUser, 15, adapter);
    await adapter.saveDb(db);

    adapter.broadcastToUsers([currentUser.id], {
      type: 'cards:collection_updated',
      userId: currentUser.id,
    });

    return jsonRes(201, {
      ownedCard: { ...minted, definition: card },
    });
  }

  if (pathname === '/api/cards/featured' && method === 'PUT') {
    const rawIds = Array.isArray(body.cardIds) ? body.cardIds.map((id) => String(id)) : [];
    const ownedCardIds = new Set(
      db.userTradingCards.filter((o) => o.ownerUserId === currentUser.id).map((o) => o.cardId)
    );
    const validated: string[] = [];
    for (const cid of rawIds) {
      if (ownedCardIds.has(cid) && !validated.includes(cid)) {
        validated.push(cid);
      }
      if (validated.length >= 4) break;
    }

    currentUser.featuredCardIds = validated;
    await adapter.saveDb(db);

    const updatedPub = toPublicUser(db, currentUser, onlineIds, true);
    adapter.broadcastToAll({ type: 'user:updated', user: toPublicUser(db, currentUser, onlineIds, false) });
    return jsonRes(200, { featuredCardIds: validated, user: updatedPub });
  }

  if (pathname === '/api/cards/trades' && method === 'POST') {
    const rl = GLOBAL_RATE_LIMITER.check(`cards:trade:${currentUser.id}`, 15, 60 * 60 * 1000);
    if (!rl.allowed) {
      return jsonRes(429, { error: `Trade request limit reached. Try again in ${rl.retryAfterSec}s.` });
    }

    const recipientId = String(body.recipientId || '').trim();
    const offeredIds = Array.isArray(body.offeredUserCardIds)
      ? Array.from(new Set(body.offeredUserCardIds.map((id) => String(id))))
      : [];
    const requestedIds = Array.isArray(body.requestedUserCardIds)
      ? Array.from(new Set(body.requestedUserCardIds.map((id) => String(id))))
      : [];
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 160) : '';

    if (!recipientId || recipientId === currentUser.id) {
      return jsonRes(400, { error: 'Please select a valid friend to trade with.' });
    }
    if (isBlockedBetween(db, currentUser.id, recipientId)) {
      return jsonRes(403, { error: 'Cannot initiate trades with a blocked user.' });
    }
    if (!areAcceptedFriends(db, currentUser.id, recipientId).isFriend) {
      return jsonRes(403, { error: 'Trading is restricted to accepted friends.' });
    }
    const recipient = db.users.find((u) => u.id === recipientId && !u.isBanned);
    if (!recipient) return jsonRes(404, { error: 'Recipient account not found.' });

    if (offeredIds.length === 0 || requestedIds.length === 0) {
      return jsonRes(400, { error: 'Select at least one card to offer and one card to request.' });
    }
    if (offeredIds.length > 6 || requestedIds.length > 6) {
      return jsonRes(400, { error: 'Maximum 6 cards per side in a trade.' });
    }

    const defMap = new Map(db.tradingCards.map((c) => [c.id, c]));
    const offeredInstances: OwnedTradingCard[] = [];
    for (const ucid of offeredIds) {
      const inst = db.userTradingCards.find((o) => o.id === ucid);
      if (!inst || inst.ownerUserId !== currentUser.id) {
        return jsonRes(400, { error: 'You do not own one of the offered cards.' });
      }
      if (inst.lockedInTradeId) {
        return jsonRes(409, { error: 'One of your offered cards is already reserved in another pending trade.' });
      }
      const def = defMap.get(inst.cardId);
      if (!def || !def.active || !def.tradable) {
        return jsonRes(403, { error: `Card "${def?.title || inst.cardId}" is not tradable.` });
      }
      offeredInstances.push(inst);
    }

    const requestedInstances: OwnedTradingCard[] = [];
    for (const ucid of requestedIds) {
      const inst = db.userTradingCards.find((o) => o.id === ucid);
      if (!inst || inst.ownerUserId !== recipient.id) {
        return jsonRes(400, { error: 'Recipient no longer owns one of the requested cards.' });
      }
      if (inst.lockedInTradeId) {
        return jsonRes(409, { error: 'One of the requested cards is already reserved in a pending trade.' });
      }
      const def = defMap.get(inst.cardId);
      if (!def || !def.active || !def.tradable) {
        return jsonRes(403, { error: `Card "${def?.title || inst.cardId}" is not tradable.` });
      }
      requestedInstances.push(inst);
    }

    const now = new Date().toISOString();
    const tradeId = newId('trd');
    for (const inst of [...offeredInstances, ...requestedInstances]) {
      inst.lockedInTradeId = tradeId;
    }

    const summarize = (list: OwnedTradingCard[]) =>
      list.map((inst) => {
        const def = defMap.get(inst.cardId)!;
        return {
          userCardId: inst.id,
          cardId: def.id,
          title: def.title,
          rarity: def.rarity,
          serialNumber: inst.serialNumber,
        };
      });

    const trade: CardTradeRecord = {
      id: tradeId,
      requesterId: currentUser.id,
      requesterUsername: currentUser.username,
      requesterAvatarUrl: currentUser.avatarUrl,
      recipientId: recipient.id,
      recipientUsername: recipient.username,
      recipientAvatarUrl: recipient.avatarUrl,
      offeredUserCardIds: offeredIds,
      requestedUserCardIds: requestedIds,
      offeredCardSummaries: summarize(offeredInstances),
      requestedCardSummaries: summarize(requestedInstances),
      requesterConfirmed: false,
      recipientConfirmed: false,
      status: 'PENDING',
      note,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };

    db.cardTrades.unshift(trade);
    createUserNotification(db, adapter, [recipient.id], {
      kind: 'card_trade',
      title: `Card Trade Request from ${currentUser.username}`,
      body: `${currentUser.username} offered ${offeredIds.length} card(s) for ${requestedIds.length} card(s).`,
      linkSpace: 'cards',
      linkTargetId: trade.id,
    });
    await adapter.saveDb(db);

    adapter.broadcastToUsers([currentUser.id, recipient.id], {
      type: 'cards:trade_updated',
      trade,
    });

    return jsonRes(201, { trade });
  }

  const tradeRespondMatch = pathname.match(/^\/api\/cards\/trades\/([^/]+)\/respond$/);
  if (tradeRespondMatch && method === 'POST') {
    const tradeId = tradeRespondMatch[1];
    const trade = db.cardTrades.find((t) => t.id === tradeId);
    if (!trade) return jsonRes(404, { error: 'Trade request not found.' });

    const isRequester = trade.requesterId === currentUser.id;
    const isRecipient = trade.recipientId === currentUser.id;
    if (!isRequester && !isRecipient) {
      return jsonRes(403, { error: 'You are not a participant in this trade.' });
    }
    if (trade.status !== 'PENDING') {
      return jsonRes(409, { error: `This trade has already been finalized (${trade.status}).` });
    }

    const action = String(body.action || '');
    const unlockTradeCards = () => {
      for (const inst of db.userTradingCards) {
        if (inst.lockedInTradeId === trade.id) {
          inst.lockedInTradeId = null;
        }
      }
    };

    if (action === 'cancel' || action === 'reject') {
      if (action === 'cancel' && !isRequester) {
        return jsonRes(403, { error: 'Only the trade initiator can cancel.' });
      }
      trade.status = action === 'cancel' ? 'CANCELLED' : 'REJECTED';
      trade.updatedAt = new Date().toISOString();
      unlockTradeCards();

      const otherUserId = isRequester ? trade.recipientId : trade.requesterId;
      createUserNotification(db, adapter, [otherUserId], {
        kind: 'card_trade',
        title: `Trade ${trade.status === 'CANCELLED' ? 'Cancelled' : 'Declined'}`,
        body: `${currentUser.username} ${trade.status === 'CANCELLED' ? 'cancelled' : 'declined'} the card trade.`,
        linkSpace: 'cards',
        linkTargetId: trade.id,
      });

      await adapter.saveDb(db);
      adapter.broadcastToUsers([trade.requesterId, trade.recipientId], {
        type: 'cards:trade_updated',
        trade,
      });
      return jsonRes(200, { trade });
    }

    if (action !== 'confirm') {
      return jsonRes(400, { error: 'Invalid trade action. Use confirm, reject, or cancel.' });
    }

    if (isRequester) trade.requesterConfirmed = true;
    if (isRecipient) trade.recipientConfirmed = true;
    trade.updatedAt = new Date().toISOString();

    if (trade.requesterConfirmed && trade.recipientConfirmed) {
      // Atomic verification before transferring ownership
      const defMap = new Map(db.tradingCards.map((c) => [c.id, c]));
      const offeredInsts = trade.offeredUserCardIds.map((id) =>
        db.userTradingCards.find((o) => o.id === id)
      );
      const requestedInsts = trade.requestedUserCardIds.map((id) =>
        db.userTradingCards.find((o) => o.id === id)
      );

      const allValid =
        offeredInsts.every(
          (i) =>
            i &&
            i.ownerUserId === trade.requesterId &&
            i.lockedInTradeId === trade.id &&
            defMap.get(i.cardId)?.active &&
            defMap.get(i.cardId)?.tradable
        ) &&
        requestedInsts.every(
          (i) =>
            i &&
            i.ownerUserId === trade.recipientId &&
            i.lockedInTradeId === trade.id &&
            defMap.get(i.cardId)?.active &&
            defMap.get(i.cardId)?.tradable
        );

      if (!allValid) {
        trade.status = 'CANCELLED';
        unlockTradeCards();
        await adapter.saveDb(db);
        adapter.broadcastToUsers([trade.requesterId, trade.recipientId], {
          type: 'cards:trade_updated',
          trade,
        });
        return jsonRes(409, { error: 'Trade could not be completed because card eligibility changed.' });
      }

      const now = new Date().toISOString();
      for (const inst of offeredInsts) {
        if (!inst) continue;
        inst.ownerUserId = trade.recipientId;
        inst.acquiredVia = 'trade';
        inst.acquiredFromUserId = trade.requesterId;
        inst.acquiredAt = now;
        inst.lockedInTradeId = null;
      }
      for (const inst of requestedInsts) {
        if (!inst) continue;
        inst.ownerUserId = trade.requesterId;
        inst.acquiredVia = 'trade';
        inst.acquiredFromUserId = trade.recipientId;
        inst.acquiredAt = now;
        inst.lockedInTradeId = null;
      }

      // Clean featuredCardIds if a user traded away their only copy of a featured card
      for (const uid of [trade.requesterId, trade.recipientId]) {
        const u = db.users.find((x) => x.id === uid);
        if (u && Array.isArray(u.featuredCardIds)) {
          const remainingCardIds = new Set(
            db.userTradingCards.filter((o) => o.ownerUserId === uid).map((o) => o.cardId)
          );
          u.featuredCardIds = u.featuredCardIds.filter((cid) => remainingCardIds.has(cid));
        }
      }

      trade.status = 'COMPLETED';
      trade.completedAt = now;
      trade.updatedAt = now;

      const historyEntry: CardTradeHistoryRecord = {
        id: newId('trdh'),
        tradeId: trade.id,
        requesterId: trade.requesterId,
        requesterUsername: trade.requesterUsername,
        recipientId: trade.recipientId,
        recipientUsername: trade.recipientUsername,
        offeredCards: trade.offeredCardSummaries,
        requestedCards: trade.requestedCardSummaries,
        completedAt: now,
      };
      db.cardTradeHistory.unshift(historyEntry);

      createUserNotification(db, adapter, [trade.requesterId, trade.recipientId], {
        kind: 'card_trade',
        title: 'Card Trade Completed',
        body: `Trade between ${trade.requesterUsername} and ${trade.recipientUsername} succeeded.`,
        linkSpace: 'cards',
        linkTargetId: trade.id,
      });

      await adapter.saveDb(db);
      adapter.broadcastToUsers([trade.requesterId, trade.recipientId], {
        type: 'cards:trade_updated',
        trade,
      });
      adapter.broadcastToUsers([trade.requesterId, trade.recipientId], {
        type: 'cards:collection_updated',
        userId: trade.requesterId,
      });
      return jsonRes(200, { trade, historyEntry });
    }

    // One side confirmed; notify other side to confirm
    const otherUserId = isRequester ? trade.recipientId : trade.requesterId;
    createUserNotification(db, adapter, [otherUserId], {
      kind: 'card_trade',
      title: 'Trade Confirmation Pending',
      body: `${currentUser.username} confirmed the card trade. Confirm your side to complete the swap.`,
      linkSpace: 'cards',
      linkTargetId: trade.id,
    });

    await adapter.saveDb(db);
    adapter.broadcastToUsers([trade.requesterId, trade.recipientId], {
      type: 'cards:trade_updated',
      trade,
    });
    return jsonRes(200, { trade });
  }

  // =========================================================================
  // OWNER TRADING CARD MANAGEMENT CONSOLE
  // =========================================================================
  if (pathname.startsWith('/api/owner/cards')) {
    if (!isOwner) {
      return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    }

    if (pathname === '/api/owner/cards' && method === 'GET') {
      return jsonRes(200, {
        cards: db.tradingCards,
        totalMintedInstances: db.userTradingCards.length,
        totalTradesCompleted: db.cardTradeHistory.length,
      });
    }

    if (pathname === '/api/owner/cards' && method === 'POST') {
      const title = String(body.title || '').trim().slice(0, 48);
      const subtitle = String(body.subtitle || 'Official Edition').trim().slice(0, 64);
      const description = String(body.description || '').trim().slice(0, 220);
      const category = VALID_CARD_CATEGORIES.includes(body.category as TradingCardCategory)
        ? (body.category as TradingCardCategory)
        : 'special_edition';
      const rarity = VALID_CARD_RARITIES.includes(body.rarity as TradingCardRarity)
        ? (body.rarity as TradingCardRarity)
        : 'rare';
      const glyph = String(body.glyph || '💎').trim().slice(0, 8) || '💎';
      const motif = String(body.motif || 'prism').trim().slice(0, 24) || 'prism';
      const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(String(body.primaryColor || ''))
        ? String(body.primaryColor)
        : '#6D5DF6';
      const secondaryColor = /^#[0-9A-Fa-f]{6}$/.test(String(body.secondaryColor || ''))
        ? String(body.secondaryColor)
        : '#2563EB';
      const accentColor = /^#[0-9A-Fa-f]{6}$/.test(String(body.accentColor || ''))
        ? String(body.accentColor)
        : '#22D3EE';

      if (title.length < 2) {
        return jsonRes(400, { error: 'Card title must be at least 2 characters.' });
      }

      const maxSupply =
        body.maxSupply === null || body.maxSupply === undefined || body.maxSupply === ''
          ? null
          : Math.max(1, Math.min(100000, Math.floor(Number(body.maxSupply))));
      const releaseStartsAt =
        typeof body.releaseStartsAt === 'string' && body.releaseStartsAt.trim()
          ? new Date(body.releaseStartsAt).toISOString()
          : null;
      const releaseEndsAt =
        typeof body.releaseEndsAt === 'string' && body.releaseEndsAt.trim()
          ? new Date(body.releaseEndsAt).toISOString()
          : null;

      const cardCode =
        typeof body.code === 'string' && body.code.trim()
          ? body.code.trim().toUpperCase().slice(0, 16)
          : `NXR-${String(db.tradingCards.length + 1).padStart(3, '0')}`;

      const card: TradingCardDefinition = {
        id: newId('card'),
        code: cardCode,
        title,
        subtitle,
        description: description || `${title} — official NEXORA collectible trading card.`,
        category,
        rarity,
        motif,
        primaryColor,
        secondaryColor,
        accentColor,
        glyph,
        active: body.active !== false,
        tradable: body.tradable !== false,
        claimable: body.claimable !== false,
        maxSupply,
        claimedCount: 0,
        releaseStartsAt,
        releaseEndsAt,
        createdByUserId: currentUser.id,
        createdAt: new Date().toISOString(),
      };

      db.tradingCards.unshift(card);
      appendAuditLog(db, currentUser, 'card.create', 'trading_card', card.id, card.title, `Created ${card.rarity} ${card.category} card`);
      await adapter.saveDb(db);
      return jsonRes(201, { card });
    }

    const ownerCardPatchMatch = pathname.match(/^\/api\/owner\/cards\/([^/]+)$/);
    if (ownerCardPatchMatch && method === 'PATCH') {
      const cardId = ownerCardPatchMatch[1];
      const card = db.tradingCards.find((c) => c.id === cardId);
      if (!card) return jsonRes(404, { error: 'Trading card not found.' });

      if (typeof body.title === 'string' && body.title.trim().length >= 2) {
        card.title = body.title.trim().slice(0, 48);
      }
      if (typeof body.subtitle === 'string') {
        card.subtitle = body.subtitle.trim().slice(0, 64);
      }
      if (typeof body.description === 'string') {
        card.description = body.description.trim().slice(0, 220);
      }
      if (VALID_CARD_CATEGORIES.includes(body.category as TradingCardCategory)) {
        card.category = body.category as TradingCardCategory;
      }
      if (VALID_CARD_RARITIES.includes(body.rarity as TradingCardRarity)) {
        card.rarity = body.rarity as TradingCardRarity;
      }
      if (typeof body.glyph === 'string' && body.glyph.trim()) {
        card.glyph = body.glyph.trim().slice(0, 8);
      }
      if (typeof body.active === 'boolean') card.active = body.active;
      if (typeof body.tradable === 'boolean') card.tradable = body.tradable;
      if (typeof body.claimable === 'boolean') card.claimable = body.claimable;
      if (body.maxSupply !== undefined) {
        card.maxSupply =
          body.maxSupply === null || body.maxSupply === ''
            ? null
            : Math.max(card.claimedCount, Math.floor(Number(body.maxSupply)));
      }
      if (body.releaseEndsAt !== undefined) {
        card.releaseEndsAt =
          body.releaseEndsAt && String(body.releaseEndsAt).trim()
            ? new Date(String(body.releaseEndsAt)).toISOString()
            : null;
      }

      appendAuditLog(db, currentUser, 'card.update', 'trading_card', card.id, card.title, `Updated card (active=${card.active}, tradable=${card.tradable})`);
      await adapter.saveDb(db);
      return jsonRes(200, { card });
    }

    const ownerDistMatch = pathname.match(/^\/api\/owner\/cards\/([^/]+)\/distribute$/);
    if (ownerDistMatch && method === 'POST') {
      const cardId = ownerDistMatch[1];
      const card = db.tradingCards.find((c) => c.id === cardId);
      if (!card) return jsonRes(404, { error: 'Trading card not found.' });

      const targetLookup = String(body.target || '').trim();
      if (!targetLookup) return jsonRes(400, { error: 'Enter a target Username or NEXORA ID (NXR-...).' });
      const upper = targetLookup.toUpperCase();
      const targetUser = db.users.find(
        (u) =>
          u.id === targetLookup ||
          u.nexoraId.toUpperCase() === upper ||
          u.username.toLowerCase() === targetLookup.toLowerCase()
      );
      if (!targetUser) return jsonRes(404, { error: `No user found matching "${targetLookup}".` });

      if (card.maxSupply !== null && card.claimedCount >= card.maxSupply) {
        return jsonRes(409, { error: 'Card max supply has been reached.' });
      }

      card.claimedCount += 1;
      const granted: OwnedTradingCard = {
        id: newId('ucard'),
        cardId: card.id,
        ownerUserId: targetUser.id,
        serialNumber: card.claimedCount,
        acquiredVia: 'owner_grant',
        acquiredFromUserId: currentUser.id,
        acquiredAt: new Date().toISOString(),
        lockedInTradeId: null,
      };
      db.userTradingCards.push(granted);

      createUserNotification(db, adapter, [targetUser.id], {
        kind: 'card_trade',
        title: `Official Card Received: ${card.title}`,
        body: `NEXORA Administration granted you ${card.title} (${formatNexoraId(granted.serialNumber).replace('NXR-', '#')}).`,
        linkSpace: 'cards',
      });
      appendAuditLog(
        db,
        currentUser,
        'card.distribute',
        'trading_card',
        card.id,
        card.title,
        `Granted serial #${granted.serialNumber} to ${targetUser.username} (${targetUser.nexoraId})`
      );

      await adapter.saveDb(db);
      adapter.broadcastToUsers([targetUser.id], {
        type: 'cards:collection_updated',
        userId: targetUser.id,
      });

      return jsonRes(201, {
        granted: { ...granted, definition: card },
        targetUser: toPublicUser(db, targetUser, onlineIds),
      });
    }
  }

  return null;
}
