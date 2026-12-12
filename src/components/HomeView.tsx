import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Compass,
  Clock,
  Gem,
  Hash,
  Home,
  Loader2,
  Menu,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  DmThreadRecord,
  FriendshipRecord,
  GroupDmRecord,
  PublicUser,
  RankDefinition,
  ServerRecord,
  StoreProductRecord,
  UserUiPreferences,
  WorkspaceSpace,
} from '../types';
import { api } from '../lib/api';
import { ecosystemApi } from '../lib/ecosystemApi';
import { Avatar, NameText, RankBadges } from './Avatar';
import { DecorationBadgeChip, ProfileBackgroundLayer, ProfileEffectOverlay } from './DecorationRenderer';

interface HomeViewProps {
  currentUser: PublicUser;
  usersMap: Map<string, PublicUser>;
  friendships: FriendshipRecord[];
  dmThreads: DmThreadRecord[];
  groupDms: GroupDmRecord[];
  servers: ServerRecord[];
  ranks: RankDefinition[];
  unreadCounts: Record<string, number>;
  catalogMap?: Map<string, StoreProductRecord>;
  uiPrefs?: UserUiPreferences;
  onUiPrefsUpdated?: (prefs: UserUiPreferences) => void;
  onOpenMobileNav?: () => void;
  onNavigateSpace: (space: WorkspaceSpace) => void;
  onOpenFriendsPage: () => void;
  onOpenDm: (threadId: string) => void;
  onOpenServer: (serverId: string) => void;
  onOpenServerModal: () => void;
  onOpenProfileModal: () => void;
  onFriendshipAdded: (
    friendship: FriendshipRecord,
    targetUser: PublicUser,
    dmThread?: DmThreadRecord
  ) => void;
  onFriendshipAccepted: (friendship: FriendshipRecord, dmThread: DmThreadRecord) => void;
  onFriendshipRemoved: (friendshipId: string) => void;
  onSelectUser?: (user: PublicUser) => void;
}

