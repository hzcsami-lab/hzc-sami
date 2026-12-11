import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  BookOpen,
  Compass,
  FileText,
  Menu,
  Palette,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  AiMeetingNoteRecord,
  PublicUser,
  ServerRecord,
  UserAiBotRecord,
} from '../types';
import { EduAiView } from './EduAiView';

type AiTab = 'companion' | 'study_ai' | 'meeting_notes' | 'bots' | 'creative' | 'recommendations';

interface AiEcosystemViewProps {
  currentUser: PublicUser;
  servers: ServerRecord[];
  onOpenMobileNav: () => void;
  initialTab?: AiTab;
}

export function AiEcosystemView({
  currentUser,
  servers,
  onOpenMobileNav,
  initialTab = 'companion',
}: AiEcosystemViewProps) {
  const [tab, setTab] = useState<AiTab>(initialTab);
  const [error, setError] = useState<string | null>(null);

  // Companion
  const [compMode, setCompMode] = useState('productivity');
  const [compInput, setCompInput] = useState('');
  const [compLog, setCompLog] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);
  const [compBusy, setCompBusy] = useState(false);

  // Meeting Notes
  const [notes, setNotes] = useState<AiMeetingNoteRecord[]>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteTranscript, setNoteTranscript] = useState('');
  const [noteConsented, setNoteConsented] = useState(false);

  // Bot Builder
  const [bots, setBots] = useState<UserAiBotRecord[]>([]);
  const [botName, setBotName] = useState('');
  const [botServerId, setBotServerId] = useState(servers.find((s) => s.ownerId === currentUser.id)?.id || '');
  const [botTriggerType, setBotTriggerType] = useState<UserAiBotRecord['triggerType']>('prefix');
  const [botTriggerValue, setBotTriggerValue] = useState('!rules');
  const [botTemplate, setBotTemplate] = useState('Welcome {user} to {server}! Check our pinned rules.');
  const [botAiEnhance, setBotAiEnhance] = useState(false);

  // Creative Studio
  const [creativePrompt, setCreativePrompt] = useState('');
  const [creativeKind, setCreativeKind] = useState('banner');
  const [creativeOut, setCreativeOut] = useState<{
    configured: boolean;
    notice: string;
    designBrief: string;
    prompt: string;
  } | null>(null);

  // Recommendations
  const [recs, setRecs] = useState<Awaited<ReturnType<typeof ecosystemApi.getRecommendations>> | null>(null);

  const loadTab = useCallback(async () => {
    setError(null);
    try {
      if (tab === 'meeting_notes') {
        const res = await ecosystemApi.getMeetingNotes();
        setNotes(res.notes);
      } else if (tab === 'bots') {
        const res = await ecosystemApi.getAiBots();
        setBots(res.bots);
      } else if (tab === 'recommendations') {
        const res = await ecosystemApi.getRecommendations();
        setRecs(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI section.');
    }
  }, [tab]);

  useEffect(() => {
    if (tab !== 'study_ai' && tab !== 'companion' && tab !== 'creative') void loadTab();
  }, [tab, loadTab]);

  if (tab === 'study_ai') {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <AiSubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />
        <div className="flex-1 overflow-hidden flex flex-col">
          <EduAiView />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col nx-bg-canvas min-w-0 h-full overflow-hidden">
      <AiSubHeader tab={tab} setTab={setTab} onOpenMobileNav={onOpenMobileNav} />

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {error && <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">{error}</div>}

        {/* (13) AI Companion */}
        {tab === 'companion' && (
          <div className="max-w-3xl space-y-4">
            <div className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base nx-text">NEXORA Personal AI Companion</h2>
                <select
                  value={compMode}
                  onChange={(e) => setCompMode(e.target.value)}
                  className="min-h-[36px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                >
                  <option value="productivity">Productivity Mode</option>
                  <option value="study">Study Helper Mode</option>
                  <option value="community">Community Architect Mode</option>
                </select>
              </div>
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto">
                {compLog.length === 0 ? (
                  <p className="text-xs nx-muted">Ask your companion to draft announcements, organize tasks, or plan projects.</p>
                ) : (
                  compLog.map((item, idx) => (
                    <div key={idx} className={`p-3 rounded-xl text-sm whitespace-pre-wrap ${item.role === 'user' ? 'bg-[#6D5DF6]/15 nx-text' : 'nx-bg-elevated nx-text'}`}>
                      <div className="text-[10px] font-mono-tabular uppercase nx-muted mb-1">{item.role === 'user' ? currentUser.username : 'NEXORA Companion'}</div>
                      {item.text}
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!compInput.trim() || compBusy) return;
                  const msg = compInput.trim();
                  setCompLog((prev) => [...prev, { role: 'user', text: msg }]);
                  setCompInput('');
                  setCompBusy(true);
                  setError(null);
                  try {
                    const res = await ecosystemApi.askCompanion(msg, compMode);
                    setCompLog((prev) => [...prev, { role: 'ai', text: res.reply }]);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'AI Companion unavailable.');
                  } finally {
                    setCompBusy(false);
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={compInput}
                  onChange={(e) => setCompInput(e.target.value)}
                  placeholder="Ask anything..."
                  className="flex-1 min-h-[44px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                />
                <button
                  type="submit"
                  disabled={compBusy}
                  className="min-h-[44px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{compBusy ? 'Thinking...' : 'Ask'}</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* (14) Consent-Gated AI Meeting Notes */}
        {tab === 'meeting_notes' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.createMeetingNote({
                    title: noteTitle,
                    transcript: noteTranscript,
                    allParticipantsConsented: noteConsented,
                  });
                  setNotes((prev) => [res.note, ...prev]);
                  setNoteTitle('');
                  setNoteTranscript('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to summarize meeting.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
            >
              <h3 className="font-display font-bold text-sm nx-text">Consent-Verified Meeting Notes</h3>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Meeting title..."
                className="w-full min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <textarea
                rows={4}
                value={noteTranscript}
                onChange={(e) => setNoteTranscript(e.target.value)}
                placeholder="Paste consented call or meeting transcript..."
                className="w-full p-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
              />
              <label className="flex items-center gap-2 text-xs nx-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={noteConsented}
                  onChange={(e) => setNoteConsented(e.target.checked)}
                />
                <span>I confirm all participants explicitly consented to summarize this transcript.</span>
              </label>
              <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                Summarize & Extract Action Items
              </button>
            </form>
            {notes.map((n) => (
              <div key={n.id} className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-2">
                <div className="font-display font-bold text-sm nx-text">{n.title}</div>
                <p className="text-xs nx-muted whitespace-pre-wrap">{n.summary}</p>
              </div>
            ))}
          </div>
        )}

        {/* (15) No-Code AI Bot Builder */}
        {tab === 'bots' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.createAiBot({
                    name: botName,
                    serverId: botServerId,
                    triggerType: botTriggerType,
                    triggerValue: botTriggerValue,
                    responseTemplate: botTemplate,
                    useAiEnhance: botAiEnhance,
                  });
                  setBots((prev) => [res.bot, ...prev]);
                  setBotName('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to create bot.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
            >
              <h3 className="font-display font-bold text-sm nx-text">No-Code Server Bot Builder</h3>
              <p className="text-xs nx-muted">
                Bots automatically respond inside your owned servers when members trigger their prefix or keyword.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={botName}
                  onChange={(e) => setBotName(e.target.value)}
                  placeholder="Bot Name (e.g. GuideBot)"
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
                <select
                  value={botServerId}
                  onChange={(e) => setBotServerId(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                >
                  <option value="">Select Server You Own...</option>
                  {servers
                    .filter((s) => s.ownerId === currentUser.id || currentUser.isVerifiedOwner)
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </select>
                <select
                  value={botTriggerType}
                  onChange={(e) => setBotTriggerType(e.target.value as UserAiBotRecord['triggerType'])}
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                >
                  <option value="prefix">Starts With Prefix</option>
                  <option value="keyword">Contains Keyword</option>
                </select>
                <input
                  type="text"
                  value={botTriggerValue}
                  onChange={(e) => setBotTriggerValue(e.target.value)}
                  placeholder="Trigger (e.g. !rules)"
                  className="min-h-[40px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                />
              </div>
              <textarea
                rows={2}
                value={botTemplate}
                onChange={(e) => setBotTemplate(e.target.value)}
                placeholder="Template response ({user}, {server} supported)..."
                className="w-full p-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
              />
              <label className="flex items-center gap-2 text-xs nx-text cursor-pointer">
                <input type="checkbox" checked={botAiEnhance} onChange={(e) => setBotAiEnhance(e.target.checked)} />
                <span>Enhance reply using Gemini AI when configured</span>
              </label>
              <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer">
                Deploy Bot
              </button>
            </form>

            {bots.map((b) => (
              <div key={b.id} className="p-4 rounded-2xl nx-bg-surface border nx-border flex items-center justify-between gap-3">
                <div>
                  <div className="font-display font-bold text-sm nx-text">{b.name}</div>
                  <div className="text-xs nx-muted font-mono-tabular">
                    {b.triggerType}: "{b.triggerValue}" · Triggers: {b.triggerCount}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await ecosystemApi.updateAiBot(b.id, { enabled: !b.enabled });
                      setBots((prev) => prev.map((x) => (x.id === b.id ? res.bot : x)));
                    }}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                      b.enabled ? 'bg-emerald-600 text-white' : 'nx-bg-elevated nx-muted'
                    }`}
                  >
                    {b.enabled ? 'Enabled' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await ecosystemApi.deleteAiBot(b.id);
                      setBots((prev) => prev.filter((x) => x.id !== b.id));
                    }}
                    className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* (16) AI Creative Studio */}
        {tab === 'creative' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.generateCreativeConcept(creativePrompt, creativeKind);
                  setCreativeOut(res);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to run Creative Studio.');
                }
              }}
              className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3"
            >
              <h3 className="font-display font-bold text-sm nx-text">AI Creative Studio</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={creativePrompt}
                  onChange={(e) => setCreativePrompt(e.target.value)}
                  placeholder="Describe emblem, banner, or poster..."
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-sm nx-text"
                />
                <select
                  value={creativeKind}
                  onChange={(e) => setCreativeKind(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl nx-bg-input border nx-border text-xs nx-text"
                >
                  <option value="banner">Profile Banner</option>
                  <option value="emblem">Clan Emblem</option>
                  <option value="poster">Event Poster</option>
                </select>
              </div>
              <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#06B6D4] text-white text-xs font-semibold cursor-pointer">
                Generate Concept & Vector Preview
              </button>
            </form>
            {creativeOut && (
              <div className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
                <div className="text-xs text-amber-300">{creativeOut.notice}</div>
                <div className="h-32 rounded-xl bg-gradient-to-r from-[#6D5DF6] via-[#3B82F6] to-[#06B6D4] p-5 flex items-end justify-between text-white">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider opacity-80">NEXORA VECTOR PREVIEW</div>
                    <div className="font-display font-bold text-lg">{creativeOut.prompt}</div>
                  </div>
                </div>
                <pre className="text-xs nx-muted whitespace-pre-wrap font-sans">{creativeOut.designBrief}</pre>
              </div>
            )}
          </div>
        )}

        {/* (18) Smart Recommendations */}
        {tab === 'recommendations' && recs && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
            <div className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
              <h3 className="font-display font-bold text-sm nx-text">Recommended Public Communities</h3>
              {recs.suggestedServers.map((s) => (
                <div key={s.id} className="p-3 rounded-xl nx-bg-elevated flex items-center justify-between text-xs">
                  <span className="font-semibold nx-text">{s.name} ({s.category})</span>
                  <span className="font-mono-tabular text-[#22D3EE]">{s.memberCount} members</span>
                </div>
              ))}
              {recs.suggestedServers.length === 0 && <p className="text-xs nx-muted">You are already in every public server!</p>}
            </div>
            <div className="p-4 rounded-2xl nx-bg-surface border nx-border space-y-3">
              <h3 className="font-display font-bold text-sm nx-text">Suggested Mini Apps</h3>
              {recs.suggestedApps.map((a) => (
                <div key={a.id} className="p-3 rounded-xl nx-bg-elevated text-xs">
                  <div className="font-semibold nx-text">{a.name}</div>
                  <div className="nx-muted">{a.tagline}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AiSubHeader({
  tab,
  setTab,
  onOpenMobileNav,
}: {
  tab: AiTab;
  setTab: (t: AiTab) => void;
  onOpenMobileNav: () => void;
}) {
  const tabs: Array<{ id: AiTab; label: string; icon: typeof Sparkles }> = [
    { id: 'companion', label: 'AI Companion', icon: Sparkles },
    { id: 'study_ai', label: 'Study AI Tutor', icon: BookOpen },
    { id: 'meeting_notes', label: 'Meeting Notes', icon: FileText },
    { id: 'bots', label: 'AI Bot Builder', icon: Bot },
    { id: 'creative', label: 'Creative Studio', icon: Palette },
    { id: 'recommendations', label: 'Recommendations', icon: Compass },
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
