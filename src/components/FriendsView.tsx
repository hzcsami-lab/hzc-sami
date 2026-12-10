import { useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  Loader2,
  Menu,
  MessageSquare,
  Phone,
  Search,
  ShieldOff,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { DmThreadRecord, FriendshipRecord, PublicUser, RankDefinition, ServerRecord, StoreProductRecord } from '../types';
import { Avatar, NameText, RankBadges, STATUS_LABELS } from './Avatar';

interface FriendsViewProps {
  currentUser: PublicUser;
  usersMap: Map<string, PublicUser>;
  friendships: FriendshipRecord[];
  blockedUserIds?: string[];
  servers?: ServerRecord[];
  ranks?: RankDefinition[];
  catalogMap?: Map<string, StoreProductRecord>;
  onOpenDm: (thread: DmThreadRecord, targetUser: PublicUser) => void;
  onStartCall?: (user: PublicUser, mediaMode: 'audio' | 'video') => void;
  onBlockChanged?: (blockedIds: string[]) => void;
  onFriendshipAdded: (friendship: FriendshipRecord, targetUser: PublicUser, dmThread?: DmThreadRecord) => void;
  onFriendshipAccepted: (friendship: FriendshipRecord, dmThread: DmThreadRecord) => void;
  onFriendshipRemoved: (friendshipId: string) => void;
  onOpenMobileNav: () => void;
}

export function FriendsView({
  currentUser,
  usersMap,
  friendships,
  blockedUserIds = [],
  servers = [],
  ranks = [],
  catalogMap,
  onOpenDm,
  onStartCall,
  onBlockChanged,
  onFriendshipAdded,
  onFriendshipAccepted,
  onFriendshipRemoved,
  onOpenMobileNav,
}: FriendsViewProps) {
  const [tab, setTab] = useState<'online' | 'all' | 'offline' | 'pending' | 'blocked' | 'add'>('online');
  const [search, setSearch] = useState('');
  const [addUsername, setAddUsername] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addLoading, setAddLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const pending = friendships.filter((f) => f.status === 'pending');
  const incomingCount = pending.filter((f) => f.recipientId === currentUser.id).length;

  const friendUsers = accepted
    .map((f) => {
      const otherId = f.requesterId === currentUser.id ? f.recipientId : f.requesterId;
      return { friendship: f, user: usersMap.get(otherId) };
    })
    .filter((entry): entry is { friendship: FriendshipRecord; user: PublicUser } => Boolean(entry.user));

  const visibleFriends = friendUsers
    .filter(({ user }) => {
      if (tab === 'online' && user.effectiveStatus === 'offline') return false;
      if (tab === 'offline' && user.effectiveStatus !== 'offline') return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return user.username.toLowerCase().includes(q) || user.nexoraId.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => a.user.username.localeCompare(b.user.username));

  const blockedUsers = blockedUserIds
    .map((id) => usersMap.get(id))
    .filter((u): u is PublicUser => Boolean(u));

  const getMutualServerCount = (otherId: string) =>
    servers.filter((s) => s.memberIds.includes(currentUser.id) && s.memberIds.includes(otherId)).length;

  async function handleAddFriend(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setAddLoading(true);
    try {
      const res = await api.sendFriendRequest(addUsername);
      onFriendshipAdded(res.friendship, res.targetUser, res.dmThread);
      setFeedback({
        type: 'ok',
        text:
          res.friendship.status === 'accepted'
            ? `You are now friends with ${res.targetUser.username}.`
            : `Friend request sent to ${res.targetUser.username}.`,
      });
      setAddUsername('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to send friend request.',
      });
    } finally {
      setAddLoading(false);
    }
  }

  async function handleMessageFriend(targetUser: PublicUser) {
    setBusyId(targetUser.id);
    try {
      const res = await api.openDm(targetUser.id);
      onOpenDm(res.thread, res.targetUser);
    } finally {
      setBusyId(null);
    }
  }

  async function handleAccept(friendshipId: string) {
    setBusyId(friendshipId);
    try {
      const res = await api.acceptFriendRequest(friendshipId);
      onFriendshipAccepted(res.friendship, res.dmThread);
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(friendshipId: string) {
    setBusyId(friendshipId);
    try {
      await api.rejectFriendRequest(friendshipId);
      onFriendshipRemoved(friendshipId);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveFriend(friendUserId: string, friendshipId: string) {
    setBusyId(friendshipId);
    try {
      await api.removeFriend(friendUserId);
      onFriendshipRemoved(friendshipId);
    } finally {
      setBusyId(null);
    }
  }

  async function handleBlockToggle(targetUserId: string, unblock: boolean) {
    setBusyId(targetUserId);
    try {
      const res = unblock ? await api.unblockUser(targetUserId) : await api.blockUser(targetUserId);
      onBlockChanged?.(res.blockedUserIds);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21]">
      <header className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#1B1C21]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-white font-display font-semibold text-sm whitespace-nowrap">
            <Users className="w-4 h-4 text-[#6D5DF6]" />
            <span>Friends</span>
          </div>

          <div className="hidden md:flex items-center gap-1 ml-2 pl-3 border-l border-white/10">
            {(
              [
                { id: 'online', label: 'Online' },
                { id: 'all', label: 'All' },
                { id: 'offline', label: 'Offline' },
                { id: 'pending', label: 'Pending' },
                { id: 'blocked', label: 'Blocked' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tab === item.id ? 'bg-[#2A2D35] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'pending' && incomingCount > 0 && (
                  <span className="px-1.5 rounded bg-[#6D5DF6] text-white text-[10px] font-mono tabular-nums">
                    {incomingCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTab('add')}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'add'
              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
              : 'bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Add Friend</span>
        </button>
      </header>

      <div className="md:hidden flex items-center gap-1 px-3 py-2 border-b border-white/[0.06] bg-[#18191D] overflow-x-auto">
        {(['online', 'all', 'offline', 'pending', 'blocked'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium capitalize flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === t ? 'bg-[#2A2D35] text-white' : 'text-zinc-400'
            }`}
          >
            <span>{t}</span>
            {t === 'pending' && incomingCount > 0 && (
              <span className="px-1.5 rounded bg-[#6D5DF6] text-white text-[10px] font-mono tabular-nums">
                {incomingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {tab === 'add' ? (
          <div className="max-w-xl space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Add Friend by Username or NEXORA ID</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Enter your friend&apos;s exact username or their NEXORA ID (e.g. NXR-12345). Your NEXORA ID is{' '}
                <strong className="text-[#22D3EE] font-mono">{currentUser.nexoraId}</strong>.
              </p>
            </div>

            <form onSubmit={handleAddFriend} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  value={addUsername}
                  onChange={(e) => setAddUsername(e.target.value)}
                  placeholder="Enter username or NXR-XXXXX"
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                />
                <button
                  type="submit"
                  disabled={addLoading}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {addLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Send Friend Request</span>
                </button>
              </div>
              {feedback && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </form>
          </div>
        ) : tab === 'blocked' ? (
          <div className="max-w-2xl space-y-4">
            <div className="text-xs font-medium text-zinc-400 font-mono tabular-nums">
              Blocked Users — {blockedUsers.length}
            </div>
            {blockedUsers.length === 0 ? (
              <div className="py-16 text-center text-xs text-zinc-500">
                You have not blocked any accounts.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {blockedUsers.map((bu) => (
                  <div key={bu.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={bu.avatarUrl}
                        username={bu.username}
                        size="md"
                        decoration={bu.avatarDecoration}
                        frameId={bu.equippedItems?.avatarFrameId}
                        animatedDecorationId={bu.equippedItems?.animatedDecorationId}
                        catalogMap={catalogMap}
                      />
                      <div className="min-w-0">
                        <NameText
                          username={bu.username}
                          effect={bu.nameEffect}
                          nameColorId={bu.equippedItems?.nameColorId}
                          usernameEffectId={bu.equippedItems?.usernameEffectId}
                          catalogMap={catalogMap}
                          className="text-sm font-semibold truncate block"
                        />
                        <div className="text-xs text-zinc-500 font-mono">{bu.nexoraId}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === bu.id}
                      onClick={() => void handleBlockToggle(bu.id, true)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#262830] hover:bg-[#31343F] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                      <span>Unblock</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === 'pending' ? (
          <div className="max-w-2xl space-y-4">
            <div className="text-xs font-medium text-zinc-400 font-mono tabular-nums">
              Pending Requests — {pending.length}
            </div>
            {pending.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-300">No pending friend requests</p>
                <p className="text-xs text-zinc-500">
                  When someone sends you a request, or when you invite a friend, it will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {pending.map((fr) => {
                  const isIncoming = fr.recipientId === currentUser.id;
                  const otherId = isIncoming ? fr.requesterId : fr.recipientId;
                  const other = usersMap.get(otherId);
                  if (!other) return null;
                  return (
                    <div key={fr.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={other.avatarUrl}
                          username={other.username}
                          size="md"
                          status={other.effectiveStatus}
                          showStatus
                          decoration={other.avatarDecoration}
                          frameId={other.equippedItems?.avatarFrameId}
                          animatedDecorationId={other.equippedItems?.animatedDecorationId}
                          catalogMap={catalogMap}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <NameText
                              username={other.username}
                              effect={other.nameEffect}
                              nameColorId={other.equippedItems?.nameColorId}
                              usernameEffectId={other.equippedItems?.usernameEffectId}
                              catalogMap={catalogMap}
                              className="text-sm font-semibold truncate"
                            />
                            <span className="text-[11px] font-mono text-zinc-500">{other.nexoraId}</span>
                          </div>
                          <div className="text-xs text-zinc-400">
                            {isIncoming ? 'Incoming Friend Request' : 'Outgoing Friend Request'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isIncoming && (
                          <button
                            type="button"
                            disabled={busyId === fr.id}
                            onClick={() => handleAccept(fr.id)}
                            aria-label="Accept request"
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === fr.id}
                          onClick={() => handleReject(fr.id)}
                          aria-label={isIncoming ? 'Reject request' : 'Cancel request'}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-3xl space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search friends by username or NEXORA ID..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-[#111214] border border-white/[0.08] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>

            <div className="text-xs font-medium text-zinc-400 font-mono tabular-nums">
              {tab === 'online' ? 'Online' : tab === 'offline' ? 'Offline' : 'All Friends'} — {visibleFriends.length}
            </div>

            {visibleFriends.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm font-medium text-zinc-300">
                  {tab === 'online'
                    ? 'No friends are online right now.'
                    : tab === 'offline'
                    ? 'No offline friends.'
                    : 'No friends yet.'}
                </p>
                <p className="text-xs text-zinc-500">
                  Add someone by username or NEXORA ID to start private messaging and calls.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium cursor-pointer"
                >
                  Add a Friend
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {visibleFriends.map(({ friendship, user }) => {
                  const mutualCount = getMutualServerCount(user.id);
                  return (
                    <div
                      key={friendship.id}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] px-2 -mx-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={user.avatarUrl}
                          username={user.username}
                          size="md"
                          status={user.effectiveStatus}
                          showStatus
                          decoration={user.avatarDecoration}
                          frameId={user.equippedItems?.avatarFrameId}
                          animatedDecorationId={user.equippedItems?.animatedDecorationId}
                          catalogMap={catalogMap}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <NameText
                              username={user.username}
                              effect={user.nameEffect}
                              nameColorId={user.equippedItems?.nameColorId}
                              usernameEffectId={user.equippedItems?.usernameEffectId}
                              catalogMap={catalogMap}
                              className="text-sm font-semibold truncate"
                            />
                            <RankBadges rankIds={user.rankIds} ranks={ranks} maxCount={2} />
                          </div>
                          <div className="text-xs text-zinc-400 truncate">
                            {STATUS_LABELS[user.effectiveStatus]}
                            {user.activityStatus ? ` · ${user.activityStatus.type}: ${user.activityStatus.label}` : ''}
                            {mutualCount > 0 ? ` · ${mutualCount} mutual server${mutualCount > 1 ? 's' : ''}` : ''}
                            {user.effectiveStatus === 'offline' && user.lastActiveAt
                              ? ` · Last seen ${new Date(user.lastActiveAt).toLocaleDateString()}`
                              : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMessageFriend(user)}
                          disabled={busyId === user.id}
                          title="Send Direct Message"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#212329] hover:bg-[#2A2D35] text-zinc-200 cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        {onStartCall && (
                          <>
                            <button
                              type="button"
                              onClick={() => onStartCall(user, 'audio')}
                              title="Voice Call"
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#212329] hover:bg-emerald-600/25 text-zinc-200 hover:text-emerald-300 cursor-pointer"
                            >
                              <Phone className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartCall(user, 'video')}
                              title="Video Call"
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#212329] hover:bg-[#6D5DF6]/30 text-zinc-200 hover:text-white cursor-pointer"
                            >
                              <Video className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveFriend(user.id, friendship.id)}
                          disabled={busyId === friendship.id}
                          title="Remove Friend"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#212329] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 cursor-pointer"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBlockToggle(user.id, false)}
                          disabled={busyId === user.id}
                          title="Block User"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#212329] hover:bg-rose-500/20 text-zinc-500 hover:text-rose-300 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
