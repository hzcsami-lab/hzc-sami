import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  BadgeCheck,
  Bell,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Crown,
  Flag,
  FlaskConical,
  Gamepad2,
  Gem,
  GraduationCap,
  HardDrive,
  Hash,
  History,
  Home,
  KeyRound,
  Layers,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  MoreHorizontal,
  Orbit,
  Palette,
  PhoneOff,
  Plus,
  Rocket,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { AiEcosystemView } from './components/AiEcosystemView';
import { AuthScreen } from './components/AuthScreen';
import { Avatar, NameText, RankBadges } from './components/Avatar';
import { CallOverlay, type ActiveCallSession } from './components/CallOverlay';
import { ChannelModal } from './components/ChannelModal';
import { ChatViewport, type ForwardDestination } from './components/ChatViewport';
import { CloudDriveView } from './components/CloudDriveView';
import { CommunitiesEcosystemView } from './components/CommunitiesEcosystemView';
import { CommunityHub } from './components/CommunityHub';
import { ConstellationView } from './components/ConstellationView';
import { CreatorStudioView } from './components/CreatorStudioView';
import { DecorationBadgeChip } from './components/DecorationRenderer';
import { DiscoverServersView } from './components/DiscoverServersView';
import { DownloadAppView } from './components/DownloadAppView';
import { EduAiView } from './components/EduAiView';
import { EmergencyAlertBanner } from './components/EmergencyAlertBanner';
import { FeatureLabView } from './components/FeatureLabView';
import { FriendsGroupsView } from './components/FriendsGroupsView';
import { FriendsView } from './components/FriendsView';
import { GamingEcosystemView } from './components/GamingEcosystemView';
import { GroupDmModal } from './components/GroupDmModal';
import { HomeView } from './components/HomeView';
import { MarketplaceHubView } from './components/MarketplaceHubView';
import { MemoryCapsuleView } from './components/MemoryCapsuleView';
import { MiniAppsProductivityView } from './components/MiniAppsProductivityView';
import { NexoraAiDrawer } from './components/NexoraAiDrawer';
import { NotificationsView } from './components/NotificationsView';
import { OwnerDashboard } from './components/OwnerDashboard';
import { PremiumStore } from './components/PremiumStore';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { ServerModal } from './components/ServerModal';
import { ServerStudioModal } from './components/ServerStudioModal';
import { SettingsPassportView } from './components/SettingsPassportView';
import { StoryViewerModal } from './components/StoryViewerModal';
import { SupportCenter } from './components/SupportCenter';
import { TopupView } from './components/TopupView';
import { TradingCardsView } from './components/TradingCardsView';
import { UniverseView } from './components/UniverseView';
import { UserPopover } from './components/UserPopover';
import { WalletView } from './components/WalletView';
import { ecosystemApi } from './lib/ecosystemApi';
import { registerNexoraServiceWorker, useOnlineStatus } from './lib/pushClient';
import { DEFAULT_UI_PREFS } from './shared/nexoraCore';
import {
  api,
  ApiError,
  BRAND_MARK_URL,
  getStoredToken,
  resolveWsUrl,
  setStoredToken,
} from './lib/api';
import {
  isFirebaseConfigured,
  logoutFirebaseIfActive,
  waitForRestoredFirebaseToken,
} from './lib/firebaseAuth';
import { getAllBuiltInDecorations } from './shared/decorationCatalog';
import type {
  ApkReleaseRecord,
  BookmarkRecord,
  ChannelCategoryRecord,
  ChannelRecord,
  CustomEmojiRecord,
  CustomStickerRecord,
  DmThreadRecord,
  EmergencyAlertRecord,
  FriendshipRecord,
  GroupDmRecord,
  MessageRecord,
  NotificationPrefs,
  NotificationRecord,
  PlatformConfigState,
  PrivacySettings,
  PublicProfileStory,
  PublicUser,
  RankDefinition,
  ReactionRoleBinding,
  ServerRecord,
  ServerRoleRecord,
  ServerVisibility,
  StoreProductRecord,
  StoreSku,
  ThemeMode,
  UserUiPreferences,
  WorkspaceSpace,
  WsServerEvent,
} from './types';

interface ToastAlert {
  id: string;
  title: string;
  body: string;
  onClick?: () => void;
}

const NAV_STORAGE_KEY = 'nexora_nav_v1';

interface SavedNavState {
  userId: string;
  activeSpace: WorkspaceSpace;
  activeHomeTarget: 'overview' | 'friends' | string;
  activeChannelByServer: Record<string, string>;
}

function readSavedNavState(userId: string): SavedNavState | null {
  try {
    const raw = window.localStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedNavState>;
    if (!parsed || parsed.userId !== userId) return null;
    return {
      userId,
      activeSpace: typeof parsed.activeSpace === 'string' && parsed.activeSpace ? parsed.activeSpace : 'home',
      activeHomeTarget:
        typeof parsed.activeHomeTarget === 'string' && parsed.activeHomeTarget
          ? parsed.activeHomeTarget
          : 'overview',
      activeChannelByServer:
        parsed.activeChannelByServer && typeof parsed.activeChannelByServer === 'object'
          ? parsed.activeChannelByServer
          : {},
    };
  } catch {
    return null;
  }
}

