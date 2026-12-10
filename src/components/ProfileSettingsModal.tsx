import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Camera,
  Check,
  Copy,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Music,
  Palette,
  QrCode,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  api,
  AVATAR_DECORATIONS,
  CHAT_THEMES,
  NAME_EFFECTS,
  PRESET_AVATARS,
  PROFILE_THEMES,
  readFileAsDataUrl,
} from '../lib/api';
import { generateIdentityMatrix } from '../lib/qrCode';
import type {
  ActivityStatusRecord,
  AvatarDecorationId,
  ChatThemeId,
  LoginHistoryRecord,
  NameEffectId,
  PremiumFeatureKey,
  PresenceStatus,
  PrivacySettings,
  ProfileThemeId,
  PublicUser,
  SocialLinks,
  StoreProductRecord,
  StoreSku,
  UserSessionRecord,
} from '../types';
import { Avatar, NameText, STATUS_COLORS, STATUS_LABELS } from './Avatar';
import {
  DecorationBadgeChip,
  ProfileBackgroundLayer,
  ProfileBannerLayer,
  ProfileEffectOverlay,
} from './DecorationRenderer';

interface ProfileSettingsModalProps {
  user: PublicUser;
  soundEnabled: boolean;
  browserPushEnabled?: boolean;
  privacySettings?: PrivacySettings;
  catalogMap?: Map<string, StoreProductRecord>;
  onToggleSound: (enabled: boolean) => void;
  onToggleBrowserPush?: (enabled: boolean) => void;
  onPrivacyUpdated?: (settings: PrivacySettings, user: PublicUser) => void;
  onOpenCreateStory?: () => void;
  onUpdated: (user: PublicUser) => void;
  onOpenStore: (highlightSku?: StoreSku) => void;
  onLogout: () => void;
  onClose: () => void;
}

const STATUS_OPTIONS: PresenceStatus[] = ['online', 'idle', 'dnd', 'offline'];
const THEME_KEYS = Object.keys(PROFILE_THEMES) as ProfileThemeId[];
const CHAT_THEME_KEYS = Object.keys(CHAT_THEMES) as ChatThemeId[];
const DECORATION_KEYS = Object.keys(AVATAR_DECORATIONS) as AvatarDecorationId[];
const NAME_EFFECT_KEYS = Object.keys(NAME_EFFECTS) as NameEffectId[];
const ACTIVITY_TYPES: Array<{ id: ActivityStatusRecord['type']; label: string }> = [
  { id: 'playing', label: 'Playing' },
  { id: 'studying', label: 'Studying' },
  { id: 'coding', label: 'Coding' },
  { id: 'listening', label: 'Listening' },
  { id: 'custom', label: 'Custom' },
];

