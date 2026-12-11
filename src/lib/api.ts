import type {
  ActivityStatusRecord,
  ApkReleaseRecord,
  AuditLogRecord,
  AvatarDecorationId,
  BalanceDepositRequest,
  BkashPaymentOrder,
  BookmarkRecord,
  CallHistoryRecord,
  ChannelCategoryRecord,
  ChannelPermission,
  ChannelRecord,
  ChannelType,
  ChatThemeId,
  CommunityEventRecord,
  CustomEmojiRecord,
  CustomStickerRecord,
  DecorationRarity,
  DmThreadRecord,
  EduAiMessage,
  EduAiThreadRecord,
  EmergencyAlertRecord,
  FriendshipRecord,
  GiveawayRecord,
  GroupDmRecord,
  LoginHistoryRecord,
  MarketplaceItemRecord,
  MessageAttachment,
  MessagePoll,
  MessageRecord,
  NameEffectId,
  NotificationPrefs,
  NotificationRecord,
  OwnerServerSummary,
  OwnerStatusInfo,
  PlatformRole,
  PresenceStatus,
  PrivacySettings,
  ProfileThemeId,
  PublicProfileStory,
  PublicUser,
  PurchaseRecord,
  RankDefinition,
  ReactionRoleBinding,
  RefundRequestRecord,
  ScheduledMessageRecord,
  SecurityLogRecord,
  ServerCategory,
  ServerInviteRecord,
  ServerPermissionFlag,
  ServerRecord,
  ServerRoleRecord,
  ServerStatus,
  ServerVisibility,
  SocialLinks,
  StoreCategoryId,
  StoreOverview,
  StoreProductRecord,
  StoreSku,
  SupportTicketRecord,
  TopupCategoryId,
  TopupOrderRecord,
  TopupOrderStatus,
  TopupPackageRecord,
  TopupPaymentVerificationLog,
  CardTradeHistoryRecord,
  CardTradeRecord,
  ConstellationPrefs,
  ConstellationSnapshot,
  MemoryCapsuleAttachment,
  MemoryCapsuleVisibility,
  PlanetOrbitStyle,
  PopulatedOwnedTradingCard,
  PublicMemoryCapsule,
  TopupSupplierPublicConfig,
  TradingCardCategory,
  TradingCardDefinition,
  TradingCardRarity,
  UniversePlanetSummary,
  UserReportRecord,
  UserSessionRecord,
  WalletSummary,
  WalletTransaction,
  WorkspaceSnapshot,
} from '../types';

export const BRAND_MARK_URL = '/src/assets/images/nexora_brand_mark_1796781626036.jpg';
export const AUTH_BACKDROP_URL = '/src/assets/images/nexora_auth_backdrop_1796781625971.jpg';

export const PRESET_AVATARS = [
  { url: '/src/assets/images/avatar_preset_indigo_1796781628004.jpg', label: 'Indigo Prism' },
  { url: '/src/assets/images/avatar_preset_cobalt_1796781626593.jpg', label: 'Cobalt Orbit' },
  { url: '/src/assets/images/avatar_preset_violet_1796781626933.jpg', label: 'Amethyst Crystal' },
];

export const SERVER_COLOR_PALETTE = ['#6D5DF6', '#3B82F6', '#7C3AED', '#2563EB', '#4F46E5', '#06B6D4'];

export const PROFILE_THEMES: Record<
  ProfileThemeId,
  { label: string; cardClass: string; bannerFallback: string; accentClass: string }
> = {
  default: {
    label: 'Default Obsidian',
    cardClass: 'bg-[#18191D] border-white/10',
    bannerFallback: 'from-[#2A2D38] via-[#1F2128] to-[#18191D]',
    accentClass: 'text-[#8E82FF]',
  },
  violet_aurora: {
    label: 'Violet Aurora',
    cardClass: 'bg-gradient-to-b from-[#231942] via-[#19162B] to-[#13141A] border-[#7C3AED]/45',
    bannerFallback: 'from-[#6D5DF6] via-[#7C3AED] to-[#3B82F6]',
    accentClass: 'text-[#C4B5FD]',
  },
  cobalt_midnight: {
    label: 'Cobalt Midnight',
    cardClass: 'bg-gradient-to-b from-[#13203C] via-[#141A29] to-[#11131A] border-[#3B82F6]/45',
    bannerFallback: 'from-[#2563EB] via-[#1D4ED8] to-[#0F172A]',
    accentClass: 'text-[#93C5FD]',
  },
  amethyst_velvet: {
    label: 'Amethyst Velvet',
    cardClass: 'bg-gradient-to-b from-[#2B1538] via-[#1D1426] to-[#141219] border-[#A855F7]/40',
    bannerFallback: 'from-[#9333EA] via-[#6D28D9] to-[#1E1B4B]',
    accentClass: 'text-[#E9D5FF]',
  },
  sapphire_slate: {
    label: 'Sapphire Slate',
    cardClass: 'bg-gradient-to-b from-[#172536] via-[#161D28] to-[#12151C] border-[#06B6D4]/45',
    bannerFallback: 'from-[#06B6D4] via-[#3B82F6] to-[#1E293B]',
    accentClass: 'text-[#67E8F9]',
  },
};

export const AVATAR_DECORATIONS: Record<
  AvatarDecorationId,
  { label: string; description: string }
> = {
  none: { label: 'None', description: 'Clean standard frame' },
  nexora_halo: { label: 'Nexora Halo', description: 'Dual violet-blue orbital arc' },
  orbital_ring: { label: 'Orbital Ring', description: 'Precision sapphire satellite ring' },
  prism_frame: { label: 'Prism Frame', description: 'Faceted obsidian diamond crest' },
  cobalt_crest: { label: 'Cobalt Crest', description: 'Segmented dual-tone shield ring' },
  cyan_pulse_frame: { label: 'Cyan Pulse (Anim)', description: 'Animated cyan-purple flux ring' },
  aurora_crown_frame: { label: 'Aurora Crown (Anim)', description: 'Animated prism crown ring' },
};

export const NAME_EFFECTS: Record<NameEffectId, { label: string; className: string }> = {
  none: { label: 'Standard White', className: 'text-white' },
  violet_shimmer: { label: 'Violet Shimmer', className: 'nexora-name-violet_shimmer' },
  cyan_neon: { label: 'Cyan Pulse', className: 'nexora-name-cyan_neon' },
  cobalt_wave: { label: 'Cobalt Wave', className: 'nexora-name-cobalt_wave' },
  aurora_prism: { label: 'Aurora Prism', className: 'nexora-name-aurora_prism' },
};

export const CHAT_THEMES: Record<
  ChatThemeId,
  { label: string; bgClass: string; bubbleSelfClass: string; previewHex: string }
