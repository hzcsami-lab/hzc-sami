import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Copy,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Music,
  Palette,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  AVATAR_DECORATIONS,
  NAME_EFFECTS,
  PRESET_AVATARS,
  PROFILE_THEMES,
  readFileAsDataUrl,
} from '../lib/api';
import type {
  AvatarDecorationId,
  LoginHistoryRecord,
  NameEffectId,
  PremiumFeatureKey,
  PresenceStatus,
  ProfileThemeId,
  PublicUser,
  StoreSku,
  UserSessionRecord,
} from '../types';
import { Avatar, NameText, STATUS_COLORS, STATUS_LABELS } from './Avatar';

interface ProfileSettingsModalProps {
  user: PublicUser;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  onUpdated: (user: PublicUser) => void;
  onOpenStore: (highlightSku?: StoreSku) => void;
  onLogout: () => void;
  onClose: () => void;
}

const STATUS_OPTIONS: PresenceStatus[] = ['online', 'idle', 'dnd', 'offline'];
const THEME_KEYS = Object.keys(PROFILE_THEMES) as ProfileThemeId[];
const DECORATION_KEYS = Object.keys(AVATAR_DECORATIONS) as AvatarDecorationId[];
const NAME_EFFECT_KEYS = Object.keys(NAME_EFFECTS) as NameEffectId[];

