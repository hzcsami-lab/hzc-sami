export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type WorkspaceSpace =
  | 'home'
  | 'discover'
  | 'universe'
  | 'constellation'
  | 'capsules'
  | 'cards'
  | 'edu_ai'
  | 'download'
  | 'hub'
  | 'store'
  | 'topup'
  | 'wallet'
  | 'support'
  | 'owner'
  | string;

export type PlatformRole = 'platform_owner' | 'moderator' | 'member';

export type ServerVisibility = 'public' | 'private';

export type ServerStatus = 'active' | 'suspended' | 'archived';

export type ChannelPermission = 'everyone' | 'owner_only';

export type ChannelType = 'text' | 'voice';

export type PremiumFeatureKey =
  | 'custom_avatar'
  | 'profile_banner'
  | 'profile_theme'
  | 'profile_decoration';

export type StoreSku = PremiumFeatureKey | 'premium_bundle';

export type NitroTier = 'none' | 'monthly' | 'yearly';

export type ProfileThemeId =
  | 'default'
  | 'violet_aurora'
  | 'cobalt_midnight'
  | 'amethyst_velvet'
  | 'sapphire_slate'
  | (string & {});

export type AvatarDecorationId =
  | 'none'
  | 'nexora_halo'
  | 'orbital_ring'
  | 'prism_frame'
  | 'cobalt_crest'
  | 'cyan_pulse_frame'
  | 'aurora_crown_frame'
  | (string & {});

export type NameEffectId =
  | 'none'
  | 'violet_shimmer'
  | 'cyan_neon'
  | 'cobalt_wave'
  | 'aurora_prism'
  | (string & {});

export type ChatThemeId =
  | 'obsidian'
  | 'violet_glow'
  | 'cobalt_grid'
  | 'cyber_teal'
  | 'midnight_rose'
  | (string & {});

export type ServerCategory =
  | 'Gaming'
  | 'Education'
  | 'Technology'
  | 'Art & Design'
  | 'Community';

export type DecorationRarity =
  | 'free'
  | 'premium'
  | 'epic'
  | 'legendary'
  | 'exclusive'
  | 'limited';

export type StoreCategoryId =
  | 'avatar_frames'
  | 'animated_frames'
  | 'profile_banners'
  | 'animated_banners'
  | 'profile_effects'
  | 'name_effects'
  | 'name_colors'
  | 'profile_backgrounds'
  | 'custom_badges'
  | 'chat_themes'
  | 'seasonal_decorations'
  | 'profile_themes'
  | 'emoji_packs'
  | 'sticker_packs'
  | 'server_decorations'
  | 'server_icons'
  | 'nitro_plans'
  | 'boost_packs'
  | 'ranks';

export interface DecorationRenderConfig {
  motif: string;
  primary: string;
  secondary: string;
  accent: string;
  animation?: 'none' | 'spin' | 'pulse' | 'shimmer' | 'float' | 'sparkle' | 'aurora' | 'rain' | 'prism';
  pattern?: string;
  glyph?: string;
  season?: string;
}

export type ServerPermissionFlag =
  | 'manage_channels'
  | 'manage_roles'
  | 'kick_members'
  | 'ban_members'
  | 'moderate_messages'
  | 'send_messages'
  | 'pin_messages'
  | 'manage_events';

export interface UserStats {
  messagesSent: number;
  serversJoined: number;
  voiceMinutes: number;
  boostsGiven: number;
}

export interface AchievementRecord {
  id: string;
  title: string;
  description: string;
  badgeIcon: string;
  unlockedAt: string;
}

export interface EquippedItems {
  avatarFrameId?: string | null;
  animatedDecorationId?: string | null;
  bannerItemId?: string | null;
  themeItemId?: string | null;
  profileEffectId?: string | null;
  usernameEffectId?: string | null;
  nameColorId?: string | null;
  profileBackgroundId?: string | null;
  chatThemeId?: string | null;
  seasonalItemId?: string | null;
  nameEffect: NameEffectId;
  badgeIds: string[];
  profileBgUrl?: string | null;
  emojiPackIds: string[];
  stickerPackIds: string[];
}

