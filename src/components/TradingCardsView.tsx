import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  Check,
  History,
  Layers,
  Loader2,
  Menu,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { CARD_CATEGORIES, CARD_RARITY_META } from '../shared/cardCatalog';
import type {
  CardTradeHistoryRecord,
  CardTradeRecord,
  PopulatedOwnedTradingCard,
  PublicUser,
  TradingCardCategory,
  TradingCardDefinition,
} from '../types';
import { Avatar } from './Avatar';
import { TradingCardGraphic } from './TradingCardGraphic';

interface TradingCardsViewProps {
  currentUser: PublicUser;
  acceptedFriends: PublicUser[];
  onOpenMobileNav: () => void;
  onUserUpdated: (user: PublicUser) => void;
}

export function TradingCardsView({
  currentUser,
  acceptedFriends,
  onOpenMobileNav,
  onUserUpdated,
}: TradingCardsViewProps) {
  const [tab, setTab] = useState<'catalog' | 'collection' | 'trades'>('catalog');
  const [categoryFilter, setCategoryFilter] = useState<TradingCardCategory | 'all'>('all');

  const [catalog, setCatalog] = useState<
    Array<TradingCardDefinition & { ownedCount: number; isAvailableNow: boolean }>
  >([]);
  const [totalActiveCards, setTotalActiveCards] = useState(0);
  const [uniqueCollectedCount, setUniqueCollectedCount] = useState(0);

  const [collection, setCollection] = useState<PopulatedOwnedTradingCard[]>([]);
  const [featuredIds, setFeaturedIds] = useState<string[]>(currentUser.featuredCardIds || []);
  const [trades, setTrades] = useState<CardTradeRecord[]>([]);
  const [history, setHistory] = useState<CardTradeHistoryRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [savingFeatured, setSavingFeatured] = useState(false);

  // Trade composer state
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [selectedFriendId, setSelectedFriendId] = useState('');
  const [friendCards, setFriendCards] = useState<PopulatedOwnedTradingCard[]>([]);
  const [loadingFriendCards, setLoadingFriendCards] = useState(false);
  const [offeredIds, setOfferedIds] = useState<string[]>([]);
  const [requestedIds, setRequestedIds] = useState<string[]>([]);
  const [tradeNote, setTradeNote] = useState('');
  const [submittingTrade, setSubmittingTrade] = useState(false);
  const [respondingTradeId, setRespondingTradeId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, colRes] = await Promise.all([
        api.getTradingCardsCatalog(),
        api.getMyTradingCardCollection(),
      ]);
      setCatalog(catRes.cards);
      setTotalActiveCards(catRes.totalActiveCards);
      setUniqueCollectedCount(catRes.uniqueCollectedCount);
      setCollection(colRes.collection);
      setFeaturedIds(colRes.featuredCardIds);
      setTrades(colRes.trades);
      setHistory(colRes.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Digital Trading Cards.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredCatalog = useMemo(() => {
    if (categoryFilter === 'all') return catalog;
    return catalog.filter((c) => c.category === categoryFilter);
  }, [catalog, categoryFilter]);

  const tradableMyCards = useMemo(
    () => collection.filter((c) => c.definition.tradable && !c.lockedInTradeId),
    [collection]
  );

  const handleClaimCard = async (cardId: string) => {
    setClaimingId(cardId);
    setError(null);
    setNotice(null);
    try {
      const res = await api.claimTradingCard(cardId);
      setNotice(`Collected "${res.ownedCard.definition.title}" (#${String(res.ownedCard.serialNumber).padStart(3, '0')}).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim card.');
    } finally {
      setClaimingId(null);
    }
  };

  const toggleFeaturedCard = async (cardId: string) => {
    const next = featuredIds.includes(cardId)
      ? featuredIds.filter((id) => id !== cardId)
      : featuredIds.length >= 4
        ? [...featuredIds.slice(1), cardId]
        : [...featuredIds, cardId];

    setSavingFeatured(true);
    setError(null);
    try {
      const res = await api.setFeaturedTradingCards(next);
      setFeaturedIds(res.featuredCardIds);
      onUserUpdated(res.user);
      setNotice('Updated featured profile showcase cards.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update featured cards.');
    } finally {
      setSavingFeatured(false);
    }
  };

  const loadFriendCardsForTrade = async (fid: string) => {
    setSelectedFriendId(fid);
    setRequestedIds([]);
    if (!fid) {
      setFriendCards([]);
      return;
    }
    setLoadingFriendCards(true);
    try {
      const res = await api.getFriendTradableCards(fid);
      setFriendCards(res.cards);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect friend collection.');
      setFriendCards([]);
    } finally {
      setLoadingFriendCards(false);
    }
  };

  const handleCreateTrade = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFriendId || offeredIds.length === 0 || requestedIds.length === 0) {
      setError('Choose a friend, at least one card to offer, and at least one card to request.');
      return;
    }
    setSubmittingTrade(true);
    setError(null);
    try {
      await api.createCardTrade({
        recipientId: selectedFriendId,
        offeredUserCardIds: offeredIds,
        requestedUserCardIds: requestedIds,
        note: tradeNote.trim(),
      });
      setTradeModalOpen(false);
      setOfferedIds([]);
      setRequestedIds([]);
      setTradeNote('');
      setNotice('Trade offer sent! Both sides must confirm to swap ownership.');
      setTab('trades');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send trade request.');
    } finally {
      setSubmittingTrade(false);
    }
  };

  const handleTradeAction = async (
    tradeId: string,
    action: 'confirm' | 'reject' | 'cancel'
  ) => {
    setRespondingTradeId(tradeId);
    setError(null);
    try {
      const res = await api.respondCardTrade(tradeId, action);
      if (res.trade.status === 'COMPLETED') {
        setNotice('Trade completed! Card ownership transferred cleanly.');
      } else if (res.trade.status === 'PENDING') {
        setNotice('Your side is confirmed. Waiting for friend confirmation.');
      } else {
        setNotice(`Trade ${res.trade.status.toLowerCase()}.`);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Trade action failed.');
    } finally {
      setRespondingTradeId(null);
    }
  };

  const completionPct =
    totalActiveCards > 0 ? Math.round((uniqueCollectedCount / totalActiveCards) * 100) : 0;
  const pendingTradesCount = trades.filter((t) => t.status === 'PENDING').length;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#07090E] text-zinc-100">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B0D14]/95 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#141724] text-zinc-300 hover:text-white md:hidden"
            aria-label="Open Navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D5DF6] via-[#2563EB] to-[#22D3EE] text-white shadow-lg shadow-indigo-500/25">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
              Digital Trading Cards
            </h1>
            <p className="font-mono text-xs tabular-nums text-zinc-400">
              {uniqueCollectedCount}/{totalActiveCards} series ({completionPct}%) · {collection.length} owned
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setTradeModalOpen(true);
            if (!selectedFriendId && acceptedFriends[0]) {
              void loadFriendCardsForTrade(acceptedFriends[0].id);
            }
          }}
          className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:brightness-110"
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span>New Card Trade</span>
        </button>
      </header>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#090B12] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#121521] p-1">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition ${
              tab === 'catalog'
                ? 'bg-gradient-to-r from-[#6D5DF6]/90 to-[#3B82F6]/90 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Card Catalog
          </button>
          <button
            type="button"
            onClick={() => setTab('collection')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition ${
              tab === 'collection'
                ? 'bg-gradient-to-r from-[#6D5DF6]/90 to-[#3B82F6]/90 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            My Collection ({collection.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('trades')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition ${
              tab === 'trades'
                ? 'bg-gradient-to-r from-[#6D5DF6]/90 to-[#3B82F6]/90 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Trades {pendingTradesCount > 0 ? `(${pendingTradesCount})` : ''}
          </button>
        </div>

        {/* Collection Progress Bar */}
        <div className="flex items-center gap-2.5 text-xs">
          <span className="text-zinc-400">Progress</span>
          <div className="h-2 w-28 overflow-hidden rounded-full bg-white/10">
            <div
              style={{ width: `${completionPct}%` }}
              className="h-full bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE]"
            />
          </div>
          <span className="font-mono text-xs tabular-nums text-cyan-300">{completionPct}%</span>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 sm:mx-6">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="p-1">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200 sm:mx-6">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="p-1">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-zinc-400">
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            <span className="text-xs">Loading collectible card vault...</span>
          </div>
        ) : tab === 'catalog' ? (
          <div className="space-y-5">
            {/* Category Strip */}
            <div className="flex flex-wrap gap-1.5">
              {CARD_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`min-h-[34px] rounded-xl border px-3 text-xs font-medium transition ${
                    categoryFilter === cat.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-white'
                      : 'border-white/10 bg-[#101320] text-zinc-400 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredCatalog.map((card) => {
                const alreadyOwned = card.ownedCount > 0;
                return (
                  <div
                    key={card.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0D101B] p-3.5"
                  >
                    <div>
                      <TradingCardGraphic card={card} />
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                        {card.description}
                      </p>
                      {card.releaseEndsAt && (
                        <p className="mt-1.5 font-mono text-[11px] tabular-nums text-amber-300">
                          Limited until {new Date(card.releaseEndsAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-2">
                      {alreadyOwned ? (
                        <div className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-300">
                          <Check className="h-4 w-4" />
                          <span>In Collection ({card.ownedCount})</span>
                        </div>
                      ) : !card.claimable ? (
                        <div className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/25 bg-cyan-500/5 text-xs font-medium text-cyan-300">
                          <ShieldCheck className="h-4 w-4" />
                          <span>Owner Distributed Edition</span>
                        </div>
                      ) : !card.isAvailableNow ? (
                        <div className="flex min-h-[40px] items-center justify-center rounded-xl border border-white/10 bg-[#141724] text-xs text-zinc-500">
                          Release Closed / Out of Stock
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={claimingId === card.id}
                          onClick={() => void handleClaimCard(card.id)}
                          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                        >
                          {claimingId === card.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Sparkles className="h-4 w-4" />
                          )}
                          <span>Collect Card</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : tab === 'collection' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Profile Showcase Selection</h2>
                <p className="text-xs text-zinc-400">
                  Pin up to 4 cards to display on your NEXORA profile card ({featuredIds.length}/4 pinned).
                </p>
              </div>
              {savingFeatured && <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />}
            </div>

            {collection.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0D101B] p-8 text-center">
                <Layers className="mx-auto h-9 w-9 text-violet-400" />
                <h3 className="mt-2 text-sm font-semibold text-white">No Cards Collected Yet</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Visit the Card Catalog to collect starter & limited-release trading cards.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('catalog')}
                  className="mt-4 min-h-[40px] rounded-xl bg-[#6D5DF6] px-4 text-xs font-semibold text-white"
                >
                  Browse Catalog
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {collection.map((inst) => {
                  const isFeatured = featuredIds.includes(inst.cardId);
                  return (
                    <div
                      key={inst.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0D101B] p-3.5"
                    >
                      <div>
                        <TradingCardGraphic
                          card={inst.definition}
                          serialNumber={inst.serialNumber}
                          selected={isFeatured}
                        />
                        <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="capitalize">Via {inst.acquiredVia.replace('_', ' ')}</span>
                          <span className="font-mono tabular-nums">
                            {new Date(inst.acquiredAt).toLocaleDateString()}
                          </span>
                        </div>
                        {inst.lockedInTradeId && (
                          <div className="mt-1 text-[11px] font-medium text-amber-300">
                            Reserved in pending trade
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={savingFeatured}
                        onClick={() => void toggleFeaturedCard(inst.cardId)}
                        className={`mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition ${
                          isFeatured
                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                            : 'border-white/10 bg-[#141724] text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${isFeatured ? 'fill-cyan-300 text-cyan-300' : ''}`} />
                        <span>{isFeatured ? 'Pinned to Profile' : 'Pin to Profile'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Trades & History */
          <div className="space-y-6">
            <div>
              <h2 className="mb-3 text-sm font-bold text-white">Active & Recent Trades</h2>
              {trades.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#0D101B] p-6 text-center text-xs text-zinc-400">
                  No active or past card trades yet. Use "New Card Trade" to swap cards with a friend.
                </div>
              ) : (
                <div className="space-y-3">
                  {trades.map((tr) => {
                    const isRequester = tr.requesterId === currentUser.id;
                    const myConfirmed = isRequester ? tr.requesterConfirmed : tr.recipientConfirmed;
                    const partnerConfirmed = isRequester ? tr.recipientConfirmed : tr.requesterConfirmed;
                    return (
                      <div
                        key={tr.id}
                        className="rounded-2xl border border-white/[0.08] bg-[#0D101B] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-white">{tr.requesterUsername}</span>
                            <ArrowLeftRight className="h-3.5 w-3.5 text-cyan-300" />
                            <span className="font-semibold text-white">{tr.recipientUsername}</span>
                            <span className="text-zinc-500">·</span>
                            <span
                              className={`font-mono text-[11px] font-semibold ${
                                tr.status === 'COMPLETED'
                                  ? 'text-emerald-300'
                                  : tr.status === 'PENDING'
                                    ? 'text-amber-300'
                                    : 'text-rose-300'
                              }`}
                            >
                              {tr.status}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                            {new Date(tr.updatedAt).toLocaleString()}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border border-white/[0.06] bg-[#090B12] p-3">
                            <div className="text-[11px] font-medium text-zinc-400">
                              {tr.requesterUsername} Offers ({tr.requesterConfirmed ? 'Confirmed' : 'Pending'})
                            </div>
                            <ul className="mt-1.5 space-y-1 text-xs">
                              {tr.offeredCardSummaries.map((c) => (
                                <li key={c.userCardId} className="flex justify-between">
                                  <span className={CARD_RARITY_META[c.rarity]?.textClass || 'text-white'}>
                                    {c.title}
                                  </span>
                                  <span className="font-mono text-zinc-500">#{String(c.serialNumber).padStart(3, '0')}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="rounded-xl border border-white/[0.06] bg-[#090B12] p-3">
                            <div className="text-[11px] font-medium text-zinc-400">
                              {tr.recipientUsername} Offers ({tr.recipientConfirmed ? 'Confirmed' : 'Pending'})
                            </div>
                            <ul className="mt-1.5 space-y-1 text-xs">
                              {tr.requestedCardSummaries.map((c) => (
                                <li key={c.userCardId} className="flex justify-between">
                                  <span className={CARD_RARITY_META[c.rarity]?.textClass || 'text-white'}>
                                    {c.title}
                                  </span>
                                  <span className="font-mono text-zinc-500">#{String(c.serialNumber).padStart(3, '0')}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {tr.note && (
                          <p className="mt-2 text-xs italic text-zinc-400">Note: "{tr.note}"</p>
                        )}

                        {tr.status === 'PENDING' && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[11px] text-zinc-400">
                              {myConfirmed && !partnerConfirmed
                                ? 'Waiting on your friend to confirm.'
                                : !myConfirmed
                                  ? 'Confirm your side to authorize this trade.'
                                  : 'Both sides confirmed.'}
                            </div>
                            <div className="flex items-center gap-2">
                              {!myConfirmed && (
                                <button
                                  type="button"
                                  disabled={respondingTradeId === tr.id}
                                  onClick={() => void handleTradeAction(tr.id, 'confirm')}
                                  className="min-h-[36px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-3.5 text-xs font-semibold text-white"
                                >
                                  Confirm Swap
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={respondingTradeId === tr.id}
                                onClick={() =>
                                  void handleTradeAction(tr.id, isRequester ? 'cancel' : 'reject')
                                }
                                className="min-h-[36px] rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs text-rose-200"
                              >
                                {isRequester ? 'Cancel' : 'Decline'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {history.length > 0 && (
              <div>
                <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-white">
                  <History className="h-4 w-4 text-cyan-300" />
                  <span>Completed Trade Ledger</span>
                </h2>
                <div className="space-y-2">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0B0E17] px-4 py-2.5 text-xs"
                    >
                      <span className="text-zinc-200">
                        {h.requesterUsername} ({h.offeredCards.map((c) => `${c.title} #${c.serialNumber}`).join(', ')}) ↔{' '}
                        {h.recipientUsername} ({h.requestedCards.map((c) => `${c.title} #${c.serialNumber}`).join(', ')})
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                        {new Date(h.completedAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Trade Composer Modal */}
      {tradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateTrade}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#111420] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Propose Friend Card Trade</h3>
              <button
                type="button"
                onClick={() => setTradeModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Select Accepted Friend
                </label>
                {acceptedFriends.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#090B12] p-3 text-xs text-zinc-400">
                    You need at least one accepted friend to trade cards.
                  </div>
                ) : (
                  <select
                    value={selectedFriendId}
                    onChange={(e) => void loadFriendCardsForTrade(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    required
                  >
                    <option value="">Choose a friend...</option>
                    {acceptedFriends.map((fr) => (
                      <option key={fr.id} value={fr.id}>
                        {fr.username} ({fr.nexoraId})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Your Cards to Offer ({offeredIds.length})
                  </label>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-[#090B12] p-2">
                    {tradableMyCards.length === 0 ? (
                      <p className="p-2 text-xs text-zinc-500">No unlocked tradable cards owned.</p>
                    ) : (
                      tradableMyCards.map((c) => {
                        const checked = offeredIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setOfferedIds((prev) =>
                                prev.includes(c.id)
                                  ? prev.filter((id) => id !== c.id)
                                  : [...prev, c.id]
                              )
                            }
                            className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs ${
                              checked
                                ? 'border-cyan-400 bg-cyan-500/15 text-white'
                                : 'border-white/5 bg-[#121625] text-zinc-300'
                            }`}
                          >
                            <span className="truncate">
                              {c.definition.glyph} {c.definition.title}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-400">
                              #{String(c.serialNumber).padStart(3, '0')}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Friend's Cards to Request ({requestedIds.length})
                  </label>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-[#090B12] p-2">
                    {loadingFriendCards ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
                      </div>
                    ) : friendCards.length === 0 ? (
                      <p className="p-2 text-xs text-zinc-500">
                        {selectedFriendId
                          ? 'This friend has no tradable cards available.'
                          : 'Select a friend first.'}
                      </p>
                    ) : (
                      friendCards.map((c) => {
                        const checked = requestedIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setRequestedIds((prev) =>
                                prev.includes(c.id)
                                  ? prev.filter((id) => id !== c.id)
                                  : [...prev, c.id]
                              )
                            }
                            className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs ${
                              checked
                                ? 'border-violet-400 bg-violet-500/15 text-white'
                                : 'border-white/5 bg-[#121625] text-zinc-300'
                            }`}
                          >
                            <span className="truncate">
                              {c.definition.glyph} {c.definition.title}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-400">
                              #{String(c.serialNumber).padStart(3, '0')}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Trade Note (Optional)</label>
                <input
                  type="text"
                  value={tradeNote}
                  onChange={(e) => setTradeNote(e.target.value)}
                  maxLength={160}
                  placeholder="Optional message with your offer..."
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTradeModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingTrade || offeredIds.length === 0 || requestedIds.length === 0}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submittingTrade ? 'Sending...' : 'Send Trade Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
