import { useEffect, useState } from 'react';
import { Check, Compass, Lock, Search, ShieldCheck, Users, Zap } from 'lucide-react';
import { api } from '../lib/api';
import type { ServerCategory } from '../types';

interface DiscoverServersViewProps {
  onJoinedServer: (serverId: string) => Promise<void> | void;
  onOpenServer: (serverId: string) => void;
}

const CATEGORIES: Array<'All' | ServerCategory> = [
  'All',
  'Gaming',
  'Education',
  'Technology',
  'Art & Design',
  'Community',
];

export function DiscoverServersView({ onJoinedServer, onOpenServer }: DiscoverServersViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ServerCategory>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [servers, setServers] = useState<
    Array<{
      id: string;
      name: string;
      iconUrl: string | null;
      bannerUrl: string | null;
      iconColor: string;
      slug: string | null;
      category: ServerCategory;
      description: string;
      ownerId: string;
      ownerUsername: string;
      memberCount: number;
      boostCount: number;
      boostLevel: number;
      verifiedBadge: boolean;
      requireRulesAcceptance: boolean;
      rulesCount: number;
      alreadyMember: boolean;
    }>
  >([]);

  async function loadDiscovery(qVal = query, catVal = category) {
    setLoading(true);
    setError(null);
    try {
      const res = await api.discoverServers({ q: qVal, category: catVal });
      setServers(res.servers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load public communities.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDiscovery('', 'All');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleJoin(serverId: string) {
    setJoiningId(serverId);
    setError(null);
    try {
      await api.joinPublicServer(serverId);
      await onJoinedServer(serverId);
      setServers((prev) => prev.map((s) => (s.id === serverId ? { ...s, alreadyMember: true, memberCount: s.memberCount + 1 } : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join server.');
    } finally {
      setJoiningId(null);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#16171B] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="rounded-2xl bg-gradient-to-r from-[#1D1836] via-[#171E36] to-[#132533] border border-white/10 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#22D3EE]">
              <Compass className="w-4 h-4" />
              <span>NEXORA Public Communities</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white">Discover Public Servers</h2>
            <p className="text-sm text-zinc-300 max-w-2xl">
              Explore active public communities verified on NEXORA CHAT. Private servers never appear in public discovery and require an explicit invite link.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-300 shrink-0">
            <Lock className="w-4 h-4 text-[#22D3EE]" />
            <span>Private servers strictly invite-only</span>
          </div>
        </div>

        {/* Search & Category Tabs */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                const v = e.target.value;
                setQuery(v);
                void loadDiscovery(v, category);
              }}
              placeholder="Search public servers by name or topic..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#1E2026] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22D3EE]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  void loadDiscovery(query, cat);
                }}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-[#6D5DF6] text-white'
                    : 'bg-[#1E2026] text-zinc-300 hover:bg-[#272A33] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-52 rounded-2xl bg-[#1B1C22] border border-white/5" />
            ))}
          </div>
        ) : servers.length === 0 ? (
          <div className="rounded-2xl bg-[#1B1C22] border border-white/10 p-10 text-center space-y-2">
            <Compass className="w-8 h-8 text-zinc-500 mx-auto" />
            <div className="text-sm font-semibold text-white">No public servers matched</div>
            <p className="text-xs text-zinc-400">
              Try clearing your search filter or create a new public community from the sidebar.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {servers.map((srv) => (
              <div
                key={srv.id}
                className="rounded-2xl bg-[#1B1C22] border border-white/10 overflow-hidden flex flex-col"
              >
                <div
                  className="h-24 relative bg-cover bg-center"
                  style={{
                    backgroundColor: srv.iconColor || '#6D5DF6',
                    backgroundImage: srv.bannerUrl ? `url(${srv.bannerUrl})` : undefined,
                  }}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B1C22] via-black/25 to-transparent" />
                </div>
                <div className="px-4 pb-4 -mt-7 relative flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-end justify-between gap-2 mb-2.5">
                      <div
                        className="w-14 h-14 rounded-2xl border-4 border-[#1B1C22] flex items-center justify-center font-display font-bold text-lg text-white overflow-hidden shrink-0"
                        style={{ backgroundColor: srv.iconColor || '#6D5DF6' }}
                      >
                        {srv.iconUrl ? (
                          <img src={srv.iconUrl} alt={srv.name} className="w-full h-full object-cover" />
                        ) : (
                          srv.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                        <span>{srv.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{srv.memberCount} members</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display font-bold text-base text-white truncate">{srv.name}</h3>
                      {srv.verifiedBadge && <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0" />}
                    </div>

                    <p className="text-xs text-zinc-400 mt-1 line-clamp-2 min-h-[32px]">
                      {srv.description || 'Active public community on NEXORA CHAT.'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 min-w-0">
                      <Users className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      <span className="truncate">Owner: {srv.ownerUsername}</span>
                      {srv.boostLevel > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#22D3EE] flex items-center gap-0.5 tabular-nums">
                            <Zap className="w-3 h-3" />L{srv.boostLevel}
                          </span>
                        </>
                      )}
                    </div>

                    {srv.alreadyMember ? (
                      <button
                        type="button"
                        onClick={() => onOpenServer(srv.id)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Open</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={joiningId === srv.id}
                        onClick={() => void handleJoin(srv.id)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {joiningId === srv.id ? 'Joining...' : 'Join Server'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
