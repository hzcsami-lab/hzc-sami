import type {
  AchievementRecord,
  ActivityStatusRecord,
  ApkReleaseRecord,
  AuditLogRecord,
  AvatarDecorationId,
  AvatarWorldState,
  BalanceDepositRequest,
  BkashPaymentOrder,
  BookmarkRecord,
  CallHistoryRecord,
  CardTradeHistoryRecord,
  CardTradeRecord,
  ChannelCategoryRecord,
  ChannelRecord,
  ChatThemeId,
  CommunityEventRecord,
  ConstellationPrefs,
  CopyrightComplaintRecord,
  CustomEmojiRecord,
  CustomStickerRecord,
  DmThreadRecord,
  EduAiThreadRecord,
  EmergencyAlertRecord,
  EquippedItems,
  FriendshipRecord,
  GiveawayRecord,
  GroupDmRecord,
  LoginHistoryRecord,
  MarketplaceItemRecord,
  MemoryCapsuleRecord,
  MessageRecord,
  NameEffectId,
  NitroTier,
  NotificationPrefs,
  NotificationRecord,
  OwnedTradingCard,
  PasswordResetTokenRecord,
  PlatformRole,
  PremiumFeatureKey,
  PresenceStatus,
  PrivacySettings,
  ProfileStoryRecord,
  ProfileThemeId,
  PublicProfileStory,
  PublicUser,
  PurchaseRecord,
  RankDefinition,
  ReactionRoleBinding,
  RefundRequestRecord,
  ScheduledMessageRecord,
  SecurityLogRecord,
  ServerBoostRecord,
  ServerInviteRecord,
  ServerPermissionFlag,
  ServerRecord,
  ServerRoleRecord,
  SocialLinks,
  StoreProductRecord,
  SupportTicketRecord,
  TopupOrderRecord,
  TopupPackageRecord,
  TopupPaymentVerificationLog,
  TopupSupplierPublicConfig,
  TradingCardDefinition,
  UserReportRecord,
  UserSessionRecord,
  UserStats,
  WalletTransaction,
  HoloRoomRecord,
  CreatorProfileRecord,
  TimelinePostRecord,
  QaQuestionRecord,
  StandalonePollRecord,
  TournamentRecord,
  ArcadeScoreRecord,
  WatchPartyRecord,
  ClanRecord,
  UserMissionProgress,
  AiMeetingNoteRecord,
  UserAiBotRecord,
  AuctionRecord,
  MiniAppRecord,
  GiftTransactionRecord,
  CollabWorkspaceRecord,
  CloudFileRecord,
  CalendarEventRecord,
  DeveloperApiKeyRecord,
  PrivateGroupRecord,
  PushSubscriptionRecord,
  UserUiPreferences,
  PlatformConfigState,
  SystemErrorLogRecord,
  FeatureLabOverride,
  FeatureLabRequestRecord,
  FeatureLabHistoryEntry,
  CityDistrictCheckInRecord,
  UserAutomationRuleRecord,
} from '../types.ts';
import { DEFAULT_STORE_PRODUCTS } from './storeCatalog.ts';
import { DEFAULT_TOPUP_PACKAGES } from './topupCatalog.ts';
import {
  DEFAULT_CONSTELLATION_PREFS,
  DEFAULT_TRADING_CARDS,
  PLANET_ICONS,
  PLANET_THEMES,
} from './cardCatalog.ts';
import { findBuiltInDecoration, getAllBuiltInDecorations } from './decorationCatalog.ts';

export const ALL_PREMIUM_FEATURES: PremiumFeatureKey[] = [
  'custom_avatar',
  'profile_banner',
  'profile_theme',
  'profile_decoration',
];

export const VALID_THEMES: ProfileThemeId[] = [
  'default',
  'violet_aurora',
  'cobalt_midnight',
  'amethyst_velvet',
  'sapphire_slate',
];

export const VALID_CHAT_THEMES: ChatThemeId[] = [
  'obsidian',
  'violet_glow',
  'cobalt_grid',
  'cyber_teal',
  'midnight_rose',
];

export const VALID_DECORATIONS: AvatarDecorationId[] = [
  'none',
  'nexora_halo',
  'orbital_ring',
  'prism_frame',
  'cobalt_crest',
  'cyan_pulse_frame',
  'aurora_crown_frame',
];

export const VALID_NAME_EFFECTS: NameEffectId[] = [
  'none',
  'violet_shimmer',
  'cyan_neon',
  'cobalt_wave',
  'aurora_prism',
];

export const PRESET_AVATAR_URLS = [
  '/src/assets/images/avatar_preset_indigo_1796781628004.jpg',
  '/src/assets/images/avatar_preset_cobalt_1796781626593.jpg',
  '/src/assets/images/avatar_preset_violet_1796781626933.jpg',
];

export const SERVER_COLOR_LIST = ['#6D5DF6', '#3B82F6', '#7C3AED', '#2563EB', '#4F46E5', '#06B6D4'];

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  friendRequestScope: 'everyone',
  dmScope: 'everyone',
  hideLastActive: false,
  hideActivity: false,
};

