import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Film,
  Flame,
  Gamepad2,
  Layers,
  Menu,
  Play,
  Pause,
  Puzzle,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  ArcadeScoreRecord,
  ClanRecord,
  PublicUser,
  TournamentRecord,
  WatchPartyRecord,
} from '../types';
import { TradingCardsView } from './TradingCardsView';

type GamingTab = 'arcade' | 'tournaments' | 'watch_party' | 'clans' | 'missions' | 'stats' | 'cards';

interface GamingEcosystemViewProps {
  currentUser: PublicUser;
  acceptedFriends: PublicUser[];
  onOpenMobileNav: () => void;
  onUserUpdated: (user: PublicUser) => void;
  initialTab?: GamingTab;
}

const TRIVIA_BANK = [
  { q: 'Which protocol powers peer-to-peer real-time voice & video in modern browsers?', opts: ['WebRTC', 'FTP', 'SMTP', 'SNMP'], ans: 0 },
  { q: 'What port does standard HTTPS web traffic use by default?', opts: ['22', '80', '443', '8080'], ans: 2 },
  { q: 'Which cryptographic construct is used in NEXORA session cookies for integrity verification?', opts: ['ROT13', 'HMAC-SHA256', 'MD5', 'Base64 only'], ans: 1 },
  { q: 'What does STUN help two WebRTC peers discover?', opts: ['CPU temperature', 'Public IP & NAT port', 'SQL schema', 'Battery level'], ans: 1 },
];

