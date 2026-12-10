import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Layers,
  Loader2,
  Menu,
  Package,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { api, AUTH_BACKDROP_URL, PROFILE_THEMES } from '../lib/api';
import { DECORATION_CATEGORIES } from '../shared/decorationCatalog';
import { BKASH_PERSONAL_NUMBER, STORE_CATEGORIES } from '../shared/storeCatalog';
import type {
  AvatarDecorationId,
  BkashPaymentOrder,
  DecorationRarity,
  NameEffectId,
  ProfileThemeId,
  PublicUser,
  StoreCategoryId,
  StoreOverview,
  StoreProductRecord,
  StoreSku,
} from '../types';
import { Avatar, NameText, STATUS_LABELS } from './Avatar';
import {
  DecorationBadgeChip,
  ProfileBackgroundLayer,
  ProfileBannerLayer,
  ProfileEffectOverlay,
  StoreItemThumbnail,
  resolveChatThemeSurface,
} from './DecorationRenderer';

interface PremiumStoreProps {
  currentUser: PublicUser;
  highlightSku?: StoreSku | null;
  pendingSessionId?: string | null;
  onClearPendingSession?: () => void;
  onUserUpdated: (user: PublicUser) => void;
  onCatalogChanged?: () => void;
  onOpenCustomize: () => void;
  onOpenMobileNav: () => void;
  onOpenWallet?: () => void;
}

const ITEMS_PER_PAGE = 24;

const RARITY_ORDER: Record<DecorationRarity, number> = {
  free: 0,
  premium: 1,
  epic: 2,
  legendary: 3,
  exclusive: 4,
  limited: 5,
};

const RARITY_COLOR: Record<DecorationRarity, string> = {
  free: 'text-emerald-300',
  premium: 'text-[#22D3EE]',
  epic: 'text-[#A78BFA]',
  legendary: 'text-amber-300',
  exclusive: 'text-fuchsia-300',
  limited: 'text-rose-300',
};

const EQUIPPABLE_CATEGORIES = new Set<StoreCategoryId>([
  'avatar_frames',
  'animated_frames',
  'profile_banners',
  'animated_banners',
  'profile_effects',
  'name_effects',
  'name_colors',
  'profile_backgrounds',
  'custom_badges',
  'chat_themes',
  'seasonal_decorations',
  'profile_themes',
]);

function isProductEquipped(user: PublicUser, prod: StoreProductRecord): boolean {
  const eq = user.equippedItems;
  if (!eq) return false;
  if (eq.avatarFrameId === prod.id || (prod.grantDecoration && user.avatarDecoration === prod.grantDecoration)) {
    return true;
  }
  if (eq.animatedDecorationId === prod.id) return true;
  if (eq.bannerItemId === prod.id) return true;
  if (eq.profileEffectId === prod.id) return true;
  if (eq.usernameEffectId === prod.id || (prod.grantNameEffect && eq.nameEffect === prod.grantNameEffect)) {
    return true;
  }
  if (eq.nameColorId === prod.id) return true;
  if (eq.profileBackgroundId === prod.id) return true;
  if (eq.chatThemeId === prod.id || (prod.grantChatTheme && user.chatTheme === prod.grantChatTheme)) {
    return true;
  }
  if (eq.seasonalItemId === prod.id) return true;
  if (eq.themeItemId === prod.id || (prod.grantTheme && user.profileTheme === prod.grantTheme)) {
    return true;
  }
  if (prod.category === 'custom_badges' && eq.badgeIds.includes(prod.id)) return true;
  return false;
}

