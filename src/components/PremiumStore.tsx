import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  Loader2,
  Menu,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  api,
  AUTH_BACKDROP_URL,
  AVATAR_DECORATIONS,
  NAME_EFFECTS,
  PROFILE_THEMES,
} from '../lib/api';
import { BKASH_PERSONAL_NUMBER, STORE_CATEGORIES } from '../shared/storeCatalog';
import type {
  AvatarDecorationId,
  BkashPaymentOrder,
  NameEffectId,
  ProfileThemeId,
  PublicUser,
  StoreCategoryId,
  StoreOverview,
  StoreProductRecord,
  StoreSku,
} from '../types';
import { Avatar, NameText, STATUS_LABELS } from './Avatar';

interface PremiumStoreProps {
  currentUser: PublicUser;
  highlightSku?: StoreSku | null;
  pendingSessionId?: string | null;
  onClearPendingSession?: () => void;
  onUserUpdated: (user: PublicUser) => void;
  onOpenCustomize: () => void;
  onOpenMobileNav: () => void;
  onOpenWallet?: () => void;
}

export function PremiumStore({
  currentUser,
  onUserUpdated,
  onOpenCustomize,
  onOpenMobileNav,
  onOpenWallet,
}: PremiumStoreProps) {
  const [overview, setOverview] = useState<StoreOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<'all' | StoreCategoryId>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Interactive preview state
  const [previewTheme, setPreviewTheme] = useState<ProfileThemeId>(
    currentUser.profileTheme && currentUser.profileTheme !== 'default'
      ? currentUser.profileTheme
      : 'violet_aurora'
  );
  const [previewDecoration, setPreviewDecoration] = useState<AvatarDecorationId>(
    currentUser.avatarDecoration || 'nexora_halo'
  );
  const [previewNameEffect, setPreviewNameEffect] = useState<NameEffectId>(
    currentUser.nameEffect || 'violet_shimmer'
  );

  // bKash Manual Checkout Modal State
  const [bkashProduct, setBkashProduct] = useState<StoreProductRecord | null>(null);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<BkashPaymentOrder | null>(null);

  // Admin Create/Edit Product Modal
  const [adminAddOpen, setAdminAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<StoreCategoryId>('avatar_frames');
  const [newPrice, setNewPrice] = useState(150);
  const [newLimited, setNewLimited] = useState(false);
  const [newStock, setNewStock] = useState(50);
  const [editingPriceProduct, setEditingPriceProduct] = useState<StoreProductRecord | null>(null);
  const [editedPrice, setEditedPrice] = useState(0);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStoreCatalog();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load NEXORA Store.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  function previewProduct(prod: StoreProductRecord) {
    if (prod.grantTheme) setPreviewTheme(prod.grantTheme);
    if (prod.grantDecoration) setPreviewDecoration(prod.grantDecoration);
    if (prod.grantNameEffect) setPreviewNameEffect(prod.grantNameEffect);
  }

  async function handleClaimFree(prod: StoreProductRecord) {
    setBusyId(prod.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.claimFreeStoreItem(prod.id);
      onUserUpdated(res.user);
      setNotice(`Unlocked "${prod.title}" for free!`);
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim item.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEquip(prod: StoreProductRecord) {
    setBusyId(prod.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.equipStoreItem(prod.id);
      onUserUpdated(res.user);
      setNotice(`Equipped "${prod.title}" on your profile.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to equip item.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleBuyWithBalance(prod: StoreProductRecord) {
    setBusyId(prod.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.purchaseWithBalance(prod.id);
      onUserUpdated(res.user);
      setNotice(`Purchased "${prod.title}" using Internal Balance! Remaining balance: ৳${res.wallet.balanceBdt}.`);
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete purchase with balance.');
    } finally {
      setBusyId(null);
    }
  }

  function openBkashCheckout(prod: StoreProductRecord) {
    setBkashProduct(prod);
    setSenderNumber('');
    setTrxId('');
    setOrderNotes('');
    setSubmittedOrder(null);
    setError(null);
  }

  async function handleBkashSubmit(e: FormEvent) {
    e.preventDefault();
    if (!bkashProduct) return;
    setSubmittingOrder(true);
    setError(null);
    try {
      const itemType: BkashPaymentOrder['itemType'] =
        bkashProduct.category === 'nitro_plans'
          ? 'nitro'
          : bkashProduct.category === 'boost_packs'
          ? 'server_boost'
          : bkashProduct.category === 'ranks'
          ? 'rank'
          : 'store_product';
      const res = await api.submitBkashOrder({
        itemType,
        itemId: bkashProduct.id,
        senderNumber: senderNumber.trim(),
        trxId: trxId.trim(),
        notes: orderNotes.trim() || undefined,
      });
      setSubmittedOrder(res.order);
      setNotice(`bKash Order ${res.order.orderRef} submitted (PENDING admin verification).`);
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit bKash payment.');
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function handleCreateAdminProduct(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.createStoreProduct({
        title: newTitle.trim(),
        description: newDesc.trim(),
        category: newCat,
        priceBdt: Number(newPrice),
        isLimited: newLimited,
        stock: newLimited ? Number(newStock) : null,
      });
      setAdminAddOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNotice('New store item added.');
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create product.');
    }
  }

  async function handleUpdateProductPrice(e: FormEvent) {
    e.preventDefault();
    if (!editingPriceProduct) return;
    try {
      await api.updateStoreProduct(editingPriceProduct.id, { priceBdt: Number(editedPrice) });
      setEditingPriceProduct(null);
      setNotice('Store price updated.');
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update price.');
    }
  }

  const ownedSet = new Set(currentUser.ownedStoreItemIds || []);
  const products = (overview?.products || []).filter((p) => p.active);
  const filteredProducts =
    activeCategory === 'all' ? products : products.filter((p) => p.category === activeCategory);
  const activeTheme = PROFILE_THEMES[previewTheme] || PROFILE_THEMES.violet_aurora;
  const isOwner = currentUser.isVerifiedOwner;
  const bkashNumber = overview?.bkashNumber || BKASH_PERSONAL_NUMBER;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      {/* Header */}
      <header className="h-[52px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#1B1C21]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Sparkles className="w-4 h-4 text-[#22D3EE] shrink-0" />
          <h1 className="font-display font-bold text-sm text-white truncate">
            NEXORA Store & Nitro
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {isOwner && (
            <button
              type="button"
              onClick={() => setAdminAddOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#262830] hover:bg-[#31343E] text-xs font-medium text-white flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="hidden sm:inline">Add Item</span>
            </button>
          )}
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-white/25 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="font-mono tabular-nums">৳{overview?.balanceBdt ?? 0}</span>
            </button>
          )}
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
            Customize
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* Owner Free Perks or bKash Guide Banner */}
          {isOwner ? (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-[#6D5DF6]/15 via-[#3B82F6]/10 to-[#06B6D4]/15 border border-[#6D5DF6]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#22D3EE] shrink-0 mt-0.5" />
                <div>
                  <div className="font-display font-bold text-sm text-white">
                    Verified Platform Owner · All Store Items, Nitro & Boosts Free
                  </div>
                  <p className="text-xs text-zinc-300">
                    Click Equip on any decoration, theme, or effect below, or adjust catalog pricing anytime.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCustomize}
                className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Open Customizer
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[#16171B] border border-pink-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Smartphone className="w-5 h-5 text-pink-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <div className="font-display font-bold text-sm text-white">
                    Bangladesh bKash Personal Checkout · {bkashNumber}
                  </div>
                  <p className="text-zinc-400">
                    Send Money in BDT (৳) to bKash Personal <strong className="text-white font-mono-tabular">{bkashNumber}</strong> and submit your Sender Number & TrxID. Admin approval unlocks your order. Never share PIN or OTP.
                  </p>
                </div>
              </div>
              {currentUser.nitroTier !== 'none' && (
                <div className="text-xs font-semibold text-[#22D3EE] shrink-0">
                  Nitro {currentUser.nitroTier.toUpperCase()} Active
                </div>
              )}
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

          {/* 13 Store Categories Horizontal Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#6D5DF6] text-white'
                  : 'bg-[#16171B] text-zinc-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              All ({products.length})
            </button>
            {STORE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-[#6D5DF6] text-white'
                    : 'bg-[#16171B] text-zinc-400 hover:text-white border border-white/[0.06]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {loading && !overview ? (
            <div className="py-20 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
              <span>Loading store items...</span>
            </div>
          ) : (
            <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
              {/* Product Grid */}
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredProducts.map((prod) => {
                  const isOwned = isOwner || ownedSet.has(prod.id);
                  const isEquippable = Boolean(
                    prod.grantDecoration ||
                      prod.grantTheme ||
                      prod.grantNameEffect ||
                      prod.category === 'custom_badges'
                  );
                  const outOfStock = prod.isLimited && prod.stock !== null && prod.stock <= 0;
                  return (
                    <div
                      key={prod.id}
                      className="rounded-2xl bg-[#16171B] border border-white/[0.08] p-4 flex flex-col justify-between gap-4 hover:border-[#6D5DF6]/50 transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[11px] font-medium text-[#22D3EE]">
                            {STORE_CATEGORIES.find((c) => c.id === prod.category)?.label || prod.category}
                            {prod.animated ? ' · Animated' : ''}
                            {prod.isLimited && prod.stock !== null ? ` · ${prod.stock} left` : ''}
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono-tabular font-bold text-base text-white">
                              {isOwner || prod.isFree || prod.priceBdt === 0
                                ? 'FREE'
                                : `৳${prod.priceBdt}`}
                            </div>
                          </div>
                        </div>

                        <div>
                          <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                            {prod.category === 'nitro_plans' && <Crown className="w-3.5 h-3.5 text-[#22D3EE]" />}
                            {prod.category === 'boost_packs' && <Rocket className="w-3.5 h-3.5 text-[#6D5DF6]" />}
                            <span>{prod.title}</span>
                          </h3>
                          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                            {prod.description}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => previewProduct(prod)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] text-xs text-zinc-200 cursor-pointer"
                          >
                            Preview
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPriceProduct(prod);
                                setEditedPrice(prod.priceBdt);
                              }}
                              title="Edit Price"
                              className="p-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] text-zinc-300 cursor-pointer"
                            >
                              <Tag className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {isOwned && isEquippable ? (
                          <button
                            type="button"
                            disabled={busyId === prod.id}
                            onClick={() => void handleEquip(prod)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300 cursor-pointer"
                          >
                            Equip
                          </button>
                        ) : isOwned && !prod.boostPackAmount && !prod.nitroPlan ? (
                          <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Owned
                          </span>
                        ) : (prod.isFree || prod.priceBdt === 0) && !isOwner ? (
                          <button
                            type="button"
                            disabled={busyId === prod.id || outOfStock}
                            onClick={() => void handleClaimFree(prod)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#22D3EE] text-[#111214] text-xs font-bold cursor-pointer disabled:opacity-45"
                          >
                            {busyId === prod.id ? 'Claiming...' : 'Claim Free'}
                          </button>
                        ) : isOwner ? (
                          <button
                            type="button"
                            onClick={() => void handleEquip(prod)}
                            className="px-3 py-1.5 rounded-lg bg-[#6D5DF6]/20 border border-[#6D5DF6]/40 text-xs font-semibold text-[#C4B5FD] cursor-pointer"
                          >
                            Owner Unlocked
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {(overview?.balanceBdt ?? 0) >= prod.priceBdt && !outOfStock && (
                              <button
                                type="button"
                                disabled={busyId === prod.id}
                                onClick={() => void handleBuyWithBalance(prod)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45"
                              >
                                {busyId === prod.id ? 'Buying...' : `Balance ৳${prod.priceBdt}`}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => openBkashCheckout(prod)}
                              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] hover:opacity-95 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40"
                            >
                              {outOfStock ? 'Sold Out' : `bKash · ৳${prod.priceBdt}`}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Live Card Preview Sidebar */}
              <aside className="rounded-2xl bg-[#16171B] border border-white/[0.08] p-4 space-y-4 lg:sticky lg:top-4">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-white">Live Preview</span>
                  <span className="text-[11px] font-mono-tabular text-zinc-400">
                    {currentUser.nexoraId}
                  </span>
                </div>

                <div className={`rounded-2xl border overflow-hidden shadow-xl ${activeTheme.cardClass}`}>
                  <div className={`h-24 bg-gradient-to-r ${activeTheme.bannerFallback} relative`}>
                    <img
                      src={currentUser.bannerUrl || AUTH_BACKDROP_URL}
                      alt="Preview banner"
                      className="w-full h-full object-cover opacity-80"
                    />
                  </div>
                  <div className="px-4 pb-4 -mt-8 space-y-2 relative z-10">
                    <Avatar
                      src={currentUser.avatarUrl}
                      username={currentUser.username}
                      size="xl"
                      status={currentUser.effectiveStatus}
                      showStatus
                      decoration={previewDecoration}
                      className="ring-4 ring-[#141519] rounded-full"
                    />
                    <div>
                      <NameText
                        username={currentUser.username}
                        effect={previewNameEffect}
                        className="font-display font-bold text-base"
                      />
                      <div className={`text-xs ${activeTheme.accentClass}`}>
                        {STATUS_LABELS[currentUser.effectiveStatus]} · {activeTheme.label}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 pt-2 border-t border-white/[0.08]">
                      {currentUser.bio || 'Previewing NEXORA Store customization.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <label className="block text-[11px] text-zinc-400">Try Frame</label>
                  <select
                    value={previewDecoration}
                    onChange={(e) => setPreviewDecoration(e.target.value as AvatarDecorationId)}
                    className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  >
                    {Object.entries(AVATAR_DECORATIONS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <label className="block text-[11px] text-zinc-400 pt-1">Try Name Effect</label>
                  <select
                    value={previewNameEffect}
                    onChange={(e) => setPreviewNameEffect(e.target.value as NameEffectId)}
                    className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  >
                    {Object.entries(NAME_EFFECTS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* Bangladesh bKash Manual Checkout Modal (STRICTLY NO PIN OR OTP) */}
      {bkashProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#18191D] border border-pink-500/35 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-pink-400" />
                <h3 className="font-display font-bold text-white text-base">
                  bKash Send Money Checkout
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBkashProduct(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submittedOrder ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5 text-xs">
                  <div className="font-bold text-amber-200">
                    Order Submitted · Status: {submittedOrder.status}
                  </div>
                  <p className="text-zinc-300">
                    Order Reference:{' '}
                    <strong className="font-mono-tabular text-white">{submittedOrder.orderRef}</strong>
                  </p>
                  <p className="text-zinc-300">
                    Your payment of <strong className="font-mono-tabular">৳{submittedOrder.amountBdt}</strong>{' '}
                    (TrxID: <strong className="font-mono-tabular">{submittedOrder.trxId}</strong>) is awaiting verification by the NEXORA Admin/Owner. Once approved, your item activates automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBkashProduct(null)}
                  className="w-full py-2.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleBkashSubmit} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.08] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Item</span>
                    <span className="font-semibold text-white">{bkashProduct.title}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Exact Amount</span>
                    <span className="font-mono-tabular font-bold text-pink-300 text-sm">
                      ৳{bkashProduct.priceBdt} BDT
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">bKash Personal Receiver</span>
                    <span className="font-mono-tabular font-bold text-white">{bkashNumber}</span>
                  </div>
                </div>

                <ol className="text-xs text-zinc-300 space-y-1 list-decimal pl-4">
                  <li>Open bKash App → tap <strong>Send Money</strong>.</li>
                  <li>
                    Send exactly <strong className="text-white">৳{bkashProduct.priceBdt}</strong> to{' '}
                    <strong className="font-mono-tabular text-white">{bkashNumber}</strong>.
                  </li>
                  <li>Enter your bKash Sender Number & Transaction ID (TrxID) below.</li>
                </ol>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Sender bKash Number (11 digits)
                  </label>
                  <input
                    type="tel"
                    required
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono-tabular text-white focus:outline-none focus:border-pink-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    bKash Transaction ID (TrxID)
                  </label>
                  <input
                    type="text"
                    required
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                    placeholder="BK9A8C7D2E"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono-tabular uppercase text-white focus:outline-none focus:border-pink-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Optional Note
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Reference note for admin"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  />
                </div>

                <p className="text-[11px] text-zinc-500">
                  Security notice: NEXORA will never ask for your bKash PIN or OTP.
                </p>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setBkashProduct(null)}
                    className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingOrder}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {submittingOrder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit TrxID for Verification</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Admin Add Store Item Modal */}
      {adminAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAdminProduct}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-white">Create Store Product</h4>
              <button type="button" onClick={() => setAdminAddOpen(false)} className="text-zinc-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Product Title"
              className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
            />
            <textarea
              rows={2}
              required
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Description"
              className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as StoreCategoryId)}
                className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                {STORE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={newPrice}
                onChange={(e) => setNewPrice(Number(e.target.value))}
                placeholder="Price (BDT)"
                className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={newLimited}
                onChange={(e) => setNewLimited(e.target.checked)}
                className="accent-[#6D5DF6]"
              />
              Limited Stock
              {newLimited && (
                <input
                  type="number"
                  min={1}
                  value={newStock}
                  onChange={(e) => setNewStock(Number(e.target.value))}
                  className="w-20 px-2 py-1 rounded bg-[#111214] border border-white/10 text-white"
                />
              )}
            </label>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
              Add Store Item
            </button>
          </form>
        </div>
      )}

      {/* Admin Edit Price Modal */}
      {editingPriceProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateProductPrice}
            className="w-full max-w-xs rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3"
          >
            <div className="font-display font-bold text-sm text-white">
              Edit Price — {editingPriceProduct.title}
            </div>
            <input
              type="number"
              min={0}
              value={editedPrice}
              onChange={(e) => setEditedPrice(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono-tabular text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPriceProduct(null)} className="px-3 py-1.5 text-xs text-zinc-400 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                Save ৳
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
