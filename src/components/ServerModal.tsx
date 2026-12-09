import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, readFileAsDataUrl, SERVER_COLOR_PALETTE } from '../lib/api';
import type {
  ChannelRecord,
  OwnerServerSummary,
  PublicUser,
  ServerCategory,
  ServerRecord,
  ServerVisibility,
} from '../types';

const SERVER_CATEGORIES: ServerCategory[] = [
  'Community',
  'Gaming',
  'Education',
  'Technology',
  'Art & Design',
];

interface ServerModalProps {
  mode: 'create_or_join' | 'settings';
  server?: ServerRecord | null;
  currentUser: PublicUser;
  onClose: () => void;
  onServerCreated: (server: ServerRecord, channels: ChannelRecord[]) => void;
  onServerJoined: (server: ServerRecord, channels: ChannelRecord[], members: PublicUser[]) => void;
  onServerUpdated: (server: ServerRecord) => void;
  onServerDeleted: (serverId: string) => void;
}

export function ServerModal({
  mode,
  server,
  currentUser,
  onClose,
  onServerCreated,
  onServerJoined,
  onServerUpdated,
  onServerDeleted,
}: ServerModalProps) {
  const [tab, setTab] = useState<'create' | 'join' | 'explore'>('create');
  const [name, setName] = useState(server?.name || '');
  const [category, setCategory] = useState<ServerCategory>(server?.category || 'Community');
  const [description, setDescription] = useState(server?.description || '');
  const [visibility, setVisibility] = useState<ServerVisibility>(
    server?.visibility || 'private'
  );
  const [iconColor, setIconColor] = useState(server?.iconColor || SERVER_COLOR_PALETTE[0]);
  const [iconPreview, setIconPreview] = useState<string | null>(server?.iconUrl || null);
  const [pendingUploadUrl, setPendingUploadUrl] = useState<string | null>(null);
  const [template, setTemplate] = useState<'community' | 'blank'>('community');
  const [inviteInput, setInviteInput] = useState('');
  const [publicServers, setPublicServers] = useState<OwnerServerSummary[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOwner = Boolean(server && server.ownerId === currentUser.id);

  useEffect(() => {
    if (mode !== 'create_or_join' || tab !== 'explore') return;
    let cancelled = false;
    setLoadingPublic(true);
    api
      .getPublicServers()
      .then((res) => {
        if (!cancelled) setPublicServers(res.servers);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load public servers.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPublic(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, tab]);

  async function handleIconUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setIconPreview(dataUrl);
      const uploaded = await api.uploadImage(dataUrl);
      setPendingUploadUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload server icon.');
    }
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.createServer({
        name,
        iconUrl: pendingUploadUrl,
        iconColor,
        visibility,
        category,
        description: description.trim() || undefined,
        template,
      });
      onServerCreated(res.server, res.channels);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const cleaned = inviteInput.trim();
    try {
      if (cleaned.toUpperCase().startsWith('NX-')) {
        const res = await api.joinServer(cleaned);
        onServerJoined(res.server, res.channels, res.members);
      } else {
        try {
          const res = await api.joinServerBySlug(cleaned.toLowerCase());
          onServerJoined(res.server, res.channels, res.members);
        } catch {
          const res = await api.joinServer(cleaned);
          onServerJoined(res.server, res.channels, res.members);
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid invite code or server slug.');
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinPublic(serverId: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await api.joinPublicServer(serverId);
      onServerJoined(res.server, res.channels, res.members);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join public server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!server) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.updateServer(server.id, {
        name,
        visibility,
        category,
        description: description.trim(),
        iconColor,
        iconUrl: pendingUploadUrl ?? (iconPreview === null ? null : server.iconUrl),
      });
      onServerUpdated(res.server);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegenerateInvite() {
    if (!server) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.updateServer(server.id, { regenerateInvite: true });
      onServerUpdated(res.server);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate invite code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteServer() {
    if (!server) return;
    setError(null);
    setLoading(true);
    try {
      await api.deleteServer(server.id);
      onServerDeleted(server.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyInvite() {
    if (!server) return;
    try {
      await navigator.clipboard.writeText(server.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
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
            {mode === 'create_or_join' ? 'Add a Server' : `Server Settings — ${server?.name}`}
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

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {mode === 'create_or_join' && (
            <div className="grid grid-cols-3 p-1 rounded-xl bg-[#111214] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setTab('create');
                  setError(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  tab === 'create' ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('join');
                  setError(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  tab === 'join' ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Invite Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('explore');
                  setError(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  tab === 'explore' ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Public
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {mode === 'create_or_join' && tab === 'explore' ? (
            <div className="space-y-3">
              {loadingPublic ? (
                <div className="py-10 flex items-center justify-center text-xs text-zinc-400 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
                  <span>Loading public servers...</span>
                </div>
              ) : publicServers.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-medium text-zinc-300">No public servers yet</p>
                  <p className="text-xs text-zinc-500">
                    Create a public server or join a private server with an invite code.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {publicServers.map((srv) => (
                    <div key={srv.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          style={{ backgroundColor: srv.iconUrl ? '#111214' : srv.iconColor }}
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
                          <div className="text-sm font-semibold text-white truncate">
                            {srv.name}
                          </div>
                          <div className="text-xs text-zinc-400 font-mono-tabular">
                            {srv.memberCount} members · Owner: {srv.ownerUsername}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleJoinPublic(srv.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : mode === 'create_or_join' && tab === 'join' ? (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="invite-code" className="block text-xs font-medium text-zinc-300">
                  Invite Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="invite-code"
                    type="text"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="NX-7K9P2A"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono-tabular uppercase text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                  />
                </div>
                <p className="text-xs text-zinc-400">
                  Ask a server owner for their 6-character NEXORA invite code.
                </p>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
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
                  className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Join Server</span>
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={mode === 'create_or_join' ? handleCreateSubmit : handleUpdateSubmit}
              className="space-y-4"
            >
              {/* Server Icon & Color */}
              <div className="flex items-center gap-4">
                <label
                  className="relative w-16 h-16 rounded-2xl flex items-center justify-center overflow-hidden cursor-pointer border border-white/15 shrink-0 group"
                  style={{ backgroundColor: iconPreview ? '#111214' : iconColor }}
                >
                  {iconPreview ? (
                    <img
                      src={iconPreview}
                      alt="Server icon"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display font-bold text-xl text-white">
                      {(name.trim() || 'NX').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Upload className="w-4 h-4 text-white" />
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleIconUpload}
                    disabled={mode === 'settings' && !isOwner}
                    className="sr-only"
                  />
                </label>

                <div className="space-y-2 flex-1">
                  <span className="block text-xs font-medium text-zinc-300">Accent Color</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {SERVER_COLOR_PALETTE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        disabled={mode === 'settings' && !isOwner}
                        onClick={() => {
                          setIconColor(c);
                          setIconPreview(null);
                          setPendingUploadUrl(null);
                        }}
                        aria-label={`Color ${c}`}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          iconColor === c && !iconPreview
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="srv-name" className="block text-xs font-medium text-zinc-300">
                  Server Name
                </label>
                <input
                  id="srv-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={48}
                  disabled={mode === 'settings' && !isOwner}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Design Collective"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6] disabled:opacity-60"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="srv-cat" className="block text-xs font-medium text-zinc-300">
                    Category
                  </label>
                  <select
                    id="srv-cat"
                    disabled={mode === 'settings' && !isOwner}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ServerCategory)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white disabled:opacity-60"
                  >
                    {SERVER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="srv-desc" className="block text-xs font-medium text-zinc-300">
                    Short Description
                  </label>
                  <input
                    id="srv-desc"
                    type="text"
                    maxLength={140}
                    disabled={mode === 'settings' && !isOwner}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What is this community about?"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white placeholder:text-zinc-500 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Server Visibility */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">Server Visibility</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={mode === 'settings' && !isOwner}
                    onClick={() => setVisibility('private')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      visibility === 'private'
                        ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                        : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Lock className="w-3.5 h-3.5 text-[#6D5DF6]" />
                      <span>Private</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Invite code required to join
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={mode === 'settings' && !isOwner}
                    onClick={() => setVisibility('public')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      visibility === 'public'
                        ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                        : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Globe className="w-3.5 h-3.5 text-[#3B82F6]" />
                      <span>Public</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Listed in Public directory
                    </div>
                  </button>
                </div>
              </div>

              {mode === 'create_or_join' && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-300">Starter Channels</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setTemplate('community')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        template === 'community'
                          ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                          : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-semibold">Community Hub</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        general, announcements, media
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplate('blank')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        template === 'blank'
                          ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                          : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-semibold">Blank Space</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Starts with #general only
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {mode === 'settings' && server && (
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-300">Invite Code</span>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={handleRegenerateInvite}
                        disabled={loading}
                        className="text-xs text-[#6D5DF6] hover:text-[#8E82FF] flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Regenerate</span>
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-lg bg-[#18191D] text-sm font-mono-tabular text-white tracking-wider">
                      {server.inviteCode}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="px-3 py-2 rounded-lg bg-[#262830] hover:bg-[#31343E] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                {mode === 'settings' && isOwner ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeleteServer}
                        disabled={loading}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-2 rounded-xl text-xs text-zinc-400 hover:text-white cursor-pointer"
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
                      <span>Delete Server</span>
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
                    Close
                  </button>
                  {(mode === 'create_or_join' || isOwner) && (
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : mode === 'create_or_join' ? (
                        <Plus className="w-4 h-4" />
                      ) : null}
                      <span>{mode === 'create_or_join' ? 'Create Server' : 'Save Changes'}</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
