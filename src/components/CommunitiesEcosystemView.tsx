import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Globe,
  HelpCircle,
  Heart,
  Layers,
  Lock,
  Menu,
  MessageSquare,
  Newspaper,
  Plus,
  Radio,
  ThumbsUp,
  Trophy,
  Users,
  Vote,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  HoloRoomRecord,
  PublicUser,
  QaQuestionRecord,
  ServerRecord,
  StandalonePollRecord,
  TimelinePostRecord,
} from '../types';
import { CommunityHub } from './CommunityHub';
import { DiscoverServersView } from './DiscoverServersView';

type TabId = 'discover' | 'map' | 'holo' | 'timeline' | 'newsroom' | 'qa' | 'polls' | 'events_hub';

interface CommunitiesEcosystemViewProps {
  currentUser: PublicUser;
  servers: ServerRecord[];
  onOpenMobileNav: () => void;
  onServerJoined: (serverId: string) => Promise<void> | void;
  onUserUpdated: (user: PublicUser) => void;
  initialTab?: TabId;
}

export function CommunitiesEcosystemView({
  currentUser,
  servers,
  onOpenMobileNav,
  onServerJoined,
  onUserUpdated,
  initialTab = 'discover',
}: CommunitiesEcosystemViewProps) {
  const [tab, setTab] = useState<TabId>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Community Map state
  const [mapData, setMapData] = useState<{
    regions: Array<{ id: string; name: string; x: number; y: number }>;
    communities: Array<{
      id: string;
      name: string;
      category: string;
      description: string;
      iconColor: string;
      memberCount: number;
      regionName: string;
      x: number;
      y: number;
    }>;
  } | null>(null);
  const [selectedMapNode, setSelectedMapNode] = useState<string | null>(null);

  // Holo Rooms
  const [holoRooms, setHoloRooms] = useState<HoloRoomRecord[]>([]);
  const [activeHolo, setActiveHolo] = useState<HoloRoomRecord | null>(null);
  const [holoTitle, setHoloTitle] = useState('');
  const [holoVis, setHoloVis] = useState<'public' | 'private'>('public');
  const [holoActivity, setHoloActivity] = useState<HoloRoomRecord['activeActivity']>('chill');
  const [holoInviteInput, setHoloInviteInput] = useState('');
  const [holoMsgInput, setHoloMsgInput] = useState('');

  // Timeline & Newsroom
  const [posts, setPosts] = useState<TimelinePostRecord[]>([]);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // Q&A Arena
  const [questions, setQuestions] = useState<QaQuestionRecord[]>([]);
  const [qaTitle, setQaTitle] = useState('');
  const [qaBody, setQaBody] = useState('');
  const [qaTopic, setQaTopic] = useState('General');
  const [ansInputs, setAnsInputs] = useState<Record<string, string>>({});

  // Poll Arena
  const [polls, setPolls] = useState<StandalonePollRecord[]>([]);
  const [pollQ, setPollQ] = useState('');
  const [pollOptA, setPollOptA] = useState('');
  const [pollOptB, setPollOptB] = useState('');
  const [pollOptC, setPollOptC] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadTabData = useCallback(async () => {
    setError(null);
    try {
      if (tab === 'map') {
        const res = await ecosystemApi.getCommunityMap();
        setMapData(res);
      } else if (tab === 'holo') {
        const res = await ecosystemApi.getHoloRooms();
        setHoloRooms(res.rooms);
      } else if (tab === 'timeline' || tab === 'newsroom') {
        const res = await ecosystemApi.getTimeline(tab === 'newsroom' ? 'newsroom' : 'community');
        setPosts(res.posts);
      } else if (tab === 'qa') {
        const res = await ecosystemApi.getQaQuestions();
        setQuestions(res.questions);
      } else if (tab === 'polls') {
        const res = await ecosystemApi.getPolls();
        setPolls(res.polls);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load section.');
    }
  }, [tab]);

  useEffect(() => {
    if (tab !== 'discover' && tab !== 'events_hub') {
      void loadTabData();
    }
  }, [tab, loadTabData]);

  if (tab === 'discover') {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <SubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />
        <div className="flex-1 overflow-hidden flex flex-col">
          <DiscoverServersView
            onJoinedServer={(serverId) => onServerJoined(serverId)}
            onOpenServer={(serverId) => onServerJoined(serverId)}
          />
        </div>
      </div>
    );
  }

  if (tab === 'events_hub') {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <SubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />
        <div className="flex-1 overflow-hidden flex flex-col">
          <CommunityHub
            currentUser={currentUser}
            servers={servers}
            onOpenMobileNav={onOpenMobileNav}
            onUserUpdated={onUserUpdated}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col nx-bg-canvas min-w-0 h-full overflow-hidden">
      <SubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {error && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">
            {notice}
          </div>
        )}

        {/* (2) Community Map */}
        {tab === 'map' && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg nx-text">Public Community Map</h2>
              <p className="text-xs nx-muted">
                Explore active public NEXORA communities across ecosystem regions. Private servers remain hidden.
              </p>
            </div>
            <div className="relative h-[340px] sm:h-[400px] rounded-2xl border nx-border bg-gradient-to-br from-[#0F172A] via-[#13192B] to-[#111214] overflow-hidden">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 1px 1px, rgba(34,211,238,0.45) 1px, transparent 0)',
                  backgroundSize: '28px 28px',
                }}
              />
              {mapData?.regions.map((r) => (
                <div
                  key={r.id}
                  style={{ left: `${r.x}%`, top: `${r.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-mono-tabular uppercase tracking-wider text-cyan-300/60 pointer-events-none"
                >
                  {r.name}
                </div>
              ))}
              {mapData?.communities.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedMapNode(c.id)}
                  style={{ left: `${c.x}%`, top: `${c.y}%`, borderColor: c.iconColor }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-xl bg-[#18191D]/90 border-2 text-left shadow-lg transition-transform hover:scale-105 cursor-pointer ${
                    selectedMapNode === c.id ? 'ring-2 ring-[#22D3EE]' : ''
                  }`}
                >
                  <div className="text-xs font-semibold text-white whitespace-nowrap">{c.name}</div>
                  <div className="text-[10px] font-mono-tabular text-cyan-300">{c.memberCount} members</div>
                </button>
              ))}
              {mapData && mapData.communities.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-400">
                  No public communities listed yet. Set a server to Public in Server Studio to appear here.
                </div>
              )}
            </div>
          </div>
        )}

        {/* (1) Holo Rooms */}
        {tab === 'holo' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  try {
                    const res = await ecosystemApi.createHoloRoom({
                      title: holoTitle,
                      visibility: holoVis,
                      activeActivity: holoActivity,
                    });
                    setHoloTitle('');
                    setHoloRooms((prev) => [res.room, ...prev]);
                    setActiveHolo(res.room);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to launch Holo Room.');
                  }
                }}
                className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
              >
                <h3 className="font-display font-bold text-sm nx-text flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#22D3EE]" />
                  <span>Open Holo Room</span>
                </h3>
                <input
                  type="text"
                  value={holoTitle}
                  onChange={(e) => setHoloTitle(e.target.value)}
                  placeholder="Room name (e.g. Late Night Study)..."
                  className="w-full min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text focus:outline-none focus:border-[#6D5DF6]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={holoActivity}
                    onChange={(e) => setHoloActivity(e.target.value as HoloRoomRecord['activeActivity'])}
                    className="min-h-[40px] px-2.5 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                  >
                    <option value="chill">Chill Lounge</option>
                    <option value="study">Study Focus</option>
                    <option value="watch">Watch</option>
                    <option value="music">Music</option>
                    <option value="gaming">Gaming</option>
                  </select>
                  <select
                    value={holoVis}
                    onChange={(e) => setHoloVis(e.target.value as 'public' | 'private')}
                    className="min-h-[40px] px-2.5 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private (Code)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer"
                >
                  Create Holo Room
                </button>
              </form>

              <div className="space-y-2">
                {holoRooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await ecosystemApi.joinHoloRoom(r.id, holoInviteInput || undefined);
                        setActiveHolo(res.room);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to join room.');
                      }
                    }}
                    className={`w-full p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      activeHolo?.id === r.id
                        ? 'nx-bg-elevated border-[#6D5DF6]'
                        : 'nx-bg-surface nx-border hover:border-[#6D5DF6]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold nx-text truncate">{r.title}</span>
                      {r.visibility === 'private' && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] nx-muted mt-1 font-mono-tabular">
                      Host: {r.hostUsername} · {r.activeActivity} · {r.participantIds.length} inside
                    </div>
                  </button>
                ))}
                {holoRooms.length === 0 && (
                  <div className="p-4 rounded-xl nx-bg-surface border nx-border text-xs nx-muted">
                    No active Holo Rooms yet. Start one above!
                  </div>
                )}
                <input
                  type="text"
                  value={holoInviteInput}
                  onChange={(e) => setHoloInviteInput(e.target.value)}
                  placeholder="Private room code (if invited)..."
                  className="w-full min-h-[38px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
              </div>
            </div>

            <div className="lg:col-span-2 rounded-2xl nx-bg-surface border nx-border p-4 flex flex-col min-h-[380px]">
              {activeHolo ? (
                <>
                  <div className="flex items-center justify-between gap-3 pb-3 border-b nx-border">
                    <div>
                      <h3 className="font-display font-bold text-base nx-text">{activeHolo.title}</h3>
                      <div className="text-xs nx-muted font-mono-tabular">
                        Activity: {activeHolo.activeActivity} · Invite Code: {activeHolo.inviteCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await ecosystemApi.leaveHoloRoom(activeHolo.id);
                        setActiveHolo(null);
                        void loadTabData();
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-rose-500/15 text-rose-400 text-xs font-semibold cursor-pointer"
                    >
                      Leave Room
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto py-3 space-y-2.5 max-h-[300px]">
                    {activeHolo.messages.length === 0 ? (
                      <p className="text-xs nx-muted">Room live! Say hello to participants.</p>
                    ) : (
                      activeHolo.messages.map((m) => (
                        <div key={m.id} className="p-2.5 rounded-xl nx-bg-elevated text-xs">
                          <span className="font-semibold text-[#22D3EE] mr-2">{m.username}</span>
                          <span className="nx-text">{m.content}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!holoMsgInput.trim()) return;
                      const res = await ecosystemApi.sendHoloRoomMessage(activeHolo.id, holoMsgInput);
                      setHoloMsgInput('');
                      setActiveHolo(res.room);
                    }}
                    className="pt-3 border-t nx-border flex gap-2"
                  >
                    <input
                      type="text"
                      value={holoMsgInput}
                      onChange={(e) => setHoloMsgInput(e.target.value)}
                      placeholder="Send message in Holo Room..."
                      className="flex-1 min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                    >
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs nx-muted">
                  Select or create a Holo Room on the left to enter the live space.
                </div>
              )}
            </div>
          </div>
        )}

        {/* (5) Community Timeline & (32) NEXORA Newsroom */}
        {(tab === 'timeline' || tab === 'newsroom') && (
          <div className="max-w-3xl space-y-4">
            {(tab === 'timeline' || currentUser.isVerifiedOwner || currentUser.platformRole === 'moderator') && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  try {
                    const res = await ecosystemApi.createTimelinePost({
                      scope: tab === 'newsroom' ? 'newsroom' : 'community',
                      title: postTitle,
                      body: postBody,
                    });
                    setPosts((prev) => [res.post, ...prev]);
                    setPostTitle('');
                    setPostBody('');
                    setNotice(tab === 'newsroom' ? 'Published to NEXORA Newsroom.' : 'Posted to Community Timeline.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to publish post.');
                  }
                }}
                className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
              >
                <h3 className="font-display font-bold text-sm nx-text">
                  {tab === 'newsroom' ? 'Publish Official Newsroom Bulletin' : 'Share to Community Timeline'}
                </h3>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Headline..."
                  className="w-full min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                />
                <textarea
                  rows={3}
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder="Write your update or announcement..."
                  className="w-full p-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer"
                >
                  Publish Post
                </button>
              </form>
            )}

            <div className="space-y-3">
              {posts.map((p) => (
                <article key={p.id} className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
                  <div className="flex items-center justify-between text-xs nx-muted">
                    <span className="font-semibold nx-text">{p.authorUsername} · {p.category}</span>
                    <span className="font-mono-tabular">{new Date(p.createdAt).toLocaleDateString()}</span>
                  </div>
                  <h4 className="font-display font-bold text-base nx-text">{p.title}</h4>
                  <p className="text-sm nx-muted whitespace-pre-wrap">{p.body}</p>
                  <div className="flex items-center gap-4 pt-2 border-t nx-border text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await ecosystemApi.likeTimelinePost(p.id);
                        setPosts((prev) => prev.map((x) => (x.id === p.id ? res.post : x)));
                      }}
                      className={`flex items-center gap-1.5 cursor-pointer ${
                        p.likedByIds.includes(currentUser.id) ? 'text-rose-400 font-semibold' : 'nx-muted'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span className="font-mono-tabular">{p.likedByIds.length}</span>
                    </button>
                    <span className="nx-muted font-mono-tabular">{p.comments.length} comments</span>
                  </div>
                  <div className="space-y-2">
                    {p.comments.map((c) => (
                      <div key={c.id} className="px-3 py-2 rounded-xl nx-bg-elevated text-xs">
                        <strong className="text-[#22D3EE] mr-2">{c.username}</strong>
                        <span className="nx-text">{c.text}</span>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentInputs[p.id] || ''}
                        onChange={(e) => setCommentInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="Add a comment..."
                        className="flex-1 min-h-[38px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const text = (commentInputs[p.id] || '').trim();
                          if (!text) return;
                          const res = await ecosystemApi.commentTimelinePost(p.id, text);
                          setPosts((prev) => prev.map((x) => (x.id === p.id ? res.post : x)));
                          setCommentInputs((prev) => ({ ...prev, [p.id]: '' }));
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* (6) Q&A Arena */}
        {tab === 'qa' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.createQaQuestion({ title: qaTitle, body: qaBody, topic: qaTopic });
                  setQuestions((prev) => [res.question, ...prev]);
                  setQaTitle('');
                  setQaBody('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to post question.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
            >
              <h3 className="font-display font-bold text-sm nx-text flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#22D3EE]" />
                <span>Ask the Community (Q&A Arena)</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={qaTitle}
                  onChange={(e) => setQaTitle(e.target.value)}
                  placeholder="Question title..."
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                />
                <input
                  type="text"
                  value={qaTopic}
                  onChange={(e) => setQaTopic(e.target.value)}
                  placeholder="Topic (e.g. Coding)"
                  className="min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                />
              </div>
              <textarea
                rows={2}
                value={qaBody}
                onChange={(e) => setQaBody(e.target.value)}
                placeholder="Describe what you need help solving..."
                className="w-full p-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                Post Question
              </button>
            </form>

            {questions.map((q) => (
              <div key={q.id} className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] nx-muted">
                      {q.topic} · asked by {q.authorUsername}
                    </div>
                    <h4 className="font-display font-bold text-base nx-text">{q.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await ecosystemApi.upvoteQaQuestion(q.id);
                      setQuestions((prev) => prev.map((x) => (x.id === q.id ? res.question : x)));
                    }}
                    className="min-h-[36px] px-3 rounded-xl nx-bg-elevated border nx-border text-xs font-mono-tabular flex items-center gap-1.5 cursor-pointer"
                  >
                    <ThumbsUp className="w-3.5 h-3.5 text-[#22D3EE]" />
                    <span>{q.upvoterIds.length}</span>
                  </button>
                </div>
                <p className="text-sm nx-muted">{q.body}</p>
                <div className="space-y-2 pt-2 border-t nx-border">
                  {q.answers.map((a) => (
                    <div
                      key={a.id}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        a.isAccepted ? 'bg-emerald-500/10 border-emerald-500/40' : 'nx-bg-elevated nx-border'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#22D3EE]">{a.authorUsername}</span>
                        {a.isAccepted ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Accepted Solution
                          </span>
                        ) : (
                          q.authorId === currentUser.id && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await ecosystemApi.acceptQaAnswer(q.id, a.id);
                                setQuestions((prev) => prev.map((x) => (x.id === q.id ? res.question : x)));
                              }}
                              className="text-emerald-400 hover:underline cursor-pointer"
                            >
                              Mark Accepted (+45 XP)
                            </button>
                          )
                        )}
                      </div>
                      <p className="nx-text">{a.body}</p>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ansInputs[q.id] || ''}
                      onChange={(e) => setAnsInputs((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Write a helpful answer..."
                      className="flex-1 min-h-[38px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const txt = (ansInputs[q.id] || '').trim();
                        if (!txt) return;
                        const res = await ecosystemApi.answerQaQuestion(q.id, txt);
                        setQuestions((prev) => prev.map((x) => (x.id === q.id ? res.question : x)));
                        setAnsInputs((prev) => ({ ...prev, [q.id]: '' }));
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                    >
                      Answer
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* (34) Poll Arena */}
        {tab === 'polls' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const opts = [pollOptA, pollOptB, pollOptC].map((x) => x.trim()).filter(Boolean);
                  const res = await ecosystemApi.createPoll({ question: pollQ, options: opts });
                  setPolls((prev) => [res.poll, ...prev]);
                  setPollQ('');
                  setPollOptA('');
                  setPollOptB('');
                  setPollOptC('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to create poll.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
            >
              <h3 className="font-display font-bold text-sm nx-text flex items-center gap-2">
                <Vote className="w-4 h-4 text-[#22D3EE]" />
                <span>Create Community Poll</span>
              </h3>
              <input
                type="text"
                value={pollQ}
                onChange={(e) => setPollQ(e.target.value)}
                placeholder="Ask a question..."
                className="w-full min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={pollOptA}
                  onChange={(e) => setPollOptA(e.target.value)}
                  placeholder="Option 1"
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
                <input
                  type="text"
                  value={pollOptB}
                  onChange={(e) => setPollOptB(e.target.value)}
                  placeholder="Option 2"
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
                <input
                  type="text"
                  value={pollOptC}
                  onChange={(e) => setPollOptC(e.target.value)}
                  placeholder="Option 3 (optional)"
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                Launch Poll
              </button>
            </form>

            {polls.map((poll) => {
              const total = poll.options.reduce((s, o) => s + o.voterIds.length, 0);
              return (
                <div key={poll.id} className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display font-bold text-sm nx-text">{poll.question}</h4>
                    <span className="text-[11px] font-mono-tabular nx-muted">
                      {poll.closed ? 'Closed' : `${total} votes`}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {poll.options.map((opt) => {
                      const pct = total > 0 ? Math.round((opt.voterIds.length / total) * 100) : 0;
                      const voted = opt.voterIds.includes(currentUser.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={poll.closed}
                          onClick={async () => {
                            const res = await ecosystemApi.votePoll(poll.id, opt.id);
                            setPolls((prev) => prev.map((x) => (x.id === poll.id ? res.poll : x)));
                          }}
                          className={`w-full p-2.5 rounded-xl border text-left text-xs flex items-center justify-between cursor-pointer ${
                            voted ? 'border-[#6D5DF6] bg-[#6D5DF6]/15' : 'nx-bg-elevated nx-border'
                          }`}
                        >
                          <span className="nx-text font-medium">{opt.text}</span>
                          <span className="font-mono-tabular text-[#22D3EE]">
                            {opt.voterIds.length} ({pct}%)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SubHeader({
  tab,
  setTab,
  onOpenMobileNav,
}: {
  tab: TabId;
  setTab: (t: TabId) => void;
  onOpenMobileNav: () => void;
}) {
  const tabs: Array<{ id: TabId; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'map', label: 'Map', icon: Globe },
    { id: 'holo', label: 'Holo Rooms', icon: Radio },
    { id: 'timeline', label: 'Timeline', icon: Layers },
    { id: 'newsroom', label: 'Newsroom', icon: Newspaper },
    { id: 'qa', label: 'Q&A Arena', icon: HelpCircle },
    { id: 'polls', label: 'Polls', icon: Vote },
    { id: 'events_hub', label: 'XP & Events', icon: Trophy },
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
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
              active ? 'bg-[#6D5DF6] text-white' : 'nx-bg-elevated nx-muted hover:nx-text'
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