export function GamingEcosystemView({
  currentUser,
  acceptedFriends,
  onOpenMobileNav,
  onUserUpdated,
  initialTab = 'arcade',
}: GamingEcosystemViewProps) {
  const [tab, setTab] = useState<GamingTab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Arcade state
  const [activeGame, setActiveGame] = useState<ArcadeScoreRecord['gameId']>('memory_match');
  const [leaderboard, setLeaderboard] = useState<ArcadeScoreRecord[]>([]);

  // Memory Match
  const [memCards, setMemCards] = useState<Array<{ id: number; sym: string; flipped: boolean; matched: boolean }>>([]);
  const [memPick, setMemPick] = useState<number[]>([]);
  const [memMoves, setMemMoves] = useState(0);

  // Reaction Duel
  const [reactPhase, setReactPhase] = useState<'idle' | 'wait' | 'go' | 'done'>('idle');
  const [reactMs, setReactMs] = useState<number | null>(null);
  const reactStartRef = useRef<number>(0);

  // Trivia Rush
  const [triviaIdx, setTriviaIdx] = useState(0);
  const [triviaScore, setTriviaScore] = useState(0);

  // Tic-Tac-Nexus
  const [tttBoard, setTttBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [tttWinner, setTttWinner] = useState<string | null>(null);

  // Tournaments
  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [trnTitle, setTrnTitle] = useState('');
  const [trnGame, setTrnGame] = useState('Free Fire');
  const [trnPrize, setTrnPrize] = useState('500');

  // Watch Party
  const [parties, setParties] = useState<WatchPartyRecord[]>([]);
  const [activeParty, setActiveParty] = useState<WatchPartyRecord | null>(null);
  const [wpTitle, setWpTitle] = useState('');
  const [wpUrl, setWpUrl] = useState('');
  const [wpChat, setWpChat] = useState('');

  // Clans
  const [clans, setClans] = useState<ClanRecord[]>([]);
  const [clanName, setClanName] = useState('');
  const [clanTag, setClanTag] = useState('');

  // Missions & Daily Mystery
  const [missionsData, setMissionsData] = useState<Awaited<ReturnType<typeof ecosystemApi.getMissions>> | null>(null);
  const [mysteryAnswer, setMysteryAnswer] = useState('');

  // Stats
  const [gamerStats, setGamerStats] = useState<Awaited<ReturnType<typeof ecosystemApi.getGamingStats>> | null>(null);

  const initMemoryGame = useCallback(() => {
    const syms = ['⚡', '💎', '🚀', '🪐', '🛡️', '👑'];
    const deck = [...syms, ...syms]
      .sort(() => Math.random() - 0.5)
      .map((sym, idx) => ({ id: idx, sym, flipped: false, matched: false }));
    setMemCards(deck);
    setMemPick([]);
    setMemMoves(0);
  }, []);

  useEffect(() => {
    initMemoryGame();
  }, [initMemoryGame]);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      if (tab === 'arcade') {
        const res = await ecosystemApi.getArcadeLeaderboard(activeGame);
        setLeaderboard(res.scores);
      } else if (tab === 'tournaments') {
        const res = await ecosystemApi.getTournaments();
        setTournaments(res.tournaments);
      } else if (tab === 'watch_party') {
        const res = await ecosystemApi.getWatchParties();
        setParties(res.parties);
      } else if (tab === 'clans') {
        const res = await ecosystemApi.getClans();
        setClans(res.clans);
      } else if (tab === 'missions') {
        const res = await ecosystemApi.getMissions();
        setMissionsData(res);
      } else if (tab === 'stats') {
        const res = await ecosystemApi.getGamingStats();
        setGamerStats(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load gaming data.');
    }
  }, [tab, activeGame]);

  useEffect(() => {
    if (tab !== 'cards') void loadData();
  }, [tab, loadData]);

  async function submitGameScore(gameId: ArcadeScoreRecord['gameId'], score: number, won: boolean, durationMs = 15000) {
    try {
      const res = await ecosystemApi.submitArcadeScore({ gameId, score, won, durationMs });
      onUserUpdated({ ...currentUser, xp: res.xp, level: res.level });
      setNotice(`Saved ${score} pts to NEXORA Arcade Leaderboard!`);
      const lb = await ecosystemApi.getArcadeLeaderboard(gameId);
      setLeaderboard(lb.scores);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save score.');
    }
  }

  function handleMemFlip(idx: number) {
    if (memPick.length >= 2 || memCards[idx].flipped || memCards[idx].matched) return;
    const next = memCards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const picks = [...memPick, idx];
    setMemCards(next);
    setMemPick(picks);
    if (picks.length === 2) {
      setMemMoves((m) => m + 1);
      const [a, b] = picks;
      if (next[a].sym === next[b].sym) {
        const matchedDeck = next.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
        setMemCards(matchedDeck);
        setMemPick([]);
        if (matchedDeck.every((c) => c.matched)) {
          const score = Math.max(100, 1000 - memMoves * 40);
          void submitGameScore('memory_match', score, true);
        }
      } else {
        window.setTimeout(() => {
          setMemCards((cur) => cur.map((c, i) => (i === a || i === b ? { ...c, flipped: false } : c)));
          setMemPick([]);
        }, 650);
      }
    }
  }

  function handleTttClick(idx: number) {
    if (tttBoard[idx] || tttWinner) return;
    const next = [...tttBoard];
    next[idx] = 'X';
    const checkWin = (b: Array<'X' | 'O' | null>) => {
      const lines = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
      ];
      for (const [a, c, d] of lines) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
      return b.every(Boolean) ? 'DRAW' : null;
    };
    let w = checkWin(next);
    if (!w) {
      const empties = next.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (empties.length > 0) {
        const aiIdx = empties[Math.floor(Math.random() * empties.length)];
        next[aiIdx] = 'O';
        w = checkWin(next);
      }
    }
    setTttBoard(next);
    if (w) {
      setTttWinner(w);
      if (w === 'X') void submitGameScore('tic_tac_nexus', 400, true, 12000);
      else if (w === 'DRAW') void submitGameScore('tic_tac_nexus', 150, false, 12000);
    }
  }

  if (tab === 'cards') {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <GamingSubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />
        <div className="flex-1 overflow-hidden flex flex-col">
          <TradingCardsView
            currentUser={currentUser}
            acceptedFriends={acceptedFriends}
            onOpenMobileNav={onOpenMobileNav}
            onUserUpdated={onUserUpdated}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col nx-bg-canvas min-w-0 h-full overflow-hidden">
      <GamingSubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {error && <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">{error}</div>}
        {notice && <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">{notice}</div>}

        {/* (8) NEXORA Arcade */}
        {tab === 'arcade' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 p-5 rounded-2xl nx-bg-surface border nx-border space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['memory_match', 'Memory Match'],
                    ['reaction_duel', 'Reaction Duel'],
                    ['trivia_rush', 'Trivia Rush'],
                    ['tic_tac_nexus', 'Tic-Tac-Nexus'],
                  ] as Array<[ArcadeScoreRecord['gameId'], string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveGame(id)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                      activeGame === id ? 'bg-[#6D5DF6] text-white' : 'nx-bg-elevated nx-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {activeGame === 'memory_match' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs nx-muted">
                    <span>Match all 6 pairs · Moves: <strong className="font-mono-tabular nx-text">{memMoves}</strong></span>
                    <button type="button" onClick={initMemoryGame} className="text-[#22D3EE] hover:underline cursor-pointer">
                      Reset Deck
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2.5 max-w-md">
                    {memCards.map((c, idx) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleMemFlip(idx)}
                        className={`aspect-square rounded-xl border text-2xl font-bold flex items-center justify-center cursor-pointer transition-transform ${
                          c.flipped || c.matched ? 'bg-[#6D5DF6]/20 border-[#6D5DF6]' : 'nx-bg-elevated nx-border'
                        }`}
                      >
                        {c.flipped || c.matched ? c.sym : '?'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeGame === 'reaction_duel' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (reactPhase === 'idle' || reactPhase === 'done') {
                        setReactPhase('wait');
                        setReactMs(null);
                        const delay = 1200 + Math.random() * 2000;
                        window.setTimeout(() => {
                          reactStartRef.current = performance.now();
                          setReactPhase('go');
                        }, delay);
                      } else if (reactPhase === 'go') {
                        const ms = Math.round(performance.now() - reactStartRef.current);
                        setReactMs(ms);
                        setReactPhase('done');
                        const score = Math.max(100, 1200 - ms * 2);
                        void submitGameScore('reaction_duel', score, ms < 400, ms);
                      }
                    }}
                    className={`w-full h-44 rounded-2xl border font-display font-bold text-lg cursor-pointer transition-colors ${
                      reactPhase === 'go'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : reactPhase === 'wait'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'nx-bg-elevated nx-text nx-border'
                    }`}
                  >
                    {reactPhase === 'idle' && 'Tap to Start Reaction Duel'}
                    {reactPhase === 'wait' && 'Wait for Green...'}
                    {reactPhase === 'go' && 'TAP NOW!'}
                    {reactPhase === 'done' && `${reactMs} ms! Tap to play again`}
                  </button>
                </div>
              )}

              {activeGame === 'trivia_rush' && (
                <div className="space-y-3">
                  <div className="text-xs font-mono-tabular nx-muted">
                    Question {triviaIdx + 1} / {TRIVIA_BANK.length} · Score: {triviaScore}
                  </div>
                  <div className="text-base font-display font-bold nx-text">{TRIVIA_BANK[triviaIdx].q}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {TRIVIA_BANK[triviaIdx].opts.map((opt, idx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          const correct = idx === TRIVIA_BANK[triviaIdx].ans;
                          const nextScore = triviaScore + (correct ? 250 : 0);
                          if (triviaIdx + 1 >= TRIVIA_BANK.length) {
                            void submitGameScore('trivia_rush', nextScore, nextScore >= 500);
                            setTriviaIdx(0);
                            setTriviaScore(0);
                          } else {
                            setTriviaScore(nextScore);
                            setTriviaIdx(triviaIdx + 1);
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-xl nx-bg-elevated border nx-border hover:border-[#6D5DF6] text-left text-xs font-semibold nx-text cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeGame === 'tic_tac_nexus' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs nx-muted">
                    <span>{tttWinner ? (tttWinner === 'DRAW' ? 'Draw!' : `${tttWinner} Wins!`) : 'You are X — Beat NEXORA Bot'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTttBoard(Array(9).fill(null));
                        setTttWinner(null);
                      }}
                      className="text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      New Match
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 max-w-[260px]">
                    {tttBoard.map((cell, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleTttClick(idx)}
                        className="aspect-square rounded-xl nx-bg-elevated border nx-border text-2xl font-display font-extrabold text-[#22D3EE] cursor-pointer"
                      >
                        {cell}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
              <h3 className="font-display font-bold text-sm nx-text flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Arcade Leaderboard</span>
              </h3>
              <div className="space-y-2 max-h-[340px] overflow-y-auto">
                {leaderboard.map((s, idx) => (
                  <div key={s.id} className="p-2.5 rounded-xl nx-bg-elevated flex items-center justify-between text-xs">
                    <span className="font-medium nx-text truncate">
                      #{idx + 1} {s.username}
                    </span>
                    <span className="font-mono-tabular text-[#22D3EE] font-bold">{s.score} pts</span>
                  </div>
                ))}
                {leaderboard.length === 0 && <p className="text-xs nx-muted">No scores recorded yet for this game.</p>}
              </div>
            </div>
          </div>
        )}

        {/* (7) Tournaments */}
        {tab === 'tournaments' && (
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.createTournament({
                    title: trnTitle,
                    game: trnGame,
                    prizePoolBdt: Number(trnPrize) || 0,
                  });
                  setTournaments((prev) => [res.tournament, ...prev]);
                  setTrnTitle('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to create tournament.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                type="text"
                value={trnTitle}
                onChange={(e) => setTrnTitle(e.target.value)}
                placeholder="Tournament title..."
                className="sm:col-span-2 min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <input
                type="text"
                value={trnGame}
                onChange={(e) => setTrnGame(e.target.value)}
                placeholder="Game (e.g. Free Fire)"
                className="min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <button type="submit" className="min-h-[42px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                Create Bracket (৳{trnPrize} Prize)
              </button>
            </form>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tournaments.map((t) => (
                <div key={t.id} className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-display font-bold text-base nx-text">{t.title}</h4>
                      <div className="text-xs nx-muted font-mono-tabular">
                        {t.game} · Prize ৳{t.prizePoolBdt} · {t.participants.length}/{t.maxParticipants} players · {t.status.toUpperCase()}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      {t.status === 'registration' && !t.participants.some((p) => p.userId === currentUser.id) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await ecosystemApi.joinTournament(t.id);
                            setTournaments((prev) => prev.map((x) => (x.id === t.id ? res.tournament : x)));
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Register
                        </button>
                      )}
                      {t.status === 'registration' && (t.creatorId === currentUser.id || currentUser.isVerifiedOwner) && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await ecosystemApi.startTournament(t.id);
                              setTournaments((prev) => prev.map((x) => (x.id === t.id ? res.tournament : x)));
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Unable to start.');
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                        >
                          Start Brackets
                        </button>
                      )}
                    </div>
                  </div>
                  {t.winnerUsername && (
                    <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300 font-semibold">
                      Champion: {t.winnerUsername}
                    </div>
                  )}
                  {t.matches.length > 0 && (
                    <div className="space-y-2 pt-2 border-t nx-border">
                      {t.matches.map((m) => (
                        <div key={m.id} className="p-2.5 rounded-xl nx-bg-elevated flex items-center justify-between gap-2 text-xs">
                          <span className="nx-text">
                            R{m.round}: <strong>{m.playerAName}</strong> vs <strong>{m.playerBName}</strong>
                          </span>
                          {!m.winnerId && m.playerAId && m.playerBId && (t.creatorId === currentUser.id || currentUser.isVerifiedOwner) ? (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await ecosystemApi.recordTournamentWinner(t.id, m.id, m.playerAId!);
                                  setTournaments((prev) => prev.map((x) => (x.id === t.id ? res.tournament : x)));
                                }}
                                className="px-2 py-1 rounded bg-[#6D5DF6] text-white text-[11px] cursor-pointer"
                              >
                                {m.playerAName}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await ecosystemApi.recordTournamentWinner(t.id, m.id, m.playerBId!);
                                  setTournaments((prev) => prev.map((x) => (x.id === t.id ? res.tournament : x)));
                                }}
                                className="px-2 py-1 rounded bg-[#3B82F6] text-white text-[11px] cursor-pointer"
                              >
                                {m.playerBName}
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono-tabular text-[#22D3EE]">
                              {m.winnerId ? (m.winnerId === m.playerAId ? m.playerAName : m.playerBName) : m.scoreText}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* (9) Watch Party */}
        {tab === 'watch_party' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  try {
                    const res = await ecosystemApi.createWatchParty({ title: wpTitle, mediaUrl: wpUrl });
                    setParties((prev) => [res.party, ...prev]);
                    setActiveParty(res.party);
                    setWpTitle('');
                    setWpUrl('');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to host watch party.');
                  }
                }}
                className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-2.5"
              >
                <h3 className="font-display font-bold text-sm nx-text flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#22D3EE]" />
                  <span>Host Watch Party</span>
                </h3>
                <input
                  type="text"
                  value={wpTitle}
                  onChange={(e) => setWpTitle(e.target.value)}
                  placeholder="Party title..."
                  className="w-full min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
                <input
                  type="url"
                  value={wpUrl}
                  onChange={(e) => setWpUrl(e.target.value)}
                  placeholder="https://youtube.com/... or .mp4 URL"
                  className="w-full min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
                <button type="submit" className="w-full min-h-[40px] rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                  Launch Party
                </button>
              </form>
              {parties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveParty(p)}
                  className="w-full p-3 rounded-xl nx-bg-surface border nx-border text-left cursor-pointer"
                >
                  <div className="text-sm font-semibold nx-text truncate">{p.title}</div>
                  <div className="text-[11px] nx-muted font-mono-tabular">Host: {p.hostUsername} · {p.playbackState}</div>
                </button>
              ))}
            </div>
            <div className="lg:col-span-2 p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
              {activeParty ? (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display font-bold text-base nx-text">{activeParty.title}</h3>
                      <div className="text-xs nx-muted font-mono-tabular">
                        Synced state: {activeParty.playbackState} ({Math.round(activeParty.positionSec)}s)
                      </div>
                    </div>
                    {activeParty.hostId === currentUser.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          const nextState = activeParty.playbackState === 'playing' ? 'paused' : 'playing';
                          const res = await ecosystemApi.syncWatchParty(activeParty.id, { playbackState: nextState });
                          setActiveParty(res.party);
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        {activeParty.playbackState === 'playing' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{activeParty.playbackState === 'playing' ? 'Pause Sync' : 'Play Sync'}</span>
                      </button>
                    )}
                  </div>
                  <div className="p-3 rounded-xl nx-bg-elevated text-xs break-all nx-text">
                    Media URL: <a href={activeParty.mediaUrl} target="_blank" rel="noreferrer" className="text-[#22D3EE] underline">{activeParty.mediaUrl}</a>
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {activeParty.chatMessages.map((m) => (
                      <div key={m.id} className="p-2 rounded-lg nx-bg-elevated text-xs">
                        <strong className="text-[#22D3EE] mr-2">{m.username}</strong>
                        <span className="nx-text">{m.content}</span>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!wpChat.trim()) return;
                      const res = await ecosystemApi.chatWatchParty(activeParty.id, wpChat);
                      setActiveParty(res.party);
                      setWpChat('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={wpChat}
                      onChange={(e) => setWpChat(e.target.value)}
                      placeholder="Chat with party..."
                      className="flex-1 min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                    />
                    <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="py-20 text-center text-xs nx-muted">Select or launch a Watch Party to sync & chat.</div>
              )}
            </div>
          </div>
        )}

        {/* (11) Clans */}
        {tab === 'clans' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.createClan({ name: clanName, tag: clanTag });
                  setClans((prev) => [res.clan, ...prev]);
                  setClanName('');
                  setClanTag('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to create clan.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <input
                type="text"
                value={clanName}
                onChange={(e) => setClanName(e.target.value)}
                placeholder="Clan Name..."
                className="min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <input
                type="text"
                value={clanTag}
                onChange={(e) => setClanTag(e.target.value)}
                placeholder="TAG (e.g. NXR)"
                className="min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text uppercase"
              />
              <button type="submit" className="min-h-[42px] rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                Found Clan
              </button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {clans.map((c) => {
                const isMember = c.memberIds.includes(currentUser.id);
                return (
                  <div key={c.id} className="p-4 rounded-2xl nx-bg-surface border nx-border flex items-center justify-between">
                    <div>
                      <div className="font-display font-bold text-sm nx-text">
                        [{c.tag}] {c.name}
                      </div>
                      <div className="text-xs nx-muted font-mono-tabular">
                        {c.memberIds.length} members · {c.xpTotal} XP
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isMember) await ecosystemApi.leaveClan(c.id);
                        else await ecosystemApi.joinClan(c.id);
                        void loadData();
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                        isMember ? 'bg-rose-500/15 text-rose-400' : 'bg-[#6D5DF6] text-white'
                      }`}
                    >
                      {isMember ? 'Leave' : 'Join'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* (12) Mission Center & (30) Daily Mystery */}
        {tab === 'missions' && missionsData && (
          <div className="max-w-3xl space-y-5">
            <div className="p-5 rounded-2xl nx-bg-surface border border-[#06B6D4]/40 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base nx-text flex items-center gap-2">
                  <Puzzle className="w-4 h-4 text-[#22D3EE]" />
                  <span>Daily Mystery Challenge (+{missionsData.dailyMystery.rewardXp} XP)</span>
                </h3>
                {missionsData.dailyMystery.solvedToday && (
                  <span className="text-xs text-emerald-400 font-semibold">Solved Today ✓</span>
                )}
              </div>
              <p className="text-sm nx-text">{missionsData.dailyMystery.prompt}</p>
              <p className="text-xs nx-muted">Hint: {missionsData.dailyMystery.hint}</p>
              {!missionsData.dailyMystery.solvedToday && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    try {
                      const res = await ecosystemApi.solveDailyMystery(mysteryAnswer);
                      onUserUpdated({ ...currentUser, xp: res.xp, level: res.level });
                      setNotice(`Correct! +${res.xpGranted} XP awarded.`);
                      void loadData();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Incorrect answer.');
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={mysteryAnswer}
                    onChange={(e) => setMysteryAnswer(e.target.value)}
                    placeholder="Type your one-word answer..."
                    className="flex-1 min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                  />
                  <button type="submit" className="min-h-[42px] px-4 rounded-xl bg-[#06B6D4] text-slate-950 text-xs font-bold cursor-pointer">
                    Solve
                  </button>
                </form>
              )}
            </div>

            <div className="space-y-3">
              {missionsData.missions.map((m) => (
                <div key={m.id} className="p-4 rounded-2xl nx-bg-surface border nx-border flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display font-bold text-sm nx-text">{m.title}</div>
                    <div className="text-xs nx-muted">{m.description}</div>
                    <div className="text-[11px] font-mono-tabular text-[#22D3EE] mt-1">
                      Progress: {m.current}/{m.target} · Reward +{m.xpReward} XP
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!m.completed || m.claimed}
                    onClick={async () => {
                      const res = await ecosystemApi.claimMission(m.id);
                      onUserUpdated({ ...currentUser, xp: res.xp, level: res.level });
                      void loadData();
                    }}
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                      m.claimed ? 'nx-bg-elevated text-emerald-400' : 'bg-[#6D5DF6] text-white'
                    }`}
                  >
                    {m.claimed ? 'Claimed' : m.completed ? 'Claim XP' : 'In Progress'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* (10) Gamer Stats */}
        {tab === 'stats' && gamerStats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-4xl">
            <StatTile label="Level & XP" value={`Lv.${gamerStats.level} (${gamerStats.xp} XP)`} />
            <StatTile label="Arcade Wins" value={`${gamerStats.wins} / ${gamerStats.gamesPlayed}`} />
            <StatTile label="Win Rate" value={`${gamerStats.winRate}%`} />
            <StatTile label="Best Arcade Score" value={`${gamerStats.bestScore}`} />
            <StatTile label="Tournaments Joined" value={`${gamerStats.tournamentsJoined}`} />
            <StatTile label="Tournament Wins" value={`${gamerStats.tournamentWins}`} />
            <StatTile label="Streak" value={`${gamerStats.streakDays} days`} />
            <StatTile label="Active Clan" value={gamerStats.clan ? `[${gamerStats.clan.tag}] ${gamerStats.clan.name}` : 'None'} />
          </div>
        )}
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 rounded-2xl nx-bg-surface border nx-border">
      <div className="text-xs nx-muted">{label}</div>
      <div className="mt-1 font-display font-bold text-lg font-mono-tabular nx-text truncate">{value}</div>
    </div>
  );
}

function GamingSubHeader({
  tab,
  setTab,
  onOpenMobileNav,
}: {
  tab: GamingTab;
  setTab: (t: GamingTab) => void;
  onOpenMobileNav: () => void;
}) {
  const tabs: Array<{ id: GamingTab; label: string; icon: typeof Gamepad2 }> = [
    { id: 'arcade', label: 'Arcade', icon: Gamepad2 },
    { id: 'tournaments', label: 'Tournaments', icon: Swords },
    { id: 'watch_party', label: 'Watch Party', icon: Film },
    { id: 'clans', label: 'Clans', icon: Shield },
    { id: 'missions', label: 'Missions & Mystery', icon: Target },
    { id: 'stats', label: 'Gamer Stats', icon: Flame },
    { id: 'cards', label: 'Trading Cards', icon: Layers },
  ];
  return (
    <div className="shrink-0 px-3 sm:px-5 py-2 border-b nx-border nx-bg-sidebar flex items-center gap-2 overflow-x-auto">
      <button
        type="button"
        onClick={onOpenMobileNav}
        className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg nx-muted hover:nx-text cursor-pointer shrink-0"
      >
        <Menu className="w-5 h-5" />
      </button>
      {tabs.map((t) => {
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 ${
              tab === t.id ? 'bg-[#6D5DF6] text-white' : 'nx-bg-elevated nx-muted hover:nx-text'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