export const DEFAULT_RANKS: RankDefinition[] = [
  {
    id: 'rank_owner',
    name: 'OWNER',
    icon: '👑',
    color: '#FDE047',
    bgGradient: 'linear-gradient(135deg,#F59E0B,#EF4444)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Platform Owner verification emblem.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_admin',
    name: 'ADMIN',
    icon: '🛡️',
    color: '#A78BFA',
    bgGradient: 'linear-gradient(135deg,#6D5DF6,#3B82F6)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Platform Administration emblem.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_dev',
    name: 'DEVELOPER',
    icon: '⚙️',
    color: '#38BDF8',
    bgGradient: 'linear-gradient(135deg,#0284C7,#22D3EE)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'NEXORA Platform Engineer & Builder.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_staff',
    name: 'STAFF',
    icon: '💠',
    color: '#60A5FA',
    bgGradient: 'linear-gradient(135deg,#2563EB,#6D5DF6)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Official NEXORA Staff & Support.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_mod',
    name: 'MOD',
    icon: '⚖️',
    color: '#34D399',
    bgGradient: 'linear-gradient(135deg,#059669,#06B6D4)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Community Safety Moderator.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_nitro',
    name: 'NITRO',
    icon: '✨',
    color: '#F472B6',
    bgGradient: 'linear-gradient(135deg,#8B5CF6,#EC4899)',
    priceBdt: 0,
    durationDays: 30,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Active NEXORA Nitro subscriber.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_booster',
    name: 'BOOSTER',
    icon: '🚀',
    color: '#22D3EE',
    bgGradient: 'linear-gradient(135deg,#06B6D4,#3B82F6)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Boosted a community server.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_early',
    name: 'EARLY SUPPORTER',
    icon: '🌟',
    color: '#FBBF24',
    bgGradient: 'linear-gradient(135deg,#7C3AED,#F59E0B)',
    priceBdt: 450,
    durationDays: null,
    purchasable: true,
    active: true,
    isSystem: true,
    description: 'Founding generation community supporter.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_verified',
    name: 'VERIFIED',
    icon: '✓',
    color: '#22D3EE',
    bgGradient: 'linear-gradient(135deg,#0891B2,#2563EB)',
    priceBdt: 0,
    durationDays: null,
    purchasable: false,
    active: true,
    isSystem: true,
    description: 'Verified NEXORA Creator & Community Lead.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'rank_premium',
    name: 'PREMIUM',
    icon: '💎',
    color: '#C084FC',
    bgGradient: 'linear-gradient(135deg,#6D5DF6,#22D3EE)',
    priceBdt: 299,
    durationDays: 30,
    purchasable: true,
    active: true,
    isSystem: true,
    description: '30-Day Glowing PREMIUM Identity Rank.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export interface StoredUser {
  id: string;
  nexoraId: string;
  firebaseUid?: string;
  username: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  avatarUrl: string;
  bannerUrl: string | null;
  profileTheme: ProfileThemeId;
  avatarDecoration: AvatarDecorationId;
  chatTheme?: ChatThemeId;
  bio: string;
  customStatusEmoji?: string | null;
  customStatusText?: string | null;
  activityStatus?: ActivityStatusRecord | null;
  socialLinks?: SocialLinks;
  favoriteGames?: string[];
  lastActiveAt?: string;
  privacySettings?: PrivacySettings;
  nameEffect: NameEffectId;
  badges: string[];
  rankIds?: string[];
  rankExpiries?: Record<string, string>;
  balanceBdt?: number;
  totalCreditedBdt?: number;
  totalSpentBdt?: number;
  profileBgUrl?: string | null;
  profileMusicUrl?: string | null;
  nitroTier: NitroTier;
  nitroExpiresAt: string | null;
  boostCredits: number;
  xp: number;
  level: number;
  streakDays: number;
  lastDailyClaimAt?: string | null;
  lastWeeklyClaimAt?: string | null;
  lastChatXpAt?: string | null;
  achievements: AchievementRecord[];
  equippedItems: EquippedItems;
  stats: UserStats;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string | null;
  twoFactorPendingSecret?: string | null;
  backupCodeHashes?: string[];
  isSuspended?: boolean;
  suspendedReason?: string | null;
  isBanned?: boolean;
  bannedReason?: string | null;
  platformRole: PlatformRole;
  entitlements: PremiumFeatureKey[];
  ownedStoreItemIds: string[];
  featuredCardIds?: string[];
  statusPreference: PresenceStatus;
  createdAt: string;
}

export interface OwnerBootstrapRecord {
  passcodeHash: string;
  passcodeSalt: string;
  claimedByUserId: string;
  claimedAt: string;
}

export interface DatabaseSchema {
  nextNexoraSeq: number;
  users: StoredUser[];
  ranks: RankDefinition[];
  servers: ServerRecord[];
  channels: ChannelRecord[];
  categories: ChannelCategoryRecord[];
  serverRoles: ServerRoleRecord[];
  reactionRoles: ReactionRoleBinding[];
  serverBoosts: ServerBoostRecord[];
  serverInvites: ServerInviteRecord[];
  messages: MessageRecord[];
  bookmarks: BookmarkRecord[];
  scheduledMessages: ScheduledMessageRecord[];
  friendships: FriendshipRecord[];
  dmThreads: DmThreadRecord[];
  groupDms: GroupDmRecord[];
  readTimestamps: Record<string, Record<string, string>>;
  notificationPrefs: Record<string, NotificationPrefs>;
  notifications: NotificationRecord[];
  userBlocks: Record<string, string[]>;
  userReports: UserReportRecord[];
  callHistory: CallHistoryRecord[];
  auditLogs: AuditLogRecord[];
  securityLogs: SecurityLogRecord[];
  loginHistory: LoginHistoryRecord[];
  passwordResetTokens: PasswordResetTokenRecord[];
  sessions: UserSessionRecord[];
  ownerBootstrap: OwnerBootstrapRecord | null;
  verifiedOwnerIds: string[];
  purchases: PurchaseRecord[];
  storeProducts: StoreProductRecord[];
  storeCatalogOverrides?: Record<string, Partial<StoreProductRecord>>;
  storeCatalogDeletedIds?: string[];
  bkashOrders: BkashPaymentOrder[];
  balanceDeposits: BalanceDepositRequest[];
  walletTransactions: WalletTransaction[];
  refundRequests: RefundRequestRecord[];
  supportTickets: SupportTicketRecord[];
  events: CommunityEventRecord[];
  giveaways: GiveawayRecord[];
  marketplaceItems: MarketplaceItemRecord[];
  copyrightComplaints: CopyrightComplaintRecord[];
  stories: ProfileStoryRecord[];
  apkRelease: ApkReleaseRecord | null;
  emergencyAlerts: EmergencyAlertRecord[];
  customEmojis: CustomEmojiRecord[];
  customStickers: CustomStickerRecord[];
  eduAiThreads: EduAiThreadRecord[];
  topupPackages: TopupPackageRecord[];
  topupOrders: TopupOrderRecord[];
  topupPaymentLogs: TopupPaymentVerificationLog[];
  topupSupplierConfig: StoredTopupSupplierConfig;
  constellationPrefsByUser: Record<string, ConstellationPrefs>;
  memoryCapsules: MemoryCapsuleRecord[];
  tradingCards: TradingCardDefinition[];
  userTradingCards: OwnedTradingCard[];
  cardTrades: CardTradeRecord[];
  cardTradeHistory: CardTradeHistoryRecord[];
  // Ecosystem Modules 1–35 & Governance
  holoRooms: HoloRoomRecord[];
  creatorProfiles: CreatorProfileRecord[];
  timelinePosts: TimelinePostRecord[];
  qaQuestions: QaQuestionRecord[];
  standalonePolls: StandalonePollRecord[];
  tournaments: TournamentRecord[];
  arcadeScores: ArcadeScoreRecord[];
  watchParties: WatchPartyRecord[];
  clans: ClanRecord[];
  missionProgressByUser: Record<string, UserMissionProgress>;
  aiMeetingNotes: AiMeetingNoteRecord[];
  aiBots: UserAiBotRecord[];
  auctions: AuctionRecord[];
  miniApps: MiniAppRecord[];
  giftTransactions: GiftTransactionRecord[];
  collabWorkspaces: CollabWorkspaceRecord[];
  cloudFiles: CloudFileRecord[];
  calendarEvents: CalendarEventRecord[];
  devApiKeys: DeveloperApiKeyRecord[];
  privateGroups: PrivateGroupRecord[];
  pushSubscriptions: PushSubscriptionRecord[];
  uiPrefsByUser: Record<string, UserUiPreferences>;
  platformConfig: PlatformConfigState;
  systemErrorLogs: SystemErrorLogRecord[];
  // NEXORA Feature Lab, City/Avatar World & Automation Center
  featureLabOverrides: Record<string, FeatureLabOverride>;
  featureLabBookmarks: Record<string, string[]>;
  featureLabRequests: FeatureLabRequestRecord[];
  featureLabHistory: FeatureLabHistoryEntry[];
  cityCheckIns: CityDistrictCheckInRecord[];
  avatarWorldsByUser: Record<string, AvatarWorldState>;
  automationRules: UserAutomationRuleRecord[];
}

export interface StoredTopupSupplierConfig {
  enabled: boolean;
  providerName: string;
  apiBaseUrl: string;
  partnerId: string;
  uidLookupUrl: string;
  apiKey: string;
  autoSubmitOnApproval: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export function createDefaultTopupSupplierConfig(): StoredTopupSupplierConfig {
  return {
    enabled: false,
    providerName: '',
    apiBaseUrl: '',
    partnerId: '',
    uidLookupUrl: '',
    apiKey: '',
    autoSubmitOnApproval: false,
  };
}

export function toPublicTopupSupplierConfig(
  cfg: StoredTopupSupplierConfig,
  envApiKeySet = false
): TopupSupplierPublicConfig {
  return {
    enabled: Boolean(cfg.enabled),
    providerName: cfg.providerName || '',
    apiBaseUrl: cfg.apiBaseUrl || '',
    partnerId: cfg.partnerId || '',
    uidLookupUrl: cfg.uidLookupUrl || '',
    autoSubmitOnApproval: Boolean(cfg.autoSubmitOnApproval),
    hasApiKey: Boolean((cfg.apiKey && cfg.apiKey.trim()) || envApiKeySet),
    updatedAt: cfg.updatedAt,
    updatedBy: cfg.updatedBy,
  };
}

export function isDuplicateBkashTrxId(db: DatabaseSchema, trxId: string): boolean {
  const normalized = trxId.trim().toUpperCase();
  if (!normalized) return false;
  return (
    db.bkashOrders.some((o) => (o.trxId || '').toUpperCase() === normalized && o.status !== 'REJECTED') ||
    db.balanceDeposits.some((d) => (d.trxId || '').toUpperCase() === normalized && d.status !== 'REJECTED') ||
    (db.topupOrders || []).some((t) => (t.trxId || '').toUpperCase() === normalized && t.status !== 'REJECTED')
  );
}

export const DEFAULT_UI_PREFS: UserUiPreferences = {
  themeMode: 'dark',
  homeWidgets: {
    showWelcome: true,
    showQuickActions: true,
    showFriendRequests: true,
    showRecentChats: true,
    showRecommendations: true,
    showLifeSummary: true,
  },
  osWidgetIds: ['clock', 'missions', 'wallet', 'calendar', 'quick_notes'],
  interests: ['Community', 'Gaming', 'AI & Tech', 'Design'],
};

export function createDefaultPlatformConfig(): PlatformConfigState {
  return {
    maintenanceMode: false,
    maintenanceMessage: 'NEXORA CHAT is undergoing scheduled ecosystem maintenance. Please check back shortly.',
    featureFlags: {
      holoRooms: true,
      tournaments: true,
      arcade: true,
      watchParty: true,
      aiStudio: true,
      aiBots: true,
      auctions: true,
      miniApps: true,
      cloudDrive: true,
      creatorStudio: true,
      newsroom: true,
      familyGroups: true,
      developerHub: true,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

export const DEFAULT_MINI_APPS: MiniAppRecord[] = [
  {
    id: 'mapp_pomodoro',
    developerId: 'system',
    developerUsername: 'NEXORA Core',
    name: 'Focus Pomodoro',
    tagline: '25/5 deep-work session timer',
    description: 'Built-in study & creator focus timer with automatic session tracking.',
    category: 'Productivity',
    launchMode: 'builtin_tool',
    builtinKey: 'pomodoro',
    permissions: ['local_timer'],
    status: 'APPROVED',
    installCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mapp_markdown',
    developerId: 'system',
    developerUsername: 'NEXORA Core',
    name: 'Quick Scratchpad',
    tagline: 'Instant note & snippet scratchpad',
    description: 'Clean real-time notes and checklist scratchpad synced cleanly inside your ecosystem.',
    category: 'Study',
    launchMode: 'builtin_tool',
    builtinKey: 'markdown_pad',
    permissions: ['workspace_notes'],
    status: 'APPROVED',
    installCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mapp_budget',
    developerId: 'system',
    developerUsername: 'NEXORA Core',
    name: 'Squad Split Calc',
    tagline: 'Fair expense & prize pool splitter',
    description: 'Calculate team tournament prize splits, bKash totals, and event costs instantly.',
    category: 'Utilities',
    launchMode: 'builtin_tool',
    builtinKey: 'budget_calc',
    permissions: ['calculator'],
    status: 'APPROVED',
    installCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mapp_units',
    developerId: 'system',
    developerUsername: 'NEXORA Core',
    name: 'Unit & Currency Lab',
    tagline: 'Fast measurement & time zone converter',
    description: 'Convert data sizes, lengths, temperatures, and common units without leaving NEXORA.',
    category: 'Utilities',
    launchMode: 'builtin_tool',
    builtinKey: 'unit_conv',
    permissions: ['none'],
    status: 'APPROVED',
    installCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_NEWSROOM_POSTS: TimelinePostRecord[] = [
  {
    id: 'post_newsroom_welcome',
    authorId: 'system',
    authorUsername: 'NEXORA Editorial',
    authorAvatarUrl: '/src/assets/images/nexora_brand_mark_1796781626036.jpg',
    scope: 'newsroom',
    title: 'Welcome to the NEXORA Ecosystem Upgrade',
    body: 'Explore Dark & Light themes, Holo Rooms, Creator Studio, Tournaments, Arcade leaderboards, Cloud Drive, Smart Calendar, AI Studio, Mini Apps, and Governance tools — all connected to your NEXORA ID.',
    category: 'Platform Release',
    likedByIds: [],
    comments: [],
    pinned: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const MISSION_CATALOG = [
  { id: 'daily_checkin', kind: 'daily' as const, title: 'Daily Ecosystem Check-In', description: 'Visit NEXORA today and claim your daily login pulse.', target: 1, xpReward: 60 },
  { id: 'daily_chat_5', kind: 'daily' as const, title: 'Active Voice in Chat', description: 'Have at least 5 sent messages recorded on your account.', target: 5, xpReward: 95 },
  { id: 'daily_arcade_win', kind: 'daily' as const, title: 'Arcade Challenger', description: 'Win at least 1 match in NEXORA Arcade today.', target: 1, xpReward: 110 },
  { id: 'weekly_social_builder', kind: 'weekly' as const, title: 'Community Connector', description: 'Join at least 1 server or clan and keep your streak alive.', target: 1, xpReward: 180 },
];

export const DAILY_MYSTERIES = [
  { prompt: 'I have keys that open no locks, space without rooms, and you can enter yet never step inside. What am I?', answer: 'keyboard', hint: 'You type messages on it every day.' },
  { prompt: 'What travels faster than sound across planets yet lives inside a silent fiber cable?', answer: 'light', hint: 'Photons and laser signals.' },
  { prompt: 'The more you share me with friends in a community, the stronger I grow — yet you cannot weigh me. What am I?', answer: 'knowledge', hint: 'Think Study AI & Q&A Arena.' },
  { prompt: 'I keep memories locked until a chosen date in the future, then unlock at zero second. What NEXORA feature am I?', answer: 'capsule', hint: 'Memory ____.' },
];

export function createDefaultDb(): DatabaseSchema {
  return {
    nextNexoraSeq: 1,
    users: [],
    ranks: DEFAULT_RANKS.map((r) => ({ ...r })),
    servers: [],
    channels: [],
    categories: [],
    serverRoles: [],
    reactionRoles: [],
    serverBoosts: [],
    serverInvites: [],
    messages: [],
    bookmarks: [],
    scheduledMessages: [],
    friendships: [],
    dmThreads: [],
    groupDms: [],
    readTimestamps: {},
    notificationPrefs: {},
    notifications: [],
    userBlocks: {},
    userReports: [],
    callHistory: [],
    auditLogs: [],
    securityLogs: [],
    loginHistory: [],
    passwordResetTokens: [],
    sessions: [],
    ownerBootstrap: null,
    verifiedOwnerIds: [],
    purchases: [],
    storeProducts: DEFAULT_STORE_PRODUCTS.map((p) => ({ ...p })),
    storeCatalogOverrides: {},
    storeCatalogDeletedIds: [],
    bkashOrders: [],
    balanceDeposits: [],
    walletTransactions: [],
    refundRequests: [],
    supportTickets: [],
    events: [],
    giveaways: [],
    marketplaceItems: [],
    copyrightComplaints: [],
    stories: [],
    apkRelease: null,
    emergencyAlerts: [],
    customEmojis: [],
    customStickers: [],
    eduAiThreads: [],
    topupPackages: DEFAULT_TOPUP_PACKAGES.map((p) => ({ ...p })),
    topupOrders: [],
    topupPaymentLogs: [],
    topupSupplierConfig: createDefaultTopupSupplierConfig(),
    constellationPrefsByUser: {},
    memoryCapsules: [],
    tradingCards: DEFAULT_TRADING_CARDS.map((c) => ({ ...c })),
    userTradingCards: [],
    cardTrades: [],
    cardTradeHistory: [],
    holoRooms: [],
    creatorProfiles: [],
    timelinePosts: DEFAULT_NEWSROOM_POSTS.map((p) => ({ ...p })),
    qaQuestions: [],
    standalonePolls: [],
    tournaments: [],
    arcadeScores: [],
    watchParties: [],
    clans: [],
    missionProgressByUser: {},
    aiMeetingNotes: [],
    aiBots: [],
    auctions: [],
    miniApps: DEFAULT_MINI_APPS.map((m) => ({ ...m })),
    giftTransactions: [],
    collabWorkspaces: [],
    cloudFiles: [],
    calendarEvents: [],
    devApiKeys: [],
    privateGroups: [],
    pushSubscriptions: [],
    uiPrefsByUser: {},
    platformConfig: createDefaultPlatformConfig(),
    systemErrorLogs: [],
    featureLabOverrides: {},
    featureLabBookmarks: {},
    featureLabRequests: [],
    featureLabHistory: [],
    cityCheckIns: [],
    avatarWorldsByUser: {},
    automationRules: [],
  };
}

export function getEffectiveStoreCatalog(db: DatabaseSchema): StoreProductRecord[] {
  const deleted = new Set(db.storeCatalogDeletedIds || []);
  const overrides = db.storeCatalogOverrides || {};
  const seen = new Set<string>();
  const result: StoreProductRecord[] = [];

  for (const prod of db.storeProducts || []) {
    if (deleted.has(prod.id) || seen.has(prod.id)) continue;
    seen.add(prod.id);
    const ov = overrides[prod.id];
    result.push(ov ? { ...prod, ...ov, id: prod.id } : prod);
  }

  for (const dec of getAllBuiltInDecorations()) {
    if (deleted.has(dec.id) || seen.has(dec.id)) continue;
    seen.add(dec.id);
    const ov = overrides[dec.id];
    result.push(ov ? { ...dec, ...ov, id: dec.id } : dec);
  }

  return result;
}

export function findEffectiveStoreProduct(
  db: DatabaseSchema,
  id: string | null | undefined
): StoreProductRecord | undefined {
  if (!id) return undefined;
  const deleted = db.storeCatalogDeletedIds || [];
  if (deleted.includes(id)) return undefined;
  const overrides = db.storeCatalogOverrides || {};
  const fromDb = (db.storeProducts || []).find((p) => p.id === id);
  const base = fromDb || findBuiltInDecoration(id);
  if (!base) return undefined;
  const ov = overrides[id];
  return ov ? { ...base, ...ov, id: base.id } : base;
}

export function formatNexoraId(seq: number): string {
  return `NXR-${String(Math.max(1, seq)).padStart(5, '0')}`;
}

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.floor(100 * Math.pow(level - 1, 1.45));
}

export function computeLevelFromXp(xp: number): number {
  let lvl = 1;
  while (lvl < 200 && xp >= xpForLevel(lvl + 1)) {
    lvl++;
  }
  return lvl;
}

export function getBoostLevelFromCount(boostCount: number): 0 | 1 | 2 | 3 {
  if (boostCount >= 10) return 3;
  if (boostCount >= 5) return 2;
  if (boostCount >= 2) return 1;
  return 0;
}

export function isNitroActive(user: StoredUser): boolean {
  if (user.nitroTier === 'none') return false;
  if (!user.nitroExpiresAt) return true;
  return new Date(user.nitroExpiresAt).getTime() > Date.now();
}

export function getUserMaxUploadBytes(user: StoredUser, isOwner: boolean): number {
  if (isOwner || isNitroActive(user)) return 12 * 1024 * 1024;
  return 5 * 1024 * 1024;
}

export function getUserCloudQuotaBytes(user: StoredUser, isOwner: boolean): number {
  if (isOwner || isNitroActive(user)) return 250 * 1024 * 1024;
  return 50 * 1024 * 1024;
}

export function isVerifiedOwnerAccount(db: DatabaseSchema, user: StoredUser): boolean {
  return (
    user.platformRole === 'platform_owner' &&
    Array.isArray(db.verifiedOwnerIds) &&
    db.verifiedOwnerIds.includes(user.id)
  );
}

export function computeEffectiveEntitlements(db: DatabaseSchema, user: StoredUser): PremiumFeatureKey[] {
  if (isVerifiedOwnerAccount(db, user)) {
    return [...ALL_PREMIUM_FEATURES];
  }
  const set = new Set<PremiumFeatureKey>(Array.isArray(user.entitlements) ? user.entitlements : []);
  if (isNitroActive(user)) {
    ALL_PREMIUM_FEATURES.forEach((f) => set.add(f));
  }
  return Array.from(set);
}

export function getActiveUserRanks(db: DatabaseSchema, user: StoredUser): string[] {
  const now = Date.now();
  const activeRankIds = new Set<string>();
  const rankMap = new Map(db.ranks.map((r) => [r.id, r]));

  if (isVerifiedOwnerAccount(db, user)) {
    activeRankIds.add('rank_owner');
  } else if (user.platformRole === 'moderator') {
    activeRankIds.add('rank_mod');
  }
  if (isNitroActive(user)) {
    activeRankIds.add('rank_nitro');
  }
  if ((user.stats?.boostsGiven || 0) > 0) {
    activeRankIds.add('rank_booster');
  }

  for (const rId of user.rankIds || []) {
    const def = rankMap.get(rId);
    if (!def || !def.active) continue;
    const expiry = user.rankExpiries?.[rId];
    if (expiry && new Date(expiry).getTime() <= now) continue;
    activeRankIds.add(rId);
  }
  return Array.from(activeRankIds);
}

export function pruneExpiredStories(db: DatabaseSchema): boolean {
  const now = Date.now();
  const before = db.stories.length;
  db.stories = db.stories.filter((s) => new Date(s.expiresAt).getTime() > now);
  return db.stories.length !== before;
}

export function toPublicStory(
  db: DatabaseSchema,
  story: ProfileStoryRecord,
  viewerUserId: string
): PublicProfileStory {
  const isAuthor = story.userId === viewerUserId;
  const userMap = new Map(db.users.map((u) => [u.id, u]));
  const base: PublicProfileStory = {
    id: story.id,
    userId: story.userId,
    mediaUrl: story.mediaUrl,
    mediaType: story.mediaType,
    caption: story.caption,
    expiresAt: story.expiresAt,
    createdAt: story.createdAt,
    hasViewed: story.viewerIds.includes(viewerUserId),
  };
  if (isAuthor) {
    base.viewerCount = story.viewerIds.length;
    base.viewers = story.viewerIds
      .map((vid) => userMap.get(vid))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => ({ id: u.id, username: u.username, avatarUrl: u.avatarUrl }));
  }
  return base;
}

export function toPublicUser(
  db: DatabaseSchema,
  user: StoredUser,
  onlineUserIds: Set<string>,
  viewerIsSelf = false
): PublicUser {
  const isOnline = onlineUserIds.has(user.id);
  const effectiveStatus: PresenceStatus =
    !isOnline || user.statusPreference === 'offline' ? 'offline' : user.statusPreference;
  const verifiedOwner = isVerifiedOwnerAccount(db, user);
  const nitroActive = isNitroActive(user);
  const privacy = user.privacySettings ?? DEFAULT_PRIVACY_SETTINGS;

  return {
    id: user.id,
    nexoraId: user.nexoraId,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl ?? null,
    profileTheme: user.profileTheme ?? 'default',
    avatarDecoration: user.avatarDecoration ?? 'none',
    chatTheme: user.chatTheme ?? 'obsidian',
    bio: user.bio,
    customStatusEmoji: user.customStatusEmoji ?? null,
    customStatusText: user.customStatusText ?? null,
    activityStatus:
      viewerIsSelf || !privacy.hideActivity ? (user.activityStatus ?? null) : null,
    socialLinks: user.socialLinks ?? {},
    favoriteGames: user.favoriteGames ?? [],
    lastActiveAt:
      viewerIsSelf || !privacy.hideLastActive ? (user.lastActiveAt ?? user.createdAt) : null,
    nameEffect: user.nameEffect ?? 'none',
    badges: user.badges ?? [],
    rankIds: getActiveUserRanks(db, user),
    profileBgUrl: user.profileBgUrl ?? null,
    profileMusicUrl: user.profileMusicUrl ?? null,
    nitroTier: verifiedOwner ? 'yearly' : nitroActive ? user.nitroTier : 'none',
    nitroExpiresAt: user.nitroExpiresAt ?? null,
    boostCredits: user.boostCredits ?? 0,
    xp: user.xp ?? 0,
    level: computeLevelFromXp(user.xp ?? 0),
    streakDays: user.streakDays ?? 0,
    achievements: user.achievements ?? [],
    equippedItems: user.equippedItems ?? {
      nameEffect: user.nameEffect ?? 'none',
      badgeIds: [],
      emojiPackIds: ['prod_emoji_cyber'],
      stickerPackIds: ['prod_sticker_starter'],
    },
    stats: user.stats ?? {
      messagesSent: 0,
      serversJoined: 0,
      voiceMinutes: 0,
      boostsGiven: 0,
    },
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    isSuspended: Boolean(user.isSuspended),
    isBanned: Boolean(user.isBanned),
    platformRole: user.platformRole ?? 'member',
    isVerifiedOwner: verifiedOwner,
    entitlements: computeEffectiveEntitlements(db, user),
    ownedStoreItemIds: user.ownedStoreItemIds ?? [],
    featuredCardIds: Array.isArray(user.featuredCardIds) ? user.featuredCardIds.slice(0, 4) : [],
    statusPreference: user.statusPreference,
    effectiveStatus,
    createdAt: user.createdAt,
  };
}

export function sanitizeHttpUrl(raw: string | null | undefined, allowUploadsPath = true): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (allowUploadsPath && trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    return trimmed;
  }
  if (allowUploadsPath && trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function validateMusicUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = [
      'open.spotify.com',
      'music.youtube.com',
      'www.youtube.com',
      'youtube.com',
      'youtu.be',
      'soundcloud.com',
      'music.apple.com',
    ];
    if (allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function checkAutoModKeywords(content: string, keywords: string[] | undefined): string | null {
  if (!keywords || keywords.length === 0) return null;
  const lower = content.toLowerCase();
  for (const kw of keywords) {
    const clean = kw.trim().toLowerCase();
    if (clean.length >= 2 && lower.includes(clean)) {
      return kw.trim();
    }
  }
  return null;
}

export function hasServerPermission(
  db: DatabaseSchema,
  server: ServerRecord,
  userId: string,
  flag: ServerPermissionFlag
): boolean {
  if (server.ownerId === userId) return true;
  if (!server.memberIds.includes(userId)) return false;
  const assignedRoleIds = server.memberRoles?.[userId] || [];
  const roles = db.serverRoles.filter((r) => r.serverId === server.id);
  for (const role of roles) {
    if ((role.isDefault || assignedRoleIds.includes(role.id)) && role.permissions.includes(flag)) {
      return true;
    }
  }
  return flag === 'send_messages';
}

export function unlockAchievement(
  user: StoredUser,
  id: string,
  title: string,
  description: string,
  badgeIcon: string
): AchievementRecord | null {
  if (!Array.isArray(user.achievements)) user.achievements = [];
  if (user.achievements.some((a) => a.id === id)) return null;
  const rec: AchievementRecord = {
    id,
    title,
    description,
    badgeIcon,
    unlockedAt: new Date().toISOString(),
  };
  user.achievements.push(rec);
  return rec;
}

export function evaluateUserAchievements(
  db: DatabaseSchema,
  user: StoredUser
): AchievementRecord[] {
  const unlocked: AchievementRecord[] = [];
  const tryUnlock = (id: string, title: string, desc: string, icon: string) => {
    const a = unlockAchievement(user, id, title, desc, icon);
    if (a) unlocked.push(a);
  };

  if ((user.stats?.messagesSent || 0) >= 1) {
    tryUnlock('first_message', 'First Signal', 'Sent your first message on NEXORA CHAT.', '💬');
  }
  if ((user.stats?.messagesSent || 0) >= 50) {
    tryUnlock('community_veteran', 'Community Veteran', 'Sent 50+ messages across channels & DMs.', '⚡');
  }
  if (db.servers.some((s) => s.ownerId === user.id)) {
    tryUnlock('server_owner', 'Community Architect', 'Created and launched a NEXORA server.', '👑');
  }
  if (isNitroActive(user) || isVerifiedOwnerAccount(db, user)) {
    tryUnlock('nitro_supporter', 'Nitro Vanguard', 'Unlocked NEXORA Nitro membership.', '✨');
  }
  if ((user.stats?.boostsGiven || 0) >= 1) {
    tryUnlock('boost_supporter', 'Server Booster', 'Boosted a NEXORA community server.', '🚀');
  }
  if ((user.stats?.voiceMinutes || 0) >= 1) {
    tryUnlock('voice_explorer', 'Voice Explorer', 'Joined an active NEXORA voice room.', '🎙️');
  }
  if (db.purchases.some((p) => p.userId === user.id) || (user.ownedStoreItemIds?.length || 0) > 2) {
    tryUnlock('early_supporter', 'Style Collector', 'Collected multiple NEXORA customization items.', '💎');
  }
  return unlocked;
}

export class SlidingWindowLimiter {
  private buckets = new Map<string, number[]>();

  check(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - windowMs;
    const prev = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);
    if (prev.length >= maxRequests) {
      const oldest = prev[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.buckets.set(key, prev);
      return { allowed: false, retryAfterSec };
    }
    prev.push(now);
    this.buckets.set(key, prev);
    if (this.buckets.size > 5000) {
      // Bound map growth
      const firstKey = this.buckets.keys().next().value;
      if (firstKey) this.buckets.delete(firstKey);
    }
    return { allowed: true, retryAfterSec: 0 };
  }
}

/**
 * Safely migrates & hydrates any persisted NEXORA database snapshot without deleting or overwriting
 * existing users, servers, channels, messages, friendships, DMs, or purchases.
 */
export function migrateDatabase(raw: Partial<DatabaseSchema> | null | undefined): DatabaseSchema {
  const base = createDefaultDb();
  if (!raw || typeof raw !== 'object') return base;

  const db: DatabaseSchema = {
    ...base,
    ...raw,
    users: Array.isArray(raw.users) ? raw.users : [],
    ranks:
      Array.isArray(raw.ranks) && raw.ranks.length > 0
        ? raw.ranks
        : DEFAULT_RANKS.map((r) => ({ ...r })),
    servers: Array.isArray(raw.servers) ? raw.servers : [],
    channels: Array.isArray(raw.channels) ? raw.channels : [],
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    serverRoles: Array.isArray(raw.serverRoles) ? raw.serverRoles : [],
    reactionRoles: Array.isArray(raw.reactionRoles) ? raw.reactionRoles : [],
    serverBoosts: Array.isArray(raw.serverBoosts) ? raw.serverBoosts : [],
    serverInvites: Array.isArray(raw.serverInvites) ? raw.serverInvites : [],
    messages: Array.isArray(raw.messages) ? raw.messages : [],
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
    scheduledMessages: Array.isArray(raw.scheduledMessages) ? raw.scheduledMessages : [],
    friendships: Array.isArray(raw.friendships) ? raw.friendships : [],
    dmThreads: Array.isArray(raw.dmThreads) ? raw.dmThreads : [],
    groupDms: Array.isArray(raw.groupDms) ? raw.groupDms : [],
    readTimestamps: raw.readTimestamps && typeof raw.readTimestamps === 'object' ? raw.readTimestamps : {},
    notificationPrefs: raw.notificationPrefs && typeof raw.notificationPrefs === 'object' ? raw.notificationPrefs : {},
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    userBlocks: raw.userBlocks && typeof raw.userBlocks === 'object' ? raw.userBlocks : {},
    userReports: Array.isArray(raw.userReports) ? raw.userReports : [],
    callHistory: Array.isArray(raw.callHistory) ? raw.callHistory : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    securityLogs: Array.isArray(raw.securityLogs) ? raw.securityLogs : [],
    loginHistory: Array.isArray(raw.loginHistory) ? raw.loginHistory : [],
    passwordResetTokens: Array.isArray(raw.passwordResetTokens) ? raw.passwordResetTokens : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    ownerBootstrap: raw.ownerBootstrap ?? null,
    verifiedOwnerIds: Array.isArray(raw.verifiedOwnerIds) ? raw.verifiedOwnerIds : [],
    purchases: Array.isArray(raw.purchases) ? raw.purchases : [],
    bkashOrders: Array.isArray(raw.bkashOrders) ? raw.bkashOrders : [],
    balanceDeposits: Array.isArray(raw.balanceDeposits) ? raw.balanceDeposits : [],
    walletTransactions: Array.isArray(raw.walletTransactions) ? raw.walletTransactions : [],
    refundRequests: Array.isArray(raw.refundRequests) ? raw.refundRequests : [],
    supportTickets: Array.isArray(raw.supportTickets) ? raw.supportTickets : [],
    events: Array.isArray(raw.events) ? raw.events : [],
    giveaways: Array.isArray(raw.giveaways) ? raw.giveaways : [],
    marketplaceItems: Array.isArray(raw.marketplaceItems) ? raw.marketplaceItems : [],
    copyrightComplaints: Array.isArray(raw.copyrightComplaints) ? raw.copyrightComplaints : [],
    stories: Array.isArray(raw.stories) ? raw.stories : [],
    apkRelease: raw.apkRelease ?? null,
    emergencyAlerts: Array.isArray(raw.emergencyAlerts) ? raw.emergencyAlerts : [],
    customEmojis: Array.isArray(raw.customEmojis) ? raw.customEmojis : [],
    customStickers: Array.isArray(raw.customStickers) ? raw.customStickers : [],
    eduAiThreads: Array.isArray(raw.eduAiThreads) ? raw.eduAiThreads : [],
    storeProducts:
      Array.isArray(raw.storeProducts) && raw.storeProducts.length > 0
        ? raw.storeProducts
        : DEFAULT_STORE_PRODUCTS.map((p) => ({ ...p })),
    storeCatalogOverrides:
      raw.storeCatalogOverrides && typeof raw.storeCatalogOverrides === 'object'
        ? raw.storeCatalogOverrides
        : {},
    storeCatalogDeletedIds: Array.isArray(raw.storeCatalogDeletedIds)
      ? raw.storeCatalogDeletedIds
      : [],
    topupPackages:
      Array.isArray(raw.topupPackages) && raw.topupPackages.length > 0
        ? raw.topupPackages
        : DEFAULT_TOPUP_PACKAGES.map((p) => ({ ...p })),
    topupOrders: Array.isArray(raw.topupOrders) ? raw.topupOrders : [],
    topupPaymentLogs: Array.isArray(raw.topupPaymentLogs) ? raw.topupPaymentLogs : [],
    topupSupplierConfig:
      raw.topupSupplierConfig && typeof raw.topupSupplierConfig === 'object'
        ? { ...createDefaultTopupSupplierConfig(), ...raw.topupSupplierConfig }
        : createDefaultTopupSupplierConfig(),
    constellationPrefsByUser:
      raw.constellationPrefsByUser && typeof raw.constellationPrefsByUser === 'object'
        ? raw.constellationPrefsByUser
        : {},
    memoryCapsules: Array.isArray(raw.memoryCapsules) ? raw.memoryCapsules : [],
    tradingCards:
      Array.isArray(raw.tradingCards) && raw.tradingCards.length > 0
        ? raw.tradingCards
        : DEFAULT_TRADING_CARDS.map((c) => ({ ...c })),
    userTradingCards: Array.isArray(raw.userTradingCards) ? raw.userTradingCards : [],
    cardTrades: Array.isArray(raw.cardTrades) ? raw.cardTrades : [],
    cardTradeHistory: Array.isArray(raw.cardTradeHistory) ? raw.cardTradeHistory : [],
    holoRooms: Array.isArray(raw.holoRooms) ? raw.holoRooms : [],
    creatorProfiles: Array.isArray(raw.creatorProfiles) ? raw.creatorProfiles : [],
    timelinePosts:
      Array.isArray(raw.timelinePosts) && raw.timelinePosts.length > 0
        ? raw.timelinePosts
        : DEFAULT_NEWSROOM_POSTS.map((p) => ({ ...p })),
    qaQuestions: Array.isArray(raw.qaQuestions) ? raw.qaQuestions : [],
    standalonePolls: Array.isArray(raw.standalonePolls) ? raw.standalonePolls : [],
    tournaments: Array.isArray(raw.tournaments) ? raw.tournaments : [],
    arcadeScores: Array.isArray(raw.arcadeScores) ? raw.arcadeScores : [],
    watchParties: Array.isArray(raw.watchParties) ? raw.watchParties : [],
    clans: Array.isArray(raw.clans) ? raw.clans : [],
    missionProgressByUser:
      raw.missionProgressByUser && typeof raw.missionProgressByUser === 'object'
        ? raw.missionProgressByUser
        : {},
    aiMeetingNotes: Array.isArray(raw.aiMeetingNotes) ? raw.aiMeetingNotes : [],
    aiBots: Array.isArray(raw.aiBots) ? raw.aiBots : [],
    auctions: Array.isArray(raw.auctions) ? raw.auctions : [],
    miniApps:
      Array.isArray(raw.miniApps) && raw.miniApps.length > 0
        ? raw.miniApps
        : DEFAULT_MINI_APPS.map((m) => ({ ...m })),
    giftTransactions: Array.isArray(raw.giftTransactions) ? raw.giftTransactions : [],
    collabWorkspaces: Array.isArray(raw.collabWorkspaces) ? raw.collabWorkspaces : [],
    cloudFiles: Array.isArray(raw.cloudFiles) ? raw.cloudFiles : [],
    calendarEvents: Array.isArray(raw.calendarEvents) ? raw.calendarEvents : [],
    devApiKeys: Array.isArray(raw.devApiKeys) ? raw.devApiKeys : [],
    privateGroups: Array.isArray(raw.privateGroups) ? raw.privateGroups : [],
    pushSubscriptions: Array.isArray(raw.pushSubscriptions) ? raw.pushSubscriptions : [],
    uiPrefsByUser:
      raw.uiPrefsByUser && typeof raw.uiPrefsByUser === 'object' ? raw.uiPrefsByUser : {},
    platformConfig:
      raw.platformConfig && typeof raw.platformConfig === 'object'
        ? {
            ...createDefaultPlatformConfig(),
            ...raw.platformConfig,
            featureFlags: {
              ...createDefaultPlatformConfig().featureFlags,
              ...(raw.platformConfig.featureFlags || {}),
            },
          }
        : createDefaultPlatformConfig(),
    systemErrorLogs: Array.isArray(raw.systemErrorLogs) ? raw.systemErrorLogs : [],
    featureLabOverrides:
      raw.featureLabOverrides && typeof raw.featureLabOverrides === 'object' ? raw.featureLabOverrides : {},
    featureLabBookmarks:
      raw.featureLabBookmarks && typeof raw.featureLabBookmarks === 'object' ? raw.featureLabBookmarks : {},
    featureLabRequests: Array.isArray(raw.featureLabRequests) ? raw.featureLabRequests : [],
    featureLabHistory: Array.isArray(raw.featureLabHistory) ? raw.featureLabHistory : [],
    cityCheckIns: Array.isArray(raw.cityCheckIns) ? raw.cityCheckIns : [],
    avatarWorldsByUser:
      raw.avatarWorldsByUser && typeof raw.avatarWorldsByUser === 'object' ? raw.avatarWorldsByUser : {},
    automationRules: Array.isArray(raw.automationRules) ? raw.automationRules : [],
  };

  // Ensure built-in Mini Apps exist without overwriting custom statuses/installs
  const existingMiniIds = new Set(db.miniApps.map((m) => m.id));
  for (const app of DEFAULT_MINI_APPS) {
    if (!existingMiniIds.has(app.id)) {
      db.miniApps.push({ ...app });
    }
  }

  // Ensure all default ranks exist
  const existingRankIds = new Set(db.ranks.map((r) => r.id));
  for (const r of DEFAULT_RANKS) {
    if (!existingRankIds.has(r.id)) {
      db.ranks.push({ ...r });
    }
  }

  // Ensure all default store products exist if new ones were added in upgrades
  const existingProdIds = new Set(db.storeProducts.map((p) => p.id));
  for (const p of DEFAULT_STORE_PRODUCTS) {
    if (!existingProdIds.has(p.id)) {
      db.storeProducts.push({ ...p });
    }
  }

  // Ensure all 56 default top-up packages exist without overwriting existing customizations
  const existingTopupPkgIds = new Set(db.topupPackages.map((p) => p.id));
  for (const pkg of DEFAULT_TOPUP_PACKAGES) {
    if (!existingTopupPkgIds.has(pkg.id)) {
      db.topupPackages.push({ ...pkg });
    }
  }

  // Ensure starter official trading cards exist without mutating any customized/existing card records
  const existingCardIds = new Set(db.tradingCards.map((c) => c.id));
  for (const card of DEFAULT_TRADING_CARDS) {
    if (!existingCardIds.has(card.id)) {
      db.tradingCards.push({ ...card });
    }
  }

  // Deterministic backfill of permanent NEXORA IDs (NXR-00001+) without mutating existing ones
  let maxSeq = typeof db.nextNexoraSeq === 'number' && db.nextNexoraSeq >= 1 ? db.nextNexoraSeq - 1 : 0;
  for (const u of db.users) {
    if (u.nexoraId && /^NXR-(\d+)$/.test(u.nexoraId)) {
      const n = parseInt(u.nexoraId.slice(4), 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  const sortedForId = [...db.users].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const u of sortedForId) {
    if (!u.nexoraId || !/^NXR-\d+$/.test(u.nexoraId)) {
      maxSeq += 1;
      u.nexoraId = formatNexoraId(maxSeq);
    }
    if (!u.nameEffect) u.nameEffect = 'none';
    if (!u.chatTheme) u.chatTheme = 'obsidian';
    if (!Array.isArray(u.badges)) u.badges = [];
    if (!Array.isArray(u.rankIds)) u.rankIds = [];
    if (!u.rankExpiries || typeof u.rankExpiries !== 'object') u.rankExpiries = {};
    if (typeof u.balanceBdt !== 'number') u.balanceBdt = 0;
    if (typeof u.totalCreditedBdt !== 'number') u.totalCreditedBdt = 0;
    if (typeof u.totalSpentBdt !== 'number') u.totalSpentBdt = 0;
    if (!u.privacySettings) u.privacySettings = { ...DEFAULT_PRIVACY_SETTINGS };
    if (!u.socialLinks) u.socialLinks = {};
    if (!Array.isArray(u.favoriteGames)) u.favoriteGames = [];
    if (!u.lastActiveAt) u.lastActiveAt = u.createdAt;
    if (!u.nitroTier) u.nitroTier = 'none';
    if (typeof u.nitroExpiresAt === 'undefined') u.nitroExpiresAt = null;
    if (typeof u.boostCredits !== 'number') u.boostCredits = 0;
    if (typeof u.xp !== 'number') u.xp = 0;
    u.level = computeLevelFromXp(u.xp);
    if (typeof u.streakDays !== 'number') u.streakDays = 0;
    if (!Array.isArray(u.achievements)) u.achievements = [];
    if (!Array.isArray(u.ownedStoreItemIds)) u.ownedStoreItemIds = [];
    if (!u.equippedItems) {
      u.equippedItems = {
        nameEffect: u.nameEffect,
        badgeIds: [],
        emojiPackIds: ['prod_emoji_cyber'],
        stickerPackIds: ['prod_sticker_starter'],
      };
    }
    if (!u.stats) {
      u.stats = {
        messagesSent: db.messages.filter((m) => m.authorId === u.id).length,
        serversJoined: db.servers.filter((s) => s.memberIds.includes(u.id)).length,
        voiceMinutes: 0,
        boostsGiven: 0,
      };
    }
    if (typeof u.twoFactorEnabled !== 'boolean') u.twoFactorEnabled = false;
  }
  db.nextNexoraSeq = maxSeq + 1;

  // Hydrate server & channel defaults safely
  for (const srv of db.servers) {
    if (typeof srv.boostCount !== 'number') srv.boostCount = 0;
    srv.boostLevel = getBoostLevelFromCount(srv.boostCount);
    if (!srv.memberRoles) srv.memberRoles = {};
    if (!srv.bannedIds) srv.bannedIds = [];
    if (!srv.timeoutUntil) srv.timeoutUntil = {};
    if (!srv.autoModKeywords) srv.autoModKeywords = [];
    if (!srv.category) srv.category = 'Community';
    if (!Array.isArray(srv.rules)) srv.rules = [];
    if (!Array.isArray(srv.acceptedRulesUserIds)) srv.acceptedRulesUserIds = [];
    if (!srv.verificationLevel) srv.verificationLevel = srv.verifiedBadge ? 'verified' : 'none';
    if (!srv.planetTheme) {
      const idx = Math.abs(srv.name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % PLANET_THEMES.length;
      srv.planetTheme = PLANET_THEMES[idx].id;
    }
    if (!srv.planetIcon) {
      const idx = Math.abs(srv.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % PLANET_ICONS.length;
      srv.planetIcon = PLANET_ICONS[idx];
    }
    if (!srv.planetOrbitStyle) srv.planetOrbitStyle = 'ringed';
    if (!Array.isArray(srv.planetModeratorIds)) srv.planetModeratorIds = [];
    // Ensure default Member role exists
    if (!db.serverRoles.some((r) => r.serverId === srv.id)) {
      db.serverRoles.push({
        id: `role_default_${srv.id}`,
        serverId: srv.id,
        name: 'Member',
        color: '#94A3B8',
        position: 0,
        permissions: ['send_messages'],
        isDefault: true,
        createdAt: srv.createdAt,
      });
    }
  }

  for (const u of db.users) {
    if (!Array.isArray(u.featuredCardIds)) u.featuredCardIds = [];
    if (!db.constellationPrefsByUser[u.id]) {
      db.constellationPrefsByUser[u.id] = { ...DEFAULT_CONSTELLATION_PREFS };
    }
  }

  for (const chn of db.channels) {
    if (!chn.type) chn.type = 'text';
  }

  pruneExpiredStories(db);

  return db;
}

export function isUsableGeminiKey(raw?: string | null): boolean {
  const k = (raw || '').trim();
  if (!k || k === 'MY_GEMINI_API_KEY' || k.startsWith('__AIST')) return false;
  return true;
}