export interface NotificationPrefs {
  dnd: boolean;
  soundEnabled: boolean;
  mutedTargetIds: string[];
  browserPushEnabled?: boolean;
}

export interface PrivacySettings {
  friendRequestScope: 'everyone' | 'server_members' | 'none';
  dmScope: 'everyone' | 'friends' | 'server_members';
  hideLastActive: boolean;
  hideActivity: boolean;
}

export interface SocialLinks {
  github?: string;
  youtube?: string;
  discord?: string;
  website?: string;
  instagram?: string;
}

export interface ActivityStatusRecord {
  type: 'playing' | 'listening' | 'studying' | 'coding' | 'custom';
  label: string;
  updatedAt: string;
}

export interface RankDefinition {
  id: string;
  name: string;
  icon: string;
  color: string;
  bgGradient: string;
  priceBdt: number;
  durationDays: number | null;
  purchasable: boolean;
  active: boolean;
  isSystem?: boolean;
  description?: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  nexoraId: string;
  username: string;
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
  lastActiveAt?: string | null;
  nameEffect: NameEffectId;
  badges: string[];
  rankIds: string[];
  profileBgUrl?: string | null;
  profileMusicUrl?: string | null;
  nitroTier: NitroTier;
  nitroExpiresAt: string | null;
  boostCredits: number;
  xp: number;
  level: number;
  streakDays: number;
  achievements: AchievementRecord[];
  equippedItems: EquippedItems;
  stats: UserStats;
  twoFactorEnabled: boolean;
  isSuspended?: boolean;
  isBanned?: boolean;
  platformRole: PlatformRole;
  isVerifiedOwner: boolean;
  entitlements: PremiumFeatureKey[];
  ownedStoreItemIds: string[];
  featuredCardIds?: string[];
  statusPreference: PresenceStatus;
  effectiveStatus: PresenceStatus;
  createdAt: string;
}

export interface PremiumCatalogItem {
  sku: StoreSku;
  title: string;
  description: string;
  priceCents: number;
  grants: PremiumFeatureKey[];
  isBundle: boolean;
}

export interface StoreProductRecord {
  id: string;
  category: StoreCategoryId;
  title: string;
  description: string;
  priceBdt: number;
  isFree: boolean;
  isLimited: boolean;
  limitedUntil?: string | null;
  stock: number | null;
  active: boolean;
  animated: boolean;
  rarity?: DecorationRarity;
  collection?: string;
  popularity?: number;
  imageUrl?: string | null;
  renderConfig?: DecorationRenderConfig;
  previewType:
    | 'frame'
    | 'animated_frame'
    | 'banner'
    | 'profile_effect'
    | 'badge'
    | 'theme'
    | 'name_effect'
    | 'name_color'
    | 'profile_background'
    | 'chat_theme'
    | 'seasonal'
    | 'pack'
    | 'server'
    | 'nitro'
    | 'boost'
    | 'rank';
  previewValue: string;
  grantFeature?: PremiumFeatureKey;
  grantDecoration?: AvatarDecorationId;
  grantTheme?: ProfileThemeId;
  grantNameEffect?: NameEffectId;
  grantChatTheme?: ChatThemeId;
  grantRankId?: string;
  nitroPlan?: 'monthly' | 'yearly';
  boostPackAmount?: number;
  createdAt: string;
}

export interface PurchaseRecord {
  id: string;
  userId: string;
  sku: StoreSku;
  grants: PremiumFeatureKey[];
  amountCents: number;
  currency: string;
  paymentProvider: 'stripe';
  paymentSessionId: string;
  status: 'verified';
  createdAt: string;
}

export interface BkashPaymentOrder {
  id: string;
  orderRef: string;
  userId: string;
  username: string;
  itemType: 'store_product' | 'marketplace_item' | 'nitro' | 'server_boost' | 'rank';
  itemId: string;
  itemTitle: string;
  amountBdt: number;
  bkashReceiverNumber: string;
  senderNumber: string;
  trxId: string;
  notes?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedAt?: string;
  rejectReason?: string;
  createdAt: string;
}

