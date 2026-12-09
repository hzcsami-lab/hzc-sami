import { useState, type FormEvent } from 'react';
import { Check, Loader2, LogOut, UserPlus, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import type { GroupDmRecord, PublicUser } from '../types';
import { Avatar } from './Avatar';

interface GroupDmModalProps {
  mode: 'create' | 'manage';
  group?: GroupDmRecord | null;
  currentUser: PublicUser;
  availableUsers: PublicUser[];
  onClose: () => void;
  onCreated?: (group: GroupDmRecord, users: PublicUser[]) => void;
  onUpdated?: (group: GroupDmRecord, users: PublicUser[]) => void;
  onLeft?: (groupId: string) => void;
}

export function GroupDmModal({
  mode,
  group,
  currentUser,
  availableUsers,
  onClose,
  onCreated,
  onUpdated,
  onLeft,
}: GroupDmModalProps) {
  const [name, setName] = useState(group?.name || '');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = availableUsers.filter((u) => u.id !== currentUser.id);

  function togglePick(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : prev.length < 15 ? [...prev, id] : prev
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Select at least 1 member to start a Group DM.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.createGroupDm({
        name: name.trim() || undefined,
        participantIds: selectedIds,
      });
      onCreated?.(res.group, res.users);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRename(e: FormEvent) {
    e.preventDefault();
    if (!group) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.updateGroupDm(group.id, { name: name.trim() });
      onUpdated?.(res.group, res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update group.');
    } finally {
      setLoading(false);
    }
  }

  async function handleMemberAction(payload: { addUserId?: string; removeUserId?: string }) {
    if (!group) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.updateGroupDm(group.id, payload);
      onUpdated?.(res.group, res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update members.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLeave() {
    if (!group) return;
    setError(null);
    setLoading(true);
    try {
      await api.leaveGroupDm(group.id);
      onLeft?.(group.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to leave group.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#22D3EE]" />
            <h3 className="font-display text-base font-bold text-white">
              {mode === 'create' ? 'New Group DM' : `Manage Group — ${group?.name}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {mode === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="grp-name" className="block text-xs font-medium text-zinc-300">
                  Group Name
                </label>
                <input
                  id="grp-name"
                  type="text"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Squad Ops, Design Review..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-zinc-300">
                  <span className="font-medium">Select Members</span>
                  <span className="font-mono-tabular text-zinc-400">{selectedIds.length} selected</span>
                </div>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-white/[0.06] divide-y divide-white/[0.04] bg-[#111214]">
                  {candidates.length === 0 ? (
                    <div className="p-4 text-xs text-zinc-500 text-center">
                      No other members available yet. Add friends or join a server first.
                    </div>
                  ) : (
                    candidates.map((u) => {
                      const picked = selectedIds.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => togglePick(u.id)}
                          className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-white/[0.03] text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              src={u.avatarUrl}
                              username={u.username}
                              size="sm"
                              status={u.effectiveStatus}
                              showStatus
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {u.username}
                              </div>
                              <div className="text-[11px] font-mono-tabular text-zinc-500">
                                {u.nexoraId}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                              picked
                                ? 'bg-[#6D5DF6] border-[#6D5DF6] text-white'
                                : 'border-white/20 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-sm text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || selectedIds.length === 0}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Create Group</span>
                </button>
              </div>
            </form>
          ) : group ? (
            <div className="space-y-5">
              <form onSubmit={handleRename} className="flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-3.5 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium cursor-pointer"
                >
                  Save
                </button>
              </form>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">
                  Members ({group.participantIds.length})
                </div>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-white/[0.06] divide-y divide-white/[0.04] bg-[#111214]">
                  {group.participantIds.map((pid) => {
                    const member = availableUsers.find((u) => u.id === pid);
                    const label = member?.username || pid;
                    const canKick = group.ownerId === currentUser.id && pid !== currentUser.id;
                    return (
                      <div key={pid} className="px-3 py-2 flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={member?.avatarUrl} username={label} size="xs" />
                          <span className="text-xs text-white truncate">{label}</span>
                          {pid === group.ownerId && (
                            <span className="text-[10px] text-[#8E82FF]">Host</span>
                          )}
                        </div>
                        {canKick && (
                          <button
                            type="button"
                            onClick={() => void handleMemberAction({ removeUserId: pid })}
                            className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {candidates.some((u) => !group.participantIds.includes(u.id)) && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-300">Add Member</div>
                  <div className="max-h-32 overflow-y-auto rounded-xl border border-white/[0.06] divide-y divide-white/[0.04] bg-[#111214]">
                    {candidates
                      .filter((u) => !group.participantIds.includes(u.id))
                      .map((u) => (
                        <div key={u.id} className="px-3 py-2 flex items-center justify-between">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar src={u.avatarUrl} username={u.username} size="xs" />
                            <span className="text-xs text-zinc-200 truncate">{u.username}</span>
                          </div>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void handleMemberAction({ addUserId: u.id })}
                            className="px-2.5 py-1 rounded-lg bg-[#262830] hover:bg-[#31343E] text-[11px] text-white flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleLeave}
                  className="px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Group</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#262830] text-xs font-medium text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
