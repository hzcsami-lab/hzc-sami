import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Image as ImageIcon,
  Loader2,
  Lock,
  Menu,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  api,
  AUTH_BACKDROP_URL,
  AVATAR_DECORATIONS,
  PRESET_AVATARS,
  PROFILE_THEMES,
} from '../lib/api';
import type {
  AvatarDecorationId,
  PremiumCatalogItem,
  PremiumFeatureKey,
  ProfileThemeId,
  PublicUser,
  StoreOverview,
  StoreSku,
} from '../types';
import { Avatar, STATUS_LABELS } from './Avatar';

interface PremiumStoreProps {
  currentUser: PublicUser;
  highlightSku?: StoreSku | null;
  pendingSessionId?: string | null;
  onClearPendingSession?: () => void;
  onUserUpdated: (user: PublicUser) => void;
  onOpenCustomize: () => void;
  onOpenMobileNav: () => void;
}

const FEATURE_ICONS: Record<StoreSku, typeof Sparkles> = {
  premium_bundle: Sparkles,
  custom_avatar: Upload,
  profile_banner: ImageIcon,
  profile_theme: Palette,
  profile_decoration: Sparkles,
};

const THEME_KEYS: ProfileThemeId[] = [
  'violet_aurora',
  'cobalt_midnight',
  'amethyst_velvet',
  'sapphire_slate',
];

const DECORATION_KEYS: AvatarDecorationId[] = [
  'nexora_halo',
  'orbital_ring',
  'prism_frame',
  'cobalt_crest',
];

