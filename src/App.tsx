import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Crown,
  Hash,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Settings,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { ChannelModal } from './components/ChannelModal';
import { ChatViewport } from './components/ChatViewport';
import { FriendsView } from './components/FriendsView';
import { OwnerDashboard } from './components/OwnerDashboard';
import { PremiumStore } from './components/PremiumStore';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { ServerModal } from './components/ServerModal';
import { UserPopover } from './components/UserPopover';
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
import type {
  ChannelRecord,
  DmThreadRecord,
  FriendshipRecord,
  MessageRecord,
  PublicUser,
  ServerRecord,
  StoreSku,
  WsServerEvent,
} from './types';

interface ToastAlert {
  id: string;
  title: string;
  body: string;
  onClick?: () => void;
}

function playNotificationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThreadRecord[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  // Navigation State
  const [activeSpace, setActiveSpace] = useState<'home' | 'owner' | 'store' | string>('home');
  const [activeHomeTarget, setActiveHomeTarget] = useState<'friends' | string>('friends');
  const [activeChannelByServer, setActiveChannelByServer] = useState<Record<string, string>>({});
  const [storeHighlightSku, setStoreHighlightSku] = useState<StoreSku | null>(null);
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

  // UI Drawers & Modals
  const [showMemberList, setShowMemberList] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);
  const [serverModal, setServerModal] = useState<{
    mode: 'create_or_join' | 'settings';
    server?: ServerRecord | null;
  } | null>(null);
  const [channelModal, setChannelModal] = useState<{
    serverId: string;
    channel?: ChannelRecord | null;
  } | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [inspectedUser, setInspectedUser] = useState<PublicUser | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastAlert[]>([]);

  const activeTargetIdRef = useRef<string | null>(null);
  const currentUserRef = useRef<PublicUser | null>(null);
  currentUserRef.current = currentUser;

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

  const activeServer = useMemo(
    () =>
      activeSpace === 'home' || activeSpace === 'owner' || activeSpace === 'store'
        ? undefined
        : servers.find((s) => s.id === activeSpace),
    [activeSpace, servers]
  );

  const activeServerChannels = useMemo(
    () => (activeServer ? channels.filter((c) => c.serverId === activeServer.id) : []),
    [activeServer, channels]
  );

  const activeChannel = useMemo(() => {
    if (!activeServer) return undefined;
    const savedId = activeChannelByServer[activeServer.id];
    return (
      activeServerChannels.find((c) => c.id === savedId) || activeServerChannels[0]
    );
  }, [activeServer, activeServerChannels, activeChannelByServer]);

  const activeDmThread = useMemo(() => {
    if (activeSpace !== 'home' || activeHomeTarget === 'friends') return undefined;
    return dmThreads.find((d) => d.id === activeHomeTarget);
  }, [activeSpace, activeHomeTarget, dmThreads]);

  const currentChatTarget = useMemo(() => {
    if (activeSpace === 'home' && activeDmThread) {
      return { type: 'dm' as const, id: activeDmThread.id };
    }
    if (
      activeSpace !== 'home' &&
      activeSpace !== 'owner' &&
      activeSpace !== 'store' &&
      activeChannel
    ) {
      return { type: 'channel' as const, id: activeChannel.id };
    }
    return null;
  }, [activeSpace, activeDmThread, activeChannel]);

  useEffect(() => {
    activeTargetIdRef.current = currentChatTarget?.id || null;
  }, [currentChatTarget]);

  const pushToast = useCallback(
    (title: string, body: string, onClick?: () => void) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, body, onClick }]);
      if (soundEnabled) playNotificationChime();
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [soundEnabled]
  );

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
      setUsers(data.users);
      setFriendships(data.friendships);
      setDmThreads(data.dmThreads);
      setUnreadCounts(data.unreadCounts);
      if (pendingCheckoutSessionId) {
        setActiveSpace('store');
      } else {
        setActiveSpace((curr) =>
          curr === 'home' && data.servers.length > 0 ? data.servers[0].id : curr
        );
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
  }, [pendingCheckoutSessionId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('checkout_cancelled')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const loadMessagesForTarget = useCallback(async (type: 'channel' | 'dm', id: string) => {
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
          (m) => m.id.startsWith('temp_') && !res.messages.some((srv) => srv.clientNonce && srv.clientNonce === m.clientNonce)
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
  }, []);

  // Load messages when active conversation changes (keyed strictly by user ID & target)
  const currentUserId = currentUser?.id;
  const targetType = currentChatTarget?.type;
  const targetId = currentChatTarget?.id;

  useEffect(() => {
    if (!currentUserId || !targetType || !targetId) return;
    void loadMessagesForTarget(targetType, targetId);
  }, [currentUserId, targetType, targetId, loadMessagesForTarget]);

  // WebSocket live connection (uses in-memory Bearer token or persistent HttpOnly cookie)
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
          break;
        }
        case 'server:updated': {
          setServers((prev) => prev.map((s) => (s.id === event.server.id ? event.server : s)));
          break;
        }
        case 'server:deleted': {
          setServers((prev) => prev.filter((s) => s.id !== event.serverId));
          setChannels((prev) => prev.filter((c) => c.serverId !== event.serverId));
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
        case 'message:created': {
          const msg = event.message;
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
          }

          if (currentUserRef.current && msg.authorId !== currentUserRef.current.id) {
            if (activeTargetIdRef.current === msg.targetId) {
              void api.markRead(msg.targetId).catch(() => {});
            } else {
              setUnreadCounts((prev) => ({
                ...prev,
                [msg.targetId]: (prev[msg.targetId] || 0) + 1,
              }));
              const sender = usersMapRef.current.get(msg.authorId)?.username || 'New message';
              pushToast(
                sender,
                msg.content || 'Sent an image',
                () => {
                  if (msg.targetType === 'channel' && event.serverId) {
                    setActiveSpace(event.serverId);
                    setActiveChannelByServer((prev) => ({
                      ...prev,
                      [event.serverId!]: msg.targetId,
                    }));
                  } else if (msg.targetType === 'dm') {
                    setActiveSpace('home');
                    setActiveHomeTarget(msg.targetId);
                  }
                }
              );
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
      }
    }

    connect();
    return () => {
      disposed = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [currentUserId, pushToast, upsertMessage]);

  async function handleLogout() {
    await Promise.allSettled([api.logout(), logoutFirebaseIfActive()]);
    setStoredToken(null);
    setBootError(null);
    setCurrentUser(null);
    setServers([]);
    setChannels([]);
    setUsers([]);
    setFriendships([]);
    setDmThreads([]);
    setMessagesByTarget({});
    setMessagesErrorByTarget({});
    setUnreadCounts({});
    setActiveSpace('home');
    setActiveHomeTarget('friends');
    setProfileModalOpen(false);
  }

  function handleSelectServer(serverId: string) {
    setActiveSpace(serverId);
    setMobileNavOpen(false);
  }

  function handleSelectChannel(serverId: string, channelId: string) {
    setActiveSpace(serverId);
    setActiveChannelByServer((prev) => ({ ...prev, [serverId]: channelId }));
    setMobileNavOpen(false);
  }

  function handleSelectDm(threadId: string) {
    setActiveSpace('home');
    setActiveHomeTarget(threadId);
    setMobileNavOpen(false);
  }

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

  const totalDmUnread = dmThreads.reduce((sum, t) => sum + (unreadCounts[t.id] || 0), 0);
  const homeBadge = totalDmUnread + pendingIncomingCount;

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

  const dmPeer = activeDmThread
    ? usersMap.get(
        activeDmThread.participantIds.find((id) => id !== currentUser.id) || ''
      )
    : undefined;

  // Navigation Column Content (reused across desktop & mobile slide-over drawer)
  const navigationColumns = (
    <div className="flex h-full shrink-0">
      {/* Column 1: Server Rail (72px) */}
      <nav
        aria-label="Servers"
        className="w-[72px] h-full bg-[#111214] border-r border-white/[0.06] flex flex-col items-center py-3 gap-2.5 overflow-y-auto shrink-0"
      >
        {/* Home / Direct Messages */}
        <div className="relative group flex items-center justify-center w-full">
          {activeSpace === 'home' && (
            <span className="absolute left-0 w-1 h-8 rounded-r-full bg-white" />
          )}
          <button
            type="button"
            onClick={() => {
              setActiveSpace('home');
              setMobileNavOpen(false);
            }}
            title="Home & Direct Messages"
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
          const srvUnread = srvChannels.reduce(
            (sum, c) => sum + (unreadCounts[c.id] || 0),
            0
          );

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

        {/* Premium Store & Owner Dashboard Rail Buttons */}
        <div className="mt-auto pt-2 border-t border-white/10 w-full flex flex-col items-center gap-2.5">
          <div className="relative flex items-center justify-center w-full">
            {activeSpace === 'store' && (
              <span className="absolute left-0 w-1 h-8 rounded-r-full bg-white" />
            )}
            <button
              type="button"
              onClick={() => {
                setStoreHighlightSku(null);
                setActiveSpace('store');
                setMobileNavOpen(false);
              }}
              title="NEXORA Premium Store"
              aria-label="NEXORA Premium Store"
              className={`w-12 h-12 flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                activeSpace === 'store'
                  ? 'rounded-xl bg-gradient-to-br from-[#6D5DF6] to-[#3B82F6] border-transparent text-white'
                  : 'rounded-3xl hover:rounded-xl bg-[#1B1C21] border-white/10 text-[#A59BFF] hover:text-white hover:border-[#6D5DF6]/50'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </button>
          </div>

          <div className="relative flex items-center justify-center w-full">
            {activeSpace === 'owner' && (
              <span className="absolute left-0 w-1 h-8 rounded-r-full bg-white" />
            )}
            <button
              type="button"
              onClick={() => {
                setActiveSpace('owner');
                setMobileNavOpen(false);
              }}
              title="Owner Dashboard"
              aria-label="Owner Dashboard"
              className={`w-12 h-12 flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                activeSpace === 'owner'
                  ? 'rounded-xl bg-[#6D5DF6] border-transparent text-white'
                  : 'rounded-3xl hover:rounded-xl bg-[#1B1C21] border-white/10 text-zinc-300 hover:text-white hover:border-[#6D5DF6]/50'
              }`}
            >
              <Shield className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Column 2: Channel / DM Sidebar (248px) */}
      {activeSpace !== 'owner' && activeSpace !== 'store' && (
      <aside className="w-[248px] h-full bg-[#16171B] border-r border-white/[0.06] flex flex-col shrink-0">
        {activeSpace === 'home' ? (
          <>
            <div className="h-[52px] shrink-0 px-4 flex items-center justify-between border-b border-white/[0.06]">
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

            <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setActiveHomeTarget('friends');
                  setMobileNavOpen(false);
                }}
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
                          />
                          <span className="text-sm truncate">{peer.username}</span>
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
            <div className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-2 border-b border-white/[0.06]">
              <span className="font-display font-bold text-sm text-white truncate">
                {activeServer.name}
              </span>
              <div className="flex items-center gap-1 shrink-0">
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

            {/* Invite Pill Strip */}
            <div className="px-3 pt-3 pb-1 space-y-2">
              {activeServer.status !== 'active' && (
                <div className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-[11px] font-medium text-rose-300 capitalize">
                  Status: {activeServer.status}
                </div>
              )}
              <button
                type="button"
                onClick={() => setServerModal({ mode: 'settings', server: activeServer })}
                className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/[0.06] hover:border-[#6D5DF6]/40 flex items-center justify-between text-xs transition-colors cursor-pointer"
              >
                <span className="text-zinc-400">Invite Code</span>
                <span className="font-mono-tabular font-semibold text-[#8E82FF]">
                  {activeServer.inviteCode}
                </span>
              </button>
            </div>

            {/* Channels List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              <div className="px-2 py-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
                <span>Text Channels</span>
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

              {activeServerChannels.map((chn) => {
                const isSelected = activeChannel?.id === chn.id;
                const unread = unreadCounts[chn.id] || 0;
                return (
                  <div
                    key={chn.id}
                    className={`group flex items-center justify-between rounded-xl px-2.5 py-2 transition-colors ${
                      isSelected
                        ? 'bg-[#262830] text-white'
                        : unread > 0
                        ? 'text-white font-semibold hover:bg-white/[0.04]'
                        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectChannel(activeServer.id, chn.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {chn.permission === 'owner_only' ? (
                        <Lock className="w-4 h-4 text-[#6D5DF6] shrink-0" />
                      ) : (
                        <Hash className="w-4 h-4 text-zinc-500 shrink-0" />
                      )}
                      <span className="text-sm truncate">{chn.name}</span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#6D5DF6] text-white text-[10px] font-mono-tabular">
                          {unread}
                        </span>
                      )}
                      {activeServer.ownerId === currentUser.id && (
                        <button
                          type="button"
                          onClick={() =>
                            setChannelModal({ serverId: activeServer.id, channel: chn })
                          }
                          title="Channel Settings"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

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
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {currentUser.username}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {currentUser.bio || (currentUser.statusPreference === 'offline' ? 'Invisible' : currentUser.statusPreference)}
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
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-zinc-100 truncate">
                      {member.username}
                    </span>
                    {activeServer.ownerId === member.id && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>
                  {member.bio && (
                    <div className="text-[11px] text-zinc-400 truncate">{member.bio}</div>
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
                />
                <div className="min-w-0 flex-1 flex items-center gap-1.5">
                  <span className="text-sm text-zinc-300 truncate">{member.username}</span>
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
    <div className="h-screen w-screen overflow-hidden bg-[#111214] text-[#F2F3F5] flex relative">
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

      {/* Center Viewport */}
      {activeSpace === 'owner' ? (
        <OwnerDashboard
          currentUser={currentUser}
          onUserUpdated={(u) => setCurrentUser(u)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'store' ? (
        <PremiumStore
          currentUser={currentUser}
          highlightSku={storeHighlightSku}
          pendingSessionId={pendingCheckoutSessionId}
          onClearPendingSession={() => {
            setPendingCheckoutSessionId(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
          onUserUpdated={(u) => setCurrentUser(u)}
          onOpenCustomize={() => setProfileModalOpen(true)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
      ) : activeSpace === 'home' && activeHomeTarget === 'friends' ? (
        <FriendsView
          currentUser={currentUser}
          usersMap={usersMap}
          friendships={friendships}
          onOpenMobileNav={() => setMobileNavOpen(true)}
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
          currentUser={currentUser}
          usersMap={usersMap}
          messages={messagesByTarget[currentChatTarget.id] || []}
          loadingMessages={loadingMessagesFor === currentChatTarget.id}
          messagesError={messagesErrorByTarget[currentChatTarget.id] || null}
          onRetryMessages={() =>
            void loadMessagesForTarget(currentChatTarget.type, currentChatTarget.id)
          }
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
        />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#1B1C21] space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">
            Create or Join a Server
          </h2>
          <p className="text-sm text-zinc-400 max-w-md">
            Start your own community space or join an existing server with an invite code.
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

      {/* Modals */}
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

      {channelModal && (
        <ChannelModal
          serverId={channelModal.serverId}
          channel={channelModal.channel}
          canDelete={
            channels.filter((c) => c.serverId === channelModal.serverId).length > 1
          }
          onClose={() => setChannelModal(null)}
          onCreated={(chn) => {
            setChannels((prev) => (prev.some((c) => c.id === chn.id) ? prev : [...prev, chn]));
            setActiveChannelByServer((prev) => ({
              ...prev,
              [chn.serverId]: chn.id,
            }));
          }}
          onUpdated={(chn) => {
            setChannels((prev) => prev.map((c) => (c.id === chn.id ? chn : c)));
          }}
          onDeleted={(chnId) => {
            setChannels((prev) => prev.filter((c) => c.id !== chnId));
          }}
        />
      )}

      {profileModalOpen && (
        <ProfileSettingsModal
          user={currentUser}
          soundEnabled={soundEnabled}
          onToggleSound={setSoundEnabled}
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

      {inspectedUser && (
        <UserPopover
          targetUser={inspectedUser}
          currentUser={currentUser}
          isServerOwner={activeServer?.ownerId === inspectedUser.id}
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
        />
      )}

      {/* Live Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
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
