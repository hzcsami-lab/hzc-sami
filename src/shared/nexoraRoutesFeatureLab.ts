import type {
  AvatarWorldState,
  CityDistrictCheckInRecord,
  FeatureLabDifficulty,
  FeatureLabHistoryEntry,
  FeatureLabRequestRecord,
  FeatureLabStatus,
  FeatureLabTier,
  UserAutomationRuleRecord,
} from '../types.ts';
import {
  ALL_FEATURE_LAB_ITEMS,
  detectDuplicateIdeas,
  FEATURE_LAB_CATEGORIES,
  FEATURE_LAB_DB_MIGRATION_PLAN,
  FEATURE_LAB_DEPENDENCY_MAP,
  FEATURE_LAB_DEPLOYMENT_GUIDE,
  FEATURE_LAB_INTEGRATIONS_MATRIX,
  FEATURE_LAB_ROADMAP_PHASES,
  FEATURE_LAB_SECURITY_CHECKLIST,
  FEATURE_LAB_TESTING_REPORT,
} from './featureLabCatalog.ts';
import {
  isUsableGeminiKey,
  isVerifiedOwnerAccount,
  type DatabaseSchema,
} from './nexoraCore.ts';
import {
  appendAuditLog,
  authenticateRequest,
  checkMaintenanceGate,
  createUserNotification,
  grantXpServerSide,
  isBlockedBetween,
  jsonRes,
  newId,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';

const VALID_LAB_STATUSES: FeatureLabStatus[] = [
  'IDEA',
  'PLANNED',
  'APPROVED',
  'IN DEVELOPMENT',
  'TESTING',
  'COMPLETED',
  'NOT CONFIGURED',
  'CANCELLED',
];

const VALID_DIFFICULTIES: FeatureLabDifficulty[] = ['Easy', 'Medium', 'Hard', 'Advanced'];
const VALID_TIERS: FeatureLabTier[] = ['Free', 'Premium'];

export const NEXORA_CITY_DISTRICTS = [
  {
    id: 'nexus_plaza',
    name: 'Nexus Central Plaza',
    tagline: 'Holographic skyline, community beacons & live social hub.',
    accent: '#6D5DF6',
    secondary: '#22D3EE',
    glyph: '🏛️',
  },
  {
    id: 'cyber_arcade',
    name: 'Cyber Neon Arcade',
    tagline: 'Tournament coliseum, arcade cabinets & leaderboard towers.',
    accent: '#06B6D4',
    secondary: '#3B82F6',
    glyph: '🕹️',
  },
  {
    id: 'lumina_market',
    name: 'Lumina Grand Bazaar',
    tagline: '520+ cosmetics atelier, auction hall & top-up pavilion.',
    accent: '#F472B6',
    secondary: '#A78BFA',
    glyph: '💎',
  },
  {
    id: 'quantum_studio',
    name: 'Quantum Creator Lab',
    tagline: 'AI Studio forge, bot foundry & creator portfolio galleries.',
    accent: '#3B82F6',
    secondary: '#8B5CF6',
    glyph: '🧪',
  },
  {
    id: 'nebula_campus',
    name: 'Nebula Study Campus',
    tagline: 'Focus Pomodoro domes, EduAI library & study workspaces.',
    accent: '#10B981',
    secondary: '#22D3EE',
    glyph: '🎓',
  },
  {
    id: 'aurora_harbor',
    name: 'Aurora Sky Harbor',
    tagline: 'Launchpad linking NEXORA City directly to orbital planets.',
    accent: '#F59E0B',
    secondary: '#6D5DF6',
    glyph: '🚀',
  },
] as const;

function defaultAvatarWorld(userId: string): AvatarWorldState {
  return {
    userId,
    avatarStyle: 'prism_voyager',
    outfitColor: '#6D5DF6',
    accessory: 'Cyan Holo Visor',
    auraEffect: 'Nebula Pulse',
    homeDistrictId: 'nexus_plaza',
    cityTagline: 'Exploring the NEXORA Ecosystem',
    visitsCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

function getEffectiveFeatureState(db: DatabaseSchema, featureId: string, baseStatus: FeatureLabStatus, baseProgress: number) {
  const ov = (db.featureLabOverrides || {})[featureId];
  if (!ov) {
    return {
      status: baseStatus,
      progressPct: baseProgress,
      reviewNote: undefined as string | undefined,
      updatedAt: undefined as string | undefined,
      updatedBy: undefined as string | undefined,
    };
  }
  return {
    status: ov.status,
    progressPct: ov.progressPct,
    reviewNote: ov.reviewNote,
    updatedAt: ov.updatedAt,
    updatedBy: ov.updatedBy,
  };
}

export async function handleFeatureLabRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { pathname, method, query } = req;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const db = adapter.getDb();

  const auth = await authenticateRequest(req, adapter);
  if (!auth) return null;
  const currentUser = auth.user;
  const isOwner = isVerifiedOwnerAccount(db, currentUser);

  const maint = checkMaintenanceGate(req, db, currentUser);
  if (maint) return maint;

  // =========================================================================
  // NEXORA FEATURE LAB (1,200+ CATALOGUE, SEARCH, FILTERS, BOOKMARKS)
  // =========================================================================
  if (pathname === '/api/feature-lab/catalog' && method === 'GET') {
    const q = (query.get('q') || '').trim().toLowerCase();
    const category = (query.get('category') || '').trim();
    const difficulty = (query.get('difficulty') || '').trim();
    const tier = (query.get('tier') || '').trim();
    const statusFilter = (query.get('status') || '').trim();
    const phaseRaw = Number(query.get('phase') || '0');
    const bookmarkedOnly = query.get('bookmarkedOnly') === 'true';
    const page = Math.max(1, Number(query.get('page') || '1'));
    const limit = Math.min(60, Math.max(6, Number(query.get('limit') || '24')));

    const userBookmarks = new Set((db.featureLabBookmarks || {})[currentUser.id] || []);

    const statusCounts: Record<FeatureLabStatus, number> = {
      IDEA: 0,
      PLANNED: 0,
      APPROVED: 0,
      'IN DEVELOPMENT': 0,
      TESTING: 0,
      COMPLETED: 0,
      'NOT CONFIGURED': 0,
      CANCELLED: 0,
    };

    const categoryTotals = new Map<string, { total: number; completed: number; phase: number }>();

    const mergedAll = ALL_FEATURE_LAB_ITEMS.map((item) => {
      const eff = getEffectiveFeatureState(db, item.id, item.defaultStatus, item.progressPct);
      statusCounts[eff.status] = (statusCounts[eff.status] || 0) + 1;
      const catBucket = categoryTotals.get(item.category) || { total: 0, completed: 0, phase: item.phase };
      catBucket.total += 1;
      if (eff.status === 'COMPLETED') catBucket.completed += 1;
      categoryTotals.set(item.category, catBucket);

      return {
        ...item,
        status: eff.status,
        progressPct: eff.progressPct,
        reviewNote: eff.reviewNote,
        updatedAt: eff.updatedAt,
        updatedBy: eff.updatedBy,
        bookmarked: userBookmarks.has(item.id),
      };
    });

    const filtered = mergedAll.filter((item) => {
      if (category && category !== 'ALL' && item.category !== category) return false;
      if (difficulty && difficulty !== 'ALL' && item.difficulty !== difficulty) return false;
      if (tier && tier !== 'ALL' && item.tier !== tier) return false;
      if (statusFilter && statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (phaseRaw > 0 && item.phase !== phaseRaw) return false;
      if (bookmarkedOnly && !item.bookmarked) return false;
      if (q) {
        const hay = `${item.id} ${item.name} ${item.category} ${item.shortDescription} ${item.howItWorks} ${item.userBenefit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const totalMatched = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalMatched / limit));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice((safePage - 1) * limit, safePage * limit);

    return jsonRes(200, {
      items,
      totalCatalog: ALL_FEATURE_LAB_ITEMS.length,
      totalMatched,
      page: safePage,
      limit,
      totalPages,
      bookmarks: Array.from(userBookmarks),
      statusCounts,
      categories: FEATURE_LAB_CATEGORIES.map((catName, idx) => ({
        number: idx + 1,
        name: catName,
        phase: categoryTotals.get(catName)?.phase || 1,
        total: categoryTotals.get(catName)?.total || 0,
        completed: categoryTotals.get(catName)?.completed || 0,
      })),
    });
  }

  const bookmarkMatch = pathname.match(/^\/api\/feature-lab\/([^/]+)\/bookmark$/);
  if (bookmarkMatch && method === 'POST') {
    const featureId = bookmarkMatch[1];
    const exists = ALL_FEATURE_LAB_ITEMS.some((i) => i.id === featureId);
    if (!exists) return jsonRes(404, { error: 'Feature ID not found in catalog.' });

    if (!db.featureLabBookmarks) db.featureLabBookmarks = {};
    const currentList = db.featureLabBookmarks[currentUser.id] || [];
    const idx = currentList.indexOf(featureId);
    let bookmarked = false;
    if (idx >= 0) {
      currentList.splice(idx, 1);
      bookmarked = false;
    } else {
      currentList.unshift(featureId);
      bookmarked = true;
    }
    db.featureLabBookmarks[currentUser.id] = currentList;
    await adapter.saveDb(db);
    return jsonRes(200, { featureId, bookmarked, bookmarks: currentList });
  }

  if (pathname === '/api/feature-lab/check-duplicate' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 120);
    const description = String(body.description || '').trim().slice(0, 600);
    const matches = detectDuplicateIdeas(title, description, db.featureLabRequests || []);
    const strongDuplicate = matches.some((m) => m.similarityPct >= 78);
    return jsonRes(200, { matches, strongDuplicate });
  }

  if (pathname === '/api/feature-lab/requests' && method === 'GET') {
    const requests = (db.featureLabRequests || []).slice(0, 150);
    return jsonRes(200, { requests });
  }

  if (pathname === '/api/feature-lab/requests' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 100);
    const category = String(body.category || '').trim().slice(0, 80) || FEATURE_LAB_CATEGORIES[0];
    const description = String(body.description || '').trim().slice(0, 500);
    const howItWorks = String(body.howItWorks || '').trim().slice(0, 500) || 'Community-proposed capability integrated into NEXORA services.';
    const difficulty = VALID_DIFFICULTIES.includes(body.difficulty as FeatureLabDifficulty)
      ? (body.difficulty as FeatureLabDifficulty)
      : 'Medium';
    const tier = VALID_TIERS.includes(body.tier as FeatureLabTier)
      ? (body.tier as FeatureLabTier)
      : 'Free';
    const confirmNotDuplicate = body.confirmNotDuplicate === true;

    if (title.length < 4 || description.length < 10) {
      return jsonRes(400, { error: 'Provide a clear feature title (min 4 chars) and description (min 10 chars).' });
    }

    const matches = detectDuplicateIdeas(title, description, db.featureLabRequests || []);
    const strongDuplicate = matches.find((m) => m.similarityPct >= 80);
    if (strongDuplicate && !confirmNotDuplicate) {
      return jsonRes(409, {
        error: `Potential duplicate detected (${strongDuplicate.similarityPct}% match with "${strongDuplicate.name}"). Review matches or confirm your idea is distinct.`,
        duplicateMatches: matches,
      });
    }

    const now = new Date().toISOString();
    const record: FeatureLabRequestRecord = {
      id: newId('freq'),
      authorId: currentUser.id,
      authorUsername: currentUser.username,
      title,
      category,
      description,
      howItWorks,
      difficulty,
      tier,
      status: isOwner ? 'APPROVED' : 'IDEA',
      upvoteUserIds: [currentUser.id],
      similarFeatureIds: matches.map((m) => m.id),
      createdAt: now,
      updatedAt: now,
    };

    if (!db.featureLabRequests) db.featureLabRequests = [];
    db.featureLabRequests.unshift(record);
    await adapter.saveDb(db);
    return jsonRes(201, { request: record, duplicateMatches: matches });
  }

  const reqUpvoteMatch = pathname.match(/^\/api\/feature-lab\/requests\/([^/]+)\/upvote$/);
  if (reqUpvoteMatch && method === 'POST') {
    const reqItem = (db.featureLabRequests || []).find((r) => r.id === reqUpvoteMatch[1]);
    if (!reqItem) return jsonRes(404, { error: 'Feature request not found.' });
    const idx = reqItem.upvoteUserIds.indexOf(currentUser.id);
    if (idx >= 0) reqItem.upvoteUserIds.splice(idx, 1);
    else reqItem.upvoteUserIds.push(currentUser.id);
    reqItem.updatedAt = new Date().toISOString();
    await adapter.saveDb(db);
    return jsonRes(200, { request: reqItem });
  }

  if (pathname === '/api/feature-lab/history' && method === 'GET') {
    const baseline: FeatureLabHistoryEntry[] = [
      {
        id: 'hist_base_v3',
        featureId: 'NXF-ECOSYSTEM',
        featureName: 'NEXORA 1,200+ Feature Lab & City + Analytics Core',
        versionTag: 'v4.0',
        fromStatus: 'IN DEVELOPMENT',
        toStatus: 'COMPLETED',
        progressPct: 100,
        note: 'Indexed 60 categories × 20 features (1,200 total), Duplicate Detector, NEXORA City, Avatar World, Automations & Owner Analytics.',
        actorUsername: 'NEXORA Core',
        createdAt: '2026-12-11T12:00:00.000Z',
      },
      {
        id: 'hist_base_v2',
        featureId: 'NXF-VIRTUAL',
        featureName: 'Universe Galaxy, Constellation, Memory Capsules & Trading Cards',
        versionTag: 'v3.0',
        fromStatus: 'TESTING',
        toStatus: 'COMPLETED',
        progressPct: 100,
        note: 'Shipped interactive planets, star Constellation map, time-locked Capsules & P2P Card Trading.',
        actorUsername: 'NEXORA Core',
        createdAt: '2026-11-20T12:00:00.000Z',
      },
      {
        id: 'hist_base_v1',
        featureId: 'NXF-COMMERCE',
        featureName: 'Home Landing, 520+ Decorations & Free Fire Topup Store',
        versionTag: 'v2.0',
        fromStatus: 'TESTING',
        toStatus: 'COMPLETED',
        progressPct: 100,
        note: 'Preserved all user IDs, fixed Home default route, added bKash & Topup workflows + 520+ cosmetics.',
        actorUsername: 'NEXORA Core',
        createdAt: '2026-10-15T12:00:00.000Z',
      },
    ];
    return jsonRes(200, {
      history: [...(db.featureLabHistory || []), ...baseline].slice(0, 100),
    });
  }

  if (pathname === '/api/feature-lab/deliverables' && method === 'GET') {
    const phaseProgress = FEATURE_LAB_ROADMAP_PHASES.map((ph) => {
      const items = ALL_FEATURE_LAB_ITEMS.filter((i) => i.phase === ph.phase);
      let completedCount = 0;
      let progressSum = 0;
      for (const item of items) {
        const eff = getEffectiveFeatureState(db, item.id, item.defaultStatus, item.progressPct);
        if (eff.status === 'COMPLETED') completedCount += 1;
        progressSum += eff.progressPct;
      }
      return {
        ...ph,
        totalFeatures: items.length,
        completedFeatures: completedCount,
        avgProgressPct: items.length > 0 ? Math.round(progressSum / items.length) : 0,
      };
    });

    const geminiConfigured = isUsableGeminiKey(adapter.getEnv('GEMINI_API_KEY'));
    const vapidConfigured = Boolean(
      (adapter.getEnv('VAPID_PUBLIC_KEY') || '').trim() &&
        (adapter.getEnv('VAPID_PRIVATE_KEY') || '').trim()
    );
    const turnConfigured = Boolean((adapter.getEnv('TURN_URLS') || '').trim());
    const topupConfigured = Boolean(
      (adapter.getEnv('TOPUP_SUPPLIER_API_KEY') || db.topupSupplierConfig?.apiKey || '').trim() &&
        (adapter.getEnv('TOPUP_SUPPLIER_API_URL') || db.topupSupplierConfig?.apiBaseUrl || '').trim()
    );
    const firebaseConfigured = Boolean(
      (adapter.getEnv('FIREBASE_PROJECT_ID') || adapter.getEnv('VITE_FIREBASE_PROJECT_ID') || '').trim()
    );

    const liveIntegrations = FEATURE_LAB_INTEGRATIONS_MATRIX.map((entry) => {
      let runtimeStatus = 'AVAILABLE (BUILT-IN)';
      if (entry.name.includes('Gemini')) runtimeStatus = geminiConfigured ? 'CONFIGURED' : 'NOT CONFIGURED';
      else if (entry.name.includes('VAPID')) runtimeStatus = vapidConfigured ? 'CONFIGURED' : 'NOT CONFIGURED';
      else if (entry.name.includes('STUN / TURN')) runtimeStatus = turnConfigured ? 'CONFIGURED' : 'STUN ONLY (TURN NOT CONFIGURED)';
      else if (entry.name.includes('Topup')) runtimeStatus = topupConfigured ? 'CONFIGURED' : 'MANUAL BKASH ACTIVE';
      else if (entry.name.includes('Firebase')) runtimeStatus = firebaseConfigured ? 'CONFIGURED' : 'LOCAL AUTH ACTIVE';
      else if (entry.name.includes('R2')) runtimeStatus = 'NOT CONFIGURED';
      return { ...entry, runtimeStatus };
    });

    return jsonRes(200, {
      totalFeatures: ALL_FEATURE_LAB_ITEMS.length,
      totalCategories: FEATURE_LAB_CATEGORIES.length,
      categories: FEATURE_LAB_CATEGORIES.map((name, idx) => ({
        number: idx + 1,
        name,
        phase: ALL_FEATURE_LAB_ITEMS.find((i) => i.category === name)?.phase || 1,
      })),
      roadmapPhases: phaseProgress,
      integrations: liveIntegrations,
      dependencyMap: FEATURE_LAB_DEPENDENCY_MAP,
      securityChecklist: FEATURE_LAB_SECURITY_CHECKLIST,
      dbMigrationPlan: FEATURE_LAB_DB_MIGRATION_PLAN,
      testingReport: FEATURE_LAB_TESTING_REPORT,
      deploymentGuide: FEATURE_LAB_DEPLOYMENT_GUIDE,
    });
  }

  // Owner Feature Lab Controls
  const ownerFeatureMatch = pathname.match(/^\/api\/owner\/feature-lab\/([^/]+)$/);
  if (ownerFeatureMatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const featureId = ownerFeatureMatch[1];
    const base = ALL_FEATURE_LAB_ITEMS.find((i) => i.id === featureId);
    if (!base) return jsonRes(404, { error: 'Feature ID not found.' });

    const nextStatus = VALID_LAB_STATUSES.includes(body.status as FeatureLabStatus)
      ? (body.status as FeatureLabStatus)
      : base.defaultStatus;
    const rawPct = body.progressPct !== undefined ? Number(body.progressPct) : undefined;
    const progressPct =
      rawPct !== undefined && !Number.isNaN(rawPct)
        ? Math.min(100, Math.max(0, Math.round(rawPct)))
        : nextStatus === 'COMPLETED'
          ? 100
          : nextStatus === 'CANCELLED'
            ? 0
            : base.progressPct;
    const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim().slice(0, 240) : undefined;

    if (!db.featureLabOverrides) db.featureLabOverrides = {};
    const prevState = getEffectiveFeatureState(db, featureId, base.defaultStatus, base.progressPct);
    const now = new Date().toISOString();

    db.featureLabOverrides[featureId] = {
      featureId,
      status: nextStatus,
      progressPct,
      reviewNote,
      updatedAt: now,
      updatedBy: currentUser.username,
    };

    if (!db.featureLabHistory) db.featureLabHistory = [];
    db.featureLabHistory.unshift({
      id: newId('hist'),
      featureId,
      featureName: base.name,
      versionTag: base.versionTag,
      fromStatus: prevState.status,
      toStatus: nextStatus,
      progressPct,
      note: reviewNote || `Owner updated status to ${nextStatus} (${progressPct}%).`,
      actorUsername: currentUser.username,
      createdAt: now,
    });
    if (db.featureLabHistory.length > 200) db.featureLabHistory.length = 200;

    appendAuditLog(
      db,
      currentUser,
      'featurelab.update',
      'system',
      featureId,
      base.name,
      `${prevState.status} -> ${nextStatus} (${progressPct}%)`
    );
    await adapter.saveDb(db);
    return jsonRes(200, {
      feature: {
        ...base,
        status: nextStatus,
        progressPct,
        reviewNote,
        updatedAt: now,
        updatedBy: currentUser.username,
      },
    });
  }

  const ownerReqMatch = pathname.match(/^\/api\/owner\/feature-lab\/requests\/([^/]+)$/);
  if (ownerReqMatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const reqItem = (db.featureLabRequests || []).find((r) => r.id === ownerReqMatch[1]);
    if (!reqItem) return jsonRes(404, { error: 'Feature request not found.' });

    const prevStatus = reqItem.status;
    const nextStatus = VALID_LAB_STATUSES.includes(body.status as FeatureLabStatus)
      ? (body.status as FeatureLabStatus)
      : reqItem.status;
    const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim().slice(0, 240) : reqItem.reviewNote;
    reqItem.status = nextStatus;
    reqItem.reviewNote = reviewNote;
    reqItem.updatedAt = new Date().toISOString();

    if (!db.featureLabHistory) db.featureLabHistory = [];
    db.featureLabHistory.unshift({
      id: newId('hist'),
      featureId: reqItem.id,
      featureName: reqItem.title,
      versionTag: 'COMMUNITY',
      fromStatus: prevStatus,
      toStatus: nextStatus,
      progressPct: nextStatus === 'COMPLETED' ? 100 : nextStatus === 'APPROVED' ? 25 : 0,
      note: reviewNote || `Feature request status set to ${nextStatus}.`,
      actorUsername: currentUser.username,
      createdAt: reqItem.updatedAt,
    });

    createUserNotification(db, adapter, [reqItem.authorId], {
      kind: 'system',
      title: `Feature Idea Update: ${reqItem.title}`,
      body: `Status changed to ${nextStatus}${reviewNote ? ` — "${reviewNote}"` : ''}.`,
      linkSpace: 'feature_lab',
    });
    appendAuditLog(
      db,
      currentUser,
      'featurelab.request_review',
      'system',
      reqItem.id,
      reqItem.title,
      `${prevStatus} -> ${nextStatus}`
    );
    await adapter.saveDb(db);
    return jsonRes(200, { request: reqItem });
  }

  // =========================================================================
  // NEXORA CITY & AVATAR WORLD
  // =========================================================================
  if (pathname === '/api/city/overview' && method === 'GET') {
    const checkIns = (db.cityCheckIns || []).filter(
      (c) => c.userId === currentUser.id || !isBlockedBetween(db, currentUser.id, c.userId)
    );
    const countsByDistrict: Record<string, number> = {};
    for (const d of NEXORA_CITY_DISTRICTS) countsByDistrict[d.id] = 0;

    // Count unique users recently checked into each district
    const latestUserDistrict = new Map<string, string>();
    for (const ci of checkIns) {
      if (!latestUserDistrict.has(ci.userId)) {
        latestUserDistrict.set(ci.userId, ci.districtId);
        countsByDistrict[ci.districtId] = (countsByDistrict[ci.districtId] || 0) + 1;
      }
    }

    const myAvatar =
      (db.avatarWorldsByUser || {})[currentUser.id] || defaultAvatarWorld(currentUser.id);

    const recentVisitors = checkIns.slice(0, 24).map((ci) => {
      const av = (db.avatarWorldsByUser || {})[ci.userId] || defaultAvatarWorld(ci.userId);
      const usr = db.users.find((u) => u.id === ci.userId);
      return {
        ...ci,
        username: usr?.username || ci.username,
        avatarUrl: usr?.avatarUrl || '',
        avatarStyle: av.avatarStyle,
        outfitColor: av.outfitColor,
        auraEffect: av.auraEffect,
      };
    });

    return jsonRes(200, {
      districts: NEXORA_CITY_DISTRICTS.map((d) => ({
        ...d,
        activeExplorers: countsByDistrict[d.id] || 0,
      })),
      recentVisitors,
      myAvatar,
    });
  }

  if (pathname === '/api/city/checkin' && method === 'POST') {
    const districtId = String(body.districtId || 'nexus_plaza');
    const district = NEXORA_CITY_DISTRICTS.find((d) => d.id === districtId);
    if (!district) return jsonRes(404, { error: 'NEXORA City district not found.' });

    const moodNote = String(body.moodNote || '').trim().slice(0, 140) || `Visiting ${district.name}`;
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);

    if (!db.cityCheckIns) db.cityCheckIns = [];
    const alreadyCheckedInToday = db.cityCheckIns.some(
      (c) => c.userId === currentUser.id && c.checkedInAt.startsWith(todayKey)
    );

    const record: CityDistrictCheckInRecord = {
      id: newId('city'),
      userId: currentUser.id,
      username: currentUser.username,
      districtId: district.id,
      districtName: district.name,
      moodNote,
      checkedInAt: now.toISOString(),
    };
    db.cityCheckIns.unshift(record);
    if (db.cityCheckIns.length > 300) db.cityCheckIns.length = 300;

    if (!db.avatarWorldsByUser) db.avatarWorldsByUser = {};
    const prevAv = db.avatarWorldsByUser[currentUser.id] || defaultAvatarWorld(currentUser.id);
    const updatedAv: AvatarWorldState = {
      ...prevAv,
      homeDistrictId: district.id,
      visitsCount: (prevAv.visitsCount || 0) + 1,
      updatedAt: now.toISOString(),
    };
    db.avatarWorldsByUser[currentUser.id] = updatedAv;

    let xpGranted = 0;
    if (!alreadyCheckedInToday) {
      grantXpServerSide(db, currentUser, 15, adapter);
      xpGranted = 15;
    }

    await adapter.saveDb(db);
    return jsonRes(201, {
      checkIn: record,
      myAvatar: updatedAv,
      xpGranted,
    });
  }

  if (pathname === '/api/avatar-world' && method === 'PUT') {
    const validStyles = ['cyber_knight', 'nebula_mage', 'neon_synth', 'prism_voyager', 'eclipse_pilot'] as const;
    const avatarStyle = validStyles.includes(body.avatarStyle as (typeof validStyles)[number])
      ? (body.avatarStyle as AvatarWorldState['avatarStyle'])
      : 'prism_voyager';
    const outfitColor = /^#[0-9a-fA-F]{6}$/.test(String(body.outfitColor || ''))
      ? String(body.outfitColor)
      : '#6D5DF6';
    const accessory = String(body.accessory || 'Cyan Holo Visor').trim().slice(0, 48);
    const auraEffect = String(body.auraEffect || 'Nebula Pulse').trim().slice(0, 48);
    const homeDistrictId = NEXORA_CITY_DISTRICTS.some((d) => d.id === body.homeDistrictId)
      ? String(body.homeDistrictId)
      : 'nexus_plaza';
    const cityTagline = String(body.cityTagline || '').trim().slice(0, 90) || 'Exploring the NEXORA Ecosystem';

    if (!db.avatarWorldsByUser) db.avatarWorldsByUser = {};
    const prev = db.avatarWorldsByUser[currentUser.id] || defaultAvatarWorld(currentUser.id);
    const nextAvatar: AvatarWorldState = {
      ...prev,
      userId: currentUser.id,
      avatarStyle,
      outfitColor,
      accessory,
      auraEffect,
      homeDistrictId,
      cityTagline,
      updatedAt: new Date().toISOString(),
    };
    db.avatarWorldsByUser[currentUser.id] = nextAvatar;
    await adapter.saveDb(db);
    return jsonRes(200, { myAvatar: nextAvatar });
  }

  // =========================================================================
  // PERSONAL AUTOMATION CENTER
  // =========================================================================
  if (pathname === '/api/automations' && method === 'GET') {
    const rules = (db.automationRules || []).filter((r) => r.userId === currentUser.id);
    return jsonRes(200, { rules });
  }

  if (pathname === '/api/automations' && method === 'POST') {
    const validTriggers = ['incoming_friend_request', 'keyword_mention', 'daily_checkin', 'event_reminder', 'nitro_expiry'] as const;
    const validActions = ['send_notification', 'auto_reply_dm', 'bookmark_item', 'log_calendar'] as const;
    const name = String(body.name || '').trim().slice(0, 64);
    const trigger = validTriggers.includes(body.trigger as (typeof validTriggers)[number])
      ? (body.trigger as UserAutomationRuleRecord['trigger'])
      : 'keyword_mention';
    const action = validActions.includes(body.action as (typeof validActions)[number])
      ? (body.action as UserAutomationRuleRecord['action'])
      : 'send_notification';
    const pattern = String(body.pattern || '').trim().slice(0, 120);
    const actionPayload = String(body.actionPayload || '').trim().slice(0, 240);

    if (name.length < 2) return jsonRes(400, { error: 'Automation rule name is required.' });

    const rule: UserAutomationRuleRecord = {
      id: newId('auto'),
      userId: currentUser.id,
      name,
      trigger,
      action,
      pattern,
      actionPayload: actionPayload || 'Triggered NEXORA Automation rule.',
      enabled: true,
      runsCount: 0,
      createdAt: new Date().toISOString(),
    };
    if (!db.automationRules) db.automationRules = [];
    db.automationRules.unshift(rule);
    await adapter.saveDb(db);
    return jsonRes(201, { rule });
  }

  const autoMatch = pathname.match(/^\/api\/automations\/([^/]+)$/);
  if (autoMatch) {
    const rule = (db.automationRules || []).find(
      (r) => r.id === autoMatch[1] && (r.userId === currentUser.id || isOwner)
    );
    if (!rule) return jsonRes(404, { error: 'Automation rule not found.' });

    if (method === 'PATCH') {
      if (typeof body.enabled === 'boolean') rule.enabled = body.enabled;
      if (typeof body.name === 'string' && body.name.trim()) rule.name = body.name.trim().slice(0, 64);
      if (typeof body.pattern === 'string') rule.pattern = body.pattern.trim().slice(0, 120);
      if (typeof body.actionPayload === 'string') rule.actionPayload = body.actionPayload.trim().slice(0, 240);
      await adapter.saveDb(db);
      return jsonRes(200, { rule });
    }
    if (method === 'DELETE') {
      db.automationRules = (db.automationRules || []).filter((r) => r.id !== rule.id);
      await adapter.saveDb(db);
      return jsonRes(200, { deleted: true });
    }
  }

  // =========================================================================
  // OWNER SUPER CONTROL ANALYTICS (100% REAL DATABASE METRICS)
  // =========================================================================
  if (pathname === '/api/owner/analytics' && method === 'GET') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const nowMs = Date.now();
    const dayMs = 24 * 3600_000;
    const weekMs = 7 * dayMs;
    const onlineIds = adapter.getOnlineUserIds();

    let activeUsers24h = 0;
    let activeUsers7d = 0;
    let newUsers24h = 0;
    let newUsers7d = 0;
    let nitroActiveCount = 0;

    for (const u of db.users) {
      const lastMs = new Date(u.lastActiveAt || u.createdAt).getTime();
      const createdMs = new Date(u.createdAt).getTime();
      if (onlineIds.has(u.id) || nowMs - lastMs <= dayMs) activeUsers24h += 1;
      if (onlineIds.has(u.id) || nowMs - lastMs <= weekMs) activeUsers7d += 1;
      if (nowMs - createdMs <= dayMs) newUsers24h += 1;
      if (nowMs - createdMs <= weekMs) newUsers7d += 1;
      if (u.nitroTier !== 'none' && (!u.nitroExpiresAt || new Date(u.nitroExpiresAt).getTime() > nowMs)) {
        nitroActiveCount += 1;
      }
    }

    const totalCloudBytes = (db.cloudFiles || []).reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
    const totalMessages = db.messages.length;
    const publicServers = db.servers.filter((s) => s.visibility === 'public').length;
    const privateServers = db.servers.filter((s) => s.visibility === 'private').length;

    let darkThemeUsers = 0;
    let lightThemeUsers = 0;
    for (const u of db.users) {
      const mode = (db.uiPrefsByUser || {})[u.id]?.themeMode || 'dark';
      if (mode === 'light') lightThemeUsers += 1;
      else darkThemeUsers += 1;
    }

    const walletVolumeBdt = (db.walletTransactions || [])
      .filter((tx) => tx.status === 'COMPLETED')
      .reduce((sum, tx) => sum + (tx.amountBdt || 0), 0);

    const featureLabStats: Record<FeatureLabStatus, number> = {
      IDEA: 0,
      PLANNED: 0,
      APPROVED: 0,
      'IN DEVELOPMENT': 0,
      TESTING: 0,
      COMPLETED: 0,
      'NOT CONFIGURED': 0,
      CANCELLED: 0,
    };
    for (const item of ALL_FEATURE_LAB_ITEMS) {
      const eff = getEffectiveFeatureState(db, item.id, item.defaultStatus, item.progressPct);
      featureLabStats[eff.status] = (featureLabStats[eff.status] || 0) + 1;
    }

    return jsonRes(200, {
      generatedAt: new Date().toISOString(),
      users: {
        totalUsers: db.users.length,
        onlineNow: onlineIds.size,
        activeUsers24h,
        activeUsers7d,
        newUsers24h,
        newUsers7d,
        nitroActiveCount,
      },
      communities: {
        totalServers: db.servers.length,
        publicServers,
        privateServers,
        totalChannels: db.channels.length,
        totalMessages,
        holoRooms: (db.holoRooms || []).length,
        clans: (db.clans || []).length,
      },
      storage: {
        cloudFileCount: (db.cloudFiles || []).length,
        totalCloudBytes,
        estimatedDbBytes: JSON.stringify(db).length,
      },
      themes: {
        dark: darkThemeUsers,
        light: lightThemeUsers,
      },
      economy: {
        walletVolumeBdt,
        topupOrdersCount: (db.topupOrders || []).length,
        bkashOrdersCount: (db.bkashOrders || []).length,
        auctionsCount: (db.auctions || []).length,
      },
      moderation: {
        pendingReports: (db.userReports || []).filter((r) => r.status === 'OPEN').length,
        pendingSupport: (db.supportTickets || []).filter((t) => t.status === 'OPEN').length,
        cityCheckInsCount: (db.cityCheckIns || []).length,
        automationRulesCount: (db.automationRules || []).length,
      },
      featureLab: {
        totalFeatures: ALL_FEATURE_LAB_ITEMS.length,
        customRequests: (db.featureLabRequests || []).length,
        statusCounts: featureLabStats,
      },
    });
  }

  return null;
}
