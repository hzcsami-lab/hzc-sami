export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type PlatformRole = 'platform_owner' | 'moderator' | 'member';

export type ServerVisibility = 'public' | 'private';

export type ServerStatus = 'active' | 'suspended' | 'archived';

export type ChannelPermission = 'everyone' | 'owner_only';

export type PremiumFeatureKey =
  | 'custom_avatar'
  | 'profile_banner'
  | 'profile_theme'
  | 'profile_decoration';

export type StoreSku = PremiumFeatureKey | 'premium_bundle';

export type ProfileThemeId =
  | 'default'
  | 'violet_aurora'
  | 'cobalt_midnight'
  | 'amethyst_velvet'
  | 'sapphire_slate';

export type AvatarDecorationId =
  | 'none'
  | 'nexora_halo'
  | 'orbital_ring'
  | 'prism_frame'
  | 'cobalt_crest';

export interface PublicUser {
  id: string;
  username: string;
  avatarUrl: string;
  bannerUrl: string | null;
  profileTheme: ProfileThemeId;
  avatarDecoration: AvatarDecorationId;
  bio: string;
  platformRole: PlatformRole;
  isVerifiedOwner: boolean;
  entitlements: PremiumFeatureKey[];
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

export interface ServerRecord {
  id: string;
  name: string;
  iconUrl: string | null;
  iconColor: string;
  ownerId: string;
  visibility: ServerVisibility;
  status: ServerStatus;
  inviteCode: string;
  memberIds: string[];
  createdAt: string;
}

export interface ChannelRecord {
  id: string;
  serverId: string;
  name: string;
  description: string;
  permission: ChannelPermission;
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

export interface MessageRecord {
  id: string;
  targetType: 'channel' | 'dm';
  targetId: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  replyTo: MessageReplyRef | null;
  reactions: ReactionRecord[];
  editedAt: string | null;
  createdAt: string;
  clientNonce?: string;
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

export interface OwnerServerSummary {
  id: string;
  name: string;
  iconUrl: string | null;
  iconColor: string;
  ownerId: string;
  ownerUsername: string;
  visibility: ServerVisibility;
  status: ServerStatus;
  memberCount: number;
  channelCount: number;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorId: string;
  actorUsername: string;
  actorRole: PlatformRole;
  action: string;
  targetType: 'server' | 'channel' | 'user' | 'security' | 'store';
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
  stripeConfigured: boolean;
  entitlements: PremiumFeatureKey[];
  isVerifiedOwner: boolean;
  purchases: PurchaseRecord[];
}

export interface WorkspaceSnapshot {
  token?: string;
  user: PublicUser;
  servers: ServerRecord[];
  channels: ChannelRecord[];
  users: PublicUser[];
  friendships: FriendshipRecord[];
  dmThreads: DmThreadRecord[];
  unreadCounts: Record<string, number>;
}

export type WsServerEvent =
  | { type: 'presence:changed'; userId: string; effectiveStatus: PresenceStatus }
  | { type: 'user:updated'; user: PublicUser }
  | { type: 'server:created'; server: ServerRecord; channels: ChannelRecord[] }
  | { type: 'server:updated'; server: ServerRecord }
  | { type: 'server:deleted'; serverId: string }
  | { type: 'server:member_joined'; server: ServerRecord; member: PublicUser }
  | { type: 'server:member_left'; serverId: string; userId: string }
  | { type: 'channel:created'; channel: ChannelRecord }
  | { type: 'channel:updated'; channel: ChannelRecord }
  | { type: 'channel:deleted'; serverId: string; channelId: string }
  | { type: 'message:created'; message: MessageRecord; serverId?: string }
  | { type: 'message:updated'; message: MessageRecord }
  | { type: 'message:deleted'; messageId: string; targetType: 'channel' | 'dm'; targetId: string }
  | { type: 'friend:requested'; friendship: FriendshipRecord; fromUser: PublicUser }
  | { type: 'friend:updated'; friendship: FriendshipRecord; user: PublicUser; dmThread?: DmThreadRecord }
  | { type: 'friend:removed'; friendshipId: string; otherUserId: string }
  | { type: 'dm:created'; thread: DmThreadRecord; users: PublicUser[] };
