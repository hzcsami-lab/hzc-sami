import type {
  AchievementRecord,
  AuditLogRecord,
  AvatarDecorationId,
  BkashPaymentOrder,
  BookmarkRecord,
  CallHistoryRecord,
  ChannelCategoryRecord,
  ChannelRecord,
  CommunityEventRecord,
  CopyrightComplaintRecord,
  DmThreadRecord,
  EquippedItems,
  FriendshipRecord,
  GiveawayRecord,
  GroupDmRecord,
  LoginHistoryRecord,
  MarketplaceItemRecord,
  MessageRecord,
  NameEffectId,
  NitroTier,
  NotificationPrefs,
  PlatformRole,
  PremiumFeatureKey,
  PresenceStatus,
  ProfileThemeId,
  PublicUser,
  PurchaseRecord,
  ReactionRoleBinding,
  RefundRequestRecord,
  ScheduledMessageRecord,
  SecurityLogRecord,
  ServerBoostRecord,
  ServerPermissionFlag,
  ServerRecord,
  ServerRoleRecord,
  StoreProductRecord,
  SupportTicketRecord,
  UserReportRecord,
  UserSessionRecord,
  UserStats,
  WalletTransaction,
} from '../types.ts';
import { DEFAULT_STORE_PRODUCTS } from './storeCatalog.ts';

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
  bio: string;
  customStatusEmoji?: string | null;
  customStatusText?: string | null;
  nameEffect: NameEffectId;
  badges: string[];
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
  servers: ServerRecord[];
  channels: ChannelRecord[];
  categories: ChannelCategoryRecord[];
  serverRoles: ServerRoleRecord[];
  reactionRoles: ReactionRoleBinding[];
  serverBoosts: ServerBoostRecord[];
  messages: MessageRecord[];
  bookmarks: BookmarkRecord[];
  scheduledMessages: ScheduledMessageRecord[];
  friendships: FriendshipRecord[];
  dmThreads: DmThreadRecord[];
  groupDms: GroupDmRecord[];
  readTimestamps: Record<string, Record<string, string>>;
  notificationPrefs: Record<string, NotificationPrefs>;
  userBlocks: Record<string, string[]>;
  userReports: UserReportRecord[];
  callHistory: CallHistoryRecord[];
  auditLogs: AuditLogRecord[];
  securityLogs: SecurityLogRecord[];
  loginHistory: LoginHistoryRecord[];
  sessions: UserSessionRecord[];
  ownerBootstrap: OwnerBootstrapRecord | null;
  verifiedOwnerIds: string[];
  purchases: PurchaseRecord[];
  storeProducts: StoreProductRecord[];
  bkashOrders: BkashPaymentOrder[];
  walletTransactions: WalletTransaction[];
  refundRequests: RefundRequestRecord[];
  supportTickets: SupportTicketRecord[];
  events: CommunityEventRecord[];
  giveaways: GiveawayRecord[];
  marketplaceItems: MarketplaceItemRecord[];
  copyrightComplaints: CopyrightComplaintRecord[];
}

