import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  Palette,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  AVATAR_DECORATIONS,
  PRESET_AVATARS,
  PROFILE_THEMES,
  readFileAsDataUrl,
} from '../lib/api';
import type {
  AvatarDecorationId,
  PremiumFeatureKey,
  PresenceStatus,
  ProfileThemeId,
  PublicUser,
  StoreSku,
} from '../types';
import { Avatar, STATUS_COLORS, STATUS_LABELS } from './Avatar';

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

export function ProfileSettingsModal({
  user,
  soundEnabled,
  onToggleSound,
  onUpdated,
  onOpenStore,
  onLogout,
  onClose,
}: ProfileSettingsModalProps) {
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(user.bannerUrl || null);
  const [profileTheme, setProfileTheme] = useState<ProfileThemeId>(user.profileTheme || 'default');
  const [avatarDecoration, setAvatarDecoration] = useState<AvatarDecorationId>(
    user.avatarDecoration || 'none'
  );
  const [statusPreference, setStatusPreference] = useState<PresenceStatus>(user.statusPreference);
  const [uploadingTarget, setUploadingTarget] = useState<'avatar' | 'banner' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function hasFeature(key: PremiumFeatureKey): boolean {
    return user.isVerifiedOwner || user.entitlements.includes(key);
  }

  const canCustomAvatar = hasFeature('custom_avatar');
  const canCustomBanner = hasFeature('profile_banner');
  const canCustomTheme = hasFeature('profile_theme');
  const canDecoration = hasFeature('profile_decoration');

  const previewTheme = PROFILE_THEMES[profileTheme] || PROFILE_THEMES.default;

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingTarget('avatar');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadImage(dataUrl, 'avatar');
      setAvatarUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload avatar.');
    } finally {
      setUploadingTarget(null);
    }
  }

  async function handleBannerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingTarget('banner');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadImage(dataUrl, 'banner');
      setBannerUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload banner.');
    } finally {
      setUploadingTarget(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.updateProfile({
        username,
        bio,
        avatarUrl,
        bannerUrl,
        profileTheme,
        avatarDecoration,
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl bg-[#18191D] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06] shrink-0">
          <div>
            <h3 className="font-display text-lg font-bold text-white">User Profile & Customization</h3>
            <p className="text-xs text-zinc-400">
              {user.isVerifiedOwner
                ? 'Verified Platform Owner · All Premium features unlocked free'
                : 'Customize your appearance and presence across NEXORA CHAT'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {/* Live Profile Card Preview */}
          <div className={`rounded-2xl border overflow-hidden shadow-lg ${previewTheme.cardClass}`}>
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
                    <span className="font-display font-bold text-base text-white truncate">
                      {username || user.username}
                    </span>
                    {user.isVerifiedOwner && (
                      <ShieldCheck className="w-4 h-4 text-[#8E82FF] shrink-0" />
                    )}
                  </div>
                  <div className={`text-xs truncate ${previewTheme.accentClass}`}>
                    {bio.trim() || STATUS_LABELS[statusPreference]}
                  </div>
                </div>
              </div>
              {!user.isVerifiedOwner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('premium_bundle');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/30 border border-[#6D5DF6]/40 text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Premium Store</span>
                </button>
              )}
            </div>
          </div>

          {/* Avatar Picker & Custom Upload */}
          <div className="space-y-2.5">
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
                  <Lock className="w-3 h-3" />
                  <span>Unlock Custom Upload ($2.99)</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {PRESET_AVATARS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setAvatarUrl(preset.url)}
                  title={preset.label}
                  className={`rounded-full p-0.5 cursor-pointer ${
                    avatarUrl === preset.url
                      ? 'ring-2 ring-[#6D5DF6]'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <Avatar src={preset.url} username={preset.label} size="md" />
                </button>
              ))}

              {canCustomAvatar ? (
                <label className="px-3 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer">
                  {uploadingTarget === 'avatar' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6D5DF6]" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Upload Custom Avatar</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarUpload}
                    disabled={uploadingTarget !== null}
                    className="sr-only"
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('custom_avatar');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 hover:border-[#6D5DF6]/50 text-xs text-zinc-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#8E82FF]" />
                  <span>Custom Avatar Upload</span>
                </button>
              )}
            </div>
          </div>

          {/* Profile Banner */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">Profile Banner</span>
              {!canCustomBanner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('profile_banner');
                  }}
                  className="text-xs text-[#8E82FF] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlock Banner ($3.99)</span>
                </button>
              )}
            </div>

            {canCustomBanner ? (
              <div className="flex items-center gap-2 flex-wrap">
                <label className="px-3.5 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer">
                  {uploadingTarget === 'banner' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6D5DF6]" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{bannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleBannerUpload}
                    disabled={uploadingTarget !== null}
                    className="sr-only"
                  />
                </label>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl(null)}
                    className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-medium text-rose-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Banner</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStore('profile_banner');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 hover:border-[#6D5DF6]/50 text-xs text-zinc-400 hover:text-white flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-[#8E82FF]" />
                  <span>Unlock custom wide profile banners</span>
                </span>
                <span className="font-mono-tabular text-[#8E82FF]">$3.99</span>
              </button>
            )}
          </div>

          {/* Profile Theme */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#8E82FF]" />
                <span>Profile Theme</span>
              </span>
              {!canCustomTheme && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('profile_theme');
                  }}
                  className="text-xs text-[#8E82FF] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlock Themes ($2.99)</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {THEME_KEYS.map((key) => {
                const t = PROFILE_THEMES[key];
                const locked = key !== 'default' && !canCustomTheme;
                const selected = profileTheme === key;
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
                    className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#6D5DF6] bg-[#6D5DF6]/15'
                        : 'border-white/10 bg-[#111214] hover:border-white/25'
                    }`}
                  >
                    <div
                      className={`h-4 rounded-md bg-gradient-to-r ${t.bannerFallback} mb-1.5`}
                    />
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-200 truncate">
                        {t.label}
                      </span>
                      {locked ? (
                        <Lock className="w-3 h-3 text-zinc-500 shrink-0" />
                      ) : selected ? (
                        <Check className="w-3 h-3 text-[#8E82FF] shrink-0" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Avatar Decoration */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span>Avatar Decoration</span>
              </span>
              {!canDecoration && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('profile_decoration');
                  }}
                  className="text-xs text-[#8E82FF] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlock Decorations ($2.99)</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DECORATION_KEYS.map((key) => {
                const dec = AVATAR_DECORATIONS[key];
                const locked = key !== 'none' && !canDecoration;
                const selected = avatarDecoration === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        onClose();
                        onOpenStore('profile_decoration');
                      } else {
                        setAvatarDecoration(key);
                      }
                    }}
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#6D5DF6] bg-[#6D5DF6]/15'
                        : 'border-white/10 bg-[#111214] hover:border-white/25'
                    }`}
                  >
                    <Avatar src={avatarUrl} username={username || user.username} size="sm" decoration={key} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-zinc-200 truncate">
                        {dec.label}
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate">
                        {locked ? 'Premium' : selected ? 'Active' : 'Available'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-username" className="block text-xs font-medium text-zinc-300">
                Username
              </label>
              <input
                id="prof-username"
                type="text"
                required
                minLength={2}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-bio" className="block text-xs font-medium text-zinc-300">
                Custom Status
              </label>
              <input
                id="prof-bio"
                type="text"
                maxLength={140}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What are you working on?"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">Presence Indicator</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUS_OPTIONS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusPreference(st)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                    statusPreference === st
                      ? 'bg-[#6D5DF6]/15 border-[#6D5DF6] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300 hover:border-white/20'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_COLORS[st]}`} />
                    <span className="truncate">{st === 'offline' ? 'Invisible' : STATUS_LABELS[st]}</span>
                  </span>
                  {statusPreference === st && <Check className="w-3.5 h-3.5 text-[#6D5DF6] shrink-0" />}
                </button>
              ))}
            </div>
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
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || uploadingTarget !== null}
                className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Profile</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
