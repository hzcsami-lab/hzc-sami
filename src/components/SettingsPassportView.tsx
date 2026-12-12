import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  LifeBuoy,
  Menu,
  Moon,
  QrCode,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Workflow,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import { subscribeBrowserPush } from '../lib/pushClient';
import { generateIdentityMatrix } from '../lib/qrCode';
import type { ApkReleaseRecord, PublicUser, ThemeMode, UserAutomationRuleRecord, UserUiPreferences } from '../types';
import { Avatar, NameText } from './Avatar';
import { DownloadAppView } from './DownloadAppView';
import { SupportCenter } from './SupportCenter';

type SettingsSubTab = 'general' | 'passport' | 'support' | 'android';

interface SettingsPassportViewProps {
  currentUser: PublicUser;
  uiPrefs: UserUiPreferences;
  apkRelease: ApkReleaseRecord | null;
  onThemeChange: (mode: ThemeMode) => void;
  onOpenProfileModal: () => void;
  onOpenOwnerApkManager: () => void;
  onOpenMobileNav: () => void;
  initialTab?: SettingsSubTab;
}

export function SettingsPassportView({
  currentUser,
  uiPrefs,
  apkRelease,
  onThemeChange,
  onOpenProfileModal,
  onOpenOwnerApkManager,
  onOpenMobileNav,
  initialTab = 'general',
}: SettingsPassportViewProps) {
  const [tab, setTab] = useState<SettingsSubTab>(initialTab);
  const [pushConfig, setPushConfig] = useState<{
    vapidConfigured: boolean;
    vapidPublicKey: string | null;
    fcmConfigured: boolean;
    pushStatus: string;
  } | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const [automations, setAutomations] = useState<UserAutomationRuleRecord[]>([]);
  const [autoName, setAutoName] = useState('');
  const [autoTrigger, setAutoTrigger] = useState<UserAutomationRuleRecord['trigger']>('keyword_mention');
  const [autoAction, setAutoAction] = useState<UserAutomationRuleRecord['action']>('send_notification');
  const [autoPattern, setAutoPattern] = useState('');
  const [autoPayload, setAutoPayload] = useState('');
  const [autoBusy, setAutoBusy] = useState(false);

  const loadPushStatus = useCallback(async () => {
    try {
      const [cfg, autoRes] = await Promise.all([
        ecosystemApi.getPushConfig(),
        ecosystemApi.getAutomations().catch(() => ({ rules: [] })),
      ]);
      setPushConfig(cfg);
      setAutomations(autoRes.rules || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadPushStatus();
  }, [loadPushStatus]);

  const qrMatrix = useMemo(
    () => generateIdentityMatrix(`${currentUser.nexoraId}:${currentUser.username}`, 21),
    [currentUser.nexoraId, currentUser.username]
  );

  async function handleEnablePush() {
    setPushBusy(true);
    setPushNotice(null);
    try {
      const cfg = pushConfig || (await ecosystemApi.getPushConfig());
      const res = await subscribeBrowserPush(cfg.vapidPublicKey);
      if (!res.ok || !res.subscription) {
        setPushNotice(res.reason || 'Unable to register browser push subscription.');
      } else {
        const saved = await ecosystemApi.subscribePush(res.subscription);
        setPushNotice(`Browser push enabled (${saved.subscriptionCount} active endpoint).`);
      }
    } catch (err) {
      setPushNotice(err instanceof Error ? err.message : 'Push setup failed.');
    } finally {
      setPushBusy(false);
    }
  }

  async function handleExportMyBackup() {
    const data = await ecosystemApi.exportMyAccountBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexora-passport-${currentUser.nexoraId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      <div className="px-3 sm:px-5 py-2 bg-[#16171B] border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        {[
          { id: 'general', label: 'Appearance, Push & Security', icon: Settings },
          { id: 'passport', label: 'Identity Passport', icon: QrCode },
          { id: 'support', label: 'Support Center', icon: LifeBuoy },
          { id: 'android', label: 'Android APK & PWA', icon: Smartphone },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as SettingsSubTab)}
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

      {tab === 'support' ? (
        <SupportCenter currentUser={currentUser} onOpenMobileNav={onOpenMobileNav} />
      ) : tab === 'android' ? (
        <DownloadAppView
          apkRelease={apkRelease}
          isVerifiedOwner={currentUser.isVerifiedOwner}
          onOpenOwnerApkManager={onOpenOwnerApkManager}
        />
      ) : tab === 'passport' ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="p-6 rounded-2xl bg-gradient-to-br from-[#1C1A36] via-[#161926] to-[#111824] border border-white/10 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Avatar src={currentUser.avatarUrl} username={currentUser.username} size="lg" />
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#22D3EE]">
                      NEXORA Verified Identity Passport
                    </div>
                    <NameText
                      username={currentUser.username}
                      effect={currentUser.nameEffect}
                      className="font-display text-xl font-bold text-white"
                    />
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-mono-tabular text-xs text-zinc-300">{currentUser.nexoraId}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(currentUser.nexoraId);
                          setCopiedId(true);
                          setTimeout(() => setCopiedId(false), 1800);
                        }}
                        className="text-zinc-400 hover:text-white cursor-pointer"
                        aria-label="Copy NEXORA ID"
                      >
                        {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Deterministic SVG Matrix */}
                <div className="p-2.5 rounded-xl bg-white self-start sm:self-center">
                  <svg width="96" height="96" viewBox="0 0 21 21" shapeRendering="crispEdges">
                    {qrMatrix.map((row, r) =>
                      row.map((on, c) =>
                        on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0B0E18" /> : null
                      )
                    )}
                  </svg>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10 text-xs">
                <div>
                  <div className="text-zinc-400">Account Tier</div>
                  <div className="font-semibold text-white capitalize">
                    {currentUser.nitroTier === 'none' ? 'Standard' : `Nitro ${currentUser.nitroTier}`}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400">2FA Security</div>
                  <div className="font-semibold text-white">
                    {currentUser.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400">Level & XP</div>
                  <div className="font-mono-tabular font-semibold text-[#22D3EE]">
                    Lv {currentUser.level} · {currentUser.xp} XP
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400">Joined</div>
                  <div className="font-mono-tabular font-semibold text-white">
                    {new Date(currentUser.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-white">Personal Data Portability</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Download a complete JSON export of your profile, Cloud Drive index, Calendar, and Workspaces.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleExportMyBackup()}
                className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download JSON</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Theme Mode Switcher */}
            <section className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4">
              <div>
                <h2 className="font-display font-bold text-base text-white">Appearance & Theme Mode</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Switch smoothly between NEXORA Obsidian Dark and Daylight Light Mode. Saved to your account preferences.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onThemeChange('dark')}
                  className={`p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer ${
                    uiPrefs.themeMode === 'dark'
                      ? 'bg-[#6D5DF6]/20 border-[#6D5DF6] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300'
                  }`}
                >
                  <Moon className="w-5 h-5 text-[#8E82FF]" />
                  <div>
                    <div className="font-display font-bold text-sm">Obsidian Dark</div>
                    <div className="text-[11px] text-zinc-400">Signature midnight & cyan contrast</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onThemeChange('light')}
                  className={`p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer ${
                    uiPrefs.themeMode === 'light'
                      ? 'bg-[#6D5DF6]/20 border-[#6D5DF6] text-white'
                      : 'bg-[#111214] border-white/10 text-zinc-300'
                  }`}
                >
                  <Sun className="w-5 h-5 text-amber-400" />
                  <div>
                    <div className="font-display font-bold text-sm">Daylight Light</div>
                    <div className="text-[11px] text-zinc-400">Clean high-contrast daylight canvas</div>
                  </div>
                </button>
              </div>
            </section>

            {/* Profile & 2FA Launcher */}
            <section className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Account Profile, Privacy & Two-Factor Auth</span>
                </h2>
                <p className="text-xs text-zinc-400">
                  Manage avatar, profile banner, equipped decorations, 2FA authenticator, and active device sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer"
              >
                Open Account & 2FA Settings
              </button>
            </section>

            {/* Browser Web Push & Service Worker */}
            <section className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#22D3EE]" />
                    <span>PWA & Background Web Push</span>
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Server Status:{' '}
                    <span className="font-semibold text-[#22D3EE]">
                      {pushConfig?.vapidConfigured ? 'VAPID CONFIGURED' : 'VAPID NOT CONFIGURED (In-App Live Alerts Active)'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleEnablePush()}
                  className="min-h-[40px] px-4 rounded-xl bg-[#212329] border border-white/10 hover:border-[#22D3EE]/40 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {pushBusy ? 'Registering...' : 'Enable Browser Push'}
                </button>
              </div>
              {pushConfig?.pushStatus && (
                <p className="text-xs text-zinc-400">{pushConfig.pushStatus}</p>
              )}
              {pushNotice && (
                <div className="p-3 rounded-xl bg-[#111214] border border-[#22D3EE]/30 text-xs text-[#22D3EE] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{pushNotice}</span>
                </div>
              )}
            </section>

            {/* Personal Automation Center */}
            <section className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4">
              <div>
                <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                  <Workflow className="w-4 h-4 text-[#A59BFF]" />
                  <span>NEXORA Personal Automation Center</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Create smart triggers and workflow actions synced across your account.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={autoName}
                  onChange={(e) => setAutoName(e.target.value)}
                  placeholder="Rule name (e.g. Tournament Ping Alert)"
                  className="min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
                />
                <input
                  type="text"
                  value={autoPattern}
                  onChange={(e) => setAutoPattern(e.target.value)}
                  placeholder="Keyword or condition (optional)"
                  className="min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
                />
                <select
                  value={autoTrigger}
                  onChange={(e) => setAutoTrigger(e.target.value as UserAutomationRuleRecord['trigger'])}
                  className="min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
                >
                  <option value="keyword_mention">Trigger: Keyword Mention</option>
                  <option value="incoming_friend_request">Trigger: Friend Request Received</option>
                  <option value="daily_checkin">Trigger: Daily City Check-In</option>
                  <option value="event_reminder">Trigger: Upcoming Event</option>
                  <option value="nitro_expiry">Trigger: Nitro Renewal</option>
                </select>
                <select
                  value={autoAction}
                  onChange={(e) => setAutoAction(e.target.value as UserAutomationRuleRecord['action'])}
                  className="min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
                >
                  <option value="send_notification">Action: Send Priority Alert</option>
                  <option value="auto_reply_dm">Action: Quick DM Auto-Reply</option>
                  <option value="bookmark_item">Action: Auto-Bookmark Match</option>
                  <option value="log_calendar">Action: Add Calendar Reminder</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 text-xs">
                <input
                  type="text"
                  value={autoPayload}
                  onChange={(e) => setAutoPayload(e.target.value)}
                  placeholder="Action message / reply text..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
                />
                <button
                  type="button"
                  disabled={autoBusy || autoName.trim().length < 2}
                  onClick={async () => {
                    setAutoBusy(true);
                    try {
                      const res = await ecosystemApi.createAutomation({
                        name: autoName.trim(),
                        trigger: autoTrigger,
                        action: autoAction,
                        pattern: autoPattern.trim(),
                        actionPayload: autoPayload.trim(),
                      });
                      setAutomations((prev) => [res.rule, ...prev]);
                      setAutoName('');
                      setAutoPattern('');
                      setAutoPayload('');
                    } finally {
                      setAutoBusy(false);
                    }
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {autoBusy ? 'Adding...' : 'Create Rule'}
                </button>
              </div>

              <div className="space-y-2">
                {automations.length === 0 ? (
                  <p className="text-xs text-zinc-500">No automation rules configured yet.</p>
                ) : (
                  automations.map((rule) => (
                    <div
                      key={rule.id}
                      className="p-3 rounded-xl bg-[#111214] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{rule.name}</div>
                        <div className="text-[11px] text-zinc-400">
                          {rule.trigger} → {rule.action}
                          {rule.pattern ? ` · Match: "${rule.pattern}"` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await ecosystemApi.updateAutomation(rule.id, { enabled: !rule.enabled });
                            setAutomations((prev) => prev.map((x) => (x.id === rule.id ? res.rule : x)));
                          }}
                          className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                            rule.enabled
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                              : 'bg-[#16171B] border-white/10 text-zinc-400'
                          }`}
                        >
                          {rule.enabled ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ecosystemApi.deleteAutomation(rule.id);
                            setAutomations((prev) => prev.filter((x) => x.id !== rule.id));
                          }}
                          aria-label="Delete rule"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
