import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns,
  Cpu,
  Database,
  FileCheck2,
  FlaskConical,
  GitBranch,
  History,
  Layers,
  Loader2,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  X,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  FeatureLabDifficulty,
  FeatureLabHistoryEntry,
  FeatureLabItem,
  FeatureLabRequestRecord,
  FeatureLabStatus,
  FeatureLabTier,
  PublicUser,
} from '../types';

type CatalogFeatureEntry = FeatureLabItem & {
  status: FeatureLabStatus;
  reviewNote?: string;
  updatedAt?: string;
  updatedBy?: string;
  bookmarked: boolean;
};

type LabSubTab = 'catalog' | 'compare' | 'requests' | 'roadmap' | 'deliverables';
type DeliverableSection =
  | 'categories'
  | 'dependencies'
  | 'integrations'
  | 'security'
  | 'migration'
  | 'testing'
  | 'deployment';

interface FeatureLabViewProps {
  currentUser: PublicUser;
  onOpenMobileNav?: () => void;
  embeddedInOwner?: boolean;
}

const ALL_STATUSES: FeatureLabStatus[] = [
  'IDEA',
  'PLANNED',
  'APPROVED',
  'IN DEVELOPMENT',
  'TESTING',
  'COMPLETED',
  'NOT CONFIGURED',
  'CANCELLED',
];

function statusAccentClass(status: FeatureLabStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10';
    case 'TESTING':
      return 'text-cyan-300 border-cyan-500/35 bg-cyan-500/10';
    case 'IN DEVELOPMENT':
      return 'text-indigo-300 border-indigo-500/35 bg-indigo-500/10';
    case 'APPROVED':
      return 'text-blue-300 border-blue-500/35 bg-blue-500/10';
    case 'PLANNED':
      return 'text-violet-300 border-violet-500/35 bg-violet-500/10';
    case 'NOT CONFIGURED':
      return 'text-amber-300 border-amber-500/35 bg-amber-500/10';
    case 'CANCELLED':
      return 'text-rose-300 border-rose-500/35 bg-rose-500/10';
    default:
      return 'text-zinc-300 border-white/15 bg-white/[0.04]';
  }
}