export function PremiumStore({
  currentUser,
  onUserUpdated,
  onCatalogChanged,
  onOpenCustomize,
  onOpenMobileNav,
  onOpenWallet,
}: PremiumStoreProps) {
  const [overview, setOverview] = useState<StoreOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'store' | 'inventory'>('store');
  const [activeCategory, setActiveCategory] = useState<'all' | StoreCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [rarityFilter, setRarityFilter] = useState<'all' | DecorationRarity>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'rarity' | 'title'>('popular');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Live Multi-Layer Profile + Chat Preview State
  const [previewTheme, setPreviewTheme] = useState<ProfileThemeId>(
    currentUser.profileTheme && currentUser.profileTheme !== 'default'
      ? currentUser.profileTheme
      : 'violet_aurora'
  );
  const [previewDecoration, setPreviewDecoration] = useState<AvatarDecorationId>(
    currentUser.avatarDecoration || 'none'
  );
  const [previewFrameId, setPreviewFrameId] = useState<string | null>(
    currentUser.equippedItems?.avatarFrameId || null
  );
  const [previewAnimId, setPreviewAnimId] = useState<string | null>(
    currentUser.equippedItems?.animatedDecorationId || null
  );
  const [previewBannerId, setPreviewBannerId] = useState<string | null>(
    currentUser.equippedItems?.bannerItemId || null
  );
  const [previewEffectId, setPreviewEffectId] = useState<string | null>(
    currentUser.equippedItems?.profileEffectId || null
  );
  const [previewSeasonalId, setPreviewSeasonalId] = useState<string | null>(
    currentUser.equippedItems?.seasonalItemId || null
  );
  const [previewBgId, setPreviewBgId] = useState<string | null>(
    currentUser.equippedItems?.profileBackgroundId || null
  );
  const [previewNameEffect, setPreviewNameEffect] = useState<NameEffectId>(
    currentUser.nameEffect || 'none'
  );
  const [previewNameFxId, setPreviewNameFxId] = useState<string | null>(
    currentUser.equippedItems?.usernameEffectId || null
  );
  const [previewNameColorId, setPreviewNameColorId] = useState<string | null>(
    currentUser.equippedItems?.nameColorId || null
  );
  const [previewBadgeIds, setPreviewBadgeIds] = useState<string[]>(
    currentUser.equippedItems?.badgeIds || []
  );
  const [previewChatThemeId, setPreviewChatThemeId] = useState<string | null>(
    currentUser.equippedItems?.chatThemeId || currentUser.chatTheme || 'obsidian'
  );

  // bKash Manual Checkout Modal State
  const [bkashProduct, setBkashProduct] = useState<StoreProductRecord | null>(null);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<BkashPaymentOrder | null>(null);

  // Owner Quick Create/Price Modal
  const [adminAddOpen, setAdminAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<StoreCategoryId>('avatar_frames');
  const [newPrice, setNewPrice] = useState(150);
  const [newRarity, setNewRarity] = useState<DecorationRarity>('premium');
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

  useEffect(() => {
    setPage(1);
  }, [viewMode, activeCategory, searchQuery, rarityFilter, collectionFilter, sortBy]);

  const products = useMemo(
    () => (overview?.products || []).filter((p) => p.active),
    [overview?.products]
  );

  const catalogMap = useMemo(() => {
    const map = new Map<string, StoreProductRecord>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of products) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [products]);

  const collections = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.collection) set.add(p.collection);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const ownedSet = useMemo(
    () => new Set(currentUser.ownedStoreItemIds || []),
    [currentUser.ownedStoreItemIds]
  );

  const isOwner = currentUser.isVerifiedOwner;

  const baseList = useMemo(() => {
    if (viewMode === 'inventory') {
      return isOwner ? products : products.filter((p) => ownedSet.has(p.id));
    }
    return products;
  }, [viewMode, isOwner, products, ownedSet]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = baseList.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (rarityFilter !== 'all' && (p.rarity || 'premium') !== rarityFilter) return false;
      if (collectionFilter !== 'all' && p.collection !== collectionFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.description} ${p.collection || ''} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'price_asc') return a.priceBdt - b.priceBdt;
      if (sortBy === 'price_desc') return b.priceBdt - a.priceBdt;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'rarity') {
        const ra = RARITY_ORDER[a.rarity || 'premium'] ?? 1;
        const rb = RARITY_ORDER[b.rarity || 'premium'] ?? 1;
        return rb - ra;
      }
      return (b.popularity || 50) - (a.popularity || 50);
    });
    return sorted;
  }, [baseList, activeCategory, rarityFilter, collectionFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, safePage]);

  function resetPreviewToEquipped() {
    setPreviewTheme(currentUser.profileTheme || 'default');
    setPreviewDecoration(currentUser.avatarDecoration || 'none');
    setPreviewFrameId(currentUser.equippedItems?.avatarFrameId || null);
    setPreviewAnimId(currentUser.equippedItems?.animatedDecorationId || null);
    setPreviewBannerId(currentUser.equippedItems?.bannerItemId || null);
    setPreviewEffectId(currentUser.equippedItems?.profileEffectId || null);
    setPreviewSeasonalId(currentUser.equippedItems?.seasonalItemId || null);
    setPreviewBgId(currentUser.equippedItems?.profileBackgroundId || null);
    setPreviewNameEffect(currentUser.nameEffect || 'none');
    setPreviewNameFxId(currentUser.equippedItems?.usernameEffectId || null);
    setPreviewNameColorId(currentUser.equippedItems?.nameColorId || null);
    setPreviewBadgeIds(currentUser.equippedItems?.badgeIds || []);
    setPreviewChatThemeId(currentUser.equippedItems?.chatThemeId || currentUser.chatTheme || 'obsidian');
  }

  function previewProduct(prod: StoreProductRecord) {
    if (prod.category === 'avatar_frames') setPreviewFrameId(prod.id);
    if (prod.category === 'animated_frames') setPreviewAnimId(prod.id);
    if (prod.category === 'profile_banners' || prod.category === 'animated_banners') {
      setPreviewBannerId(prod.id);
    }
    if (prod.category === 'profile_effects') setPreviewEffectId(prod.id);
    if (prod.category === 'seasonal_decorations') setPreviewSeasonalId(prod.id);
    if (prod.category === 'profile_backgrounds') setPreviewBgId(prod.id);
    if (prod.category === 'name_effects') setPreviewNameFxId(prod.id);
    if (prod.category === 'name_colors') setPreviewNameColorId(prod.id);
    if (prod.category === 'chat_themes') setPreviewChatThemeId(prod.id);
    if (prod.category === 'custom_badges') {
      setPreviewBadgeIds((prev) =>
        prev.includes(prod.id) ? prev : [prod.id, ...prev].slice(0, 6)
      );
    }
    if (prod.grantTheme) setPreviewTheme(prod.grantTheme);
    if (prod.grantDecoration) setPreviewDecoration(prod.grantDecoration);
    if (prod.grantNameEffect) setPreviewNameEffect(prod.grantNameEffect);
    if (prod.grantChatTheme) setPreviewChatThemeId(prod.grantChatTheme);
  }

  async function handleClaimFree(prod: StoreProductRecord) {
    setBusyId(prod.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.claimFreeStoreItem(prod.id);
      onUserUpdated(res.user);
      setNotice(`Unlocked "${prod.title}" for free! You can equip it immediately.`);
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
      previewProduct(prod);
      setNotice(`Equipped "${prod.title}" on your profile.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to equip item.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnequip(prodId?: string, slot?: string, label?: string) {
    const key = prodId || slot || 'unequip';
    setBusyId(key);
    setError(null);
    setNotice(null);
    try {
      const res = await api.unequipStoreItem(
        prodId ? { productId: prodId } : { slot: slot || '' }
      );
      onUserUpdated(res.user);
      if (prodId) {
        if (previewFrameId === prodId) setPreviewFrameId(null);
        if (previewAnimId === prodId) setPreviewAnimId(null);
        if (previewBannerId === prodId) setPreviewBannerId(null);
        if (previewEffectId === prodId) setPreviewEffectId(null);
        if (previewSeasonalId === prodId) setPreviewSeasonalId(null);
        if (previewBgId === prodId) setPreviewBgId(null);
        if (previewNameFxId === prodId) setPreviewNameFxId(null);
        if (previewNameColorId === prodId) setPreviewNameColorId(null);
        if (previewChatThemeId === prodId) setPreviewChatThemeId('obsidian');
        setPreviewBadgeIds((prev) => prev.filter((id) => id !== prodId));
      }
      setNotice(`Unequipped ${label || 'decoration'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unequip decoration.');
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
      setNotice(
        `Purchased "${prod.title}" using Internal Balance! Remaining balance: ৳${res.wallet.balanceBdt}.`
      );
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
        isFree: Number(newPrice) === 0,
        rarity: newRarity,
        isLimited: newLimited,
        stock: newLimited ? Number(newStock) : null,
      });
      setAdminAddOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNotice('New decoration added to the store.');
      await loadCatalog();
      onCatalogChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create product.');
    }
  }

  async function handleUpdateProductPrice(e: FormEvent) {
    e.preventDefault();
    if (!editingPriceProduct) return;
    try {
      await api.updateStoreProduct(editingPriceProduct.id, {
        priceBdt: Number(editedPrice),
        isFree: Number(editedPrice) === 0,
      });
      setEditingPriceProduct(null);
      setNotice('Store price updated.');
      await loadCatalog();
      onCatalogChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update price.');
    }
  }

  const activeTheme = PROFILE_THEMES[previewTheme] || PROFILE_THEMES.violet_aurora;
  const previewChatSurface = resolveChatThemeSurface(previewChatThemeId, catalogMap);
  const bkashNumber = overview?.bkashNumber || BKASH_PERSONAL_NUMBER;
  const equippedCount =
    (currentUser.equippedItems?.avatarFrameId ? 1 : 0) +
    (currentUser.equippedItems?.animatedDecorationId ? 1 : 0) +
    (currentUser.equippedItems?.bannerItemId ? 1 : 0) +
    (currentUser.equippedItems?.profileEffectId ? 1 : 0) +
    (currentUser.equippedItems?.usernameEffectId ? 1 : 0) +
    (currentUser.equippedItems?.nameColorId ? 1 : 0) +
    (currentUser.equippedItems?.profileBackgroundId ? 1 : 0) +
    (currentUser.equippedItems?.chatThemeId && currentUser.equippedItems.chatThemeId !== 'obsidian'
      ? 1
      : 0) +
    (currentUser.equippedItems?.seasonalItemId ? 1 : 0) +
    (currentUser.equippedItems?.badgeIds?.length || 0);

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      {/* Header */}
      <header className="h-[52px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#16171B]">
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
            NEXORA Store & Decorations
          </h1>
          <span className="hidden sm:inline text-xs font-mono-tabular text-zinc-400">
            · {products.length} items
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isOwner && (
            <button
              type="button"
              onClick={() => setAdminAddOpen(true)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#262830] hover:bg-[#31343E] text-xs font-medium text-white flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="hidden sm:inline">Add Item</span>
            </button>
          )}
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-white/25 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="font-mono-tabular">৳{overview?.balanceBdt ?? 0}</span>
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
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium cursor-pointer"
          >
            Customize
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* View Mode + Owner/bKash Banner */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#16171B] border border-white/[0.08] self-start">
              <button
                type="button"
                onClick={() => setViewMode('store')}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  viewMode === 'store'
                    ? 'bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Browse Store ({products.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('inventory')}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  viewMode === 'inventory'
                    ? 'bg-gradient-to-r from-[#06B6D4] to-[#3B82F6] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>
                  My Inventory ({isOwner ? products.length : ownedSet.size}) · {equippedCount} equipped
                </span>
              </button>
            </div>

            {isOwner ? (
              <div className="px-3.5 py-2 rounded-xl bg-[#6D5DF6]/15 border border-[#6D5DF6]/35 flex items-center gap-2 text-xs text-zinc-200">
                <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0" />
                <span>Verified Owner · All decorations & upgrades unlocked FREE</span>
              </div>
            ) : (
              <div className="px-3.5 py-2 rounded-xl bg-[#16171B] border border-pink-500/30 flex items-center gap-2 text-xs text-zinc-300">
                <Smartphone className="w-4 h-4 text-pink-400 shrink-0" />
                <span>
                  bKash Send Money: <strong className="text-white font-mono-tabular">{bkashNumber}</strong>
                </span>
              </div>
            )}
          </div>

          {notice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Inventory Active Equipped Slots Strip */}
          {viewMode === 'inventory' && equippedCount > 0 && (
            <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] p-4 space-y-2.5">
              <div className="text-xs font-display font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#22D3EE]" />
                <span>Currently Equipped Slots</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {DECORATION_CATEGORIES.map((meta) => {
                  const eq = currentUser.equippedItems;
                  if (!eq) return null;
                  if (meta.slotKey === 'badgeIds') {
                    return eq.badgeIds.map((bid) => {
                      const item = catalogMap.get(bid);
                      return (
                        <div
                          key={bid}
                          className="px-2.5 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs flex items-center gap-2"
                        >
                          <DecorationBadgeChip badgeId={bid} catalogMap={catalogMap} size="xs" />
                          <span className="text-zinc-200">{item?.title || bid}</span>
                          <button
                            type="button"
                            onClick={() => void handleUnequip(bid, undefined, item?.title)}
                            className="text-rose-300 hover:text-white cursor-pointer"
                            title="Unequip badge"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    });
                  }
                  const val = eq[meta.slotKey];
                  if (!val || val === 'obsidian') return null;
                  const item = catalogMap.get(val);
                  return (
                    <div
                      key={meta.slotKey}
                      className="px-2.5 py-1.5 rounded-xl bg-[#111214] border border-[#6D5DF6]/35 text-xs flex items-center gap-2"
                    >
                      <span className="text-zinc-400">{meta.shortLabel}:</span>
                      <span className="text-white font-medium">{item?.title || val}</span>
                      <button
                        type="button"
                        onClick={() => void handleUnequip(val, meta.slotKey, item?.title || meta.shortLabel)}
                        className="text-rose-300 hover:text-white cursor-pointer"
                        title="Unequip"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category Horizontal Bar (All 10 Decoration Categories + Store Categories) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#6D5DF6] text-white'
                  : 'bg-[#16171B] text-zinc-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              All ({baseList.length})
            </button>
            {STORE_CATEGORIES.map((cat) => {
              const count = categoryCounts[cat.id] || 0;
              if (count === 0 && viewMode === 'store') return null;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeCategory === cat.id
                      ? 'bg-[#6D5DF6] text-white'
                      : 'bg-[#16171B] text-zinc-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Search, Collection, Rarity & Sort Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search decorations or collections..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>

            <select
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value as 'all' | DecorationRarity)}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-zinc-200"
            >
              <option value="all">All Rarities</option>
              <option value="free">Free</option>
              <option value="premium">Premium</option>
              <option value="epic">Epic</option>
              <option value="legendary">Legendary</option>
              <option value="exclusive">Exclusive</option>
              <option value="limited">Limited Edition</option>
            </select>

            <select
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-zinc-200"
            >
              <option value="all">All Collections ({collections.length})</option>
              {collections.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-zinc-200"
            >
              <option value="popular">Sort: Popular</option>
              <option value="price_asc">Sort: Price Low → High</option>
              <option value="price_desc">Sort: Price High → Low</option>
              <option value="rarity">Sort: Highest Rarity</option>
              <option value="title">Sort: Title A → Z</option>
            </select>
          </div>

          {loading && !overview ? (
            <div className="py-20 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
              <span>Loading NEXORA decoration catalog...</span>
            </div>
          ) : (
            <div className="grid lg:grid-cols-[1fr_330px] gap-6 items-start">
              {/* Product Grid + Pagination */}
              <div className="space-y-4">
                {pagedProducts.length === 0 ? (
                  <div className="rounded-2xl bg-[#16171B] border border-white/[0.06] p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-zinc-200">
                      {viewMode === 'inventory'
                        ? 'No matching unlocked decorations in your inventory yet.'
                        : 'No decorations match your current search or filters.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('all');
                        setSearchQuery('');
                        setRarityFilter('all');
                        setCollectionFilter('all');
                        if (viewMode === 'inventory') setViewMode('store');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                    >
                      {viewMode === 'inventory' ? 'Explore Store Catalog' : 'Reset Filters'}
                    </button>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {pagedProducts.map((prod) => {
                      const isOwned = isOwner || ownedSet.has(prod.id);
                      const equipped = isProductEquipped(currentUser, prod);
                      const isEquippable =
                        EQUIPPABLE_CATEGORIES.has(prod.category) ||
                        Boolean(
                          prod.grantDecoration ||
                            prod.grantTheme ||
                            prod.grantNameEffect ||
                            prod.grantChatTheme
                        );
                      const outOfStock = prod.isLimited && prod.stock !== null && prod.stock <= 0;
                      const rarity = prod.rarity || (prod.isFree ? 'free' : 'premium');

                      return (
                        <div
                          key={prod.id}
                          className={`rounded-2xl bg-[#16171B] border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                            equipped
                              ? 'border-emerald-500/45'
                              : 'border-white/[0.08] hover:border-[#6D5DF6]/50'
                          }`}
                        >
                          <div className="space-y-3">
                            {/* Visual Thumbnail */}
                            <div className="flex items-center justify-center">
                              <StoreItemThumbnail item={prod} />
                            </div>

                            <div className="flex items-start justify-between gap-2">
                              <div className="text-[11px] font-medium text-zinc-400">
                                <span className={`capitalize font-semibold ${RARITY_COLOR[rarity]}`}>
                                  {rarity}
                                </span>
                                {prod.collection ? ` · ${prod.collection}` : ''}
                                {prod.animated ? ' · Animated' : ''}
                                {prod.isLimited && prod.stock !== null ? ` · ${prod.stock} left` : ''}
                              </div>
                              <div className="font-mono-tabular font-bold text-sm text-white shrink-0">
                                {isOwner || prod.isFree || prod.priceBdt === 0
                                  ? 'FREE'
                                  : `৳${prod.priceBdt}`}
                              </div>
                            </div>

                            <div>
                              <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                                {prod.category === 'nitro_plans' && (
                                  <Crown className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
                                )}
                                {prod.category === 'boost_packs' && (
                                  <Rocket className="w-3.5 h-3.5 text-[#6D5DF6] shrink-0" />
                                )}
                                <span className="truncate">{prod.title}</span>
                              </h3>
                              <p className="text-xs text-zinc-400 mt-1 leading-relaxed line-clamp-2">
                                {prod.description}
                              </p>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => previewProduct(prod)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#212329] hover:bg-[#2A2D35] text-xs text-zinc-200 cursor-pointer"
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
                                  className="min-h-[34px] p-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] text-zinc-300 cursor-pointer"
                                >
                                  <Tag className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {equipped ? (
                              <button
                                type="button"
                                disabled={busyId === prod.id}
                                onClick={() => void handleUnequip(prod.id, undefined, prod.title)}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-rose-500/20 border border-emerald-500/35 hover:border-rose-500/35 text-xs font-semibold text-emerald-300 hover:text-rose-200 cursor-pointer"
                              >
                                {busyId === prod.id ? 'Updating...' : 'Equipped · Unequip'}
                              </button>
                            ) : isOwned && isEquippable ? (
                              <button
                                type="button"
                                disabled={busyId === prod.id}
                                onClick={() => void handleEquip(prod)}
                                className="min-h-[34px] px-3.5 py-1 rounded-lg bg-[#6D5DF6] hover:bg-[#7A6BF8] text-xs font-semibold text-white cursor-pointer"
                              >
                                {busyId === prod.id ? 'Equipping...' : 'Equip'}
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
                                className="min-h-[34px] px-3.5 py-1 rounded-lg bg-[#22D3EE] text-[#111214] text-xs font-bold cursor-pointer disabled:opacity-45"
                              >
                                {busyId === prod.id ? 'Claiming...' : 'Claim Free'}
                              </button>
                            ) : isOwner ? (
                              <button
                                type="button"
                                disabled={busyId === prod.id}
                                onClick={() => void handleEquip(prod)}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#6D5DF6]/20 border border-[#6D5DF6]/40 text-xs font-semibold text-[#C4B5FD] cursor-pointer"
                              >
                                Owner Free Unlock
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {(overview?.balanceBdt ?? 0) >= prod.priceBdt && !outOfStock && (
                                  <button
                                    type="button"
                                    disabled={busyId === prod.id}
                                    onClick={() => void handleBuyWithBalance(prod)}
                                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45"
                                  >
                                    {busyId === prod.id ? '...' : `৳${prod.priceBdt} Bal`}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={outOfStock}
                                  onClick={() => openBkashCheckout(prod)}
                                  className="min-h-[34px] px-3 py-1 rounded-lg bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] hover:opacity-95 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40"
                                >
                                  {outOfStock ? 'Sold Out' : `bKash ৳${prod.priceBdt}`}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagination Bar */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between gap-3 pt-2 text-xs text-zinc-300">
                    <span className="font-mono-tabular text-zinc-400">
                      Showing {(safePage - 1) * ITEMS_PER_PAGE + 1}–
                      {Math.min(safePage * ITEMS_PER_PAGE, filteredProducts.length)} of{' '}
                      {filteredProducts.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#16171B] border border-white/10 hover:border-white/25 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="px-2.5 font-mono-tabular">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#16171B] border border-white/10 hover:border-white/25 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Interactive Multi-Layer Profile & Chat Theme Live Preview */}
              <aside className="rounded-2xl bg-[#16171B] border border-white/[0.08] p-4 space-y-4 lg:sticky lg:top-4">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-white">Live Decoration Preview</span>
                  <button
                    type="button"
                    onClick={resetPreviewToEquipped}
                    title="Reset preview to your currently equipped setup"
                    className="text-[11px] text-[#22D3EE] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* Full Layered Profile Card Preview */}
                <div className={`rounded-2xl border overflow-hidden shadow-xl relative ${activeTheme.cardClass}`}>
                  <ProfileBackgroundLayer
                    profileBackgroundId={previewBgId}
                    profileBgUrl={currentUser.profileBgUrl}
                    catalogMap={catalogMap}
                  />
                  <ProfileEffectOverlay
                    profileEffectId={previewEffectId}
                    seasonalItemId={previewSeasonalId}
                    catalogMap={catalogMap}
                  />
                  <div className="h-24 relative">
                    <ProfileBannerLayer
                      bannerItemId={previewBannerId}
                      customBannerUrl={currentUser.bannerUrl || AUTH_BACKDROP_URL}
                      fallbackGradientClass={activeTheme.bannerFallback}
                      catalogMap={catalogMap}
                    />
                  </div>
                  <div className="px-4 pb-4 -mt-8 space-y-2.5 relative z-20">
                    <Avatar
                      src={currentUser.avatarUrl}
                      username={currentUser.username}
                      size="xl"
                      status={currentUser.effectiveStatus}
                      showStatus
                      decoration={previewDecoration}
                      frameId={previewFrameId}
                      animatedDecorationId={previewAnimId}
                      catalogMap={catalogMap}
                      className="ring-4 ring-[#141519] rounded-full"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <NameText
                          username={currentUser.username}
                          effect={previewNameEffect}
                          nameColorId={previewNameColorId}
                          usernameEffectId={previewNameFxId}
                          catalogMap={catalogMap}
                          className="font-display font-bold text-base"
                        />
                        {previewBadgeIds.map((bid) => (
                          <DecorationBadgeChip
                            key={bid}
                            badgeId={bid}
                            catalogMap={catalogMap}
                            size="sm"
                          />
                        ))}
                      </div>
                      <div className={`text-xs ${activeTheme.accentClass}`}>
                        {STATUS_LABELS[currentUser.effectiveStatus]} · {currentUser.nexoraId}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 pt-2 border-t border-white/[0.08]">
                      {currentUser.bio || 'Click Preview on any decoration to test combinations live.'}
                    </p>
                  </div>
                </div>

                {/* Live Chat Theme Bubble Preview */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-zinc-400">
                    Chat Theme Preview
                  </div>
                  <div
                    className={`rounded-xl border border-white/10 p-3 space-y-2 ${previewChatSurface.className}`}
                    style={previewChatSurface.style}
                  >
                    <div className="flex items-start gap-2.5">
                      <Avatar
                        src={currentUser.avatarUrl}
                        username={currentUser.username}
                        size="sm"
                        decoration={previewDecoration}
                        frameId={previewFrameId}
                        animatedDecorationId={previewAnimId}
                        catalogMap={catalogMap}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <NameText
                            username={currentUser.username}
                            effect={previewNameEffect}
                            nameColorId={previewNameColorId}
                            usernameEffectId={previewNameFxId}
                            catalogMap={catalogMap}
                            className="text-xs font-semibold"
                          />
                          <span className="text-[10px] text-zinc-500">Today at 12:00</span>
                        </div>
                        <p className="text-xs text-zinc-200 mt-0.5">
                          Testing out custom frames, name effects, and chat themes!
                        </p>
                      </div>
                    </div>
                  </div>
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

      {/* Owner Quick Add Store Item Modal */}
      {adminAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAdminProduct}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-white">Create Store Decoration</h4>
              <button type="button" onClick={() => setAdminAddOpen(false)} className="text-zinc-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Decoration Title"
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
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as StoreCategoryId)}
                className="px-2.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                {STORE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
              <select
                value={newRarity}
                onChange={(e) => setNewRarity(e.target.value as DecorationRarity)}
                className="px-2.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                <option value="free">Free</option>
                <option value="premium">Premium</option>
                <option value="epic">Epic</option>
                <option value="legendary">Legendary</option>
                <option value="exclusive">Exclusive</option>
                <option value="limited">Limited</option>
              </select>
              <input
                type="number"
                min={0}
                value={newPrice}
                onChange={(e) => setNewPrice(Number(e.target.value))}
                placeholder="Price (৳)"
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

      {/* Owner Edit Price Modal */}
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
