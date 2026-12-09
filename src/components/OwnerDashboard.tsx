import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Menu,
  PauseCircle,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AuditLogRecord,
  OwnerServerSummary,
  OwnerStatusInfo,
  PlatformRole,
  PublicUser,
  ServerStatus,
  ServerVisibility,
} from '../types';
import { Avatar } from './Avatar';

interface OwnerDashboardProps {
  currentUser: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onOpenMobileNav: () => void;
}

const ROLE_LABELS: Record<PlatformRole, string> = {
  platform_owner: 'Platform Owner',
  moderator: 'Moderator',
  member: 'Member',
};

const STATUS_META: Record<
  ServerStatus,
  { label: string; colorClass: string }
> = {
  active: { label: 'Active', colorClass: 'text-emerald-400' },
  suspended: { label: 'Suspended', colorClass: 'text-rose-400' },
  archived: { label: 'Archived', colorClass: 'text-amber-400' },
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function OwnerDashboard({
  currentUser,
  onUserUpdated,
  onOpenMobileNav,
}: OwnerDashboardProps) {
  const [statusInfo, setStatusInfo] = useState<OwnerStatusInfo | null>(null);
  const [loadingGate, setLoadingGate] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [gateSubmitting, setGateSubmitting] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'servers' | 'roles' | 'audit'>('servers');
  const [servers, setServers] = useState<OwnerServerSummary[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Filters
  const [serverSearch, setServerSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | ServerVisibility>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ServerStatus>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');

  const loadGateStatus = useCallback(async () => {
    setLoadingGate(true);
    try {
      const info = await api.getOwnerStatus();
      setStatusInfo(info);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to verify permissions.');
    } finally {
      setLoadingGate(false);
    }
  }, []);

  const loadDashboardData = useCallback(async () => {
    if (!statusInfo?.canAccessDashboard) return;
    setLoadingData(true);
    setBannerError(null);
    try {
      const [srvRes, logRes] = await Promise.all([
        api.getOwnerServers({
          visibility: visibilityFilter,
          status: statusFilter,
          q: serverSearch,
        }),
        api.getAuditLogs({
          action: auditActionFilter || undefined,
          q: auditSearch,
        }),
      ]);
      setServers(srvRes.servers);
      setAuditLogs(logRes.logs);

      if (statusInfo.canManageRoles) {
        const usrRes = await api.getOwnerUsers();
        setUsers(usrRes.users);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [
    statusInfo?.canAccessDashboard,
    statusInfo?.canManageRoles,
    visibilityFilter,
    statusFilter,
    serverSearch,
    auditActionFilter,
    auditSearch,
  ]);

  useEffect(() => {
    void loadGateStatus();
  }, [loadGateStatus, currentUser.platformRole]);

  useEffect(() => {
    if (statusInfo?.canAccessDashboard) {
      void loadDashboardData();
    }
  }, [statusInfo?.canAccessDashboard, loadDashboardData]);

  async function handleGateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!statusInfo) return;
    setGateError(null);
    setGateSubmitting(true);
    try {
      const res = statusInfo.canClaimFirstOwner
        ? await api.claimFirstOwner(passcode)
        : await api.elevateToOwner(passcode);
      onUserUpdated(res.user);
      setPasscode('');
      await loadGateStatus();
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setGateSubmitting(false);
    }
  }

  async function handleServerUpdate(
    serverId: string,
    payload: { status?: ServerStatus; visibility?: ServerVisibility }
  ) {
    setActionBusyId(serverId);
    setBannerError(null);
    try {
      const res = await api.updateOwnerServer(serverId, payload);
      setServers((prev) => prev.map((s) => (s.id === serverId ? res.server : s)));
      const logRes = await api.getAuditLogs({
        action: auditActionFilter || undefined,
        q: auditSearch,
      });
      setAuditLogs(logRes.logs);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update server.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleRoleChange(userId: string, nextRole: PlatformRole) {
    setActionBusyId(userId);
    setBannerError(null);
    try {
      const res = await api.updateUserPlatformRole(userId, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      if (userId === currentUser.id) {
        onUserUpdated(res.user);
      }
      const logRes = await api.getAuditLogs({
        action: auditActionFilter || undefined,
        q: auditSearch,
      });
      setAuditLogs(logRes.logs);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update user role.');
    } finally {
      setActionBusyId(null);
    }
  }

  if (loadingGate) {
    return (
      <div className="flex-1 bg-[#1B1C21] flex items-center justify-center text-zinc-300">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
          <span>Checking platform permissions...</span>
        </div>
      </div>
    );
  }

  // First-Run Setup or Elevation Gate for non-owner members
  if (!statusInfo?.canAccessDashboard) {
    return (
      <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0">
        <header className="h-[52px] shrink-0 px-4 flex items-center gap-3 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden p-2 -ml-1 rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Shield className="w-4 h-4 text-[#6D5DF6]" />
          <span className="font-display font-semibold text-sm text-white">
            Owner Dashboard Access
          </span>
        </header>

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#16171B] border border-white/[0.08] p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#6D5DF6]/15 border border-[#6D5DF6]/30 flex items-center justify-center text-[#6D5DF6] shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  {statusInfo?.canClaimFirstOwner
                    ? 'Claim Platform Owner Access'
                    : 'Verify Platform Owner Passcode'}
                </h2>
                <p className="text-xs text-zinc-400">
                  Signed in as {currentUser.username} · {ROLE_LABELS[currentUser.platformRole]}
                </p>
              </div>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed">
              {statusInfo?.canClaimFirstOwner
                ? 'No platform owner has been configured yet. Create an 8+ character owner passcode to initialize governance controls for this workspace.'
                : 'Enter the server owner passcode to elevate your account to Platform Owner and access server governance and audit logs.'}
            </p>

            {gateError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                {gateError}
              </div>
            )}

            <form onSubmit={handleGateSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="owner-passcode" className="block text-xs font-medium text-zinc-300">
                  {statusInfo?.canClaimFirstOwner ? 'Create Owner Passcode' : 'Owner Passcode'}
                </label>
                <div className="relative">
                  <input
                    id="owner-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    required
                    minLength={statusInfo?.canClaimFirstOwner ? 8 : 1}
                    maxLength={128}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={gateSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {gateSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {statusInfo?.canClaimFirstOwner
                    ? 'Initialize & Open Owner Dashboard'
                    : 'Verify & Open Dashboard'}
                </span>
              </button>
            </form>

            <div className="pt-3 border-t border-white/[0.06] text-xs text-zinc-400 leading-relaxed">
              Private direct messages and non-member channel messages remain strictly isolated and cannot be read from the Owner Dashboard.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const totalServers = servers.length;
  const publicCount = servers.filter((s) => s.visibility === 'public').length;
  const privateCount = servers.filter((s) => s.visibility === 'private').length;
  const activeCount = servers.filter((s) => s.status === 'active').length;
  const suspendedCount = servers.filter((s) => s.status === 'suspended').length;
  const totalMemberships = servers.reduce((acc, s) => acc + s.memberCount, 0);

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21]">
      {/* Top Bar */}
      <header className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-4 border-b border-white/[0.06] bg-[#1B1C21]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden p-2 -ml-1 rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <ShieldCheck className="w-4 h-4 text-[#6D5DF6] shrink-0" />
          <h1 className="font-display font-bold text-sm text-white whitespace-nowrap truncate">
            Owner Dashboard
          </h1>
          <span className="hidden sm:inline text-xs text-zinc-400 whitespace-nowrap">
            · {ROLE_LABELS[statusInfo.platformRole]}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboardData()}
          disabled={loadingData}
          className="px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
        {/* Privacy Guarantee Notice */}
        <div className="px-4 py-3 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-start gap-3 text-xs text-zinc-300 leading-relaxed">
          <Lock className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
          <span>
            Confidentiality boundary active: this dashboard exposes server metadata and governance audit events only. Private direct messages and non-member server conversations cannot be accessed here.
          </span>
        </div>

        {bannerError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {bannerError}
          </div>
        )}

        {/* KPI Overview Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Total Servers</div>
            <div className="mt-1.5 text-2xl font-display font-bold text-white font-mono-tabular">
              {totalServers}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Public / Private</div>
            <div className="mt-1.5 text-2xl font-display font-bold text-white font-mono-tabular">
              {publicCount} <span className="text-zinc-500 text-lg">/</span> {privateCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Active / Suspended</div>
            <div className="mt-1.5 text-2xl font-display font-bold text-white font-mono-tabular">
              {activeCount} <span className="text-zinc-500 text-lg">/</span>{' '}
              <span className={suspendedCount > 0 ? 'text-rose-400' : 'text-zinc-300'}>
                {suspendedCount}
              </span>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Total Server Memberships</div>
            <div className="mt-1.5 text-2xl font-display font-bold text-white font-mono-tabular">
              {totalMemberships}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#16171B] border border-white/[0.06] w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('servers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'servers' ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Servers</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'roles' ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Role Permissions</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'audit' ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Audit Logs</span>
          </button>
        </div>

        {/* Tab 1: Servers Directory */}
        {activeTab === 'servers' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serverSearch}
                  onChange={(e) => setServerSearch(e.target.value)}
                  placeholder="Filter by server name or owner..."
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#16171B] border border-white/[0.06]">
                  {(['all', 'public', 'private'] as const).map((vis) => (
                    <button
                      key={vis}
                      type="button"
                      onClick={() => setVisibilityFilter(vis)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                        visibilityFilter === vis
                          ? 'bg-[#262830] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {vis}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter by server status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ServerStatus)}
                  className="px-3 py-1.5 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-[#6D5DF6]"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs font-medium text-zinc-400">
                    <th className="py-3 px-4">Server Name</th>
                    <th className="py-3 px-4">Visibility</th>
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4 text-right">Members</th>
                    <th className="py-3 px-4 text-right">Channels</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-sm">
                  {servers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-zinc-400">
                        {loadingData
                          ? 'Loading servers...'
                          : 'No servers match the selected filters.'}
                      </td>
                    </tr>
                  ) : (
                    servers.map((srv) => {
                      const statusMeta = STATUS_META[srv.status];
                      const busy = actionBusyId === srv.id;
                      return (
                        <tr
                          key={srv.id}
                          className="hover:bg-white/[0.02] transition-colors h-[44px]"
                        >
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div
                                style={{
                                  backgroundColor: srv.iconUrl ? '#111214' : srv.iconColor,
                                }}
                                className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center text-[11px] font-display font-bold text-white shrink-0"
                              >
                                {srv.iconUrl ? (
                                  <img
                                    src={srv.iconUrl}
                                    alt={srv.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  srv.name.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <span className="font-medium text-white truncate max-w-[200px]">
                                {srv.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-zinc-300">
                            <span className="inline-flex items-center gap-1.5">
                              {srv.visibility === 'public' ? (
                                <Globe className="w-3.5 h-3.5 text-[#3B82F6]" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-zinc-400" />
                              )}
                              <span>{srv.visibility === 'public' ? 'Public' : 'Private'}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-zinc-300">
                            {srv.ownerUsername}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-zinc-200">
                            {srv.memberCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-zinc-400">
                            {srv.channelCount}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            <span className={`font-medium ${statusMeta.colorClass}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {srv.status !== 'active' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleServerUpdate(srv.id, { status: 'active' })
                                  }
                                  title="Activate Server"
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Activate</span>
                                </button>
                              )}
                              {srv.status !== 'suspended' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleServerUpdate(srv.id, { status: 'suspended' })
                                  }
                                  title="Suspend Server"
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <PauseCircle className="w-3 h-3" />
                                  <span>Suspend</span>
                                </button>
                              )}
                              {srv.status !== 'archived' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleServerUpdate(srv.id, { status: 'archived' })
                                  }
                                  title="Archive Server"
                                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Archive className="w-3 h-3" />
                                  <span>Archive</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Role-Based Permissions */}
        {activeTab === 'roles' && (
          <div className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-1.5">
                <div className="text-xs font-semibold text-[#8E82FF]">Platform Owner</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Full server governance, role assignment, and audit log review. Cannot access private DMs or non-member server chats.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-1.5">
                <div className="text-xs font-semibold text-[#3B82F6]">Moderator</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Can view server directory, suspend or reactivate servers, and review audit logs. Cannot modify user platform roles.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-1.5">
                <div className="text-xs font-semibold text-zinc-300">Member</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Standard community access to servers they join, channels, friends, and private direct messages.
                </p>
              </div>
            </div>

            {!statusInfo.canManageRoles ? (
              <div className="p-6 rounded-xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-400">
                Only a Platform Owner can view accounts and modify role assignments.
              </div>
            ) : (
              <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-xs font-medium text-zinc-400">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-4">Current Role</th>
                      <th className="py-3 px-4 text-right">Assign Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-sm">
                    {users.map((usr) => (
                      <tr key={usr.id} className="hover:bg-white/[0.02] h-[44px]">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar
                              src={usr.avatarUrl}
                              username={usr.username}
                              size="xs"
                              status={usr.effectiveStatus}
                              showStatus
                            />
                            <span className="font-medium text-white">{usr.username}</span>
                            {usr.id === currentUser.id && (
                              <span className="text-[11px] text-zinc-400">· You</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-xs font-mono-tabular text-zinc-400">
                          {new Date(usr.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-zinc-300">
                          {ROLE_LABELS[usr.platformRole]}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <select
                            aria-label={`Role for ${usr.username}`}
                            disabled={actionBusyId === usr.id}
                            value={usr.platformRole}
                            onChange={(e) =>
                              void handleRoleChange(usr.id, e.target.value as PlatformRole)
                            }
                            className="px-3 py-1 rounded-lg bg-[#111214] border border-white/10 text-xs text-white focus:outline-none focus:border-[#6D5DF6] cursor-pointer disabled:opacity-50"
                          >
                            <option value="member">Member</option>
                            <option value="moderator">Moderator</option>
                            <option value="platform_owner">Platform Owner</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Immutable Audit Logs */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search actor, target, or event details..."
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#6D5DF6]"
                />
              </div>

              <select
                aria-label="Filter audit actions"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-[#6D5DF6]"
              >
                <option value="">All Governance Events</option>
                <option value="server.status_changed">Server Status Changed</option>
                <option value="server.visibility_changed">Server Visibility Changed</option>
                <option value="server.created">Server Created</option>
                <option value="server.deleted">Server Deleted</option>
                <option value="channel.created">Channel Created</option>
                <option value="channel.updated">Channel Updated</option>
                <option value="channel.deleted">Channel Deleted</option>
                <option value="role.updated">Role Updated</option>
                <option value="owner.bootstrap_claimed">Owner Claimed</option>
                <option value="owner.elevated">Owner Elevated</option>
                <option value="owner.elevation_denied">Owner Elevation Denied</option>
              </select>
            </div>

            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs font-medium text-zinc-400">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-zinc-400">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4 font-mono-tabular text-zinc-400 whitespace-nowrap">
                          {formatTimestamp(log.timestamp)}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-200 whitespace-nowrap">
                          {log.actorUsername}{' '}
                          <span className="text-zinc-500">· {ROLE_LABELS[log.actorRole]}</span>
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-[#8E82FF] whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 text-white whitespace-nowrap">
                          {log.targetLabel}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-300 max-w-md truncate" title={log.details}>
                          {log.details}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
