import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Compass,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Menu,
  Orbit,
  Plus,
  Search,
  Settings2,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  PLANET_ICONS,
  PLANET_ORBIT_STYLES,
  PLANET_THEMES,
} from '../shared/cardCatalog';
import { CityAvatarWorldPanel } from './CityAvatarWorldPanel';
import type {
  ChannelRecord,
  PlanetOrbitStyle,
  PublicUser,
  ServerRecord,
  ServerVisibility,
  UniversePlanetSummary,
} from '../types';

interface UniverseViewProps {
  currentUser: PublicUser;
  users: PublicUser[];
  onOpenMobileNav: () => void;
  onEnteredServer: (server: ServerRecord, channels?: ChannelRecord[]) => void;
  onRefreshWorkspace: () => Promise<void>;
}

const STARFIELD_POINTS = Array.from({ length: 44 }, (_, i) => ({
  id: i,
  left: ((i * 73 + 19) % 97) + 1,
  top: ((i * 41 + 11) % 95) + 2,
  size: (i % 3) + 1,
  opacity: 0.22 + (i % 5) * 0.14,
}));

function getPlanetPosition(index: number, total: number): { xPct: number; yPct: number } {
  if (total === 1) return { xPct: 50, yPct: 48 };
  const ring = Math.floor(index / 6);
  const posInRing = index % 6;
  const countInRing = Math.min(6, total - ring * 6);
  const angle = (posInRing / Math.max(1, countInRing)) * Math.PI * 2 - Math.PI / 2 + ring * 0.45;
  const radiusX = Math.min(37, 21 + ring * 13);
  const radiusY = Math.min(35, 19 + ring * 12);
  return {
    xPct: Math.max(12, Math.min(88, 50 + Math.cos(angle) * radiusX)),
    yPct: Math.max(16, Math.min(84, 50 + Math.sin(angle) * radiusY)),
  };
}