> = {
  obsidian: {
    label: 'Obsidian Default',
    bgClass: 'bg-[#18191D]',
    bubbleSelfClass: 'bg-[#6D5DF6]/15 border-[#6D5DF6]/25',
    previewHex: '#18191D',
  },
  violet_glow: {
    label: 'Violet Nebula',
    bgClass: 'bg-gradient-to-b from-[#1E1733] via-[#171624] to-[#131419]',
    bubbleSelfClass: 'bg-[#7C3AED]/20 border-[#7C3AED]/30',
    previewHex: '#4C1D95',
  },
  cobalt_grid: {
    label: 'Cobalt Horizon',
    bgClass: 'bg-gradient-to-b from-[#111E36] via-[#131926] to-[#11131A]',
    bubbleSelfClass: 'bg-[#2563EB]/20 border-[#3B82F6]/30',
    previewHex: '#1E3A8A',
  },
  cyber_teal: {
    label: 'Cyan Matrix',
    bgClass: 'bg-gradient-to-b from-[#0E242E] via-[#131B24] to-[#111419]',
    bubbleSelfClass: 'bg-[#06B6D4]/15 border-[#22D3EE]/30',
    previewHex: '#155E75',
  },
  midnight_rose: {
    label: 'Midnight Plum',
    bgClass: 'bg-gradient-to-b from-[#2A152E] via-[#1B1422] to-[#131218]',
    bubbleSelfClass: 'bg-[#C026D3]/15 border-[#E879F9]/25',
    previewHex: '#701A75',
  },
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return API_BASE ? `${API_BASE}${path}` : path;
}

export function resolveApkDownloadUrl(): string {
  return resolveApiUrl('/api/apk/download');
}

export function resolveWsUrl(pathWithQuery: string): string {
  if (API_BASE) {
    const wsBase = API_BASE.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
    return `${wsBase}${pathWithQuery}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${pathWithQuery}`;
}

let inMemoryToken: string | null = null;

export function getStoredToken(): string | null {
  return inMemoryToken;
}

export function setStoredToken(token: string | null): void {
  inMemoryToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 20000);

  let res: Response;
  try {
    res = await fetch(resolveApiUrl(path), {
      ...options,
      method,
      headers,
      credentials: 'include',
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    window.clearTimeout(timeoutId);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Request timed out while waiting for the server. Please try again.', 408);
    }
    throw new ApiError('Unable to reach the NEXORA CHAT server. Check your connection and try again.', 0);
  }
  window.clearTimeout(timeoutId);

  const rawText = await res.text().catch(() => '');
  let data: ({ error?: string } & Partial<T>) | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as { error?: string } & Partial<T>;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    if (data?.error) throw new ApiError(data.error, res.status);
    if (res.status === 405) throw new ApiError(`API route rejected ${method} ${path} (HTTP 405).`, 405);
    if (res.status === 404) throw new ApiError(`API endpoint not found (${path}).`, 404);
    throw new ApiError(`Request failed (${res.status})`, res.status);
  }

  return (data ?? {}) as T;
}

const request = apiRequest;

export function readFileAsDataUrl(file: File, maxMb = 12): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a PNG, JPG, WEBP, or GIF image.'));
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      reject(new Error(`Image file must be smaller than ${maxMb} MB.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function readAnyFileAsDataUrl(file: File, maxMb = 12): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxMb * 1024 * 1024) {
      reject(new Error(`File exceeds ${maxMb} MB limit.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode audio blob.'));
    reader.readAsDataURL(blob);
  });
}