export function FeatureLabView({
  currentUser,
  onOpenMobileNav,
  embeddedInOwner = false,
}: FeatureLabViewProps) {
  const isOwner = Boolean(currentUser.isVerifiedOwner);

  const [tab, setTab] = useState<LabSubTab>('catalog');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const [tier, setTier] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [phaseFilter, setPhaseFilter] = useState(0);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Catalog Data
  const [items, setItems] = useState<CatalogFeatureEntry[]>([]);
  const [totalCatalog, setTotalCatalog] = useState(1200);
  const [totalMatched, setTotalMatched] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<
    Array<{ number: number; name: string; phase: number; total: number; completed: number }>
  >([]);

  // Inspect + Compare
  const [inspected, setInspected] = useState<CatalogFeatureEntry | null>(null);
  const [compareList, setCompareList] = useState<CatalogFeatureEntry[]>([]);
  const [ownerEditStatus, setOwnerEditStatus] = useState<FeatureLabStatus>('COMPLETED');
  const [ownerEditPct, setOwnerEditPct] = useState(100);
  const [ownerEditNote, setOwnerEditNote] = useState('');
  const [savingOwnerEdit, setSavingOwnerEdit] = useState(false);

  // Requests & Duplicate Detector
  const [requests, setRequests] = useState<FeatureLabRequestRecord[]>([]);
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState('Social Networking');
  const [reqDesc, setReqDesc] = useState('');
  const [reqHow, setReqHow] = useState('');
  const [reqDiff, setReqDiff] = useState<FeatureLabDifficulty>('Medium');
  const [reqTier, setReqTier] = useState<FeatureLabTier>('Free');
  const [dupMatches, setDupMatches] = useState<
    Array<{ id: string; source: string; name: string; category: string; status: string; similarityPct: number }>
  >([]);
  const [checkingDup, setCheckingDup] = useState(false);
  const [confirmNotDup, setConfirmNotDup] = useState(false);
  const [submittingReq, setSubmittingReq] = useState(false);

  // Roadmap, History & Deliverables
  const [history, setHistory] = useState<FeatureLabHistoryEntry[]>([]);
  const [deliverables, setDeliverables] = useState<Awaited<
    ReturnType<typeof ecosystemApi.getFeatureLabDeliverables>
  > | null>(null);
  const [delivSection, setDelivSection] = useState<DeliverableSection>('categories');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getFeatureLabCatalog({
        q: q.trim() || undefined,
        category,
        difficulty,
        tier,
        status: statusFilter,
        phase: phaseFilter || undefined,
        bookmarkedOnly,
        page,
        limit: 24,
      });
      setItems(res.items);
      setTotalCatalog(res.totalCatalog);
      setTotalMatched(res.totalMatched);
      setTotalPages(res.totalPages);
      setStatusCounts(res.statusCounts);
      setCategories(res.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load NEXORA Feature Lab catalog.');
    } finally {
      setLoading(false);
    }
  }, [q, category, difficulty, tier, statusFilter, phaseFilter, bookmarkedOnly, page]);

  const loadSupporting = useCallback(async () => {
    try {
      const [reqRes, histRes, delRes] = await Promise.all([
        ecosystemApi.getFeatureLabRequests(),
        ecosystemApi.getFeatureLabHistory(),
        ecosystemApi.getFeatureLabDeliverables(),
      ]);
      setRequests(reqRes.requests);
      setHistory(histRes.history);
      setDeliverables(delRes);
    } catch {
      // handled per tab
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    void loadSupporting();
  }, [loadSupporting]);

  useEffect(() => {
    if (inspected) {
      setOwnerEditStatus(inspected.status);
      setOwnerEditPct(inspected.progressPct);
      setOwnerEditNote(inspected.reviewNote || '');
    }
  }, [inspected]);

  const completedTotal = statusCounts.COMPLETED || 0;
  const activeDevTotal = (statusCounts['IN DEVELOPMENT'] || 0) + (statusCounts.TESTING || 0);
  const completionPctOverall = useMemo(
    () => (totalCatalog > 0 ? Math.round((completedTotal / totalCatalog) * 100) : 0),
    [completedTotal, totalCatalog]
  );

  async function handleToggleBookmark(entry: CatalogFeatureEntry) {
    try {
      const res = await ecosystemApi.toggleFeatureLabBookmark(entry.id);
      setItems((prev) =>
        prev.map((x) => (x.id === entry.id ? { ...x, bookmarked: res.bookmarked } : x))
      );
      if (inspected?.id === entry.id) {
        setInspected({ ...inspected, bookmarked: res.bookmarked });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle bookmark.');
    }
  }

  function handleToggleCompare(entry: CatalogFeatureEntry) {
    setCompareList((prev) => {
      if (prev.some((x) => x.id === entry.id)) {
        return prev.filter((x) => x.id !== entry.id);
      }
      if (prev.length >= 4) {
        setNotice('Compare queue supports up to 4 features side-by-side.');
        return prev;
      }
      return [...prev, entry];
    });
  }

  async function handleOwnerSaveFeature(e: FormEvent) {
    e.preventDefault();
    if (!inspected || !isOwner) return;
    setSavingOwnerEdit(true);
    setError(null);
    try {
      const res = await ecosystemApi.updateOwnerFeatureLabStatus(inspected.id, {
        status: ownerEditStatus,
        progressPct: ownerEditPct,
        reviewNote: ownerEditNote.trim() || undefined,
      });
      const updated = { ...inspected, ...res.feature };
      setInspected(updated);
      setNotice(`Updated ${inspected.id} (${inspected.name}) to ${ownerEditStatus}.`);
      await Promise.all([loadCatalog(), loadSupporting()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update feature status.');
    } finally {
      setSavingOwnerEdit(false);
    }
  }

  async function handleRunDuplicateCheck() {
    if (reqTitle.trim().length < 3 && reqDesc.trim().length < 5) {
      setDupMatches([]);
      return;
    }
    setCheckingDup(true);
    try {
      const res = await ecosystemApi.checkFeatureLabDuplicate(reqTitle, reqDesc);
      setDupMatches(res.matches);
    } catch {
      // ignore
    } finally {
      setCheckingDup(false);
    }
  }

  async function handleSubmitRequest(e: FormEvent) {
    e.preventDefault();
    setSubmittingReq(true);
    setError(null);
    try {
      const res = await ecosystemApi.submitFeatureLabRequest({
        title: reqTitle.trim(),
        category: reqCategory,
        description: reqDesc.trim(),
        howItWorks: reqHow.trim() || undefined,
        difficulty: reqDiff,
        tier: reqTier,
        confirmNotDuplicate: confirmNotDup,
      });
      setRequests((prev) => [res.request, ...prev]);
      setReqTitle('');
      setReqDesc('');
      setReqHow('');
      setDupMatches([]);
      setConfirmNotDup(false);
      setNotice(`Submitted feature idea "${res.request.title}" into NEXORA Feature Lab.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feature idea.');
    } finally {
      setSubmittingReq(false);
    }
  }

  return (
    <div className={`flex flex-col min-w-0 ${embeddedInOwner ? '' : 'flex-1 h-full overflow-hidden bg-[#1B1C21]'}`}>
      {!embeddedInOwner && (
        <header className="shrink-0 px-4 sm:px-6 py-3 border-b border-white/[0.07] bg-[#16171B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onOpenMobileNav && (
              <button
                type="button"
                onClick={onOpenMobileNav}
                aria-label="Open navigation"
                className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/5 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE] flex items-center justify-center text-white shrink-0">
              <FlaskConical className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-base sm:text-lg text-white truncate">
                NEXORA FEATURE LAB
              </h1>
              <p className="text-xs text-zinc-400 truncate">
                {totalCatalog.toLocaleString()} Unique Ecosystem Capabilities · 60 Categories · 10 Phases
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-[#111214] border border-white/[0.07] font-mono-tabular">
              <span className="text-emerald-300 font-semibold">{completedTotal} Shipped</span>
              <span className="text-zinc-500">·</span>
              <span className="text-cyan-300">{activeDevTotal} Active</span>
              <span className="text-zinc-500">·</span>
              <span className="text-zinc-300">{completionPctOverall}% Done</span>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadCatalog();
                void loadSupporting();
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#212329] border border-white/10 hover:border-cyan-400/40 text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </header>
      )}

      {/* Sub-Tabs */}
      <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#14151A] flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'catalog', label: `1,200+ Catalogue`, icon: Layers },
            { id: 'compare', label: `Compare (${compareList.length})`, icon: Columns },
            { id: 'requests', label: `Ideas & Duplicate Check (${requests.length})`, icon: Plus },
            { id: 'roadmap', label: `10-Phase Roadmap & History`, icon: History },
            { id: 'deliverables', label: `Architecture & Deliverables`, icon: FileCheck2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition ${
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

      {/* Feedback Banners */}
      {(error || notice) && (
        <div className="px-4 sm:px-6 pt-3 space-y-2 shrink-0">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-rose-300 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {notice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="text-emerald-300 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {tab === 'catalog' && (
          <>
            {/* Search & Multi-Filters */}
            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.07] space-y-3">
              <div className="flex flex-col lg:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search 1,200+ features by ID (NXF-0001), name, category, or how it works..."
                    className="w-full min-h-[40px] pl-10 pr-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white placeholder-zinc-500 focus:border-cyan-400/60 focus:outline-none"
                  />
                </div>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white lg:w-72"
                >
                  <option value="ALL">All 60 Categories ({totalCatalog})</option>
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.number}. {c.name} ({c.completed}/{c.total})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                >
                  <option value="ALL">All Statuses</option>
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st} ({statusCounts[st] || 0})
                    </option>
                  ))}
                </select>
                <select
                  value={difficulty}
                  onChange={(e) => {
                    setDifficulty(e.target.value);
                    setPage(1);
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                >
                  <option value="ALL">All Difficulties</option>
                  {(['Easy', 'Medium', 'Hard', 'Advanced'] as const).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={tier}
                  onChange={(e) => {
                    setTier(e.target.value);
                    setPage(1);
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                >
                  <option value="ALL">Free & Premium</option>
                  <option value="Free">Free Tier</option>
                  <option value="Premium">Premium / Nitro</option>
                </select>
                <select
                  value={phaseFilter}
                  onChange={(e) => {
                    setPhaseFilter(Number(e.target.value));
                    setPage(1);
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                >
                  <option value={0}>All 10 Phases</option>
                  {Array.from({ length: 10 }, (_, idx) => idx + 1).map((p) => (
                    <option key={p} value={p}>
                      Phase {p}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setBookmarkedOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                    bookmarkedOnly
                      ? 'bg-[#6D5DF6]/20 border-[#6D5DF6] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Bookmarked</span>
                </button>
              </div>
            </div>

            {/* Match Counter & Pagination Top */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>
                Showing <strong className="text-white font-mono-tabular">{items.length}</strong> of{' '}
                <strong className="text-white font-mono-tabular">{totalMatched.toLocaleString()}</strong> matching features
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#16171B] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-mono-tabular text-zinc-300">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#16171B] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Catalogue Cards */}
            {loading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                <span>Indexing NEXORA Feature Lab catalogue...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center space-y-2">
                <p className="text-sm font-semibold text-white">No matching features</p>
                <p className="text-xs text-zinc-400">
                  Reset your category or status filter, or propose a new idea inside the Ideas tab.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {items.map((item) => {
                  const inCompare = compareList.some((x) => x.id === item.id);
                  return (
                    <article
                      key={item.id}
                      className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.07] hover:border-cyan-400/35 flex flex-col justify-between gap-3 transition"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-zinc-400">
                              <span className="text-cyan-300 font-semibold">{item.id}</span>
                              <span>·</span>
                              <span className="truncate">Phase {item.phase}</span>
                              <span>·</span>
                              <span>P{item.priority}</span>
                            </div>
                            <h3 className="mt-0.5 font-display font-bold text-sm text-white leading-snug">
                              {item.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleToggleBookmark(item)}
                            aria-label="Toggle bookmark"
                            className={`p-1.5 rounded-lg border cursor-pointer shrink-0 ${
                              item.bookmarked
                                ? 'bg-[#6D5DF6]/20 border-[#6D5DF6] text-[#A59BFF]'
                                : 'bg-[#111214] border-white/10 text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-[11px] text-violet-300 font-medium truncate">
                          {item.categoryNumber}. {item.category}
                        </div>

                        <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">
                          {item.shortDescription}
                        </p>
                      </div>

                      <div className="space-y-2.5 pt-2 border-t border-white/[0.05]">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`px-2 py-0.5 rounded-md border font-semibold ${statusAccentClass(item.status)}`}>
                            {item.status}
                          </span>
                          <span className="text-zinc-400 font-mono-tabular">
                            {item.difficulty} · {item.tier} · {item.progressPct}%
                          </span>
                        </div>

                        <div className="h-1.5 w-full rounded-full bg-[#111214] overflow-hidden">
                          <div
                            style={{ width: `${item.progressPct}%` }}
                            className="h-full bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE]"
                          />
                        </div>

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setInspected(item)}
                            className="flex-1 min-h-[34px] px-3 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <span>Inspect</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleCompare(item)}
                            className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                              inCompare
                                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                                : 'bg-[#111214] border-white/10 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {inCompare ? 'Added' : 'Compare'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Compare Tab */}
        {tab === 'compare' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-white">
                  Side-by-Side Feature Comparison ({compareList.length}/4)
                </h2>
                <p className="text-xs text-zinc-400">
                  Add features from the Catalogue tab to compare architecture, dependencies, and status cleanly.
                </p>
              </div>
              {compareList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCompareList([])}
                  className="min-h-[34px] px-3 rounded-lg bg-[#16171B] border border-white/10 text-xs text-zinc-300 hover:text-white cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {compareList.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center space-y-2">
                <Columns className="w-8 h-8 text-cyan-400 mx-auto" />
                <p className="text-sm font-semibold text-white">No Features Queued for Comparison</p>
                <p className="text-xs text-zinc-400">
                  Click "Compare" on any card inside the 1,200+ Catalogue tab to inspect specifications side-by-side.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl bg-[#16171B] border border-white/[0.07]">
                <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-white/[0.07] bg-[#121318]">
                      <th className="p-3.5 text-zinc-400 w-44">Specification</th>
                      {compareList.map((f) => (
                        <th key={f.id} className="p-3.5 text-white align-top">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-mono-tabular text-cyan-300">{f.id}</div>
                              <div className="font-display font-bold text-sm">{f.name}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleCompare(f)}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {[
                      { label: 'Category', render: (f: CatalogFeatureEntry) => `${f.categoryNumber}. ${f.category}` },
                      { label: 'Status & Progress', render: (f: CatalogFeatureEntry) => `${f.status} (${f.progressPct}%)` },
                      { label: 'Phase & Priority', render: (f: CatalogFeatureEntry) => `Phase ${f.phase} · Priority ${f.priority}/10` },
                      { label: 'Difficulty & Tier', render: (f: CatalogFeatureEntry) => `${f.difficulty} · ${f.tier}` },
                      { label: 'Backend Services', render: (f: CatalogFeatureEntry) => f.backendServices.join(', ') },
                      { label: 'Database Reqs', render: (f: CatalogFeatureEntry) => f.databaseRequirements.join(', ') },
                      { label: 'Dependencies', render: (f: CatalogFeatureEntry) => f.dependencies.join(', ') },
                      { label: 'External APIs', render: (f: CatalogFeatureEntry) => f.externalApis.join(', ') },
                      { label: 'User Benefit', render: (f: CatalogFeatureEntry) => f.userBenefit },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="p-3.5 font-semibold text-zinc-400 align-top">{row.label}</td>
                        {compareList.map((f) => (
                          <td key={f.id} className="p-3.5 text-zinc-200 align-top">
                            {row.render(f)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Submit Idea & Duplicate Check Tab */}
        {tab === 'requests' && (
          <div className="grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-5">
            <form
              onSubmit={handleSubmitRequest}
              className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.07] space-y-3.5 h-fit"
            >
              <div>
                <h2 className="font-display font-bold text-base text-white">Propose a Feature Idea</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Automatically checks similarity across all 1,200+ existing features and community proposals.
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Feature Name</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={100}
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  onBlur={() => void handleRunDuplicateCheck()}
                  placeholder="e.g. Voice Room Live Whiteboard"
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Category</label>
                <select
                  value={reqCategory}
                  onChange={(e) => setReqCategory(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                >
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.number}. {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">Short Description</label>
                <textarea
                  required
                  minLength={10}
                  maxLength={500}
                  rows={3}
                  value={reqDesc}
                  onChange={(e) => setReqDesc(e.target.value)}
                  onBlur={() => void handleRunDuplicateCheck()}
                  placeholder="Describe the purpose and user benefit..."
                  className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-300">How It Works (Optional)</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={reqHow}
                  onChange={(e) => setReqHow(e.target.value)}
                  placeholder="Architecture, UI trigger, or database storage notes..."
                  className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={reqDiff}
                  onChange={(e) => setReqDiff(e.target.value as FeatureLabDifficulty)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                >
                  {(['Easy', 'Medium', 'Hard', 'Advanced'] as const).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={reqTier}
                  onChange={(e) => setReqTier(e.target.value as FeatureLabTier)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-xs text-white"
                >
                  <option value="Free">Free Tier</option>
                  <option value="Premium">Premium Tier</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => void handleRunDuplicateCheck()}
                disabled={checkingDup}
                className="w-full min-h-[36px] px-3 rounded-xl bg-[#212329] border border-white/10 text-xs font-medium text-cyan-300 hover:border-cyan-400/50 cursor-pointer"
              >
                {checkingDup ? 'Scanning 1,200+ Ideas...' : 'Run Live Duplicate Detector'}
              </button>

              {dupMatches.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Similar Features Found ({dupMatches.length})</span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {dupMatches.map((m) => (
                      <div key={m.id} className="p-2 rounded-lg bg-[#111214] border border-white/5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">{m.name}</div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {m.id} · {m.category}
                          </div>
                        </div>
                        <span className="font-mono-tabular font-bold text-amber-300 shrink-0">
                          {m.similarityPct}% match
                        </span>
                      </div>
                    ))}
                  </div>
                  {dupMatches.some((m) => m.similarityPct >= 80) && (
                    <label className="flex items-center gap-2 text-[11px] text-amber-100 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={confirmNotDup}
                        onChange={(e) => setConfirmNotDup(e.target.checked)}
                      />
                      <span>I reviewed the match and confirm my proposal adds a distinct workflow.</span>
                    </label>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingReq}
                className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingReq ? 'Submitting...' : 'Submit Feature Idea'}
              </button>
            </form>

            {/* Community Feature Requests */}
            <div className="space-y-3">
              <h2 className="font-display font-bold text-base text-white">
                Community Feature Proposals ({requests.length})
              </h2>
              {requests.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
                  No custom proposals submitted yet. Propose the first new capability on the left.
                </div>
              ) : (
                requests.map((r) => {
                  const hasUpvoted = r.upvoteUserIds.includes(currentUser.id);
                  return (
                    <div
                      key={r.id}
                      className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.07] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-violet-300 font-medium">{r.category}</div>
                          <h3 className="font-display font-bold text-sm text-white">{r.title}</h3>
                          <p className="text-[11px] text-zinc-400">
                            Proposed by @{r.authorUsername} · {r.difficulty} · {r.tier}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusAccentClass(r.status)}`}>
                            {r.status}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await ecosystemApi.upvoteFeatureLabRequest(r.id);
                              setRequests((prev) => prev.map((x) => (x.id === r.id ? res.request : x)));
                            }}
                            className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-mono-tabular flex items-center gap-1 cursor-pointer ${
                              hasUpvoted
                                ? 'bg-[#6D5DF6]/20 border-[#6D5DF6] text-white'
                                : 'bg-[#111214] border-white/10 text-zinc-300'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{r.upvoteUserIds.length}</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-300">{r.description}</p>
                      {r.reviewNote && (
                        <div className="p-2.5 rounded-lg bg-[#111214] border border-white/5 text-[11px] text-cyan-200">
                          Owner Review: {r.reviewNote}
                        </div>
                      )}
                      {isOwner && (
                        <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-zinc-400">Owner Decision:</span>
                          {(['APPROVED', 'PLANNED', 'IN DEVELOPMENT', 'COMPLETED', 'CANCELLED'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={async () => {
                                const res = await ecosystemApi.reviewOwnerFeatureLabRequest(r.id, { status: st });
                                setRequests((prev) => prev.map((x) => (x.id === r.id ? res.request : x)));
                                setNotice(`Set "${r.title}" -> ${st}`);
                                void loadSupporting();
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                                r.status === st
                                  ? 'bg-[#6D5DF6] border-[#6D5DF6] text-white'
                                  : 'bg-[#111214] border-white/10 text-zinc-300 hover:text-white'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 10-Phase Roadmap & History */}
        {tab === 'roadmap' && (
          <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_1fr] gap-5">
            <div className="space-y-3">
              <h2 className="font-display font-bold text-base text-white">10-Phase Ecosystem Implementation Roadmap</h2>
              {(deliverables?.roadmapPhases || []).map((ph) => (
                <div key={ph.phase} className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-white">{ph.title}</h3>
                    <span className="font-mono-tabular text-xs text-cyan-300 font-semibold">
                      {ph.completedFeatures}/{ph.totalFeatures} Shipped ({ph.avgProgressPct}%)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{ph.focus}</p>
                  <div className="h-2 w-full rounded-full bg-[#111214] overflow-hidden">
                    <div
                      style={{ width: `${ph.avgProgressPct}%` }}
                      className="h-full bg-gradient-to-r from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE]"
                    />
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono-tabular">
                    Key Modules: {ph.keyModules.join(' · ')}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h2 className="font-display font-bold text-base text-white">Feature Version & Audit History</h2>
              <div className="space-y-2.5">
                {history.map((h) => (
                  <div key={h.id} className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.07] space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white truncate">{h.featureName}</span>
                      <span className="font-mono-tabular text-[11px] text-cyan-300 shrink-0">{h.versionTag}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {h.featureId} · {h.fromStatus} → <strong className="text-emerald-300">{h.toStatus}</strong> ({h.progressPct}%)
                    </div>
                    <p className="text-zinc-300">{h.note}</p>
                    <div className="text-[11px] text-zinc-500 font-mono-tabular">
                      {h.actorUsername} · {new Date(h.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Architecture & Deliverables */}
        {tab === 'deliverables' && deliverables && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'categories', label: `60 Categories (${deliverables.totalFeatures})` },
                  { id: 'dependencies', label: 'Dependency Map' },
                  { id: 'integrations', label: 'Free vs Paid Integrations' },
                  { id: 'security', label: 'Security Checklist' },
                  { id: 'migration', label: 'DB Migration Plan' },
                  { id: 'testing', label: 'Testing Report' },
                  { id: 'deployment', label: 'Deployment Guide' },
                ] as const
              ).map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setDelivSection(sec.id)}
                  className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                    delivSection === sec.id
                      ? 'bg-[#6D5DF6] border-[#6D5DF6] text-white'
                      : 'bg-[#16171B] border-white/10 text-zinc-300 hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {delivSection === 'categories' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {categories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setCategory(cat.name);
                      setPage(1);
                      setTab('catalog');
                    }}
                    className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.07] hover:border-cyan-400/40 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-tabular text-cyan-300">Cat #{cat.number}</span>
                      <span className="font-mono-tabular text-zinc-400">
                        {cat.completed}/{cat.total} · Phase {cat.phase}
                      </span>
                    </div>
                    <div className="font-display font-bold text-sm text-white">{cat.name}</div>
                  </button>
                ))}
              </div>
            )}

            {delivSection === 'dependencies' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {deliverables.dependencyMap.map((dep) => (
                  <div key={dep.module} className="p-4 rounded-xl bg-[#16171B] border border-white/[0.07] space-y-2 text-xs">
                    <div className="font-display font-bold text-sm text-white flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-cyan-300" />
                      <span>{dep.module}</span>
                    </div>
                    <div className="text-zinc-400">
                      <strong className="text-zinc-200">Depends On:</strong> {dep.dependsOn.join(', ')}
                    </div>
                    <div className="text-emerald-300">
                      <strong>Unlocks:</strong> {dep.unlocks.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {delivSection === 'integrations' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {deliverables.integrations.map((intg) => (
                  <div key={intg.name} className="p-4 rounded-xl bg-[#16171B] border border-white/[0.07] space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-sm text-white">{intg.name}</div>
                        <div className="text-[11px] text-violet-300">{intg.category}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono-tabular font-semibold ${
                          intg.runtimeStatus.includes('NOT CONFIGURED')
                            ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
                            : 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                        }`}
                      >
                        {intg.runtimeStatus}
                      </span>
                    </div>
                    <div className="text-cyan-300 font-medium">{intg.pricing}</div>
                    <p className="text-zinc-300">{intg.purpose}</p>
                    <div className="text-[11px] text-zinc-400">
                      <strong>Fallback / Behavior:</strong> {intg.whenMissing}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(delivSection === 'security' ||
              delivSection === 'migration' ||
              delivSection === 'testing' ||
              delivSection === 'deployment') && (
              <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.07] space-y-2.5 text-xs">
                {(delivSection === 'security'
                  ? deliverables.securityChecklist
                  : delivSection === 'migration'
                    ? deliverables.dbMigrationPlan
                    : delivSection === 'testing'
                      ? deliverables.testingReport
                      : deliverables.deploymentGuide
                ).map((line, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[#111214] border border-white/[0.05] flex items-start gap-2.5 text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Feature Inspection Modal / Drawer */}
      {inspected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#14161D] border border-white/15 p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono-tabular text-cyan-300">
                  <span>{inspected.id}</span>
                  <span>·</span>
                  <span>{inspected.versionTag}</span>
                  <span>·</span>
                  <span>Phase {inspected.phase}</span>
                </div>
                <h2 className="mt-1 font-display font-bold text-lg text-white">{inspected.name}</h2>
                <p className="text-xs text-violet-300">
                  Category {inspected.categoryNumber}: {inspected.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspected(null)}
                className="p-2 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#111214] border border-white/[0.06]">
                <div className="text-zinc-400">Status</div>
                <div className="font-semibold text-white mt-0.5">{inspected.status}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#111214] border border-white/[0.06]">
                <div className="text-zinc-400">Progress</div>
                <div className="font-mono-tabular font-semibold text-cyan-300 mt-0.5">{inspected.progressPct}%</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#111214] border border-white/[0.06]">
                <div className="text-zinc-400">Difficulty</div>
                <div className="font-semibold text-white mt-0.5">{inspected.difficulty}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#111214] border border-white/[0.06]">
                <div className="text-zinc-400">Tier / Priority</div>
                <div className="font-semibold text-white mt-0.5">
                  {inspected.tier} · P{inspected.priority}
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Overview & User Benefit</span>
                </div>
                <p className="text-zinc-300">{inspected.shortDescription}</p>
                <p className="text-emerald-300 pt-1">Benefit: {inspected.userBenefit}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-violet-300" />
                  <span>How It Works</span>
                </div>
                <p className="text-zinc-300">{inspected.howItWorks}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-blue-300" />
                    <span>Backend Services</span>
                  </div>
                  <p className="text-zinc-300">{inspected.backendServices.join(', ')}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Database Requirements</span>
                  </div>
                  <p className="text-zinc-300">{inspected.databaseRequirements.join(', ')}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1">
                  <div className="font-semibold text-white">Dependencies</div>
                  <p className="text-zinc-300">{inspected.dependencies.join(', ')}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1">
                  <div className="font-semibold text-white">External APIs / Config</div>
                  <p className="text-zinc-300">{inspected.externalApis.join(', ')}</p>
                </div>
              </div>
            </div>

            {isOwner && (
              <form
                onSubmit={handleOwnerSaveFeature}
                className="p-4 rounded-xl bg-[#1B1D27] border border-[#6D5DF6]/40 space-y-3 text-xs"
              >
                <div className="font-display font-bold text-sm text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#22D3EE]" />
                  <span>Owner Governance Control</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-zinc-400 block mb-1">Feature Status</label>
                    <select
                      value={ownerEditStatus}
                      onChange={(e) => setOwnerEditStatus(e.target.value as FeatureLabStatus)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#111214] border border-white/10 text-white"
                    >
                      {ALL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1">Progress % ({ownerEditPct}%)</label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={ownerEditPct}
                      onChange={(e) => setOwnerEditPct(Number(e.target.value))}
                      className="w-full mt-2 accent-[#22D3EE]"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={ownerEditNote}
                  onChange={(e) => setOwnerEditNote(e.target.value)}
                  placeholder="Optional Owner review / release note..."
                  className="w-full min-h-[36px] px-3 rounded-lg bg-[#111214] border border-white/10 text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingOwnerEdit}
                    className="min-h-[36px] px-4 rounded-lg bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingOwnerEdit ? 'Saving...' : 'Save Feature Status'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
