import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { api } from '../lib/api';
import type { EmergencyAlertRecord } from '../types';

interface EmergencyAlertBannerProps {
  alerts: EmergencyAlertRecord[];
  onAlertUpdated: (alertId: string) => void;
}

export function EmergencyAlertBanner({ alerts, onAlertUpdated }: EmergencyAlertBannerProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (alerts.length === 0) return null;
  const top = alerts[0];

  const isCritical = top.severity === 'critical';
  const isWarning = top.severity === 'warning';

  async function handleAcknowledge() {
    setBusyId(top.id);
    try {
      await api.acknowledgeEmergencyAlert(top.id);
      onAlertUpdated(top.id);
    } catch {
      // ignore transient error
    } finally {
      setBusyId(null);
    }
  }

  async function handleDismiss() {
    setBusyId(top.id);
    try {
      await api.dismissEmergencyAlert(top.id);
      onAlertUpdated(top.id);
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      role="alert"
      className={`shrink-0 px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 ${
        isCritical
          ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
          : isWarning
          ? 'bg-amber-950/80 border-amber-500/35 text-amber-100'
          : 'bg-[#162038] border-[#3B82F6]/35 text-blue-100'
      }`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isCritical ? 'bg-rose-500/20 text-rose-300' : isWarning ? 'bg-amber-500/20 text-amber-300' : 'bg-[#3B82F6]/20 text-[#22D3EE]'
          }`}
        >
          {isCritical ? (
            <ShieldAlert className="w-5 h-5" />
          ) : isWarning ? (
            <AlertTriangle className="w-5 h-5" />
          ) : (
            <Info className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold tracking-wide text-white">NEXORA OWNER ALERT</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold uppercase text-[11px]">{top.severity}</span>
            <span aria-hidden="true">·</span>
            <span className="text-white/70 truncate">Issued by {top.createdByUsername}</span>
          </div>
          <div className="text-sm font-semibold text-white truncate">{top.title}</div>
          <div className="text-xs text-white/85 line-clamp-2">{top.message}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {alerts.length > 1 && (
          <span className="text-xs text-white/75 tabular-nums mr-1">
            +{alerts.length - 1} more
          </span>
        )}
        <button
          type="button"
          disabled={busyId === top.id}
          onClick={() => void handleAcknowledge()}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-[#111214] hover:bg-zinc-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Acknowledge</span>
        </button>
        {!isCritical && (
          <button
            type="button"
            disabled={busyId === top.id}
            onClick={() => void handleDismiss()}
            aria-label="Dismiss alert"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-black/30 hover:bg-black/50 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
