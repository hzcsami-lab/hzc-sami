import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  Check,
  Copy,
  Download,
  FolderPlus,
  Link2,
  Loader2,
  QrCode,
  Rocket,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, readFileAsDataUrl, SERVER_COLOR_PALETTE } from '../lib/api';
import { generateIdentityMatrix } from '../lib/qrCode';
import type {
  ChannelCategoryRecord,
  ChannelRecord,
  PublicUser,
  ReactionRoleBinding,
  ServerCategory,
  ServerInviteRecord,
  ServerPermissionFlag,
  ServerRecord,
  ServerRoleRecord,
} from '../types';
import { Avatar } from './Avatar';

const SERVER_CATEGORIES: ServerCategory[] = [
  'Community',
  'Gaming',
  'Education',
  'Technology',
  'Art & Design',
];

const PERMISSION_FLAGS: { key: ServerPermissionFlag; label: string }[] = [
  { key: 'send_messages', label: 'Send Messages' },
  { key: 'pin_messages', label: 'Pin Messages' },
  { key: 'manage_channels', label: 'Manage Channels' },
  { key: 'manage_roles', label: 'Manage Roles' },
  { key: 'moderate_messages', label: 'Moderate Messages' },
  { key: 'kick_members', label: 'Kick Members' },
  { key: 'ban_members', label: 'Ban Members' },
  { key: 'manage_events', label: 'Manage Events' },
];

interface ServerStudioModalProps {
  server: ServerRecord;
  channels: ChannelRecord[];
  categories: ChannelCategoryRecord[];
  roles: ServerRoleRecord[];
  reactionRoles: ReactionRoleBinding[];
  members: PublicUser[];
  currentUser: PublicUser;
  onClose: () => void;
  onServerUpdated: (server: ServerRecord) => void;
  onUserUpdated: (user: PublicUser) => void;
  onCategoryAdded: (cat: ChannelCategoryRecord) => void;
  onRoleAdded: (role: ServerRoleRecord) => void;
  onReactionRoleAdded: (rr: ReactionRoleBinding) => void;
}