export function createDefaultDb(): DatabaseSchema {
  return {
    nextNexoraSeq: 1,
    users: [],
    servers: [],
    channels: [],
    categories: [],
    serverRoles: [],
    reactionRoles: [],
    serverBoosts: [],
    messages: [],
    bookmarks: [],
    scheduledMessages: [],
    friendships: [],
    dmThreads: [],
    groupDms: [],
    readTimestamps: {},
    notificationPrefs: {},
    userBlocks: {},
    userReports: [],
    callHistory: [],
    auditLogs: [],
    securityLogs: [],
    loginHistory: [],
    sessions: [],
    ownerBootstrap: null,
    verifiedOwnerIds: [],
    purchases: [],
    storeProducts: DEFAULT_STORE_PRODUCTS.map((p) => ({ ...p })),
    bkashOrders: [],
    walletTransactions: [],
    refundRequests: [],
    supportTickets: [],
    events: [],
    giveaways: [],
    marketplaceItems: [],
    copyrightComplaints: [],
  };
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

export function toPublicUser(
  db: DatabaseSchema,
  user: StoredUser,
  onlineUserIds: Set<string>
): PublicUser {
  const isOnline = onlineUserIds.has(user.id);
  const effectiveStatus: PresenceStatus =
    !isOnline || user.statusPreference === 'offline' ? 'offline' : user.statusPreference;
  const verifiedOwner = isVerifiedOwnerAccount(db, user);
  const nitroActive = isNitroActive(user);

  return {
    id: user.id,
    nexoraId: user.nexoraId,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl ?? null,
    profileTheme: user.profileTheme ?? 'default',
    avatarDecoration: user.avatarDecoration ?? 'none',
    bio: user.bio,
    customStatusEmoji: user.customStatusEmoji ?? null,
    customStatusText: user.customStatusText ?? null,
    nameEffect: user.nameEffect ?? 'none',
    badges: user.badges ?? [],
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
    servers: Array.isArray(raw.servers) ? raw.servers : [],
    channels: Array.isArray(raw.channels) ? raw.channels : [],
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    serverRoles: Array.isArray(raw.serverRoles) ? raw.serverRoles : [],
    reactionRoles: Array.isArray(raw.reactionRoles) ? raw.reactionRoles : [],
    serverBoosts: Array.isArray(raw.serverBoosts) ? raw.serverBoosts : [],
    messages: Array.isArray(raw.messages) ? raw.messages : [],
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
    scheduledMessages: Array.isArray(raw.scheduledMessages) ? raw.scheduledMessages : [],
    friendships: Array.isArray(raw.friendships) ? raw.friendships : [],
    dmThreads: Array.isArray(raw.dmThreads) ? raw.dmThreads : [],
    groupDms: Array.isArray(raw.groupDms) ? raw.groupDms : [],
    readTimestamps: raw.readTimestamps && typeof raw.readTimestamps === 'object' ? raw.readTimestamps : {},
    notificationPrefs: raw.notificationPrefs && typeof raw.notificationPrefs === 'object' ? raw.notificationPrefs : {},
    userBlocks: raw.userBlocks && typeof raw.userBlocks === 'object' ? raw.userBlocks : {},
    userReports: Array.isArray(raw.userReports) ? raw.userReports : [],
    callHistory: Array.isArray(raw.callHistory) ? raw.callHistory : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    securityLogs: Array.isArray(raw.securityLogs) ? raw.securityLogs : [],
    loginHistory: Array.isArray(raw.loginHistory) ? raw.loginHistory : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    ownerBootstrap: raw.ownerBootstrap ?? null,
    verifiedOwnerIds: Array.isArray(raw.verifiedOwnerIds) ? raw.verifiedOwnerIds : [],
    purchases: Array.isArray(raw.purchases) ? raw.purchases : [],
    bkashOrders: Array.isArray(raw.bkashOrders) ? raw.bkashOrders : [],
    walletTransactions: Array.isArray(raw.walletTransactions) ? raw.walletTransactions : [],
    refundRequests: Array.isArray(raw.refundRequests) ? raw.refundRequests : [],
    supportTickets: Array.isArray(raw.supportTickets) ? raw.supportTickets : [],
    events: Array.isArray(raw.events) ? raw.events : [],
    giveaways: Array.isArray(raw.giveaways) ? raw.giveaways : [],
    marketplaceItems: Array.isArray(raw.marketplaceItems) ? raw.marketplaceItems : [],
    copyrightComplaints: Array.isArray(raw.copyrightComplaints) ? raw.copyrightComplaints : [],
    storeProducts:
      Array.isArray(raw.storeProducts) && raw.storeProducts.length > 0
        ? raw.storeProducts
        : DEFAULT_STORE_PRODUCTS.map((p) => ({ ...p })),
  };

  // Ensure all default store products exist if new ones were added in upgrades
  const existingProdIds = new Set(db.storeProducts.map((p) => p.id));
  for (const p of DEFAULT_STORE_PRODUCTS) {
    if (!existingProdIds.has(p.id)) {
      db.storeProducts.push({ ...p });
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
    if (!Array.isArray(u.badges)) u.badges = [];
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
    if (!srv.verificationLevel) srv.verificationLevel = srv.verifiedBadge ? 'verified' : 'none';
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

  for (const chn of db.channels) {
    if (!chn.type) chn.type = 'text';
  }

  return db;
}