export function UniverseView({
  currentUser,
  users,
  onOpenMobileNav,
  onEnteredServer,
  onRefreshWorkspace,
}: UniverseViewProps) {
  const [planets, setPlanets] = useState<UniversePlanetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<'all' | 'joined' | 'public'>('all');
  const [worldMode, setWorldMode] = useState<'galaxy' | 'city' | 'avatar'>('galaxy');
  const [viewMode, setViewMode] = useState<'galaxy' | 'grid'>('galaxy');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlanetId, setSelectedPlanetId] = useState<string | null>(null);

  // Invite join modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joiningPlanetId, setJoiningPlanetId] = useState<string | null>(null);
  const [planetInviteInput, setPlanetInviteInput] = useState('');

  // Create planet modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVisibility, setNewVisibility] = useState<ServerVisibility>('public');
  const [newTheme, setNewTheme] = useState(PLANET_THEMES[0].id);
  const [newIcon, setNewIcon] = useState(PLANET_ICONS[0]);
  const [newOrbitStyle, setNewOrbitStyle] = useState<PlanetOrbitStyle>('ringed');
  const [creating, setCreating] = useState(false);

  // Customize planet modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVisibility, setEditVisibility] = useState<ServerVisibility>('public');
  const [editTheme, setEditTheme] = useState(PLANET_THEMES[0].id);
  const [editIcon, setEditIcon] = useState(PLANET_ICONS[0]);
  const [editOrbitStyle, setEditOrbitStyle] = useState<PlanetOrbitStyle>('ringed');
  const [editModIds, setEditModIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadPlanets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getUniversePlanets();
      setPlanets(res.planets);
      setSelectedPlanetId((prev) =>
        prev && res.planets.some((p) => p.server.id === prev)
          ? prev
          : res.planets[0]?.server.id || null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load NEXORA Universe.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlanets();
  }, [loadPlanets]);

  const filteredPlanets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return planets.filter((p) => {
      if (filterTab === 'joined' && !p.isMember) return false;
      if (filterTab === 'public' && p.server.visibility !== 'public') return false;
      if (q) {
        const hay = `${p.server.name} ${p.server.description || ''} ${p.ownerUsername}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [planets, filterTab, searchQuery]);

  const selectedPlanet = useMemo(
    () => planets.find((p) => p.server.id === selectedPlanetId) || null,
    [planets, selectedPlanetId]
  );

  const openCustomizer = (p: UniversePlanetSummary) => {
    setEditName(p.server.name);
    setEditDesc(p.server.description || '');
    setEditVisibility(p.server.visibility);
    setEditTheme(p.planetTheme);
    setEditIcon(p.planetIcon);
    setEditOrbitStyle(p.planetOrbitStyle);
    setEditModIds(p.planetModeratorIds || []);
    setEditOpen(true);
  };

  const handleEnterOrJoinPlanet = async (p: UniversePlanetSummary, code?: string) => {
    setError(null);
    if (p.isMember) {
      onEnteredServer(p.server);
      return;
    }
    setJoiningPlanetId(p.server.id);
    try {
      const res = await api.joinUniversePlanet(p.server.id, code);
      await onRefreshWorkspace();
      await loadPlanets();
      onEnteredServer(res.server, res.channels);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enter planet.');
    } finally {
      setJoiningPlanetId(null);
    }
  };

  const handleJoinByInviteCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    setError(null);
    setJoiningPlanetId('by-code');
    try {
      const res = await api.joinUniverseByCode(inviteCodeInput.trim());
      setInviteCodeInput('');
      setInviteModalOpen(false);
      await onRefreshWorkspace();
      await loadPlanets();
      onEnteredServer(res.server, res.channels);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid invitation code.');
    } finally {
      setJoiningPlanetId(null);
    }
  };

  const handleCreatePlanet = async (e: FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) {
      setError('Planet name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const res = await api.createUniversePlanet({
        name: newName.trim(),
        description: newDesc.trim(),
        visibility: newVisibility,
        planetTheme: newTheme,
        planetIcon: newIcon,
        planetOrbitStyle: newOrbitStyle,
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setStatusNotice(`Launched planet "${res.server.name}" into orbit.`);
      await onRefreshWorkspace();
      await loadPlanets();
      setSelectedPlanetId(res.server.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch planet.');
    } finally {
      setCreating(false);
    }
  };

  const handleSavePlanetCustomization = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPlanet) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await api.updateUniversePlanet(selectedPlanet.server.id, {
        name: editName.trim(),
        description: editDesc.trim(),
        visibility: selectedPlanet.isOwner ? editVisibility : undefined,
        planetTheme: editTheme,
        planetIcon: editIcon,
        planetOrbitStyle: editOrbitStyle,
        planetModeratorIds: selectedPlanet.isOwner ? editModIds : undefined,
      });
      setPlanets((prev) =>
        prev.map((p) => (p.server.id === selectedPlanet.server.id ? res.planet : p))
      );
      setEditOpen(false);
      setStatusNotice(`Updated ${res.planet.server.name} orbital settings.`);
      await onRefreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save planet settings.');
    } finally {
      setSavingEdit(false);
    }
  };

  const getTheme = (themeId: string) =>
    PLANET_THEMES.find((t) => t.id === themeId) || PLANET_THEMES[0];

  const eligibleModerators = useMemo(() => {
    if (!selectedPlanet) return [];
    const memberSet = new Set(selectedPlanet.server.memberIds);
    return users.filter(
      (u) => memberSet.has(u.id) && u.id !== selectedPlanet.server.ownerId
    );
  }, [selectedPlanet, users]);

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
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE] text-white shadow-lg shadow-indigo-500/25">
            <Orbit className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
              NEXORA Universe
            </h1>
            <p className="text-xs text-zinc-400">
              {planets.length} active worlds · {planets.filter((p) => p.isMember).length} joined
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-white/10 bg-[#121521] p-1">
            {(
              [
                { id: 'galaxy', label: 'Galaxy View' },
                { id: 'city', label: 'NEXORA City' },
                { id: 'avatar', label: 'Avatar World' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setWorldMode(m.id)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                  worldMode === m.id
                    ? 'bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          {worldMode === 'galaxy' && (
            <>
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === 'galaxy' ? 'grid' : 'galaxy'))}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141724] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-cyan-400/40"
              >
                {viewMode === 'galaxy' ? <Layers className="h-4 w-4 text-cyan-300" /> : <Compass className="h-4 w-4 text-violet-300" />}
                <span>{viewMode === 'galaxy' ? 'Atlas Grid' : 'Galaxy Orbit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141724] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-violet-400/40"
              >
                <KeyRound className="h-4 w-4 text-violet-300" />
                <span>Private Invite</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                <span>Launch Planet</span>
              </button>
            </>
          )}
        </div>
      </header>

      {worldMode !== 'galaxy' ? (
        <CityAvatarWorldPanel mode={worldMode} currentUser={currentUser} />
      ) : (
        <>
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#090B12] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#121521] p-1">
          {(
            [
              { id: 'all', label: 'All Planets' },
              { id: 'joined', label: 'Joined' },
              { id: 'public', label: 'Public Worlds' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition ${
                filterTab === tab.id
                  ? 'bg-gradient-to-r from-[#6D5DF6]/90 to-[#3B82F6]/90 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search community planets..."
            className="w-full rounded-xl border border-white/10 bg-[#121521] py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 sm:mx-6">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="p-1 text-rose-300 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {statusNotice && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200 sm:mx-6">
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice(null)} className="p-1 text-cyan-300 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Area */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_360px]">
        {/* Interactive Galaxy / Atlas Area */}
        <div className="relative min-h-[380px] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          {loading ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
              <span className="text-xs">Scanning NEXORA sectors...</span>
            </div>
          ) : filteredPlanets.length === 0 ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.08] bg-[#0D101B] p-8 text-center">
              <Orbit className="h-10 w-10 text-violet-400" />
              <h3 className="text-sm font-semibold text-white">No Planets Found</h3>
              <p className="max-w-sm text-xs text-zinc-400">
                Launch a new community planet or join a private space using an invitation code.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-1 rounded-xl bg-[#6D5DF6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5E4EE6]"
              >
                Launch First Planet
              </button>
            </div>
          ) : viewMode === 'galaxy' ? (
            <div className="relative h-full min-h-[460px] w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[radial-gradient(circle_at_50%_45%,rgba(109,93,246,0.16),rgba(10,13,22,0.98)_70%)]">
              {/* Cosmic Starfield */}
              {STARFIELD_POINTS.map((st) => (
                <span
                  key={st.id}
                  style={{
                    left: `${st.left}%`,
                    top: `${st.top}%`,
                    width: `${st.size}px`,
                    height: `${st.size}px`,
                    opacity: st.opacity,
                  }}
                  className="pointer-events-none absolute rounded-full bg-white"
                />
              ))}

              {/* Subtle Orbital Reference Rings */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/[0.07] sm:h-[280px] sm:w-[280px]" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-[370px] w-[370px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.05] sm:h-[460px] sm:w-[460px]" />

              {/* Center NEXORA Core Beacon */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-cyan-400/40 bg-gradient-to-br from-[#6D5DF6]/40 to-[#22D3EE]/30 shadow-[0_0_32px_rgba(34,211,238,0.28)]">
                <Sparkles className="h-5 w-5 text-cyan-200" />
              </div>

              {/* Planet Nodes */}
              {filteredPlanets.map((p, idx) => {
                const pos = getPlanetPosition(idx, filteredPlanets.length);
                const theme = getTheme(p.planetTheme);
                const isSelected = selectedPlanetId === p.server.id;
                const diameter = Math.min(82, 54 + Math.min(28, p.memberCount * 2));
                return (
                  <button
                    key={p.server.id}
                    type="button"
                    onClick={() => setSelectedPlanetId(p.server.id)}
                    style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                  >
                    <div className="relative flex flex-col items-center">
                      {/* Orbit Ring / Style */}
                      {p.planetOrbitStyle === 'ringed' && (
                        <div
                          style={{
                            width: `${diameter + 26}px`,
                            height: `${Math.round((diameter + 26) * 0.36)}px`,
                            borderColor: theme.ringColor,
                          }}
                          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -rotate-12 rounded-full border-2"
                        />
                      )}
                      {p.planetOrbitStyle === 'nebula' && (
                        <div
                          style={{
                            width: `${diameter + 20}px`,
                            height: `${diameter + 20}px`,
                            boxShadow: `0 0 28px ${theme.glowColor}`,
                          }}
                          className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full border border-white/15"
                        />
                      )}
                      {p.planetOrbitStyle === 'binary' && (
                        <span
                          style={{ backgroundColor: theme.ringColor }}
                          className="pointer-events-none absolute -right-2 -top-1 h-3.5 w-3.5 rounded-full border border-white/60 shadow"
                        />
                      )}
                      {p.planetOrbitStyle === 'pulsar' && (
                        <div
                          style={{
                            width: `${diameter + 16}px`,
                            height: `${diameter + 16}px`,
                            borderColor: theme.ringColor,
                          }}
                          className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full border border-dashed"
                        />
                      )}

                      {/* Planet Core */}
                      <div
                        style={{
                          width: `${diameter}px`,
                          height: `${diameter}px`,
                          background: theme.coreGradient,
                          boxShadow: isSelected
                            ? `0 0 34px ${theme.glowColor}, 0 0 0 3px #22D3EE`
                            : `0 0 20px ${theme.glowColor}`,
                        }}
                        className="relative flex items-center justify-center rounded-full border border-white/25 transition-transform duration-200 group-hover:scale-105"
                      >
                        <span className="text-xl sm:text-2xl">{p.planetIcon}</span>
                        {p.server.visibility === 'private' && (
                          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-[#0B0D14] text-amber-300">
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                      </div>

                      {/* Clean Label (zero pills) */}
                      <div className="mt-2 text-center">
                        <div className="max-w-[130px] truncate text-xs font-semibold text-white drop-shadow">
                          {p.server.name}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-zinc-400">
                          {p.memberCount} members · {p.onlineCount} online
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredPlanets.map((p) => {
                const theme = getTheme(p.planetTheme);
                const isSelected = selectedPlanetId === p.server.id;
                return (
                  <button
                    key={p.server.id}
                    type="button"
                    onClick={() => setSelectedPlanetId(p.server.id)}
                    className={`flex flex-col rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? 'border-cyan-400/60 bg-[#13182A]'
                        : 'border-white/[0.08] bg-[#0E111B] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        style={{
                          background: theme.coreGradient,
                          boxShadow: `0 0 18px ${theme.glowColor}`,
                        }}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 text-xl"
                      >
                        {p.planetIcon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-white">{p.server.name}</h3>
                          {p.server.visibility === 'private' && (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          )}
                        </div>
                        <p className="font-mono text-[11px] tabular-nums text-zinc-400">
                          {p.memberCount} members · {p.onlineCount} online · {p.recentMessageCount24h} msgs/24h
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs text-zinc-400">
                      {p.server.description || 'Explore this community planet.'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Planet Inspector Sidebar / Drawer */}
        <aside className="flex flex-col border-t border-white/[0.08] bg-[#0B0E17] p-4 sm:p-5 lg:border-l lg:border-t-0">
          {selectedPlanet ? (
            (() => {
              const theme = getTheme(selectedPlanet.planetTheme);
              return (
                <div className="flex flex-1 flex-col gap-4">
                  <div
                    className={`relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br ${theme.backdropClass} p-5`}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        style={{
                          background: theme.coreGradient,
                          boxShadow: `0 0 28px ${theme.glowColor}`,
                        }}
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-white/25 text-3xl"
                      >
                        {selectedPlanet.planetIcon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-lg font-bold text-white">
                            {selectedPlanet.server.name}
                          </h2>
                          {selectedPlanet.server.visibility === 'private' ? (
                            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                          ) : (
                            <Globe className="h-4 w-4 shrink-0 text-cyan-300" />
                          )}
                        </div>
                        <p className="text-xs text-zinc-300">
                          Owner: {selectedPlanet.ownerUsername} ·{' '}
                          {selectedPlanet.server.visibility === 'private' ? 'Private Planet' : 'Public Planet'}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 text-xs leading-relaxed text-zinc-300">
                      {selectedPlanet.server.description || 'Community space orbiting inside NEXORA Universe.'}
                    </p>
                  </div>

                  {/* Real Statistics */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.08] bg-[#111522] p-3 text-center">
                    <div>
                      <div className="font-mono text-base font-bold tabular-nums text-white">
                        {selectedPlanet.memberCount}
                      </div>
                      <div className="text-[11px] text-zinc-400">Members</div>
                    </div>
                    <div>
                      <div className="font-mono text-base font-bold tabular-nums text-cyan-300">
                        {selectedPlanet.onlineCount}
                      </div>
                      <div className="text-[11px] text-zinc-400">Online</div>
                    </div>
                    <div>
                      <div className="font-mono text-base font-bold tabular-nums text-violet-300">
                        {selectedPlanet.recentMessageCount24h}
                      </div>
                      <div className="text-[11px] text-zinc-400">24h Msgs</div>
                    </div>
                  </div>

                  {/* Private Invite Entry if non-member on private planet */}
                  {!selectedPlanet.isMember && selectedPlanet.server.visibility === 'private' && (
                    <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
                      <label className="block text-xs font-medium text-amber-200">
                        Invitation Code Required
                      </label>
                      <input
                        type="text"
                        value={planetInviteInput}
                        onChange={(e) => setPlanetInviteInput(e.target.value)}
                        placeholder="Enter invite code (e.g. NX-...)"
                        className="w-full rounded-lg border border-white/10 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Invite code display for members */}
                  {selectedPlanet.isMember && (
                    <div className="rounded-xl border border-white/[0.08] bg-[#111522] p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">Planet Invite Code</span>
                        <span className="font-mono font-semibold text-cyan-300">
                          {selectedPlanet.server.inviteCode}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-auto flex flex-col gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={joiningPlanetId === selectedPlanet.server.id}
                      onClick={() =>
                        void handleEnterOrJoinPlanet(
                          selectedPlanet,
                          selectedPlanet.server.visibility === 'private'
                            ? planetInviteInput.trim()
                            : undefined
                        )
                      }
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] via-[#3B82F6] to-[#22D3EE] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:brightness-110 disabled:opacity-60"
                    >
                      {joiningPlanetId === selectedPlanet.server.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                      <span>
                        {selectedPlanet.isMember
                          ? 'Enter Planet Space'
                          : selectedPlanet.server.visibility === 'private'
                            ? 'Verify Code & Enter'
                            : 'Join & Enter Planet'}
                      </span>
                    </button>

                    {selectedPlanet.canCustomize && (
                      <button
                        type="button"
                        onClick={() => openCustomizer(selectedPlanet)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#151929] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-cyan-400/50"
                      >
                        <Settings2 className="h-4 w-4 text-cyan-300" />
                        <span>Customize Planet & Moderators</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-zinc-400">
              Select a planet in NEXORA Universe to inspect its members, activity, and orbital settings.
            </div>
          )}
        </aside>
      </div>

      {/* Private Invite Code Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleJoinByInviteCode}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111420] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Join Private Planet</h3>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Enter an official planet invitation code shared by the planet owner or moderator.
            </p>
            <input
              type="text"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value)}
              placeholder="NX-XXXXXX"
              className="mt-4 w-full rounded-xl border border-white/15 bg-[#090B12] px-3.5 py-2.5 font-mono text-sm uppercase text-white focus:border-cyan-400 focus:outline-none"
              required
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={joiningPlanetId === 'by-code'}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {joiningPlanetId === 'by-code' ? 'Verifying...' : 'Enter Planet'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Launch Planet Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreatePlanet}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#111420] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Launch New Community Planet</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Planet Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Andromeda Builders"
                  maxLength={36}
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Description</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={2}
                  maxLength={260}
                  placeholder="What is this community world about?"
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Access Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewVisibility('public')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-left text-xs ${
                      newVisibility === 'public'
                        ? 'border-cyan-400 bg-cyan-500/15 text-white'
                        : 'border-white/10 bg-[#090B12] text-zinc-400'
                    }`}
                  >
                    <div className="font-semibold">Public Planet</div>
                    <div className="text-[11px] opacity-80">Anyone in Universe can enter</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewVisibility('private')}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-left text-xs ${
                      newVisibility === 'private'
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-[#090B12] text-zinc-400'
                    }`}
                  >
                    <div className="font-semibold">Private Planet</div>
                    <div className="text-[11px] opacity-80">Invitation code required</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Planet Core Theme</label>
                <div className="grid grid-cols-3 gap-2">
                  {PLANET_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setNewTheme(t.id)}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left text-[11px] ${
                        newTheme === t.id
                          ? 'border-cyan-400 bg-white/10 text-white'
                          : 'border-white/10 bg-[#090B12] text-zinc-400'
                      }`}
                    >
                      <span
                        style={{ background: t.coreGradient }}
                        className="h-5 w-5 shrink-0 rounded-full"
                      />
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Emblem</label>
                  <div className="flex flex-wrap gap-1.5">
                    {PLANET_ICONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => setNewIcon(ic)}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border text-base ${
                          newIcon === ic
                            ? 'border-cyan-400 bg-cyan-500/20'
                            : 'border-white/10 bg-[#090B12]'
                        }`}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Orbit Style</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PLANET_ORBIT_STYLES.map((os) => (
                      <button
                        key={os.id}
                        type="button"
                        onClick={() => setNewOrbitStyle(os.id)}
                        className={`min-h-[36px] rounded-lg border px-2 text-xs ${
                          newOrbitStyle === os.id
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-white/10 bg-[#090B12] text-zinc-400'
                        }`}
                      >
                        {os.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {creating ? 'Launching...' : 'Launch Planet'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customize Planet Modal */}
      {editOpen && selectedPlanet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSavePlanetCustomization}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#111420] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Customize {selectedPlanet.server.name}</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Planet Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={36}
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Description</label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={2}
                  maxLength={260}
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {selectedPlanet.isOwner && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Planet Access</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['public', 'private'] as const).map((vis) => (
                      <button
                        key={vis}
                        type="button"
                        onClick={() => setEditVisibility(vis)}
                        className={`min-h-[38px] rounded-xl border text-xs font-medium capitalize ${
                          editVisibility === vis
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-white/10 bg-[#090B12] text-zinc-400'
                        }`}
                      >
                        {vis}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Theme</label>
                <div className="grid grid-cols-3 gap-2">
                  {PLANET_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEditTheme(t.id)}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left text-[11px] ${
                        editTheme === t.id
                          ? 'border-cyan-400 bg-white/10 text-white'
                          : 'border-white/10 bg-[#090B12] text-zinc-400'
                      }`}
                    >
                      <span
                        style={{ background: t.coreGradient }}
                        className="h-5 w-5 shrink-0 rounded-full"
                      />
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Planet Icon</label>
                <div className="flex flex-wrap gap-1.5">
                  {PLANET_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setEditIcon(ic)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border text-base ${
                        editIcon === ic
                          ? 'border-cyan-400 bg-cyan-500/20'
                          : 'border-white/10 bg-[#090B12]'
                      }`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Orbit Ring Style</label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {PLANET_ORBIT_STYLES.map((os) => (
                    <button
                      key={os.id}
                      type="button"
                      onClick={() => setEditOrbitStyle(os.id)}
                      className={`min-h-[36px] rounded-lg border px-2 text-xs ${
                        editOrbitStyle === os.id
                          ? 'border-cyan-400 bg-cyan-500/15 text-white'
                          : 'border-white/10 bg-[#090B12] text-zinc-400'
                      }`}
                    >
                      {os.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedPlanet.isOwner && eligibleModerators.length > 0 && (
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Shield className="h-3.5 w-3.5 text-violet-400" />
                    <span>Planet Moderators</span>
                  </label>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-[#090B12] p-2">
                    {eligibleModerators.map((member) => {
                      const active = editModIds.includes(member.id);
                      return (
                        <label
                          key={member.id}
                          className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-white/5"
                        >
                          <span className="text-zinc-200">
                            {member.username} · <span className="font-mono text-zinc-500">{member.nexoraId}</span>
                          </span>
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setEditModIds((prev) =>
                                prev.includes(member.id)
                                  ? prev.filter((id) => id !== member.id)
                                  : [...prev, member.id]
                              )
                            }
                            className="h-4 w-4 accent-cyan-400"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
        </>
      )}
    </div>
  );
}