function writeSavedNavState(state: SavedNavState): void {
  try {
    window.localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function clearSavedNavState(): void {
  try {
    window.localStorage.removeItem(NAV_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
  } catch {
    // Ignore audio context restrictions
  }
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [servers, setServers] = useState<ServerRecord[]>([]);
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [categories, setCategories] = useState<ChannelCategoryRecord[]>([]);
  const [serverRoles, setServerRoles] = useState<ServerRoleRecord[]>([]);
  const [reactionRoles, setReactionRoles] = useState<ReactionRoleBinding[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThreadRecord[]>([]);
  const [groupDms, setGroupDms] = useState<GroupDmRecord[]>([]);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [privacySettings, setPrivacySettings] = useState<PrivacySettings>({
    friendRequestScope: 'everyone',
    dmScope: 'everyone',
    hideLastActive: false,
    hideActivity: false,
  });
  const [ranks, setRanks] = useState<RankDefinition[]>([]);
  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlertRecord[]>([]);
  const [stories, setStories] = useState<PublicProfileStory[]>([]);
  const [customEmojis, setCustomEmojis] = useState<CustomEmojiRecord[]>([]);
  const [customStickers, setCustomStickers] = useState<CustomStickerRecord[]>([]);
  const [apkRelease, setApkRelease] = useState<ApkReleaseRecord | null>(null);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>({
    dnd: false,
    soundEnabled: true,
    mutedTargetIds: [],
    browserPushEnabled: false,
  });
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [voiceOccupancy, setVoiceOccupancy] = useState<Record<string, string[]>>({});
  const [typingByTarget, setTypingByTarget] = useState<
    Record<string, Record<string, { username: string; expiresAt: number }>>
  >({});

  // Navigation State
  const [activeSpace, setActiveSpace] = useState<WorkspaceSpace>('home');
  const [activeHomeTarget, setActiveHomeTarget] = useState<'overview' | 'friends' | string>('overview');
  const [activeChannelByServer, setActiveChannelByServer] = useState<Record<string, string>>({});
  const [storeProducts, setStoreProducts] = useState<StoreProductRecord[]>(() =>
    getAllBuiltInDecorations()
  );
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [storeHighlightSku, setStoreHighlightSku] = useState<StoreSku | null>(null);
  const [ownerInitialTab, setOwnerInitialTab] = useState<'servers' | 'apk' | 'topup' | undefined>(undefined);
  const [hasUnsavedChatDraft, setHasUnsavedChatDraft] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const [pendingCheckoutSessionId, setPendingCheckoutSessionId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('checkout_session_id');
    return sid && /^cs_[a-zA-Z0-9_]+$/.test(sid) ? sid : null;
  });

  // Messages cache per targetId
  const [messagesByTarget, setMessagesByTarget] = useState<Record<string, MessageRecord[]>>({});
  const [loadingMessagesFor, setLoadingMessagesFor] = useState<string | null>(null);
  const [messagesErrorByTarget, setMessagesErrorByTarget] = useState<Record<string, string | null>>(
    {}
  );

  // Voice & WebRTC Calls
  const [joinedVoiceChannelId, setJoinedVoiceChannelId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<
    Extract<WsServerEvent, { type: 'call:invite' }> | null
  >(null);
  const [showCallHistory, setShowCallHistory] = useState(false);

  // UI Drawers & Modals
  const [showMemberList, setShowMemberList] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchScope, setGlobalSearchScope] = useState<'all' | 'channels' | 'dms' | 'users' | 'servers'>('all');
  const [globalSearchAuthor, setGlobalSearchAuthor] = useState('');
  const [remoteSearchLoading, setRemoteSearchLoading] = useState(false);
  const [remoteSearchResults, setRemoteSearchResults] = useState<{
    messages: Array<MessageRecord & { authorUsername: string; authorAvatarUrl: string; contextLabel: string; serverId?: string }>;
    users: PublicUser[];
    servers: Array<{ id: string; name: string; iconUrl: string | null; iconColor: string; visibility: ServerVisibility; memberCount: number; isMember: boolean }>;
    cloudFiles?: Array<{ id: string; fileName: string; folderName: string; ownerUsername: string }>;
    events?: Array<{ id: string; title: string; category: string; startsAt: string }>;
  } | null>(null);
  const [uiPrefs, setUiPrefs] = useState<UserUiPreferences>(() => {
    const savedTheme =
      typeof window !== 'undefined' ? window.localStorage.getItem('nexora_theme') : null;
    return {
      ...DEFAULT_UI_PREFS,
      themeMode: savedTheme === 'light' ? 'light' : 'dark',
    };
  });
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigState | null>(null);
  const isOnline = useOnlineStatus();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationAlerts, setNotificationAlerts] = useState<NotificationRecord[]>([]);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [storyModalState, setStoryModalState] = useState<{
    open: boolean;
    initialUserId?: string | null;
    startWithCreate?: boolean;
  }>({ open: false });

  const [serverModal, setServerModal] = useState<{
    mode: 'create_or_join' | 'settings';
    server?: ServerRecord | null;
  } | null>(null);
  const [studioServer, setStudioServer] = useState<ServerRecord | null>(null);
  const [channelModal, setChannelModal] = useState<{
    serverId: string;
    channel?: ChannelRecord | null;
  } | null>(null);
  const [groupDmModal, setGroupDmModal] = useState<{
    mode: 'create' | 'manage';
    group?: GroupDmRecord | null;
  } | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [inspectedUser, setInspectedUser] = useState<PublicUser | null>(null);
  const [reportTargetMsg, setReportTargetMsg] = useState<MessageRecord | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastAlert[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const signalingHandlerRef = useRef<((event: WsServerEvent) => void) | null>(null);
  const activeTargetIdRef = useRef<string | null>(null);
  const currentUserRef = useRef<PublicUser | null>(null);
  const notifPrefsRef = useRef<NotificationPrefs>(notificationPrefs);
  const blockedIdsRef = useRef<string[]>(blockedUserIds);
  const activeCallRef = useRef<ActiveCallSession | null>(activeCall);
  const hasUnsavedDraftRef = useRef(false);
  const navHydratedForUserRef = useRef<string | null>(null);

  currentUserRef.current = currentUser;
  notifPrefsRef.current = notificationPrefs;
  blockedIdsRef.current = blockedUserIds;
  activeCallRef.current = activeCall;
  hasUnsavedDraftRef.current = hasUnsavedChatDraft;

  const catalogMap = useMemo(() => {
    const map = new Map<string, StoreProductRecord>();
    for (const item of getAllBuiltInDecorations()) map.set(item.id, item);
    for (const item of storeProducts) map.set(item.id, item);
    return map;
  }, [storeProducts]);

  const refreshStoreCatalog = useCallback(async () => {
    try {
      const overview = await api.getStoreCatalog();
      if (overview?.products?.length) {
        setStoreProducts(overview.products);
      }
    } catch {
      // Built-in catalog remains active as fallback
    }
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const usersMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    if (currentUser) map.set(currentUser.id, currentUser);
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users, currentUser]);

  const usersMapRef = useRef(usersMap);
  usersMapRef.current = usersMap;

  const upsertMessage = useCallback(
    (list: MessageRecord[], incoming: MessageRecord): MessageRecord[] => {
      const existingById = list.findIndex((m) => m.id === incoming.id);
      if (existingById !== -1) {
        const next = [...list];
        next[existingById] = incoming;
        return next;
      }
      if (incoming.clientNonce) {
        const existingTemp = list.findIndex(
          (m) =>
            m.clientNonce === incoming.clientNonce ||
            m.id === `temp_${incoming.clientNonce}`
        );
        if (existingTemp !== -1) {
          const next = [...list];
          next[existingTemp] = incoming;
          return next;
        }
      }
      return [...list, incoming];
    },
    []
  );

  const nonChatSpaces = useMemo(
    () =>
      new Set([
        'home',
        'messages',
        'friends',
        'communities',
        'discover',
        'universe',
        'gaming',
        'ai_studio',
        'creator_studio',
        'marketplace',
        'constellation',
        'capsules',
        'cards',
        'edu_ai',
        'download',
        'hub',
        'events',
        'mini_apps',
        'feature_lab',
        'cloud',
        'store',
        'topup',
        'wallet',
        'notifications',
        'settings',
        'support',
        'owner',
      ]),
    []
  );

  const acceptedFriends = useMemo(() => {
    if (!currentUser) return [] as PublicUser[];
    const blockedSet = new Set(blockedUserIds);
    const out: PublicUser[] = [];
    for (const f of friendships) {
      if (f.status !== 'accepted') continue;
      const otherId = f.requesterId === currentUser.id ? f.recipientId : f.requesterId;
      if (blockedSet.has(otherId)) continue;
      const u = usersMap.get(otherId);
      if (u && !out.some((x) => x.id === u.id)) out.push(u);
    }
    return out;
  }, [currentUser, friendships, usersMap, blockedUserIds]);

  const activeServer = useMemo(
    () => (nonChatSpaces.has(activeSpace) ? undefined : servers.find((s) => s.id === activeSpace)),
    [activeSpace, servers, nonChatSpaces]
  );

  const activeServerChannels = useMemo(
    () => (activeServer ? channels.filter((c) => c.serverId === activeServer.id) : []),
    [activeServer, channels]
  );

  const activeServerCategories = useMemo(
    () =>
      activeServer
        ? categories
            .filter((c) => c.serverId === activeServer.id)
            .sort((a, b) => a.position - b.position)
        : [],
    [activeServer, categories]
  );

  const activeChannel = useMemo(() => {
    if (!activeServer) return undefined;
    const textChannels = activeServerChannels.filter((c) => c.type !== 'voice');
    const savedId = activeChannelByServer[activeServer.id];
    return (
      textChannels.find((c) => c.id === savedId) ||
      textChannels[0] ||
      activeServerChannels[0]
    );
  }, [activeServer, activeServerChannels, activeChannelByServer]);

  const activeDmThread = useMemo(() => {
    if (activeSpace !== 'home' || activeHomeTarget === 'overview' || activeHomeTarget === 'friends') {
      return undefined;
    }
    return dmThreads.find((d) => d.id === activeHomeTarget);
  }, [activeSpace, activeHomeTarget, dmThreads]);

  const activeGroupDm = useMemo(() => {
    if (activeSpace !== 'home' || activeHomeTarget === 'overview' || activeHomeTarget === 'friends') {
      return undefined;
    }
    return groupDms.find((g) => g.id === activeHomeTarget);
  }, [activeSpace, activeHomeTarget, groupDms]);

  const currentChatTarget = useMemo(() => {
    if (activeSpace === 'home' && activeDmThread) {
      return { type: 'dm' as const, id: activeDmThread.id };
    }
    if (activeSpace === 'home' && activeGroupDm) {
      return { type: 'group_dm' as const, id: activeGroupDm.id };
    }
    if (!nonChatSpaces.has(activeSpace) && activeChannel && activeChannel.type !== 'voice') {
      return { type: 'channel' as const, id: activeChannel.id };
    }
    return null;
  }, [activeSpace, activeDmThread, activeGroupDm, activeChannel, nonChatSpaces]);

  useEffect(() => {
    activeTargetIdRef.current = currentChatTarget?.id || null;
  }, [currentChatTarget]);

  const safeNavigate = useCallback((action: () => void) => {
    if (hasUnsavedDraftRef.current) {
      setPendingNavAction(() => action);
    } else {
      action();
    }
  }, []);

  // Android / browser hardware back button support
  useEffect(() => {
    const anyOverlayOpen =
      profileModalOpen ||
      Boolean(inspectedUser) ||
      Boolean(serverModal) ||
      Boolean(studioServer) ||
      Boolean(channelModal) ||
      Boolean(groupDmModal) ||
      globalSearchOpen ||
      notificationsOpen ||
      aiDrawerOpen ||
      mobileNavOpen ||
      mobileMembersOpen ||
      mobileMoreOpen ||
      storyModalState.open ||
      Boolean(reportTargetMsg);

    if (anyOverlayOpen || activeSpace !== 'home') {
      if (!window.history.state?.nexoraDepth) {
        window.history.pushState({ nexoraDepth: true }, '');
      }
    }
  }, [
    profileModalOpen,
    inspectedUser,
    serverModal,
    studioServer,
    channelModal,
    groupDmModal,
    globalSearchOpen,
    notificationsOpen,
    aiDrawerOpen,
    mobileNavOpen,
    mobileMembersOpen,
    mobileMoreOpen,
    storyModalState.open,
    reportTargetMsg,
    activeSpace,
  ]);

  useEffect(() => {
    const onPopState = () => {
      if (storyModalState.open) {
        setStoryModalState({ open: false });
      } else if (profileModalOpen) {
        setProfileModalOpen(false);
      } else if (inspectedUser) {
        setInspectedUser(null);
      } else if (globalSearchOpen) {
        setGlobalSearchOpen(false);
      } else if (notificationsOpen) {
        setNotificationsOpen(false);
      } else if (aiDrawerOpen) {
        setAiDrawerOpen(false);
      } else if (serverModal) {
        setServerModal(null);
      } else if (studioServer) {
        setStudioServer(null);
      } else if (channelModal) {
        setChannelModal(null);
      } else if (groupDmModal) {
        setGroupDmModal(null);
      } else if (reportTargetMsg) {
        setReportTargetMsg(null);
      } else if (mobileMoreOpen) {
        setMobileMoreOpen(false);
      } else if (mobileMembersOpen) {
        setMobileMembersOpen(false);
      } else if (mobileNavOpen) {
        setMobileNavOpen(false);
      } else if (activeSpace !== 'home') {
        safeNavigate(() => setActiveSpace('home'));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [
    storyModalState.open,
    profileModalOpen,
    inspectedUser,
    globalSearchOpen,
    notificationsOpen,
    aiDrawerOpen,
    serverModal,
    studioServer,
    channelModal,
    groupDmModal,
    reportTargetMsg,
    mobileMoreOpen,
    mobileMembersOpen,
    mobileNavOpen,
    activeSpace,
    safeNavigate,
  ]);

  // Global Cmd+K / Ctrl+K shortcut for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Backend authorized global search query
  useEffect(() => {
    if (!globalSearchOpen) return;
    const q = globalSearchQuery.trim();
    const author = globalSearchAuthor.trim();
    if (!q && !author) {
      setRemoteSearchResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setRemoteSearchLoading(true);
      void api
        .globalSearch({ q, author, scope: globalSearchScope })
        .then((res) => setRemoteSearchResults(res))
        .catch(() => {})
        .finally(() => setRemoteSearchLoading(false));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [globalSearchOpen, globalSearchQuery, globalSearchScope, globalSearchAuthor]);

  // Periodic typing indicator cleanup
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypingByTarget((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [tid, usersObj] of Object.entries(prev)) {
          const kept: Record<string, { username: string; expiresAt: number }> = {};
          for (const [uid, entry] of Object.entries(usersObj)) {
            if (entry.expiresAt > now) {
              kept[uid] = entry;
            } else {
              changed = true;
            }
          }
          if (Object.keys(kept).length > 0) next[tid] = kept;
        }
        return changed ? next : prev;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // Periodic voice channel heartbeat for real verified server-side voice minutes + XP
  useEffect(() => {
    if (!joinedVoiceChannelId) return;
    const timer = window.setInterval(() => {
      sendWs({ type: 'voice:heartbeat', channelId: joinedVoiceChannelId });
    }, 60000);
    return () => clearInterval(timer);
  }, [joinedVoiceChannelId, sendWs]);

  const pushToast = useCallback((title: string, body: string, onClick?: () => void) => {
    const prefs = notifPrefsRef.current;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, body, onClick }]);
    if (!prefs.dnd && prefs.soundEnabled) playNotificationChime();
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setBootError(null);
    try {
      let data;
      try {
        data = await api.getWorkspace();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401 && isFirebaseConfigured()) {
          const idToken = await waitForRestoredFirebaseToken();
          if (idToken) {
            const sessionRes = await api.firebaseSession({ idToken });
            setStoredToken(sessionRes.token);
            data = await api.getWorkspace();
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }

      if (data.token) {
        setStoredToken(data.token);
      }
      setCurrentUser(data.user);
      currentUserRef.current = data.user;
      setServers(data.servers);
      setChannels(data.channels);
      setCategories(data.categories || []);
      setServerRoles(data.serverRoles || []);
      setReactionRoles(data.reactionRoles || []);
      setUsers(data.users);
      setFriendships(data.friendships);
      setDmThreads(data.dmThreads);
      setGroupDms(data.groupDms || []);
      setBlockedUserIds(data.blockedUserIds || []);
      setBookmarks(data.bookmarks || []);
      if (data.privacySettings) setPrivacySettings(data.privacySettings);
      setRanks(data.ranks || []);
      setNotificationAlerts(data.notifications || []);
      setEmergencyAlerts(data.emergencyAlerts || []);
      setStories(data.stories || []);
      setCustomEmojis(data.customEmojis || []);
      setCustomStickers(data.customStickers || []);
      setApkRelease(data.apkRelease || null);
      if (data.notificationPrefs) setNotificationPrefs(data.notificationPrefs);
      if (data.uiPrefs) setUiPrefs(data.uiPrefs);
      if (data.platformConfig) setPlatformConfig(data.platformConfig);
      setUnreadCounts(data.unreadCounts || {});
      setVoiceOccupancy(data.voiceOccupancy || {});

      if (pendingCheckoutSessionId) {
        setActiveSpace('store');
      } else if (navHydratedForUserRef.current !== data.user.id) {
        const saved = readSavedNavState(data.user.id);
        if (saved) {
          const validServerIds = new Set(data.servers.map((s) => s.id));
          const nextSpace =
            nonChatSpaces.has(saved.activeSpace) || validServerIds.has(saved.activeSpace)
              ? saved.activeSpace
              : 'home';
          const validDmIds = new Set([
            ...data.dmThreads.map((t) => t.id),
            ...(data.groupDms || []).map((g) => g.id),
          ]);
          const nextHomeTarget =
            saved.activeHomeTarget === 'overview' ||
            saved.activeHomeTarget === 'friends' ||
            validDmIds.has(saved.activeHomeTarget)
              ? saved.activeHomeTarget
              : 'overview';
          setActiveSpace(nextSpace);
          setActiveHomeTarget(nextHomeTarget);
          setActiveChannelByServer(saved.activeChannelByServer || {});
        } else {
          setActiveSpace('home');
          setActiveHomeTarget('overview');
        }
        navHydratedForUserRef.current = data.user.id;
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStoredToken(null);
        setCurrentUser(null);
      } else if (!currentUserRef.current) {
        setBootError(
          err instanceof Error
            ? err.message
            : 'Unable to reach NEXORA CHAT. Check your connection and try again.'
        );
      }
    } finally {
      setBooting(false);
    }
  }, [pendingCheckoutSessionId, nonChatSpaces]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (currentUser?.id && navHydratedForUserRef.current === currentUser.id) {
      writeSavedNavState({
        userId: currentUser.id,
        activeSpace,
        activeHomeTarget,
        activeChannelByServer,
      });
    }
  }, [currentUser?.id, activeSpace, activeHomeTarget, activeChannelByServer]);

  useEffect(() => {
    if (currentUser?.id) {
      void refreshStoreCatalog();
    }
  }, [currentUser?.id, refreshStoreCatalog]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('checkout_cancelled')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    void registerNexoraServiceWorker();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (uiPrefs.themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('nexora_theme', uiPrefs.themeMode);
    } catch {
      // ignore storage restrictions
    }
  }, [uiPrefs.themeMode]);

  const handleSetThemeMode = useCallback((mode: ThemeMode) => {
    setUiPrefs((prev) => ({ ...prev, themeMode: mode }));
    if (currentUserRef.current) {
      void ecosystemApi
        .updatePreferences({ themeMode: mode })
        .then((res) => setUiPrefs(res.preferences))
        .catch(() => {});
    }
  }, []);

  const loadMessagesForTarget = useCallback(
    async (type: 'channel' | 'dm' | 'group_dm', id: string) => {
      setLoadingMessagesFor(id);
      setMessagesErrorByTarget((prev) => ({ ...prev, [id]: null }));
      setUnreadCounts((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });

      try {
        const res = await api.getMessages(type, id);
        setMessagesByTarget((prev) => {
          const existingPending = (prev[id] || []).filter(
            (m) =>
              m.id.startsWith('temp_') &&
              !res.messages.some((srv) => srv.clientNonce && srv.clientNonce === m.clientNonce)
          );
          return { ...prev, [id]: [...res.messages, ...existingPending] };
        });
      } catch (err) {
        setMessagesErrorByTarget((prev) => ({
          ...prev,
          [id]: err instanceof Error ? err.message : 'Unable to load messages.',
        }));
      } finally {
        setLoadingMessagesFor((prev) => (prev === id ? null : prev));
      }
    },
    []
  );

  const currentUserId = currentUser?.id;
  const targetType = currentChatTarget?.type;
  const targetId = currentChatTarget?.id;

  useEffect(() => {
    if (!currentUserId || !targetType || !targetId) return;
    void loadMessagesForTarget(targetType, targetId);
  }, [currentUserId, targetType, targetId, loadMessagesForTarget]);

  // WebSocket live connection
  useEffect(() => {
    if (!currentUserId) return;
    const token = getStoredToken();
    const wsPath = token ? `/ws?token=${encodeURIComponent(token)}` : '/ws';

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let disposed = false;

    function connect() {
      if (disposed) return;
      ws = new WebSocket(resolveWsUrl(wsPath));
      wsRef.current = ws;

      ws.onopen = () => {
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const event = JSON.parse(evt.data as string) as WsServerEvent;
          handleWsEvent(event);
        } catch {
          // Ignore malformed events
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (pingTimer) clearInterval(pingTimer);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2200);
        }
      };
    }

    function handleWsEvent(event: WsServerEvent) {
      switch (event.type) {
        case 'presence:changed': {
          setUsers((prev) =>
            prev.map((u) =>
              u.id === event.userId ? { ...u, effectiveStatus: event.effectiveStatus } : u
            )
          );
          if (currentUserRef.current && event.userId === currentUserRef.current.id) {
            setCurrentUser((prev) =>
              prev ? { ...prev, effectiveStatus: event.effectiveStatus } : prev
            );
          }
          break;
        }
        case 'user:updated': {
          setUsers((prev) => {
            const exists = prev.some((u) => u.id === event.user.id);
            return exists
              ? prev.map((u) => (u.id === event.user.id ? event.user : u))
              : [...prev, event.user];
          });
          if (currentUserRef.current && event.user.id === currentUserRef.current.id) {
            setCurrentUser(event.user);
          }
          break;
        }
        case 'server:created': {
          setServers((prev) =>
            prev.some((s) => s.id === event.server.id) ? prev : [...prev, event.server]
          );
          setChannels((prev) => {
            const existingIds = new Set(prev.map((c) => c.id));
            return [...prev, ...event.channels.filter((c) => !existingIds.has(c.id))];
          });
          if (event.categories?.length) {
            setCategories((prev) => {
              const ids = new Set(prev.map((c) => c.id));
              return [...prev, ...event.categories!.filter((c) => !ids.has(c.id))];
            });
          }
          if (event.roles?.length) {
            setServerRoles((prev) => {
              const ids = new Set(prev.map((r) => r.id));
              return [...prev, ...event.roles!.filter((r) => !ids.has(r.id))];
            });
          }
          break;
        }
        case 'server:updated': {
          setServers((prev) => prev.map((s) => (s.id === event.server.id ? event.server : s)));
          break;
        }
        case 'server:deleted': {
          setServers((prev) => prev.filter((s) => s.id !== event.serverId));
          setChannels((prev) => prev.filter((c) => c.serverId !== event.serverId));
          setCategories((prev) => prev.filter((c) => c.serverId !== event.serverId));
          setServerRoles((prev) => prev.filter((r) => r.serverId !== event.serverId));
          setActiveSpace((curr) => (curr === event.serverId ? 'home' : curr));
          break;
        }
        case 'server:member_joined': {
          setServers((prev) => prev.map((s) => (s.id === event.server.id ? event.server : s)));
          setUsers((prev) =>
            prev.some((u) => u.id === event.member.id) ? prev : [...prev, event.member]
          );
          break;
        }
        case 'server:member_left': {
          setServers((prev) =>
            prev.map((s) =>
              s.id === event.serverId
                ? { ...s, memberIds: s.memberIds.filter((id) => id !== event.userId) }
                : s
            )
          );
          break;
        }
        case 'channel:created': {
          setChannels((prev) =>
            prev.some((c) => c.id === event.channel.id) ? prev : [...prev, event.channel]
          );
          break;
        }
        case 'channel:updated': {
          setChannels((prev) => prev.map((c) => (c.id === event.channel.id ? event.channel : c)));
          break;
        }
        case 'channel:deleted': {
          setChannels((prev) => prev.filter((c) => c.id !== event.channelId));
          break;
        }
        case 'category:updated': {
          setCategories((prev) => [
            ...prev.filter((c) => c.serverId !== event.serverId),
            ...event.categories,
          ]);
          break;
        }
        case 'roles:updated': {
          setServerRoles((prev) => [
            ...prev.filter((r) => r.serverId !== event.serverId),
            ...event.roles,
          ]);
          break;
        }
        case 'typing:update': {
          if (currentUserRef.current && event.userId === currentUserRef.current.id) break;
          if (blockedIdsRef.current.includes(event.userId)) break;
          setTypingByTarget((prev) => {
            const targetMap = { ...(prev[event.targetId] || {}) };
            if (event.isTyping) {
              targetMap[event.userId] = {
                username: event.username,
                expiresAt: Date.now() + 4500,
              };
            } else {
              delete targetMap[event.userId];
            }
            return { ...prev, [event.targetId]: targetMap };
          });
          break;
        }
        case 'message:created': {
          const msg = event.message;
          if (blockedIdsRef.current.includes(msg.authorId)) break;

          // Clear sender typing state immediately
          setTypingByTarget((prev) => {
            if (!prev[msg.targetId]?.[msg.authorId]) return prev;
            const copy = { ...prev[msg.targetId] };
            delete copy[msg.authorId];
            return { ...prev, [msg.targetId]: copy };
          });

          setMessagesByTarget((prev) => ({
            ...prev,
            [msg.targetId]: upsertMessage(prev[msg.targetId] || [], msg),
          }));

          if (msg.targetType === 'dm') {
            setDmThreads((prev) =>
              prev.map((t) =>
                t.id === msg.targetId ? { ...t, lastMessageAt: msg.createdAt } : t
              )
            );
          } else if (msg.targetType === 'group_dm') {
            setGroupDms((prev) =>
              prev.map((g) =>
                g.id === msg.targetId ? { ...g, lastMessageAt: msg.createdAt } : g
              )
            );
          }

          if (currentUserRef.current && msg.authorId !== currentUserRef.current.id) {
            if (activeTargetIdRef.current === msg.targetId) {
              void api.markRead(msg.targetId).catch(() => {});
            } else {
              setUnreadCounts((prev) => ({
                ...prev,
                [msg.targetId]: (prev[msg.targetId] || 0) + 1,
              }));

              const prefs = notifPrefsRef.current;
              if (!prefs.dnd && !prefs.mutedTargetIds.includes(msg.targetId)) {
                const sender = usersMapRef.current.get(msg.authorId)?.username || 'New message';
                const preview = msg.content || (msg.poll ? `Poll: ${msg.poll.question}` : 'Sent an attachment');
                setNotificationAlerts((prev) => [
                  {
                    id: `al_${msg.id}`,
                    userId: currentUserRef.current?.id || '',
                    title: sender,
                    body: preview,
                    kind: 'dm',
                    createdAt: msg.createdAt,
                    read: false,
                    linkSpace:
                      msg.targetType === 'channel' && event.serverId ? event.serverId : 'home',
                    linkTargetId: msg.targetId,
                  },
                  ...prev.slice(0, 59),
                ]);
                if (
                  prefs.browserPushEnabled &&
                  typeof Notification !== 'undefined' &&
                  Notification.permission === 'granted'
                ) {
                  try {
                    new Notification(sender, { body: preview });
                  } catch {
                    // ignore
                  }
                }
                pushToast(sender, preview, () => {
                  safeNavigate(() => {
                    if (msg.targetType === 'channel' && event.serverId) {
                      setActiveSpace(event.serverId);
                      setActiveChannelByServer((prev) => ({
                        ...prev,
                        [event.serverId!]: msg.targetId,
                      }));
                    } else {
                      setActiveSpace('home');
                      setActiveHomeTarget(msg.targetId);
                    }
                  });
                });
              }
            }
          }
          break;
        }
        case 'message:updated': {
          const msg = event.message;
          setMessagesByTarget((prev) => {
            const list = prev[msg.targetId];
            if (!list) return prev;
            return {
              ...prev,
              [msg.targetId]: list.map((m) => (m.id === msg.id ? msg : m)),
            };
          });
          break;
        }
        case 'message:deleted': {
          setMessagesByTarget((prev) => {
            const list = prev[event.targetId];
            if (!list) return prev;
            return {
              ...prev,
              [event.targetId]: list.filter((m) => m.id !== event.messageId),
            };
          });
          break;
        }
        case 'friend:requested': {
          setFriendships((prev) =>
            prev.some((f) => f.id === event.friendship.id)
              ? prev
              : [...prev, event.friendship]
          );
          setUsers((prev) =>
            prev.some((u) => u.id === event.fromUser.id) ? prev : [...prev, event.fromUser]
          );
          pushToast(
            'Friend Request',
            `${event.fromUser.username} sent you a friend request.`,
            () => {
              setActiveSpace('home');
              setActiveHomeTarget('friends');
            }
          );
          break;
        }
        case 'friend:updated': {
          setFriendships((prev) => {
            const exists = prev.some((f) => f.id === event.friendship.id);
            return exists
              ? prev.map((f) => (f.id === event.friendship.id ? event.friendship : f))
              : [...prev, event.friendship];
          });
          setUsers((prev) =>
            prev.some((u) => u.id === event.user.id) ? prev : [...prev, event.user]
          );
          if (event.dmThread) {
            setDmThreads((prev) =>
              prev.some((t) => t.id === event.dmThread!.id) ? prev : [...prev, event.dmThread!]
            );
          }
          break;
        }
        case 'friend:removed': {
          setFriendships((prev) => prev.filter((f) => f.id !== event.friendshipId));
          break;
        }
        case 'dm:created': {
          setDmThreads((prev) =>
            prev.some((t) => t.id === event.thread.id) ? prev : [...prev, event.thread]
          );
          setUsers((prev) => {
            const ids = new Set(prev.map((u) => u.id));
            return [...prev, ...event.users.filter((u) => !ids.has(u.id))];
          });
          break;
        }
        case 'group_dm:created': {
          setGroupDms((prev) =>
            prev.some((g) => g.id === event.group.id) ? prev : [...prev, event.group]
          );
          setUsers((prev) => {
            const ids = new Set(prev.map((u) => u.id));
            return [...prev, ...event.users.filter((u) => !ids.has(u.id))];
          });
          break;
        }
        case 'group_dm:updated': {
          setGroupDms((prev) => {
            const exists = prev.some((g) => g.id === event.group.id);
            return exists
              ? prev.map((g) => (g.id === event.group.id ? event.group : g))
              : [...prev, event.group];
          });
          setUsers((prev) => {
            const ids = new Set(prev.map((u) => u.id));
            return [...prev, ...event.users.filter((u) => !ids.has(u.id))];
          });
          break;
        }
        case 'group_dm:removed': {
          setGroupDms((prev) => prev.filter((g) => g.id !== event.groupId));
          setActiveHomeTarget((curr) => (curr === event.groupId ? 'overview' : curr));
          break;
        }
        case 'voice:occupancy': {
          setVoiceOccupancy((prev) => ({
            ...prev,
            [event.channelId]: event.userIds,
          }));
          break;
        }
        case 'call:invite': {
          if (blockedIdsRef.current.includes(event.fromUser.id) || notifPrefsRef.current.dnd) {
            break;
          }
          setIncomingInvite(event);
          if (notifPrefsRef.current.soundEnabled) playNotificationChime();
          break;
        }
        case 'call:ended':
        case 'call:rejected': {
          setIncomingInvite((curr) => (curr?.callId === event.callId ? null : curr));
          signalingHandlerRef.current?.(event);
          break;
        }
        case 'call:participant_joined':
        case 'call:participant_left':
        case 'call:media_state':
        case 'webrtc:offer':
        case 'webrtc:answer':
        case 'webrtc:ice': {
          signalingHandlerRef.current?.(event);
          break;
        }
        case 'ranks:updated': {
          setRanks(event.ranks);
          break;
        }
        case 'emergency:alert': {
          setEmergencyAlerts((prev) => [
            event.alert,
            ...prev.filter((a) => a.id !== event.alert.id),
          ]);
          if (notifPrefsRef.current.soundEnabled && !notifPrefsRef.current.dnd) {
            playNotificationChime();
          }
          break;
        }
        case 'emergency:updated': {
          setEmergencyAlerts((prev) =>
            prev
              .map((a) => (a.id === event.alert.id ? event.alert : a))
              .filter((a) => a.active)
          );
          break;
        }
        case 'story:created': {
          setStories((prev) => [
            event.story,
            ...prev.filter((s) => s.id !== event.story.id),
          ]);
          break;
        }
        case 'story:deleted': {
          setStories((prev) => prev.filter((s) => s.id !== event.storyId));
          break;
        }
        case 'custom_assets:updated': {
          setCustomEmojis(event.customEmojis);
          setCustomStickers(event.customStickers);
          break;
        }
        case 'notification:alert': {
          const item: NotificationRecord = event.notification || {
            id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            userId: currentUserRef.current?.id || '',
            title: event.title,
            body: event.body,
            kind: (event.kind as NotificationRecord['kind']) || 'system',
            createdAt: new Date().toISOString(),
            read: false,
            linkSpace: event.linkSpace,
          };
          setNotificationAlerts((prev) => [
            item,
            ...prev.filter((a) => a.id !== item.id).slice(0, 59),
          ]);
          if (!notifPrefsRef.current.dnd) {
            if (
              notifPrefsRef.current.browserPushEnabled &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(event.title, { body: event.body });
              } catch {
                // ignore
              }
            }
            pushToast(event.title, event.body, () => {
              if (event.linkSpace) safeNavigate(() => setActiveSpace(event.linkSpace!));
            });
          }
          break;
        }
        case 'xp:level_up': {
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const existingIds = new Set(prev.achievements.map((a) => a.id));
            const newBadges = event.unlockedAchievements.filter((a) => !existingIds.has(a.id));
            return {
              ...prev,
              level: event.level,
              xp: event.xp,
              achievements: [...prev.achievements, ...newBadges],
            };
          });
          pushToast(
            `Level ${event.level} Reached!`,
            event.unlockedAchievements.length > 0
              ? `Unlocked: ${event.unlockedAchievements.map((a) => a.title).join(', ')}`
              : `Total XP: ${event.xp}`,
            () => setActiveSpace('hub')
          );
          break;
        }
        case 'capsule:unlocked': {
          pushToast(
            `Memory Capsule Unlocked`,
            `"${event.title}" is now open to view.`,
            () => safeNavigate(() => setActiveSpace('capsules'))
          );
          break;
        }
        case 'cards:trade_updated': {
          pushToast(
            `Card Trade ${event.trade.status}`,
            `${event.trade.requesterUsername} ↔ ${event.trade.recipientUsername}`,
            () => safeNavigate(() => setActiveSpace('cards'))
          );
          break;
        }
      }
    }

    connect();
    return () => {
      disposed = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [currentUserId, pushToast, upsertMessage, safeNavigate]);

  async function handleLogout() {
    if (joinedVoiceChannelId) {
      sendWs({ type: 'voice:leave', channelId: joinedVoiceChannelId });
      setJoinedVoiceChannelId(null);
    }
    if (activeCall) {
      sendWs({ type: 'call:leave', callId: activeCall.callId });
      setActiveCall(null);
    }
    await Promise.allSettled([api.logout(), logoutFirebaseIfActive()]);
    setStoredToken(null);
    setBootError(null);
    setCurrentUser(null);
    setServers([]);
    setChannels([]);
    setCategories([]);
    setServerRoles([]);
    setReactionRoles([]);
    setUsers([]);
    setFriendships([]);
    setDmThreads([]);
    setGroupDms([]);
    setBlockedUserIds([]);
    setBookmarks([]);
    setEmergencyAlerts([]);
    setStories([]);
    setNotificationAlerts([]);
    setMessagesByTarget({});
    setMessagesErrorByTarget({});
    setUnreadCounts({});
    setVoiceOccupancy({});
    setHasUnsavedChatDraft(false);
    clearSavedNavState();
    navHydratedForUserRef.current = null;
    setActiveSpace('home');
    setActiveHomeTarget('overview');
    setProfileModalOpen(false);
  }

  function handleSelectServer(serverId: string) {
    safeNavigate(() => {
      setActiveSpace(serverId);
      setMobileNavOpen(false);
    });
  }

  function handleSelectChannel(serverId: string, channelId: string) {
    safeNavigate(() => {
      setActiveSpace(serverId);
      setActiveChannelByServer((prev) => ({ ...prev, [serverId]: channelId }));
      setMobileNavOpen(false);
    });
  }

  function handleSelectDm(threadId: string) {
    safeNavigate(() => {
      setActiveSpace('home');
      setActiveHomeTarget(threadId);
      setMobileNavOpen(false);
    });
  }

  function startCall(
    scope: 'dm' | 'group_dm' | 'voice_channel',
    targetId: string,
    title: string,
    mediaMode: 'audio' | 'video'
  ) {
    if (activeCallRef.current) {
      sendWs({ type: 'call:leave', callId: activeCallRef.current.callId });
    }
    const callId =
      scope === 'voice_channel'
        ? `vc_${targetId}`
        : `call_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    if (scope === 'voice_channel') {
      sendWs({ type: 'voice:join', channelId: targetId });
      setJoinedVoiceChannelId(targetId);
      sendWs({
        type: 'call:join',
        callId,
        scope: 'voice_channel',
        targetId,
        mediaMode,
      });
    } else {
      sendWs({
        type: 'call:invite',
        callId,
        scope,
        targetId,
        mediaMode,
      });
    }

    void api.startCallLog({ callId, scope, targetId, mediaMode }).catch(() => {});
    setActiveCall({
      callId,
      scope,
      targetId,
      title,
      mediaMode,
      isCaller: true,
    });
  }

  function leaveVoiceChannel() {
    if (!joinedVoiceChannelId) return;
    sendWs({ type: 'voice:leave', channelId: joinedVoiceChannelId });
    if (activeCall?.scope === 'voice_channel' && activeCall.targetId === joinedVoiceChannelId) {
      sendWs({ type: 'call:leave', callId: activeCall.callId });
      setActiveCall(null);
    }
    setJoinedVoiceChannelId(null);
  }

  async function handleToggleBookmark(messageId: string) {
    const exists = bookmarks.some((b) => b.messageId === messageId);
    if (exists) {
      await api.removeBookmark(messageId);
      setBookmarks((prev) => prev.filter((b) => b.messageId !== messageId));
    } else {
      const res = await api.addBookmark(messageId);
      setBookmarks((prev) => [res.bookmark, ...prev.filter((b) => b.messageId !== messageId)]);
    }
  }

  async function handleToggleMuteTarget(tId: string) {
    const res = await api.updateNotificationPrefs({ toggleMuteTargetId: tId });
    setNotificationPrefs(res.notificationPrefs);
  }

  async function handleToggleDnd() {
    const res = await api.updateNotificationPrefs({ dnd: !notificationPrefs.dnd });
    setNotificationPrefs(res.notificationPrefs);
  }

  async function handleToggleSound(enabled: boolean) {
    const res = await api.updateNotificationPrefs({ soundEnabled: enabled });
    setNotificationPrefs(res.notificationPrefs);
  }

  async function handleToggleBrowserPush(enabled: boolean) {
    if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {});
    }
    const res = await api.updateNotificationPrefs({ browserPushEnabled: enabled });
    setNotificationPrefs(res.notificationPrefs);
  }

  async function handleBlockToggle(targetUserId: string, block: boolean) {
    const res = block
      ? await api.blockUser(targetUserId)
      : await api.unblockUser(targetUserId);
    setBlockedUserIds(res.blockedUserIds);
  }

  async function handleSubmitMessageReport() {
    if (!reportTargetMsg || !reportReason.trim()) return;
    setReportBusy(true);
    try {
      await api.submitReport({
        targetType: 'message',
        targetId: reportTargetMsg.id,
        targetLabel: reportTargetMsg.content.slice(0, 60) || 'Attachment message',
        reason: reportReason.trim(),
      });
      setReportTargetMsg(null);
      setReportReason('');
      pushToast('Report Submitted', 'Staff will review this message report.');
    } finally {
      setReportBusy(false);
    }
  }

  const forwardDestinations: ForwardDestination[] = useMemo(() => {
    const list: ForwardDestination[] = [];
    for (const s of servers) {
      for (const c of channels) {
        if (c.serverId === s.id && c.type !== 'voice') {
          list.push({
            targetType: 'channel',
            targetId: c.id,
            label: `${s.name} · #${c.name}`,
          });
        }
      }
    }
    for (const t of dmThreads) {
      const peerId = t.participantIds.find((id) => id !== currentUser?.id);
      const peer = peerId ? usersMap.get(peerId) : undefined;
      if (peer) {
        list.push({
          targetType: 'dm',
          targetId: t.id,
          label: `DM · @${peer.username}`,
        });
      }
    }
    for (const g of groupDms) {
      list.push({
        targetType: 'group_dm',
        targetId: g.id,
        label: `Group · ${g.name}`,
      });
    }
    return list;
  }, [servers, channels, dmThreads, groupDms, usersMap, currentUser?.id]);

  // Global search results across servers, channels, users/DMs, and loaded messages
  const globalSearchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return { servers: [], channels: [], users: [], messages: [] };
    const matchedServers = servers.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 5);
    const matchedChannels = channels
      .filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 8)
      .map((c) => ({
        channel: c,
        server: servers.find((s) => s.id === c.serverId),
      }));
    const matchedUsers = users
      .filter((u) => u.id !== currentUser?.id && u.username.toLowerCase().includes(q))
      .slice(0, 6);
    const matchedMessages: MessageRecord[] = [];
    for (const list of Object.values(messagesByTarget)) {
      for (const m of list) {
        if (m.content.toLowerCase().includes(q)) {
          matchedMessages.push(m);
          if (matchedMessages.length >= 10) break;
        }
      }
      if (matchedMessages.length >= 10) break;
    }
    return {
      servers: matchedServers,
      channels: matchedChannels,
      users: matchedUsers,
      messages: matchedMessages,
    };
  }, [globalSearchQuery, servers, channels, users, currentUser?.id, messagesByTarget]);

  if (booting) {
    return (
      <div className="min-h-screen bg-[#111214] flex items-center justify-center text-zinc-300">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-[#6D5DF6]" />
          <span>Connecting to NEXORA CHAT...</span>
        </div>
      </div>
    );
  }

  if (bootError && !currentUser) {
    return (
      <div className="min-h-screen bg-[#111214] flex items-center justify-center p-6 text-zinc-200">
        <div className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-6 space-y-4 text-center">
          <h1 className="font-display text-lg font-bold text-white">Connection Interrupted</h1>
          <p className="text-sm text-zinc-400">{bootError}</p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setBooting(true);
                void loadWorkspace();
              }}
              className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-semibold cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        onAuthenticated={(user) => {
          currentUserRef.current = user;
          clearSavedNavState();
          navHydratedForUserRef.current = user.id;
          setActiveSpace('home');
          setActiveHomeTarget('overview');
          setCurrentUser(user);
          setBootError(null);
          void loadWorkspace();
        }}
      />
    );
  }

  const pendingIncomingCount = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === currentUser.id
  ).length;

  const totalDmUnread =
    dmThreads.reduce((sum, t) => sum + (unreadCounts[t.id] || 0), 0) +
    groupDms.reduce((sum, g) => sum + (unreadCounts[g.id] || 0), 0);
  const homeBadge = totalDmUnread + pendingIncomingCount;
  const unreadAlertsCount = notificationAlerts.filter((a) => !a.read).length;

  const serverMembers = activeServer
    ? activeServer.memberIds
        .map((id) => usersMap.get(id))
        .filter((u): u is PublicUser => Boolean(u))
    : [];
  const onlineMembers = serverMembers
    .filter((u) => u.effectiveStatus !== 'offline')
    .sort((a, b) => a.username.localeCompare(b.username));
  const offlineMembers = serverMembers
    .filter((u) => u.effectiveStatus === 'offline')
    .sort((a, b) => a.username.localeCompare(b.username));

  const sortedDmThreads = [...dmThreads].sort((a, b) =>
    b.lastMessageAt.localeCompare(a.lastMessageAt)
  );
  const sortedGroupDms = [...groupDms].sort((a, b) =>
    b.lastMessageAt.localeCompare(a.lastMessageAt)
  );

  const dmPeer = activeDmThread
    ? usersMap.get(
        activeDmThread.participantIds.find((id) => id !== currentUser.id) || ''
      )
    : undefined;

  const currentTypingUsernames = currentChatTarget
    ? Object.values(typingByTarget[currentChatTarget.id] || {}).map((t) => t.username)
    : [];

  const joinedVoiceChannel = joinedVoiceChannelId
    ? channels.find((c) => c.id === joinedVoiceChannelId)
    : undefined;

  // Group channels by categories for activeServer
  const uncategorizedChannels = activeServerChannels.filter(
    (c) => !c.categoryId || !activeServerCategories.some((cat) => cat.id === c.categoryId)
  );

  const renderChannelRow = (chn: ChannelRecord) => {
    const isVoice = chn.type === 'voice';
    const isSelected = isVoice ? joinedVoiceChannelId === chn.id : activeChannel?.id === chn.id;
    const unread = unreadCounts[chn.id] || 0;
    const voiceMembers = isVoice ? voiceOccupancy[chn.id] || [] : [];

    return (
      <div key={chn.id} className="space-y-1">
        <div
          className={`group flex items-center justify-between rounded-xl px-2.5 py-2 transition-colors ${
            isSelected
              ? isVoice
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                : 'bg-[#262830] text-white'
              : unread > 0
              ? 'text-white font-semibold hover:bg-white/[0.04]'
              : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (!activeServer) return;
              if (isVoice) {
                if (joinedVoiceChannelId === chn.id) {
                  setActiveCall({
                    callId: `vc_${chn.id}`,
                    scope: 'voice_channel',
                    targetId: chn.id,
                    title: `${activeServer.name} · ${chn.name}`,
                    mediaMode: 'audio',
                    isCaller: true,
                  });
                } else {
                  startCall('voice_channel', chn.id, `${activeServer.name} · ${chn.name}`, 'audio');
                }
                setMobileNavOpen(false);
              } else {
                handleSelectChannel(activeServer.id, chn.id);
              }
            }}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            {isVoice ? (
              <Volume2
                className={`w-4 h-4 shrink-0 ${
                  joinedVoiceChannelId === chn.id ? 'text-emerald-400' : 'text-cyan-400/80'
                }`}
              />
            ) : chn.permission === 'owner_only' ? (
              <Lock className="w-4 h-4 text-[#6D5DF6] shrink-0" />
            ) : (
              <Hash className="w-4 h-4 text-zinc-500 shrink-0" />
            )}
            <span className="text-sm truncate">{chn.name}</span>
            {chn.isTemporary && (
              <span className="text-[9px] px-1 py-0.5 rounded bg-amber-500/15 text-amber-300 shrink-0">
                TEMP
              </span>
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {unread > 0 && !isVoice && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#6D5DF6] text-white text-[10px] font-mono-tabular">
                {unread}
              </span>
            )}
            {activeServer && activeServer.ownerId === currentUser.id && (
              <button
                type="button"
                onClick={() => setChannelModal({ serverId: activeServer.id, channel: chn })}
                title="Channel Settings"
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Connected voice room participants */}
        {isVoice && voiceMembers.length > 0 && (
          <div className="pl-6 pr-2 space-y-1">
            {voiceMembers.map((uid) => {
              const member = usersMap.get(uid);
              if (!member) return null;
              return (
                <div key={uid} className="flex items-center gap-2 py-0.5 text-xs text-zinc-300">
                  <Avatar
                    src={member.avatarUrl}
                    username={member.username}
                    size="xs"
                    decoration={member.avatarDecoration}
                    frameId={member.equippedItems?.avatarFrameId}
                    animatedDecorationId={member.equippedItems?.animatedDecorationId}
                    catalogMap={catalogMap}
                  />
                  <span className="truncate">{member.username}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Navigation Column Content (reused across desktop & mobile slide-over drawer)
  const navigationColumns = (
    <div className="flex h-full shrink-0">
      {/* Column 1: Server & Space Rail (72px) */}
      <nav
        aria-label="Servers and Spaces"
        className="w-[72px] h-full bg-[#111214] border-r border-white/[0.06] flex flex-col items-center py-3 gap-2.5 overflow-y-auto shrink-0"
      >
        {/* Home / Direct Messages */}
        <div className="relative group flex items-center justify-center w-full">
          {activeSpace === 'home' && (
            <span className="absolute left-0 w-1 h-8 rounded-r-full bg-white" />
          )}
          <button
            type="button"
            onClick={() =>
              safeNavigate(() => {
                setActiveSpace('home');
                setActiveHomeTarget('overview');
                setMobileNavOpen(false);
              })
            }
            title="NEXORA Home & Direct Messages"
            className={`w-12 h-12 rounded-2xl overflow-hidden transition-all flex items-center justify-center border cursor-pointer ${
              activeSpace === 'home'
                ? 'rounded-xl ring-2 ring-[#6D5DF6] border-transparent'
                : 'border-white/10 hover:rounded-xl hover:border-white/25'
            }`}
          >
            <img
              src={BRAND_MARK_URL}
              alt="NEXORA Home"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </button>
          {homeBadge > 0 && (
            <span className="absolute -bottom-0.5 right-2.5 px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-mono-tabular font-bold flex items-center justify-center border-2 border-[#111214]">
              {homeBadge > 99 ? '99+' : homeBadge}
            </span>
          )}
        </div>

        <div className="w-8 h-[1px] bg-white/10 my-0.5 shrink-0" />

        {/* Server Icons */}
        {servers.map((srv) => {
          const isActive = activeSpace === srv.id;
          const srvChannels = channels.filter((c) => c.serverId === srv.id);
          const srvUnread = srvChannels.reduce((sum, c) => sum + (unreadCounts[c.id] || 0), 0);

          return (
            <div key={srv.id} className="relative group flex items-center justify-center w-full">
              <span
                className={`absolute left-0 w-1 rounded-r-full bg-white transition-all ${
                  isActive ? 'h-8' : srvUnread > 0 ? 'h-2.5' : 'h-0 group-hover:h-4'
                }`}
              />
              <button
                type="button"
                onClick={() => handleSelectServer(srv.id)}
                title={srv.name}
                style={{ backgroundColor: srv.iconUrl ? '#18191D' : srv.iconColor }}
                className={`w-12 h-12 overflow-hidden flex items-center justify-center font-display font-bold text-sm text-white transition-all cursor-pointer ${
                  isActive
                    ? 'rounded-xl ring-2 ring-white/80'
                    : 'rounded-3xl hover:rounded-xl opacity-90 hover:opacity-100'
                }`}
              >
                {srv.iconUrl ? (
                  <img
                    src={srv.iconUrl}
                    alt={srv.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  srv.name.slice(0, 2).toUpperCase()
                )}
              </button>
              {srvUnread > 0 && (
                <span className="absolute -bottom-0.5 right-2.5 px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-mono-tabular font-bold flex items-center justify-center border-2 border-[#111214]">
                  {srvUnread > 99 ? '99+' : srvUnread}
                </span>
              )}
            </div>
          );
        })}

        {/* Create / Join Server Button */}
        <button
          type="button"
          onClick={() => setServerModal({ mode: 'create_or_join' })}
          title="Create or Join Server"
          aria-label="Create or Join Server"
          className="w-12 h-12 rounded-3xl hover:rounded-xl bg-[#1B1C21] hover:bg-[#6D5DF6] border border-white/10 hover:border-transparent text-[#6D5DF6] hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-5 h-5" />
        </button>

        {/* 16-Section Ecosystem Navigation Rail */}
        <div className="mt-auto pt-2 border-t border-white/10 w-full flex flex-col items-center gap-2">
          {[
            { id: 'messages', label: 'Messages & DMs', icon: MessageSquare, color: 'text-sky-300' },
            { id: 'friends', label: 'Friends & Family Groups', icon: Users, color: 'text-[#8E82FF]' },
            { id: 'communities', label: 'Communities & Map', icon: Compass, color: 'text-emerald-300' },
            { id: 'universe', label: 'NEXORA Universe', icon: Orbit, color: 'text-violet-300' },
            { id: 'gaming', label: 'Gaming & Arcade', icon: Gamepad2, color: 'text-cyan-300' },
            { id: 'ai_studio', label: 'AI Studio & Bots', icon: Bot, color: 'text-[#22D3EE]' },
            { id: 'creator_studio', label: 'Creator Studio', icon: Palette, color: 'text-amber-300' },
            { id: 'marketplace', label: 'Marketplace & Auctions', icon: Sparkles, color: 'text-[#A59BFF]' },
            { id: 'wallet', label: 'NEXORA Wallet & Topup', icon: Wallet, color: 'text-blue-300' },
            { id: 'cloud', label: 'NEXORA Cloud Drive', icon: HardDrive, color: 'text-emerald-300' },
            { id: 'events', label: 'Events & XP Hub', icon: Trophy, color: 'text-amber-300' },
            { id: 'mini_apps', label: 'Mini Apps & OS', icon: AppWindow, color: 'text-cyan-300' },
            { id: 'feature_lab', label: 'Feature Lab (1,200+)', icon: FlaskConical, color: 'text-[#22D3EE]' },
            { id: 'notifications', label: 'Notifications', icon: Bell, color: 'text-rose-300' },
            { id: 'settings', label: 'Settings & Passport', icon: Settings, color: 'text-zinc-300' },
            { id: 'owner', label: 'Owner Governance', icon: Shield, color: 'text-[#8E82FF]' },
          ].map((navItem) => {
            const Icon = navItem.icon;
            const isSelected =
              activeSpace === navItem.id ||
              (navItem.id === 'friends' && (activeSpace === 'constellation' || activeSpace === 'capsules' || (activeSpace === 'home' && activeHomeTarget === 'friends'))) ||
              (navItem.id === 'communities' && activeSpace === 'discover') ||
              (navItem.id === 'gaming' && activeSpace === 'cards') ||
              (navItem.id === 'ai_studio' && activeSpace === 'edu_ai') ||
              (navItem.id === 'marketplace' && activeSpace === 'store') ||
              (navItem.id === 'wallet' && activeSpace === 'topup') ||
              (navItem.id === 'events' && activeSpace === 'hub') ||
              (navItem.id === 'settings' && (activeSpace === 'support' || activeSpace === 'download'));

            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() =>
                  safeNavigate(() => {
                    if (navItem.id === 'messages') {
                      setActiveSpace('home');
                      const firstDm = dmThreads[0]?.id || groupDms[0]?.id || 'overview';
                      setActiveHomeTarget(firstDm);
                    } else if (navItem.id === 'owner') {
                      setOwnerInitialTab(undefined);
                      setActiveSpace('owner');
                    } else if (navItem.id === 'marketplace') {
                      setStoreHighlightSku(null);
                      setActiveSpace('marketplace');
                    } else {
                      setActiveSpace(navItem.id);
                    }
                    setMobileNavOpen(false);
                  })
                }
                title={navItem.label}
                aria-label={navItem.label}
                className={`relative w-11 h-11 flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                  isSelected
                    ? 'rounded-xl bg-gradient-to-br from-[#6D5DF6] to-[#06B6D4] border-transparent text-white'
                    : `rounded-2xl hover:rounded-xl bg-[#1B1C21] border-white/10 ${navItem.color} hover:text-white hover:border-[#6D5DF6]/50`
                }`}
              >
                <Icon className="w-4 h-4" />
                {navItem.id === 'notifications' && unreadAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-[#111214]" />
                )}
              </button>
            );
          })}

          {/* Quick Theme Mode Toggle */}
          <button
            type="button"
            onClick={() => handleSetThemeMode(uiPrefs.themeMode === 'dark' ? 'light' : 'dark')}
            title={uiPrefs.themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Light/Dark Theme"
            className="w-11 h-11 flex items-center justify-center rounded-2xl hover:rounded-xl bg-[#1B1C21] border border-white/10 text-amber-300 hover:text-white cursor-pointer shrink-0"
          >
            {uiPrefs.themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </nav>

      {/* Column 2: Channel / DM Sidebar (248px) */}
      {(activeSpace === 'home' || Boolean(activeServer)) && (
        <aside className="w-[248px] h-full bg-[#16171B] border-r border-white/[0.06] flex flex-col shrink-0">
          {activeSpace === 'home' ? (
            <>
              <div className="h-[52px] shrink-0 px-3.5 flex items-center justify-between border-b border-white/[0.06]">
                <span className="font-display font-bold text-sm text-white tracking-tight">
                  NEXORA CHAT
                </span>
                <button
                  type="button"
                  onClick={() => setServerModal({ mode: 'create_or_join' })}
                  title="Join or Create Server"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Quick Utility Row */}
              <div className="px-2.5 pt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGlobalSearchOpen(true)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-xs text-zinc-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span className="truncate">Search (Ctrl+K)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  title="Notifications"
                  className="relative p-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-zinc-300 hover:text-white cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {unreadAlertsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAiDrawerOpen(true)}
                  title="NEXORA AI Assistant"
                  className="p-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-cyan-300 hover:text-white cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCallHistory(true)}
                  title="Call History"
                  className="p-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-zinc-300 hover:text-white cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
                {/* 24h Profile Stories Strip */}
                <div className="space-y-1.5">
                  <div className="px-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-400">
                    <span>24h Stories</span>
                    <button
                      type="button"
                      onClick={() => setStoryModalState({ open: true, startWithCreate: true })}
                      className="text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      + Post
                    </button>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 px-1">
                    <button
                      type="button"
                      onClick={() => {
                        const myStories = stories.filter((s) => s.userId === currentUser.id);
                        setStoryModalState({
                          open: true,
                          initialUserId: myStories.length > 0 ? currentUser.id : undefined,
                          startWithCreate: myStories.length === 0,
                        });
                      }}
                      title="Your Story"
                      className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Avatar
                        src={currentUser.avatarUrl}
                        username={currentUser.username}
                        size="sm"
                        hasStory={stories.some((s) => s.userId === currentUser.id)}
                        hasUnviewedStory={stories.some((s) => s.userId === currentUser.id && !s.hasViewed)}
                      />
                      <span className="text-[10px] text-zinc-400 max-w-[44px] truncate">You</span>
                    </button>
                    {Array.from(new Set(stories.map((s) => s.userId)))
                      .filter((uid) => uid !== currentUser.id)
                      .map((uid) => {
                        const u = usersMap.get(uid);
                        if (!u) return null;
                        const userStories = stories.filter((s) => s.userId === uid);
                        return (
                          <button
                            key={uid}
                            type="button"
                            onClick={() =>
                              setStoryModalState({ open: true, initialUserId: uid, startWithCreate: false })
                            }
                            title={`${u.username}'s Story`}
                            className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Avatar
                              src={u.avatarUrl}
                              username={u.username}
                              size="sm"
                              hasStory
                              hasUnviewedStory={userStories.some((s) => !s.hasViewed)}
                            />
                            <span className="text-[10px] text-zinc-300 max-w-[44px] truncate">
                              {u.username}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    safeNavigate(() => {
                      setActiveHomeTarget('overview');
                      setMobileNavOpen(false);
                    })
                  }
                  className={`w-full px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                    activeHomeTarget === 'overview'
                      ? 'bg-[#262830] text-white'
                      : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Home className="w-4 h-4 text-[#22D3EE]" />
                    <span>Home</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    safeNavigate(() => {
                      setActiveHomeTarget('friends');
                      setMobileNavOpen(false);
                    })
                  }
                  className={`w-full px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                    activeHomeTarget === 'friends'
                      ? 'bg-[#262830] text-white'
                      : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-[#6D5DF6]" />
                    <span>Friends</span>
                  </span>
                  {pendingIncomingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono-tabular">
                      {pendingIncomingCount}
                    </span>
                  )}
                </button>

                {/* Group DMs Section */}
                <div className="space-y-1">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-semibold text-zinc-400">
                    <span>Group DMs</span>
                    <button
                      type="button"
                      onClick={() => setGroupDmModal({ mode: 'create' })}
                      title="New Group DM"
                      className="hover:text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {sortedGroupDms.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setGroupDmModal({ mode: 'create' })}
                      className="w-full px-2.5 py-2 rounded-xl border border-dashed border-white/10 text-xs text-zinc-500 hover:text-zinc-300 hover:border-white/20 text-left cursor-pointer"
                    >
                      + Create a Group DM
                    </button>
                  ) : (
                    sortedGroupDms.map((grp) => {
                      const unread = unreadCounts[grp.id] || 0;
                      const active = activeHomeTarget === grp.id;
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => handleSelectDm(grp.id)}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#262830] text-white'
                              : unread > 0
                              ? 'text-white font-semibold hover:bg-white/[0.04]'
                              : 'text-zinc-300 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#6D5DF6] to-[#06B6D4] flex items-center justify-center shrink-0">
                              <Users className="w-4 h-4 text-white" />
                            </div>
                            <div className="min-w-0 text-left">
                              <div className="text-xs font-medium truncate">{grp.name}</div>
                              <div className="text-[10px] text-zinc-500">
                                {grp.participantIds.length} members
                              </div>
                            </div>
                          </div>
                          {unread > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#6D5DF6] text-white text-[10px] font-mono-tabular shrink-0">
                              {unread}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Direct Messages Section */}
                <div className="space-y-1">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-semibold text-zinc-400">
                    <span>Direct Messages</span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveHomeTarget('friends');
                        setMobileNavOpen(false);
                      }}
                      title="Find Friends"
                      className="hover:text-white cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {sortedDmThreads.length === 0 ? (
                    <p className="px-2.5 py-3 text-xs text-zinc-500 leading-relaxed">
                      No direct messages yet. Add friends or message a server member to start chatting.
                    </p>
                  ) : (
                    sortedDmThreads.map((thread) => {
                      const otherId = thread.participantIds.find((id) => id !== currentUser.id);
                      const peer = otherId ? usersMap.get(otherId) : undefined;
                      if (!peer) return null;
                      const unread = unreadCounts[thread.id] || 0;
                      const active = activeHomeTarget === thread.id;

                      return (
                        <button
                          key={thread.id}
                          type="button"
                          onClick={() => handleSelectDm(thread.id)}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#262830] text-white'
                              : unread > 0
                              ? 'text-white font-semibold hover:bg-white/[0.04]'
                              : 'text-zinc-300 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              src={peer.avatarUrl}
                              username={peer.username}
                              size="sm"
                              status={peer.effectiveStatus}
                              showStatus
                              decoration={peer.avatarDecoration}
                              frameId={peer.equippedItems?.avatarFrameId}
                              animatedDecorationId={peer.equippedItems?.animatedDecorationId}
                              catalogMap={catalogMap}
                              hasStory={stories.some((s) => s.userId === peer.id)}
                              hasUnviewedStory={stories.some((s) => s.userId === peer.id && !s.hasViewed)}
                              onStoryClick={() =>
                                setStoryModalState({ open: true, initialUserId: peer.id, startWithCreate: false })
                              }
                            />
                            <NameText
                              username={peer.username}
                              effect={peer.nameEffect}
                              nameColorId={peer.equippedItems?.nameColorId}
                              usernameEffectId={peer.equippedItems?.usernameEffectId}
                              catalogMap={catalogMap}
                              className="text-sm truncate"
                            />
                          </div>
                          {unread > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#6D5DF6] text-white text-[10px] font-mono-tabular shrink-0">
                              {unread}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : activeServer ? (
            <>
              {/* Server Header */}
              <div className="h-[52px] shrink-0 px-3.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-display font-bold text-sm text-white truncate">
                    {activeServer.name}
                  </span>
                  {activeServer.verifiedBadge && (
                    <BadgeCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStudioServer(activeServer)}
                    title="NEXORA Server Studio"
                    className="p-1.5 rounded-lg text-cyan-300 hover:text-white hover:bg-white/5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setServerModal({ mode: 'settings', server: activeServer })
                    }
                    title="Server Settings & Invite Code"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  {activeServer.ownerId !== currentUser.id && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.leaveServer(activeServer.id);
                        setServers((prev) => prev.filter((s) => s.id !== activeServer.id));
                        setActiveSpace('home');
                      }}
                      title="Leave Server"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Optional Server Banner + Quick Utilities */}
              {activeServer.bannerUrl && (
                <div className="h-20 w-full relative overflow-hidden shrink-0 border-b border-white/[0.06]">
                  <img
                    src={activeServer.bannerUrl}
                    alt={`${activeServer.name} banner`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#16171B] to-transparent" />
                </div>
              )}

              <div className="px-2.5 pt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGlobalSearchOpen(true)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-xs text-zinc-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span className="truncate">Search</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(true);
                    setNotificationAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
                  }}
                  title="Notifications"
                  className="relative p-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-zinc-300 hover:text-white cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {unreadAlertsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAiDrawerOpen(true)}
                  title="NEXORA AI Assistant"
                  className="p-1.5 rounded-lg bg-[#111214] border border-white/[0.06] text-cyan-300 hover:text-white cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Invite & Boost Strip */}
              <div className="px-3 pt-2.5 pb-1 space-y-1.5">
                {activeServer.status !== 'active' && (
                  <div className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-[11px] font-medium text-rose-300 capitalize">
                    Status: {activeServer.status}
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setServerModal({ mode: 'settings', server: activeServer })}
                    className="flex-1 px-2.5 py-1.5 rounded-xl bg-[#111214] border border-white/[0.06] hover:border-[#6D5DF6]/40 flex items-center justify-between text-[11px] transition-colors cursor-pointer"
                  >
                    <span className="text-zinc-400">Invite</span>
                    <span className="font-mono-tabular font-semibold text-[#8E82FF]">
                      {activeServer.inviteCode}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioServer(activeServer)}
                    title="Boost & Studio"
                    className="px-2 py-1.5 rounded-xl bg-[#111214] border border-white/[0.06] hover:border-cyan-400/40 flex items-center gap-1 text-[11px] text-cyan-300 cursor-pointer"
                  >
                    <Rocket className="w-3 h-3" />
                    <span className="font-mono-tabular">L{activeServer.boostLevel || 0}</span>
                  </button>
                </div>
              </div>

              {/* Categorized Channels List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
                <div className="px-2 py-1 flex items-center justify-between text-xs font-medium text-zinc-400">
                  <span>Channels</span>
                  {activeServer.ownerId === currentUser.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setChannelModal({ serverId: activeServer.id, channel: null })
                      }
                      title="Create Channel"
                      className="p-1 rounded hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {activeServerCategories.map((cat) => {
                  const catChannels = activeServerChannels.filter(
                    (c) => c.categoryId === cat.id
                  );
                  const isCollapsed = Boolean(collapsedCategories[cat.id]);
                  return (
                    <div key={cat.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedCategories((prev) => ({
                            ...prev,
                            [cat.id]: !isCollapsed,
                          }))
                        }
                        className="w-full px-1.5 py-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                        <span className="truncate">{cat.name}</span>
                      </button>
                      {!isCollapsed && (
                        <div className="space-y-0.5">{catChannels.map(renderChannelRow)}</div>
                      )}
                    </div>
                  );
                })}

                {uncategorizedChannels.length > 0 && (
                  <div className="space-y-0.5">
                    {activeServerCategories.length > 0 && (
                      <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                        General
                      </div>
                    )}
                    {uncategorizedChannels.map(renderChannelRow)}
                  </div>
                )}
              </div>
            </>
          ) : null}

          {/* Active Voice Room Strip */}
          {joinedVoiceChannel && (
            <div className="px-3 py-2 bg-emerald-500/10 border-t border-emerald-500/20 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveCall({
                    callId: `vc_${joinedVoiceChannel.id}`,
                    scope: 'voice_channel',
                    targetId: joinedVoiceChannel.id,
                    title: joinedVoiceChannel.name,
                    mediaMode: 'audio',
                    isCaller: true,
                  })
                }
                className="min-w-0 text-left cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                  <Mic className="w-3 h-3" />
                  <span>Voice Connected</span>
                </div>
                <div className="text-[11px] text-zinc-300 truncate">{joinedVoiceChannel.name}</div>
              </button>
              <button
                type="button"
                onClick={leaveVoiceChannel}
                title="Disconnect Voice"
                className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Pinned User Profile Bar */}
          <div className="shrink-0 p-2.5 border-t border-white/[0.06] bg-[#131418]">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="w-full p-2 rounded-xl hover:bg-white/[0.05] flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  src={currentUser.avatarUrl}
                  username={currentUser.username}
                  size="sm"
                  status={currentUser.statusPreference}
                  showStatus
                  decoration={currentUser.avatarDecoration}
                  frameId={currentUser.equippedItems?.avatarFrameId}
                  animatedDecorationId={currentUser.equippedItems?.animatedDecorationId}
                  catalogMap={catalogMap}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1 min-w-0">
                    <NameText
                      username={currentUser.username}
                      effect={currentUser.nameEffect}
                      nameColorId={currentUser.equippedItems?.nameColorId}
                      usernameEffectId={currentUser.equippedItems?.usernameEffectId}
                      catalogMap={catalogMap}
                      className="text-xs font-semibold truncate block"
                    />
                    {currentUser.equippedItems?.badgeIds?.[0] && (
                      <DecorationBadgeChip
                        badgeId={currentUser.equippedItems.badgeIds[0]}
                        catalogMap={catalogMap}
                        size="xs"
                      />
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {currentUser.customStatusText
                      ? `${currentUser.customStatusEmoji || ''} ${currentUser.customStatusText}`.trim()
                      : currentUser.bio ||
                        (currentUser.statusPreference === 'offline'
                          ? 'Invisible'
                          : currentUser.statusPreference)}
                  </div>
                </div>
              </div>
              <Settings className="w-4 h-4 text-zinc-400 shrink-0" />
            </button>
          </div>
        </aside>
      )}
    </div>
  );

  // Member List Content
  const memberListPanel = activeServer ? (
    <div className="w-[240px] h-full bg-[#16171B] border-l border-white/[0.06] flex flex-col shrink-0">
      <div className="h-[52px] shrink-0 px-4 flex items-center justify-between border-b border-white/[0.06]">
        <span className="font-display font-semibold text-xs text-zinc-300 font-mono-tabular">
          Members — {serverMembers.length}
        </span>
        <button
          type="button"
          onClick={() => setMobileMembersOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {onlineMembers.length > 0 && (
          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-zinc-400 font-mono-tabular">
              Online — {onlineMembers.length}
            </div>
            {onlineMembers.map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => setInspectedUser(member)}
                className="w-full px-2 py-1.5 rounded-xl hover:bg-white/[0.05] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <Avatar
                  src={member.avatarUrl}
                  username={member.username}
                  size="sm"
                  status={member.effectiveStatus}
                  showStatus
                  decoration={member.avatarDecoration}
                  frameId={member.equippedItems?.avatarFrameId}
                  animatedDecorationId={member.equippedItems?.animatedDecorationId}
                  catalogMap={catalogMap}
                  hasStory={stories.some((s) => s.userId === member.id)}
                  hasUnviewedStory={stories.some((s) => s.userId === member.id && !s.hasViewed)}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <NameText
                      username={member.username}
                      effect={member.nameEffect}
                      nameColorId={member.equippedItems?.nameColorId}
                      usernameEffectId={member.equippedItems?.usernameEffectId}
                      catalogMap={catalogMap}
                      className="text-sm font-medium truncate"
                    />
                    {activeServer.ownerId === member.id && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    {member.equippedItems?.badgeIds?.[0] && (
                      <DecorationBadgeChip
                        badgeId={member.equippedItems.badgeIds[0]}
                        catalogMap={catalogMap}
                        size="xs"
                      />
                    )}
                    <RankBadges rankIds={member.rankIds} ranks={ranks} maxCount={1} />
                  </div>
                  {(member.customStatusText || member.bio) && (
                    <div className="text-[11px] text-zinc-400 truncate">
                      {member.customStatusText
                        ? `${member.customStatusEmoji || ''} ${member.customStatusText}`.trim()
                        : member.bio}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}

        {offlineMembers.length > 0 && (
          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-zinc-500 font-mono-tabular">
              Offline — {offlineMembers.length}
            </div>
            {offlineMembers.map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => setInspectedUser(member)}
                className="w-full px-2 py-1.5 rounded-xl hover:bg-white/[0.04] flex items-center gap-2.5 text-left opacity-65 hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Avatar
                  src={member.avatarUrl}
                  username={member.username}
                  size="sm"
                  status="offline"
                  showStatus
                  decoration={member.avatarDecoration}
                  frameId={member.equippedItems?.avatarFrameId}
                  animatedDecorationId={member.equippedItems?.animatedDecorationId}
                  catalogMap={catalogMap}
                />
                <div className="min-w-0 flex-1 flex items-center gap-1.5">
                  <NameText
                    username={member.username}
                    effect={member.nameEffect}
                    nameColorId={member.equippedItems?.nameColorId}
                    usernameEffectId={member.equippedItems?.usernameEffectId}
                    catalogMap={catalogMap}
                    className="text-sm truncate"
                  />
                  {activeServer.ownerId === member.id && (
                    <Crown className="w-3.5 h-3.5 text-amber-400/70 shrink-0" />
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div
      className={`h-screen w-screen overflow-hidden bg-[#111214] text-[#F2F3F5] flex relative pb-14 lg:pb-0 ${
        uiPrefs.themeMode === 'light' ? 'nx-light-shell' : ''
      }`}
    >
      {/* Desktop Left Columns */}
      <div className="hidden lg:flex h-full">{navigationColumns}</div>

      {/* Mobile Left Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="relative z-10 h-full flex">{navigationColumns}</div>
          <div
            className="flex-1 bg-black/70 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Center Viewport Column (includes Offline, Maintenance & Emergency Banners) */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {!isOnline && (
          <div className="px-4 py-2 bg-amber-500/20 border-b border-amber-500/40 text-xs text-amber-200 text-center font-medium">
            You are offline. Cached interface remains available; live messages resume when reconnected.
          </div>
        )}
        {platformConfig?.maintenanceMode && (
          <div className="px-4 py-2 bg-rose-500/20 border-b border-rose-500/40 text-xs text-rose-200 text-center font-medium">
            {platformConfig.maintenanceMessage}
          </div>
        )}
        <EmergencyAlertBanner
          alerts={emergencyAlerts}
          onAlertUpdated={(alertId) =>
            setEmergencyAlerts((prev) => prev.filter((a) => a.id !== alertId))
          }
        />

        {(activeSpace === 'discover' || activeSpace === 'edu_ai' || activeSpace === 'download') && (
          <div className="lg:hidden h-[48px] shrink-0 px-3 flex items-center gap-2 border-b border-white/[0.06] bg-[#16171B]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-bold text-sm text-white">
              {activeSpace === 'discover'
                ? 'Discover Communities'
                : activeSpace === 'edu_ai'
                ? 'NEXORA Study AI Tutor'
                : 'Download Android APK'}
            </span>
          </div>
        )}

      {activeSpace === 'owner' ? (
        <OwnerDashboard
          currentUser={currentUser}
          onUserUpdated={(u) => setCurrentUser(u)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          ranks={ranks}
          onRanksUpdated={(next) => setRanks(next)}
          onApkUpdated={(apk) => setApkRelease(apk)}
          onEmergencyChanged={() => {
            void api.getEmergencyAlerts().then((res) => setEmergencyAlerts(res.alerts)).catch(() => {});
          }}
          onCatalogChanged={() => void refreshStoreCatalog()}
          onPlatformConfigChanged={(cfg) => setPlatformConfig(cfg)}
          initialTab={ownerInitialTab}
        />
      ) : activeSpace === 'friends' || activeSpace === 'constellation' || activeSpace === 'capsules' ? (
        <FriendsGroupsView
          key={activeSpace}
          initialTab={
            activeSpace === 'constellation'
              ? 'constellation'
              : activeSpace === 'capsules'
              ? 'capsules'
              : 'friends'
          }
          currentUser={currentUser}
          usersMap={usersMap}
          friendships={friendships}
          acceptedFriends={acceptedFriends}
          blockedUserIds={blockedUserIds}
          servers={servers}
          ranks={ranks}
          catalogMap={catalogMap}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onInspectUser={(u) => setInspectedUser(u)}
          onBlockChanged={(ids) => setBlockedUserIds(ids)}
          onOpenDm={(thread, targetUser) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setDmThreads((prev) =>
              prev.some((t) => t.id === thread.id) ? prev : [...prev, thread]
            );
            setActiveSpace('home');
            setActiveHomeTarget(thread.id);
          }}
          onStartDmWithUser={(targetUser) => {
            void api.openDm(targetUser.id).then((res) => {
              setUsers((prev) =>
                prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
              );
              setDmThreads((prev) =>
                prev.some((t) => t.id === res.thread.id) ? prev : [...prev, res.thread]
              );
              setActiveSpace('home');
              setActiveHomeTarget(res.thread.id);
            });
          }}
          onStartCall={(targetUser, mediaMode) => {
            void api.openDm(targetUser.id).then((res) => {
              setDmThreads((prev) =>
                prev.some((t) => t.id === res.thread.id) ? prev : [...prev, res.thread]
              );
              startCall('dm', res.thread.id, targetUser.username, mediaMode);
            });
          }}
          onFriendshipAdded={(fr, targetUser, dmThread) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setFriendships((prev) =>
              prev.some((f) => f.id === fr.id) ? prev : [...prev, fr]
            );
            if (dmThread) {
              setDmThreads((prev) =>
                prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
              );
            }
          }}
          onFriendshipAccepted={(fr, dmThread) => {
            setFriendships((prev) => prev.map((f) => (f.id === fr.id ? fr : f)));
            setDmThreads((prev) =>
              prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
            );
          }}
          onFriendshipRemoved={(friendshipId) => {
            setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
          }}
        />
      ) : activeSpace === 'communities' || activeSpace === 'discover' || activeSpace === 'events' || activeSpace === 'hub' ? (
        <CommunitiesEcosystemView
          key={activeSpace === 'events' || activeSpace === 'hub' ? 'events_hub' : 'discover'}
          initialTab={activeSpace === 'events' || activeSpace === 'hub' ? 'events_hub' : 'discover'}
          currentUser={currentUser}
          servers={servers}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onServerJoined={async (serverId) => {
            await loadWorkspace();
            setActiveSpace(serverId);
          }}
          onUserUpdated={(u) => setCurrentUser(u)}
        />
      ) : activeSpace === 'universe' ? (
        <UniverseView
          currentUser={currentUser}
          users={users}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onEnteredServer={(srv) => handleSelectServer(srv.id)}
          onRefreshWorkspace={async () => {
            await loadWorkspace();
          }}
        />
      ) : activeSpace === 'gaming' || activeSpace === 'cards' ? (
        <GamingEcosystemView
          key={activeSpace}
          initialTab={activeSpace === 'cards' ? 'cards' : 'arcade'}
          currentUser={currentUser}
          acceptedFriends={acceptedFriends}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onUserUpdated={(u) => setCurrentUser(u)}
        />
      ) : activeSpace === 'ai_studio' || activeSpace === 'edu_ai' ? (
        <AiEcosystemView
          key={activeSpace}
          initialTab={activeSpace === 'edu_ai' ? 'study_ai' : 'companion'}
          currentUser={currentUser}
          servers={servers}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'creator_studio' ? (
        <CreatorStudioView
          currentUser={currentUser}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'marketplace' || activeSpace === 'store' ? (
        <MarketplaceHubView
          currentUser={currentUser}
          acceptedFriends={acceptedFriends}
          highlightSku={storeHighlightSku}
          pendingSessionId={pendingCheckoutSessionId}
          onClearPendingSession={() => {
            setPendingCheckoutSessionId(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
          onUserUpdated={(u) => setCurrentUser(u)}
          onCatalogChanged={() => void refreshStoreCatalog()}
          onOpenCustomize={() => setProfileModalOpen(true)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenWallet={() => setActiveSpace('wallet')}
        />
      ) : activeSpace === 'topup' ? (
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <div className="px-4 py-2 bg-[#16171B] border-b border-white/[0.06] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSpace('wallet')}
              className="px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-zinc-300 hover:text-white cursor-pointer"
            >
              Wallet & bKash
            </button>
            <button
              type="button"
              onClick={() => setActiveSpace('topup')}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#06B6D4] to-[#6D5DF6] text-xs font-semibold text-white cursor-pointer"
            >
              NEXORA TOPUP
            </button>
          </div>
          <TopupView
            currentUser={currentUser}
            onOpenMobileNav={() => setMobileNavOpen(true)}
          />
        </div>
      ) : activeSpace === 'wallet' ? (
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <div className="px-4 py-2 bg-[#16171B] border-b border-white/[0.06] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSpace('wallet')}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-xs font-semibold text-white cursor-pointer"
            >
              Wallet & bKash
            </button>
            <button
              type="button"
              onClick={() => setActiveSpace('topup')}
              className="px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-[#22D3EE] hover:text-white cursor-pointer"
            >
              NEXORA TOPUP (Free Fire)
            </button>
          </div>
          <WalletView
            currentUser={currentUser}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onOpenStore={() => setActiveSpace('marketplace')}
          />
        </div>
      ) : activeSpace === 'cloud' ? (
        <CloudDriveView
          currentUser={currentUser}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'mini_apps' ? (
        <MiniAppsProductivityView
          currentUser={currentUser}
          uiPrefs={uiPrefs}
          onUiPrefsUpdated={(next) => setUiPrefs(next)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'feature_lab' ? (
        <FeatureLabView
          currentUser={currentUser}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'notifications' ? (
        <NotificationsView
          notifications={notificationAlerts}
          notificationPrefs={notificationPrefs}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onMarkRead={(id) => {
            setNotificationAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
            if (!id.startsWith('al_') && !id.startsWith('sys_')) {
              void api.markNotificationRead(id).catch(() => {});
            }
          }}
          onMarkAllRead={() => {
            setNotificationAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
            void api.markAllNotificationsRead().catch(() => {});
          }}
          onClearAll={() => {
            setNotificationAlerts([]);
            void api.clearNotifications().catch(() => {});
          }}
          onNavigateSpace={(sp) => safeNavigate(() => setActiveSpace(sp))}
          onToggleDnd={() => void handleToggleDnd()}
          onToggleSound={() => void handleToggleSound(!notificationPrefs.soundEnabled)}
          onTogglePush={() => void handleToggleBrowserPush(!notificationPrefs.browserPushEnabled)}
        />
      ) : activeSpace === 'settings' || activeSpace === 'support' || activeSpace === 'download' ? (
        <SettingsPassportView
          key={activeSpace}
          initialTab={
            activeSpace === 'support' ? 'support' : activeSpace === 'download' ? 'android' : 'general'
          }
          currentUser={currentUser}
          uiPrefs={uiPrefs}
          apkRelease={apkRelease}
          onThemeChange={handleSetThemeMode}
          onOpenProfileModal={() => setProfileModalOpen(true)}
          onOpenOwnerApkManager={() => {
            setOwnerInitialTab('apk');
            setActiveSpace('owner');
          }}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'home' && activeHomeTarget === 'overview' ? (
        <HomeView
          currentUser={currentUser}
          usersMap={usersMap}
          friendships={friendships}
          dmThreads={dmThreads}
          groupDms={groupDms}
          servers={servers}
          ranks={ranks}
          unreadCounts={unreadCounts}
          catalogMap={catalogMap}
          uiPrefs={uiPrefs}
          onUiPrefsUpdated={(next) => setUiPrefs(next)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onNavigateSpace={(sp) => safeNavigate(() => setActiveSpace(sp))}
          onOpenFriendsPage={() =>
            safeNavigate(() => {
              setActiveSpace('friends');
            })
          }
          onOpenDm={(threadId) => handleSelectDm(threadId)}
          onOpenServer={(serverId) => handleSelectServer(serverId)}
          onOpenServerModal={() => setServerModal({ mode: 'create_or_join' })}
          onOpenProfileModal={() => setProfileModalOpen(true)}
          onSelectUser={(u) => setInspectedUser(u)}
          onFriendshipAdded={(fr, targetUser, dmThread) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setFriendships((prev) =>
              prev.some((f) => f.id === fr.id) ? prev : [...prev, fr]
            );
            if (dmThread) {
              setDmThreads((prev) =>
                prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
              );
            }
          }}
          onFriendshipAccepted={(fr, dmThread) => {
            setFriendships((prev) => prev.map((f) => (f.id === fr.id ? fr : f)));
            setDmThreads((prev) =>
              prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
            );
          }}
          onFriendshipRemoved={(friendshipId) => {
            setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
          }}
        />
      ) : activeSpace === 'home' && activeHomeTarget === 'friends' ? (
        <FriendsView
          currentUser={currentUser}
          usersMap={usersMap}
          friendships={friendships}
          blockedUserIds={blockedUserIds}
          servers={servers}
          ranks={ranks}
          catalogMap={catalogMap}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onStartCall={(targetUser, mediaMode) => {
            void api.openDm(targetUser.id).then((res) => {
              setDmThreads((prev) =>
                prev.some((t) => t.id === res.thread.id) ? prev : [...prev, res.thread]
              );
              startCall('dm', res.thread.id, targetUser.username, mediaMode);
            });
          }}
          onBlockChanged={(ids) => setBlockedUserIds(ids)}
          onOpenDm={(thread, targetUser) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setDmThreads((prev) =>
              prev.some((t) => t.id === thread.id) ? prev : [...prev, thread]
            );
            setActiveSpace('home');
            setActiveHomeTarget(thread.id);
          }}
          onFriendshipAdded={(fr, targetUser, dmThread) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setFriendships((prev) =>
              prev.some((f) => f.id === fr.id) ? prev : [...prev, fr]
            );
            if (dmThread) {
              setDmThreads((prev) =>
                prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
              );
            }
          }}
          onFriendshipAccepted={(fr, dmThread) => {
            setFriendships((prev) => prev.map((f) => (f.id === fr.id ? fr : f)));
            setDmThreads((prev) =>
              prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
            );
          }}
          onFriendshipRemoved={(friendshipId) => {
            setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
          }}
        />
      ) : currentChatTarget ? (
        <ChatViewport
          mode={currentChatTarget.type}
          channel={activeChannel}
          server={activeServer}
          dmThreadId={activeDmThread?.id}
          dmPeer={dmPeer}
          groupDm={activeGroupDm}
          onManageGroupDm={
            activeGroupDm ? () => setGroupDmModal({ mode: 'manage', group: activeGroupDm }) : undefined
          }
          currentUser={currentUser}
          usersMap={usersMap}
          messages={messagesByTarget[currentChatTarget.id] || []}
          loadingMessages={loadingMessagesFor === currentChatTarget.id}
          messagesError={messagesErrorByTarget[currentChatTarget.id] || null}
          onRetryMessages={() =>
            void loadMessagesForTarget(currentChatTarget.type, currentChatTarget.id)
          }
          typingUsernames={currentTypingUsernames}
          onEmitTyping={(isTyping) => {
            sendWs({
              type: isTyping ? 'typing:start' : 'typing:stop',
              targetType: currentChatTarget.type,
              targetId: currentChatTarget.id,
            });
          }}
          showMemberList={showMemberList}
          onToggleMemberList={() => {
            if (window.innerWidth < 1024) {
              setMobileMembersOpen((v) => !v);
            } else {
              setShowMemberList((v) => !v);
            }
          }}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onSelectUser={(u) => setInspectedUser(u)}
          onOptimisticMessage={(msg) => {
            setMessagesByTarget((prev) => ({
              ...prev,
              [msg.targetId]: upsertMessage(prev[msg.targetId] || [], msg),
            }));
          }}
          onMessageSent={(msg) => {
            setMessagesByTarget((prev) => ({
              ...prev,
              [msg.targetId]: upsertMessage(prev[msg.targetId] || [], msg),
            }));
          }}
          onMessageSendFailed={(failedTargetId, tempId) => {
            setMessagesByTarget((prev) => ({
              ...prev,
              [failedTargetId]: (prev[failedTargetId] || []).filter(
                (m) => m.id !== tempId
              ),
            }));
          }}
          onMessageUpdated={(msg) => {
            setMessagesByTarget((prev) => {
              const list = prev[msg.targetId] || [];
              return {
                ...prev,
                [msg.targetId]: list.map((m) => (m.id === msg.id ? msg : m)),
              };
            });
          }}
          onMessageDeleted={(msgId) => {
            setMessagesByTarget((prev) => {
              const list = prev[currentChatTarget.id] || [];
              return {
                ...prev,
                [currentChatTarget.id]: list.filter((m) => m.id !== msgId),
              };
            });
          }}
          onStartCall={
            currentChatTarget.type === 'dm' && dmPeer
              ? (mediaMode) => startCall('dm', currentChatTarget.id, dmPeer.username, mediaMode)
              : currentChatTarget.type === 'group_dm' && activeGroupDm
              ? (mediaMode) => startCall('group_dm', activeGroupDm.id, activeGroupDm.name, mediaMode)
              : undefined
          }
          forwardDestinations={forwardDestinations}
          bookmarks={bookmarks}
          onToggleBookmark={handleToggleBookmark}
          isMuted={notificationPrefs.mutedTargetIds.includes(currentChatTarget.id)}
          onToggleMute={() => void handleToggleMuteTarget(currentChatTarget.id)}
          onReportMessage={(m) => {
            setReportTargetMsg(m);
            setReportReason('');
          }}
          ranks={ranks}
          stories={stories}
          customEmojis={customEmojis}
          customStickers={customStickers}
          catalogMap={catalogMap}
          onOpenStory={(uid) =>
            setStoryModalState({ open: true, initialUserId: uid, startWithCreate: false })
          }
          onCustomAssetsUpdated={(emojis, stickers) => {
            setCustomEmojis(emojis);
            setCustomStickers(stickers);
          }}
          onDraftChange={(hasDraft) => setHasUnsavedChatDraft(hasDraft)}
          onAcceptServerRules={async (srvId) => {
            const res = await api.acceptServerRules(srvId);
            setServers((prev) => prev.map((s) => (s.id === srvId ? res.server : s)));
          }}
        />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#1B1C21] space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">
            Create or Join a Server
          </h2>
          <p className="text-sm text-zinc-400 max-w-md">
            Start your own community space or join an existing server with an invite code or slug.
          </p>
          <button
            type="button"
            onClick={() => setServerModal({ mode: 'create_or_join' })}
            className="px-5 py-2.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium cursor-pointer"
          >
            Add a Server
          </button>
        </div>
      )}
      </div>

      {/* Desktop Right Member List */}
      {activeServer && showMemberList && (
        <div className="hidden lg:flex h-full">{memberListPanel}</div>
      )}

      {/* Mobile Right Member Drawer */}
      {activeServer && mobileMembersOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex justify-end">
          <div
            className="flex-1 bg-black/70 backdrop-blur-[2px]"
            onClick={() => setMobileMembersOpen(false)}
          />
          <div className="relative z-10 h-full flex">{memberListPanel}</div>
        </div>
      )}

      {/* Android Mobile Bottom Navigation Bar (compact 56px <=15% viewport height) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#111214]/95 backdrop-blur-md border-t border-white/[0.08] flex items-center justify-around px-2"
      >
        <button
          type="button"
          onClick={() =>
            safeNavigate(() => {
              setActiveSpace('home');
              setActiveHomeTarget('overview');
              setMobileMoreOpen(false);
            })
          }
          className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeSpace === 'home' ? 'text-[#8E82FF]' : 'text-zinc-400'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(true);
            setMobileMoreOpen(false);
          }}
          className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeServer ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>Spaces</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSpace('hub');
            setMobileMoreOpen(false);
          }}
          className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeSpace === 'hub' ? 'text-cyan-300' : 'text-zinc-400'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Hub</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveSpace('store');
            setMobileMoreOpen(false);
          }}
          className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            activeSpace === 'store' ? 'text-[#A59BFF]' : 'text-zinc-400'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Store</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`min-w-[48px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            mobileMoreOpen ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <MoreHorizontal className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" 16-Section Ecosystem Action Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/70 flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl bg-[#18191D] border-t border-white/10 p-4 pb-6 grid grid-cols-2 gap-2.5 max-h-[78vh] overflow-y-auto"
          >
            {[
              { id: 'friends', label: 'Friends & Family', icon: Users, color: 'text-[#8E82FF]' },
              { id: 'communities', label: 'Communities & Map', icon: Compass, color: 'text-emerald-300' },
              { id: 'universe', label: 'NEXORA Universe', icon: Orbit, color: 'text-violet-300' },
              { id: 'gaming', label: 'Gaming & Arcade', icon: Gamepad2, color: 'text-cyan-300' },
              { id: 'ai_studio', label: 'AI Studio & Bots', icon: Bot, color: 'text-[#22D3EE]' },
              { id: 'creator_studio', label: 'Creator Studio', icon: Palette, color: 'text-amber-300' },
              { id: 'marketplace', label: 'Marketplace', icon: Sparkles, color: 'text-[#A59BFF]' },
              { id: 'wallet', label: 'Wallet & Topup', icon: Wallet, color: 'text-blue-300' },
              { id: 'cloud', label: 'NEXORA Cloud', icon: HardDrive, color: 'text-emerald-300' },
              { id: 'events', label: 'Events & XP Hub', icon: Trophy, color: 'text-amber-300' },
              { id: 'mini_apps', label: 'Mini Apps & OS', icon: AppWindow, color: 'text-cyan-300' },
              { id: 'feature_lab', label: 'Feature Lab (1,200+)', icon: FlaskConical, color: 'text-[#22D3EE]' },
              { id: 'notifications', label: `Notifications (${unreadAlertsCount})`, icon: Bell, color: 'text-rose-300' },
              { id: 'settings', label: 'Settings & Passport', icon: Settings, color: 'text-zinc-300' },
              { id: 'owner', label: 'Owner Governance', icon: Shield, color: 'text-[#8E82FF]' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    safeNavigate(() => setActiveSpace(item.id));
                  }}
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs font-medium text-white flex items-center gap-2 cursor-pointer"
                >
                  <Icon className={`w-4 h-4 ${item.color}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                handleSetThemeMode(uiPrefs.themeMode === 'dark' ? 'light' : 'dark');
                setMobileMoreOpen(false);
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs font-medium text-white flex items-center gap-2 cursor-pointer"
            >
              {uiPrefs.themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-[#8E82FF]" />
              )}
              <span>{uiPrefs.themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setGlobalSearchOpen(true);
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs font-medium text-white flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4 text-zinc-300" />
              <span>Global Search</span>
            </button>
          </div>
        </div>
      )}

      {/* WebRTC Call & Voice Manager */}
      <CallOverlay
        currentUser={currentUser}
        usersMap={usersMap}
        sendWs={sendWs}
        incomingInvite={incomingInvite}
        onDismissInvite={() => setIncomingInvite(null)}
        activeCall={activeCall}
        onCallEnded={() => {
          if (joinedVoiceChannelId && activeCall?.scope === 'voice_channel') {
            sendWs({ type: 'voice:leave', channelId: joinedVoiceChannelId });
            setJoinedVoiceChannelId(null);
          }
          setActiveCall(null);
        }}
        onRegisterSignalingHandler={(fn) => {
          signalingHandlerRef.current = fn;
        }}
        showHistoryModal={showCallHistory}
        onCloseHistoryModal={() => setShowCallHistory(false)}
        onAcceptInvite={(invite, mediaMode) => {
          setIncomingInvite(null);
          sendWs({
            type: 'call:accept',
            callId: invite.callId,
            scope: invite.scope,
            targetId: invite.targetId,
            mediaMode,
          });
          setActiveCall({
            callId: invite.callId,
            scope: invite.scope,
            targetId: invite.targetId,
            title: invite.fromUser.username,
            mediaMode,
            isCaller: false,
          });
        }}
      />

      {/* Global Search Modal */}
      {globalSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-start justify-center p-4 pt-12"
          onClick={() => setGlobalSearchOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-[#18191D] border border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-zinc-400" />
              <input
                autoFocus
                type="text"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search servers, channels, users, or authorized messages..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              {remoteSearchLoading && <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />}
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 py-2 border-b border-white/[0.06] bg-[#141519] flex flex-wrap items-center gap-2 text-xs">
              {(['all', 'channels', 'dms', 'users', 'servers'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setGlobalSearchScope(sc)}
                  className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${
                    globalSearchScope === sc
                      ? 'bg-[#6D5DF6] text-white'
                      : 'bg-[#111214] text-zinc-400 hover:text-white'
                  }`}
                >
                  {sc === 'dms' ? 'DMs' : sc}
                </button>
              ))}
              <input
                type="text"
                value={globalSearchAuthor}
                onChange={(e) => setGlobalSearchAuthor(e.target.value)}
                placeholder="Filter by author..."
                className="ml-auto w-36 px-2.5 py-1 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
              />
            </div>
            <div className="max-h-96 overflow-y-auto p-3 space-y-3">
              {!globalSearchQuery.trim() && !globalSearchAuthor.trim() ? (
                <p className="text-xs text-zinc-500 text-center py-6">
                  Search across all authorized servers, channels, members, and your direct messages. Private servers and non-member chats remain strictly protected.
                </p>
              ) : (
                <>
                  {(remoteSearchResults?.servers || globalSearchResults.servers).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        if ('isMember' in s && !s.isMember) {
                          setActiveSpace('discover');
                        } else {
                          handleSelectServer(s.id);
                        }
                        setGlobalSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.05] flex items-center justify-between text-xs text-white cursor-pointer"
                    >
                      <span>Server · {s.name}</span>
                      <span className="text-zinc-500 font-mono-tabular">
                        {'memberCount' in s ? s.memberCount : s.memberIds.length} members
                      </span>
                    </button>
                  ))}
                  {globalSearchResults.channels.map(({ channel, server }) => (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => {
                        if (server) handleSelectChannel(server.id, channel.id);
                        setGlobalSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.05] flex items-center justify-between text-xs text-white cursor-pointer"
                    >
                      <span>#{channel.name}</span>
                      <span className="text-zinc-500">{server?.name}</span>
                    </button>
                  ))}
                  {(remoteSearchResults?.users || globalSearchResults.users).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setInspectedUser(u);
                        setGlobalSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.05] flex items-center gap-2 text-xs text-white cursor-pointer"
                    >
                      <Avatar src={u.avatarUrl} username={u.username} size="xs" />
                      <span>@{u.username}</span>
                      <span className="text-zinc-500 ml-auto">{u.nexoraId}</span>
                    </button>
                  ))}
                  {(
                    (remoteSearchResults?.messages || globalSearchResults.messages) as Array<
                      MessageRecord & { authorUsername?: string; contextLabel?: string; serverId?: string }
                    >
                  ).map((m) => {
                    const resolvedServerId =
                      m.serverId ||
                      (m.targetType === 'channel'
                        ? channels.find((c) => c.id === m.targetId)?.serverId
                        : undefined);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (m.targetType === 'channel' && resolvedServerId) {
                            handleSelectChannel(resolvedServerId, m.targetId);
                          } else {
                            handleSelectDm(m.targetId);
                          }
                          setGlobalSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl bg-[#111214] border border-white/[0.05] hover:border-[#6D5DF6]/40 text-xs cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-zinc-400">
                          <span className="font-semibold text-zinc-200">
                            {m.authorUsername || usersMap.get(m.authorId)?.username || 'Member'}
                          </span>
                          {m.contextLabel && (
                            <span className="text-[11px] text-[#22D3EE]">{m.contextLabel}</span>
                          )}
                        </div>
                        <div className="text-zinc-300 truncate mt-0.5">{m.content}</div>
                      </button>
                    );
                  })}
                  {(remoteSearchResults?.cloudFiles || []).map((cf) => (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() => {
                        setActiveSpace('cloud');
                        setGlobalSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.05] flex items-center justify-between text-xs text-white cursor-pointer"
                    >
                      <span>Cloud · {cf.fileName}</span>
                      <span className="text-zinc-500">
                        {cf.folderName} · {cf.ownerUsername}
                      </span>
                    </button>
                  ))}
                  {(remoteSearchResults?.events || []).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setActiveSpace('events');
                        setGlobalSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/[0.05] flex items-center justify-between text-xs text-white cursor-pointer"
                    >
                      <span>Event · {ev.title}</span>
                      <span className="text-zinc-500">{ev.category}</span>
                    </button>
                  ))}
                  {(remoteSearchResults?.servers.length || 0) === 0 &&
                    globalSearchResults.servers.length === 0 &&
                    globalSearchResults.channels.length === 0 &&
                    (remoteSearchResults?.users.length || 0) === 0 &&
                    globalSearchResults.users.length === 0 &&
                    (remoteSearchResults?.messages.length || 0) === 0 &&
                    globalSearchResults.messages.length === 0 &&
                    (remoteSearchResults?.cloudFiles?.length || 0) === 0 &&
                    (remoteSearchResults?.events?.length || 0) === 0 && (
                      <p className="text-xs text-zinc-500 text-center py-6">No matches found.</p>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notification Center Drawer */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex justify-end"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-full bg-[#18191D] border-l border-white/10 flex flex-col"
          >
            <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
                <Bell className="w-4 h-4 text-[#6D5DF6]" />
                <span>Notifications</span>
                {unreadAlertsCount > 0 && (
                  <span className="text-xs font-mono-tabular text-[#22D3EE]">({unreadAlertsCount})</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 py-3 border-b border-white/[0.06] flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => void handleToggleDnd()}
                className={`px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                  notificationPrefs.dnd
                    ? 'bg-rose-500/20 border-rose-500/30 text-rose-200'
                    : 'bg-[#111214] border-white/10 text-zinc-300'
                }`}
              >
                {notificationPrefs.dnd ? 'DND: ON' : 'DND: OFF'}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleSound(!notificationPrefs.soundEnabled)}
                className="px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-zinc-300 cursor-pointer"
              >
                Sound: {notificationPrefs.soundEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleBrowserPush(!notificationPrefs.browserPushEnabled)}
                className={`px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                  notificationPrefs.browserPushEnabled
                    ? 'bg-[#22D3EE]/15 border-[#22D3EE]/40 text-[#22D3EE]'
                    : 'bg-[#111214] border-white/10 text-zinc-300'
                }`}
              >
                Push: {notificationPrefs.browserPushEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
            {notificationAlerts.length > 0 && (
              <div className="px-4 py-2 border-b border-white/[0.06] flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setNotificationAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
                    void api.markAllNotificationsRead().catch(() => {});
                  }}
                  className="text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationAlerts([]);
                    void api.clearNotifications().catch(() => {});
                  }}
                  className="text-zinc-400 hover:text-rose-400 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear all</span>
                </button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {notificationAlerts.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-10">
                  No new alerts right now.
                </p>
              ) : (
                notificationAlerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => {
                      if (!al.read) {
                        setNotificationAlerts((prev) =>
                          prev.map((x) => (x.id === al.id ? { ...x, read: true } : x))
                        );
                        if (!al.id.startsWith('al_') && !al.id.startsWith('sys_')) {
                          void api.markNotificationRead(al.id).catch(() => {});
                        }
                      }
                      if (al.linkSpace) {
                        if (al.linkSpace === 'owner' && al.linkTargetId === 'topup') {
                          setOwnerInitialTab('topup');
                        }
                        safeNavigate(() => setActiveSpace(al.linkSpace!));
                      }
                      setNotificationsOpen(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl border space-y-1 cursor-pointer ${
                      al.read
                        ? 'bg-[#111214]/70 border-white/[0.04] opacity-75'
                        : 'bg-[#111214] border-[#6D5DF6]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{al.title}</span>
                      {!al.read && <span className="w-2 h-2 rounded-full bg-[#22D3EE] shrink-0" />}
                    </div>
                    <div className="text-xs text-zinc-400 line-clamp-2">{al.body}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* NEXORA AI Drawer */}
      {aiDrawerOpen && (
        <NexoraAiDrawer
          serverName={activeServer?.name}
          channelName={activeChannel?.name}
          onClose={() => setAiDrawerOpen(false)}
        />
      )}

      {/* Server Create / Join / Settings Modal */}
      {serverModal && (
        <ServerModal
          mode={serverModal.mode}
          server={serverModal.server}
          currentUser={currentUser}
          onClose={() => setServerModal(null)}
          onServerCreated={(srv, chns) => {
            setServers((prev) => (prev.some((s) => s.id === srv.id) ? prev : [...prev, srv]));
            setChannels((prev) => {
              const ids = new Set(prev.map((c) => c.id));
              return [...prev, ...chns.filter((c) => !ids.has(c.id))];
            });
            setActiveSpace(srv.id);
          }}
          onServerJoined={(srv, chns, members) => {
            setServers((prev) => (prev.some((s) => s.id === srv.id) ? prev : [...prev, srv]));
            setChannels((prev) => {
              const ids = new Set(prev.map((c) => c.id));
              return [...prev, ...chns.filter((c) => !ids.has(c.id))];
            });
            setUsers((prev) => {
              const ids = new Set(prev.map((u) => u.id));
              return [...prev, ...members.filter((m) => !ids.has(m.id))];
            });
            setActiveSpace(srv.id);
          }}
          onServerUpdated={(srv) => {
            setServers((prev) => prev.map((s) => (s.id === srv.id ? srv : s)));
          }}
          onServerDeleted={(srvId) => {
            setServers((prev) => prev.filter((s) => s.id !== srvId));
            setChannels((prev) => prev.filter((c) => c.serverId !== srvId));
            setActiveSpace('home');
          }}
        />
      )}

      {/* NEXORA Server Studio Modal */}
      {studioServer && (
        <ServerStudioModal
          server={servers.find((s) => s.id === studioServer.id) || studioServer}
          channels={channels.filter((c) => c.serverId === studioServer.id)}
          categories={categories.filter((c) => c.serverId === studioServer.id)}
          roles={serverRoles.filter((r) => r.serverId === studioServer.id)}
          reactionRoles={reactionRoles.filter((rr) => rr.serverId === studioServer.id)}
          members={studioServer.memberIds
            .map((id) => usersMap.get(id))
            .filter((u): u is PublicUser => Boolean(u))}
          currentUser={currentUser}
          onClose={() => setStudioServer(null)}
          onServerUpdated={(srv) => {
            setServers((prev) => prev.map((s) => (s.id === srv.id ? srv : s)));
            setStudioServer(srv);
          }}
          onUserUpdated={(u) => setCurrentUser(u)}
          onCategoryAdded={(cat) => {
            setCategories((prev) => (prev.some((c) => c.id === cat.id) ? prev : [...prev, cat]));
          }}
          onRoleAdded={(role) => {
            setServerRoles((prev) => (prev.some((r) => r.id === role.id) ? prev : [...prev, role]));
          }}
          onReactionRoleAdded={(rr) => {
            setReactionRoles((prev) => [...prev, rr]);
          }}
        />
      )}

      {/* Channel Create / Edit Modal */}
      {channelModal && (
        <ChannelModal
          serverId={channelModal.serverId}
          categories={categories.filter((c) => c.serverId === channelModal.serverId)}
          channel={channelModal.channel}
          canDelete={
            channels.filter((c) => c.serverId === channelModal.serverId).length > 1
          }
          onClose={() => setChannelModal(null)}
          onCreated={(chn) => {
            setChannels((prev) => (prev.some((c) => c.id === chn.id) ? prev : [...prev, chn]));
            if (chn.type !== 'voice') {
              setActiveChannelByServer((prev) => ({
                ...prev,
                [chn.serverId]: chn.id,
              }));
            }
          }}
          onUpdated={(chn) => {
            setChannels((prev) => prev.map((c) => (c.id === chn.id ? chn : c)));
          }}
          onDeleted={(chnId) => {
            setChannels((prev) => prev.filter((c) => c.id !== chnId));
          }}
        />
      )}

      {/* Group DM Create / Manage Modal */}
      {groupDmModal && (
        <GroupDmModal
          mode={groupDmModal.mode}
          group={groupDmModal.group}
          currentUser={currentUser}
          availableUsers={users}
          onClose={() => setGroupDmModal(null)}
          onCreated={(group, grpUsers) => {
            setUsers((prev) => {
              const ids = new Set(prev.map((u) => u.id));
              return [...prev, ...grpUsers.filter((u) => !ids.has(u.id))];
            });
            setGroupDms((prev) =>
              prev.some((g) => g.id === group.id) ? prev : [...prev, group]
            );
            setActiveSpace('home');
            setActiveHomeTarget(group.id);
          }}
          onUpdated={(group, grpUsers) => {
            setUsers((prev) => {
              const ids = new Set(prev.map((u) => u.id));
              return [...prev, ...grpUsers.filter((u) => !ids.has(u.id))];
            });
            setGroupDms((prev) => prev.map((g) => (g.id === group.id ? group : g)));
          }}
          onLeft={(groupId) => {
            setGroupDms((prev) => prev.filter((g) => g.id !== groupId));
            setActiveHomeTarget('overview');
          }}
        />
      )}

      {/* Profile & Security Modal */}
      {profileModalOpen && (
        <ProfileSettingsModal
          user={currentUser}
          catalogMap={catalogMap}
          soundEnabled={notificationPrefs.soundEnabled}
          browserPushEnabled={Boolean(notificationPrefs.browserPushEnabled)}
          privacySettings={privacySettings}
          onToggleSound={(enabled) => void handleToggleSound(enabled)}
          onToggleBrowserPush={(enabled) => void handleToggleBrowserPush(enabled)}
          onPrivacyUpdated={(settings, u) => {
            setPrivacySettings(settings);
            setCurrentUser(u);
          }}
          onOpenCreateStory={() => {
            setProfileModalOpen(false);
            setStoryModalState({ open: true, startWithCreate: true });
          }}
          onUpdated={(u) => setCurrentUser(u)}
          onOpenStore={(sku) => {
            setStoreHighlightSku(sku || null);
            setActiveSpace('store');
            setMobileNavOpen(false);
          }}
          onLogout={handleLogout}
          onClose={() => setProfileModalOpen(false)}
        />
      )}

      {/* User Popover */}
      {inspectedUser && (
        <UserPopover
          targetUser={inspectedUser}
          currentUser={currentUser}
          isServerOwner={activeServer?.ownerId === inspectedUser.id}
          isBlocked={blockedUserIds.includes(inspectedUser.id)}
          ranks={ranks}
          stories={stories}
          catalogMap={catalogMap}
          onOpenStory={(uid) => {
            setInspectedUser(null);
            setStoryModalState({ open: true, initialUserId: uid, startWithCreate: false });
          }}
          onStartCall={(targetUser, mediaMode) => {
            setInspectedUser(null);
            void api.openDm(targetUser.id).then((res) => {
              setDmThreads((prev) =>
                prev.some((t) => t.id === res.thread.id) ? prev : [...prev, res.thread]
              );
              startCall('dm', res.thread.id, targetUser.username, mediaMode);
            });
          }}
          friendship={friendships.find(
            (f) =>
              (f.requesterId === currentUser.id && f.recipientId === inspectedUser.id) ||
              (f.requesterId === inspectedUser.id && f.recipientId === currentUser.id)
          )}
          onClose={() => setInspectedUser(null)}
          onOpenDm={(thread, targetUser) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setDmThreads((prev) =>
              prev.some((t) => t.id === thread.id) ? prev : [...prev, thread]
            );
            setActiveSpace('home');
            setActiveHomeTarget(thread.id);
          }}
          onFriendshipAdded={(fr, targetUser, dmThread) => {
            setUsers((prev) =>
              prev.some((u) => u.id === targetUser.id) ? prev : [...prev, targetUser]
            );
            setFriendships((prev) =>
              prev.some((f) => f.id === fr.id) ? prev : [...prev, fr]
            );
            if (dmThread) {
              setDmThreads((prev) =>
                prev.some((t) => t.id === dmThread.id) ? prev : [...prev, dmThread]
              );
            }
          }}
          onBlockToggle={handleBlockToggle}
        />
      )}

      {/* 24h Profile Stories Viewer & Creator */}
      <StoryViewerModal
        isOpen={storyModalState.open}
        initialUserId={storyModalState.initialUserId}
        startWithCreate={storyModalState.startWithCreate}
        currentUser={currentUser}
        stories={stories}
        usersMap={usersMap}
        onClose={() => setStoryModalState({ open: false })}
        onStoryCreated={(st) =>
          setStories((prev) => [st, ...prev.filter((s) => s.id !== st.id)])
        }
        onStoryViewed={(st) =>
          setStories((prev) => prev.map((s) => (s.id === st.id ? st : s)))
        }
        onStoryDeleted={(sid) =>
          setStories((prev) => prev.filter((s) => s.id !== sid))
        }
      />

      {/* Unsaved Chat Draft Guard Modal */}
      {pendingNavAction && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4">
            <h3 className="font-display font-bold text-base text-white">Discard unsent message?</h3>
            <p className="text-xs text-zinc-400">
              You have an unsent draft in the message box. Leaving this chat will clear your draft.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingNavAction(null)}
                className="px-3.5 py-2 rounded-xl bg-white/5 text-xs text-zinc-200 cursor-pointer"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = pendingNavAction;
                  setPendingNavAction(null);
                  setHasUnsavedChatDraft(false);
                  fn();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                Discard Draft
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Message Modal */}
      {reportTargetMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Flag className="w-4 h-4 text-rose-400" />
                <span>Report Message</span>
              </div>
              <button
                type="button"
                onClick={() => setReportTargetMsg(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400 line-clamp-2 bg-[#111214] p-2.5 rounded-xl border border-white/[0.06]">
              “{reportTargetMsg.content || 'Attachment message'}”
            </p>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain why you are reporting this message..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white focus:outline-none focus:border-rose-400"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTargetMsg(null)}
                className="px-3.5 py-2 rounded-xl bg-white/5 text-xs text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reportBusy || !reportReason.trim()}
                onClick={() => void handleSubmitMessageReport()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {reportBusy ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-16 lg:bottom-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              onClick={() => {
                toast.onClick?.();
                setToasts((prev) => prev.filter((t) => t.id !== toast.id));
              }}
              className="p-3.5 rounded-xl bg-[#18191D] border border-[#6D5DF6]/40 shadow-2xl flex items-start gap-3 cursor-pointer hover:bg-[#212329] transition-colors"
            >
              <Bell className="w-4 h-4 text-[#6D5DF6] mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">{toast.title}</div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">{toast.body}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                }}
                aria-label="Dismiss notification"
                className="text-zinc-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
