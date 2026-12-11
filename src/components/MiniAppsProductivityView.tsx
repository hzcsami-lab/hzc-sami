import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AppWindow,
  Calendar,
  CheckCircle2,
  Code2,
  FolderKanban,
  KeyRound,
  LayoutGrid,
  Menu,
  Play,
  Plus,
  Send,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type {
  CalendarEventRecord,
  CollabWorkspaceRecord,
  DeveloperApiKeyRecord,
  MiniAppRecord,
  PublicUser,
  UserUiPreferences,
} from '../types';

type ProdTab = 'store' | 'collab' | 'nexora_os' | 'calendar' | 'life' | 'developer';

interface MiniAppsProductivityViewProps {
  currentUser: PublicUser;
  uiPrefs: UserUiPreferences;
  onUiPrefsUpdated: (prefs: UserUiPreferences) => void;
  onOpenMobileNav: () => void;
  initialTab?: ProdTab;
}

function BuiltinToolRunner({
  toolKey,
  onClose,
}: {
  toolKey: NonNullable<MiniAppRecord['builtinKey']>;
  onClose: () => void;
}) {
  // Pomodoro
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  // Scratchpad
  const [padText, setPadText] = useState(() => localStorage.getItem('nexora_scratchpad') || '');

  // Budget splitter
  const [totalBdt, setTotalBdt] = useState('1200');
  const [peopleCount, setPeopleCount] = useState('4');

  // Unit converter
  const [mbValue, setMbValue] = useState('50');

  useEffect(() => {
    if (!running || toolKey !== 'pomodoro') return;
    const t = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [running, toolKey]);

  return (
    <div className="p-5 rounded-2xl bg-[#16171B] border border-[#22D3EE]/35 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
          <Timer className="w-4 h-4 text-[#22D3EE]" />
          <span>
            {toolKey === 'pomodoro'
              ? 'Focus Pomodoro Timer'
              : toolKey === 'markdown_pad'
              ? 'Quick Scratchpad'
              : toolKey === 'budget_calc'
              ? 'Squad Split Calculator'
              : 'Unit & Data Lab'}
          </span>
        </div>
        <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {toolKey === 'pomodoro' && (
        <div className="flex flex-wrap items-center gap-4">
          <div className="font-display text-4xl font-bold font-mono-tabular text-[#22D3EE]">
            {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
            {String(secondsLeft % 60).padStart(2, '0')}
          </div>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
          >
            {running ? 'Pause' : 'Start Focus'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(25 * 60);
            }}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-zinc-300 cursor-pointer"
          >
            Reset 25m
          </button>
        </div>
      )}

      {toolKey === 'markdown_pad' && (
        <textarea
          rows={6}
          value={padText}
          onChange={(e) => {
            setPadText(e.target.value);
            localStorage.setItem('nexora_scratchpad', e.target.value);
          }}
          placeholder="Write quick ideas, checklists, or snippets..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
        />
      )}

      {toolKey === 'budget_calc' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-zinc-400 block mb-1">Total Pool (BDT)</label>
            <input
              type="number"
              value={totalBdt}
              onChange={(e) => setTotalBdt(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
            />
          </div>
          <div>
            <label className="text-zinc-400 block mb-1">Squad Members</label>
            <input
              type="number"
              min={1}
              value={peopleCount}
              onChange={(e) => setPeopleCount(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
            />
          </div>
          <div className="p-3 rounded-xl bg-[#111214] border border-white/[0.06]">
            <div className="text-zinc-400">Per Person Share</div>
            <div className="font-display font-bold text-xl font-mono-tabular text-[#22D3EE]">
              ৳{((Number(totalBdt) || 0) / Math.max(1, Number(peopleCount) || 1)).toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {toolKey === 'unit_conv' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-zinc-400 block mb-1">Megabytes (MB)</label>
            <input
              type="number"
              value={mbValue}
              onChange={(e) => setMbValue(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
            />
          </div>
          <div className="p-3 rounded-xl bg-[#111214] border border-white/[0.06]">
            <div className="text-zinc-400">Kilobytes (KB)</div>
            <div className="font-display font-bold text-lg font-mono-tabular text-white">
              {((Number(mbValue) || 0) * 1024).toLocaleString()} KB
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#111214] border border-white/[0.06]">
            <div className="text-zinc-400">Gigabytes (GB)</div>
            <div className="font-display font-bold text-lg font-mono-tabular text-[#22D3EE]">
              {((Number(mbValue) || 0) / 1024).toFixed(4)} GB
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function MiniAppsProductivityView({
  currentUser,
  uiPrefs,
  onUiPrefsUpdated,
  onOpenMobileNav,
  initialTab = 'store',
}: MiniAppsProductivityViewProps) {
  const [tab, setTab] = useState<ProdTab>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Mini Apps
  const [apps, setApps] = useState<MiniAppRecord[]>([]);
  const [activeBuiltin, setActiveBuiltin] = useState<MiniAppRecord['builtinKey'] | null>(null);
  const [appName, setAppName] = useState('');
  const [appTagline, setAppTagline] = useState('');
  const [appCategory, setAppCategory] = useState<MiniAppRecord['category']>('Productivity');
  const [appUrl, setAppUrl] = useState('');

  // Collab Workspace
  const [workspaces, setWorkspaces] = useState<CollabWorkspaceRecord[]>([]);
  const [selectedWsId, setSelectedWsId] = useState<string | null>(null);
  const [wsTitle, setWsTitle] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [inviteCollab, setInviteCollab] = useState('');

  // Calendar
  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [calTitle, setCalTitle] = useState('');
  const [calCat, setCalCat] = useState<CalendarEventRecord['category']>('reminder');
  const [calDate, setCalDate] = useState('');

  // Life Dashboard
  const [life, setLife] = useState<{
    balanceBdt: number;
    xp: number;
    level: number;
    streakDays: number;
    openTasks: number;
    upcomingCalendar: CalendarEventRecord[];
    cloudUsedBytes: number;
    cloudQuotaBytes: number;
    unreadNotifications: number;
  } | null>(null);

  // Developer Hub
  const [devKeys, setDevKeys] = useState<DeveloperApiKeyRecord[]>([]);
  const [keyName, setKeyName] = useState('');
  const [keyWebhook, setKeyWebhook] = useState('');
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [testWebhookUrl, setTestWebhookUrl] = useState('');

  const loadTab = useCallback(async () => {
    setError(null);
    try {
      if (tab === 'store') {
        const res = await ecosystemApi.getMiniApps();
        setApps(res.apps);
      } else if (tab === 'collab') {
        const res = await ecosystemApi.getWorkspaces();
        setWorkspaces(res.workspaces);
        if (!selectedWsId && res.workspaces[0]) setSelectedWsId(res.workspaces[0].id);
      } else if (tab === 'calendar') {
        const res = await ecosystemApi.getCalendarEvents();
        setEvents(res.events);
      } else if (tab === 'life' || tab === 'nexora_os') {
        const res = await ecosystemApi.getLifeDashboard();
        setLife(res);
      } else if (tab === 'developer') {
        const res = await ecosystemApi.getDevApiKeys();
        setDevKeys(res.keys);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load section.');
    }
  }, [tab, selectedWsId]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  async function handleLaunchMiniApp(app: MiniAppRecord) {
    setError(null);
    try {
      const res = await ecosystemApi.launchMiniApp(app.id);
      setApps((prev) => prev.map((a) => (a.id === app.id ? res.app : a)));
      if (app.launchMode === 'builtin_tool' && app.builtinKey) {
        setActiveBuiltin(app.builtinKey);
      } else if (app.launchUrl) {
        window.open(app.launchUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch mini app.');
    }
  }

  async function handleSubmitMiniApp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.submitMiniApp({
        name: appName,
        tagline: appTagline,
        description: appTagline,
        category: appCategory,
        launchUrl: appUrl,
      });
      setApps((prev) => [res.app, ...prev]);
      setAppName('');
      setAppTagline('');
      setAppUrl('');
      setNotice(
        res.app.status === 'APPROVED'
          ? `Mini app "${res.app.name}" published!`
          : `Submitted "${res.app.name}" for Owner approval.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mini app submission failed.');
    }
  }

  const activeWs = workspaces.find((w) => w.id === selectedWsId) || workspaces[0] || null;

  async function handleToggleOsWidget(widgetId: string) {
    const exists = uiPrefs.osWidgetIds.includes(widgetId);
    const next = exists
      ? uiPrefs.osWidgetIds.filter((x) => x !== widgetId)
      : [...uiPrefs.osWidgetIds, widgetId];
    const res = await ecosystemApi.updatePreferences({ osWidgetIds: next });
    onUiPrefsUpdated(res.preferences);
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      <header className="h-[52px] shrink-0 px-3 sm:px-5 border-b border-white/[0.06] bg-[#16171B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <AppWindow className="w-4 h-4 text-[#22D3EE] shrink-0" />
          <h1 className="font-display font-bold text-sm sm:text-base text-white truncate">
            Mini Apps & Productivity Suite
          </h1>
        </div>
      </header>

      <div className="px-4 py-2.5 bg-[#16171B] border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto">
        {[
          { id: 'store', label: 'Mini App Store', icon: AppWindow },
          { id: 'collab', label: 'Collab Workspace', icon: FolderKanban },
          { id: 'nexora_os', label: 'NEXORA OS', icon: LayoutGrid },
          { id: 'calendar', label: 'Smart Calendar', icon: Calendar },
          { id: 'life', label: 'Life Dashboard', icon: Activity },
          { id: 'developer', label: 'Developer Hub', icon: Code2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as ProdTab)}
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

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 max-w-5xl w-full mx-auto">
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

        {tab === 'store' && (
          <div className="space-y-6">
            {activeBuiltin && (
              <BuiltinToolRunner toolKey={activeBuiltin} onClose={() => setActiveBuiltin(null)} />
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {apps.map((app) => (
                <div
                  key={app.id}
                  className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-white">{app.name}</span>
                      <span className="text-[11px] text-[#22D3EE]">{app.category}</span>
                    </div>
                    <p className="text-xs text-zinc-300">{app.tagline}</p>
                    <p className="text-[11px] text-zinc-400">{app.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
                    <span className="text-zinc-400 font-mono-tabular">
                      {app.status} · {app.installCount} launches
                    </span>
                    {app.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => void handleLaunchMiniApp(app)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] text-white font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Launch</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSubmitMiniApp}
              className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3"
            >
              <h3 className="font-display font-bold text-sm text-white">Submit Mini App (Owner Reviewed)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  placeholder="App Name"
                  className="min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
                <select
                  value={appCategory}
                  onChange={(e) => setAppCategory(e.target.value as MiniAppRecord['category'])}
                  className="min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                >
                  <option value="Productivity">Productivity</option>
                  <option value="Study">Study</option>
                  <option value="Gaming">Gaming</option>
                  <option value="Utilities">Utilities</option>
                  <option value="Community">Community</option>
                </select>
                <input
                  type="url"
                  required
                  value={appUrl}
                  onChange={(e) => setAppUrl(e.target.value)}
                  placeholder="https://your-app.example"
                  className="min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  value={appTagline}
                  onChange={(e) => setAppTagline(e.target.value)}
                  placeholder="Short tagline..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#22D3EE] text-[#09121B] text-xs font-bold cursor-pointer"
                >
                  Submit for Review
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'collab' && (
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!wsTitle.trim()) return;
                const res = await ecosystemApi.createWorkspace({ title: wsTitle.trim() });
                setWorkspaces((prev) => [res.workspace, ...prev]);
                setSelectedWsId(res.workspace.id);
                setWsTitle('');
              }}
              className="flex gap-2.5"
            >
              <input
                type="text"
                value={wsTitle}
                onChange={(e) => setWsTitle(e.target.value)}
                placeholder="New project board name..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#16171B] border border-white/10 text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Board</span>
              </button>
            </form>

            {workspaces.length > 0 && activeWs && (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {workspaces.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWsId(w.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        activeWs.id === w.id ? 'bg-[#6D5DF6] text-white' : 'bg-[#16171B] text-zinc-400'
                      }`}
                    >
                      {w.title}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3">
                    <h3 className="font-display font-bold text-sm text-white">Shared Notes</h3>
                    <textarea
                      rows={8}
                      value={activeWs.notesMarkdown}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWorkspaces((prev) =>
                          prev.map((w) => (w.id === activeWs.id ? { ...w, notesMarkdown: val } : w))
                        );
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await ecosystemApi.updateWorkspace(activeWs.id, {
                          notesMarkdown: activeWs.notesMarkdown,
                        });
                        setWorkspaces((prev) =>
                          prev.map((w) => (w.id === activeWs.id ? res.workspace : w))
                        );
                        setNotice('Workspace notes saved.');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#09121B] text-xs font-bold cursor-pointer"
                    >
                      Save Notes
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3">
                    <h3 className="font-display font-bold text-sm text-white">Tasks & Collaborators</h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Add task..."
                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newTaskTitle.trim()) return;
                          const nextTasks = [
                            ...activeWs.tasks,
                            {
                              id: `tsk_${Date.now()}`,
                              title: newTaskTitle.trim(),
                              status: 'todo' as const,
                            },
                          ];
                          const res = await ecosystemApi.updateWorkspace(activeWs.id, { tasks: nextTasks });
                          setWorkspaces((prev) =>
                            prev.map((w) => (w.id === activeWs.id ? res.workspace : w))
                          );
                          setNewTaskTitle('');
                        }}
                        className="px-3 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {activeWs.tasks.map((task) => (
                        <div
                          key={task.id}
                          className="p-2.5 rounded-xl bg-[#111214] border border-white/[0.05] flex items-center justify-between gap-2 text-xs"
                        >
                          <span className={task.status === 'done' ? 'line-through text-zinc-500' : 'text-white'}>
                            {task.title}
                          </span>
                          <select
                            value={task.status}
                            onChange={async (e) => {
                              const nextTasks = activeWs.tasks.map((t) =>
                                t.id === task.id
                                  ? { ...t, status: e.target.value as 'todo' | 'in_progress' | 'done' }
                                  : t
                              );
                              const res = await ecosystemApi.updateWorkspace(activeWs.id, { tasks: nextTasks });
                              setWorkspaces((prev) =>
                                prev.map((w) => (w.id === activeWs.id ? res.workspace : w))
                              );
                            }}
                            className="px-2 py-1 rounded bg-[#16171B] border border-white/10 text-zinc-200"
                          >
                            <option value="todo">Todo</option>
                            <option value="in_progress">Doing</option>
                            <option value="done">Done</option>
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-white/[0.06]">
                      <input
                        type="text"
                        value={inviteCollab}
                        onChange={(e) => setInviteCollab(e.target.value)}
                        placeholder="Invite collaborator (username or NXR-)..."
                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!inviteCollab.trim()) return;
                          const res = await ecosystemApi.updateWorkspace(activeWs.id, {
                            addMemberIdentifier: inviteCollab.trim(),
                          });
                          setWorkspaces((prev) =>
                            prev.map((w) => (w.id === activeWs.id ? res.workspace : w))
                          );
                          setInviteCollab('');
                          setNotice('Collaborator added.');
                        }}
                        className="px-3 rounded-xl bg-[#212329] border border-white/10 text-xs text-white cursor-pointer"
                      >
                        Invite
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'nexora_os' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold text-sm text-white">Customize NEXORA OS Widgets</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'clock', label: 'Clock' },
                  { id: 'wallet', label: 'Wallet' },
                  { id: 'missions', label: 'XP & Level' },
                  { id: 'calendar', label: 'Calendar' },
                  { id: 'quick_notes', label: 'Scratchpad' },
                ].map((w) => {
                  const active = uiPrefs.osWidgetIds.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => void handleToggleOsWidget(w.id)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                        active
                          ? 'bg-[#6D5DF6] border-transparent text-white'
                          : 'bg-[#111214] border-white/10 text-zinc-400'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {uiPrefs.osWidgetIds.includes('clock') && (
                <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06]">
                  <div className="text-xs text-zinc-400">System Time</div>
                  <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-white">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-xs text-[#22D3EE] mt-1">{new Date().toDateString()}</div>
                </div>
              )}
              {uiPrefs.osWidgetIds.includes('wallet') && life && (
                <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06]">
                  <div className="text-xs text-zinc-400">Wallet Credit</div>
                  <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-[#22D3EE]">
                    ৳{life.balanceBdt}
                  </div>
                </div>
              )}
              {uiPrefs.osWidgetIds.includes('missions') && (
                <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06]">
                  <div className="text-xs text-zinc-400">Account Progress</div>
                  <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-white">
                    Lv {currentUser.level} · {currentUser.xp} XP
                  </div>
                  <div className="text-xs text-amber-300 mt-1">{currentUser.streakDays} day streak</div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'calendar' && (
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!calTitle.trim() || !calDate) return;
                const res = await ecosystemApi.createCalendarEvent({
                  title: calTitle.trim(),
                  category: calCat,
                  startsAt: calDate,
                });
                setEvents((prev) => [...prev, res.event]);
                setCalTitle('');
                setCalDate('');
                setNotice('Calendar reminder saved.');
              }}
              className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] grid grid-cols-1 sm:grid-cols-4 gap-2.5"
            >
              <input
                type="text"
                required
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="Reminder / meeting title..."
                className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
              />
              <select
                value={calCat}
                onChange={(e) => setCalCat(e.target.value as CalendarEventRecord['category'])}
                className="min-h-[42px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                <option value="reminder">Reminder</option>
                <option value="meeting">Meeting</option>
                <option value="study">Study Session</option>
                <option value="birthday">Birthday</option>
                <option value="event">Event</option>
              </select>
              <input
                type="datetime-local"
                required
                value={calDate}
                onChange={(e) => setCalDate(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
              <button
                type="submit"
                className="sm:col-span-4 min-h-[40px] rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                Add to Smart Calendar
              </button>
            </form>
            <div className="space-y-2.5">
              {events.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-400">
                  No scheduled reminders yet.
                </div>
              ) : (
                events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{ev.title}</div>
                      <div className="text-zinc-400 capitalize">
                        {ev.category} · {new Date(ev.startsAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await ecosystemApi.deleteCalendarEvent(ev.id);
                        setEvents((prev) => prev.filter((x) => x.id !== ev.id));
                      }}
                      className="p-2 text-zinc-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'life' && life && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
              <div className="text-xs text-zinc-400">Wallet Balance</div>
              <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-[#22D3EE]">
                ৳{life.balanceBdt}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
              <div className="text-xs text-zinc-400">Open Workspace Tasks</div>
              <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-white">
                {life.openTasks}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
              <div className="text-xs text-zinc-400">Unread Alerts</div>
              <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-amber-300">
                {life.unreadNotifications}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
              <div className="text-xs text-zinc-400">Cloud Storage</div>
              <div className="mt-1 font-display text-lg font-bold font-mono-tabular text-white">
                {(life.cloudUsedBytes / (1024 * 1024)).toFixed(1)} /{' '}
                {(life.cloudQuotaBytes / (1024 * 1024)).toFixed(0)} MB
              </div>
            </div>
          </div>
        )}

        {tab === 'developer' && (
          <div className="space-y-5">
            {revealedKey && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                <div className="font-bold">Copy your new API key now (shown only once):</div>
                <div className="font-mono-tabular break-all bg-[#111214] p-2 rounded-lg text-white">
                  {revealedKey}
                </div>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const res = await ecosystemApi.createDevApiKey({
                    name: keyName,
                    webhookUrl: keyWebhook || undefined,
                  });
                  setDevKeys((prev) => [res.key, ...prev]);
                  setRevealedKey(res.plainKeyOnce);
                  setKeyName('');
                  setKeyWebhook('');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to create API key.');
                }
              }}
              className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3"
            >
              <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#22D3EE]" />
                <span>Create API Key</span>
              </h3>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="Integration name..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
                <input
                  type="url"
                  value={keyWebhook}
                  onChange={(e) => setKeyWebhook(e.target.value)}
                  placeholder="Optional HTTPS webhook URL"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                >
                  Generate Key
                </button>
              </div>
            </form>

            <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3">
              <h3 className="font-display font-bold text-sm text-white">SSRF-Safe HTTPS Webhook Tester</h3>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={testWebhookUrl}
                  onChange={(e) => setTestWebhookUrl(e.target.value)}
                  placeholder="https://example.com/webhook"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    setNotice(null);
                    try {
                      const res = await ecosystemApi.testWebhook(testWebhookUrl);
                      setNotice(
                        res.delivered
                          ? `Webhook ping succeeded (HTTP ${res.status}).`
                          : `Webhook delivery failed: ${res.error || res.status}`
                      );
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Webhook test rejected.');
                    }
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#212329] border border-white/10 text-xs text-[#22D3EE] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ping HTTPS</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {devKeys.map((k) => (
                <div
                  key={k.id}
                  className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{k.name}</div>
                    <div className="font-mono-tabular text-zinc-400">
                      {k.prefix} · Created {new Date(k.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await ecosystemApi.deleteDevApiKey(k.id);
                      setDevKeys((prev) => prev.filter((x) => x.id !== k.id));
                    }}
                    className="text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
