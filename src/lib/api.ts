import type {
  AuditLogRecord,
  AvatarDecorationId,
  ChannelPermission,
  ChannelRecord,
  DmThreadRecord,
  FriendshipRecord,
  MessageRecord,
  OwnerServerSummary,
  OwnerStatusInfo,
  PlatformRole,
  PresenceStatus,
  ProfileThemeId,
  PublicUser,
  PurchaseRecord,
  ServerRecord,
  ServerStatus,
  ServerVisibility,
  StoreOverview,
  StoreSku,
  WorkspaceSnapshot,
} from '../types';

export const BRAND_MARK_URL = '/src/assets/images/nexora_brand_mark_1796781626036.jpg';
export const AUTH_BACKDROP_URL = '/src/assets/images/nexora_auth_backdrop_1796781625971.jpg';

export const PRESET_AVATARS = [
  {
    url: '/src/assets/images/avatar_preset_indigo_1796781628004.jpg',
    label: 'Indigo Prism',
  },
  {
    url: '/src/assets/images/avatar_preset_cobalt_1796781626593.jpg',
    label: 'Cobalt Orbit',
  },
  {
    url: '/src/assets/images/avatar_preset_violet_1796781626933.jpg',
    label: 'Amethyst Crystal',
  },
];

export const SERVER_COLOR_PALETTE = [
  '#6D5DF6',
  '#3B82F6',
  '#7C3AED',
  '#2563EB',
  '#4F46E5',
  '#6366F1',
];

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
    cardClass: 'bg-gradient-to-b from-[#172536] via-[#161D28] to-[#12151C] border-[#0EA5E9]/40',
    bannerFallback: 'from-[#0284C7] via-[#4F46E5] to-[#1E293B]',
    accentClass: 'text-[#7DD3FC]',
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
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return API_BASE ? `${API_BASE}${path}` : path;
}