export interface BalanceDepositRequest {
  id: string;
  depositRef: string;
  userId: string;
  username: string;
  amountBdt: number;
  bkashReceiverNumber: string;
  senderNumber: string;
  trxId: string;
  notes?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedAt?: string;
  rejectReason?: string;
  createdAt: string;
}

export interface WalletSummary {
  balanceBdt: number;
  totalCreditedBdt: number;
  totalSpentBdt: number;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  kind: 'purchase' | 'nitro' | 'boost' | 'reward' | 'refund' | 'deposit' | 'admin_credit' | 'admin_debit' | 'rank';
  title: string;
  amountBdt: number;
  reference: string;
  status: 'COMPLETED' | 'PENDING' | 'REJECTED';
  createdAt: string;
}

export interface RefundRequestRecord {
  id: string;
  userId: string;
  username: string;
  orderId: string;
  orderRef: string;
  amountBdt: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  createdBy: 'owner' | 'self_2fa';
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  kind:
    | 'friend_request'
    | 'dm'
    | 'mention'
    | 'payment'
    | 'support'
    | 'rank'
    | 'emergency'
    | 'system'
    | 'call'
    | 'capsule'
    | 'card_trade';
  title: string;
  body: string;
  read: boolean;
  linkSpace?: string;
  linkTargetId?: string;
  createdAt: string;
}

export interface ServerInviteRecord {
  id: string;
  serverId: string;
  code: string;
  creatorId: string;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface ProfileStoryRecord {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  expiresAt: string;
  viewerIds: string[];
  createdAt: string;
}

export interface PublicProfileStory {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  expiresAt: string;
  createdAt: string;
  hasViewed: boolean;
  viewerCount?: number;
  viewers?: { id: string; username: string; avatarUrl: string }[];
}

export interface ApkReleaseRecord {
  id: string;
  version: string;
  fileName: string;
  sizeBytes: number;
  releaseNotes: string;
  uploadedByUserId: string;
  uploadedByUsername: string;
  uploadedAt: string;
  storageKey: string;
}

export interface EmergencyAlertRecord {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  targetUserIds: string[] | null;
  acknowledgedByIds: string[];
  dismissedByIds: string[];
  createdByUserId: string;
  createdByUsername: string;
  active: boolean;
  createdAt: string;
}

export interface CustomEmojiRecord {
  id: string;
  name: string;
  imageUrl: string;
  uploaderId: string;
  serverId?: string | null;
  createdAt: string;
}

export interface CustomStickerRecord {
  id: string;
  name: string;
  imageUrl: string;
  uploaderId: string;
  serverId?: string | null;
  createdAt: string;
}

export interface EduAiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: 'explain' | 'steps' | 'quiz';
  createdAt: string;
}

