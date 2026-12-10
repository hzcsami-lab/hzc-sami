import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  List,
  Loader2,
  Menu,
  MessageSquare,
  Palette,
  Phone,
  RotateCcw,
  Sparkles,
  User as UserIcon,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  CONSTELLATION_THEMES,
  DEFAULT_CONSTELLATION_PREFS,
} from '../shared/cardCatalog';
import type {
  ConstellationFriendNode,
  ConstellationPrefs,
  ConstellationThemeId,
  PublicUser,
} from '../types';
import { Avatar } from './Avatar';

interface ConstellationViewProps {
  currentUser: PublicUser;
  onOpenMobileNav: () => void;
  onInspectUser: (user: PublicUser, anchorRect?: DOMRect) => void;
  onStartDm: (user: PublicUser) => void;
  onStartCall: (user: PublicUser, mediaMode: 'audio' | 'video') => void;
  onAddFriendNavigate: () => void;
}

const STAR_BG = Array.from({ length: 56 }, (_, i) => ({
  id: i,
  x: ((i * 61 + 17) % 98) + 1,
  y: ((i * 37 + 13) % 96) + 2,
  size: i % 4 === 0 ? 2 : 1,
  opacity: 0.16 + (i % 5) * 0.11,
}));

export function ConstellationView({
  currentUser,
  onOpenMobileNav,
  onInspectUser,
  onStartDm,
  onStartCall,
  onAddFriendNavigate,
}: ConstellationViewProps) {
  const [centerUser, setCenterUser] = useState<PublicUser>(currentUser);
  const [friends, setFriends] = useState<ConstellationFriendNode[]>([]);
  const [prefs, setPrefs] = useState<ConstellationPrefs>(DEFAULT_CONSTELLATION_PREFS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'constellation' | 'list'>('constellation');
  const [showThemePanel, setShowThemePanel] = useState(false);

  // Interactive pan & zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const loadConstellation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await api.getConstellation();
      setCenterUser(snap.centerUser);
      setFriends(snap.friends);
      setPrefs(snap.prefs);
      setSelectedFriendId((prev) =>
        prev && snap.friends.some((f) => f.user.id === prev)
          ? prev
          : snap.friends[0]?.user.id || null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Friend Constellation.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConstellation();
  }, [loadConstellation]);

  const theme = CONSTELLATION_THEMES[prefs.theme] || CONSTELLATION_THEMES.nebula_violet;

  const updatePreferences = async (patch: Partial<ConstellationPrefs>) => {
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);
    try {
      const res = await api.updateConstellationPrefs(patch);
      setPrefs(res.prefs);
    } catch {
      // Keep non-fatal optimistic UX if transient network hiccup
    }
  };

  const selectedNode = useMemo(
    () => friends.find((f) => f.user.id === selectedFriendId) || null,
    [friends, selectedFriendId]
  );

  const starDiameterPx =
    prefs.starSize === 'compact' ? 38 : prefs.starSize === 'large' ? 54 : 46;

  // Map polar node -> SVG/canvas coordinates inside a 800x600 virtual space
  const CX = 400;
  const CY = 300;
  const MAX_RX = 290;
  const MAX_RY = 220;

  const friendPositions = useMemo(
    () =>
      friends.map((node) => {
        const rad = (node.angleDeg * Math.PI) / 180;
        const x = CX + Math.cos(rad) * MAX_RX * node.distanceRatio;
        const y = CY + Math.sin(rad) * MAX_RY * node.distanceRatio;
        return { node, x, y };
      }),
    [friends]
  );

  const onlineCount = useMemo(
    () => friends.filter((f) => f.user.effectiveStatus !== 'offline').length,
    [friends]
  );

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
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D5DF6] to-[#22D3EE] text-white shadow-lg shadow-cyan-500/20">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
              Friend Constellation
            </h1>
            <p className="font-mono text-xs tabular-nums text-zinc-400">
              {friends.length} friends · {onlineCount} online
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'constellation' ? 'list' : 'constellation'))}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141724] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-cyan-400/40"
          >
            <List className="h-4 w-4 text-cyan-300" />
            <span>{viewMode === 'constellation' ? 'List View' : 'Constellation'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowThemePanel((v) => !v)}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141724] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-violet-400/40"
          >
            <Palette className="h-4 w-4 text-violet-300" />
            <span>Customize Sky</span>
          </button>
        </div>
      </header>

      {/* Theme Customizer Drawer Bar */}
      {showThemePanel && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#101320] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-400">Theme:</span>
            {(Object.keys(CONSTELLATION_THEMES) as ConstellationThemeId[]).map((tid) => {
              const t = CONSTELLATION_THEMES[tid];
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => void updatePreferences({ theme: tid })}
                  className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs ${
                    prefs.theme === tid
                      ? 'border-cyan-400 bg-white/10 text-white'
                      : 'border-white/10 bg-[#090B12] text-zinc-400'
                  }`}
                >
                  <span
                    style={{ backgroundColor: t.starColor }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={prefs.showLines}
                onChange={(e) => void updatePreferences({ showLines: e.target.checked })}
                className="h-4 w-4 accent-cyan-400"
              />
              <span>Starlight Lines</span>
            </label>

            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#090B12] p-0.5">
              {(['compact', 'standard', 'large'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => void updatePreferences({ starSize: sz })}
                  className={`rounded-md px-2 py-1 text-[11px] capitalize ${
                    prefs.starSize === sz
                      ? 'bg-[#6D5DF6] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mx-4 mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 sm:mx-6">
          {error}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_320px]">
        {/* Interactive Constellation Canvas */}
        <div className="relative min-h-[400px] overflow-hidden p-4 sm:p-6">
          {loading ? (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center gap-2 text-zinc-400">
              <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
              <span className="text-xs">Mapping your constellation...</span>
            </div>
          ) : viewMode === 'list' ? (
            <div className="h-full overflow-y-auto pr-1">
              {friends.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0D101B] p-8 text-center">
                  <Sparkles className="h-9 w-9 text-violet-400" />
                  <h3 className="mt-3 text-sm font-semibold text-white">Your Constellation Awaits</h3>
                  <p className="mt-1 max-w-sm text-xs text-zinc-400">
                    Accepted friends appear as luminous stars orbiting your profile. Add a friend from Home to connect your stars.
                  </p>
                  <button
                    type="button"
                    onClick={onAddFriendNavigate}
                    className="mt-4 min-h-[40px] rounded-xl bg-[#6D5DF6] px-4 text-xs font-semibold text-white"
                  >
                    Find Friends on Home
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {friends.map((node) => (
                    <div
                      key={node.friendshipId}
                      onClick={() => setSelectedFriendId(node.user.id)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                        selectedFriendId === node.user.id
                          ? 'border-cyan-400/60 bg-[#13182A]'
                          : 'border-white/[0.08] bg-[#0E111B] hover:border-white/20'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          src={node.user.avatarUrl}
                          username={node.user.username}
                          status={node.user.effectiveStatus}
                          showStatus
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">
                            {node.user.username}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400">
                            {node.user.nexoraId} · {node.user.effectiveStatus}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartDm(node.user);
                          }}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#181D2E] text-zinc-200 hover:border-cyan-400/50"
                          title="Direct Message"
                        >
                          <MessageSquare className="h-4 w-4 text-cyan-300" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartCall(node.user, 'audio');
                          }}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#181D2E] text-zinc-200 hover:border-emerald-400/50"
                          title="Voice Call"
                        >
                          <Phone className="h-4 w-4 text-emerald-300" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{ background: theme.bgGradient }}
              className="relative h-full min-h-[440px] w-full select-none overflow-hidden rounded-2xl border border-white/[0.08] touch-none"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                dragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: pan.x,
                  origY: pan.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                setPan({
                  x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                  y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
                });
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
              onWheel={(e) => {
                e.preventDefault();
                setZoom((z) => Math.max(0.55, Math.min(1.9, z - e.deltaY * 0.0009)));
              }}
            >
              {/* Starlight Dust */}
              {STAR_BG.map((s) => (
                <span
                  key={s.id}
                  style={{
                    left: `${s.x}%`,
                    top: `${s.y}%`,
                    width: `${s.size}px`,
                    height: `${s.size}px`,
                    opacity: s.opacity,
                  }}
                  className="pointer-events-none absolute rounded-full bg-white"
                />
              ))}

              {/* Zoom Controls */}
              <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-white/15 bg-[#0B0D14]/90 p-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.9, z + 0.15))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.55, z - 0.15))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white"
                  aria-label="Zoom Out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white"
                  aria-label="Reset View"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>

              {/* Transform Layer */}
              <div
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="relative flex h-full w-full items-center justify-center transition-transform duration-75"
              >
                <div className="relative h-[600px] w-[800px] shrink-0">
                  {/* Connecting Lines SVG */}
                  {prefs.showLines && (
                    <svg
                      viewBox="0 0 800 600"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <circle
                        cx={CX}
                        cy={CY}
                        r={125}
                        fill="none"
                        stroke="rgba(255,255,255,0.06)"
                        strokeDasharray="4 6"
                      />
                      <circle
                        cx={CX}
                        cy={CY}
                        r={225}
                        fill="none"
                        stroke="rgba(255,255,255,0.05)"
                        strokeDasharray="4 6"
                      />
                      {friendPositions.map(({ node, x, y }) => {
                        const isSelected = selectedFriendId === node.user.id;
                        return (
                          <line
                            key={node.friendshipId}
                            x1={CX}
                            y1={CY}
                            x2={x}
                            y2={y}
                            stroke={isSelected ? theme.starColor : theme.lineColor}
                            strokeWidth={isSelected ? 2.2 : 1.3}
                            strokeDasharray={node.user.effectiveStatus === 'offline' ? '4 5' : undefined}
                          />
                        );
                      })}
                    </svg>
                  )}

                  {/* Center Self Profile Star */}
                  <button
                    type="button"
                    onClick={(e) => onInspectUser(centerUser, e.currentTarget.getBoundingClientRect())}
                    style={{
                      left: `${CX}px`,
                      top: `${CY}px`,
                      boxShadow: `0 0 36px ${theme.haloColor}`,
                    }}
                    className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-300/70 bg-[#121626] p-1.5 transition hover:scale-105"
                  >
                    <Avatar
                      src={centerUser.avatarUrl}
                      username={centerUser.username}
                      status={centerUser.effectiveStatus}
                      showStatus
                      size="lg"
                    />
                    <span className="mt-1.5 block text-center text-xs font-bold text-white drop-shadow">
                      {centerUser.username} (You)
                    </span>
                  </button>

                  {/* Accepted Friends Stars */}
                  {friendPositions.map(({ node, x, y }) => {
                    const isSelected = selectedFriendId === node.user.id;
                    const isOnline = node.user.effectiveStatus !== 'offline';
                    return (
                      <button
                        key={node.friendshipId}
                        type="button"
                        onClick={(e) => {
                          setSelectedFriendId(node.user.id);
                          onInspectUser(node.user, e.currentTarget.getBoundingClientRect());
                        }}
                        style={{ left: `${x}px`, top: `${y}px` }}
                        className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                      >
                        <div className="flex flex-col items-center">
                          <div
                            style={{
                              width: `${starDiameterPx}px`,
                              height: `${starDiameterPx}px`,
                              boxShadow: isSelected
                                ? `0 0 26px ${theme.starColor}, 0 0 0 2px ${theme.starColor}`
                                : isOnline
                                  ? `0 0 18px ${theme.haloColor}`
                                  : 'none',
                            }}
                            className={`relative flex items-center justify-center rounded-full border transition-transform group-hover:scale-110 ${
                              isOnline
                                ? 'border-white/50 bg-[#161B2E]'
                                : 'border-white/15 bg-[#0D101B] opacity-75'
                            }`}
                          >
                            <img
                              src={node.user.avatarUrl}
                              alt={node.user.username}
                              referrerPolicy="no-referrer"
                              className="h-full w-full rounded-full object-cover"
                            />
                            <span
                              style={{
                                backgroundColor:
                                  node.user.effectiveStatus === 'online'
                                    ? '#10B981'
                                    : node.user.effectiveStatus === 'idle'
                                      ? '#F59E0B'
                                      : node.user.effectiveStatus === 'dnd'
                                        ? '#EF4444'
                                        : '#64748B',
                              }}
                              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#07090E]"
                            />
                          </div>
                          <span className="mt-1 max-w-[110px] truncate text-[11px] font-medium text-white drop-shadow">
                            {node.user.username}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {friends.length === 0 && (
                <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-white/15 bg-[#0D101B]/95 px-4 py-2.5 text-center text-xs text-zinc-300">
                  Add accepted friends on Home to populate stars in your constellation.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Star Action Panel */}
        <aside className="flex flex-col border-t border-white/[0.08] bg-[#0B0E17] p-4 sm:p-5 lg:border-l lg:border-t-0">
          {selectedNode ? (
            <div className="flex flex-1 flex-col gap-4">
              <div className="rounded-2xl border border-white/10 bg-[#121626] p-4">
                <div className="flex items-center gap-3.5">
                  <Avatar
                    src={selectedNode.user.avatarUrl}
                    username={selectedNode.user.username}
                    status={selectedNode.user.effectiveStatus}
                    showStatus
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-bold text-white">
                      {selectedNode.user.username}
                    </h2>
                    <p className="font-mono text-xs text-cyan-300">{selectedNode.user.nexoraId}</p>
                    <p className="mt-0.5 text-[11px] capitalize text-zinc-400">
                      Status: {selectedNode.user.effectiveStatus}
                    </p>
                  </div>
                </div>
                {selectedNode.user.bio && (
                  <p className="mt-3 text-xs leading-relaxed text-zinc-300">
                    {selectedNode.user.bio}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#101320] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Connected Friends Since</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {new Date(selectedNode.connectedSince).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="mt-auto flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartDm(selectedNode.user)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] px-4 text-xs font-semibold text-white hover:brightness-110"
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>Direct Message</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(selectedNode.user, 'audio')}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  <Phone className="h-4 w-4" />
                  <span>Voice Call</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => onInspectUser(selectedNode.user, e.currentTarget.getBoundingClientRect())}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#151929] px-4 text-xs font-semibold text-zinc-200 hover:border-cyan-400/50"
                >
                  <UserIcon className="h-4 w-4 text-cyan-300" />
                  <span>Open Full Profile</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-zinc-400">
              Tap any friend star in your Constellation to message, call, or view their profile.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
