import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Gem,
  History,
  Loader2,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { BKASH_PERSONAL_NUMBER } from '../shared/storeCatalog';
import { TOPUP_CATEGORIES } from '../shared/topupCatalog';
import type {
  PublicUser,
  TopupCategoryId,
  TopupOrderRecord,
  TopupOrderStatus,
  TopupPackageRecord,
} from '../types';

interface TopupViewProps {
  currentUser: PublicUser;
  onOpenMobileNav: () => void;
}

const ORDER_STATUS_META: Record<
  TopupOrderStatus,
  { label: string; colorClass: string; desc: string }
> = {
  PENDING_PAYMENT: {
    label: 'Awaiting Payment Proof',
    colorClass: 'text-amber-300',
    desc: 'Send the exact BDT amount via bKash Send Money and submit your TrxID.',
  },
  PAYMENT_SUBMITTED: {
    label: 'Payment Submitted',
    colorClass: 'text-[#22D3EE]',
    desc: 'Your bKash TrxID is in the Owner verification queue.',
  },
  PAYMENT_VERIFIED: {
    label: 'Payment Verified',
    colorClass: 'text-emerald-300',
    desc: 'Payment confirmed. Queued for top-up delivery.',
  },
  PROCESSING: {
    label: 'Processing Delivery',
    colorClass: 'text-indigo-300',
    desc: 'Order dispatched to top-up fulfillment queue.',
  },
  COMPLETED: {
    label: 'Completed',
    colorClass: 'text-emerald-400',
    desc: 'Top-up order has been fulfilled.',
  },
  REJECTED: {
    label: 'Payment Rejected',
    colorClass: 'text-rose-400',
    desc: 'Payment proof could not be verified.',
  },
  FAILED: {
    label: 'Delivery Failed',
    colorClass: 'text-rose-300',
    desc: 'Fulfillment encountered an error. Owner review in progress.',
  },
  REFUNDED: {
    label: 'Refunded',
    colorClass: 'text-zinc-300',
    desc: 'Order refunded by platform Owner.',
  },
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function categoryVisualAccent(cat: TopupCategoryId): {
  gradient: string;
  label: string;
} {
  switch (cat) {
    case 'weekly_monthly':
      return { gradient: 'from-[#6D5DF6]/30 via-[#3B82F6]/20 to-[#16171B]', label: 'Membership' };
    case 'weekly_lite':
      return { gradient: 'from-[#22D3EE]/25 via-[#3B82F6]/15 to-[#16171B]', label: 'Weekly Lite' };
    case 'level_up_pass':
      return { gradient: 'from-[#8B5CF6]/30 via-[#6D5DF6]/20 to-[#16171B]', label: 'Level Pass' };
    case 'uid_topup':
      return { gradient: 'from-[#3B82F6]/30 via-[#06B6D4]/20 to-[#16171B]', label: 'UID Diamonds' };
    case 'unipin_voucher':
      return { gradient: 'from-cyan-500/25 via-indigo-500/20 to-[#16171B]', label: 'Unipin Pin' };
  }
}

export function TopupView({ currentUser, onOpenMobileNav }: TopupViewProps) {
  const [packages, setPackages] = useState<TopupPackageRecord[]>([]);
  const [orders, setOrders] = useState<TopupOrderRecord[]>([]);
  const [bkashNumber, setBkashNumber] = useState(BKASH_PERSONAL_NUMBER);
  const [supplierReady, setSupplierReady] = useState(false);
  const [uidLookupReady, setUidLookupReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'shop' | 'orders'>('shop');
  const [activeCategory, setActiveCategory] = useState<TopupCategoryId | 'all'>('weekly_monthly');
  const [searchQuery, setSearchQuery] = useState('');

  // Checkout Modal / Flow State
  const [selectedPkg, setSelectedPkg] = useState<TopupPackageRecord | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [playerUid, setPlayerUid] = useState('');
  const [confirmUid, setConfirmUid] = useState(false);
  const [uidCheckBusy, setUidCheckBusy] = useState(false);
  const [uidCheckResult, setUidCheckResult] = useState<{
    uid: string;
    validFormat: boolean;
    verified: boolean;
    playerName: string | null;
    source: 'supplier_api' | 'format_only' | 'supplier_error';
    message?: string;
  } | null>(null);
  const [uidCheckError, setUidCheckError] = useState<string | null>(null);

  const [activeOrder, setActiveOrder] = useState<TopupOrderRecord | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, ordRes] = await Promise.all([api.getTopupCatalog(), api.getTopupOrders()]);
      setPackages(catRes.packages);
      setBkashNumber(catRes.bkashNumber || BKASH_PERSONAL_NUMBER);
      setSupplierReady(catRes.supplierReady);
      setUidLookupReady(catRes.uidLookupReady);
      setOrders(ordRes.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load NEXORA TOPUP packages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: packages.length };
    for (const c of TOPUP_CATEGORIES) counts[c.id] = 0;
    for (const p of packages) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [packages]);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.replace(/_/g, ' ').includes(q) ||
          String(p.priceBdt).includes(q)
        );
      }
      return true;
    });
  }, [packages, activeCategory, searchQuery]);

  const activeCategoryMeta = useMemo(
    () => TOPUP_CATEGORIES.find((c) => c.id === activeCategory) || null,
    [activeCategory]
  );

  function copyText(key: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  function openPackageCheckout(pkg: TopupPackageRecord) {
    setSelectedPkg(pkg);
    setActiveOrder(null);
    setQuantity(1);
    setPlayerUid('');
    setConfirmUid(false);
    setUidCheckResult(null);
    setUidCheckError(null);
    setSenderNumber('');
    setTrxId('');
    setPaymentNotes('');
    setCheckoutError(null);
  }

  function resumePendingOrderPayment(order: TopupOrderRecord) {
    setSelectedPkg(null);
    setActiveOrder(order);
    setSenderNumber(order.senderNumber || '');
    setTrxId(order.trxId || '');
    setPaymentNotes(order.paymentNotes || '');
    setCheckoutError(null);
  }

  function closeCheckoutModal() {
    setSelectedPkg(null);
    setActiveOrder(null);
    setCheckoutError(null);
  }

  async function handleCheckUid() {
    const clean = playerUid.trim();
    setUidCheckError(null);
    setUidCheckResult(null);
    if (!/^\d{5,15}$/.test(clean)) {
      setUidCheckError('Enter a valid Free Fire Player UID (5 to 15 numeric digits).');
      return;
    }
    setUidCheckBusy(true);
    try {
      const res = await api.checkTopupUid(clean);
      setUidCheckResult(res);
    } catch (err) {
      setUidCheckError(err instanceof Error ? err.message : 'Unable to validate UID right now.');
    } finally {
      setUidCheckBusy(false);
    }
  }

  async function handleCreateOrder(e: FormEvent) {
    e.preventDefault();
    if (!selectedPkg) return;
    setCheckoutError(null);

    if (selectedPkg.requiresUid) {
      const cleanUid = playerUid.trim();
      if (!/^\d{5,15}$/.test(cleanUid)) {
        setCheckoutError('Enter a valid Free Fire Player UID (5 to 15 digits).');
        return;
      }
      if (!confirmUid) {
        setCheckoutError('Please tick the checkbox confirming your Free Fire Player UID is accurate.');
        return;
      }
    }

    setCreatingOrder(true);
    try {
      const matchingCheck =
        uidCheckResult && uidCheckResult.uid === playerUid.trim() ? uidCheckResult : null;
      const res = await api.createTopupOrder({
        packageId: selectedPkg.id,
        quantity,
        playerUid: selectedPkg.requiresUid ? playerUid.trim() : null,
        confirmUid: selectedPkg.requiresUid ? confirmUid : false,
        verifiedPlayerName: matchingCheck?.verified ? matchingCheck.playerName : null,
        uidVerificationSource: matchingCheck?.source,
      });
      setActiveOrder(res.order);
      setOrders((prev) => [res.order, ...prev.filter((o) => o.id !== res.order.id)]);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Failed to create top-up order.');
    } finally {
      setCreatingOrder(false);
    }
  }

  async function handleSubmitBkash(e: FormEvent) {
    e.preventDefault();
    if (!activeOrder) return;
    setCheckoutError(null);

    const cleanSender = senderNumber.replace(/\s+/g, '').trim();
    const cleanTrx = trxId.trim().toUpperCase();
    if (!/^(\+?88)?01[3-9]\d{8}$/.test(cleanSender)) {
      setCheckoutError('Enter a valid Bangladesh bKash sender number (e.g., 01XXXXXXXXX).');
      return;
    }
    if (!/^[A-Z0-9]{8,14}$/.test(cleanTrx)) {
      setCheckoutError('Enter a valid 8–14 character bKash Transaction ID (TrxID).');
      return;
    }

    setSubmittingPayment(true);
    try {
      const res = await api.submitTopupBkash(activeOrder.id, {
        senderNumber: cleanSender,
        trxId: cleanTrx,
        notes: paymentNotes.trim() || undefined,
      });
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setNotice(
        `Order ${res.order.orderRef} submitted! TrxID ${res.order.trxId} is now awaiting Owner verification.`
      );
      closeCheckoutModal();
      setViewMode('orders');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to submit bKash proof.');
    } finally {
      setSubmittingPayment(false);
    }
  }

  const pendingActionOrdersCount = orders.filter(
    (o) =>
      o.status === 'PENDING_PAYMENT' ||
      o.status === 'PAYMENT_SUBMITTED' ||
      o.status === 'PAYMENT_VERIFIED' ||
      o.status === 'PROCESSING'
  ).length;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      {/* Top Bar */}
      <header className="h-[52px] shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE] flex items-center justify-center shrink-0">
            <Gem className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-sm text-white truncate">NEXORA TOPUP</h1>
          </div>
          <span className="hidden sm:inline text-xs text-zinc-400 truncate">
            · Free Fire Discounted Store (15% Off Final Rates)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex p-0.5 rounded-xl bg-[#111214] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setViewMode('shop')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'shop' ? 'bg-[#6D5DF6] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Shop ({packages.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'orders' ? 'bg-[#3B82F6] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Orders ({orders.length})</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            aria-label="Refresh Top-Up Store"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5">
        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start justify-between gap-3 text-xs text-emerald-200">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {viewMode === 'shop' ? (
          <>
            {/* Compact Hero Banner */}
            <section className="rounded-2xl bg-gradient-to-br from-[#23213D] via-[#1B2236] to-[#16171B] border border-white/[0.08] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#22D3EE]">
                  <Flame className="w-4 h-4 shrink-0" />
                  <span>Free Fire Top-Up Marketplace · {currentUser.username}</span>
                </div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-white">
                  Instant UID Diamonds, Memberships & Unipin Vouchers
                </h2>
                <p className="text-xs text-zinc-300 max-w-2xl leading-relaxed">
                  All {packages.length} official packages reflect our 15%-reduced final BDT rates. Checkout securely with bKash Send Money ({bkashNumber}) — no Free Fire password or bKash PIN is ever requested.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <div className="px-3.5 py-2.5 rounded-xl bg-[#111214]/90 border border-white/10 text-xs">
                  <div className="text-[11px] text-zinc-400">bKash Personal</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono-tabular font-bold text-white">{bkashNumber}</span>
                    <button
                      type="button"
                      onClick={() => copyText('hero-bkash', bkashNumber)}
                      className="text-[#22D3EE] hover:text-white cursor-pointer"
                      aria-label="Copy bKash number"
                    >
                      {copiedKey === 'hero-bkash' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                {pendingActionOrdersCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('orders')}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-cyan-500/30 text-xs font-semibold text-cyan-300 flex items-center gap-2 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{pendingActionOrdersCount} Active Order(s)</span>
                  </button>
                )}
              </div>
            </section>

            {/* Category Filter Tabs + Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {TOPUP_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      activeCategory === cat.id
                        ? 'bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white shadow-lg shadow-[#6D5DF6]/20'
                        : 'bg-[#16171B] border border-white/[0.07] text-zinc-300 hover:text-white'
                    }`}
                  >
                    {cat.label} ({categoryCounts[cat.id] || 0})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    activeCategory === 'all'
                      ? 'bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white'
                      : 'bg-[#16171B] border border-white/[0.07] text-zinc-300 hover:text-white'
                  }`}
                >
                  All Packages ({packages.length})
                </button>
              </div>

              <div className="relative md:w-64 shrink-0">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search diamonds, pass, ৳..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500"
                />
              </div>
            </div>

            {activeCategoryMeta && (
              <div className="text-xs text-zinc-400">
                {activeCategoryMeta.description}
              </div>
            )}

            {/* Package Grid — Mobile-first 2-column grid, 3-4 cols on desktop */}
            {loading && packages.length === 0 ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#22D3EE]" />
                <span>Loading Free Fire packages...</span>
              </div>
            ) : filteredPackages.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
                No top-up packages matched "{searchQuery}".
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {filteredPackages.map((pkg) => {
                  const visual = categoryVisualAccent(pkg.category);
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => openPackageCheckout(pkg)}
                      className={`group text-left rounded-2xl bg-gradient-to-br ${visual.gradient} border border-white/[0.08] hover:border-[#22D3EE]/50 p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5 cursor-pointer min-h-[144px]`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-9 h-9 rounded-xl bg-[#111214]/80 border border-white/10 flex items-center justify-center text-[#22D3EE] shrink-0">
                            {pkg.category === 'unipin_voucher' ? (
                              <Ticket className="w-4 h-4" />
                            ) : pkg.category === 'weekly_monthly' || pkg.category === 'weekly_lite' ? (
                              <Sparkles className="w-4 h-4" />
                            ) : (
                              <Gem className="w-4 h-4" />
                            )}
                          </div>
                          {pkg.badge && (
                            <span className="text-[10px] font-semibold text-[#22D3EE] truncate">
                              {pkg.badge}
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="font-display font-bold text-xs sm:text-sm text-white leading-snug line-clamp-2">
                            {pkg.name}
                          </div>
                          <div className="mt-1 text-[11px] text-zinc-400">
                            {visual.label}
                            {pkg.diamonds ? ` · ${pkg.diamonds.toLocaleString()} 💎` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-bold text-sm sm:text-base text-white">
                          ৳{pkg.priceBdt.toLocaleString()}
                        </span>
                        <span className="text-[11px] font-semibold text-[#22D3EE] group-hover:translate-x-0.5 transition-transform">
                          Buy →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* Order History Tab */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-400">
                Showing your NEXORA TOPUP order history ({orders.length} orders)
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center space-y-3">
                <Gem className="w-8 h-8 text-zinc-500 mx-auto" />
                <div className="text-sm font-semibold text-white">No Free Fire Top-Up Orders Yet</div>
                <p className="text-xs text-zinc-400">
                  Browse discounted memberships, diamond packs, and Unipin vouchers in the Shop tab.
                </p>
                <button
                  type="button"
                  onClick={() => setViewMode('shop')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                >
                  Browse Top-Up Packages
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => {
                  const meta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.PENDING_PAYMENT;
                  return (
                    <div
                      key={ord.id}
                      className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.07] space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular font-bold text-[#22D3EE]">{ord.orderRef}</span>
                            <span className="font-bold text-white">{ord.packageName}</span>
                            {ord.quantity > 1 && (
                              <span className="font-mono-tabular text-zinc-400">×{ord.quantity}</span>
                            )}
                          </div>
                          <div className="mt-0.5 text-zinc-400">
                            {formatDateTime(ord.createdAt)}
                            {ord.playerUid ? ` · UID ${ord.playerUid}` : ' · Unipin Voucher'}
                            {ord.verifiedPlayerName ? ` (${ord.verifiedPlayerName})` : ''}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-mono-tabular font-bold text-sm text-white">
                            ৳{ord.totalAmountBdt.toLocaleString()}
                          </div>
                          <div className={`font-semibold ${meta.colorClass}`}>{meta.label}</div>
                        </div>
                      </div>

                      <div className="text-zinc-400">{meta.desc}</div>

                      {ord.trxId && (
                        <div className="text-zinc-300">
                          bKash: <span className="font-mono-tabular">{ord.senderNumber}</span> · TrxID{' '}
                          <span className="font-mono-tabular font-semibold text-white">{ord.trxId}</span>
                        </div>
                      )}

                      {ord.supplierVoucherCode && (
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-2">
                          <div className="text-emerald-200">
                            Voucher Code:{' '}
                            <span className="font-mono-tabular font-bold text-white">
                              {ord.supplierVoucherCode}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(ord.id, ord.supplierVoucherCode!)}
                            className="text-emerald-300 hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{copiedKey === ord.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      )}

                      {ord.rejectReason && (
                        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300">
                          Reason: {ord.rejectReason}
                        </div>
                      )}

                      {ord.status === 'PENDING_PAYMENT' && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => resumePendingOrderPayment(ord)}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#E2136E] hover:bg-[#c81161] text-white font-semibold cursor-pointer"
                          >
                            Submit bKash TrxID Now
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Checkout / Manual bKash Modal */}
      {(selectedPkg || activeOrder) && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={closeCheckoutModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#22D3EE]">
                  {activeOrder ? `Payment Submission · ${activeOrder.orderRef}` : 'NEXORA TOPUP Checkout'}
                </div>
                <h3 className="font-display font-bold text-base text-white mt-0.5">
                  {activeOrder ? activeOrder.packageName : selectedPkg?.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCheckoutModal}
                aria-label="Close checkout"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkoutError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                {checkoutError}
              </div>
            )}

            {!activeOrder && selectedPkg ? (
              <form onSubmit={handleCreateOrder} className="space-y-4 text-xs">
                {/* Safety notice */}
                <div className="p-3 rounded-xl bg-[#111214] border border-cyan-500/20 flex items-start gap-2.5 text-zinc-300">
                  <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
                  <span>
                    {selectedPkg.requiresUid
                      ? 'Only your Free Fire Player UID is required. Never share your Free Fire password or OTP.'
                      : 'Unipin vouchers are delivered safely via your NEXORA order receipt — no account password required.'}
                  </span>
                </div>

                {/* UID Entry + Check Button */}
                {selectedPkg.requiresUid && (
                  <div className="space-y-2">
                    <label className="block font-semibold text-zinc-200">
                      Free Fire Player UID (5–15 digits)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        required
                        value={playerUid}
                        onChange={(e) => {
                          setPlayerUid(e.target.value.replace(/\D+/g, '').slice(0, 15));
                          setUidCheckResult(null);
                          setUidCheckError(null);
                        }}
                        placeholder="e.g. 2145983012"
                        className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono-tabular text-white"
                      />
                      <button
                        type="button"
                        disabled={uidCheckBusy}
                        onClick={() => void handleCheckUid()}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-100 font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {uidCheckBusy ? 'Checking...' : uidLookupReady ? 'Check UID' : 'Validate UID'}
                      </button>
                    </div>

                    {uidCheckError && <div className="text-rose-300">{uidCheckError}</div>}
                    {uidCheckResult && (
                      <div
                        className={`p-2.5 rounded-xl border ${
                          uidCheckResult.verified
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                            : 'bg-amber-500/10 border-amber-500/20 text-amber-200'
                        }`}
                      >
                        {uidCheckResult.verified && uidCheckResult.playerName ? (
                          <span>
                            Verified Player: <strong>{uidCheckResult.playerName}</strong>
                          </span>
                        ) : (
                          <span>{uidCheckResult.message}</span>
                        )}
                      </div>
                    )}

                    <label className="flex items-start gap-2.5 pt-1 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmUid}
                        onChange={(e) => setConfirmUid(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#22D3EE]"
                      />
                      <span>
                        I have double-checked my Free Fire Player UID ({playerUid || '—'}) and confirm it is accurate.
                      </span>
                    </label>
                  </div>
                )}

                {/* Quantity Selector when supported */}
                {selectedPkg.allowQuantity && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#111214] border border-white/10">
                    <div>
                      <div className="font-semibold text-white">Quantity</div>
                      <div className="text-[11px] text-zinc-400">Max {selectedPkg.maxQuantity} per order</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-9 h-9 rounded-lg bg-[#212329] border border-white/10 text-white font-bold cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-8 text-center font-mono-tabular font-bold text-sm text-white">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(selectedPkg.maxQuantity || 10, q + 1))}
                        className="w-9 h-9 rounded-lg bg-[#212329] border border-white/10 text-white font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                {/* Server Total Preview */}
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.08] flex items-center justify-between">
                  <div>
                    <div className="text-zinc-400">Total Payable via bKash</div>
                    <div className="text-[11px] text-zinc-500">
                      ৳{selectedPkg.priceBdt} × {quantity} · Discounted Rate
                    </div>
                  </div>
                  <div className="font-mono-tabular font-bold text-lg text-[#22D3EE]">
                    ৳{(selectedPkg.priceBdt * quantity).toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closeCheckoutModal}
                    className="min-h-[44px] px-4 py-2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingOrder}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {creatingOrder ? 'Creating Order...' : 'Continue to bKash Payment'}
                  </button>
                </div>
              </form>
            ) : (
              activeOrder && (
                <form onSubmit={handleSubmitBkash} className="space-y-4 text-xs">
                  {/* Step 2: bKash Send Money Instructions */}
                  <div className="p-3.5 rounded-xl bg-[#E2136E]/10 border border-[#E2136E]/30 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-pink-200">
                      <Smartphone className="w-4 h-4" />
                      <span>Send Money via bKash Personal</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-zinc-200">
                      <div>
                        <div className="text-[11px] text-zinc-400">bKash Number</div>
                        <div className="flex items-center gap-1.5 font-mono-tabular font-bold text-sm text-white">
                          <span>{activeOrder.bkashReceiverNumber}</span>
                          <button
                            type="button"
                            onClick={() => copyText('modal-bkash', activeOrder.bkashReceiverNumber)}
                            className="text-pink-300 hover:text-white cursor-pointer"
                          >
                            {copiedKey === 'modal-bkash' ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-zinc-400">Exact Amount</div>
                        <div className="font-mono-tabular font-bold text-sm text-[#22D3EE]">
                          ৳{activeOrder.totalAmountBdt.toLocaleString()}
                        </div>
                      </div>
                    </div>
                    {activeOrder.playerUid && (
                      <div className="text-[11px] text-zinc-300">
                        Player UID: <span className="font-mono-tabular font-semibold">{activeOrder.playerUid}</span>
                      </div>
                    )}
                    <div className="text-[11px] text-pink-200/90">
                      Never enter or share your bKash PIN or OTP anywhere in NEXORA.
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="block font-semibold text-zinc-200 mb-1">
                        Your bKash Sender Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 font-mono-tabular text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-200 mb-1">
                        bKash Transaction ID (TrxID)
                      </label>
                      <input
                        type="text"
                        required
                        value={trxId}
                        onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                        placeholder="e.g. CJB7X29KL1"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 font-mono-tabular uppercase text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-200 mb-1">
                        Notes (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={paymentNotes}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        placeholder="Optional reference note..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-white"
                      />
                    </div>
                  </div>

                  {!supplierReady && (
                    <div className="text-[11px] text-zinc-400">
                      Note: Owner verifies every TrxID before dispatching delivery to your Free Fire UID or issuing voucher pins.
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        closeCheckoutModal();
                        setViewMode('orders');
                      }}
                      className="min-h-[44px] px-4 py-2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Pay Later
                    </button>
                    <button
                      type="submit"
                      disabled={submittingPayment}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E2136E] hover:bg-[#c81161] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submittingPayment ? 'Submitting Proof...' : 'Submit bKash TrxID'}
                    </button>
                  </div>
                </form>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