export function ProfileSettingsModal({
  user,
  soundEnabled,
  browserPushEnabled = false,
  privacySettings,
  catalogMap,
  onToggleSound,
  onToggleBrowserPush,
  onPrivacyUpdated,
  onOpenCreateStory,
  onUpdated,
  onOpenStore,
  onLogout,
  onClose,
}: ProfileSettingsModalProps) {
  const [tab, setTab] = useState<'profile' | 'privacy' | 'share' | 'security'>('profile');
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio || '');
  const [customStatusEmoji, setCustomStatusEmoji] = useState(user.customStatusEmoji || '');
  const [customStatusText, setCustomStatusText] = useState(user.customStatusText || '');
  const [profileMusicUrl, setProfileMusicUrl] = useState(user.profileMusicUrl || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(user.bannerUrl || null);
  const [profileBgUrl, setProfileBgUrl] = useState<string | null>(user.profileBgUrl || null);
  const [profileTheme, setProfileTheme] = useState<ProfileThemeId>(user.profileTheme || 'default');
  const [chatTheme, setChatTheme] = useState<ChatThemeId>(user.chatTheme || 'obsidian');
  const [avatarDecoration, setAvatarDecoration] = useState<AvatarDecorationId>(
    user.avatarDecoration || 'none'
  );
  const [nameEffect, setNameEffect] = useState<NameEffectId>(user.nameEffect || 'none');
  const [statusPreference, setStatusPreference] = useState<PresenceStatus>(user.statusPreference);

  // Extended identity state
  const [activityType, setActivityType] = useState<ActivityStatusRecord['type']>(
    user.activityStatus?.type || 'playing'
  );
  const [activityLabel, setActivityLabel] = useState(user.activityStatus?.label || '');
  const [socialLinks, setSocialLinks] = useState<SocialLinks>({
    github: user.socialLinks?.github || '',
    youtube: user.socialLinks?.youtube || '',
    discord: user.socialLinks?.discord || '',
    website: user.socialLinks?.website || '',
    instagram: user.socialLinks?.instagram || '',
  });
  const [favoriteGamesText, setFavoriteGamesText] = useState((user.favoriteGames || []).join(', '));

  // Privacy state
  const [friendScope, setFriendScope] = useState<PrivacySettings['friendRequestScope']>(
    privacySettings?.friendRequestScope || 'everyone'
  );
  const [dmScope, setDmScope] = useState<PrivacySettings['dmScope']>(
    privacySettings?.dmScope || 'everyone'
  );
  const [hideLastActive, setHideLastActive] = useState(Boolean(privacySettings?.hideLastActive));
  const [hideActivity, setHideActivity] = useState(Boolean(privacySettings?.hideActivity));
  const [pushLocal, setPushLocal] = useState(browserPushEnabled);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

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

  const qrMatrix = useMemo(() => generateIdentityMatrix(user.nexoraId, 21), [user.nexoraId]);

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
      await api.updateProfile({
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

      const games = favoriteGamesText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 8);

      const extRes = await api.updateExtendedProfile({
        chatTheme,
        activityStatus: activityLabel.trim()
          ? { type: activityType, label: activityLabel.trim() }
          : null,
        socialLinks: {
          github: socialLinks.github?.trim() || undefined,
          youtube: socialLinks.youtube?.trim() || undefined,
          discord: socialLinks.discord?.trim() || undefined,
          website: socialLinks.website?.trim() || undefined,
          instagram: socialLinks.instagram?.trim() || undefined,
        },
        favoriteGames: games,
      });

      onUpdated(extRes.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSavePrivacy(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingPrivacy(true);
    try {
      const res = await api.updatePrivacySettings({
        friendRequestScope: friendScope,
        dmScope,
        hideLastActive,
        hideActivity,
      });
      onPrivacyUpdated?.(res.privacySettings, res.user);
      onUpdated(res.user);
      setNotice('Privacy controls saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update privacy settings.');
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function handlePushToggle() {
    const next = !pushLocal;
    setError(null);
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'denied') {
          setError('Browser notification permission was blocked. Enable it in browser site settings.');
          return;
        }
      } catch {
        // continue
      }
    }
    setPushLocal(next);
    if (onToggleBrowserPush) {
      onToggleBrowserPush(next);
    } else {
      await api.updateNotificationPrefs({ browserPushEnabled: next }).catch(() => {});
    }
    setNotice(next ? 'Browser push alerts enabled.' : 'Browser push alerts paused.');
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
              <h3 className="font-display text-lg font-bold text-white">Profile & Settings</h3>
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
            <p className="text-xs text-zinc-400 tabular-nums">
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
        <div className="px-6 pt-2 border-b border-white/[0.06] flex items-center gap-4 overflow-x-auto shrink-0">
          {[
            { id: 'profile', label: 'Identity & Themes', icon: Palette },
            { id: 'privacy', label: 'Privacy & Push', icon: UserCheck },
            { id: 'share', label: 'QR Share Card', icon: QrCode },
            { id: 'security', label: 'Security & 2FA', icon: Shield },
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
                className={`py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  active ? 'border-[#6D5DF6] text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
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
              <ProfileBackgroundLayer
                profileBackgroundId={user.equippedItems?.profileBackgroundId}
                profileBgUrl={profileBgUrl}
                catalogMap={catalogMap}
              />
              <ProfileEffectOverlay
                profileEffectId={user.equippedItems?.profileEffectId}
                seasonalItemId={user.equippedItems?.seasonalItemId}
                catalogMap={catalogMap}
              />
              <div className="h-24 relative overflow-hidden">
                <ProfileBannerLayer
                  bannerItemId={user.equippedItems?.bannerItemId}
                  customBannerUrl={bannerUrl}
                  fallbackGradientClass={previewTheme.bannerFallback}
                  catalogMap={catalogMap}
                />
              </div>
              <div className="px-5 pb-4 -mt-8 flex flex-wrap items-end justify-between gap-3 relative z-10">
                <div className="flex items-end gap-3.5 min-w-0">
                  <Avatar
                    src={avatarUrl}
                    username={username || user.username}
                    size="xl"
                    status={statusPreference}
                    showStatus
                    decoration={avatarDecoration}
                    frameId={user.equippedItems?.avatarFrameId}
                    animatedDecorationId={user.equippedItems?.animatedDecorationId}
                    catalogMap={catalogMap}
                    className="ring-4 ring-[#16171B] rounded-full"
                  />
                  <div className="pb-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <NameText
                        username={username || user.username}
                        effect={nameEffect}
                        nameColorId={user.equippedItems?.nameColorId}
                        usernameEffectId={user.equippedItems?.usernameEffectId}
                        catalogMap={catalogMap}
                        className="font-display font-bold text-base truncate"
                      />
                      {user.isVerifiedOwner && (
                        <ShieldCheck className="w-4 h-4 text-[#8E82FF] shrink-0" />
                      )}
                      {(user.equippedItems?.badgeIds || []).map((bid) => (
                        <DecorationBadgeChip key={bid} badgeId={bid} catalogMap={catalogMap} size="xs" />
                      ))}
                    </div>
                    <div className={`text-xs truncate ${previewTheme.accentClass}`}>
                      {customStatusEmoji ? `${customStatusEmoji} ` : ''}
                      {customStatusText || bio.trim() || STATUS_LABELS[statusPreference]}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {onOpenCreateStory && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreateStory();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#22D3EE]/15 hover:bg-[#22D3EE]/25 border border-[#22D3EE]/40 text-xs font-medium text-[#67E8F9] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Add Story</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStore('premium_bundle');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/30 border border-[#6D5DF6]/40 text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Store</span>
                  </button>
                </div>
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

            {/* Profile Card Theme & Chat Backdrop Theme */}
            <div className="space-y-3">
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

            <div className="space-y-2">
              <span className="text-xs font-semibold text-zinc-200">Chat Backdrop Theme</span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {CHAT_THEME_KEYS.map((key) => {
                  const ct = CHAT_THEMES[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setChatTheme(key)}
                      className={`p-2 rounded-xl border text-left cursor-pointer ${
                        chatTheme === key
                          ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white'
                          : 'border-white/10 bg-[#111214] text-zinc-400'
                      }`}
                    >
                      <div
                        className="h-3 rounded mb-1 border border-white/10"
                        style={{ backgroundColor: ct.previewHex }}
                      />
                      <div className="text-[10px] font-medium truncate">{ct.label}</div>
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

            {/* Active Store Decorations Summary */}
            <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" /> Equipped Store Decorations
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore();
                  }}
                  className="text-[11px] text-[#22D3EE] hover:underline cursor-pointer"
                >
                  Open Decoration Inventory
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(
                  [
                    { slot: 'avatarFrameId', label: 'Frame', val: user.equippedItems?.avatarFrameId },
                    { slot: 'animatedDecorationId', label: 'Animated Frame', val: user.equippedItems?.animatedDecorationId },
                    { slot: 'bannerItemId', label: 'Banner', val: user.equippedItems?.bannerItemId },
                    { slot: 'profileEffectId', label: 'Profile Effect', val: user.equippedItems?.profileEffectId },
                    { slot: 'usernameEffectId', label: 'Name Effect', val: user.equippedItems?.usernameEffectId },
                    { slot: 'nameColorId', label: 'Name Color', val: user.equippedItems?.nameColorId },
                    { slot: 'profileBackgroundId', label: 'Card Background', val: user.equippedItems?.profileBackgroundId },
                    { slot: 'chatThemeId', label: 'Chat Theme', val: user.equippedItems?.chatThemeId },
                    { slot: 'seasonalItemId', label: 'Seasonal', val: user.equippedItems?.seasonalItemId },
                  ] as const
                )
                  .filter((entry) => Boolean(entry.val))
                  .map((entry) => {
                    const resolved = catalogMap?.get(entry.val!);
                    return (
                      <div
                        key={entry.slot}
                        className="px-3 py-2 rounded-xl bg-[#18191D] border border-white/[0.06] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[10px] text-zinc-500">{entry.label}</div>
                          <div className="text-zinc-200 font-medium truncate">
                            {resolved?.title || entry.val}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.unequipStoreItem({ slot: entry.slot });
                              onUpdated(res.user);
                            } catch {
                              // handled cleanly
                            }
                          }}
                          className="text-[11px] text-zinc-400 hover:text-rose-300 shrink-0 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                {!user.equippedItems?.avatarFrameId &&
                  !user.equippedItems?.animatedDecorationId &&
                  !user.equippedItems?.bannerItemId &&
                  !user.equippedItems?.profileEffectId &&
                  !user.equippedItems?.usernameEffectId &&
                  !user.equippedItems?.nameColorId &&
                  !user.equippedItems?.profileBackgroundId &&
                  !user.equippedItems?.chatThemeId &&
                  !user.equippedItems?.seasonalItemId &&
                  !(user.equippedItems?.badgeIds?.length) && (
                    <div className="sm:col-span-2 text-[11px] text-zinc-500">
                      No store decorations equipped yet. Visit the Premium Store to equip frames, banners, name colors, and themes.
                    </div>
                  )}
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

            {/* Activity Status & Favorite Games */}
            <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <Gamepad2 className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>Rich Activity & Favorite Games</span>
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value as ActivityStatusRecord['type'])}
                  className="px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                >
                  {ACTIVITY_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={64}
                  value={activityLabel}
                  onChange={(e) => setActivityLabel(e.target.value)}
                  placeholder="e.g. Valorant, HSC Physics, TypeScript..."
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-zinc-400">
                  Favorite Games / Interests (comma-separated, up to 8)
                </label>
                <input
                  type="text"
                  value={favoriteGamesText}
                  onChange={(e) => setFavoriteGamesText(e.target.value)}
                  placeholder="Valorant, Minecraft, Chess, Elden Ring"
                  className="w-full px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                />
              </div>
            </div>

            {/* Social Links */}
            <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.06] space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <Link2 className="w-3.5 h-3.5 text-[#8E82FF]" />
                <span>Social Links</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={socialLinks.github || ''}
                  onChange={(e) => setSocialLinks((p) => ({ ...p, github: e.target.value }))}
                  placeholder="GitHub URL or handle"
                  className="px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-white"
                />
                <input
                  type="text"
                  value={socialLinks.youtube || ''}
                  onChange={(e) => setSocialLinks((p) => ({ ...p, youtube: e.target.value }))}
                  placeholder="YouTube channel URL"
                  className="px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-white"
                />
                <input
                  type="text"
                  value={socialLinks.instagram || ''}
                  onChange={(e) => setSocialLinks((p) => ({ ...p, instagram: e.target.value }))}
                  placeholder="Instagram URL or handle"
                  className="px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-white"
                />
                <input
                  type="text"
                  value={socialLinks.website || ''}
                  onChange={(e) => setSocialLinks((p) => ({ ...p, website: e.target.value }))}
                  placeholder="Personal website (https://...)"
                  className="px-3 py-2 rounded-xl bg-[#18191D] border border-white/10 text-white"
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
        ) : tab === 'privacy' ? (
          <form onSubmit={handleSavePrivacy} className="flex-1 overflow-y-auto p-6 space-y-5">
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

            <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.08] space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-white">Who can send you Friend Requests</label>
                <select
                  value={friendScope}
                  onChange={(e) => setFriendScope(e.target.value as PrivacySettings['friendRequestScope'])}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                >
                  <option value="everyone">Everyone on NEXORA CHAT</option>
                  <option value="server_members">Only Shared Server Members</option>
                  <option value="none">No One (Pause Friend Requests)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-white">Who can open a Direct Message with you</label>
                <select
                  value={dmScope}
                  onChange={(e) => setDmScope(e.target.value as PrivacySettings['dmScope'])}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18191D] border border-white/10 text-xs text-white"
                >
                  <option value="everyone">Everyone</option>
                  <option value="server_members">Shared Server Members & Friends</option>
                  <option value="friends">Accepted Friends Only</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[#18191D] border border-white/[0.06] cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-white">Hide Last Active Timestamp</div>
                  <div className="text-[11px] text-zinc-400">Conceal when you were last online from other members</div>
                </div>
                <input
                  type="checkbox"
                  checked={hideLastActive}
                  onChange={(e) => setHideLastActive(e.target.checked)}
                  className="accent-[#6D5DF6] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[#18191D] border border-white/[0.06] cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-white">Hide Rich Activity & Favorite Games</div>
                  <div className="text-[11px] text-zinc-400">Do not display your activity status publicly on your profile</div>
                </div>
                <input
                  type="checkbox"
                  checked={hideActivity}
                  onChange={(e) => setHideActivity(e.target.checked)}
                  className="accent-[#6D5DF6] w-4 h-4"
                />
              </label>
            </div>

            <div className="p-4 rounded-2xl bg-[#111214] border border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Browser Push Notifications</div>
                <div className="text-[11px] text-zinc-400">
                  Show desktop/mobile browser alerts when a new mention, call, or DM arrives
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handlePushToggle()}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  pushLocal
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-[#262830] text-zinc-200 border border-white/10'
                }`}
              >
                {pushLocal ? 'Push Enabled' : 'Enable Push'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-zinc-400 cursor-pointer">
                Close
              </button>
              <button
                type="submit"
                disabled={savingPrivacy}
                className="px-5 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingPrivacy ? 'Saving...' : 'Save Privacy Settings'}
              </button>
            </div>
          </form>
        ) : tab === 'share' ? (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center space-y-5">
            <div className="w-full max-w-sm rounded-2xl bg-gradient-to-br from-[#1C1B33] via-[#171A26] to-[#111319] border border-[#6D5DF6]/35 p-6 text-center space-y-4">
              <div className="flex flex-col items-center gap-2">
                <Avatar src={avatarUrl} username={user.username} size="lg" decoration={avatarDecoration} />
                <div className="font-display font-bold text-base text-white">{user.username}</div>
                <div className="text-xs font-mono-tabular text-[#22D3EE]">{user.nexoraId}</div>
              </div>

              <div className="mx-auto w-44 h-44 p-3 rounded-2xl bg-white flex items-center justify-center">
                <svg viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`} className="w-full h-full">
                  {qrMatrix.map((row, rIdx) =>
                    row.map((filled, cIdx) =>
                      filled ? (
                        <rect
                          key={`${rIdx}-${cIdx}`}
                          x={cIdx}
                          y={rIdx}
                          width={1}
                          height={1}
                          fill="#111214"
                        />
                      ) : null
                    )
                  )}
                </svg>
              </div>

              <p className="text-[11px] text-zinc-400">
                Share your NEXORA ID <strong className="text-white">{user.nexoraId}</strong> with friends so they can add you from the Friends tab.
              </p>

              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(user.nexoraId);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 1600);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedId ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId ? 'Copied NEXORA ID' : 'Copy NEXORA ID'}</span>
              </button>
            </div>
            <div className="text-xs text-zinc-500 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Your unique ID works across web and Android mobile.</span>
            </div>
          </div>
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
