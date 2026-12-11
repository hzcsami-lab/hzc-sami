import { useState } from 'react';
import { Bell, Check, Menu, Send, Trash2 } from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import { triggerLocalServiceWorkerNotification } from '../lib/pushClient';
import type { NotificationPrefs, NotificationRecord, WorkspaceSpace } from '../types';

interface NotificationsViewProps {
  notifications: NotificationRecord[];
  notificationPrefs: NotificationPrefs;
  onOpenMobileNav: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onNavigateSpace: (space: WorkspaceSpace) => void;
  onToggleDnd: () => void;
  onToggleSound: () => void;
  onTogglePush: () => void;
}

export function NotificationsView({
  notifications,
  notificationPrefs,
  onOpenMobileNav,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onNavigateSpace,
  onToggleDnd,
  onToggleSound,
  onTogglePush,
}: NotificationsViewProps) {
  const [pushTestStatus, setPushTestStatus] = useState<string | null>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  async function handleTestPush() {
    setPushTestStatus('Checking push configuration...');
    try {
      const res = await ecosystemApi.testPush();
      await triggerLocalServiceWorkerNotification(
        'NEXORA CHAT Notification Test',
        res.note || 'Notification system verified.'
      );
      setPushTestStatus(
        `${res.note} (Web Push Subscriptions: ${res.webPushSubscriptions} · VAPID: ${
          res.vapidConfigured ? 'Configured' : 'Not Configured'
        })`
      );
    } catch (err) {
      setPushTestStatus(err instanceof Error ? err.message : 'Unable to test push.');
    }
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
          <Bell className="w-4 h-4 text-[#22D3EE] shrink-0" />
          <h1 className="font-display font-bold text-sm sm:text-base text-white truncate">
            Notifications Center {unreadCount > 0 ? `(${unreadCount})` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[36px] px-3 rounded-xl bg-[#212329] border border-white/10 text-xs text-[#22D3EE] flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[36px] px-3 rounded-xl bg-[#212329] border border-white/10 text-xs text-rose-300 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 max-w-4xl w-full mx-auto">
        <section className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleDnd}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border cursor-pointer ${
                notificationPrefs.dnd
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                  : 'bg-[#111214] border-white/10 text-zinc-300'
              }`}
            >
              Do Not Disturb: {notificationPrefs.dnd ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onToggleSound}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-zinc-300 cursor-pointer"
            >
              Chime Sound: {notificationPrefs.soundEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onTogglePush}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border cursor-pointer ${
                notificationPrefs.browserPushEnabled
                  ? 'bg-[#22D3EE]/15 border-[#22D3EE]/35 text-[#22D3EE]'
                  : 'bg-[#111214] border-white/10 text-zinc-300'
              }`}
            >
              Browser Push: {notificationPrefs.browserPushEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleTestPush()}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Test Alert</span>
          </button>
        </section>

        {pushTestStatus && (
          <div className="p-3 rounded-xl bg-[#16171B] border border-[#22D3EE]/30 text-xs text-[#22D3EE]">
            {pushTestStatus}
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="p-10 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
            All caught up! No notifications in your inbox right now.
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (!n.read) onMarkRead(n.id);
                  if (n.linkSpace) onNavigateSpace(n.linkSpace);
                }}
                className={`w-full text-left p-4 rounded-xl border space-y-1 cursor-pointer transition-colors ${
                  n.read
                    ? 'bg-[#16171B]/65 border-white/[0.05] opacity-80'
                    : 'bg-[#16171B] border-[#6D5DF6]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-white">{n.title}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono-tabular text-zinc-400">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-[#22D3EE]" />}
                  </div>
                </div>
                <p className="text-xs text-zinc-300">{n.body}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