export function resolveWsUrl(pathWithQuery: string): string {
  if (API_BASE) {
    const wsBase = API_BASE.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
    return `${wsBase}${pathWithQuery}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${pathWithQuery}`;
}

// Held strictly in JS memory rather than browser storage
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

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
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
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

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
      throw new ApiError(
        'Request timed out while waiting for the server. Please try again.',
        408
      );
    }
    throw new ApiError(
      'Unable to reach the NEXORA CHAT server. Check your connection and try again.',
      0
    );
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
    if (data?.error) {
      throw new ApiError(data.error, res.status);
    }
    if (res.status === 405) {
      throw new ApiError(
        `API route rejected ${method} ${path} (HTTP 405). Ensure the Cloudflare Worker backend handles /api/* routes.`,
        405
      );
    }
    if (res.status === 404) {
      throw new ApiError(`API endpoint not found (${path}).`, 404);
    }
    throw new ApiError(`Request failed (${res.status})`, res.status);
  }

  return (data ?? {}) as T;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a PNG, JPG, WEBP, or GIF image.'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image file must be smaller than 5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const api = {
  register(payload: {
    username: string;
    email: string;
    password: string;
    avatarUrl?: string;
  }): Promise<{ token: string; user: PublicUser }> {
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { identifier: string; password: string }): Promise<{ token: string; user: PublicUser }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  firebaseSession(payload: {
    idToken: string;
    username?: string;
    avatarUrl?: string;
  }): Promise<{ token: string; user: PublicUser }> {
    return request('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request('/api/auth/logout', { method: 'POST' });
  },

  getWorkspace(): Promise<WorkspaceSnapshot> {
    return request('/api/workspace');
  },

  uploadImage(
    dataUrl: string,
    purpose: 'chat' | 'avatar' | 'banner' | 'server_icon' = 'chat'
  ): Promise<{ url: string }> {
    return request('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl, purpose }),
    });
  },

  updateProfile(payload: {
    username?: string;
    bio?: string;
    avatarUrl?: string;
    bannerUrl?: string | null;
    profileTheme?: ProfileThemeId;
    avatarDecoration?: AvatarDecorationId;
    statusPreference?: PresenceStatus;
  }): Promise<{ user: PublicUser }> {
    return request('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Premium Store
  getStoreCatalog(): Promise<StoreOverview> {
    return request('/api/store/catalog');
  },

  createCheckoutSession(sku: StoreSku): Promise<{ checkoutUrl: string; sessionId: string }> {
    return request('/api/store/checkout', {
      method: 'POST',
      body: JSON.stringify({ sku }),
    });
  },

  verifyCheckoutSession(
    sessionId: string
  ): Promise<{ user: PublicUser; purchase: PurchaseRecord }> {
    return request('/api/store/verify-session', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    });
  },

  // Owner Dashboard & RBAC
  getOwnerStatus(): Promise<OwnerStatusInfo> {
    return request('/api/owner/status');
  },

  claimFirstOwner(passcode: string): Promise<{ user: PublicUser }> {
    return request('/api/owner/claim', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  elevateToOwner(passcode: string): Promise<{ user: PublicUser }> {
    return request('/api/owner/elevate', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  getOwnerServers(filters?: {
    visibility?: 'all' | ServerVisibility;
    status?: 'all' | ServerStatus;
    q?: string;
  }): Promise<{ servers: OwnerServerSummary[] }> {
    const params = new URLSearchParams();
    if (filters?.visibility && filters.visibility !== 'all') {
      params.set('visibility', filters.visibility);
    }
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    if (filters?.q?.trim()) {
      params.set('q', filters.q.trim());
    }
    const qs = params.toString();
    return request(`/api/owner/servers${qs ? `?${qs}` : ''}`);
  },

  updateOwnerServer(
    serverId: string,
    payload: { status?: ServerStatus; visibility?: ServerVisibility; reason?: string }
  ): Promise<{ server: OwnerServerSummary }> {
    return request(`/api/owner/servers/${serverId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getOwnerUsers(): Promise<{ users: PublicUser[] }> {
    return request('/api/owner/users');
  },

  updateUserPlatformRole(
    userId: string,
    platformRole: PlatformRole
  ): Promise<{ user: PublicUser }> {
    return request(`/api/owner/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ platformRole }),
    });
  },

  getAuditLogs(filters?: { action?: string; q?: string }): Promise<{ logs: AuditLogRecord[] }> {
    const params = new URLSearchParams();
    if (filters?.action) params.set('action', filters.action);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return request(`/api/owner/audit-logs${qs ? `?${qs}` : ''}`);
  },

  getPublicServers(): Promise<{ servers: OwnerServerSummary[] }> {
    return request('/api/servers/public');
  },

  joinPublicServer(serverId: string): Promise<{
    server: ServerRecord;
    channels: ChannelRecord[];
    members: PublicUser[];
  }> {
    return request(`/api/servers/${serverId}/join-public`, { method: 'POST' });
  },

  createServer(payload: {
    name: string;
    iconUrl?: string | null;
    iconColor?: string;
    visibility?: ServerVisibility;
    template?: 'community' | 'blank';
  }): Promise<{ server: ServerRecord; channels: ChannelRecord[] }> {
    return request('/api/servers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateServer(
    serverId: string,
    payload: {
      name?: string;
      iconUrl?: string | null;
      iconColor?: string;
      visibility?: ServerVisibility;
      regenerateInvite?: boolean;
    }
  ): Promise<{ server: ServerRecord }> {
    return request(`/api/servers/${serverId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteServer(serverId: string): Promise<{ deleted: boolean; serverId: string }> {
    return request(`/api/servers/${serverId}`, { method: 'DELETE' });
  },

  joinServer(inviteCode: string): Promise<{
    server: ServerRecord;
    channels: ChannelRecord[];
    members: PublicUser[];
    alreadyMember?: boolean;
  }> {
    return request('/api/servers/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    });
  },

  leaveServer(serverId: string): Promise<{ left: boolean; serverId: string }> {
    return request(`/api/servers/${serverId}/leave`, { method: 'POST' });
  },

  createChannel(
    serverId: string,
    payload: { name: string; description: string; permission: ChannelPermission }
  ): Promise<{ channel: ChannelRecord }> {
    return request(`/api/servers/${serverId}/channels`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateChannel(
    channelId: string,
    payload: { name?: string; description?: string; permission?: ChannelPermission }
  ): Promise<{ channel: ChannelRecord }> {
    return request(`/api/channels/${channelId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteChannel(channelId: string): Promise<{ deleted: boolean; channelId: string }> {
    return request(`/api/channels/${channelId}`, { method: 'DELETE' });
  },

  getMessages(targetType: 'channel' | 'dm', targetId: string): Promise<{ messages: MessageRecord[] }> {
    return request(`/api/messages/${targetType}/${targetId}`);
  },

  sendMessage(
    targetType: 'channel' | 'dm',
    targetId: string,
    payload: {
      content: string;
      imageUrl?: string | null;
      replyToId?: string | null;
      clientNonce?: string;
    }
  ): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${targetType}/${targetId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  editMessage(messageId: string, content: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    });
  },

  deleteMessage(messageId: string): Promise<{ deleted: boolean; messageId: string }> {
    return request(`/api/messages/${messageId}`, { method: 'DELETE' });
  },

  toggleReaction(messageId: string, emoji: string): Promise<{ message: MessageRecord }> {
    return request(`/api/messages/${messageId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
  },

  markRead(targetId: string): Promise<{ ok: boolean }> {
    return request(`/api/read/${targetId}`, { method: 'POST' });
  },

  sendFriendRequest(username: string): Promise<{
    friendship: FriendshipRecord;
    targetUser: PublicUser;
    dmThread?: DmThreadRecord;
  }> {
    return request('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
  },

  acceptFriendRequest(friendshipId: string): Promise<{
    friendship: FriendshipRecord;
    dmThread: DmThreadRecord;
  }> {
    return request(`/api/friends/${friendshipId}/accept`, { method: 'POST' });
  },

  rejectFriendRequest(friendshipId: string): Promise<{ removed: boolean }> {
    return request(`/api/friends/${friendshipId}/reject`, { method: 'POST' });
  },

  removeFriend(friendUserId: string): Promise<{ removed: boolean }> {
    return request(`/api/friends/${friendUserId}`, { method: 'DELETE' });
  },

  openDm(targetUserId: string): Promise<{ thread: DmThreadRecord; targetUser: PublicUser }> {
    return request('/api/dms/open', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  },
};