export function ServerStudioModal({
  server,
  channels,
  categories,
  roles,
  reactionRoles,
  members,
  currentUser,
  onClose,
  onServerUpdated,
  onUserUpdated,
  onCategoryAdded,
  onRoleAdded,
  onReactionRoleAdded,
}: ServerStudioModalProps) {
  const [tab, setTab] = useState<'studio' | 'invites' | 'categories' | 'roles' | 'moderation' | 'analytics'>(
    'studio'
  );
  const [name, setName] = useState(server.name);
  const [category, setCategory] = useState<ServerCategory>(server.category || 'Community');
  const [description, setDescription] = useState(server.description || '');
  const [slug, setSlug] = useState(server.slug || '');
  const [themeAccent, setThemeAccent] = useState(server.themeAccent || server.iconColor);
  const [welcomeMessage, setWelcomeMessage] = useState(server.welcomeMessage || '');
  const [rulesText, setRulesText] = useState((server.rules || []).join('\n'));
  const [requireRulesAcceptance, setRequireRulesAcceptance] = useState(
    Boolean(server.requireRulesAcceptance)
  );
  const [bannerPreview, setBannerPreview] = useState<string | null>(server.bannerUrl || null);
  const [pendingBannerUrl, setPendingBannerUrl] = useState<string | null>(null);
  const [keywordsText, setKeywordsText] = useState((server.autoModKeywords || []).join(', '));

  const [invites, setInvites] = useState<ServerInviteRecord[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [inviteMaxUses, setInviteMaxUses] = useState<string>('');
  const [inviteExpiryHours, setInviteExpiryHours] = useState<string>('24');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleColor, setRoleColor] = useState('#22D3EE');
  const [rolePerms, setRolePerms] = useState<ServerPermissionFlag[]>(['send_messages']);
  const [rrChannelId, setRrChannelId] = useState(channels[0]?.id || '');
  const [rrMessageId, setRrMessageId] = useState('');
  const [rrEmoji, setRrEmoji] = useState('🔥');
  const [rrRoleId, setRrRoleId] = useState(roles[0]?.id || '');

  const [analytics, setAnalytics] = useState<Record<string, number> | null>(null);
  const [backupJson, setBackupJson] = useState('');
  const [restoreText, setRestoreText] = useState('');
  const [copiedSlug, setCopiedSlug] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isOwner = server.ownerId === currentUser.id;
  const nextBoostTarget =
    server.boostLevel === 0 ? 2 : server.boostLevel === 1 ? 5 : server.boostLevel === 2 ? 10 : 10;
  const boostPct = Math.min(100, Math.round((server.boostCount / nextBoostTarget) * 100));

  useEffect(() => {
    if (tab === 'analytics') {
      api
        .getServerAnalytics(server.id)
        .then((res) => setAnalytics(res.analytics))
        .catch(() => {});
    } else if (tab === 'invites') {
      setLoadingInvites(true);
      api
        .getServerInvites(server.id)
        .then((res) => setInvites(res.invites))
        .catch(() => {})
        .finally(() => setLoadingInvites(false));
    }
  }, [tab, server.id]);

  async function handleBannerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file, 12);
      setBannerPreview(dataUrl);
      const up = await api.uploadImage(dataUrl, 'banner');
      setPendingBannerUrl(up.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload banner.');
    }
  }

  async function handleSaveStudio(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const rules = rulesText
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean);
      const res = await api.updateServer(server.id, {
        name,
        category,
        description: description.trim(),
        slug: slug.trim() || null,
        themeAccent,
        welcomeMessage,
        rules,
        requireRulesAcceptance,
        bannerUrl: pendingBannerUrl ?? bannerPreview,
        autoModKeywords: keywordsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      onServerUpdated(res.server);
      setNotice('NEXORA Server Studio settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save studio changes.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateCustomInvite(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const maxUsesNum = inviteMaxUses.trim() ? Number(inviteMaxUses.trim()) : null;
      const expiryNum = inviteExpiryHours.trim() ? Number(inviteExpiryHours.trim()) : null;
      const res = await api.createServerInvite(server.id, {
        maxUses: maxUsesNum && maxUsesNum > 0 ? maxUsesNum : null,
        expiresInHours: expiryNum && expiryNum > 0 ? expiryNum : null,
      });
      setInvites((prev) => [res.invite, ...prev]);
      setNotice(`Created custom invite code ${res.invite.code}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create custom invite.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteInvite(inviteId: string) {
    try {
      await api.deleteServerInvite(server.id, inviteId);
      setInvites((prev) => prev.filter((i) => i.id !== inviteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete invite.');
    }
  }

  async function handleBoostServer() {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.boostServer(server.id);
      onServerUpdated(res.server);
      onUserUpdated(res.user);
      setNotice(`Boosted ${res.server.name}! Level ${res.server.boostLevel} (${res.server.boostCount} boosts).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to boost server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.createCategory(server.id, newCatName.trim());
      onCategoryAdded(res.category);
      setNewCatName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create category.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    if (!roleName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.createServerRole(server.id, {
        name: roleName.trim(),
        color: roleColor,
        permissions: rolePerms,
      });
      onRoleAdded(res.role);
      setRoleName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create role.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAssignMemberRole(userId: string, roleId: string, hasIt: boolean) {
    const currentRoles = server.memberRoles?.[userId] || [];
    const next = hasIt ? currentRoles.filter((id) => id !== roleId) : [...currentRoles, roleId];
    setLoading(true);
    try {
      const res = await api.assignMemberRoles(server.id, userId, next);
      onServerUpdated(res.server);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member roles.');
    } finally {
      setLoading(false);
    }
  }

  async function handleModerate(userId: string, action: 'kick' | 'timeout' | 'ban' | 'unban') {
    setLoading(true);
    setError(null);
    try {
      const res = await api.moderateServerMember(
        server.id,
        userId,
        action,
        action === 'timeout' ? 10 : undefined
      );
      onServerUpdated(res.server);
      setNotice(`Applied ${action} moderation action.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateReactionRole(e: FormEvent) {
    e.preventDefault();
    if (!rrChannelId || !rrMessageId.trim() || !rrEmoji.trim() || !rrRoleId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.createReactionRole(server.id, {
        channelId: rrChannelId,
        messageId: rrMessageId.trim(),
        emoji: rrEmoji.trim(),
        roleId: rrRoleId,
      });
      onReactionRoleAdded(res.reactionRole);
      setRrMessageId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to bind reaction role.');
    } finally {
      setLoading(false);
    }
  }

  async function handleExportBackup() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.exportServerBackup(server.id);
      const text = JSON.stringify(res.backup, null, 2);
      setBackupJson(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRestoreBackup() {
    if (!restoreText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const parsed = JSON.parse(restoreText);
      const res = await api.restoreServerBackup(server.id, parsed);
      onServerUpdated(res.server);
      setNotice('Server configuration restored from JSON backup.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid backup JSON.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-[#18191D] border border-white/10 shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#22D3EE]" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                NEXORA Studio — {server.name}
              </h2>
              <p className="text-xs text-zinc-400">
                Boost Level {server.boostLevel} · {server.boostCount} Boosts · {server.memberIds.length} Members
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Studio"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Sub-nav Tabs */}
        <div className="px-6 pt-3 border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'studio', label: 'Appearance & Rules', icon: Sparkles },
            { id: 'invites', label: 'Invites & QR', icon: Link2 },
            { id: 'categories', label: 'Categories', icon: FolderPlus },
            { id: 'roles', label: 'Roles & Reaction Roles', icon: Shield },
            { id: 'moderation', label: 'Members & Auto-Mod', icon: Users },
            { id: 'analytics', label: 'Analytics & Backup', icon: Activity },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id as typeof tab);
                  setError(null);
                  setNotice(null);
                }}
                className={`px-3.5 py-2.5 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#22D3EE] text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
              {notice}
            </div>
          )}

          {tab === 'studio' && (
            <div className="space-y-6">
              {/* Server Boost Card */}
              <div className="p-4 rounded-2xl bg-[#111214] border border-[#6D5DF6]/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <Rocket className="w-4 h-4 text-[#22D3EE]" />
                      <span>Server Boost Progress · Level {server.boostLevel}</span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Level 1 (2 boosts): Custom Banner · Level 2 (5 boosts): Priority Audio · Level 3 (10 boosts): Verified Studio Showcase
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleBoostServer()}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#06B6D4] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>
                      Boost Server ({currentUser.isVerifiedOwner ? 'Owner Free' : `${currentUser.boostCredits} credits`})
                    </span>
                  </button>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#1E2027] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE] transition-all"
                    style={{ width: `${boostPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono-tabular text-zinc-400">
                  {server.boostCount} / {nextBoostTarget} boosts toward next tier
                </div>
              </div>

              <form onSubmit={handleSaveStudio} className="space-y-4">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-300">Server Banner</span>
                  <div className="relative h-28 rounded-xl overflow-hidden bg-[#111214] border border-white/10 flex items-center justify-center">
                    {bannerPreview ? (
                      <img src={bannerPreview} alt="Server banner" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xs text-zinc-500">No server banner uploaded</span>
                    )}
                    {isOwner && (
                      <label className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Banner</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleBannerUpload}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">Server Name</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      Vanity Slug Invite
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        disabled={!isOwner}
                        value={slug}
                        onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                        placeholder="nexora-hub"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono-tabular text-white disabled:opacity-60"
                      />
                      {slug && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(slug);
                            setCopiedSlug(true);
                            setTimeout(() => setCopiedSlug(false), 1500);
                          }}
                          className="px-3 rounded-xl bg-[#262830] text-xs text-white cursor-pointer"
                        >
                          {copiedSlug ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-300">Theme Accent</span>
                  <div className="flex items-center gap-2">
                    {SERVER_COLOR_PALETTE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        disabled={!isOwner}
                        onClick={() => setThemeAccent(c)}
                        className={`w-7 h-7 rounded-full cursor-pointer ${
                          themeAccent === c ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">Category</label>
                    <select
                      disabled={!isOwner}
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ServerCategory)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white disabled:opacity-60"
                    >
                      {SERVER_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">Public Description</label>
                    <input
                      type="text"
                      maxLength={140}
                      disabled={!isOwner}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Summarize what members will find here"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Welcome Message Designer
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isOwner}
                    value={welcomeMessage}
                    onChange={(e) => setWelcomeMessage(e.target.value)}
                    placeholder="Welcome to the community! Check rules and say hello."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white resize-none disabled:opacity-60"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Server Rules & Verification</span>
                    <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isOwner}
                        checked={requireRulesAcceptance}
                        onChange={(e) => setRequireRulesAcceptance(e.target.checked)}
                        className="accent-[#6D5DF6]"
                      />
                      <span>Require rule acceptance before chatting</span>
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    disabled={!isOwner}
                    value={rulesText}
                    onChange={(e) => setRulesText(e.target.value)}
                    placeholder="One rule per line (e.g.&#10;1. Be respectful to everyone&#10;2. No spam or self-promotion)"
                    className="w-full px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white resize-none disabled:opacity-60"
                  />
                </div>

                {isOwner && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-5 py-2.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                    >
                      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save Studio Appearance & Rules</span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {tab === 'invites' && (
            <div className="space-y-5">
              {/* Primary Invite + QR */}
              <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] flex flex-col sm:flex-row items-center gap-4 justify-between">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE]">
                    <QrCode className="w-4 h-4" />
                    <span>Primary Server Invite Code</span>
                  </div>
                  <div className="text-lg font-mono-tabular font-bold text-white tracking-wider">
                    {server.inviteCode}
                  </div>
                  <p className="text-xs text-zinc-400">
                    Members can paste this code in “Add a Server → Invite Code” to join immediately.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(server.inviteCode);
                      setCopiedCode(server.inviteCode);
                      setTimeout(() => setCopiedCode(null), 1500);
                    }}
                    className="mt-1 px-3.5 py-2 rounded-xl bg-[#262830] hover:bg-[#31343E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode === server.inviteCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode === server.inviteCode ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
                <div className="w-28 h-28 p-2 rounded-xl bg-white shrink-0">
                  {(() => {
                    const mat = generateIdentityMatrix(server.inviteCode, 21);
                    return (
                      <svg viewBox={`0 0 ${mat.length} ${mat.length}`} className="w-full h-full">
                        {mat.map((row, r) =>
                          row.map((f, c) =>
                            f ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111214" /> : null
                          )
                        )}
                      </svg>
                    );
                  })()}
                </div>
              </div>

              {isOwner && (
                <form
                  onSubmit={handleCreateCustomInvite}
                  className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3"
                >
                  <div className="text-xs font-semibold text-white">Create Custom Expiring Invite</div>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Max Uses (optional)</label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={inviteMaxUses}
                        onChange={(e) => setInviteMaxUses(e.target.value)}
                        placeholder="Unlimited"
                        className="w-full px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-400">Expires After</label>
                      <select
                        value={inviteExpiryHours}
                        onChange={(e) => setInviteExpiryHours(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                      >
                        <option value="1">1 Hour</option>
                        <option value="24">24 Hours</option>
                        <option value="168">7 Days</option>
                        <option value="">Never</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2 px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                      >
                        Generate Invite
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="rounded-xl bg-[#111214] border border-white/[0.06] divide-y divide-white/[0.05]">
                {loadingInvites ? (
                  <div className="p-4 text-xs text-zinc-500">Loading invites...</div>
                ) : invites.length === 0 ? (
                  <div className="p-4 text-xs text-zinc-500">No custom timed invites created yet.</div>
                ) : (
                  invites.map((inv) => (
                    <div key={inv.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono-tabular font-bold text-[#8E82FF]">{inv.code}</div>
                        <div className="text-[11px] text-zinc-400 tabular-nums">
                          Uses: {inv.uses}
                          {inv.maxUses ? ` / ${inv.maxUses}` : ' / ∞'} ·{' '}
                          {inv.expiresAt
                            ? `Expires ${new Date(inv.expiresAt).toLocaleString()}`
                            : 'Never expires'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(inv.code);
                            setCopiedCode(inv.code);
                            setTimeout(() => setCopiedCode(null), 1400);
                          }}
                          className="p-1.5 rounded-lg bg-[#18191D] text-zinc-300 hover:text-white cursor-pointer"
                        >
                          {copiedCode === inv.code ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteInvite(inv.id)}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="space-y-4">
              {isOwner && (
                <form onSubmit={handleAddCategory} className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New category name (e.g. VOICE LOUNGES)"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Category
                  </button>
                </form>
              )}
              <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-xl bg-[#111214]">
                {categories.length === 0 ? (
                  <div className="p-4 text-xs text-zinc-500">No custom categories yet.</div>
                ) : (
                  categories.map((cat) => (
                    <div key={cat.id} className="px-4 py-3 flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wider text-zinc-200">
                        {cat.name}
                      </span>
                      <span className="font-mono-tabular text-zinc-500">
                        {channels.filter((c) => c.categoryId === cat.id).length} channels
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'roles' && (
            <div className="space-y-6">
              {isOwner && (
                <form onSubmit={handleCreateRole} className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
                  <div className="text-xs font-semibold text-white">Create Custom Server Role</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      maxLength={28}
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="Moderator, VIP, Event Host..."
                      className="flex-1 px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                    />
                    <input
                      type="color"
                      value={roleColor}
                      onChange={(e) => setRoleColor(e.target.value)}
                      className="w-10 h-9 rounded-lg bg-transparent border border-white/10 cursor-pointer"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                    >
                      Add Role
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {PERMISSION_FLAGS.map((pf) => {
                      const active = rolePerms.includes(pf.key);
                      return (
                        <label key={pf.key} className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setRolePerms((prev) =>
                                active ? prev.filter((p) => p !== pf.key) : [...prev, pf.key]
                              )
                            }
                            className="accent-[#6D5DF6]"
                          />
                          <span>{pf.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">Server Roles</div>
                <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-xl bg-[#111214]">
                  {roles.map((r) => (
                    <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: r.color }} />
                        <span className="font-semibold text-white">{r.name}</span>
                      </div>
                      <span className="text-[11px] text-zinc-400 truncate">
                        {r.permissions.join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {isOwner && roles.length > 0 && channels.length > 0 && (
                <form onSubmit={handleCreateReactionRole} className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
                  <div className="text-xs font-semibold text-white">Bind Reaction Role</div>
                  <div className="grid sm:grid-cols-4 gap-2">
                    <select
                      value={rrChannelId}
                      onChange={(e) => setRrChannelId(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                    >
                      {channels.map((c) => (
                        <option key={c.id} value={c.id}>#{c.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={rrMessageId}
                      onChange={(e) => setRrMessageId(e.target.value)}
                      placeholder="Message ID (msg_...)"
                      className="px-2.5 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                    />
                    <input
                      type="text"
                      required
                      value={rrEmoji}
                      onChange={(e) => setRrEmoji(e.target.value)}
                      placeholder="🔥"
                      className="px-2.5 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                    />
                    <select
                      value={rrRoleId}
                      onChange={(e) => setRrRoleId(e.target.value)}
                      className="px-2.5 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 rounded-xl bg-[#262830] hover:bg-[#31343E] text-white text-xs font-medium cursor-pointer"
                  >
                    Save Reaction Role
                  </button>
                  {reactionRoles.length > 0 && (
                    <div className="text-[11px] text-zinc-400 pt-1">
                      Active bindings: {reactionRoles.length}
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {tab === 'moderation' && (
            <div className="space-y-6">
              {isOwner && (
                <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-white">
                      Auto-Mod Blocked Keywords (comma-separated)
                    </label>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleSaveStudio}
                      className="px-3 py-1.5 rounded-lg bg-[#6D5DF6] text-white text-xs font-medium cursor-pointer"
                    >
                      Update Filter
                    </button>
                  </div>
                  <input
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="scam-link, phishing, spam-phrase"
                    className="w-full px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                  />
                </div>
              )}

              <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-xl bg-[#111214]">
                {members.map((m) => {
                  const assigned = server.memberRoles?.[m.id] || [];
                  const canMod = isOwner && m.id !== server.ownerId;
                  return (
                    <div key={m.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={m.avatarUrl} username={m.username} size="sm" status={m.effectiveStatus} showStatus />
                        <div>
                          <div className="text-xs font-semibold text-white">{m.username}</div>
                          <div className="text-[11px] font-mono-tabular text-zinc-500">
                            {m.nexoraId} {m.id === server.ownerId ? '· Owner' : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isOwner &&
                          roles
                            .filter((r) => !r.isDefault)
                            .map((r) => {
                              const has = assigned.includes(r.id);
                              return (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() => void handleAssignMemberRole(m.id, r.id, has)}
                                  className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer ${
                                    has
                                      ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white'
                                      : 'border-white/10 text-zinc-400'
                                  }`}
                                >
                                  {r.name}
                                </button>
                              );
                            })}
                        {canMod && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleModerate(m.id, 'timeout')}
                              className="px-2 py-1 rounded-md bg-amber-500/15 text-amber-300 text-[11px] cursor-pointer"
                            >
                              Timeout 10m
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleModerate(m.id, 'kick')}
                              className="px-2 py-1 rounded-md bg-rose-500/15 text-rose-300 text-[11px] cursor-pointer"
                            >
                              Kick
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleModerate(m.id, 'ban')}
                              className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] cursor-pointer"
                            >
                              Ban
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'analytics' && (
            <div className="space-y-6">
              {analytics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Members', value: analytics.memberCount ?? server.memberIds.length },
                    { label: 'Channels', value: analytics.channelCount ?? channels.length },
                    { label: 'Total Messages', value: analytics.messageCount ?? 0 },
                    { label: 'Active Voice', value: analytics.activeVoiceUsers ?? 0 },
                  ].map((s) => (
                    <div key={s.label} className="p-4 rounded-xl bg-[#111214] border border-white/[0.06]">
                      <div className="text-[11px] text-zinc-400">{s.label}</div>
                      <div className="text-xl font-display font-bold font-mono-tabular text-white mt-1">
                        {s.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isOwner && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Export JSON Backup</span>
                      <button
                        type="button"
                        onClick={() => void handleExportBackup()}
                        className="px-3 py-1.5 rounded-lg bg-[#262830] hover:bg-[#31343E] text-white text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Generate
                      </button>
                    </div>
                    {backupJson && (
                      <textarea
                        readOnly
                        rows={6}
                        value={backupJson}
                        className="w-full p-2.5 rounded-xl bg-[#18191D] border border-white/10 text-[11px] font-mono-tabular text-zinc-300"
                      />
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Restore From Backup JSON</span>
                      <button
                        type="button"
                        disabled={!restoreText.trim() || loading}
                        onClick={() => void handleRestoreBackup()}
                        className="px-3 py-1.5 rounded-lg bg-[#6D5DF6] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                    <textarea
                      rows={6}
                      value={restoreText}
                      onChange={(e) => setRestoreText(e.target.value)}
                      placeholder="Paste exported JSON backup payload..."
                      className="w-full p-2.5 rounded-xl bg-[#18191D] border border-white/10 text-[11px] font-mono-tabular text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