function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function PremiumStore({
  currentUser,
  highlightSku = null,
  pendingSessionId = null,
  onClearPendingSession,
  onUserUpdated,
  onOpenCustomize,
  onOpenMobileNav,
}: PremiumStoreProps) {
  const [overview, setOverview] = useState<StoreOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busySku, setBusySku] = useState<StoreSku | null>(null);
  const [manualSessionId, setManualSessionId] = useState('');
  const [verifyingSession, setVerifyingSession] = useState(false);

  // Interactive Live Preview state
  const [previewTheme, setPreviewTheme] = useState<ProfileThemeId>(
    currentUser.profileTheme && currentUser.profileTheme !== 'default'
      ? currentUser.profileTheme
      : 'violet_aurora'
  );
  const [previewDecoration, setPreviewDecoration] = useState<AvatarDecorationId>(
    currentUser.avatarDecoration && currentUser.avatarDecoration !== 'none'
      ? currentUser.avatarDecoration
      : 'nexora_halo'
  );
  const [previewBannerOn, setPreviewBannerOn] = useState(true);
  const [previewAltAvatar, setPreviewAltAvatar] = useState(false);
  const [activePreviewSku, setActivePreviewSku] = useState<StoreSku>(
    highlightSku || 'premium_bundle'
  );

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStoreCatalog();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Premium Store.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (highlightSku) {
      handlePreviewFeature(highlightSku);
    }
  }, [highlightSku]);

  // Verify returned Stripe checkout session if present
  useEffect(() => {
    if (!pendingSessionId) return;
    let cancelled = false;
    setVerifyingSession(true);
    setError(null);
    api
      .verifyCheckoutSession(pendingSessionId)
      .then((res) => {
        if (cancelled) return;
        onUserUpdated(res.user);
        setNotice(
          `Payment verified. Unlocked ${res.purchase.grants.length} Premium feature(s).`
        );
        onClearPendingSession?.();
        void loadCatalog();
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Payment verification failed.');
      })
      .finally(() => {
        if (!cancelled) setVerifyingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingSessionId, onUserUpdated, onClearPendingSession, loadCatalog]);

  function handlePreviewFeature(sku: StoreSku) {
    setActivePreviewSku(sku);
    if (sku === 'premium_bundle') {
      setPreviewBannerOn(true);
      setPreviewTheme('violet_aurora');
      setPreviewDecoration('nexora_halo');
      setPreviewAltAvatar(false);
    } else if (sku === 'custom_avatar') {
      setPreviewAltAvatar(true);
    } else if (sku === 'profile_banner') {
      setPreviewBannerOn(true);
    } else if (sku === 'profile_theme') {
      setPreviewTheme('cobalt_midnight');
    } else if (sku === 'profile_decoration') {
      setPreviewDecoration('orbital_ring');
    }
  }

  function hasAllGrants(grants: PremiumFeatureKey[]): boolean {
    if (currentUser.isVerifiedOwner) return true;
    const set = new Set(overview?.entitlements || currentUser.entitlements);
    return grants.every((g) => set.has(g));
  }

  async function handleCheckout(item: PremiumCatalogItem) {
    if (currentUser.isVerifiedOwner || hasAllGrants(item.grants)) {
      onOpenCustomize();
      return;
    }
    setError(null);
    setNotice(null);
    setBusySku(item.sku);
    try {
      const res = await api.createCheckoutSession(item.sku);
      window.location.assign(res.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
      setBusySku(null);
    }
  }

  async function handleManualVerify() {
    const trimmed = manualSessionId.trim();
    if (!trimmed) return;
    setError(null);
    setNotice(null);
    setVerifyingSession(true);
    try {
      const res = await api.verifyCheckoutSession(trimmed);
      onUserUpdated(res.user);
      setNotice('Stripe session verified and features unlocked.');
      setManualSessionId('');
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify payment session.');
    } finally {
      setVerifyingSession(false);
    }
  }

  const activeTheme = PROFILE_THEMES[previewTheme] || PROFILE_THEMES.violet_aurora;
  const previewAvatarSrc = previewAltAvatar
    ? PRESET_AVATARS[2].url
    : currentUser.avatarUrl;
  const previewBannerSrc = previewBannerOn
    ? currentUser.bannerUrl || AUTH_BACKDROP_URL
    : null;

  const bundleItem = overview?.catalog.find((c) => c.isBundle) || null;
  const featureItems = overview?.catalog.filter((c) => !c.isBundle) || [];

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      {/* Header */}
      <header className="h-[52px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#1B1C21]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden p-2 -ml-1 rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Sparkles className="w-4 h-4 text-[#8E82FF] shrink-0" />
          <h1 className="font-display font-bold text-sm text-white truncate">
            NEXORA Premium Store
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCatalog()}
            title="Refresh Store"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenCustomize}
            className="px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium cursor-pointer"
          >
            Customize Profile
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Status / Verification Banners */}
          {currentUser.isVerifiedOwner && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-[#6D5DF6]/15 via-[#4F46E5]/10 to-[#3B82F6]/15 border border-[#6D5DF6]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#8E82FF] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-display font-bold text-sm text-white">
                    Verified Platform Owner · All Premium Features Included Free
                  </div>
                  <p className="text-xs text-zinc-300">
                    Your account is verified server-side as the NEXORA Platform Owner. Custom
                    profile pictures, banners, themes, and avatar decorations are unlocked at $0.00.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCustomize}
                className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium shrink-0 cursor-pointer"
              >
                Open Customizer
              </button>
            </div>
          )}

          {overview && !overview.stripeConfigured && !currentUser.isVerifiedOwner && (
            <div className="p-4 rounded-2xl bg-[#16171B] border border-amber-500/30 flex items-start gap-3">
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-amber-200">
                  Payment verification requires Stripe configuration
                </div>
                <p className="text-zinc-400">
                  NEXORA CHAT verifies every Premium purchase through Stripe Checkout before
                  granting features. Set <code className="text-zinc-200">STRIPE_SECRET_KEY</code> in
                  server environment secrets to enable live checkout.
                </p>
              </div>
            </div>
          )}

          {notice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {loading && !overview ? (
            <div className="py-20 flex items-center justify-center gap-2.5 text-sm text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
              <span>Loading Premium catalog...</span>
            </div>
          ) : overview ? (
            <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
              {/* Left Column: Bundle + Individual Features */}
              <div className="space-y-5">
                {bundleItem && (() => {
                  const owned = hasAllGrants(bundleItem.grants);
                  return (
                    <div
                      className={`p-5 rounded-2xl border bg-gradient-to-br from-[#211E38] via-[#181920] to-[#16171B] transition-colors ${
                        activePreviewSku === bundleItem.sku
                          ? 'border-[#8E82FF]'
                          : 'border-[#6D5DF6]/40'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-[#A59BFF]">
                            Complete Customization Bundle · Save 30%
                          </div>
                          <h2 className="font-display text-xl font-bold text-white">
                            {bundleItem.title}
                          </h2>
                          <p className="text-xs text-zinc-300 leading-relaxed max-w-xl">
                            {bundleItem.description}
                          </p>
                        </div>

                        <div className="sm:text-right shrink-0">
                          <div className="font-mono-tabular text-2xl font-bold text-white">
                            {currentUser.isVerifiedOwner
                              ? '$0.00'
                              : formatPrice(bundleItem.priceCents)}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {currentUser.isVerifiedOwner ? 'Free for Owner' : 'One-time unlock'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-zinc-400">
                          Includes: Custom Avatar · Profile Banner · 4 Themes · 4 Avatar Rings
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePreviewFeature(bundleItem.sku)}
                            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 cursor-pointer"
                          >
                            Preview Bundle
                          </button>
                          {owned ? (
                            <button
                              type="button"
                              onClick={onOpenCustomize}
                              className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-medium text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {currentUser.isVerifiedOwner ? 'Unlocked (Owner)' : 'Owned · Customize'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!overview.stripeConfigured || busySku !== null}
                              onClick={() => handleCheckout(bundleItem)}
                              className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                            >
                              {busySku === bundleItem.sku ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CreditCard className="w-3.5 h-3.5" />
                              )}
                              <span>Unlock Pro Pass</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Individual Feature Cards */}
                <div className="grid sm:grid-cols-2 gap-4">
                  {featureItems.map((item) => {
                    const Icon = FEATURE_ICONS[item.sku];
                    const owned = hasAllGrants(item.grants);
                    const isPreviewing = activePreviewSku === item.sku;
                    return (
                      <div
                        key={item.sku}
                        className={`p-4 rounded-2xl border bg-[#16171B] flex flex-col justify-between gap-4 transition-colors ${
                          isPreviewing ? 'border-[#6D5DF6]' : 'border-white/[0.08]'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="w-9 h-9 rounded-xl bg-[#6D5DF6]/15 border border-[#6D5DF6]/30 flex items-center justify-center text-[#8E82FF]">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="text-right">
                              <div className="font-mono-tabular text-base font-bold text-white">
                                {currentUser.isVerifiedOwner ? '$0.00' : formatPrice(item.priceCents)}
                              </div>
                              <div className="text-[10px] text-zinc-500">
                                {currentUser.isVerifiedOwner ? 'Owner Free' : 'Permanent'}
                              </div>
                            </div>
                          </div>

                          <div>
                            <h3 className="font-display font-bold text-sm text-white">
                              {item.title}
                            </h3>
                            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => handlePreviewFeature(item.sku)}
                            className="px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] text-xs text-zinc-200 cursor-pointer"
                          >
                            Preview
                          </button>

                          {owned ? (
                            <button
                              type="button"
                              onClick={onOpenCustomize}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{currentUser.isVerifiedOwner ? 'Free' : 'Owned'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!overview.stripeConfigured || busySku !== null}
                              onClick={() => handleCheckout(item)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                            >
                              {busySku === item.sku ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CreditCard className="w-3.5 h-3.5" />
                              )}
                              <span>Purchase</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Purchase History & Session Verification */}
                {!currentUser.isVerifiedOwner && (
                  <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-sm text-white">
                          Payment Verification & Receipts
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Features unlock only after Stripe Checkout payment verification.
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular text-zinc-400">
                        {overview.purchases.length} verified purchase(s)
                      </span>
                    </div>

                    {overview.stripeConfigured && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={manualSessionId}
                          onChange={(e) => setManualSessionId(e.target.value)}
                          placeholder="Verify Stripe session ID (cs_...)"
                          className="flex-1 px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs font-mono-tabular text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                        />
                        <button
                          type="button"
                          disabled={verifyingSession || !manualSessionId.trim()}
                          onClick={handleManualVerify}
                          className="px-4 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {verifyingSession && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Verify Payment</span>
                        </button>
                      </div>
                    )}

                    {overview.purchases.length > 0 && (
                      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                        {overview.purchases.map((p) => (
                          <div
                            key={p.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-white truncate">
                                {overview.catalog.find((c) => c.sku === p.sku)?.title || p.sku}
                              </div>
                              <div className="text-[11px] font-mono-tabular text-zinc-500 truncate">
                                {p.paymentSessionId} · {formatDate(p.createdAt)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono-tabular font-semibold text-emerald-300">
                                {formatPrice(p.amountCents)}
                              </div>
                              <div className="text-[10px] text-zinc-500">Verified</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Interactive Live Profile Card Preview */}
              <aside className="rounded-2xl bg-[#16171B] border border-white/[0.08] p-4 space-y-4 lg:sticky lg:top-6">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-white">
                    Live Feature Preview
                  </span>
                  <span className="text-[11px] text-zinc-400">Interactive</span>
                </div>

                {/* Simulated Profile Card */}
                <div className={`rounded-2xl border overflow-hidden shadow-xl ${activeTheme.cardClass}`}>
                  <div className={`h-24 bg-gradient-to-r ${activeTheme.bannerFallback} relative`}>
                    {previewBannerSrc && (
                      <img
                        src={previewBannerSrc}
                        alt="Sample profile banner"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="px-4 pb-4 -mt-8 space-y-2.5 relative z-10">
                    <Avatar
                      src={previewAvatarSrc}
                      username={currentUser.username}
                      size="xl"
                      status={currentUser.effectiveStatus}
                      showStatus
                      decoration={previewDecoration}
                      className="ring-4 ring-[#141519] rounded-full"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-display font-bold text-base text-white truncate">
                          {currentUser.username}
                        </span>
                        {currentUser.isVerifiedOwner && (
                          <ShieldCheck className="w-4 h-4 text-[#8E82FF] shrink-0" />
                        )}
                      </div>
                      <div className={`text-xs ${activeTheme.accentClass}`}>
                        {STATUS_LABELS[currentUser.effectiveStatus]} · {activeTheme.label}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed pt-2 border-t border-white/[0.08]">
                      {currentUser.bio || 'Previewing NEXORA Premium profile styling.'}
                    </p>
                  </div>
                </div>

                {/* Quick Preview Controls */}
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-zinc-400">
                      Theme Swatch
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {THEME_KEYS.map((key) => {
                        const t = PROFILE_THEMES[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setPreviewTheme(key)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] text-left truncate cursor-pointer ${
                              previewTheme === key
                                ? 'border-[#6D5DF6] bg-[#6D5DF6]/15 text-white'
                                : 'border-white/10 bg-[#111214] text-zinc-400 hover:text-white'
                            }`}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-zinc-400">
                      Avatar Decoration
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {DECORATION_KEYS.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPreviewDecoration(key)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] text-left truncate cursor-pointer ${
                            previewDecoration === key
                              ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white'
                              : 'border-white/10 bg-[#111214] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {AVATAR_DECORATIONS[key].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewBannerOn((v) => !v)}
                      className="text-xs text-zinc-300 hover:text-white underline cursor-pointer"
                    >
                      {previewBannerOn ? 'Hide Sample Banner' : 'Show Sample Banner'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAltAvatar((v) => !v)}
                      className="text-xs text-[#8E82FF] hover:text-white underline cursor-pointer"
                    >
                      {previewAltAvatar ? 'Use Current Avatar' : 'Preview Custom Avatar'}
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
