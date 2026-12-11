import type {
  AiMeetingNoteRecord,
  ArcadeScoreRecord,
  ClanRecord,
  CreatorPortfolioItem,
  CreatorProfileRecord,
  HoloRoomRecord,
  PrivateGroupRecord,
  QaAnswerRecord,
  QaQuestionRecord,
  StandalonePollRecord,
  TimelinePostRecord,
  TournamentMatch,
  TournamentRecord,
  UserAiBotRecord,
  UserMissionProgress,
  UserUiPreferences,
  WatchPartyRecord,
} from '../types.ts';
import {
  DAILY_MYSTERIES,
  DEFAULT_UI_PREFS,
  isNitroActive,
  isVerifiedOwnerAccount,
  MISSION_CATALOG,
  sanitizeHttpUrl,
  sanitizeSlug,
  toPublicUser,
} from './nexoraCore.ts';
import {
  appendAuditLog,
  areAcceptedFriends,
  authenticateRequest,
  checkFeatureGate,
  checkMaintenanceGate,
  createUserNotification,
  getAccessibleServerIds,
  grantXpServerSide,
  isBlockedBetween,
  jsonRes,
  newId,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';

function generateSecretCode(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i += 1) out += chars[bytes[i] % chars.length];
  return out;
}

function getMissionProgressForUser(
  missionMap: Record<string, UserMissionProgress>,
  userId: string
): UserMissionProgress {
  const today = new Date().toISOString().slice(0, 10);
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const weekKey = weekStart.toISOString().slice(0, 10);

  let prog = missionMap[userId];
  if (!prog) {
    prog = {
      claimedMissionIds: [],
      lastResetDate: today,
      lastWeeklyReset: weekKey,
      arcadeWinsToday: 0,
      mysterySolvedDate: null,
    };
    missionMap[userId] = prog;
  }
  if (prog.lastResetDate !== today) {
    prog.claimedMissionIds = prog.claimedMissionIds.filter((id) => !id.startsWith('daily_'));
    prog.lastResetDate = today;
    prog.arcadeWinsToday = 0;
  }
  if (prog.lastWeeklyReset !== weekKey) {
    prog.claimedMissionIds = prog.claimedMissionIds.filter((id) => !id.startsWith('weekly_'));
    prog.lastWeeklyReset = weekKey;
  }
  return prog;
}

