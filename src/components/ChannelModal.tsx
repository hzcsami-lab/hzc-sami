import { useState, type FormEvent } from 'react';
import { Clock, Hash, Loader2, Lock, Trash2, Users, Volume2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { ChannelCategoryRecord, ChannelPermission, ChannelRecord, ChannelType } from '../types';

interface ChannelModalProps {
  serverId: string;
  categories?: ChannelCategoryRecord[];
  defaultType?: ChannelType;
  defaultCategoryId?: string | null;
  channel?: ChannelRecord | null;
  canDelete: boolean;
  onClose: () => void;
  onCreated: (channel: ChannelRecord) => void;
  onUpdated: (channel: ChannelRecord) => void;
  onDeleted: (channelId: string) => void;
}

export function ChannelModal({
  serverId,
  categories = [],
  defaultType = 'text',
  defaultCategoryId = null,
  channel,
  canDelete,
  onClose,
  onCreated,
  onUpdated,
  onDeleted,
}: ChannelModalProps) {
  const [name, setName] = useState(channel?.name || '');
  const [description, setDescription] = useState(channel?.description || '');
  const [channelType, setChannelType] = useState<ChannelType>(channel?.type || defaultType);
  const [categoryId, setCategoryId] = useState<string>(channel?.categoryId || defaultCategoryId || '');
  const [permission, setPermission] = useState<ChannelPermission>(
    channel?.permission || 'everyone'
  );
  const [isTemporary, setIsTemporary] = useState(Boolean(channel?.isTemporary));
  const [ttlMinutes, setTtlMinutes] = useState(60);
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
          categoryId: categoryId || null,
        });
        onUpdated(res.channel);
      } else {
        const res = await api.createChannel(serverId, {
          name,
          description,
          permission,
          type: channelType,
          categoryId: categoryId || null,
          isTemporary,
          ttlMinutes: isTemporary ? ttlMinutes : undefined,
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
            {isEdit
              ? `Edit ${channel?.type === 'voice' ? 'Voice' : '#'}${channel?.name}`
              : channelType === 'voice'
              ? 'Create Voice Channel'
              : 'Create Text Channel'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {!isEdit && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-300">Channel Type</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setChannelType('text')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    channelType === 'text'
                      ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Hash className="w-3.5 h-3.5 text-[#6D5DF6]" />
                    <span>Text Channel</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1">
                    Messages, polls, files & threads
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setChannelType('voice')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    channelType === 'voice'
                      ? 'bg-[#06B6D4]/15 border-[#06B6D4] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Volume2 className="w-3.5 h-3.5 text-[#22D3EE]" />
                    <span>Voice Channel</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1">
                    Live WebRTC audio, video & screen share
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="chn-name" className="block text-xs font-medium text-zinc-300">
              Channel Name
            </label>
            <div className="relative">
              {channelType === 'voice' ? (
                <Volume2 className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              ) : (
                <Hash className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              )}
              <input
                id="chn-name"
                type="text"
                required
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                placeholder={channelType === 'voice' ? 'squad-lounge' : 'design-critique'}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>
          </div>

          {categories.length > 0 && (
            <div className="space-y-1.5">
              <label htmlFor="chn-cat" className="block text-xs font-medium text-zinc-300">
                Category
              </label>
              <select
                id="chn-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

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

          {channelType === 'text' && (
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
          )}

          {!isEdit && (
            <div className="p-3 rounded-xl bg-[#111214] border border-white/[0.06] space-y-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
                  Temporary Auto-Expiring Channel
                </span>
                <input
                  type="checkbox"
                  checked={isTemporary}
                  onChange={(e) => setIsTemporary(e.target.checked)}
                  className="accent-[#6D5DF6] w-4 h-4 cursor-pointer"
                />
              </label>
              {isTemporary && (
                <div className="flex items-center gap-2 text-xs text-zinc-400 pt-1">
                  <span>Auto-delete after</span>
                  <select
                    value={ttlMinutes}
                    onChange={(e) => setTtlMinutes(Number(e.target.value))}
                    className="px-2 py-1 rounded-lg bg-[#18191D] border border-white/10 text-white text-xs"
                  >
                    <option value={15}>15 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={360}>6 hours</option>
                    <option value={1440}>24 hours</option>
                  </select>
                </div>
              )}
            </div>
          )}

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
