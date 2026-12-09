import { useState, type FormEvent } from 'react';
import { Hash, Loader2, Lock, Trash2, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import type { ChannelPermission, ChannelRecord } from '../types';

interface ChannelModalProps {
  serverId: string;
  channel?: ChannelRecord | null;
  canDelete: boolean;
  onClose: () => void;
  onCreated: (channel: ChannelRecord) => void;
  onUpdated: (channel: ChannelRecord) => void;
  onDeleted: (channelId: string) => void;
}

export function ChannelModal({
  serverId,
  channel,
  canDelete,
  onClose,
  onCreated,
  onUpdated,
  onDeleted,
}: ChannelModalProps) {
  const [name, setName] = useState(channel?.name || '');
  const [description, setDescription] = useState(channel?.description || '');
  const [permission, setPermission] = useState<ChannelPermission>(
    channel?.permission || 'everyone'
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = Boolean(channel);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isEdit && channel) {
        const res = await api.updateChannel(channel.id, {
          name,
          description,
          permission,
        });
        onUpdated(res.channel);
      } else {
        const res = await api.createChannel(serverId, {
          name,
          description,
          permission,
        });
        onCreated(res.channel);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save channel.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!channel) return;
    setError(null);
    setLoading(true);
    try {
      await api.deleteChannel(channel.id);
      onDeleted(channel.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete channel.');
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
          <h3 className="font-display text-lg font-bold text-white">
            {isEdit ? `Edit #${channel?.name}` : 'Create Text Channel'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="chn-name" className="block text-xs font-medium text-zinc-300">
              Channel Name
            </label>
            <div className="relative">
              <Hash className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="chn-name"
                type="text"
                required
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                placeholder="design-critique"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="chn-desc" className="block text-xs font-medium text-zinc-300">
              Channel Topic & Description
            </label>
            <textarea
              id="chn-desc"
              rows={2}
              maxLength={160}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this channel for?"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">Posting Permissions</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPermission('everyone')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  permission === 'everyone'
                    ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                    : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Users className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>All Members</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  Everyone in the server can post.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPermission('owner_only')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  permission === 'owner_only'
                    ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                    : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5 text-[#6D5DF6]" />
                  <span>Owner Only</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  Members can read & react only.
                </div>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {isEdit && canDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={loading}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-2 text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Channel</span>
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isEdit ? 'Save Channel' : 'Create Channel'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