export const api = {
  // Auth & 2FA & Security
  register(payload: { username: string; email: string; password: string; avatarUrl?: string }): Promise<{ token: string; user: PublicUser }> {
    return request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
  },
  login(payload: { identifier: string; password: string }): Promise<{
    token?: string;
    user?: PublicUser;
    requiresTwoFactor?: boolean;
    challengeToken?: string;
    username?: string;
  }> {
    return request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
  },
  verifyLoginTwoFactor(payload: { challengeToken: string; code: string }): Promise<{ token: string; user: PublicUser }> {
    return request('/api/auth/2fa/verify-login', { method: 'POST', body: JSON.stringify(payload) });
  },
  firebaseSession(payload: { idToken: string; username?: string; avatarUrl?: string }): Promise<{ token: string; user: PublicUser }> {
    return request('/api/auth/firebase', { method: 'POST', body: JSON.stringify(payload) });
  },
  logout(): Promise<{ ok: boolean }> {
    return request('/api/auth/logout', { method: 'POST' });
  },
  getSecurityOverview(): Promise<{
    twoFactorEnabled: boolean;
    backupCodesRemaining: number;
    sessions: Array<UserSessionRecord & { isCurrent?: boolean }>;
    loginHistory: LoginHistoryRecord[];
  }> {
    return request('/api/security/overview');
  },
  setupTwoFactor(): Promise<{ secret: string; otpauthUri: string }> {
    return request('/api/security/2fa/setup', { method: 'POST' });
  },
  enableTwoFactor(code: string): Promise<{ enabled: boolean; backupCodes: string[]; user: PublicUser }> {
    return request('/api/security/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) });
  },
  disableTwoFactor(code: string): Promise<{ enabled: boolean; user: PublicUser }> {
    return request('/api/security/2fa/disable', { method: 'POST', body: JSON.stringify({ code }) });
  },
  revokeSession(sessionId: string): Promise<{ revoked: boolean }> {
    return request(`/api/security/sessions/${sessionId}`, { method: 'DELETE' });
  },

  // Workspace & Uploads & Profile
  getWorkspace(): Promise<WorkspaceSnapshot> {
    return request('/api/workspace');
  },
  uploadImage(
    dataUrl: string,
    purpose: 'chat' | 'avatar' | 'banner' | 'server_icon' | 'audio' | 'file' | 'support' | 'story' | 'store' | 'capsule' = 'chat'
  ): Promise<{ url: string; mimeType?: string; sizeBytes?: number; kind?: 'image' | 'audio' | 'file' | 'video' }> {
    return request('/api/uploads', { method: 'POST', body: JSON.stringify({ dataUrl, purpose }) });
  },
  updateProfile(payload: {
    username?: string;
    bio?: string;
    customStatusEmoji?: string | null;
    customStatusText?: string | null;
    avatarUrl?: string;
    bannerUrl?: string | null;
    profileBgUrl?: string | null;
    profileMusicUrl?: string | null;
    profileTheme?: ProfileThemeId;
    avatarDecoration?: AvatarDecorationId;
    nameEffect?: NameEffectId;
    statusPreference?: PresenceStatus;
  }): Promise<{ user: PublicUser }> {
    return request('/api/profile', { method: 'PATCH', body: JSON.stringify(payload) });
  },
  updatePrivacySettings(payload: Partial<PrivacySettings>): Promise<{ privacySettings: PrivacySettings; user: PublicUser }> {
    return request('/api/profile/privacy', { method: 'PATCH', body: JSON.stringify(payload) });
  },
  updateExtendedProfile(payload: {
    chatTheme?: ChatThemeId;
    activityStatus?: { type: ActivityStatusRecord['type']; label: string } | null;
    socialLinks?: SocialLinks;
    favoriteGames?: string[];
  }): Promise<{ user: PublicUser }> {
    return request('/api/profile/extended', { method: 'PATCH', body: JSON.stringify(payload) });
  },
  updateNotificationPrefs(payload: {
    dnd?: boolean;
    soundEnabled?: boolean;
    browserPushEnabled?: boolean;
    toggleMuteTargetId?: string;
  }): Promise<{ notificationPrefs: NotificationPrefs }> {
    return request('/api/notifications/preferences', { method: 'PATCH', body: JSON.stringify(payload) });
  },

  // Calls & WebRTC
  getCallConfig(): Promise<{ iceServers: RTCIceServer[]; turnConfigured: boolean }> {
    return request('/api/calls/config');
  },
  getCallHistory(): Promise<{ history: CallHistoryRecord[] }> {
    return request('/api/calls/history');
  },
  startCallLog(payload: { callId: string; scope: 'dm' | 'group_dm' | 'voice_channel'; targetId: string; mediaMode: 'audio' | 'video' }): Promise<{ call: CallHistoryRecord }> {
    return request('/api/calls/start', { method: 'POST', body: JSON.stringify(payload) });
  },
  endCallLog(callId: string): Promise<{ ok: boolean }> {
    return request(`/api/calls/${callId}/end`, { method: 'POST' });
  },

  // Group DMs
  createGroupDm(payload: { name?: string; participantIds: string[] }): Promise<{ group: GroupDmRecord; users: PublicUser[] }> {
    return request('/api/group-dms', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateGroupDm(groupId: string, payload: { name?: string; addUserId?: string; removeUserId?: string }): Promise<{ group: GroupDmRecord; users: PublicUser[] }> {
    return request(`/api/group-dms/${groupId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  leaveGroupDm(groupId: string): Promise<{ left: boolean; groupId: string }> {
    return request(`/api/group-dms/${groupId}/leave`, { method: 'POST' });
  },

  // Bookmarks, Scheduled Messages, Blocks & Reports
  getBookmarks(): Promise<{ bookmarks: BookmarkRecord[] }> {
    return request('/api/bookmarks');
  },
  addBookmark(messageId: string): Promise<{ bookmark: BookmarkRecord }> {
    return request('/api/bookmarks', { method: 'POST', body: JSON.stringify({ messageId }) });
  },
  removeBookmark(idOrMsgId: string): Promise<{ deleted: boolean }> {
    return request(`/api/bookmarks/${idOrMsgId}`, { method: 'DELETE' });
  },
  getScheduledMessages(): Promise<{ scheduledMessages: ScheduledMessageRecord[] }> {
    return request('/api/scheduled-messages');
  },
  scheduleMessage(payload: { targetType: 'channel' | 'dm' | 'group_dm'; targetId: string; content: string; deliverAt: string }): Promise<{ scheduledMessage: ScheduledMessageRecord }> {
    return request('/api/scheduled-messages', { method: 'POST', body: JSON.stringify(payload) });
  },
  cancelScheduledMessage(id: string): Promise<{ cancelled: boolean }> {
    return request(`/api/scheduled-messages/${id}`, { method: 'DELETE' });
  },
  blockUser(targetUserId: string): Promise<{ blockedUserIds: string[] }> {
    return request('/api/blocks', { method: 'POST', body: JSON.stringify({ targetUserId }) });
  },
  unblockUser(targetUserId: string): Promise<{ blockedUserIds: string[] }> {
    return request(`/api/blocks/${targetUserId}`, { method: 'DELETE' });
  },
  submitReport(payload: { targetType: 'user' | 'message' | 'server'; targetId: string; targetLabel: string; reason: string }): Promise<{ report: UserReportRecord }> {
    return request('/api/reports', { method: 'POST', body: JSON.stringify(payload) });
  },

  // Store & bKash & Wallet & Refunds
  getStoreCatalog(): Promise<StoreOverview> {
    return request('/api/store/catalog');
  },
  claimFreeStoreItem(productId: string): Promise<{ user: PublicUser; product: StoreProductRecord }> {
    return request('/api/store/claim-free', { method: 'POST', body: JSON.stringify({ productId }) });
  },
  equipStoreItem(productId: string): Promise<{ user: PublicUser }> {
    return request('/api/store/equip', { method: 'POST', body: JSON.stringify({ productId }) });
  },
  unequipStoreItem(payload: { slot?: string; productId?: string }): Promise<{ user: PublicUser }> {
    return request('/api/store/unequip', { method: 'POST', body: JSON.stringify(payload) });
  },
  createCheckoutSession(sku: StoreSku): Promise<{ checkoutUrl: string; sessionId: string }> {
    return request('/api/store/checkout', { method: 'POST', body: JSON.stringify({ sku }) });
  },
  verifyCheckoutSession(sessionId: string): Promise<{ user: PublicUser; purchase: PurchaseRecord }> {
    return request('/api/store/verify-session', { method: 'POST', body: JSON.stringify({ sessionId }) });
  },
  submitBkashOrder(payload: {
    itemType: BkashPaymentOrder['itemType'];
    itemId: string;
    senderNumber: string;
    trxId: string;
    notes?: string;
  }): Promise<{ order: BkashPaymentOrder }> {
    return request('/api/payments/bkash/orders', { method: 'POST', body: JSON.stringify(payload) });
  },
  getWallet(): Promise<{
    bkashNumber: string;
    balanceBdt: number;
    totalCreditedBdt: number;
    totalSpentBdt: number;
    deposits: BalanceDepositRequest[];
    orders: BkashPaymentOrder[];
    transactions: WalletTransaction[];
    refunds: RefundRequestRecord[];
    nitroTier: string;
    nitroExpiresAt: string | null;
    boostCredits: number;
    storeCreditOnlyNotice: string;
  }> {
    return request('/api/wallet');
  },
  submitBalanceDeposit(payload: {
    amountBdt: number;
    senderNumber: string;
    trxId: string;
    notes?: string;
  }): Promise<{ deposit: BalanceDepositRequest }> {
    return request('/api/wallet/deposits', { method: 'POST', body: JSON.stringify(payload) });
  },
  purchaseWithBalance(productId: string): Promise<{
    user: PublicUser;
    wallet: WalletSummary;
    product: StoreProductRecord;
  }> {
    return request('/api/store/purchase-with-balance', { method: 'POST', body: JSON.stringify({ productId }) });
  },
  submitRefundRequest(payload: { orderId: string; reason: string }): Promise<{ refund: RefundRequestRecord }> {
    return request('/api/wallet/refunds', { method: 'POST', body: JSON.stringify(payload) });
  },

  // Support Center
  getSupportTickets(): Promise<{ tickets: SupportTicketRecord[] }> {
    return request('/api/support/tickets');
  },
  createSupportTicket(payload: {
    subject: string;
    category: SupportTicketRecord['category'];
    priority: SupportTicketRecord['priority'];
    message: string;
    attachmentUrl?: string | null;
  }): Promise<{ ticket: SupportTicketRecord }> {
    return request('/api/support/tickets', { method: 'POST', body: JSON.stringify(payload) });
  },
  replySupportTicket(ticketId: string, payload: { content: string; attachmentUrl?: string | null }): Promise<{ ticket: SupportTicketRecord }> {
    return request(`/api/support/tickets/${ticketId}/messages`, { method: 'POST', body: JSON.stringify(payload) });
  },
  updateSupportTicketStatus(ticketId: string, status: SupportTicketRecord['status']): Promise<{ ticket: SupportTicketRecord }> {
    return request(`/api/support/tickets/${ticketId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  },

  // XP, Events, Giveaways, Marketplace, AI
  getLeaderboard(serverId?: string): Promise<{ leaderboard: Array<{ rank: number; user: PublicUser }> }> {
    return request(`/api/xp/leaderboard${serverId ? `?serverId=${encodeURIComponent(serverId)}` : ''}`);
  },
  claimDailyXp(): Promise<{ user: PublicUser; xpGranted: number; leveledUp: boolean; newLevel: number }> {
    return request('/api/xp/daily', { method: 'POST' });
  },
  claimWeeklyXp(): Promise<{ user: PublicUser; xpGranted: number; leveledUp: boolean; newLevel: number }> {
    return request('/api/xp/weekly', { method: 'POST' });
  },
  getEvents(): Promise<{ events: CommunityEventRecord[] }> {
    return request('/api/community/events');
  },
  createEvent(payload: { serverId?: string | null; title: string; category: CommunityEventRecord['category']; description: string; startsAt: string; badgeAwarded?: string }): Promise<{ event: CommunityEventRecord }> {
    return request('/api/community/events', { method: 'POST', body: JSON.stringify(payload) });
  },
  toggleEventRsvp(eventId: string): Promise<{ event: CommunityEventRecord }> {
    return request(`/api/community/events/${eventId}/rsvp`, { method: 'POST' });
  },
  recordEventWinner(eventId: string, winnerUserId: string): Promise<{ event: CommunityEventRecord }> {
    return request(`/api/community/events/${eventId}/winner`, { method: 'POST', body: JSON.stringify({ winnerUserId }) });
  },
  getGiveaways(): Promise<{ giveaways: GiveawayRecord[] }> {
    return request('/api/community/giveaways');
  },
  createGiveaway(payload: { serverId?: string | null; title: string; prize: string; description: string; endsAt: string; winnerCount?: number }): Promise<{ giveaway: GiveawayRecord }> {
    return request('/api/community/giveaways', { method: 'POST', body: JSON.stringify(payload) });
  },
  enterGiveaway(giveawayId: string): Promise<{ giveaway: GiveawayRecord }> {
    return request(`/api/community/giveaways/${giveawayId}/enter`, { method: 'POST' });
  },
  drawGiveaway(giveawayId: string): Promise<{ giveaway: GiveawayRecord }> {
    return request(`/api/community/giveaways/${giveawayId}/draw`, { method: 'POST' });
  },
  getMarketplace(): Promise<{ items: MarketplaceItemRecord[]; payoutsEnabled: boolean; payoutNotice: string }> {
    return request('/api/marketplace');
  },
  submitMarketplaceItem(payload: { title: string; description: string; category: StoreCategoryId; priceBdt: number; previewUrl?: string | null; previewCss?: string }): Promise<{ item: MarketplaceItemRecord }> {
    return request('/api/marketplace', { method: 'POST', body: JSON.stringify(payload) });
  },
  reportMarketplaceCopyright(itemId: string, reason: string): Promise<{ ok: boolean }> {
    return request(`/api/marketplace/${itemId}/report`, { method: 'POST', body: JSON.stringify({ reason }) });
  },
  getAiStatus(): Promise<{ available: boolean; model: string | null }> {
    return request('/api/ai/status');
  },
  askAiAssistant(payload: { task: 'chat' | 'server_setup' | 'rules_faq' | 'support_help'; prompt: string; serverName?: string; channelName?: string }): Promise<{ answer: string }> {
    return request('/api/ai/assist', { method: 'POST', body: JSON.stringify(payload) });
  },
  translateMessage(text: string, targetLanguage: string): Promise<{ translatedText: string; targetLanguage: string }> {
    return request('/api/ai/translate', { method: 'POST', body: JSON.stringify({ text, targetLanguage }) });
  },

  // Owner Governance & Admin Consoles
  getOwnerStatus(): Promise<OwnerStatusInfo> {
    return request('/api/owner/status');
  },
  claimFirstOwner(passcode: string): Promise<{ user: PublicUser }> {
    return request('/api/owner/claim', { method: 'POST', body: JSON.stringify({ passcode }) });
  },
  elevateToOwner(passcode: string): Promise<{ user: PublicUser }> {
    return request('/api/owner/elevate', { method: 'POST', body: JSON.stringify({ passcode }) });
  },
  getOwnerServers(filters?: { visibility?: 'all' | ServerVisibility; status?: 'all' | ServerStatus; q?: string }): Promise<{ servers: OwnerServerSummary[] }> {
    const params = new URLSearchParams();
    if (filters?.visibility && filters.visibility !== 'all') params.set('visibility', filters.visibility);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return request(`/api/owner/servers${qs ? `?${qs}` : ''}`);
  },
  updateOwnerServer(serverId: string, payload: { status?: ServerStatus; visibility?: ServerVisibility; verifiedBadge?: boolean }): Promise<{ server: OwnerServerSummary }> {
    return request(`/api/owner/servers/${serverId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  getOwnerUsers(): Promise<{ users: PublicUser[] }> {
    return request('/api/owner/users');
  },
  updateUserPlatformRole(userId: string, platformRole: PlatformRole): Promise<{ user: PublicUser }> {
    return request(`/api/owner/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ platformRole }) });
  },
  moderatePlatformUser(userId: string, action: 'ban' | 'unban' | 'suspend' | 'unsuspend', reason?: string): Promise<{ user: PublicUser }> {
    return request(`/api/owner/users/${userId}/ban`, { method: 'POST', body: JSON.stringify({ action, reason }) });
  },
  getAuditLogs(filters?: { action?: string; q?: string }): Promise<{ logs: AuditLogRecord[] }> {
    const params = new URLSearchParams();
    if (filters?.action) params.set('action', filters.action);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return request(`/api/owner/audit-logs${qs ? `?${qs}` : ''}`);
  },
  getOwnerPayments(): Promise<{ orders: BkashPaymentOrder[]; refunds: RefundRequestRecord[] }> {
    return request('/api/owner/payments');
  },
  approveBkashOrder(orderId: string): Promise<{ order: BkashPaymentOrder }> {
    return request(`/api/owner/payments/${orderId}/approve`, { method: 'POST' });
  },
  rejectBkashOrder(orderId: string, reason: string): Promise<{ order: BkashPaymentOrder }> {
    return request(`/api/owner/payments/${orderId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
  },
  resolveRefundRequest(refundId: string, status: 'APPROVED' | 'REJECTED', adminNote?: string): Promise<{ refund: RefundRequestRecord }> {
    return request(`/api/owner/refunds/${refundId}`, { method: 'PATCH', body: JSON.stringify({ status, adminNote }) });
  },
  getOwnerSupportTickets(): Promise<{ tickets: SupportTicketRecord[] }> {
    return request('/api/owner/support/tickets');
  },
  getOwnerSecurity(): Promise<{
    analytics: Record<string, number>;
    securityLogs: SecurityLogRecord[];
    loginHistory: LoginHistoryRecord[];
    reports: UserReportRecord[];
  }> {
    return request('/api/owner/security');
  },
  resolveUserReport(reportId: string, status: 'RESOLVED' | 'DISMISSED'): Promise<{ report: UserReportRecord }> {
    return request(`/api/owner/reports/${reportId}`, { method: 'POST', body: JSON.stringify({ status }) });
  },
  createStoreProduct(payload: {
    title: string;
    description: string;
    category: StoreCategoryId;
    priceBdt: number;
    isFree?: boolean;
    isLimited?: boolean;
    limitedUntil?: string | null;
    stock?: number | null;
    animated?: boolean;
    rarity?: DecorationRarity;
    collection?: string;
    imageUrl?: string | null;
    primary?: string;
    secondary?: string;
    accent?: string;
    motif?: string;
    season?: string;
  }): Promise<{ product: StoreProductRecord }> {
    return request('/api/owner/store/items', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateStoreProduct(
    itemId: string,
    payload: {
      priceBdt?: number;
      isFree?: boolean;
      active?: boolean;
      stock?: number | null;
      title?: string;
      description?: string;
      rarity?: DecorationRarity;
      collection?: string;
      category?: StoreCategoryId;
      isLimited?: boolean;
      limitedUntil?: string | null;
      animated?: boolean;
      imageUrl?: string | null;
    }
  ): Promise<{ product: StoreProductRecord }> {
    return request(`/api/owner/store/items/${itemId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  deleteStoreProduct(itemId: string): Promise<{ deleted: boolean; id: string }> {
    return request(`/api/owner/store/items/${itemId}`, { method: 'DELETE' });
  },
  reviewMarketplaceItem(itemId: string, status: 'APPROVED' | 'REJECTED', rejectReason?: string): Promise<{ item: MarketplaceItemRecord }> {
    return request(`/api/owner/marketplace/${itemId}`, { method: 'PATCH', body: JSON.stringify({ status, rejectReason }) });
  },

  // Servers, Studio, Channels, Roles, Boosts, Backup
  getPublicServers(): Promise<{ servers: OwnerServerSummary[] }> {
    return request('/api/servers/public');
  },
  joinPublicServer(serverId: string): Promise<{ server: ServerRecord; channels: ChannelRecord[]; members: PublicUser[] }> {
    return request(`/api/servers/${serverId}/join-public`, { method: 'POST' });
  },
  joinServerBySlug(slug: string): Promise<{ server: ServerRecord; channels: ChannelRecord[]; members: PublicUser[] }> {
    return request(`/api/servers/slug/${encodeURIComponent(slug)}/join`, { method: 'POST' });
  },
  createServer(payload: {
    name: string;
    iconUrl?: string | null;
    iconColor?: string;
    visibility?: ServerVisibility;
    category?: ServerCategory;
    description?: string;
    template?: 'community' | 'blank';
  }): Promise<{ server: ServerRecord; channels: ChannelRecord[]; categories?: ChannelCategoryRecord[]; roles?: ServerRoleRecord[] }> {
    return request('/api/servers', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateServer(
    serverId: string,
    payload: {
      name?: string;
      iconUrl?: string | null;
      bannerUrl?: string | null;
      iconColor?: string;
      themeAccent?: string;
      slug?: string | null;
      category?: ServerCategory;
      description?: string;
      welcomeMessage?: string;
      rules?: string[];
      requireRulesAcceptance?: boolean;
      autoModKeywords?: string[];
      visibility?: ServerVisibility;
      regenerateInvite?: boolean;
    }
  ): Promise<{ server: ServerRecord }> {
    return request(`/api/servers/${serverId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  deleteServer(serverId: string): Promise<{ deleted: boolean; serverId: string }> {
    return request(`/api/servers/${serverId}`, { method: 'DELETE' });
  },

  // Password Reset (Real 2FA / Owner One-Time Token)
  requestPasswordReset(identifier: string): Promise<{
    ok: boolean;
    username: string;
    nexoraId: string;
    method: '2fa' | 'owner_token';
    message: string;
  }> {
    return request('/api/auth/password-reset/request', { method: 'POST', body: JSON.stringify({ identifier }) });
  },
  confirmPasswordReset(payload: { identifier: string; resetCode: string; newPassword: string }): Promise<{ ok: boolean; message: string }> {
    return request('/api/auth/password-reset/confirm', { method: 'POST', body: JSON.stringify(payload) });
  },
  issueOwnerResetToken(userId: string): Promise<{ token: string; expiresInMinutes: number; username: string }> {
    return request(`/api/owner/users/${userId}/reset-token`, { method: 'POST' });
  },

  // Notifications Inbox
  getNotifications(): Promise<{ notifications: NotificationRecord[] }> {
    return request('/api/notifications');
  },
  markNotificationRead(id: string): Promise<{ notification: NotificationRecord }> {
    return request(`/api/notifications/${id}/read`, { method: 'POST' });
  },
  markAllNotificationsRead(): Promise<{ ok: boolean }> {
    return request('/api/notifications/read-all', { method: 'POST' });
  },
  clearNotifications(): Promise<{ cleared: boolean }> {
    return request('/api/notifications', { method: 'DELETE' });
  },

  // Ranks Management & Owner Balance Controls
  getRanks(): Promise<{ ranks: RankDefinition[] }> {
    return request('/api/ranks');
  },
  createOwnerRank(payload: {
    name: string;
    icon: string;
    color: string;
    bgGradient?: string;
    priceBdt: number;
    durationDays?: number | null;
    purchasable: boolean;
    description?: string;
  }): Promise<{ rank: RankDefinition }> {
    return request('/api/owner/ranks', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateOwnerRank(rankId: string, payload: Partial<RankDefinition>): Promise<{ rank: RankDefinition }> {
    return request(`/api/owner/ranks/${rankId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  assignUserRank(userId: string, payload: { rankId: string; action: 'assign' | 'revoke'; durationDays?: number | null }): Promise<{ user: PublicUser }> {
    return request(`/api/owner/users/${userId}/ranks`, { method: 'POST', body: JSON.stringify(payload) });
  },
  getOwnerDeposits(): Promise<{ deposits: BalanceDepositRequest[] }> {
    return request('/api/owner/deposits');
  },
  approveBalanceDeposit(depositId: string): Promise<{ deposit: BalanceDepositRequest }> {
    return request(`/api/owner/deposits/${depositId}/approve`, { method: 'POST' });
  },
  rejectBalanceDeposit(depositId: string, reason: string): Promise<{ deposit: BalanceDepositRequest }> {
    return request(`/api/owner/deposits/${depositId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
  },
  adjustOwnerUserBalance(userId: string, payload: { action: 'add' | 'deduct'; amountBdt: number; reason: string }): Promise<{ balanceBdt: number; user: PublicUser }> {
    return request(`/api/owner/users/${userId}/balance`, { method: 'POST', body: JSON.stringify(payload) });
  },

  // Server Discovery, Custom Invites & Rules Verification
  discoverServers(filters?: { q?: string; category?: string }): Promise<{
    servers: Array<{
      id: string;
      name: string;
      iconUrl: string | null;
      bannerUrl: string | null;
      iconColor: string;
      slug: string | null;
      category: ServerCategory;
      description: string;
      ownerId: string;
      ownerUsername: string;
      memberCount: number;
      boostCount: number;
      boostLevel: number;
      verifiedBadge: boolean;
      requireRulesAcceptance: boolean;
      rulesCount: number;
      alreadyMember: boolean;
    }>;
  }> {
    const params = new URLSearchParams();
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    if (filters?.category && filters.category !== 'All') params.set('category', filters.category);
    const qs = params.toString();
    return request(`/api/servers/discover${qs ? `?${qs}` : ''}`);
  },
  getServerInvites(serverId: string): Promise<{ invites: ServerInviteRecord[] }> {
    return request(`/api/servers/${serverId}/invites`);
  },
  createServerInvite(serverId: string, payload: { maxUses?: number | null; expiresInHours?: number | null }): Promise<{ invite: ServerInviteRecord }> {
    return request(`/api/servers/${serverId}/invites`, { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteServerInvite(serverId: string, inviteId: string): Promise<{ deleted: boolean }> {
    return request(`/api/servers/${serverId}/invites/${inviteId}`, { method: 'DELETE' });
  },
  acceptServerRules(serverId: string): Promise<{ server: ServerRecord }> {
    return request(`/api/servers/${serverId}/accept-rules`, { method: 'POST' });
  },

  // Profile Stories (24h auto-expire, real viewers)
  getStories(): Promise<{ stories: PublicProfileStory[] }> {
    return request('/api/stories');
  },
  createStory(payload: { mediaUrl: string; mediaType: 'image' | 'video'; caption?: string }): Promise<{ story: PublicProfileStory }> {
    return request('/api/stories', { method: 'POST', body: JSON.stringify(payload) });
  },
  viewStory(storyId: string): Promise<{ story: PublicProfileStory }> {
    return request(`/api/stories/${storyId}/view`, { method: 'POST' });
  },
  deleteStory(storyId: string): Promise<{ deleted: boolean; storyId: string }> {
    return request(`/api/stories/${storyId}`, { method: 'DELETE' });
  },

  // APK Release & Owner Upload
  getLatestApk(): Promise<{ apkRelease: ApkReleaseRecord | null }> {
    return request('/api/apk/latest');
  },
  uploadOwnerApk(payload: { version: string; fileName: string; releaseNotes: string; dataBase64: string }): Promise<{ apkRelease: ApkReleaseRecord }> {
    return request('/api/owner/apk', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteOwnerApk(): Promise<{ deleted: boolean }> {
    return request('/api/owner/apk', { method: 'DELETE' });
  },

  // Emergency Alerts
  getEmergencyAlerts(): Promise<{ alerts: EmergencyAlertRecord[] }> {
    return request('/api/emergency-alerts');
  },
  getOwnerEmergencyAlerts(): Promise<{ alerts: EmergencyAlertRecord[] }> {
    return request('/api/owner/emergency-alerts');
  },
  broadcastEmergencyAlert(payload: {
    title: string;
    message: string;
    severity: EmergencyAlertRecord['severity'];
    targetUserIds?: string[] | null;
  }): Promise<{ alert: EmergencyAlertRecord }> {
    return request('/api/owner/emergency-alerts', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateOwnerEmergencyAlert(alertId: string, active: boolean): Promise<{ alert: EmergencyAlertRecord }> {
    return request(`/api/owner/emergency-alerts/${alertId}`, { method: 'PATCH', body: JSON.stringify({ active }) });
  },
  acknowledgeEmergencyAlert(alertId: string): Promise<{ alert: EmergencyAlertRecord }> {
    return request(`/api/emergency-alerts/${alertId}/ack`, { method: 'POST' });
  },
  dismissEmergencyAlert(alertId: string): Promise<{ alert: EmergencyAlertRecord }> {
    return request(`/api/emergency-alerts/${alertId}/dismiss`, { method: 'POST' });
  },

  // Custom Emojis & Stickers
  getCustomAssets(): Promise<{ customEmojis: CustomEmojiRecord[]; customStickers: CustomStickerRecord[] }> {
    return request('/api/custom-assets');
  },
  uploadCustomAsset(payload: { kind: 'emoji' | 'sticker'; name: string; dataUrl: string; serverId?: string | null }): Promise<{
    customEmojis: CustomEmojiRecord[];
    customStickers: CustomStickerRecord[];
  }> {
    return request('/api/custom-assets', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteCustomAsset(kind: 'emoji' | 'sticker', id: string): Promise<{ deleted: boolean }> {
    return request(`/api/custom-assets/${kind}/${id}`, { method: 'DELETE' });
  },

  // Authorized Global Search & Educational AI Tutor
  globalSearch(params: { q?: string; author?: string; scope?: string; from?: string; to?: string }): Promise<{
    messages: Array<MessageRecord & { authorUsername: string; authorAvatarUrl: string; contextLabel: string; serverId?: string }>;
    users: PublicUser[];
    servers: Array<{ id: string; name: string; iconUrl: string | null; iconColor: string; visibility: ServerVisibility; memberCount: number; isMember: boolean }>;
    cloudFiles?: Array<{ id: string; fileName: string; folderName: string; ownerUsername: string; url: string; sizeBytes: number }>;
    events?: CommunityEventRecord[];
  }> {
    const sp = new URLSearchParams();
    if (params.q?.trim()) sp.set('q', params.q.trim());
    if (params.author?.trim()) sp.set('author', params.author.trim());
    if (params.scope && params.scope !== 'all') sp.set('scope', params.scope);
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    return request(`/api/search?${sp.toString()}`);
  },
  getEduAiThreads(): Promise<{ threads: EduAiThreadRecord[] }> {
    return request('/api/edu-ai/threads');
  },
  createEduAiThread(payload: { subject: string; level: string; language: 'en' | 'bn'; title?: string }): Promise<{ thread: EduAiThreadRecord }> {
    return request('/api/edu-ai/threads', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteEduAiThread(threadId: string): Promise<{ deleted: boolean }> {
    return request(`/api/edu-ai/threads/${threadId}`, { method: 'DELETE' });
  },
  askEduAi(
    threadId: string,
    payload: { prompt: string; mode?: 'explain' | 'steps' | 'quiz'; subject?: string; level?: string; language?: 'en' | 'bn' }
  ): Promise<{ thread: EduAiThreadRecord; answer: EduAiMessage }> {
    return request(`/api/edu-ai/threads/${threadId}/ask`, { method: 'POST', body: JSON.stringify(payload) });
  },
  joinServer(inviteCode: string): Promise<{ server: ServerRecord; channels: ChannelRecord[]; categories?: ChannelCategoryRecord[]; roles?: ServerRoleRecord[]; members: PublicUser[]; alreadyMember?: boolean }> {
    return request('/api/servers/join', { method: 'POST', body: JSON.stringify({ inviteCode }) });
  },
  leaveServer(serverId: string): Promise<{ left: boolean; serverId: string }> {
    return request(`/api/servers/${serverId}/leave`, { method: 'POST' });
  },
  boostServer(serverId: string): Promise<{ server: ServerRecord; user: PublicUser }> {
    return request(`/api/servers/${serverId}/boost`, { method: 'POST' });
  },
  createCategory(serverId: string, name: string): Promise<{ category: ChannelCategoryRecord }> {
    return request(`/api/servers/${serverId}/categories`, { method: 'POST', body: JSON.stringify({ name }) });
  },
  createServerRole(serverId: string, payload: { name: string; color: string; permissions: ServerPermissionFlag[] }): Promise<{ role: ServerRoleRecord }> {
    return request(`/api/servers/${serverId}/roles`, { method: 'POST', body: JSON.stringify(payload) });
  },
  assignMemberRoles(serverId: string, userId: string, roleIds: string[]): Promise<{ server: ServerRecord }> {
    return request(`/api/servers/${serverId}/members/${userId}/roles`, { method: 'POST', body: JSON.stringify({ roleIds }) });
  },
  moderateServerMember(serverId: string, userId: string, action: 'kick' | 'timeout' | 'ban' | 'unban', minutes?: number): Promise<{ server: ServerRecord }> {
    return request(`/api/servers/${serverId}/members/${userId}/moderate`, { method: 'POST', body: JSON.stringify({ action, minutes }) });
  },
  createReactionRole(serverId: string, payload: { channelId: string; messageId: string; emoji: string; roleId: string }): Promise<{ reactionRole: ReactionRoleBinding }> {
    return request(`/api/servers/${serverId}/reaction-roles`, { method: 'POST', body: JSON.stringify(payload) });
  },
  getServerAnalytics(serverId: string): Promise<{ analytics: Record<string, number> }> {
    return request(`/api/servers/${serverId}/analytics`);
  },
  exportServerBackup(serverId: string): Promise<{ backup: unknown }> {
    return request(`/api/servers/${serverId}/backup`);
  },
  restoreServerBackup(serverId: string, backup: unknown): Promise<{ restored: boolean; server: ServerRecord }> {
    return request(`/api/servers/${serverId}/restore`, { method: 'POST', body: JSON.stringify({ backup }) });
  },
  createChannel(
    serverId: string,
    payload: { name: string; description: string; permission: ChannelPermission; type?: ChannelType; categoryId?: string | null; isTemporary?: boolean; ttlMinutes?: number }
  ): Promise<{ channel: ChannelRecord }> {
    return request(`/api/servers/${serverId}/channels`, { method: 'POST', body: JSON.stringify(payload) });
  },
  updateChannel(channelId: string, payload: { name?: string; description?: string; permission?: ChannelPermission; categoryId?: string | null }): Promise<{ channel: ChannelRecord }> {
    return request(`/api/channels/${channelId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  deleteChannel(channelId: string): Promise<{ deleted: boolean; channelId: string }> {
    return request(`/api/channels/${channelId}`, { method: 'DELETE' });
  },

  // Messages
  getMessages(targetType: 'channel' | 'dm' | 'group_dm', targetId: string): Promise<{ messages: MessageRecord[] }> {
    return request(`/api/messages/${targetType}/${targetId}`);
  },
  sendMessage(
    targetType: 'channel' | 'dm' | 'group_dm',
    targetId: string,
    payload: {
      content: string;
      imageUrl?: string | null;
      attachments?: MessageAttachment[];
      stickerUrl?: string | null;
      poll?: { question: string; options: string[]; multiSelect?: boolean } | null;
      replyToId?: string | null;
      clientNonce?: string;
    }
  ): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${targetType}/${targetId}`, { method: 'POST', body: JSON.stringify(payload) });
  },
  editMessage(messageId: string, content: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify({ content }) });
  },
  deleteMessage(messageId: string): Promise<{ deleted: boolean; messageId: string }> {
    return request(`/api/messages/${messageId}`, { method: 'DELETE' });
  },
  toggleReaction(messageId: string, emoji: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) });
  },
  togglePinMessage(messageId: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}/pin`, { method: 'POST' });
  },
  forwardMessage(messageId: string, targetType: 'channel' | 'dm' | 'group_dm', targetId: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}/forward`, { method: 'POST', body: JSON.stringify({ targetType, targetId }) });
  },
  votePoll(messageId: string, optionId: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}/poll-vote`, { method: 'POST', body: JSON.stringify({ optionId }) });
  },
  markRead(targetId: string): Promise<{ ok: boolean }> {
    return request(`/api/read/${targetId}`, { method: 'POST' });
  },

  // Friends & DMs
  sendFriendRequest(username: string): Promise<{ friendship: FriendshipRecord; targetUser: PublicUser; dmThread?: DmThreadRecord }> {
    return request('/api/friends/request', { method: 'POST', body: JSON.stringify({ username }) });
  },
  acceptFriendRequest(friendshipId: string): Promise<{ friendship: FriendshipRecord; dmThread: DmThreadRecord }> {
    return request(`/api/friends/${friendshipId}/accept`, { method: 'POST' });
  },
  rejectFriendRequest(friendshipId: string): Promise<{ removed: boolean }> {
    return request(`/api/friends/${friendshipId}/reject`, { method: 'POST' });
  },
  removeFriend(friendUserId: string): Promise<{ removed: boolean }> {
    return request(`/api/friends/${friendUserId}`, { method: 'DELETE' });
  },
  openDm(targetUserId: string): Promise<{ thread: DmThreadRecord; targetUser: PublicUser }> {
    return request('/api/dms/open', { method: 'POST', body: JSON.stringify({ targetUserId }) });
  },

  // NEXORA TOPUP (Free Fire Marketplace & Owner Console)
  getTopupCatalog(): Promise<{
    categories: Array<{
      id: TopupCategoryId;
      label: string;
      shortLabel: string;
      description: string;
      requiresUid: boolean;
    }>;
    packages: TopupPackageRecord[];
    bkashNumber: string;
    supplierReady: boolean;
    uidLookupReady: boolean;
  }> {
    return request('/api/topup/catalog');
  },
  checkTopupUid(uid: string): Promise<{
    uid: string;
    validFormat: boolean;
    verified: boolean;
    playerName: string | null;
    source: 'supplier_api' | 'format_only' | 'supplier_error';
    message?: string;
    error?: string;
  }> {
    return request('/api/topup/uid-check', { method: 'POST', body: JSON.stringify({ uid }) });
  },
  getTopupOrders(): Promise<{ orders: TopupOrderRecord[]; bkashNumber: string }> {
    return request('/api/topup/orders');
  },
  createTopupOrder(payload: {
    packageId: string;
    quantity?: number;
    playerUid?: string | null;
    confirmUid?: boolean;
    verifiedPlayerName?: string | null;
    uidVerificationSource?: string;
  }): Promise<{ order: TopupOrderRecord }> {
    return request('/api/topup/orders', { method: 'POST', body: JSON.stringify(payload) });
  },
  submitTopupBkash(
    orderId: string,
    payload: { senderNumber: string; trxId: string; notes?: string }
  ): Promise<{ order: TopupOrderRecord }> {
    return request(`/api/topup/orders/${orderId}/submit-bkash`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getOwnerTopupOverview(): Promise<{
    categories: Array<{
      id: TopupCategoryId;
      label: string;
      shortLabel: string;
      description: string;
      requiresUid: boolean;
    }>;
    packages: TopupPackageRecord[];
    orders: TopupOrderRecord[];
    logs: TopupPaymentVerificationLog[];
    supplierConfig: TopupSupplierPublicConfig;
    stats: {
      totalPackages: number;
      activePackages: number;
      totalOrders: number;
      awaitingVerification: number;
      readyOrProcessing: number;
      completedOrders: number;
      failedOrRejected: number;
      confirmedRevenueBdt: number;
    };
  }> {
    return request('/api/owner/topup/overview');
  },
  createOwnerTopupPackage(payload: {
    category: TopupCategoryId;
    name: string;
    priceBdt: number;
    diamonds?: number | null;
    requiresUid?: boolean;
    allowQuantity?: boolean;
    maxQuantity?: number;
    badge?: string | null;
    description?: string;
    active?: boolean;
  }): Promise<{ package: TopupPackageRecord }> {
    return request('/api/owner/topup/packages', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateOwnerTopupPackage(
    packageId: string,
    payload: Partial<TopupPackageRecord>
  ): Promise<{ package: TopupPackageRecord }> {
    return request(`/api/owner/topup/packages/${packageId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  saveOwnerTopupSupplier(payload: {
    enabled: boolean;
    providerName: string;
    apiBaseUrl: string;
    uidLookupUrl: string;
    partnerId: string;
    autoSubmitOnApproval: boolean;
    apiKey?: string;
    clearApiKey?: boolean;
  }): Promise<{ supplierConfig: TopupSupplierPublicConfig }> {
    return request('/api/owner/topup/supplier', { method: 'PUT', body: JSON.stringify(payload) });
  },
  verifyOwnerTopupPayment(
    orderId: string,
    decision: 'approve' | 'reject',
    reason?: string
  ): Promise<{ order: TopupOrderRecord; dispatchMessage?: string | null }> {
    return request(`/api/owner/topup/orders/${orderId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    });
  },
  dispatchOwnerTopupOrder(orderId: string, retry = false): Promise<{ order: TopupOrderRecord }> {
    return request(`/api/owner/topup/orders/${orderId}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ retry }),
    });
  },
  updateOwnerTopupOrderStatus(
    orderId: string,
    payload: {
      status: Extract<TopupOrderStatus, 'COMPLETED' | 'FAILED' | 'REFUNDED'>;
      note?: string;
      supplierOrderRef?: string;
      voucherCode?: string;
    }
  ): Promise<{ order: TopupOrderRecord }> {
    return request(`/api/owner/topup/orders/${orderId}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  exportOwnerTopupOrders(): Promise<{ csv: string; filename: string }> {
    return request('/api/owner/topup/export');
  },

  // PHASE 1 — NEXORA UNIVERSE
  getUniversePlanets(): Promise<{
    planets: UniversePlanetSummary[];
    themes: Array<{ id: string; name: string; coreGradient: string; glowColor: string; ringColor: string; backdropClass: string }>;
    icons: string[];
    orbitStyles: Array<{ id: PlanetOrbitStyle; label: string }>;
  }> {
    return request('/api/universe/planets');
  },
  createUniversePlanet(payload: {
    name: string;
    description?: string;
    visibility: ServerVisibility;
    planetTheme?: string;
    planetIcon?: string;
    planetOrbitStyle?: PlanetOrbitStyle;
  }): Promise<{ planet: UniversePlanetSummary; server: ServerRecord; channels: ChannelRecord[] }> {
    return request('/api/universe/planets', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateUniversePlanet(
    serverId: string,
    payload: {
      name?: string;
      description?: string;
      visibility?: ServerVisibility;
      planetTheme?: string;
      planetIcon?: string;
      planetBackdrop?: string;
      planetOrbitStyle?: PlanetOrbitStyle;
      planetModeratorIds?: string[];
    }
  ): Promise<{ planet: UniversePlanetSummary }> {
    return request(`/api/universe/planets/${serverId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  joinUniversePlanet(
    serverId: string,
    inviteCode?: string
  ): Promise<{
    alreadyMember?: boolean;
    server: ServerRecord;
    channels: ChannelRecord[];
    categories?: ChannelCategoryRecord[];
    roles?: ServerRoleRecord[];
    planet: UniversePlanetSummary;
  }> {
    return request(`/api/universe/planets/${serverId}/join`, {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    });
  },
  joinUniverseByCode(inviteCode: string): Promise<{
    server: ServerRecord;
    channels: ChannelRecord[];
    planet: UniversePlanetSummary;
  }> {
    return request('/api/universe/join-by-code', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    });
  },

  // PHASE 2 — FRIEND CONSTELLATION
  getConstellation(): Promise<ConstellationSnapshot> {
    return request('/api/constellation');
  },
  updateConstellationPrefs(payload: Partial<ConstellationPrefs>): Promise<{ prefs: ConstellationPrefs }> {
    return request('/api/constellation/preferences', { method: 'PUT', body: JSON.stringify(payload) });
  },

  // PHASE 3 — MEMORY CAPSULE
  getMemoryCapsules(): Promise<{ capsules: PublicMemoryCapsule[] }> {
    return request('/api/capsules');
  },
  createMemoryCapsule(payload: {
    title: string;
    description?: string;
    content?: string;
    attachments?: Array<{ url: string; name: string; mimeType: string; sizeBytes: number }>;
    visibility: MemoryCapsuleVisibility;
    recipientIds?: string[];
    unlockAt: string;
  }): Promise<{ capsule: PublicMemoryCapsule }> {
    return request('/api/capsules', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteMemoryCapsule(capsuleId: string): Promise<{ deleted: boolean; capsuleId: string }> {
    return request(`/api/capsules/${capsuleId}`, { method: 'DELETE' });
  },

  // PHASE 4 — DIGITAL TRADING CARDS
  getTradingCardsCatalog(): Promise<{
    cards: Array<TradingCardDefinition & { ownedCount: number; isAvailableNow: boolean }>;
    totalActiveCards: number;
    uniqueCollectedCount: number;
  }> {
    return request('/api/cards/catalog');
  },
  getMyTradingCardCollection(): Promise<{
    collection: PopulatedOwnedTradingCard[];
    featuredCardIds: string[];
    trades: CardTradeRecord[];
    history: CardTradeHistoryRecord[];
  }> {
    return request('/api/cards/collection');
  },
  getFriendTradableCards(friendId: string): Promise<{
    friend: PublicUser;
    cards: PopulatedOwnedTradingCard[];
  }> {
    return request(`/api/cards/friends/${friendId}`);
  },
  claimTradingCard(cardId: string): Promise<{ ownedCard: PopulatedOwnedTradingCard }> {
    return request(`/api/cards/${cardId}/claim`, { method: 'POST' });
  },
  setFeaturedTradingCards(cardIds: string[]): Promise<{ featuredCardIds: string[]; user: PublicUser }> {
    return request('/api/cards/featured', { method: 'PUT', body: JSON.stringify({ cardIds }) });
  },
  createCardTrade(payload: {
    recipientId: string;
    offeredUserCardIds: string[];
    requestedUserCardIds: string[];
    note?: string;
  }): Promise<{ trade: CardTradeRecord }> {
    return request('/api/cards/trades', { method: 'POST', body: JSON.stringify(payload) });
  },
  respondCardTrade(
    tradeId: string,
    action: 'confirm' | 'reject' | 'cancel'
  ): Promise<{ trade: CardTradeRecord; historyEntry?: CardTradeHistoryRecord }> {
    return request(`/api/cards/trades/${tradeId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },
  getOwnerTradingCards(): Promise<{
    cards: TradingCardDefinition[];
    totalMintedInstances: number;
    totalTradesCompleted: number;
  }> {
    return request('/api/owner/cards');
  },
  createOwnerTradingCard(payload: {
    title: string;
    subtitle?: string;
    description?: string;
    code?: string;
    category: TradingCardCategory;
    rarity: TradingCardRarity;
    glyph?: string;
    motif?: string;
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    maxSupply?: number | null;
    releaseStartsAt?: string | null;
    releaseEndsAt?: string | null;
    claimable?: boolean;
    tradable?: boolean;
    active?: boolean;
  }): Promise<{ card: TradingCardDefinition }> {
    return request('/api/owner/cards', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateOwnerTradingCard(
    cardId: string,
    payload: Partial<TradingCardDefinition>
  ): Promise<{ card: TradingCardDefinition }> {
    return request(`/api/owner/cards/${cardId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  distributeOwnerTradingCard(
    cardId: string,
    target: string
  ): Promise<{ granted: PopulatedOwnedTradingCard; targetUser: PublicUser }> {
    return request(`/api/owner/cards/${cardId}/distribute`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
  },
};

export type { MessagePoll, MemoryCapsuleAttachment };
