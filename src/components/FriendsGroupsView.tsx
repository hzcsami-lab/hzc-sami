import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Menu,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  DmThreadRecord,
  FriendshipRecord,
  PrivateGroupRecord,
  PublicUser,
  RankDefinition,
  ServerRecord,
  StoreProductRecord,
} from '../types';
import { ConstellationView } from './ConstellationView';
import { FriendsView } from './FriendsView';
import { MemoryCapsuleView } from './MemoryCapsuleView';

type FriendsSubTab = 'friends' | 'family_groups' | 'constellation' | 'capsules';

interface FriendsGroupsViewProps {
  currentUser: PublicUser;
  usersMap: Map<string, PublicUser>;
  friendships: FriendshipRecord[];
  acceptedFriends: PublicUser[];
  blockedUserIds?: string[];
  servers?: ServerRecord[];
  ranks?: RankDefinition[];
  catalogMap?: Map<string, StoreProductRecord>;
  onOpenDm: (thread: DmThreadRecord, targetUser: PublicUser) => void;
  onStartDmWithUser: (targetUser: PublicUser) => void;
  onStartCall?: (user: PublicUser, mediaMode: 'audio' | 'video') => void;
  onInspectUser: (user: PublicUser) => void;
  onBlockChanged?: (blockedIds: string[]) => void;
  onFriendshipAdded: (
    friendship: FriendshipRecord,
    targetUser: PublicUser,
    dmThread?: DmThreadRecord
  ) => void;
  onFriendshipAccepted: (friendship: FriendshipRecord, dmThread: DmThreadRecord) => void;
  onFriendshipRemoved: (friendshipId: string) => void;
  onOpenMobileNav: () => void;
  initialTab?: FriendsSubTab;
}

