import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  Calendar,
  Flag,
  Flame,
  Gift,
  Loader2,
  Menu,
  Plus,
  ShoppingBag,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { BKASH_PERSONAL_NUMBER, STORE_CATEGORIES } from '../shared/storeCatalog';
import type {
  CommunityEventRecord,
  GiveawayRecord,
  MarketplaceItemRecord,
  PublicUser,
  ServerRecord,
  StoreCategoryId,
} from '../types';
import { Avatar, NameText } from './Avatar';

interface CommunityHubProps {
  currentUser: PublicUser;
  servers: ServerRecord[];
  onUserUpdated: (user: PublicUser) => void;
  onOpenMobileNav: () => void;
}

export function CommunityHub({
  currentUser,
  servers,
  onUserUpdated,
  onOpenMobileNav,
}: CommunityHubProps) {
  const [tab, setTab] = useState<'xp' | 'events' | 'marketplace'>('xp');
  const [leaderboard, setLeaderboard] = useState<Array<{ rank: number; user: PublicUser }>>([]);
  const [filterServerId, setFilterServerId] = useState('');
  const [events, setEvents] = useState<CommunityEventRecord[]>([]);
  const [giveaways, setGiveaways] = useState<GiveawayRecord[]>([]);
  const [marketItems, setMarketItems] = useState<MarketplaceItemRecord[]>([]);
  const [payoutNotice, setPayoutNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Event modal
  const [eventOpen, setEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evCat, setEvCat] = useState<CommunityEventRecord['category']>('Tournament');
  const [evDesc, setEvDesc] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evBadge, setEvBadge] = useState('');

  // Create Giveaway modal
  const [giveawayOpen, setGiveawayOpen] = useState(false);
  const [gvTitle, setGvTitle] = useState('');
  const [gvPrize, setGvPrize] = useState('');
  const [gvDesc, setGvDesc] = useState('');
  const [gvEnds, setGvEnds] = useState('');
  const [gvWinners, setGvWinners] = useState(1);

  // Marketplace submit & bKash modal
  const [submitOpen, setSubmitOpen] = useState(false);
  const [mkTitle, setMkTitle] = useState('');
  const [mkDesc, setMkDesc] = useState('');
  const [mkCat, setMkCat] = useState<StoreCategoryId>('avatar_frames');
  const [mkPrice, setMkPrice] = useState(0);
  const [reportItem, setReportItem] = useState<MarketplaceItemRecord | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [buyItem, setBuyItem] = useState<MarketplaceItemRecord | null>(null);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lb, ev, gv, mk] = await Promise.all([
        api.getLeaderboard(filterServerId || undefined),
        api.getEvents(),
        api.getGiveaways(),
        api.getMarketplace(),
      ]);
      setLeaderboard(lb.leaderboard);
      setEvents(ev.events);
      setGiveaways(gv.giveaways);
      setMarketItems(mk.items);
      setPayoutNotice(mk.payoutNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load community hub.');
    } finally {
      setLoading(false);
    }
  }, [filterServerId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleClaimDaily() {
    setError(null);
    try {
      const res = await api.claimDailyXp();
      onUserUpdated(res.user);
      setNotice(`Daily reward claimed: +${res.xpGranted} XP (Level ${res.newLevel})!`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim daily XP.');
    }
  }

  async function handleClaimWeekly() {
    setError(null);
    try {
      const res = await api.claimWeeklyXp();
      onUserUpdated(res.user);
      setNotice(`Weekly bonus claimed: +${res.xpGranted} XP (Level ${res.newLevel})!`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim weekly bonus.');
    }
  }

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api.createEvent({
        title: evTitle.trim(),
        category: evCat,
        description: evDesc.trim(),
        startsAt: new Date(evStart).toISOString(),
        badgeAwarded: evBadge.trim() || undefined,
      });
      setEvents((prev) => [res.event, ...prev]);
      setEventOpen(false);
      setEvTitle('');
      setEvDesc('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    }
  }

  async function handleRsvp(id: string) {
    try {
      const res = await api.toggleEventRsvp(id);
      setEvents((prev) => prev.map((e) => (e.id === id ? res.event : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RSVP failed.');
    }
  }

  async function handleCreateGiveaway(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api.createGiveaway({
        title: gvTitle.trim(),
        prize: gvPrize.trim(),
        description: gvDesc.trim(),
        endsAt: new Date(gvEnds).toISOString(),
        winnerCount: gvWinners,
      });
      setGiveaways((prev) => [res.giveaway, ...prev]);
      setGiveawayOpen(false);
      setGvTitle('');
      setGvPrize('');
      setGvDesc('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create giveaway.');
    }
  }

  async function handleEnterGiveaway(id: string) {
    try {
      const res = await api.enterGiveaway(id);
      setGiveaways((prev) => prev.map((g) => (g.id === id ? res.giveaway : g)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enter giveaway.');
    }
  }

  async function handleDrawGiveaway(id: string) {
    try {
      const res = await api.drawGiveaway(id);
      setGiveaways((prev) => prev.map((g) => (g.id === id ? res.giveaway : g)));
      setNotice(`Giveaway drawn fairly! Winners: ${res.giveaway.winnerUsernames.join(', ')}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draw giveaway.');
    }
  }

  async function handleSubmitMarketplace(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api.submitMarketplaceItem({
        title: mkTitle.trim(),
        description: mkDesc.trim(),
        category: mkCat,
        priceBdt: Number(mkPrice),
      });
      setMarketItems((prev) => [res.item, ...prev]);
      setSubmitOpen(false);
      setMkTitle('');
      setMkDesc('');
      setNotice('Item submitted for Owner/Admin review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    }
  }

  async function handleReportCopyright(e: FormEvent) {
    e.preventDefault();
    if (!reportItem) return;
    try {
      await api.reportMarketplaceCopyright(reportItem.id, reportReason.trim());
      setReportItem(null);
      setReportReason('');
      setNotice('Copyright/DMCA complaint submitted to moderation team.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report failed.');
    }
  }

  async function handleBuyMarketItem(e: FormEvent) {
    e.preventDefault();
    if (!buyItem) return;
    try {
      const res = await api.submitBkashOrder({
        itemType: 'marketplace_item',
        itemId: buyItem.id,
        senderNumber: senderNumber.trim(),
        trxId: trxId.trim(),
      });
      setBuyItem(null);
      setSenderNumber('');
      setTrxId('');
      setNotice(`bKash Order ${res.order.orderRef} submitted (PENDING approval).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed.');
    }
  }

  const nextLevelXp = Math.pow(currentUser.level, 2) * 100;
  const currentFloorXp = Math.pow(Math.max(0, currentUser.level - 1), 2) * 100;
  const levelPct = Math.min(
    100,
    Math.max(5, Math.round(((currentUser.xp - currentFloorXp) / Math.max(100, nextLevelXp - currentFloorXp)) * 100))
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      <header className="h-[52px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Trophy className="w-4 h-4 text-[#22D3EE]" />
          <h1 className="font-display font-bold text-sm text-white">
            Community Hub
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: 'xp', label: 'XP & Ranks' },
            { id: 'events', label: 'Events & Giveaways' },
            { id: 'marketplace', label: 'Marketplace' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                tab === t.id ? 'bg-[#6D5DF6] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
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

          {tab === 'xp' && (
            <div className="space-y-6">
              {/* Personal XP Card */}
              <div className="p-5 rounded-2xl bg-[#16171B] border border-[#6D5DF6]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-lg text-white">
                      Level {currentUser.level}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#22D3EE]">
                      · {currentUser.xp} XP
                    </span>
                    <span className="text-xs text-amber-300 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" /> {currentUser.streakDays}d streak
                    </span>
                  </div>
                  <div className="w-full max-w-md h-2.5 rounded-full bg-[#111214] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE]"
                      style={{ width: `${levelPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono-tabular text-zinc-400">
                    Next level at {nextLevelXp} XP {currentUser.nitroTier !== 'none' ? '· 2x Nitro XP Active' : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleClaimDaily()}
                    className="px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold cursor-pointer"
                  >
                    Claim Daily +50 XP
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleClaimWeekly()}
                    className="px-4 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-white text-xs font-semibold cursor-pointer"
                  >
                    Weekly +200 XP
                  </button>
                </div>
              </div>

              {/* Achievements */}
              <div className="space-y-3">
                <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#22D3EE]" />
                  <span>Unlocked Achievements ({currentUser.achievements.length})</span>
                </h2>
                {currentUser.achievements.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Chat, boost servers, and stay active to unlock achievements automatically.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-3 gap-3">
                    {currentUser.achievements.map((ach) => (
                      <div key={ach.id} className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.08]">
                        <div className="text-xs font-bold text-white">
                          {ach.badgeIcon} {ach.title}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-1">{ach.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Leaderboard */}
              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-sm text-white">
                    XP Leaderboard
                  </h2>
                  <select
                    value={filterServerId}
                    onChange={(e) => setFilterServerId(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                  >
                    <option value="">Global NEXORA</option>
                    {servers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                {loading ? (
                  <div className="p-8 flex justify-center text-xs text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {leaderboard.map((row) => (
                      <div key={row.user.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <span className="w-6 font-mono-tabular font-bold text-[#22D3EE]">
                            #{row.rank}
                          </span>
                          <Avatar
                            src={row.user.avatarUrl}
                            username={row.user.username}
                            size="sm"
                            decoration={row.user.avatarDecoration}
                          />
                          <div>
                            <NameText
                              username={row.user.username}
                              effect={row.user.nameEffect}
                              className="font-semibold"
                            />
                            <div className="text-[10px] font-mono-tabular text-zinc-500">
                              {row.user.nexoraId}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <div className="font-bold text-white">Lvl {row.user.level}</div>
                          <div className="text-[11px] text-zinc-400">{row.user.xp} XP</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'events' && (
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Events Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#6D5DF6]" />
                    <span>Community Events & Tournaments</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEventOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Event
                  </button>
                </div>

                {events.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-500 text-center">
                    No events scheduled yet. Create one for tournaments or watch parties.
                  </div>
                ) : (
                  events.map((ev) => {
                    const joined = ev.rsvpUserIds.includes(currentUser.id);
                    return (
                      <div key={ev.id} className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] text-[#22D3EE]">
                          <span>{ev.category} · {ev.status.toUpperCase()}</span>
                          <span className="font-mono-tabular text-zinc-400">
                            {new Date(ev.startsAt).toLocaleString()}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">{ev.title}</h3>
                        <p className="text-xs text-zinc-400">{ev.description}</p>
                        {ev.winnerUsername && (
                          <div className="text-xs text-emerald-300 font-semibold">
                            Winner: {ev.winnerUsername}
                          </div>
                        )}
                        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                          <span className="font-mono-tabular text-zinc-400">
                            {ev.rsvpUserIds.length} going · Host: {ev.creatorUsername}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRsvp(ev.id)}
                            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                              joined ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#6D5DF6] text-white'
                            }`}
                          >
                            {joined ? 'Going ✓' : 'RSVP'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Giveaways Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Gift className="w-4 h-4 text-[#22D3EE]" />
                    <span>Fair Giveaways</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setGiveawayOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#06B6D4] text-[#111214] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Giveaway
                  </button>
                </div>

                {giveaways.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-500 text-center">
                    No active giveaways yet.
                  </div>
                ) : (
                  giveaways.map((gv) => {
                    const entered = gv.entrantIds.includes(currentUser.id);
                    const canDraw =
                      gv.status === 'active' &&
                      (gv.creatorId === currentUser.id || currentUser.isVerifiedOwner);
                    return (
                      <div key={gv.id} className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] text-[#22D3EE]">
                          <span>Prize: {gv.prize}</span>
                          <span className="font-mono-tabular text-zinc-400">
                            {gv.status === 'drawn' ? 'DRAWN' : `Ends ${new Date(gv.endsAt).toLocaleDateString()}`}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">{gv.title}</h3>
                        <p className="text-xs text-zinc-400">{gv.description}</p>
                        {gv.winnerUsernames.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 font-semibold">
                            Winners: {gv.winnerUsernames.join(', ')}
                          </div>
                        )}
                        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono-tabular text-zinc-400">
                            {gv.entrantIds.length} entries · {gv.winnerCount} winner(s)
                          </span>
                          <div className="flex items-center gap-2">
                            {canDraw && gv.entrantIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleDrawGiveaway(gv.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#262830] hover:bg-[#31343E] text-white font-semibold cursor-pointer"
                              >
                                Draw Fair Winner
                              </button>
                            )}
                            {gv.status === 'active' && (
                              <button
                                type="button"
                                disabled={entered}
                                onClick={() => void handleEnterGiveaway(gv.id)}
                                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                                  entered
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-[#6D5DF6] text-white'
                                }`}
                              >
                                {entered ? 'Entered ✓' : 'Enter (1x)'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'marketplace' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#22D3EE]" />
                    <span>NEXORA Creator Marketplace</span>
                  </div>
                  <p className="text-zinc-400">
                    {payoutNotice || 'Creator submissions require Admin/Owner approval. Automated payouts remain disabled until a payment processor is configured.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmitOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Submit Creation</span>
                </button>
              </div>

              {marketItems.length === 0 ? (
                <div className="p-10 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-500">
                  No marketplace creations published yet. Submit the first item above.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {marketItems.map((item) => (
                    <div key={item.id} className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#22D3EE]">{item.status}</span>
                          <span className="font-mono-tabular font-bold text-white">
                            {item.isFree || item.priceBdt === 0 ? 'FREE' : `৳${item.priceBdt}`}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-white">{item.title}</h3>
                        <p className="text-xs text-zinc-400">{item.description}</p>
                        <div className="text-[11px] text-zinc-500">
                          Creator: {item.creatorUsername} · {item.salesCount} unlocks
                        </div>
                      </div>
                      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setReportItem(item)}
                          className="text-xs text-zinc-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" /> Report DMCA
                        </button>
                        {item.status === 'APPROVED' && !item.isFree && item.priceBdt > 0 && (
                          <button
                            type="button"
                            onClick={() => setBuyItem(item)}
                            className="px-3 py-1.5 rounded-lg bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                          >
                            Unlock · ৳{item.priceBdt}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Event Modal */}
      {eventOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateEvent} className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">Create Event</h3>
              <button type="button" onClick={() => setEventOpen(false)} className="text-zinc-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input type="text" required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event Title" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <select value={evCat} onChange={(e) => setEvCat(e.target.value as CommunityEventRecord['category'])} className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white">
              <option value="Tournament">Tournament</option>
              <option value="Community">Community</option>
              <option value="Watch Party">Watch Party</option>
              <option value="Workshop">Workshop</option>
              <option value="Q&A">Q&A</option>
            </select>
            <textarea rows={2} required value={evDesc} onChange={(e) => setEvDesc(e.target.value)} placeholder="Event details" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <input type="datetime-local" required value={evStart} onChange={(e) => setEvStart(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <input type="text" value={evBadge} onChange={(e) => setEvBadge(e.target.value)} placeholder="Winner Badge (optional)" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">Publish Event</button>
          </form>
        </div>
      )}

      {/* Create Giveaway Modal */}
      {giveawayOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateGiveaway} className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">Create Giveaway</h3>
              <button type="button" onClick={() => setGiveawayOpen(false)} className="text-zinc-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input type="text" required value={gvTitle} onChange={(e) => setGvTitle(e.target.value)} placeholder="Giveaway Title" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <input type="text" required value={gvPrize} onChange={(e) => setGvPrize(e.target.value)} placeholder="Prize (e.g. 1 Month Nitro)" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <textarea rows={2} required value={gvDesc} onChange={(e) => setGvDesc(e.target.value)} placeholder="Rules & description" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input type="datetime-local" required value={gvEnds} onChange={(e) => setGvEnds(e.target.value)} className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
              <input type="number" min={1} max={10} value={gvWinners} onChange={(e) => setGvWinners(Number(e.target.value))} className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#06B6D4] text-[#111214] text-xs font-bold cursor-pointer">Launch Giveaway</button>
          </form>
        </div>
      )}

      {/* Submit Marketplace Creation Modal */}
      {submitOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitMarketplace} className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">Submit to NEXORA Marketplace</h3>
              <button type="button" onClick={() => setSubmitOpen(false)} className="text-zinc-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input type="text" required value={mkTitle} onChange={(e) => setMkTitle(e.target.value)} placeholder="Creation Title" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={mkCat} onChange={(e) => setMkCat(e.target.value as StoreCategoryId)} className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white">
                {STORE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <input type="number" min={0} value={mkPrice} onChange={(e) => setMkPrice(Number(e.target.value))} placeholder="Price BDT" className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            </div>
            <textarea rows={3} required value={mkDesc} onChange={(e) => setMkDesc(e.target.value)} placeholder="Describe your creation..." className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">Submit for Review</button>
          </form>
        </div>
      )}

      {/* DMCA Report Modal */}
      {reportItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleReportCopyright} className="w-full max-w-sm rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3">
            <h3 className="font-display font-bold text-white text-sm">Report Copyright — {reportItem.title}</h3>
            <textarea rows={3} required value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Describe ownership claim or copyright issue..." className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportItem(null)} className="px-3 py-1.5 text-xs text-zinc-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer">Submit Claim</button>
            </div>
          </form>
        </div>
      )}

      {/* Marketplace bKash Checkout */}
      {buyItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleBuyMarketItem} className="w-full max-w-sm rounded-2xl bg-[#18191D] border border-pink-500/35 p-5 space-y-3">
            <h3 className="font-display font-bold text-white text-sm">bKash Checkout — {buyItem.title}</h3>
            <p className="text-xs text-zinc-300">Send <strong>৳{buyItem.priceBdt}</strong> via bKash Send Money to <strong className="font-mono-tabular text-white">{BKASH_PERSONAL_NUMBER}</strong> (no PIN/OTP needed).</p>
            <input type="tel" required value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} placeholder="Sender bKash Number (01XXXXXXXXX)" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white" />
            <input type="text" required value={trxId} onChange={(e) => setTrxId(e.target.value.toUpperCase())} placeholder="TrxID" className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white uppercase" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBuyItem(null)} className="px-3 py-1.5 text-xs text-zinc-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">Submit Order</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