export interface EduAiThreadRecord {
  id: string;
  userId: string;
  title: string;
  subject: string;
  level: string;
  language: 'en' | 'bn';
  messages: EduAiMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ChannelCategoryRecord {
  id: string;
  serverId: string;
  name: string;
  position: number;
  createdAt: string;
}

export interface ServerRoleRecord {
  id: string;
  serverId: string;
  name: string;
  color: string;
  position: number;
  permissions: ServerPermissionFlag[];
  isDefault?: boolean;
  createdAt: string;
}

export interface ReactionRoleBinding {
  id: string;
  serverId: string;
  channelId: string;
  messageId: string;
  emoji: string;
  roleId: string;
  createdAt: string;
}

export interface ServerBoostRecord {
  id: string;
  serverId: string;
  userId: string;
  boostCount: number;
  createdAt: string;
}

export interface ServerRecord {
  id: string;
  name: string;
  iconUrl: string | null;
  bannerUrl?: string | null;
  iconColor: string;
  themeAccent?: string;
  slug?: string | null;
  category?: ServerCategory;
  description?: string;
  welcomeMessage?: string;
  rules?: string[];
  requireRulesAcceptance?: boolean;
  acceptedRulesUserIds?: string[];
  ownerId: string;
  visibility: ServerVisibility;
  status: ServerStatus;
  inviteCode: string;
  memberIds: string[];
  memberRoles?: Record<string, string[]>;
  timeoutUntil?: Record<string, string>;
  bannedIds?: string[];
  autoModKeywords?: string[];
  verifiedBadge?: boolean;
  verificationLevel?: 'none' | 'community' | 'verified';
  serverDecoration?: string | null;
  boostCount: number;
  boostLevel: 0 | 1 | 2 | 3;
  planetTheme?: string;
  planetIcon?: string;
  planetBackdrop?: string;
  planetOrbitStyle?: 'ringed' | 'binary' | 'nebula' | 'pulsar';
  planetModeratorIds?: string[];
  createdAt: string;
}

export interface ChannelRecord {
  id: string;
  serverId: string;
  categoryId?: string | null;
  type: ChannelType;
  name: string;
  description: string;
  permission: ChannelPermission;
  isTemporary?: boolean;
  expiresAt?: string | null;
  position?: number;
  createdAt: string;
}

export interface ReactionRecord {
  emoji: string;
  userIds: string[];
}

export interface MessageReplyRef {
  id: string;
  authorId: string;
  authorUsername: string;
  content: string;
  hasImage: boolean;
}

export interface MessageAttachment {
  id: string;
  url: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'audio' | 'file';
  durationSec?: number;
}

export interface MessagePollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface MessagePoll {
  question: string;
  options: MessagePollOption[];
  multiSelect: boolean;
  endsAt: string | null;
}

export interface MessageReadReceipt {
  userId: string;
  readAt: string;
}

export interface MessageForwardRef {
  originalMessageId: string;
  originalAuthorUsername: string;
  originalTargetLabel: string;
}

export interface MessageRecord {
  id: string;
  targetType: 'channel' | 'dm' | 'group_dm';
  targetId: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  attachments?: MessageAttachment[];
  stickerUrl?: string | null;
  poll?: MessagePoll | null;
  forwardedFrom?: MessageForwardRef | null;
  pinned?: boolean;
  pinnedBy?: string | null;
  pinnedAt?: string | null;
  replyTo: MessageReplyRef | null;
  reactions: ReactionRecord[];
  seenBy?: MessageReadReceipt[];
  editedAt: string | null;
  createdAt: string;
  clientNonce?: string;
}

export interface BookmarkRecord {
  id: string;
  userId: string;
  messageId: string;
  targetType: 'channel' | 'dm' | 'group_dm';
  targetId: string;
  authorUsername: string;
  snippet: string;
  createdAt: string;
}

export interface ScheduledMessageRecord {
  id: string;
  authorId: string;
  targetType: 'channel' | 'dm' | 'group_dm';
  targetId: string;
  content: string;
  imageUrl?: string | null;
  deliverAt: string;
  status: 'scheduled' | 'delivered' | 'cancelled';
  createdAt: string;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  recipientId: string;
  status: 'pending' | 'accepted';
  createdAt: string;
}

export interface DmThreadRecord {
  id: string;
  participantIds: [string, string];
  lastMessageAt: string;
  createdAt: string;
}

export interface GroupDmRecord {
  id: string;
  name: string;
  iconUrl: string | null;
  ownerId: string;
  participantIds: string[];
  lastMessageAt: string;
  createdAt: string;
}

export interface CallParticipantState {
  userId: string;
  muted: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  joinedAt: string;
}

export interface CallHistoryRecord {
  id: string;
  scope: 'dm' | 'group_dm' | 'voice_channel';
  targetId: string;
  initiatorId: string;
  mediaMode: 'audio' | 'video';
  participantIds: string[];
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'rejected';
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
}

export interface SupportTicketMessage {
  id: string;
  authorId: string;
  authorUsername: string;
  isStaff: boolean;
  content: string;
  attachmentUrl?: string | null;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  userId: string;
  username: string;
  category: 'Payment' | 'Account' | 'Nitro' | 'Server Boost' | 'Technical' | 'General';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  subject: string;
  status: 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED';
  messages: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CommunityEventRecord {
  id: string;
  serverId: string | null;
  title: string;
  category: 'Tournament' | 'Community' | 'Watch Party' | 'Workshop' | 'Q&A';
  description: string;
  startsAt: string;
  endsAt: string | null;
  creatorId: string;
  creatorUsername: string;
  rsvpUserIds: string[];
  winnerUserId: string | null;
  winnerUsername: string | null;
  badgeAwarded?: string | null;
  status: 'upcoming' | 'live' | 'completed';
  createdAt: string;
}

export interface GiveawayRecord {
  id: string;
  serverId: string | null;
  title: string;
  prize: string;
  description: string;
  endsAt: string;
  creatorId: string;
  creatorUsername: string;
  entrantIds: string[];
  winnerCount: number;
  winnerIds: string[];
  winnerUsernames: string[];
  drawnAt: string | null;
  status: 'active' | 'drawn';
  createdAt: string;
}

export interface MarketplaceItemRecord {
  id: string;
  creatorId: string;
  creatorUsername: string;
  category: StoreCategoryId;
  title: string;
  description: string;
  previewUrl: string | null;
  previewCss: string;
  priceBdt: number;
  isFree: boolean;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  rejectReason?: string;
  downloads: number;
  salesCount: number;
  createdAt: string;
}

export interface CopyrightComplaintRecord {
  id: string;
  itemId: string;
  itemTitle: string;
  reporterId: string;
  reporterUsername: string;
  reason: string;
  evidenceUrl?: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
}

export interface UserReportRecord {
  id: string;
  reporterId: string;
  reporterUsername: string;
  targetType: 'user' | 'message' | 'server';
  targetId: string;
  targetLabel: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolvedBy?: string;
  createdAt: string;
}

export interface LoginHistoryRecord {
  id: string;
  userId: string;
  username: string;
  method: 'password' | 'firebase' | '2fa';
  ip: string;
  userAgent: string;
  success: boolean;
  createdAt: string;
}

export interface UserSessionRecord {
  id: string;
  userId: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface SecurityLogRecord {
  id: string;
  timestamp: string;
  event: string;
  severity: 'info' | 'warning' | 'critical';
  userId?: string;
  username?: string;
  ip?: string;
  details: string;
}

export interface OwnerServerSummary {
  id: string;
  name: string;
  iconUrl: string | null;
  bannerUrl?: string | null;
  iconColor: string;
  slug?: string | null;
  ownerId: string;
  ownerUsername: string;
  visibility: ServerVisibility;
  status: ServerStatus;
  memberCount: number;
  channelCount: number;
  boostCount: number;
  boostLevel: number;
  verifiedBadge?: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorId: string;
  actorUsername: string;
  actorRole: PlatformRole;
  action: string;
  targetType:
    | 'server'
    | 'channel'
    | 'user'
    | 'security'
    | 'store'
    | 'payment'
    | 'support'
    | 'community'
    | 'rank'
    | 'apk'
    | 'emergency'
    | 'balance'
    | 'universe'
    | 'trading_card';
  targetId: string;
  targetLabel: string;
  details: string;
}

export interface OwnerStatusInfo {
  platformRole: PlatformRole;
  isVerifiedOwner: boolean;
  canAccessDashboard: boolean;
  canManageRoles: boolean;
  canClaimFirstOwner: boolean;
  envPasscodeConfigured: boolean;
}

export interface StoreOverview {
  catalog: PremiumCatalogItem[];
  products: StoreProductRecord[];
  ranks: RankDefinition[];
  stripeConfigured: boolean;
  bkashNumber: string;
  balanceBdt: number;
  entitlements: PremiumFeatureKey[];
  isVerifiedOwner: boolean;
  purchases: PurchaseRecord[];
  bkashOrders: BkashPaymentOrder[];
}

export interface WorkspaceSnapshot {
  token?: string;
  user: PublicUser;
  wallet: WalletSummary;
  privacySettings: PrivacySettings;
  ranks: RankDefinition[];
  notifications: NotificationRecord[];
  emergencyAlerts: EmergencyAlertRecord[];
  stories: PublicProfileStory[];
  customEmojis: CustomEmojiRecord[];
  customStickers: CustomStickerRecord[];
  apkRelease: ApkReleaseRecord | null;
  servers: ServerRecord[];
  channels: ChannelRecord[];
  categories: ChannelCategoryRecord[];
  serverRoles: ServerRoleRecord[];
  reactionRoles: ReactionRoleBinding[];
  users: PublicUser[];
  friendships: FriendshipRecord[];
  dmThreads: DmThreadRecord[];
  groupDms: GroupDmRecord[];
  blockedUserIds: string[];
  bookmarks: BookmarkRecord[];
  notificationPrefs: NotificationPrefs;
  unreadCounts: Record<string, number>;
  voiceOccupancy: Record<string, string[]>;
}

export type WsServerEvent =
  | { type: 'presence:changed'; userId: string; effectiveStatus: PresenceStatus }
  | { type: 'user:updated'; user: PublicUser }
  | { type: 'ranks:updated'; ranks: RankDefinition[] }
  | { type: 'wallet:updated'; wallet: WalletSummary }
  | { type: 'server:created'; server: ServerRecord; channels: ChannelRecord[]; categories?: ChannelCategoryRecord[]; roles?: ServerRoleRecord[] }
  | { type: 'server:updated'; server: ServerRecord }
  | { type: 'server:deleted'; serverId: string }
  | { type: 'server:member_joined'; server: ServerRecord; member: PublicUser }
  | { type: 'server:member_left'; serverId: string; userId: string }
  | { type: 'channel:created'; channel: ChannelRecord }
  | { type: 'channel:updated'; channel: ChannelRecord }
  | { type: 'channel:deleted'; serverId: string; channelId: string }
  | { type: 'category:updated'; serverId: string; categories: ChannelCategoryRecord[] }
  | { type: 'roles:updated'; serverId: string; roles: ServerRoleRecord[] }
  | { type: 'message:created'; message: MessageRecord; serverId?: string }
  | { type: 'message:updated'; message: MessageRecord }
  | { type: 'message:deleted'; messageId: string; targetType: 'channel' | 'dm' | 'group_dm'; targetId: string }
  | { type: 'typing:update'; targetType: 'channel' | 'dm' | 'group_dm'; targetId: string; userId: string; username: string; isTyping: boolean }
  | { type: 'friend:requested'; friendship: FriendshipRecord; fromUser: PublicUser }
  | { type: 'friend:updated'; friendship: FriendshipRecord; user: PublicUser; dmThread?: DmThreadRecord }
  | { type: 'friend:removed'; friendshipId: string; otherUserId: string }
  | { type: 'dm:created'; thread: DmThreadRecord; users: PublicUser[] }
  | { type: 'group_dm:created'; group: GroupDmRecord; users: PublicUser[] }
  | { type: 'group_dm:updated'; group: GroupDmRecord; users: PublicUser[] }
  | { type: 'group_dm:removed'; groupId: string }
  | { type: 'voice:occupancy'; channelId: string; userIds: string[] }
  | { type: 'call:invite'; callId: string; scope: 'dm' | 'group_dm' | 'voice_channel'; targetId: string; mediaMode: 'audio' | 'video'; fromUser: PublicUser; participantIds: string[] }
  | { type: 'call:participant_joined'; callId: string; user: PublicUser }
  | { type: 'call:participant_left'; callId: string; userId: string }
  | { type: 'call:rejected'; callId: string; userId: string }
  | { type: 'call:ended'; callId: string; reason?: string }
  | { type: 'call:media_state'; callId: string; userId: string; muted: boolean; cameraOn: boolean; screenSharing: boolean }
  | { type: 'webrtc:offer'; callId: string; fromUserId: string; sdp: unknown }
  | { type: 'webrtc:answer'; callId: string; fromUserId: string; sdp: unknown }
  | { type: 'webrtc:ice'; callId: string; fromUserId: string; candidate: unknown }
  | { type: 'notification:alert'; title: string; body: string; kind: string; linkSpace?: string; notification?: NotificationRecord }
  | { type: 'emergency:alert'; alert: EmergencyAlertRecord }
  | { type: 'emergency:updated'; alert: EmergencyAlertRecord }
  | { type: 'story:created'; story: PublicProfileStory }
  | { type: 'story:deleted'; storyId: string; userId: string }
  | { type: 'custom_assets:updated'; customEmojis: CustomEmojiRecord[]; customStickers: CustomStickerRecord[] }
  | { type: 'xp:level_up'; level: number; xp: number; unlockedAchievements: AchievementRecord[] }
  | { type: 'capsule:unlocked'; capsuleId: string; title: string; creatorUsername: string }
  | { type: 'cards:trade_updated'; trade: CardTradeRecord }
  | { type: 'cards:collection_updated'; userId: string };

// =========================================================================
// NEXORA TOPUP (FREE FIRE DIAMOND & VOUCHER MARKETPLACE)
// =========================================================================
export type TopupCategoryId =
  | 'weekly_monthly'
  | 'weekly_lite'
  | 'level_up_pass'
  | 'uid_topup'
  | 'unipin_voucher';

export type TopupOrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAYMENT_SUBMITTED'
  | 'PAYMENT_VERIFIED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'FAILED'
  | 'REFUNDED';

export type TopupDeliveryStatus =
  | 'AWAITING_PAYMENT'
  | 'PENDING_VERIFICATION'
  | 'READY_FOR_DELIVERY'
  | 'DISPATCHING'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface TopupPackageRecord {
  id: string;
  category: TopupCategoryId;
  name: string;
  diamonds: number | null;
  priceBdt: number;
  requiresUid: boolean;
  allowQuantity: boolean;
  maxQuantity: number;
  sortOrder: number;
  active: boolean;
  badge?: string | null;
  description?: string;
  updatedAt?: string;
}

export interface TopupOrderRecord {
  id: string;
  orderRef: string;
  userId: string;
  username: string;
  packageId: string;
  packageName: string;
  category: TopupCategoryId;
  unitPriceBdt: number;
  quantity: number;
  totalAmountBdt: number;
  playerUid: string | null;
  verifiedPlayerName: string | null;
  uidVerificationSource: 'unverified' | 'supplier_api';
  paymentMethod: 'bkash_manual';
  bkashReceiverNumber: string;
  senderNumber: string | null;
  trxId: string | null;
  paymentNotes?: string | null;
  status: TopupOrderStatus;
  deliveryStatus: TopupDeliveryStatus;
  supplierOrderRef: string | null;
  supplierVoucherCode: string | null;
  supplierError: string | null;
  attemptCount: number;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  rejectReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TopupPaymentVerificationLog {
  id: string;
  orderId: string;
  orderRef: string;
  actorId: string;
  actorUsername: string;
  action:
    | 'PAYMENT_SUBMITTED'
    | 'PAYMENT_APPROVED'
    | 'PAYMENT_REJECTED'
    | 'SUPPLIER_DISPATCHED'
    | 'ORDER_COMPLETED'
    | 'ORDER_FAILED'
    | 'ORDER_REFUNDED';
  trxId: string | null;
  amountBdt: number;
  note: string;
  timestamp: string;
}

export interface TopupSupplierPublicConfig {
  enabled: boolean;
  providerName: string;
  apiBaseUrl: string;
  partnerId: string;
  uidLookupUrl: string;
  autoSubmitOnApproval: boolean;
  hasApiKey: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

// =========================================================================
// PHASE 1 — NEXORA UNIVERSE
// =========================================================================
export type PlanetOrbitStyle = 'ringed' | 'binary' | 'nebula' | 'pulsar';

export interface UniversePlanetSummary {
  server: ServerRecord;
  ownerUsername: string;
  memberCount: number;
  onlineCount: number;
  recentMessageCount24h: number;
  isMember: boolean;
  canCustomize: boolean;
  isOwner: boolean;
  isModerator: boolean;
  planetTheme: string;
  planetIcon: string;
  planetBackdrop: string;
  planetOrbitStyle: PlanetOrbitStyle;
  planetModeratorIds: string[];
}

// =========================================================================
// PHASE 2 — FRIEND CONSTELLATION
// =========================================================================
export type ConstellationThemeId =
  | 'nebula_violet'
  | 'deep_azure'
  | 'solar_gold'
  | 'polar_cyan';

export interface ConstellationPrefs {
  theme: ConstellationThemeId;
  showLines: boolean;
  starSize: 'compact' | 'standard' | 'large';
}

export interface ConstellationFriendNode {
  user: PublicUser;
  friendshipId: string;
  connectedSince: string;
  angleDeg: number;
  distanceRatio: number;
}

export interface ConstellationSnapshot {
  centerUser: PublicUser;
  friends: ConstellationFriendNode[];
  prefs: ConstellationPrefs;
}

// =========================================================================
// PHASE 3 — MEMORY CAPSULE
// =========================================================================
export type MemoryCapsuleVisibility = 'private' | 'shared';

export interface MemoryCapsuleAttachment {
  id: string;
  url: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: 'image' | 'video';
}

export interface MemoryCapsuleRecord {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  content: string;
  attachments: MemoryCapsuleAttachment[];
  visibility: MemoryCapsuleVisibility;
  recipientIds: string[];
  unlockAt: string;
  createdAt: string;
  unlockedNotifiedAt: string | null;
}

export interface PublicMemoryCapsule {
  id: string;
  creatorId: string;
  creatorUsername: string;
  creatorAvatarUrl: string;
  creatorNexoraId: string;
  title: string;
  description: string;
  visibility: MemoryCapsuleVisibility;
  recipients: { id: string; username: string; avatarUrl: string; nexoraId: string }[];
  unlockAt: string;
  createdAt: string;
  isLocked: boolean;
  attachmentCount: number;
  hasTextContent: boolean;
  content: string | null;
  attachments: MemoryCapsuleAttachment[];
}

// =========================================================================
// PHASE 4 — DIGITAL TRADING CARDS
// =========================================================================
export type TradingCardCategory =
  | 'member'
  | 'achievement'
  | 'event'
  | 'seasonal'
  | 'special_edition'
  | 'community';

export type TradingCardRarity =
  | 'common'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'exclusive';

export interface TradingCardDefinition {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  category: TradingCardCategory;
  rarity: TradingCardRarity;
  motif: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  glyph: string;
  active: boolean;
  tradable: boolean;
  claimable: boolean;
  maxSupply: number | null;
  claimedCount: number;
  releaseStartsAt: string | null;
  releaseEndsAt: string | null;
  createdByUserId?: string;
  createdAt: string;
}

export interface OwnedTradingCard {
  id: string;
  cardId: string;
  ownerUserId: string;
  serialNumber: number;
  acquiredVia: 'claim' | 'owner_grant' | 'trade' | 'starter';
  acquiredFromUserId?: string | null;
  acquiredAt: string;
  lockedInTradeId?: string | null;
}

export interface PopulatedOwnedTradingCard extends OwnedTradingCard {
  definition: TradingCardDefinition;
}

export type CardTradeStatus = 'PENDING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED';

export interface CardTradeRecord {
  id: string;
  requesterId: string;
  requesterUsername: string;
  requesterAvatarUrl: string;
  recipientId: string;
  recipientUsername: string;
  recipientAvatarUrl: string;
  offeredUserCardIds: string[];
  requestedUserCardIds: string[];
  offeredCardSummaries: { userCardId: string; cardId: string; title: string; rarity: TradingCardRarity; serialNumber: number }[];
  requestedCardSummaries: { userCardId: string; cardId: string; title: string; rarity: TradingCardRarity; serialNumber: number }[];
  requesterConfirmed: boolean;
  recipientConfirmed: boolean;
  status: CardTradeStatus;
  note?: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface CardTradeHistoryRecord {
  id: string;
  tradeId: string;
  requesterId: string;
  requesterUsername: string;
  recipientId: string;
  recipientUsername: string;
  offeredCards: { userCardId: string; cardId: string; title: string; rarity: TradingCardRarity; serialNumber: number }[];
  requestedCards: { userCardId: string; cardId: string; title: string; rarity: TradingCardRarity; serialNumber: number }[];
  completedAt: string;
}