export function ProfileSettingsModal({
  user,
  soundEnabled,
  onToggleSound,
  onUpdated,
  onOpenStore,
  onLogout,
  onClose,
}: ProfileSettingsModalProps) {
  const [tab, setTab] = useState<'profile' | 'security'>('profile');
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio || '');
  const [customStatusEmoji, setCustomStatusEmoji] = useState(user.customStatusEmoji || '');
  const [customStatusText, setCustomStatusText] = useState(user.customStatusText || '');
  const [profileMusicUrl, setProfileMusicUrl] = useState(user.profileMusicUrl || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(user.bannerUrl || null);
  const [profileBgUrl, setProfileBgUrl] = useState<string | null>(user.profileBgUrl || null);
  const [profileTheme, setProfileTheme] = useState<ProfileThemeId>(user.profileTheme || 'default');
  const [avatarDecoration, setAvatarDecoration] = useState<AvatarDecorationId>(
    user.avatarDecoration || 'none'
  );
  const [nameEffect, setNameEffect] = useState<NameEffectId>(user.nameEffect || 'none');
  const [statusPreference, setStatusPreference] = useState<PresenceStatus>(user.statusPreference);
  const [uploadingTarget, setUploadingTarget] = useState<'avatar' | 'banner' | 'bg' | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Security & 2FA state
  const [secLoading, setSecLoading] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(user.twoFactorEnabled);
  const [backupCodesRemaining, setBackupCodesRemaining] = useState(0);
  const [sessions, setSessions] = useState<Array<UserSessionRecord & { isCurrent?: boolean }>>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [pendingSecret, setPendingSecret] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [revealedBackupCodes, setRevealedBackupCodes] = useState<string[] | null>(null);

  const loadSecurity = useCallback(async () => {
    setSecLoading(true);
    try {
      const res = await api.getSecurityOverview();
      setTwoFactorEnabled(res.twoFactorEnabled);
      setBackupCodesRemaining(res.backupCodesRemaining);
      setSessions(res.sessions);
      setLoginHistory(res.loginHistory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security overview.');
    } finally {
      setSecLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'security') void loadSecurity();
  }, [tab, loadSecurity]);

  function hasFeature(key: PremiumFeatureKey): boolean {
    return user.isVerifiedOwner || user.nitroTier !== 'none' || user.entitlements.includes(key);
  }

  const canCustomAvatar = hasFeature('custom_avatar');
  const canCustomBanner = hasFeature('profile_banner');
  const canCustomTheme = hasFeature('profile_theme');
  const canDecoration = hasFeature('profile_decoration');
  const canNitroPerks = user.isVerifiedOwner || user.nitroTier !== 'none';

  const previewTheme = PROFILE_THEMES[profileTheme] || PROFILE_THEMES.default;

  async function handleImageUpload(
    e: ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'banner' | 'bg'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingTarget(target);
    try {
      const dataUrl = await readFileAsDataUrl(file, canNitroPerks ? 12 : 5);
      const purpose = target === 'avatar' ? 'avatar' : 'banner';
      const uploaded = await api.uploadImage(dataUrl, purpose);
      if (target === 'avatar') setAvatarUrl(uploaded.url);
      else if (target === 'banner') setBannerUrl(uploaded.url);
      else setProfileBgUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploadingTarget(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.updateProfile({
        username,
        bio,
        customStatusEmoji: customStatusEmoji.trim() || null,
        customStatusText: customStatusText.trim() || null,
        profileMusicUrl: profileMusicUrl.trim() || null,
        avatarUrl,
        bannerUrl,
        profileBgUrl,
        profileTheme,
        avatarDecoration,
        nameEffect,
        statusPreference,
      });
      onUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStart2fa() {
    setError(null);
    try {
      const res = await api.setupTwoFactor();
      setPendingSecret(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize 2FA.');
    }
  }

  async function handleEnable2fa(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.enableTwoFactor(verifyCode.trim());
      setRevealedBackupCodes(res.backupCodes);
      setPendingSecret(null);
      setVerifyCode('');
      setTwoFactorEnabled(true);
      onUpdated(res.user);
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  }

  async function handleDisable2fa(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.disableTwoFactor(disableCode.trim());
      setTwoFactorEnabled(false);
      setDisableCode('');
      onUpdated(res.user);
      setNotice('Two-Factor Authentication disabled.');
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable 2FA.');
    }
  }

  async function handleRevokeSession(sessionId: string) {
    try {
      await api.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setNotice('Session revoked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke session.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-[#18191D] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06] shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-bold text-white">Profile & Security</h3>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(user.nexoraId);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 1500);
                }}
                className="text-[11px] font-mono-tabular text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{user.nexoraId}</span>
                {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Level {user.level} · {user.xp} XP · {user.stats.messagesSent} msgs · {user.stats.voiceMinutes} voice mins
            </p>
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

        {/* Modal Tabs */}
        <div className="px-6 pt-2 border-b border-white/[0.06] flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`py-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
              tab === 'profile' ? 'border-[#6D5DF6] text-white' : 'border-transparent text-zinc-400'
            }`}
          >
            Identity & Customization
          </button>
          <button
            type="button"
            onClick={() => setTab('security')}
            className={`py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === 'security' ? 'border-[#22D3EE] text-white' : 'border-transparent text-zinc-400'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Security, 2FA & Sessions</span>
          </button>
        </div>

        {tab === 'profile' ? (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
                {error}
              </div>
            )}

            {/* Live Card Preview */}
            <div className={`rounded-2xl border overflow-hidden shadow-lg relative ${previewTheme.cardClass}`}>
              {profileBgUrl && (
                <img
                  src={profileBgUrl}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                />
              )}
              <div className={`h-24 bg-gradient-to-r ${previewTheme.bannerFallback} relative`}>
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt="Profile banner preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="px-5 pb-4 -mt-8 flex items-end justify-between gap-4 relative z-10">
                <div className="flex items-end gap-3.5 min-w-0">
                  <Avatar
                    src={avatarUrl}
                    username={username || user.username}
                    size="xl"
                    status={statusPreference}
                    showStatus
                    decoration={avatarDecoration}
                    className="ring-4 ring-[#16171B] rounded-full"
                  />
                  <div className="pb-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <NameText
                        username={username || user.username}
                        effect={nameEffect}
                        className="font-display font-bold text-base truncate"
                      />
                      {user.isVerifiedOwner && (
                        <ShieldCheck className="w-4 h-4 text-[#8E82FF] shrink-0" />
                      )}
                    </div>
                    <div className={`text-xs truncate ${previewTheme.accentClass}`}>
                      {customStatusEmoji ? `${customStatusEmoji} ` : ''}
                      {customStatusText || bio.trim() || STATUS_LABELS[statusPreference]}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('premium_bundle');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/30 border border-[#6D5DF6]/40 text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Store</span>
                </button>
              </div>
            </div>

            {/* Avatar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200">Profile Picture</span>
                {!canCustomAvatar && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStore('custom_avatar');
                    }}
                    className="text-xs text-[#8E82FF] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Lock className="w-3 h-3" /> Unlock Custom Upload
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                {PRESET_AVATARS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setAvatarUrl(preset.url)}
                    className={`rounded-full p-0.5 cursor-pointer ${
                      avatarUrl === preset.url ? 'ring-2 ring-[#6D5DF6]' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <Avatar src={preset.url} username={preset.label} size="md" />
                  </button>
                ))}
                {canCustomAvatar && (
                  <label className="px-3 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer">
                    {uploadingTarget === 'avatar' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6D5DF6]" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Upload Avatar / GIF</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleImageUpload(e, 'avatar')}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Banner & Profile Background */}
            {canCustomBanner && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-zinc-200">Profile Banner</span>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 px-3 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{bannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => void handleImageUpload(e, 'banner')}
                        className="sr-only"
                      />
                    </label>
                    {bannerUrl && (
                      <button
                        type="button"
                        onClick={() => setBannerUrl(null)}
                        className="p-2 rounded-xl bg-rose-500/15 text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {canNitroPerks && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-zinc-200">Card Background (Nitro)</span>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 px-3 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#22D3EE]" />
                        <span>{profileBgUrl ? 'Change Bg' : 'Upload Bg'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(e) => void handleImageUpload(e, 'bg')}
                          className="sr-only"
                        />
                      </label>
                      {profileBgUrl && (
                        <button
                          type="button"
                          onClick={() => setProfileBgUrl(null)}
                          className="p-2 rounded-xl bg-rose-500/15 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Themes */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#8E82FF]" /> Profile Theme
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {THEME_KEYS.map((key) => {
                  const t = PROFILE_THEMES[key];
                  const locked = key !== 'default' && !canCustomTheme;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          onClose();
                          onOpenStore('profile_theme');
                        } else {
                          setProfileTheme(key);
                        }
                      }}
                      className={`p-2 rounded-xl border text-left cursor-pointer ${
                        profileTheme === key ? 'border-[#6D5DF6] bg-[#6D5DF6]/15' : 'border-white/10 bg-[#111214]'
                      }`}
                    >
                      <div className={`h-3.5 rounded bg-gradient-to-r ${t.bannerFallback} mb-1`} />
                      <div className="text-[11px] font-medium text-zinc-200 flex justify-between">
                        <span>{t.label}</span>
                        {locked && <Lock className="w-3 h-3 text-zinc-500" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Avatar Decorations & Name Effects */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Avatar Frame</span>
                <select
                  value={avatarDecoration}
                  disabled={!canDecoration && avatarDecoration === 'none'}
                  onChange={(e) => setAvatarDecoration(e.target.value as AvatarDecorationId)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                >
                  {DECORATION_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {AVATAR_DECORATIONS[k].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-zinc-200">Username Effect</span>
                <select
                  value={nameEffect}
                  onChange={(e) => setNameEffect(e.target.value as NameEffectId)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                >
                  {NAME_EFFECT_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {NAME_EFFECTS[k].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Username, Custom Status, Bio & Music Link */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Username</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Custom Status</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={customStatusEmoji}
                    onChange={(e) => setCustomStatusEmoji(e.target.value)}
                    placeholder="⚡"
                    className="w-14 px-2 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-center text-sm text-white"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={customStatusText}
                    onChange={(e) => setCustomStatusText(e.target.value)}
                    placeholder="Building NEXORA"
                    className="flex-1 px-3 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Bio / About</label>
                <input
                  type="text"
                  maxLength={140}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell members about yourself"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <Music className="w-3.5 h-3.5 text-[#22D3EE]" /> Profile Music URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={profileMusicUrl}
                  onChange={(e) => setProfileMusicUrl(e.target.value)}
                  placeholder="https://open.spotify.com/track/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
              </div>
            </div>

            {/* Presence & Sound */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUS_OPTIONS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusPreference(st)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                    statusPreference === st
                      ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className={`w-2.5 h-2.5 rounded-full ${STATUS_COLORS[st]}`} />
                    <span>{st === 'offline' ? 'Invisible' : STATUS_LABELS[st]}</span>
                  </span>
                  {statusPreference === st && <Check className="w-3.5 h-3.5 text-[#6D5DF6]" />}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-[#3B82F6]" />
                <span className="text-xs font-medium text-zinc-200">New message alert chime</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundEnabled}
                onClick={() => onToggleSound(!soundEnabled)}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
                  soundEnabled ? 'bg-[#6D5DF6]' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    soundEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={onLogout}
                className="px-3.5 py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-zinc-300 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || uploadingTarget !== null}
                  className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save Profile</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {notice && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
                {notice}
              </div>
            )}
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                {error}
              </div>
            )}

            {/* 2FA Block */}
            <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#22D3EE]" />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Two-Factor Authentication (TOTP)
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Status:{' '}
                      <strong className={twoFactorEnabled ? 'text-emerald-400' : 'text-amber-300'}>
                        {twoFactorEnabled ? `Enabled (${backupCodesRemaining} backup codes left)` : 'Disabled'}
                      </strong>
                    </div>
                  </div>
                </div>
                {!twoFactorEnabled && !pendingSecret && (
                  <button
                    type="button"
                    onClick={() => void handleStart2fa()}
                    className="px-3.5 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                  >
                    Enable 2FA
                  </button>
                )}
              </div>

              {pendingSecret && (
                <form onSubmit={handleEnable2fa} className="space-y-3 pt-2 border-t border-white/[0.06]">
                  <p className="text-xs text-zinc-300">
                    Add this secret key to Google Authenticator, Authy, or 1Password:
                  </p>
                  <code className="block p-2.5 rounded-xl bg-[#18191D] text-xs font-mono-tabular text-[#22D3EE] break-all">
                    {pendingSecret.secret}
                  </code>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs font-mono-tabular text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Verify & Activate
                    </button>
                  </div>
                </form>
              )}

              {revealedBackupCodes && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <div className="font-bold text-amber-200">
                    Save Your One-Time Backup Codes Now
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono-tabular text-white">
                    {revealedBackupCodes.map((c) => (
                      <div key={c} className="px-2 py-1 rounded bg-[#18191D]">
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {twoFactorEnabled && (
                <form onSubmit={handleDisable2fa} className="flex gap-2 pt-2 border-t border-white/[0.06]">
                  <input
                    type="text"
                    required
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                    placeholder="Enter 2FA code to disable"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs font-mono-tabular text-white"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-rose-600/20 text-rose-300 border border-rose-500/30 text-xs font-semibold cursor-pointer"
                  >
                    Disable 2FA
                  </button>
                </form>
              )}
            </div>

            {/* Active Sessions */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-300">
                Active Sessions ({sessions.length})
              </div>
              {secLoading ? (
                <div className="text-xs text-zinc-500">Loading sessions...</div>
              ) : (
                <div className="divide-y divide-white/[0.05] border border-white/[0.06] rounded-xl bg-[#111214]">
                  {sessions.map((s) => (
                    <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-white truncate">
                          {s.userAgent} {s.isCurrent ? '· Current Session' : ''}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-zinc-500">
                          IP: {s.ip} · Active {new Date(s.lastActiveAt).toLocaleString()}
                        </div>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSession(s.id)}
                          className="text-rose-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Login History */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-300">Recent Login History</div>
              <div className="divide-y divide-white/[0.05] border border-white/[0.06] rounded-xl bg-[#111214] max-h-48 overflow-y-auto">
                {loginHistory.map((h) => (
                  <div key={h.id} className="px-4 py-2 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300">
                      {h.method.toUpperCase()} · {h.ip}
                    </span>
                    <span className={h.success ? 'text-emerald-400' : 'text-rose-400'}>
                      {h.success ? 'Success' : 'Failed'} · {new Date(h.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