export function HomeView({
  currentUser,
  usersMap,
  friendships,
  dmThreads,
  groupDms,
  servers,
  ranks,
  unreadCounts,
  catalogMap,
  uiPrefs,
  onUiPrefsUpdated,
  onOpenMobileNav,
  onNavigateSpace,
  onOpenFriendsPage,
  onOpenDm,
  onOpenServer,
  onOpenServerModal,
  onOpenProfileModal,
  onFriendshipAdded,
  onFriendshipAccepted,
  onFriendshipRemoved,
  onSelectUser,
}: HomeViewProps) {
  const [showAddForm, setShowAddForm] = useState(true);
  const [showCustomize, setShowCustomize] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const widgets = uiPrefs?.homeWidgets || {
    showWelcome: true,
    showQuickActions: true,
    showFriendRequests: true,
    showRecentChats: true,
    showRecommendations: true,
    showLifeSummary: true,
  };

  async function toggleWidget(key: keyof typeof widgets) {
    const nextWidgets = { ...widgets, [key]: !widgets[key] };
    try {
      const res = await ecosystemApi.updatePreferences({ homeWidgets: nextWidgets });
      onUiPrefsUpdated?.(res.preferences);
    } catch {
      // ignore if offline
    }
  }

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const incomingRequests = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.recipientId === currentUser.id
      ),
    [friendships, currentUser.id]
  );

  const outgoingRequests = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.requesterId === currentUser.id
      ),
    [friendships, currentUser.id]
  );

  const onlineFriendsCount = useMemo(() => {
    let count = 0;
    for (const f of acceptedFriends) {
      const otherId = f.requesterId === currentUser.id ? f.recipientId : f.requesterId;
      const u = usersMap.get(otherId);
      if (u && u.effectiveStatus !== 'offline') count += 1;
    }
    return count;
  }, [acceptedFriends, currentUser.id, usersMap]);

  const recentThreads = useMemo(
    () => [...dmThreads].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)).slice(0, 6),
    [dmThreads]
  );

  async function handleSendRequest(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (!cleaned || sending) return;
    setSending(true);
    setFeedback(null);
    try {
      const res = await api.sendFriendRequest(cleaned);
      onFriendshipAdded(res.friendship, res.targetUser, res.dmThread);
      setIdentifier('');
      setFeedback({
        type: 'ok',
        text:
          res.friendship.status === 'accepted'
            ? `You are now connected with ${res.targetUser.username} (${res.targetUser.nexoraId}).`
            : `Friend request sent to ${res.targetUser.username} (${res.targetUser.nexoraId}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send friend request.',
      });
    } finally {
      setSending(false);
    }
  }

  async function handleAccept(friendshipId: string) {
    setBusyId(friendshipId);
    setFeedback(null);
    try {
      const res = await api.acceptFriendRequest(friendshipId);
      onFriendshipAccepted(res.friendship, res.dmThread);
      setFeedback({ type: 'ok', text: 'Friend request accepted.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to accept request.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectOrCancel(friendshipId: string, isCancel: boolean) {
    setBusyId(friendshipId);
    setFeedback(null);
    try {
      await api.rejectFriendRequest(friendshipId);
      onFriendshipRemoved(friendshipId);
      setFeedback({
        type: 'ok',
        text: isCancel ? 'Outgoing friend request cancelled.' : 'Friend request declined.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action failed. Please try again.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      {/* Top Header */}
      <header className="h-[52px] shrink-0 px-3 sm:px-5 border-b border-white/[0.06] bg-[#16171B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open navigation"
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6D5DF6] to-[#06B6D4] flex items-center justify-center shrink-0">
            <Home className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-sm sm:text-base text-white truncate">
              NEXORA Home
            </h1>
          </div>
          {incomingRequests.length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 font-mono-tabular">
              <span>·</span>
              <Bell className="w-3.5 h-3.5" />
              <span>{incomingRequests.length} pending request{incomingRequests.length === 1 ? '' : 's'}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-white/25 text-zinc-200 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            Widgets
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] hover:brightness-110 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Friend</span>
          </button>
          <button
            type="button"
            onClick={onOpenFriendsPage}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-white/25 text-zinc-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span className="hidden sm:inline">All Friends</span>
            <span className="font-mono-tabular text-[#22D3EE]">
              {incomingRequests.length > 0 ? `(${incomingRequests.length})` : `(${acceptedFriends.length})`}
            </span>
          </button>
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {showCustomize && (
          <div className="p-4 rounded-2xl bg-[#16171B] border border-[#6D5DF6]/35 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-white mr-2">Home Widgets:</span>
            {([
              ['showQuickActions', 'Ecosystem Launchpad'],
              ['showLifeSummary', 'Stats Strip'],
              ['showRecentChats', 'Recent Chats'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => void toggleWidget(key)}
                className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                  widgets[key]
                    ? 'bg-[#6D5DF6] border-transparent text-white'
                    : 'bg-[#111214] border-white/10 text-zinc-400'
                }`}
              >
                {widgets[key] ? '✓ ' : '+ '}
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Welcome Banner */}
        <section className="rounded-2xl bg-gradient-to-br from-[#191B24] via-[#171923] to-[#131620] border border-white/[0.08] p-4 sm:p-6 relative overflow-hidden">
          <ProfileBackgroundLayer
            profileBackgroundId={currentUser.equippedItems?.profileBackgroundId}
            profileBgUrl={currentUser.profileBgUrl}
            catalogMap={catalogMap}
          />
          <ProfileEffectOverlay
            profileEffectId={currentUser.equippedItems?.profileEffectId}
            seasonalItemId={currentUser.equippedItems?.seasonalItemId}
            catalogMap={catalogMap}
          />
          <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#6D5DF6]/15 blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-16 w-48 h-48 rounded-full bg-[#06B6D4]/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <Avatar
                src={currentUser.avatarUrl}
                username={currentUser.username}
                size="lg"
                status={currentUser.effectiveStatus}
                showStatus
                decoration={currentUser.avatarDecoration}
                frameId={currentUser.equippedItems?.avatarFrameId}
                animatedDecorationId={currentUser.equippedItems?.animatedDecorationId}
                catalogMap={catalogMap}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <NameText
                    username={currentUser.username}
                    effect={currentUser.nameEffect}
                    nameColorId={currentUser.equippedItems?.nameColorId}
                    usernameEffectId={currentUser.equippedItems?.usernameEffectId}
                    catalogMap={catalogMap}
                    className="font-display text-lg sm:text-xl font-bold text-white"
                  />
                  <RankBadges rankIds={currentUser.rankIds} ranks={ranks} />
                  {(currentUser.equippedItems?.badgeIds || []).slice(0, 4).map((bid) => (
                    <DecorationBadgeChip key={bid} badgeId={bid} catalogMap={catalogMap} size="sm" />
                  ))}
                </div>
                <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-[#22D3EE]">{currentUser.nexoraId}</span>
                  <span>·</span>
                  <span>Level {currentUser.level}</span>
                  <span>·</span>
                  <span className="font-mono-tabular">{currentUser.xp} XP</span>
                  <span>·</span>
                  <span>{currentUser.streakDays}d streak</span>
                </div>
                {currentUser.bio && (
                  <p className="text-xs text-zinc-300 line-clamp-1">{currentUser.bio}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#212329] border border-white/10 hover:border-[#6D5DF6]/50 text-xs font-medium text-white cursor-pointer"
              >
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('store')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6]/25 to-[#06B6D4]/25 border border-[#6D5DF6]/40 hover:border-[#22D3EE]/60 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>Decoration Store</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('topup')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#06B6D4]/25 to-[#3B82F6]/25 border border-[#22D3EE]/40 hover:border-[#22D3EE]/70 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Gem className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>NEXORA TOPUP</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('discover')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#212329] border border-white/10 hover:border-emerald-400/50 text-xs font-medium text-emerald-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Explore Servers</span>
              </button>
            </div>
          </div>

          {/* Stat Summary Strip */}
          <div className="relative mt-5 pt-4 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <button
              type="button"
              onClick={onOpenFriendsPage}
              className="p-3 rounded-xl bg-[#111214]/80 border border-white/[0.06] hover:border-white/15 text-left cursor-pointer"
            >
              <div className="text-zinc-400">Friends Online</div>
              <div className="mt-1 font-display text-lg font-bold font-mono-tabular text-white">
                {onlineFriendsCount}{' '}
                <span className="text-xs font-normal text-zinc-500">/ {acceptedFriends.length}</span>
              </div>
            </button>
            <div className="p-3 rounded-xl bg-[#111214]/80 border border-white/[0.06]">
              <div className="text-zinc-400">Pending Requests</div>
              <div
                className={`mt-1 font-display text-lg font-bold font-mono-tabular ${
                  incomingRequests.length > 0 ? 'text-amber-300' : 'text-white'
                }`}
              >
                {incomingRequests.length}{' '}
                <span className="text-xs font-normal text-zinc-500">
                  in · {outgoingRequests.length} out
                </span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#111214]/80 border border-white/[0.06]">
              <div className="text-zinc-400">Direct Conversations</div>
              <div className="mt-1 font-display text-lg font-bold font-mono-tabular text-white">
                {dmThreads.length + groupDms.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#111214]/80 border border-white/[0.06]">
              <div className="text-zinc-400">Your Servers</div>
              <div className="mt-1 font-display text-lg font-bold font-mono-tabular text-white">
                {servers.length}
              </div>
            </div>
          </div>
        </section>

        {/* Pending Notification Banner */}
        {incomingRequests.length > 0 && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-amber-200 font-medium">
              <Bell className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                You have <strong className="font-mono-tabular">{incomingRequests.length}</strong>{' '}
                incoming friend request{incomingRequests.length === 1 ? '' : 's'} waiting for your
                response.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenFriendsPage}
              className="text-amber-200 hover:text-white underline font-semibold cursor-pointer"
            >
              Open Friends Manager
            </button>
          </div>
        )}

        {/* Add Friend & Friend Requests Hub */}
        <section className="rounded-2xl bg-[#16171B] border border-white/[0.06] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#22D3EE]" />
                <span>Add Friend & Requests</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Connect by username or NEXORA ID (e.g.{' '}
                <span className="font-mono-tabular text-zinc-300">{currentUser.nexoraId}</span>).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-[#22D3EE]/50 text-xs font-medium text-white cursor-pointer"
            >
              {showAddForm ? 'Hide Add Form' : '+ Add Friend'}
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleSendRequest} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter username or NEXORA ID (e.g. NXR-10002)..."
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
              />
              <button
                type="submit"
                disabled={sending || !identifier.trim()}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] hover:brightness-110 text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{sending ? 'Sending...' : 'Send Request'}</span>
              </button>
            </form>
          )}

          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-current opacity-75 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {/* Incoming Requests */}
            <div className="rounded-xl bg-[#111214] border border-white/[0.06] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Incoming Friend Requests</span>
                </span>
                <span className="font-mono-tabular text-[#22D3EE]">{incomingRequests.length}</span>
              </div>

              {incomingRequests.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No incoming friend requests right now.
                </p>
              ) : (
                <div className="space-y-2">
                  {incomingRequests.map((req) => {
                    const sender = usersMap.get(req.requesterId);
                    if (!sender) return null;
                    const busy = busyId === req.id;
                    return (
                      <div
                        key={req.id}
                        className="p-2.5 rounded-xl bg-[#18191D] border border-white/[0.06] flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectUser?.(sender)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <Avatar
                            src={sender.avatarUrl}
                            username={sender.username}
                            size="sm"
                            status={sender.effectiveStatus}
                            showStatus
                            decoration={sender.avatarDecoration}
                            frameId={sender.equippedItems?.avatarFrameId}
                            animatedDecorationId={sender.equippedItems?.animatedDecorationId}
                            catalogMap={catalogMap}
                          />
                          <div className="min-w-0">
                            <NameText
                              username={sender.username}
                              effect={sender.nameEffect}
                              nameColorId={sender.equippedItems?.nameColorId}
                              usernameEffectId={sender.equippedItems?.usernameEffectId}
                              catalogMap={catalogMap}
                              className="text-xs font-semibold truncate block"
                            />
                            <div className="text-[11px] font-mono-tabular text-zinc-400">
                              {sender.nexoraId}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAccept(req.id)}
                            aria-label={`Accept ${sender.username}`}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRejectOrCancel(req.id, false)}
                            aria-label={`Reject ${sender.username}`}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/25 text-rose-300 text-xs font-medium disabled:opacity-50 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Outgoing Requests */}
            <div className="rounded-xl bg-[#111214] border border-white/[0.06] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#8E82FF]" />
                  <span>Outgoing Requests Sent</span>
                </span>
                <span className="font-mono-tabular text-zinc-400">{outgoingRequests.length}</span>
              </div>

              {outgoingRequests.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No outgoing requests pending.
                </p>
              ) : (
                <div className="space-y-2">
                  {outgoingRequests.map((req) => {
                    const recipient = usersMap.get(req.recipientId);
                    if (!recipient) return null;
                    const busy = busyId === req.id;
                    return (
                      <div
                        key={req.id}
                        className="p-2.5 rounded-xl bg-[#18191D] border border-white/[0.06] flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectUser?.(recipient)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <Avatar
                            src={recipient.avatarUrl}
                            username={recipient.username}
                            size="sm"
                            status={recipient.effectiveStatus}
                            showStatus
                            decoration={recipient.avatarDecoration}
                            frameId={recipient.equippedItems?.avatarFrameId}
                            animatedDecorationId={recipient.equippedItems?.animatedDecorationId}
                            catalogMap={catalogMap}
                          />
                          <div className="min-w-0">
                            <NameText
                              username={recipient.username}
                              effect={recipient.nameEffect}
                              nameColorId={recipient.equippedItems?.nameColorId}
                              usernameEffectId={recipient.equippedItems?.usernameEffectId}
                              catalogMap={catalogMap}
                              className="text-xs font-semibold truncate block"
                            />
                            <div className="text-[11px] font-mono-tabular text-zinc-400">
                              {recipient.nexoraId} · Pending
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRejectOrCancel(req.id, true)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/30 text-zinc-300 hover:text-rose-300 text-xs font-medium disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Bottom Grid: Direct Messages + Communities & Spaces */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Recent Direct Messages */}
          <section className="rounded-2xl bg-[#16171B] border border-white/[0.06] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#6D5DF6]" />
                <span>Recent Direct Messages</span>
              </h2>
              <button
                type="button"
                onClick={onOpenFriendsPage}
                className="text-xs text-[#22D3EE] hover:underline cursor-pointer"
              >
                Manage Friends
              </button>
            </div>

            {recentThreads.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#111214] border border-white/[0.05] text-xs text-zinc-400">
                No direct message conversations yet. Accept a friend request or add a friend above to start chatting!
              </div>
            ) : (
              <div className="space-y-2">
                {recentThreads.map((thread) => {
                  const peerId = thread.participantIds.find((id) => id !== currentUser.id);
                  const peer = peerId ? usersMap.get(peerId) : undefined;
                  if (!peer) return null;
                  const unread = unreadCounts[thread.id] || 0;
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => onOpenDm(thread.id)}
                      className="w-full p-2.5 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] hover:border-[#6D5DF6]/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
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
                        />
                        <div className="min-w-0">
                          <NameText
                            username={peer.username}
                            effect={peer.nameEffect}
                            nameColorId={peer.equippedItems?.nameColorId}
                            usernameEffectId={peer.equippedItems?.usernameEffectId}
                            catalogMap={catalogMap}
                            className="text-xs font-semibold truncate block"
                          />
                          <div className="text-[11px] text-zinc-400 truncate">
                            {peer.customStatusText || peer.bio || peer.nexoraId}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {unread > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#6D5DF6] text-white text-[10px] font-mono-tabular font-bold">
                            {unread}
                          </span>
                        )}
                        <span className="text-xs text-[#22D3EE] font-medium">Open</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Communities & Quick Spaces */}
          <section className="rounded-2xl bg-[#16171B] border border-white/[0.06] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#22D3EE]" />
                <span>Your Communities & Spaces</span>
              </h2>
              <button
                type="button"
                onClick={onOpenServerModal}
                className="text-xs text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create / Join</span>
              </button>
            </div>

            {servers.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#111214] border border-white/[0.05] space-y-3 text-xs text-zinc-400">
                <p>You have not joined a community server yet.</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateSpace('discover')}
                    className="px-3 py-2 rounded-lg bg-[#6D5DF6] text-white font-semibold cursor-pointer"
                  >
                    Discover Communities
                  </button>
                  <button
                    type="button"
                    onClick={onOpenServerModal}
                    className="px-3 py-2 rounded-lg bg-[#212329] border border-white/10 text-white cursor-pointer"
                  >
                    Create or Join with Code
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {servers.slice(0, 6).map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => onOpenServer(srv.id)}
                    className="p-3 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] hover:border-[#6D5DF6]/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div
                      style={{ backgroundColor: srv.iconUrl ? '#18191D' : srv.iconColor }}
                      className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center font-display font-bold text-xs text-white shrink-0"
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
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{srv.name}</div>
                      <div className="text-[11px] font-mono-tabular text-zinc-400">
                        {srv.memberIds.length} members
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-white/[0.06] grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigateSpace('store')}
                className="p-2.5 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-[#A59BFF] font-medium cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Store</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('hub')}
                className="p-2.5 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-cyan-300 font-medium cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Hub</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('wallet')}
                className="p-2.5 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-blue-300 font-medium cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Wallet</span>
              </button>
            </div>

            <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigateSpace('universe')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-violet-300 font-medium cursor-pointer"
              >
                <span>Universe</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('gaming')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-cyan-300 font-medium cursor-pointer"
              >
                <span>Gaming & Arcade</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('ai_studio')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-indigo-300 font-medium cursor-pointer"
              >
                <span>AI Studio</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('creator_studio')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-amber-300 font-medium cursor-pointer"
              >
                <span>Creator Studio</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('cloud')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-emerald-300 font-medium cursor-pointer"
              >
                <span>Cloud Drive</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('mini_apps')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-[#22D3EE] font-medium cursor-pointer"
              >
                <span>Mini Apps & OS</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('feature_lab')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-[#6D5DF6]/30 flex items-center justify-center gap-1.5 text-[#A59BFF] font-semibold cursor-pointer"
              >
                <span>Feature Lab (1,200+)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('communities')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-blue-300 font-medium cursor-pointer"
              >
                <span>Communities</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSpace('settings')}
                className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#111214] hover:bg-[#1D1F26] border border-white/[0.05] flex items-center justify-center gap-1.5 text-zinc-200 font-medium cursor-pointer"
              >
                <span>Passport & Theme</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
