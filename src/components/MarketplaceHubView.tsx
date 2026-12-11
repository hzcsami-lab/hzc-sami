import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Crown,
  Gavel,
  Gift,
  Layers,
  Menu,
  Plus,
  Sparkles,
  Tag,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  AuctionRecord,
  GiftTransactionRecord,
  PublicUser,
  StoreSku,
} from '../types';
import { PremiumStore } from './PremiumStore';
import { TradingCardsView } from './TradingCardsView';

type MarketplaceTab = 'decorations' | 'auctions' | 'nitro' | 'gifts' | 'cards';

interface MarketplaceHubViewProps {
  currentUser: PublicUser;
  acceptedFriends: PublicUser[];
  highlightSku?: StoreSku | null;
  pendingSessionId?: string | null;
  onClearPendingSession?: () => void;
  onUserUpdated: (user: PublicUser) => void;
  onCatalogChanged?: () => void;
  onOpenCustomize: () => void;
  onOpenMobileNav: () => void;
  onOpenWallet: () => void;
  initialTab?: MarketplaceTab;
}

export function MarketplaceHubView({
  currentUser,
  acceptedFriends,
  highlightSku,
  pendingSessionId,
  onClearPendingSession,
  onUserUpdated,
  onCatalogChanged,
  onOpenCustomize,
  onOpenMobileNav,
  onOpenWallet,
  initialTab = 'decorations',
}: MarketplaceHubViewProps) {
  const [tab, setTab] = useState<MarketplaceTab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Auctions
  const [auctions, setAuctions] = useState<AuctionRecord[]>([]);
  const [loadingAuctions, setLoadingAuctions] = useState(false);
  const [aucTitle, setAucTitle] = useState('');
  const [aucDesc, setAucDesc] = useState('');
  const [aucCat, setAucCat] = useState('Collectible');
  const [aucStartBid, setAucStartBid] = useState('50');
  const [aucHours, setAucHours] = useState('24');
  const [bidInputs, setBidInputs] = useState<Record<string, string>>({});

  // Gift Center
  const [gifts, setGifts] = useState<GiftTransactionRecord[]>([]);
  const [giftRecipientId, setGiftRecipientId] = useState('');
  const [giftType, setGiftType] = useState<GiftTransactionRecord['giftType']>('wallet_credit');
  const [giftAmount, setGiftAmount] = useState('100');
  const [giftMsg, setGiftMsg] = useState('');
  const [sendingGift, setSendingGift] = useState(false);

  const loadAuctions = useCallback(async () => {
    setLoadingAuctions(true);
    try {
      const res = await ecosystemApi.getAuctions();
      setAuctions(res.auctions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load auctions.');
    } finally {
      setLoadingAuctions(false);
    }
  }, []);

  const loadGifts = useCallback(async () => {
    try {
      const res = await ecosystemApi.getGifts();
      setGifts(res.gifts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load gift history.');
    }
  }, []);

  useEffect(() => {
    if (tab === 'auctions') void loadAuctions();
    if (tab === 'gifts') void loadGifts();
  }, [tab, loadAuctions, loadGifts]);

  async function handleCreateAuction(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.createAuction({
        title: aucTitle,
        description: aucDesc,
        itemCategory: aucCat,
        startingBidBdt: Math.max(10, Number(aucStartBid) || 50),
        durationHours: Math.max(1, Number(aucHours) || 24),
      });
      setAuctions((prev) => [res.auction, ...prev]);
      setAucTitle('');
      setAucDesc('');
      setNotice(`Auction "${res.auction.title}" is now live.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch auction.');
    }
  }

  async function handleBid(auctionId: string, minNext: number) {
    setError(null);
    setNotice(null);
    const amount = Number(bidInputs[auctionId]) || minNext;
    try {
      const res = await ecosystemApi.bidAuction(auctionId, amount);
      setAuctions((prev) => prev.map((a) => (a.id === auctionId ? res.auction : a)));
      setBidInputs((prev) => ({ ...prev, [auctionId]: '' }));
      setNotice(`Placed ৳${amount} bid on "${res.auction.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place bid.');
    }
  }

  async function handleSettle(auctionId: string) {
    setError(null);
    try {
      const res = await ecosystemApi.settleAuction(auctionId);
      setAuctions((prev) => prev.map((a) => (a.id === auctionId ? res.auction : a)));
      setNotice(
        res.auction.status === 'settled'
          ? `Auction settled! Buyer: ${res.auction.highestBidderUsername} for ৳${res.auction.currentBidBdt}.`
          : 'Auction closed with no bids.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle auction.');
    }
  }

  async function handleSendGift(e: FormEvent) {
    e.preventDefault();
    if (!giftRecipientId) return;
    setSendingGift(true);
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.sendGift({
        recipientId: giftRecipientId,
        giftType,
        amountBdt: giftType === 'wallet_credit' ? Number(giftAmount) || 50 : undefined,
        message: giftMsg,
      });
      setGifts((prev) => [res.gift, ...prev]);
      setGiftMsg('');
      setNotice(`Sent ${res.gift.giftTitle} to ${res.gift.recipientUsername}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send gift.');
    } finally {
      setSendingGift(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      <div className="px-3 sm:px-5 py-2 bg-[#16171B] border-b border-white/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          {[
            { id: 'decorations', label: 'Decorations Store (520+)', icon: Sparkles },
            { id: 'auctions', label: 'Auction House', icon: Gavel },
            { id: 'nitro', label: 'Membership Plans', icon: Crown },
            { id: 'gifts', label: 'Gift Center', icon: Gift },
            { id: 'cards', label: 'Trading Cards', icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as MarketplaceTab)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  tab === t.id
                    ? 'bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white'
                    : 'bg-[#111214] text-zinc-400 hover:text-white border border-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'decorations' ? (
        <PremiumStore
          currentUser={currentUser}
          highlightSku={highlightSku}
          pendingSessionId={pendingSessionId}
          onClearPendingSession={onClearPendingSession}
          onUserUpdated={onUserUpdated}
          onCatalogChanged={onCatalogChanged}
          onOpenCustomize={onOpenCustomize}
          onOpenMobileNav={onOpenMobileNav}
          onOpenWallet={onOpenWallet}
        />
      ) : tab === 'cards' ? (
        <TradingCardsView
          currentUser={currentUser}
          acceptedFriends={acceptedFriends}
          onOpenMobileNav={onOpenMobileNav}
          onUserUpdated={onUserUpdated}
        />
      ) : (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {tab === 'auctions' && (
            <div className="space-y-6 max-w-5xl">
              <form
                onSubmit={handleCreateAuction}
                className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#22D3EE]" />
                    <span>Launch Wallet-Backed Auction</span>
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="text-xs text-[#22D3EE] hover:underline cursor-pointer"
                  >
                    Deposit to Wallet
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    value={aucTitle}
                    onChange={(e) => setAucTitle(e.target.value)}
                    placeholder="Item / bundle title..."
                    className="md:col-span-2 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={10}
                    value={aucStartBid}
                    onChange={(e) => setAucStartBid(e.target.value)}
                    placeholder="Start Bid (BDT)"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                  <select
                    value={aucHours}
                    onChange={(e) => setAucHours(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  >
                    <option value="6">6 Hours</option>
                    <option value="24">24 Hours</option>
                    <option value="72">72 Hours</option>
                  </select>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={aucCat}
                    onChange={(e) => setAucCat(e.target.value)}
                    placeholder="Category (Collectible, Art, Card...)"
                    className="w-full sm:w-56 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={aucDesc}
                    onChange={(e) => setAucDesc(e.target.value)}
                    placeholder="Item details & delivery terms..."
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Create Auction
                  </button>
                </div>
              </form>

              {loadingAuctions ? (
                <div className="text-xs text-zinc-400">Loading auctions...</div>
              ) : auctions.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
                  No live auctions yet. Launch the first item above.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {auctions.map((a) => {
                    const minNext = a.highestBidderId ? a.currentBidBdt + 1 : a.startingBidBdt;
                    const canManage = a.sellerId === currentUser.id || currentUser.isVerifiedOwner;
                    return (
                      <div
                        key={a.id}
                        className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display font-bold text-sm text-white">{a.title}</h3>
                            <div className="text-[11px] text-zinc-400">
                              Seller: {a.sellerUsername} · {a.itemCategory}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold uppercase ${
                              a.status === 'active'
                                ? 'text-emerald-400'
                                : a.status === 'settled'
                                ? 'text-[#22D3EE]'
                                : 'text-rose-400'
                            }`}
                          >
                            {a.status}
                          </span>
                        </div>
                        {a.description && <p className="text-xs text-zinc-300">{a.description}</p>}
                        <div className="p-3 rounded-xl bg-[#111214] border border-white/[0.06] flex items-center justify-between text-xs">
                          <div>
                            <div className="text-zinc-400">Current Bid</div>
                            <div className="font-display font-bold text-lg font-mono-tabular text-[#22D3EE]">
                              ৳{a.currentBidBdt}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-zinc-400">Top Bidder</div>
                            <div className="text-white font-medium">
                              {a.highestBidderUsername || 'No bids yet'}
                            </div>
                          </div>
                        </div>
                        {a.status === 'active' && (
                          <div className="flex flex-wrap gap-2">
                            {a.sellerId !== currentUser.id && (
                              <>
                                <input
                                  type="number"
                                  min={minNext}
                                  value={bidInputs[a.id] ?? ''}
                                  onChange={(e) =>
                                    setBidInputs((prev) => ({ ...prev, [a.id]: e.target.value }))
                                  }
                                  placeholder={`Min ৳${minNext}`}
                                  className="flex-1 min-w-[110px] min-h-[38px] px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleBid(a.id, minNext)}
                                  className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Place Bid
                                </button>
                              </>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => void handleSettle(a.id)}
                                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                Settle Auction
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'nitro' && (
            <div className="max-w-4xl space-y-5">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#1D1B38] to-[#13222F] border border-white/10 space-y-2">
                <div className="text-xs font-semibold text-[#22D3EE] flex items-center gap-1.5">
                  <Crown className="w-4 h-4" />
                  <span>NEXORA Nitro Membership Tiers</span>
                </div>
                <h2 className="font-display text-xl font-bold text-white">
                  Current Tier:{' '}
                  <span className="capitalize text-[#A59BFF]">
                    {currentUser.nitroTier === 'none' ? 'Free Member' : `Nitro ${currentUser.nitroTier}`}
                  </span>
                </h2>
                <p className="text-xs text-zinc-300">
                  Nitro unlocks 250 MB NEXORA Cloud quota, animated avatar frames & banners, custom chat themes, and Server Boost credits. Purchase using bKash (01320355950) or your NEXORA Wallet in the Decorations Store.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    name: 'Free Explorer',
                    price: '৳0',
                    perks: ['50 MB NEXORA Cloud', 'Full chat, voice & video calls', 'Arcade, Tournaments & AI Companion', 'Free decoration claims'],
                    cta: null,
                  },
                  {
                    name: 'NEXORA Nitro Monthly',
                    price: '৳149 / mo',
                    perks: ['250 MB NEXORA Cloud', 'All animated avatar & banner slots', '1 Server Boost credit', 'Priority support & custom badge'],
                    cta: 'nitro_plans',
                  },
                  {
                    name: 'NEXORA Nitro Yearly',
                    price: '৳1,299 / yr',
                    perks: ['250 MB NEXORA Cloud', '27% discount vs monthly', '4 Server Boost credits', 'Exclusive Nitro profile aura'],
                    cta: 'nitro_plans',
                  },
                ].map((plan) => (
                  <div
                    key={plan.name}
                    className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.08] flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="font-display font-bold text-base text-white">{plan.name}</div>
                      <div className="font-display text-2xl font-bold font-mono-tabular text-[#22D3EE]">
                        {plan.price}
                      </div>
                      <ul className="space-y-1.5 text-xs text-zinc-300">
                        {plan.perks.map((p) => (
                          <li key={p} className="flex items-start gap-2">
                            <Tag className="w-3.5 h-3.5 text-[#6D5DF6] mt-0.5 shrink-0" />
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {plan.cta && (
                      <button
                        type="button"
                        onClick={() => setTab('decorations')}
                        className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer"
                      >
                        Upgrade in Store
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'gifts' && (
            <div className="max-w-4xl space-y-6">
              <form
                onSubmit={handleSendGift}
                className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Gift className="w-4 h-4 text-[#22D3EE]" />
                    <span>Send Gift to Accepted Friend</span>
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="text-xs text-[#22D3EE] hover:underline cursor-pointer"
                  >
                    Open Wallet
                  </button>
                </div>
                {acceptedFriends.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    Add and accept a friend first to send gifts safely.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      required
                      value={giftRecipientId}
                      onChange={(e) => setGiftRecipientId(e.target.value)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                    >
                      <option value="">Choose friend...</option>
                      {acceptedFriends.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.username} ({f.nexoraId})
                        </option>
                      ))}
                    </select>
                    <select
                      value={giftType}
                      onChange={(e) => setGiftType(e.target.value as GiftTransactionRecord['giftType'])}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                    >
                      <option value="wallet_credit">Wallet Credit Gift (BDT)</option>
                      <option value="nitro_voucher">1-Month Nitro Gift (৳149)</option>
                    </select>
                    {giftType === 'wallet_credit' && (
                      <input
                        type="number"
                        min={10}
                        value={giftAmount}
                        onChange={(e) => setGiftAmount(e.target.value)}
                        placeholder="Amount (BDT)"
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                      />
                    )}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={giftMsg}
                    onChange={(e) => setGiftMsg(e.target.value)}
                    placeholder="Personal gift note..."
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={sendingGift || !giftRecipientId}
                    className="min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {sendingGift ? 'Sending...' : 'Send Gift'}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-sm text-white">Gift History</h3>
                {gifts.length === 0 ? (
                  <div className="p-6 rounded-xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-400">
                    No gifts sent or received yet.
                  </div>
                ) : (
                  gifts.map((g) => (
                    <div
                      key={g.id}
                      className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {g.senderUsername} → {g.recipientUsername}: {g.giftTitle}
                        </div>
                        {g.message && <div className="text-zinc-400 mt-0.5">“{g.message}”</div>}
                      </div>
                      <span className="font-mono-tabular font-bold text-[#22D3EE] shrink-0">
                        ৳{g.amountBdt}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