export function FriendsGroupsView({
  currentUser,
  usersMap,
  friendships,
  acceptedFriends,
  blockedUserIds,
  servers,
  ranks,
  catalogMap,
  onOpenDm,
  onStartDmWithUser,
  onStartCall,
  onInspectUser,
  onBlockChanged,
  onFriendshipAdded,
  onFriendshipAccepted,
  onFriendshipRemoved,
  onOpenMobileNav,
  initialTab = 'friends',
}: FriendsGroupsViewProps) {
  const [tab, setTab] = useState<FriendsSubTab>(initialTab);
  const [groups, setGroups] = useState<PrivateGroupRecord[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupKind, setGroupKind] = useState<PrivateGroupRecord['kind']>('family');
  const [groupDesc, setGroupDesc] = useState('');
  const [inviteInputs, setInviteInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    setError(null);
    try {
      const res = await ecosystemApi.getPrivateGroups();
      setGroups(res.groups);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load private groups.');
    }
  }, []);

  useEffect(() => {
    if (tab === 'family_groups') {
      void loadGroups();
    }
  }, [tab, loadGroups]);

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.createPrivateGroup({
        name: groupName.trim(),
        kind: groupKind,
        description: groupDesc.trim(),
      });
      setGroups((prev) => [res.group, ...prev]);
      setGroupName('');
      setGroupDesc('');
      setNotice(`Created private group "${res.group.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group.');
    }
  }

  async function handleInviteMember(groupId: string) {
    const identifier = (inviteInputs[groupId] || '').trim();
    if (!identifier) return;
    setError(null);
    try {
      const res = await ecosystemApi.addPrivateGroupMember(groupId, identifier);
      setGroups((prev) => prev.map((g) => (g.id === groupId ? res.group : g)));
      setInviteInputs((prev) => ({ ...prev, [groupId]: '' }));
      setNotice('Member invited to private group.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed.');
    }
  }

  async function handleRemoveMember(groupId: string, userId: string) {
    setError(null);
    try {
      const res = await ecosystemApi.removePrivateGroupMember(groupId, userId);
      setGroups((prev) => prev.map((g) => (g.id === groupId ? res.group : g)));
      setNotice('Member updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member.');
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      <div className="px-3 sm:px-5 py-2 bg-[#16171B] border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        {[
          { id: 'friends', label: 'Friends & Requests', icon: Users },
          { id: 'family_groups', label: 'Family & Private Groups', icon: Shield },
          { id: 'constellation', label: 'Constellation', icon: Sparkles },
          { id: 'capsules', label: 'Memory Capsules', icon: CalendarClock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as FriendsSubTab)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                tab === t.id
                  ? 'bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white'
                  : 'bg-[#111214] text-zinc-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'friends' ? (
        <FriendsView
          currentUser={currentUser}
          usersMap={usersMap}
          friendships={friendships}
          blockedUserIds={blockedUserIds}
          servers={servers}
          ranks={ranks}
          catalogMap={catalogMap}
          onOpenDm={onOpenDm}
          onStartCall={onStartCall}
          onBlockChanged={onBlockChanged}
          onFriendshipAdded={onFriendshipAdded}
          onFriendshipAccepted={onFriendshipAccepted}
          onFriendshipRemoved={onFriendshipRemoved}
          onOpenMobileNav={onOpenMobileNav}
        />
      ) : tab === 'constellation' ? (
        <ConstellationView
          currentUser={currentUser}
          onOpenMobileNav={onOpenMobileNav}
          onInspectUser={onInspectUser}
          onStartDm={onStartDmWithUser}
          onStartCall={(u, mode) => onStartCall?.(u, mode)}
          onAddFriendNavigate={() => setTab('friends')}
        />
      ) : tab === 'capsules' ? (
        <MemoryCapsuleView
          currentUser={currentUser}
          acceptedFriends={acceptedFriends}
          onOpenMobileNav={onOpenMobileNav}
        />
      ) : (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 max-w-4xl w-full mx-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <form
            onSubmit={handleCreateGroup}
            className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3"
          >
            <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#22D3EE]" />
              <span>Create Non-Discoverable Family or Private Circle</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Circle name (e.g. Family Home)..."
                className="sm:col-span-2 min-h-[42px] px-3.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
              />
              <select
                value={groupKind}
                onChange={(e) => setGroupKind(e.target.value as PrivateGroupRecord['kind'])}
                className="min-h-[42px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                <option value="family">Family Circle</option>
                <option value="study_circle">Study Circle</option>
                <option value="private_squad">Private Squad</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Private description..."
                className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                Create Private Group
              </button>
            </div>
          </form>

          {groups.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
              You are not in any Family or Private Groups yet. Create an invitation-only circle above.
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map((grp) => {
                const isAdmin = grp.adminIds.includes(currentUser.id) || grp.ownerId === currentUser.id;
                return (
                  <div
                    key={grp.id}
                    className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-sm text-white">{grp.name}</h3>
                        <div className="text-[11px] text-[#22D3EE] capitalize">
                          {grp.kind.replace('_', ' ')} · Invite-Only ({grp.memberIds.length} members)
                        </div>
                      </div>
                    </div>
                    {grp.description && <p className="text-xs text-zinc-300">{grp.description}</p>}

                    <div className="flex flex-wrap gap-2">
                      {grp.memberIds.map((uid) => {
                        const member = usersMap.get(uid);
                        return (
                          <div
                            key={uid}
                            className="px-3 py-1.5 rounded-xl bg-[#111214] border border-white/[0.06] text-xs text-zinc-200 flex items-center gap-2"
                          >
                            <span>{member?.username || uid}</span>
                            {isAdmin && uid !== grp.ownerId && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveMember(grp.id, uid)}
                                className="text-zinc-400 hover:text-rose-400 cursor-pointer"
                                aria-label="Remove member"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {isAdmin && (
                      <div className="flex gap-2 pt-2 border-t border-white/[0.06]">
                        <input
                          type="text"
                          value={inviteInputs[grp.id] || ''}
                          onChange={(e) =>
                            setInviteInputs((prev) => ({ ...prev, [grp.id]: e.target.value }))
                          }
                          placeholder="Invite by username or NEXORA ID..."
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleInviteMember(grp.id)}
                          className="min-h-[38px] px-4 rounded-xl bg-[#212329] border border-white/10 text-xs text-[#22D3EE] font-semibold cursor-pointer"
                        >
                          Invite
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