export async function handleEcosystemRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { pathname, method, query } = req;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const db = adapter.getDb();
  const onlineIds = adapter.getOnlineUserIds();

  // Public Push Configuration Check (safe public metadata only)
  if (pathname === '/api/push/config' && method === 'GET') {
    const vapidPublicKey = (adapter.getEnv('VAPID_PUBLIC_KEY') || '').trim();
    const vapidPrivateKey = (adapter.getEnv('VAPID_PRIVATE_KEY') || '').trim();
    const fcmConfigured = Boolean((adapter.getEnv('FCM_SERVER_KEY') || '').trim());
    const vapidConfigured = Boolean(vapidPublicKey && vapidPrivateKey);
    return jsonRes(200, {
      vapidConfigured,
      vapidPublicKey: vapidConfigured ? vapidPublicKey : null,
      fcmConfigured,
      pushStatus: vapidConfigured
        ? 'CONFIGURED'
        : 'NOT CONFIGURED (set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY)',
    });
  }

  // Public Community Map (Strictly PUBLIC active servers — never exposes private servers)
  if (pathname === '/api/community-map' && method === 'GET') {
    const regions = [
      { id: 'asia_hub', name: 'South Asia Nexus', x: 68, y: 48 },
      { id: 'eu_hub', name: 'Europe Orbital', x: 52, y: 28 },
      { id: 'na_hub', name: 'Americas Sector', x: 24, y: 36 },
      { id: 'creator_hub', name: 'Creator & Study Belt', x: 42, y: 66 },
      { id: 'gaming_hub', name: 'Esports Core', x: 78, y: 70 },
    ];
    const publicServers = db.servers
      .filter((s) => s.status === 'active' && s.visibility === 'public')
      .map((s, idx) => {
        const reg = regions[idx % regions.length];
        const hash = Math.abs(s.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0));
        return {
          id: s.id,
          name: s.name,
          category: s.category || 'Community',
          description: s.description || '',
          iconUrl: s.iconUrl,
          iconColor: s.iconColor,
          memberCount: s.memberIds.length,
          boostLevel: s.boostLevel,
          verifiedBadge: Boolean(s.verifiedBadge),
          planetTheme: s.planetTheme,
          planetIcon: s.planetIcon,
          regionName: reg.name,
          x: Math.min(92, Math.max(8, reg.x + ((hash % 15) - 7))),
          y: Math.min(88, Math.max(12, reg.y + (((hash >> 3) % 15) - 7))),
        };
      });
    return jsonRes(200, { regions, communities: publicServers });
  }

  // Public Creator Studio Preview by slug
  const creatorSlugMatch = pathname.match(/^\/api\/creator\/slug\/([^/]+)$/);
  if (creatorSlugMatch && method === 'GET') {
    const slug = sanitizeSlug(decodeURIComponent(creatorSlugMatch[1]));
    const profile = (db.creatorProfiles || []).find((p) => p.slug === slug);
    if (!profile) return jsonRes(404, { error: 'Creator page not found.' });
    const owner = db.users.find((u) => u.id === profile.userId && !u.isBanned);
    if (!owner) return jsonRes(404, { error: 'Creator account unavailable.' });
    profile.viewsCount = (profile.viewsCount || 0) + 1;
    await adapter.saveDb(db);
    return jsonRes(200, {
      profile,
      creator: toPublicUser(db, owner, onlineIds),
    });
  }

  // All remaining routes require authentication
  const auth = await authenticateRequest(req, adapter);
  if (!auth) return null;
  const currentUser = auth.user;
  const isOwner = isVerifiedOwnerAccount(db, currentUser);

  const maint = checkMaintenanceGate(req, db, currentUser);
  if (maint) return maint;

  // =========================================================================
  // UI PREFERENCES & THEME (DARK / LIGHT + CUSTOMIZABLE HOME & OS WIDGETS)
  // =========================================================================
  if (pathname === '/api/preferences' && method === 'GET') {
    const prefs: UserUiPreferences = db.uiPrefsByUser[currentUser.id] || { ...DEFAULT_UI_PREFS };
    return jsonRes(200, { preferences: prefs });
  }

  if (pathname === '/api/preferences' && method === 'PATCH') {
    const prev: UserUiPreferences = db.uiPrefsByUser[currentUser.id] || {
      ...DEFAULT_UI_PREFS,
      homeWidgets: { ...DEFAULT_UI_PREFS.homeWidgets },
    };
    const next: UserUiPreferences = {
      themeMode: body.themeMode === 'light' ? 'light' : body.themeMode === 'dark' ? 'dark' : prev.themeMode,
      homeWidgets:
        body.homeWidgets && typeof body.homeWidgets === 'object'
          ? { ...prev.homeWidgets, ...(body.homeWidgets as Partial<UserUiPreferences['homeWidgets']>) }
          : prev.homeWidgets,
      osWidgetIds: Array.isArray(body.osWidgetIds)
        ? body.osWidgetIds.map((x) => String(x)).slice(0, 10)
        : prev.osWidgetIds,
      interests: Array.isArray(body.interests)
        ? body.interests.map((x) => String(x).trim()).filter(Boolean).slice(0, 12)
        : prev.interests,
    };
    db.uiPrefsByUser[currentUser.id] = next;
    await adapter.saveDb(db);
    return jsonRes(200, { preferences: next });
  }

  // =========================================================================
  // PUSH SUBSCRIPTIONS
  // =========================================================================
  if (pathname === '/api/push/subscribe' && method === 'POST') {
    const endpoint = String(body.endpoint || '').trim();
    const keys = (body.keys && typeof body.keys === 'object' ? body.keys : {}) as Record<string, unknown>;
    const p256dh = String(keys.p256dh || '').trim();
    const authKey = String(keys.auth || '').trim();
    if (!endpoint.startsWith('https://') || !p256dh || !authKey) {
      return jsonRes(400, { error: 'Valid HTTPS push subscription endpoint and keys are required.' });
    }
    const existing = (db.pushSubscriptions || []).find(
      (s) => s.userId === currentUser.id && s.endpoint === endpoint
    );
    if (!existing) {
      db.pushSubscriptions.push({
        id: newId('psh'),
        userId: currentUser.id,
        endpoint,
        keys: { p256dh, auth: authKey },
        userAgent: req.userAgent.slice(0, 160),
        createdAt: new Date().toISOString(),
      });
    } else {
      existing.keys = { p256dh, auth: authKey };
    }
    await adapter.saveDb(db);
    return jsonRes(201, { subscribed: true, subscriptionCount: db.pushSubscriptions.filter((s) => s.userId === currentUser.id).length });
  }

  if (pathname === '/api/push/subscribe' && method === 'DELETE') {
    const endpoint = String(body.endpoint || '').trim();
    db.pushSubscriptions = (db.pushSubscriptions || []).filter(
      (s) => !(s.userId === currentUser.id && (!endpoint || s.endpoint === endpoint))
    );
    await adapter.saveDb(db);
    return jsonRes(200, { unsubscribed: true });
  }

  if (pathname === '/api/push/test' && method === 'POST') {
    const subs = (db.pushSubscriptions || []).filter((s) => s.userId === currentUser.id);
    createUserNotification(db, adapter, [currentUser.id], {
      kind: 'system',
      title: 'NEXORA Notification Check',
      body: 'Real-time alert delivery is active for your session.',
      linkSpace: 'notifications',
    });
    await adapter.saveDb(db);
    const vapidConfigured = Boolean(
      (adapter.getEnv('VAPID_PUBLIC_KEY') || '').trim() &&
        (adapter.getEnv('VAPID_PRIVATE_KEY') || '').trim()
    );
    return jsonRes(200, {
      inAppDelivered: true,
      webPushSubscriptions: subs.length,
      vapidConfigured,
      note: vapidConfigured
        ? 'In-app WebSocket alert dispatched; Web Push credentials configured.'
        : 'In-app WebSocket alert dispatched. External background Web Push requires VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY.',
    });
  }

  // =========================================================================
  // (1) HOLO ROOMS
  // =========================================================================
  if (pathname === '/api/holo-rooms' && method === 'GET') {
    const gate = checkFeatureGate(db, 'holoRooms', 'Holo Rooms');
    if (gate) return gate;
    const rooms = (db.holoRooms || []).filter(
      (r) =>
        !isBlockedBetween(db, currentUser.id, r.hostId) &&
        (r.visibility === 'public' || r.hostId === currentUser.id || r.participantIds.includes(currentUser.id))
    );
    return jsonRes(200, { rooms });
  }

  if (pathname === '/api/holo-rooms' && method === 'POST') {
    const gate = checkFeatureGate(db, 'holoRooms', 'Holo Rooms');
    if (gate) return gate;
    const title = String(body.title || '').trim().slice(0, 72);
    if (title.length < 2) return jsonRes(400, { error: 'Room title must be at least 2 characters.' });
    const activity = (['chill', 'watch', 'study', 'music', 'gaming'].includes(String(body.activeActivity))
      ? body.activeActivity
      : 'chill') as HoloRoomRecord['activeActivity'];
    const room: HoloRoomRecord = {
      id: newId('holo'),
      title,
      description: String(body.description || '').trim().slice(0, 240),
      hostId: currentUser.id,
      hostUsername: currentUser.username,
      visibility: body.visibility === 'private' ? 'private' : 'public',
      inviteCode: generateSecretCode(6),
      serverId: typeof body.serverId === 'string' ? body.serverId : null,
      activeActivity: activity,
      mediaUrl: sanitizeHttpUrl(typeof body.mediaUrl === 'string' ? body.mediaUrl : null, false),
      participantIds: [currentUser.id],
      messages: [],
      createdAt: new Date().toISOString(),
    };
    db.holoRooms.unshift(room);
    await adapter.saveDb(db);
    return jsonRes(201, { room });
  }

  const holoJoinMatch = pathname.match(/^\/api\/holo-rooms\/([^/]+)\/join$/);
  if (holoJoinMatch && method === 'POST') {
    const room = (db.holoRooms || []).find((r) => r.id === holoJoinMatch[1]);
    if (!room) return jsonRes(404, { error: 'Holo Room not found.' });
    if (isBlockedBetween(db, currentUser.id, room.hostId)) {
      return jsonRes(403, { error: 'Cannot join this Holo Room.' });
    }
    if (room.visibility === 'private' && room.hostId !== currentUser.id && !room.participantIds.includes(currentUser.id)) {
      const code = String(body.inviteCode || '').trim().toUpperCase();
      if (code !== room.inviteCode) {
        return jsonRes(403, { error: 'Valid room invite code is required for private Holo Rooms.' });
      }
    }
    if (!room.participantIds.includes(currentUser.id)) {
      room.participantIds.push(currentUser.id);
      await adapter.saveDb(db);
    }
    return jsonRes(200, { room });
  }

  const holoLeaveMatch = pathname.match(/^\/api\/holo-rooms\/([^/]+)\/leave$/);
  if (holoLeaveMatch && method === 'POST') {
    const room = (db.holoRooms || []).find((r) => r.id === holoLeaveMatch[1]);
    if (!room) return jsonRes(404, { error: 'Holo Room not found.' });
    room.participantIds = room.participantIds.filter((id) => id !== currentUser.id);
    if (room.participantIds.length === 0 && room.hostId === currentUser.id) {
      db.holoRooms = db.holoRooms.filter((r) => r.id !== room.id);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { left: true });
  }

  const holoMsgMatch = pathname.match(/^\/api\/holo-rooms\/([^/]+)\/messages$/);
  if (holoMsgMatch && method === 'POST') {
    const room = (db.holoRooms || []).find((r) => r.id === holoMsgMatch[1]);
    if (!room || !room.participantIds.includes(currentUser.id)) {
      return jsonRes(403, { error: 'Join the Holo Room before posting chat messages.' });
    }
    const content = String(body.content || '').trim().slice(0, 600);
    if (!content) return jsonRes(400, { error: 'Message content required.' });
    room.messages.push({
      id: newId('hmsg'),
      userId: currentUser.id,
      username: currentUser.username,
      content,
      createdAt: new Date().toISOString(),
    });
    if (room.messages.length > 120) room.messages = room.messages.slice(-120);
    await adapter.saveDb(db);
    return jsonRes(201, { room });
  }

  // =========================================================================
  // (3) CREATOR STUDIO
  // =========================================================================
  if (pathname === '/api/creator/me' && method === 'GET') {
    const gate = checkFeatureGate(db, 'creatorStudio', 'Creator Studio');
    if (gate) return gate;
    let profile = (db.creatorProfiles || []).find((p) => p.userId === currentUser.id);
    if (!profile) {
      profile = {
        userId: currentUser.id,
        slug: sanitizeSlug(currentUser.username) || `creator-${currentUser.id.slice(-5)}`,
        displayName: currentUser.username,
        headline: 'NEXORA Creator & Community Builder',
        themeColor: '#6D5DF6',
        bannerUrl: currentUser.bannerUrl || null,
        portfolio: [],
        followerIds: [],
        viewsCount: 0,
        updatedAt: new Date().toISOString(),
      };
      db.creatorProfiles.push(profile);
      await adapter.saveDb(db);
    }
    return jsonRes(200, { profile, allCreators: db.creatorProfiles.slice(0, 30) });
  }

  if (pathname === '/api/creator/me' && method === 'PUT') {
    const gate = checkFeatureGate(db, 'creatorStudio', 'Creator Studio');
    if (gate) return gate;
    const rawSlug = sanitizeSlug(String(body.slug || currentUser.username));
    if (rawSlug.length < 3) return jsonRes(400, { error: 'Creator URL slug must be at least 3 characters.' });
    const taken = (db.creatorProfiles || []).some((p) => p.slug === rawSlug && p.userId !== currentUser.id);
    if (taken) return jsonRes(409, { error: 'That creator slug is already claimed.' });
    let profile = db.creatorProfiles.find((p) => p.userId === currentUser.id);
    const now = new Date().toISOString();
    if (!profile) {
      profile = {
        userId: currentUser.id,
        slug: rawSlug,
        displayName: String(body.displayName || currentUser.username).trim().slice(0, 48),
        headline: String(body.headline || '').trim().slice(0, 120),
        themeColor: String(body.themeColor || '#6D5DF6').slice(0, 16),
        bannerUrl: sanitizeHttpUrl(typeof body.bannerUrl === 'string' ? body.bannerUrl : null, true),
        portfolio: [],
        followerIds: [],
        viewsCount: 0,
        updatedAt: now,
      };
      db.creatorProfiles.push(profile);
    } else {
      profile.slug = rawSlug;
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        profile.displayName = body.displayName.trim().slice(0, 48);
      }
      if (typeof body.headline === 'string') profile.headline = body.headline.trim().slice(0, 120);
      if (typeof body.themeColor === 'string') profile.themeColor = body.themeColor.slice(0, 16);
      if (body.bannerUrl !== undefined) {
        profile.bannerUrl = sanitizeHttpUrl(typeof body.bannerUrl === 'string' ? body.bannerUrl : null, true);
      }
      profile.updatedAt = now;
    }
    await adapter.saveDb(db);
    return jsonRes(200, { profile });
  }

  if (pathname === '/api/creator/portfolio' && method === 'POST') {
    const profile = db.creatorProfiles.find((p) => p.userId === currentUser.id);
    if (!profile) return jsonRes(404, { error: 'Initialize your Creator Studio profile first.' });
    const title = String(body.title || '').trim().slice(0, 80);
    if (title.length < 2) return jsonRes(400, { error: 'Project title is required.' });
    const item: CreatorPortfolioItem = {
      id: newId('port'),
      title,
      description: String(body.description || '').trim().slice(0, 320),
      category: String(body.category || 'Showcase').trim().slice(0, 32),
      mediaUrl: sanitizeHttpUrl(typeof body.mediaUrl === 'string' ? body.mediaUrl : null, true),
      externalUrl: sanitizeHttpUrl(typeof body.externalUrl === 'string' ? body.externalUrl : null, false),
      likes: [],
      createdAt: new Date().toISOString(),
    };
    profile.portfolio.unshift(item);
    profile.updatedAt = new Date().toISOString();
    await adapter.saveDb(db);
    return jsonRes(201, { profile, item });
  }

  const creatorPortDelMatch = pathname.match(/^\/api\/creator\/portfolio\/([^/]+)$/);
  if (creatorPortDelMatch && method === 'DELETE') {
    const profile = db.creatorProfiles.find((p) => p.userId === currentUser.id);
    if (!profile) return jsonRes(404, { error: 'Creator profile not found.' });
    profile.portfolio = profile.portfolio.filter((i) => i.id !== creatorPortDelMatch[1]);
    await adapter.saveDb(db);
    return jsonRes(200, { profile });
  }

  const creatorFollowMatch = pathname.match(/^\/api\/creator\/([^/]+)\/follow$/);
  if (creatorFollowMatch && method === 'POST') {
    const profile = db.creatorProfiles.find((p) => p.userId === creatorFollowMatch[1]);
    if (!profile) return jsonRes(404, { error: 'Creator not found.' });
    if (isBlockedBetween(db, currentUser.id, profile.userId)) {
      return jsonRes(403, { error: 'Action blocked.' });
    }
    const idx = profile.followerIds.indexOf(currentUser.id);
    if (idx >= 0) profile.followerIds.splice(idx, 1);
    else profile.followerIds.push(currentUser.id);
    await adapter.saveDb(db);
    return jsonRes(200, { profile });
  }

  // =========================================================================
  // (5) COMMUNITY TIMELINE & (32) NEXORA NEWSROOM
  // =========================================================================
  if (pathname === '/api/timeline' && method === 'GET') {
    const scopeFilter = query.get('scope') || 'all';
    const myServerIds = getAccessibleServerIds(db, currentUser.id);
    const posts = (db.timelinePosts || [])
      .filter((p) => {
        if (p.authorId !== 'system' && isBlockedBetween(db, currentUser.id, p.authorId)) return false;
        if (p.scope === 'newsroom' && db.platformConfig?.featureFlags?.newsroom === false) return false;
        if (scopeFilter !== 'all' && p.scope !== scopeFilter) return false;
        if (p.serverId && !myServerIds.has(p.serverId)) return false;
        return true;
      })
      .slice(0, 80);
    return jsonRes(200, { posts });
  }

  if (pathname === '/api/timeline' && method === 'POST') {
    const scope = body.scope === 'newsroom' ? 'newsroom' : body.scope === 'creator' ? 'creator' : 'community';
    if (scope === 'newsroom' && !isOwner && currentUser.platformRole !== 'moderator') {
      return jsonRes(403, { error: 'Only Platform Owners or Moderators can publish official Newsroom bulletins.' });
    }
    const title = String(body.title || '').trim().slice(0, 100);
    const postBody = String(body.body || '').trim().slice(0, 1500);
    if (title.length < 3 || postBody.length < 5) {
      return jsonRes(400, { error: 'Provide both a clear title and post content.' });
    }
    const serverId = typeof body.serverId === 'string' && body.serverId ? body.serverId : null;
    if (serverId) {
      const srv = db.servers.find((s) => s.id === serverId && s.memberIds.includes(currentUser.id));
      if (!srv) return jsonRes(403, { error: 'Not a member of that server.' });
    }
    const post: TimelinePostRecord = {
      id: newId('post'),
      authorId: currentUser.id,
      authorUsername: currentUser.username,
      authorAvatarUrl: currentUser.avatarUrl,
      scope,
      serverId,
      title,
      body: postBody,
      category: String(body.category || (scope === 'newsroom' ? 'Platform News' : 'Community Update')).slice(0, 32),
      imageUrl: sanitizeHttpUrl(typeof body.imageUrl === 'string' ? body.imageUrl : null, true),
      likedByIds: [],
      comments: [],
      pinned: false,
      createdAt: new Date().toISOString(),
    };
    db.timelinePosts.unshift(post);
    await adapter.saveDb(db);
    return jsonRes(201, { post });
  }

  const timelineLikeMatch = pathname.match(/^\/api\/timeline\/([^/]+)\/like$/);
  if (timelineLikeMatch && method === 'POST') {
    const post = (db.timelinePosts || []).find((p) => p.id === timelineLikeMatch[1]);
    if (!post) return jsonRes(404, { error: 'Post not found.' });
    const idx = post.likedByIds.indexOf(currentUser.id);
    if (idx >= 0) post.likedByIds.splice(idx, 1);
    else post.likedByIds.push(currentUser.id);
    await adapter.saveDb(db);
    return jsonRes(200, { post });
  }

  const timelineCommentMatch = pathname.match(/^\/api\/timeline\/([^/]+)\/comments$/);
  if (timelineCommentMatch && method === 'POST') {
    const post = (db.timelinePosts || []).find((p) => p.id === timelineCommentMatch[1]);
    if (!post) return jsonRes(404, { error: 'Post not found.' });
    const text = String(body.text || '').trim().slice(0, 400);
    if (!text) return jsonRes(400, { error: 'Comment text is required.' });
    post.comments.push({
      id: newId('cmt'),
      userId: currentUser.id,
      username: currentUser.username,
      text,
      createdAt: new Date().toISOString(),
    });
    await adapter.saveDb(db);
    return jsonRes(201, { post });
  }

  // =========================================================================
  // (6) Q&A ARENA
  // =========================================================================
  if (pathname === '/api/qa' && method === 'GET') {
    const questions = (db.qaQuestions || []).filter(
      (q) => !isBlockedBetween(db, currentUser.id, q.authorId)
    );
    return jsonRes(200, { questions });
  }

  if (pathname === '/api/qa' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 120);
    const qBody = String(body.body || '').trim().slice(0, 1500);
    if (title.length < 5 || qBody.length < 5) {
      return jsonRes(400, { error: 'Provide a clear question title and details.' });
    }
    const q: QaQuestionRecord = {
      id: newId('qa'),
      authorId: currentUser.id,
      authorUsername: currentUser.username,
      title,
      body: qBody,
      topic: String(body.topic || 'General').trim().slice(0, 32),
      upvoterIds: [currentUser.id],
      answers: [],
      solvedAnswerId: null,
      createdAt: new Date().toISOString(),
    };
    db.qaQuestions.unshift(q);
    await adapter.saveDb(db);
    return jsonRes(201, { question: q });
  }

  const qaUpvoteMatch = pathname.match(/^\/api\/qa\/([^/]+)\/upvote$/);
  if (qaUpvoteMatch && method === 'POST') {
    const q = (db.qaQuestions || []).find((x) => x.id === qaUpvoteMatch[1]);
    if (!q) return jsonRes(404, { error: 'Question not found.' });
    const idx = q.upvoterIds.indexOf(currentUser.id);
    if (idx >= 0) q.upvoterIds.splice(idx, 1);
    else q.upvoterIds.push(currentUser.id);
    await adapter.saveDb(db);
    return jsonRes(200, { question: q });
  }

  const qaAnsMatch = pathname.match(/^\/api\/qa\/([^/]+)\/answers$/);
  if (qaAnsMatch && method === 'POST') {
    const q = (db.qaQuestions || []).find((x) => x.id === qaAnsMatch[1]);
    if (!q) return jsonRes(404, { error: 'Question not found.' });
    const ansBody = String(body.body || '').trim().slice(0, 1500);
    if (ansBody.length < 3) return jsonRes(400, { error: 'Answer must be at least 3 characters.' });
    const ans: QaAnswerRecord = {
      id: newId('qans'),
      authorId: currentUser.id,
      authorUsername: currentUser.username,
      body: ansBody,
      upvoterIds: [currentUser.id],
      isAccepted: false,
      createdAt: new Date().toISOString(),
    };
    q.answers.push(ans);
    grantXpServerSide(db, currentUser, 15, adapter);
    await adapter.saveDb(db);
    return jsonRes(201, { question: q });
  }

  const qaAcceptMatch = pathname.match(/^\/api\/qa\/([^/]+)\/accept\/([^/]+)$/);
  if (qaAcceptMatch && method === 'POST') {
    const q = (db.qaQuestions || []).find((x) => x.id === qaAcceptMatch[1]);
    if (!q) return jsonRes(404, { error: 'Question not found.' });
    if (q.authorId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Only the question author can accept a solution.' });
    }
    const targetAns = q.answers.find((a) => a.id === qaAcceptMatch[2]);
    if (!targetAns) return jsonRes(404, { error: 'Answer not found.' });
    q.answers.forEach((a) => {
      a.isAccepted = a.id === targetAns.id;
    });
    q.solvedAnswerId = targetAns.id;
    const solver = db.users.find((u) => u.id === targetAns.authorId);
    if (solver && solver.id !== currentUser.id) {
      grantXpServerSide(db, solver, 45, adapter);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { question: q });
  }

  // =========================================================================
  // (34) POLL ARENA
  // =========================================================================
  if (pathname === '/api/polls' && method === 'GET') {
    return jsonRes(200, { polls: (db.standalonePolls || []).slice(0, 60) });
  }

  if (pathname === '/api/polls' && method === 'POST') {
    const question = String(body.question || '').trim().slice(0, 160);
    const rawOpts = Array.isArray(body.options) ? body.options : [];
    const options = rawOpts
      .map((o) => String(o).trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 6);
    if (question.length < 4 || options.length < 2) {
      return jsonRes(400, { error: 'Provide a poll question and at least 2 options.' });
    }
    const poll: StandalonePollRecord = {
      id: newId('poll'),
      creatorId: currentUser.id,
      creatorUsername: currentUser.username,
      question,
      category: String(body.category || 'Community').slice(0, 32),
      multiSelect: Boolean(body.multiSelect),
      options: options.map((text, idx) => ({ id: `opt_${idx + 1}`, text, voterIds: [] })),
      endsAt: typeof body.endsAt === 'string' && body.endsAt ? body.endsAt : null,
      closed: false,
      createdAt: new Date().toISOString(),
    };
    db.standalonePolls.unshift(poll);
    await adapter.saveDb(db);
    return jsonRes(201, { poll });
  }

  const pollVoteMatch = pathname.match(/^\/api\/polls\/([^/]+)\/vote$/);
  if (pollVoteMatch && method === 'POST') {
    const poll = (db.standalonePolls || []).find((p) => p.id === pollVoteMatch[1]);
    if (!poll) return jsonRes(404, { error: 'Poll not found.' });
    if (poll.closed) return jsonRes(400, { error: 'This poll is closed.' });
    const optionId = String(body.optionId || '');
    const opt = poll.options.find((o) => o.id === optionId);
    if (!opt) return jsonRes(400, { error: 'Invalid option.' });
    if (!poll.multiSelect) {
      poll.options.forEach((o) => {
        o.voterIds = o.voterIds.filter((id) => id !== currentUser.id);
      });
      opt.voterIds.push(currentUser.id);
    } else {
      const idx = opt.voterIds.indexOf(currentUser.id);
      if (idx >= 0) opt.voterIds.splice(idx, 1);
      else opt.voterIds.push(currentUser.id);
    }
    await adapter.saveDb(db);
    return jsonRes(200, { poll });
  }

  const pollCloseMatch = pathname.match(/^\/api\/polls\/([^/]+)\/close$/);
  if (pollCloseMatch && method === 'POST') {
    const poll = (db.standalonePolls || []).find((p) => p.id === pollCloseMatch[1]);
    if (!poll) return jsonRes(404, { error: 'Poll not found.' });
    if (poll.creatorId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Only the creator or Owner can close this poll.' });
    }
    poll.closed = true;
    await adapter.saveDb(db);
    return jsonRes(200, { poll });
  }

  // =========================================================================
  // (33) FAMILY & PRIVATE GROUPS
  // =========================================================================
  if (pathname === '/api/groups' && method === 'GET') {
    const gate = checkFeatureGate(db, 'familyGroups', 'Family & Private Groups');
    if (gate) return gate;
    const groups = (db.privateGroups || []).filter((g) => g.memberIds.includes(currentUser.id));
    return jsonRes(200, { groups });
  }

  if (pathname === '/api/groups' && method === 'POST') {
    const gate = checkFeatureGate(db, 'familyGroups', 'Family & Private Groups');
    if (gate) return gate;
    const name = String(body.name || '').trim().slice(0, 60);
    if (name.length < 2) return jsonRes(400, { error: 'Group name is required.' });
    const kind = (['family', 'study_circle', 'private_squad'].includes(String(body.kind))
      ? body.kind
      : 'family') as PrivateGroupRecord['kind'];
    const grp: PrivateGroupRecord = {
      id: newId('pgrp'),
      name,
      kind,
      description: String(body.description || '').trim().slice(0, 240),
      ownerId: currentUser.id,
      adminIds: [currentUser.id],
      memberIds: [currentUser.id],
      isDiscoverable: false,
      createdAt: new Date().toISOString(),
    };
    db.privateGroups.unshift(grp);
    await adapter.saveDb(db);
    return jsonRes(201, { group: grp });
  }

  const groupMemberMatch = pathname.match(/^\/api\/groups\/([^/]+)\/members$/);
  if (groupMemberMatch && method === 'POST') {
    const grp = (db.privateGroups || []).find((g) => g.id === groupMemberMatch[1]);
    if (!grp) return jsonRes(404, { error: 'Group not found.' });
    if (grp.ownerId !== currentUser.id && !grp.adminIds.includes(currentUser.id)) {
      return jsonRes(403, { error: 'Only group admins can invite members.' });
    }
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const target = db.users.find(
      (u) => !u.isBanned && (u.username.toLowerCase() === identifier || u.nexoraId.toLowerCase() === identifier || u.id === identifier)
    );
    if (!target) return jsonRes(404, { error: 'Member not found by username or NEXORA ID.' });
    if (isBlockedBetween(db, currentUser.id, target.id)) {
      return jsonRes(403, { error: 'Cannot add user due to block settings.' });
    }
    if (!grp.memberIds.includes(target.id)) grp.memberIds.push(target.id);
    await adapter.saveDb(db);
    return jsonRes(200, { group: grp });
  }

  const groupRemoveMatch = pathname.match(/^\/api\/groups\/([^/]+)\/members\/([^/]+)$/);
  if (groupRemoveMatch && method === 'DELETE') {
    const grp = (db.privateGroups || []).find((g) => g.id === groupRemoveMatch[1]);
    if (!grp) return jsonRes(404, { error: 'Group not found.' });
    const targetId = groupRemoveMatch[2];
    if (targetId !== currentUser.id && grp.ownerId !== currentUser.id && !grp.adminIds.includes(currentUser.id)) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    if (targetId === grp.ownerId) {
      return jsonRes(400, { error: 'Owner cannot leave without removing the group.' });
    }
    grp.memberIds = grp.memberIds.filter((id) => id !== targetId);
    grp.adminIds = grp.adminIds.filter((id) => id !== targetId);
    await adapter.saveDb(db);
    return jsonRes(200, { group: grp });
  }

  // =========================================================================
  // (7) TOURNAMENT SYSTEM
  // =========================================================================
  if (pathname === '/api/tournaments' && method === 'GET') {
    const gate = checkFeatureGate(db, 'tournaments', 'Tournament System');
    if (gate) return gate;
    return jsonRes(200, { tournaments: (db.tournaments || []).slice(0, 50) });
  }

  if (pathname === '/api/tournaments' && method === 'POST') {
    const gate = checkFeatureGate(db, 'tournaments', 'Tournament System');
    if (gate) return gate;
    const title = String(body.title || '').trim().slice(0, 80);
    const game = String(body.game || '').trim().slice(0, 48);
    if (title.length < 3 || game.length < 2) {
      return jsonRes(400, { error: 'Tournament title and game name are required.' });
    }
    const maxParticipants = Math.min(64, Math.max(2, Number(body.maxParticipants) || 16));
    const entryFeeBdt = Math.max(0, Math.round(Number(body.entryFeeBdt) || 0));
    const prizePoolBdt = Math.max(0, Math.round(Number(body.prizePoolBdt) || 0));
    const t: TournamentRecord = {
      id: newId('trn'),
      title,
      game,
      description: String(body.description || '').trim().slice(0, 400),
      format: body.format === 'team' ? 'team' : 'solo',
      maxParticipants,
      entryFeeBdt,
      prizePoolBdt,
      startsAt: typeof body.startsAt === 'string' && body.startsAt ? body.startsAt : new Date(Date.now() + 3600_000).toISOString(),
      creatorId: currentUser.id,
      creatorUsername: currentUser.username,
      participants: [],
      matches: [],
      status: 'registration',
      winnerUserId: null,
      winnerUsername: null,
      createdAt: new Date().toISOString(),
    };
    db.tournaments.unshift(t);
    await adapter.saveDb(db);
    return jsonRes(201, { tournament: t });
  }

  const trnJoinMatch = pathname.match(/^\/api\/tournaments\/([^/]+)\/join$/);
  if (trnJoinMatch && method === 'POST') {
    const t = (db.tournaments || []).find((x) => x.id === trnJoinMatch[1]);
    if (!t) return jsonRes(404, { error: 'Tournament not found.' });
    if (t.status !== 'registration') return jsonRes(400, { error: 'Registration is closed.' });
    if (t.participants.some((p) => p.userId === currentUser.id)) {
      return jsonRes(200, { tournament: t });
    }
    if (t.participants.length >= t.maxParticipants) {
      return jsonRes(400, { error: 'Tournament bracket is full.' });
    }
    if (t.entryFeeBdt > 0) {
      if ((currentUser.balanceBdt || 0) < t.entryFeeBdt) {
        return jsonRes(400, { error: `Insufficient NEXORA wallet balance (৳${t.entryFeeBdt} required).` });
      }
      currentUser.balanceBdt = (currentUser.balanceBdt || 0) - t.entryFeeBdt;
      currentUser.totalSpentBdt = (currentUser.totalSpentBdt || 0) + t.entryFeeBdt;
      t.prizePoolBdt += t.entryFeeBdt;
      db.walletTransactions.unshift({
        id: newId('wtx'),
        userId: currentUser.id,
        kind: 'purchase',
        title: `Tournament Entry: ${t.title}`,
        amountBdt: t.entryFeeBdt,
        reference: t.id,
        status: 'COMPLETED',
        createdAt: new Date().toISOString(),
      });
    }
    t.participants.push({
      userId: currentUser.id,
      username: currentUser.username,
      teamName: typeof body.teamName === 'string' ? body.teamName.trim().slice(0, 32) : undefined,
      joinedAt: new Date().toISOString(),
    });
    await adapter.saveDb(db);
    return jsonRes(200, { tournament: t });
  }

  const trnStartMatch = pathname.match(/^\/api\/tournaments\/([^/]+)\/start$/);
  if (trnStartMatch && method === 'POST') {
    const t = (db.tournaments || []).find((x) => x.id === trnStartMatch[1]);
    if (!t) return jsonRes(404, { error: 'Tournament not found.' });
    if (t.creatorId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Only the organizer or Owner can generate brackets and start.' });
    }
    if (t.participants.length < 2) {
      return jsonRes(400, { error: 'At least 2 registered participants are needed to start.' });
    }
    const matches: TournamentMatch[] = [];
    for (let i = 0; i < t.participants.length; i += 2) {
      const a = t.participants[i];
      const b = t.participants[i + 1];
      matches.push({
        id: newId('mch'),
        round: 1,
        matchNumber: Math.floor(i / 2) + 1,
        playerAId: a.userId,
        playerBId: b ? b.userId : null,
        playerAName: a.username,
        playerBName: b ? b.username : 'BYE',
        winnerId: b ? null : a.userId,
        scoreText: b ? 'Scheduled' : 'Bye Advance',
      });
    }
    t.matches = matches;
    t.status = 'live';
    await adapter.saveDb(db);
    return jsonRes(200, { tournament: t });
  }

  const trnWinnerMatch = pathname.match(/^\/api\/tournaments\/([^/]+)\/matches\/([^/]+)\/winner$/);
  if (trnWinnerMatch && method === 'POST') {
    const t = (db.tournaments || []).find((x) => x.id === trnWinnerMatch[1]);
    if (!t) return jsonRes(404, { error: 'Tournament not found.' });
    if (t.creatorId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Only the organizer or Owner can record match winners.' });
    }
    const match = t.matches.find((m) => m.id === trnWinnerMatch[2]);
    if (!match) return jsonRes(404, { error: 'Match not found.' });
    const winnerId = String(body.winnerId || '');
    if (winnerId !== match.playerAId && winnerId !== match.playerBId) {
      return jsonRes(400, { error: 'Winner must be one of the match players.' });
    }
    match.winnerId = winnerId;
    match.scoreText = String(body.scoreText || '2-0').slice(0, 32);

    // Check if current round is finished
    const round = match.round;
    const roundMatches = t.matches.filter((m) => m.round === round);
    if (roundMatches.every((m) => Boolean(m.winnerId))) {
      if (roundMatches.length === 1) {
        t.status = 'completed';
        t.winnerUserId = winnerId;
        const winUser = db.users.find((u) => u.id === winnerId);
        t.winnerUsername = winUser?.username || 'Champion';
        if (winUser && t.prizePoolBdt > 0) {
          winUser.balanceBdt = (winUser.balanceBdt || 0) + t.prizePoolBdt;
          winUser.totalCreditedBdt = (winUser.totalCreditedBdt || 0) + t.prizePoolBdt;
          db.walletTransactions.unshift({
            id: newId('wtx'),
            userId: winUser.id,
            kind: 'reward',
            title: `Tournament Prize: ${t.title}`,
            amountBdt: t.prizePoolBdt,
            reference: t.id,
            status: 'COMPLETED',
            createdAt: new Date().toISOString(),
          });
        }
        if (winUser) grantXpServerSide(db, winUser, 120, adapter);
      } else {
        const nextRound = round + 1;
        for (let i = 0; i < roundMatches.length; i += 2) {
          const mA = roundMatches[i];
          const mB = roundMatches[i + 1];
          const wAId = mA.winnerId!;
          const wAName = wAId === mA.playerAId ? mA.playerAName : mA.playerBName;
          const wBId = mB ? mB.winnerId! : null;
          const wBName = mB ? (wBId === mB.playerAId ? mB.playerAName : mB.playerBName) : 'BYE';
          t.matches.push({
            id: newId('mch'),
            round: nextRound,
            matchNumber: Math.floor(i / 2) + 1,
            playerAId: wAId,
            playerBId: wBId,
            playerAName: wAName,
            playerBName: wBName,
            winnerId: wBId ? null : wAId,
            scoreText: wBId ? 'Scheduled' : 'Bye Advance',
          });
        }
      }
    }
    await adapter.saveDb(db);
    return jsonRes(200, { tournament: t });
  }

  const trnCancelMatch = pathname.match(/^\/api\/tournaments\/([^/]+)\/cancel$/);
  if (trnCancelMatch && method === 'POST') {
    const t = (db.tournaments || []).find((x) => x.id === trnCancelMatch[1]);
    if (!t) return jsonRes(404, { error: 'Tournament not found.' });
    if (t.creatorId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    if (t.status === 'completed' || t.status === 'cancelled') {
      return jsonRes(400, { error: 'Tournament already finalized.' });
    }
    if (t.entryFeeBdt > 0) {
      for (const p of t.participants) {
        const u = db.users.find((usr) => usr.id === p.userId);
        if (u) {
          u.balanceBdt = (u.balanceBdt || 0) + t.entryFeeBdt;
          db.walletTransactions.unshift({
            id: newId('wtx'),
            userId: u.id,
            kind: 'refund',
            title: `Tournament Cancelled Refund: ${t.title}`,
            amountBdt: t.entryFeeBdt,
            reference: t.id,
            status: 'COMPLETED',
            createdAt: new Date().toISOString(),
          });
        }
      }
    }
    t.status = 'cancelled';
    if (isOwner) appendAuditLog(db, currentUser, 'tournament.cancel', 'system', t.id, t.title, 'Cancelled tournament');
    await adapter.saveDb(db);
    return jsonRes(200, { tournament: t });
  }

  // =========================================================================
  // (8) NEXORA ARCADE & (10) GAMER STATS
  // =========================================================================
  if (pathname === '/api/arcade/leaderboard' && method === 'GET') {
    const gate = checkFeatureGate(db, 'arcade', 'NEXORA Arcade');
    if (gate) return gate;
    const gameFilter = query.get('gameId') || 'all';
    const scores = (db.arcadeScores || [])
      .filter((s) => gameFilter === 'all' || s.gameId === gameFilter)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40);
    return jsonRes(200, { scores });
  }

  if (pathname === '/api/arcade/score' && method === 'POST') {
    const gate = checkFeatureGate(db, 'arcade', 'NEXORA Arcade');
    if (gate) return gate;
    const gameId = body.gameId as ArcadeScoreRecord['gameId'];
    if (!['memory_match', 'reaction_duel', 'trivia_rush', 'tic_tac_nexus'].includes(gameId)) {
      return jsonRes(400, { error: 'Invalid arcade game ID.' });
    }
    const score = Math.max(0, Math.min(10000, Math.round(Number(body.score) || 0)));
    const won = Boolean(body.won);
    const rec: ArcadeScoreRecord = {
      id: newId('arc'),
      gameId,
      userId: currentUser.id,
      username: currentUser.username,
      score,
      won,
      durationMs: Math.max(0, Math.round(Number(body.durationMs) || 0)),
      createdAt: new Date().toISOString(),
    };
    db.arcadeScores.unshift(rec);
    if (db.arcadeScores.length > 500) db.arcadeScores.length = 500;
    const prog = getMissionProgressForUser(db.missionProgressByUser, currentUser.id);
    if (won) prog.arcadeWinsToday += 1;
    grantXpServerSide(db, currentUser, won ? 25 : 8, adapter);
    await adapter.saveDb(db);
    return jsonRes(201, { record: rec, xp: currentUser.xp, level: currentUser.level });
  }

  if (pathname === '/api/gaming/stats' && method === 'GET') {
    const myScores = (db.arcadeScores || []).filter((s) => s.userId === currentUser.id);
    const wins = myScores.filter((s) => s.won).length;
    const tournamentsEntered = (db.tournaments || []).filter((t) =>
      t.participants.some((p) => p.userId === currentUser.id)
    );
    const tournamentWins = (db.tournaments || []).filter((t) => t.winnerUserId === currentUser.id).length;
    const myClan = (db.clans || []).find((c) => c.memberIds.includes(currentUser.id)) || null;
    return jsonRes(200, {
      gamesPlayed: myScores.length,
      wins,
      winRate: myScores.length > 0 ? Math.round((wins / myScores.length) * 100) : 0,
      bestScore: myScores.reduce((max, s) => Math.max(max, s.score), 0),
      tournamentsJoined: tournamentsEntered.length,
      tournamentWins,
      xp: currentUser.xp,
      level: currentUser.level,
      streakDays: currentUser.streakDays,
      clan: myClan,
    });
  }

  // =========================================================================
  // (9) WATCH PARTY
  // =========================================================================
  if (pathname === '/api/watch-parties' && method === 'GET') {
    const gate = checkFeatureGate(db, 'watchParty', 'Watch Party');
    if (gate) return gate;
    const parties = (db.watchParties || []).filter((wp) => {
      if (isBlockedBetween(db, currentUser.id, wp.hostId)) return false;
      if (wp.visibility === 'public' || wp.hostId === currentUser.id || wp.participantIds.includes(currentUser.id)) {
        return true;
      }
      return wp.visibility === 'friends' && areAcceptedFriends(db, currentUser.id, wp.hostId);
    });
    return jsonRes(200, { parties });
  }

  if (pathname === '/api/watch-parties' && method === 'POST') {
    const gate = checkFeatureGate(db, 'watchParty', 'Watch Party');
    if (gate) return gate;
    const title = String(body.title || '').trim().slice(0, 80);
    const mediaUrl = sanitizeHttpUrl(typeof body.mediaUrl === 'string' ? body.mediaUrl : null, false);
    if (!title || !mediaUrl) {
      return jsonRes(400, { error: 'Provide a watch party title and valid HTTPS video/YouTube URL.' });
    }
    const mediaKind: WatchPartyRecord['mediaKind'] =
      mediaUrl.includes('youtube.com') || mediaUrl.includes('youtu.be') ? 'youtube' : 'mp4';
    const party: WatchPartyRecord = {
      id: newId('wp'),
      title,
      hostId: currentUser.id,
      hostUsername: currentUser.username,
      mediaUrl,
      mediaKind,
      playbackState: 'paused',
      positionSec: 0,
      lastSyncedAt: new Date().toISOString(),
      visibility: body.visibility === 'friends' ? 'friends' : 'public',
      participantIds: [currentUser.id],
      chatMessages: [],
      createdAt: new Date().toISOString(),
    };
    db.watchParties.unshift(party);
    await adapter.saveDb(db);
    return jsonRes(201, { party });
  }

  const wpSyncMatch = pathname.match(/^\/api\/watch-parties\/([^/]+)\/sync$/);
  if (wpSyncMatch && method === 'PATCH') {
    const wp = (db.watchParties || []).find((x) => x.id === wpSyncMatch[1]);
    if (!wp) return jsonRes(404, { error: 'Watch Party not found.' });
    if (wp.hostId !== currentUser.id) {
      if (!wp.participantIds.includes(currentUser.id)) wp.participantIds.push(currentUser.id);
      await adapter.saveDb(db);
      return jsonRes(200, { party: wp });
    }
    if (body.playbackState === 'playing' || body.playbackState === 'paused') {
      wp.playbackState = body.playbackState;
    }
    if (typeof body.positionSec === 'number' && !Number.isNaN(body.positionSec)) {
      wp.positionSec = Math.max(0, body.positionSec);
    }
    wp.lastSyncedAt = new Date().toISOString();
    await adapter.saveDb(db);
    return jsonRes(200, { party: wp });
  }

  const wpChatMatch = pathname.match(/^\/api\/watch-parties\/([^/]+)\/chat$/);
  if (wpChatMatch && method === 'POST') {
    const wp = (db.watchParties || []).find((x) => x.id === wpChatMatch[1]);
    if (!wp) return jsonRes(404, { error: 'Watch Party not found.' });
    const content = String(body.content || '').trim().slice(0, 500);
    if (!content) return jsonRes(400, { error: 'Message required.' });
    if (!wp.participantIds.includes(currentUser.id)) wp.participantIds.push(currentUser.id);
    wp.chatMessages.push({
      id: newId('wpm'),
      userId: currentUser.id,
      username: currentUser.username,
      content,
      createdAt: new Date().toISOString(),
    });
    if (wp.chatMessages.length > 100) wp.chatMessages = wp.chatMessages.slice(-100);
    await adapter.saveDb(db);
    return jsonRes(201, { party: wp });
  }

  // =========================================================================
  // (11) CLAN SYSTEM
  // =========================================================================
  if (pathname === '/api/clans' && method === 'GET') {
    return jsonRes(200, { clans: (db.clans || []).slice(0, 50) });
  }

  if (pathname === '/api/clans' && method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 48);
    const tag = String(body.tag || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (name.length < 3 || tag.length < 2) {
      return jsonRes(400, { error: 'Clan name (3+ chars) and tag (2–6 alphanumeric chars) required.' });
    }
    if ((db.clans || []).some((c) => c.tag === tag || c.name.toLowerCase() === name.toLowerCase())) {
      return jsonRes(409, { error: 'Clan name or tag is already taken.' });
    }
    const clan: ClanRecord = {
      id: newId('clan'),
      name,
      tag,
      description: String(body.description || '').trim().slice(0, 240),
      badgeColor: String(body.badgeColor || '#6D5DF6').slice(0, 16),
      leaderId: currentUser.id,
      officerIds: [],
      memberIds: [currentUser.id],
      xpTotal: currentUser.xp || 0,
      wins: 0,
      createdAt: new Date().toISOString(),
    };
    db.clans.unshift(clan);
    await adapter.saveDb(db);
    return jsonRes(201, { clan });
  }

  const clanJoinMatch = pathname.match(/^\/api\/clans\/([^/]+)\/join$/);
  if (clanJoinMatch && method === 'POST') {
    const clan = (db.clans || []).find((c) => c.id === clanJoinMatch[1]);
    if (!clan) return jsonRes(404, { error: 'Clan not found.' });
    for (const c of db.clans) {
      c.memberIds = c.memberIds.filter((id) => id !== currentUser.id || c.id === clan.id);
    }
    if (!clan.memberIds.includes(currentUser.id)) {
      clan.memberIds.push(currentUser.id);
      clan.xpTotal += currentUser.xp || 0;
    }
    await adapter.saveDb(db);
    return jsonRes(200, { clan });
  }

  const clanLeaveMatch = pathname.match(/^\/api\/clans\/([^/]+)\/leave$/);
  if (clanLeaveMatch && method === 'POST') {
    const clan = (db.clans || []).find((c) => c.id === clanLeaveMatch[1]);
    if (!clan) return jsonRes(404, { error: 'Clan not found.' });
    clan.memberIds = clan.memberIds.filter((id) => id !== currentUser.id);
    if (clan.memberIds.length === 0) {
      db.clans = db.clans.filter((c) => c.id !== clan.id);
    } else if (clan.leaderId === currentUser.id) {
      clan.leaderId = clan.memberIds[0];
    }
    await adapter.saveDb(db);
    return jsonRes(200, { left: true });
  }

  // =========================================================================
  // (12) MISSION CENTER & (30) DAILY MYSTERY
  // =========================================================================
  if (pathname === '/api/missions' && method === 'GET') {
    const prog = getMissionProgressForUser(db.missionProgressByUser, currentUser.id);
    const today = new Date().toISOString().slice(0, 10);
    const dayIdx = Math.abs(today.split('-').reduce((a, b) => a + parseInt(b, 10), 0)) % DAILY_MYSTERIES.length;
    const mystery = DAILY_MYSTERIES[dayIdx];
    const joinedClanOrServer =
      db.servers.some((s) => s.memberIds.includes(currentUser.id)) ||
      (db.clans || []).some((c) => c.memberIds.includes(currentUser.id));

    const missions = MISSION_CATALOG.map((m) => {
      let current = 1;
      if (m.id === 'daily_chat_5') current = Math.min(5, currentUser.stats?.messagesSent || 0);
      if (m.id === 'daily_arcade_win') current = Math.min(1, prog.arcadeWinsToday);
      if (m.id === 'weekly_social_builder') current = joinedClanOrServer ? 1 : 0;
      const claimed = prog.claimedMissionIds.includes(m.id);
      return {
        ...m,
        current,
        completed: current >= m.target,
        claimed,
      };
    });

    await adapter.saveDb(db);
    return jsonRes(200, {
      missions,
      dailyMystery: {
        date: today,
        prompt: mystery.prompt,
        hint: mystery.hint,
        solvedToday: prog.mysterySolvedDate === today,
        rewardXp: 75,
      },
    });
  }

  const missionClaimMatch = pathname.match(/^\/api\/missions\/([^/]+)\/claim$/);
  if (missionClaimMatch && method === 'POST') {
    const mission = MISSION_CATALOG.find((m) => m.id === missionClaimMatch[1]);
    if (!mission) return jsonRes(404, { error: 'Mission not found.' });
    const prog = getMissionProgressForUser(db.missionProgressByUser, currentUser.id);
    if (prog.claimedMissionIds.includes(mission.id)) {
      return jsonRes(409, { error: 'Mission reward already claimed for this period.' });
    }
    const eligible =
      mission.id === 'daily_checkin' ||
      (mission.id === 'daily_chat_5' && (currentUser.stats?.messagesSent || 0) >= 5) ||
      (mission.id === 'daily_arcade_win' && prog.arcadeWinsToday >= 1) ||
      (mission.id === 'weekly_social_builder' &&
        (db.servers.some((s) => s.memberIds.includes(currentUser.id)) ||
          (db.clans || []).some((c) => c.memberIds.includes(currentUser.id))));
    if (!eligible) {
      return jsonRes(400, { error: 'Complete the mission objective before claiming its reward.' });
    }
    prog.claimedMissionIds.push(mission.id);
    grantXpServerSide(db, currentUser, mission.xpReward, adapter);
    await adapter.saveDb(db);
    return jsonRes(200, { claimed: true, xpGranted: mission.xpReward, xp: currentUser.xp, level: currentUser.level });
  }

  if (pathname === '/api/daily-mystery/solve' && method === 'POST') {
    const prog = getMissionProgressForUser(db.missionProgressByUser, currentUser.id);
    const today = new Date().toISOString().slice(0, 10);
    if (prog.mysterySolvedDate === today) {
      return jsonRes(409, { error: 'You already solved today’s mystery!' });
    }
    const dayIdx = Math.abs(today.split('-').reduce((a, b) => a + parseInt(b, 10), 0)) % DAILY_MYSTERIES.length;
    const mystery = DAILY_MYSTERIES[dayIdx];
    const guess = String(body.answer || '').trim().toLowerCase();
    if (!guess.includes(mystery.answer)) {
      return jsonRes(400, { error: 'Not quite right — check the hint and try again!' });
    }
    prog.mysterySolvedDate = today;
    grantXpServerSide(db, currentUser, 75, adapter);
    await adapter.saveDb(db);
    return jsonRes(200, { solved: true, xpGranted: 75, xp: currentUser.xp, level: currentUser.level });
  }

  // =========================================================================
  // (13) AI COMPANION, (14) MEETING NOTES, (15) BOT BUILDER, (16) CREATIVE STUDIO
  // =========================================================================
  if (pathname === '/api/ai/companion' && method === 'POST') {
    const gate = checkFeatureGate(db, 'aiStudio', 'AI Studio');
    if (gate) return gate;
    const message = String(body.message || '').trim().slice(0, 2000);
    const mode = String(body.mode || 'productivity');
    if (!message) return jsonRes(400, { error: 'Prompt message is required.' });
    const answer = await adapter.generateAiText(
      `You are NEXORA Companion (mode: ${mode}). Assist ${currentUser.username} clearly and concisely without inventing user data.`,
      message
    );
    if (answer === null) {
      return jsonRes(503, {
        configured: false,
        error: 'GEMINI_API_KEY is NOT CONFIGURED or was rejected by upstream Gemini API. Set a valid GEMINI_API_KEY in secrets/env.',
      });
    }
    return jsonRes(200, { reply: answer, configured: true });
  }

  if (pathname === '/api/ai/meeting-notes' && method === 'GET') {
    const notes = (db.aiMeetingNotes || []).filter((n) => n.creatorId === currentUser.id);
    return jsonRes(200, { notes });
  }

  if (pathname === '/api/ai/meeting-notes' && method === 'POST') {
    const gate = checkFeatureGate(db, 'aiStudio', 'AI Studio');
    if (gate) return gate;
    if (body.allParticipantsConsented !== true) {
      return jsonRes(400, { error: 'Explicit participant consent confirmation is strictly required before generating meeting notes.' });
    }
    const title = String(body.title || '').trim().slice(0, 90);
    const transcript = String(body.transcript || '').trim().slice(0, 6000);
    if (title.length < 2 || transcript.length < 15) {
      return jsonRes(400, { error: 'Meeting title and transcript (15+ characters) are required.' });
    }
    const aiOut = await adapter.generateAiText(
      'Summarize these consented meeting notes into a brief executive summary and 3–5 concrete bullet action items.',
      `Title: ${title}\nTranscript:\n${transcript}`
    );
    if (aiOut === null) {
      return jsonRes(503, {
        configured: false,
        error: 'GEMINI_API_KEY is NOT CONFIGURED or rejected by upstream Gemini API. Configure a valid GEMINI_API_KEY to summarize meeting transcripts.',
      });
    }
    const lines = aiOut
      .split('\n')
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);
    const note: AiMeetingNoteRecord = {
      id: newId('mtn'),
      creatorId: currentUser.id,
      title,
      participants: [{ userId: currentUser.id, username: currentUser.username, consented: true }],
      transcript,
      summary: aiOut,
      actionItems: lines.slice(0, 5),
      createdAt: new Date().toISOString(),
    };
    db.aiMeetingNotes.unshift(note);
    await adapter.saveDb(db);
    return jsonRes(201, { note });
  }

  if (pathname === '/api/ai/bots' && method === 'GET') {
    const gate = checkFeatureGate(db, 'aiBots', 'AI Bot Builder');
    if (gate) return gate;
    const myServers = getAccessibleServerIds(db, currentUser.id);
    const bots = (db.aiBots || []).filter(
      (b) => b.ownerId === currentUser.id || myServers.has(b.serverId)
    );
    return jsonRes(200, { bots });
  }

  if (pathname === '/api/ai/bots' && method === 'POST') {
    const gate = checkFeatureGate(db, 'aiBots', 'AI Bot Builder');
    if (gate) return gate;
    const name = String(body.name || '').trim().slice(0, 40);
    const serverId = String(body.serverId || '');
    const triggerType = (['prefix', 'keyword', 'welcome'].includes(String(body.triggerType))
      ? body.triggerType
      : 'prefix') as UserAiBotRecord['triggerType'];
    const triggerValue = String(body.triggerValue || '!help').trim().slice(0, 32);
    const responseTemplate = String(body.responseTemplate || '').trim().slice(0, 500);
    const srv = db.servers.find((s) => s.id === serverId && s.ownerId === currentUser.id);
    if (!srv && !isOwner) {
      return jsonRes(403, { error: 'You must be the owner of the target server to attach a bot.' });
    }
    if (name.length < 2 || !responseTemplate) {
      return jsonRes(400, { error: 'Bot name and response template are required.' });
    }
    const bot: UserAiBotRecord = {
      id: newId('bot'),
      ownerId: currentUser.id,
      ownerUsername: currentUser.username,
      name,
      serverId,
      triggerType,
      triggerValue,
      responseTemplate,
      useAiEnhance: Boolean(body.useAiEnhance),
      enabled: true,
      triggerCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.aiBots.unshift(bot);
    await adapter.saveDb(db);
    return jsonRes(201, { bot });
  }

  const botMatch = pathname.match(/^\/api\/ai\/bots\/([^/]+)$/);
  if (botMatch) {
    const bot = (db.aiBots || []).find((b) => b.id === botMatch[1]);
    if (!bot) return jsonRes(404, { error: 'Bot not found.' });
    if (bot.ownerId !== currentUser.id && !isOwner) return jsonRes(403, { error: 'Permission denied.' });
    if (method === 'PATCH') {
      if (typeof body.enabled === 'boolean') bot.enabled = body.enabled;
      if (typeof body.responseTemplate === 'string' && body.responseTemplate.trim()) {
        bot.responseTemplate = body.responseTemplate.trim().slice(0, 500);
      }
      await adapter.saveDb(db);
      return jsonRes(200, { bot });
    }
    if (method === 'DELETE') {
      db.aiBots = db.aiBots.filter((b) => b.id !== bot.id);
      await adapter.saveDb(db);
      return jsonRes(200, { deleted: true });
    }
  }

  if (pathname === '/api/ai/creative-studio' && method === 'POST') {
    const gate = checkFeatureGate(db, 'aiStudio', 'AI Creative Studio');
    if (gate) return gate;
    const prompt = String(body.prompt || '').trim().slice(0, 400);
    const kind = String(body.kind || 'banner');
    if (prompt.length < 3) return jsonRes(400, { error: 'Describe what you want to design.' });
    const aiBrief = await adapter.generateAiText(
      `You are a NEXORA Creative Director. Return a short 3-line design direction (palette, layout, typography) for a ${kind}.`,
      prompt
    );
    return jsonRes(200, {
      configured: aiBrief !== null,
      imageGenerationAvailable: false,
      notice:
        aiBrief === null
          ? 'GEMINI_API_KEY is NOT CONFIGURED. Vector SVG preview generated locally; live AI creative direction requires GEMINI_API_KEY.'
          : 'AI design brief generated via Gemini; vector SVG banner preview rendered locally.',
      designBrief:
        aiBrief ||
        'Local Vector Preview: Primary Violet (#6D5DF6), Cobalt (#3B82F6), Cyan Glow (#06B6D4).',
      prompt,
      kind,
    });
  }

  // =========================================================================
  // (18) SMART RECOMMENDATIONS
  // =========================================================================
  if (pathname === '/api/recommendations' && method === 'GET') {
    const myServers = getAccessibleServerIds(db, currentUser.id);
    const suggestedServers = db.servers
      .filter((s) => s.status === 'active' && s.visibility === 'public' && !myServers.has(s.id))
      .sort((a, b) => b.memberIds.length - a.memberIds.length)
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category || 'Community',
        memberCount: s.memberIds.length,
        iconColor: s.iconColor,
      }));
    const suggestedEvents = (db.events || [])
      .filter((e) => !e.serverId || myServers.has(e.serverId))
      .slice(0, 3);
    const suggestedApps = (db.miniApps || [])
      .filter((a) => a.status === 'APPROVED')
      .slice(0, 4);
    return jsonRes(200, {
      suggestedServers,
      suggestedEvents,
      suggestedApps,
      nitroRecommended: !isNitroActive(currentUser) && !isOwner,
    });
  }

  return null;
}
