import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Archive,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LifeBuoy,
  Loader2,
  Lock,
  Menu,
  PauseCircle,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AuditLogRecord,
  BkashPaymentOrder,
  MarketplaceItemRecord,
  OwnerServerSummary,
  OwnerStatusInfo,
  PlatformRole,
  PublicUser,
  RefundRequestRecord,
  SecurityLogRecord,
  ServerStatus,
  ServerVisibility,
  SupportTicketRecord,
  UserReportRecord,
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

const STATUS_META: Record<ServerStatus, { label: string; colorClass: string }> = {
  active: { label: 'Active', colorClass: 'text-emerald-400' },
  suspended: { label: 'Suspended', colorClass: 'text-rose-400' },
  archived: { label: 'Archived', colorClass: 'text-amber-400' },
};

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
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

  const [activeTab, setActiveTab] = useState<
    'servers' | 'roles' | 'bkash' | 'marketplace' | 'support' | 'security' | 'audit'
  >('servers');
  const [servers, setServers] = useState<OwnerServerSummary[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [bkashOrders, setBkashOrders] = useState<BkashPaymentOrder[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestRecord[]>([]);
  const [marketItems, setMarketItems] = useState<MarketplaceItemRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [securityAnalytics, setSecurityAnalytics] = useState<Record<string, number>>({});
  const [securityLogs, setSecurityLogs] = useState<SecurityLogRecord[]>([]);
  const [reports, setReports] = useState<UserReportRecord[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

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
      const [srvRes, logRes, tktRes, secRes, mkRes] = await Promise.all([
        api.getOwnerServers({
          visibility: visibilityFilter,
          status: statusFilter,
          q: serverSearch,
        }),
        api.getAuditLogs({
          action: auditActionFilter || undefined,
          q: auditSearch,
        }),
        api.getOwnerSupportTickets(),
        api.getOwnerSecurity(),
        api.getMarketplace(),
      ]);
      setServers(srvRes.servers);
      setAuditLogs(logRes.logs);
      setTickets(tktRes.tickets);
      setSecurityAnalytics(secRes.analytics);
      setSecurityLogs(secRes.securityLogs);
      setReports(secRes.reports);
      setMarketItems(mkRes.items);

      if (statusInfo.canManageRoles) {
        const [usrRes, payRes] = await Promise.all([api.getOwnerUsers(), api.getOwnerPayments()]);
        setUsers(usrRes.users);
        setBkashOrders(payRes.orders);
        setRefunds(payRes.refunds);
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
    payload: { status?: ServerStatus; visibility?: ServerVisibility; verifiedBadge?: boolean }
  ) {
    setActionBusyId(serverId);
    setBannerError(null);
    try {
      const res = await api.updateOwnerServer(serverId, payload);
      setServers((prev) => prev.map((s) => (s.id === serverId ? res.server : s)));
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update server.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleRoleChange(userId: string, nextRole: PlatformRole) {
    setActionBusyId(userId);
    try {
      const res = await api.updateUserPlatformRole(userId, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      if (userId === currentUser.id) onUserUpdated(res.user);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update user role.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleModerationUser(userId: string, action: 'ban' | 'unban' | 'suspend' | 'unsuspend') {
    setActionBusyId(userId);
    try {
      const res = await api.moderatePlatformUser(userId, action, 'Owner moderation');
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      setNotice(`Applied ${action} to ${res.user.username}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleBkashDecision(orderId: string, approve: boolean) {
    setActionBusyId(orderId);
    setBannerError(null);
    try {
      const res = approve
        ? await api.approveBkashOrder(orderId)
        : await api.rejectBkashOrder(orderId, 'Transaction ID or amount mismatch');
      setBkashOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setNotice(`Order ${res.order.orderRef} marked ${res.order.status}.`);
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to process bKash order.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleRefundDecision(refundId: string, status: 'APPROVED' | 'REJECTED') {
    setActionBusyId(refundId);
    try {
      const res = await api.resolveRefundRequest(refundId, status, `Reviewed by ${currentUser.username}`);
      setRefunds((prev) => prev.map((r) => (r.id === refundId ? res.refund : r)));
      setNotice(`Refund ${res.refund.orderRef} marked ${status}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update refund.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleMarketReview(itemId: string, status: 'APPROVED' | 'REJECTED') {
    setActionBusyId(itemId);
    try {
      const res = await api.reviewMarketplaceItem(itemId, status, status === 'REJECTED' ? 'Policy guidelines' : undefined);
      setMarketItems((prev) => prev.map((m) => (m.id === itemId ? res.item : m)));
      setNotice(`Marketplace item ${res.item.title} ${status}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleTicketReply(ticketId: string) {
    const content = (replyDrafts[ticketId] || '').trim();
    if (!content) return;
    setActionBusyId(ticketId);
    try {
      const res = await api.replySupportTicket(ticketId, { content });
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Reply failed.');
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

  if (!statusInfo?.canAccessDashboard) {
    return (
      <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0">
        <header className="h-[52px] shrink-0 px-4 flex items-center gap-3 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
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

            {gateError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                {gateError}
              </div>
            )}

            <form onSubmit={handleGateSubmit} className="space-y-4">
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  required
                  minLength={statusInfo?.canClaimFirstOwner ? 8 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Owner passcode"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={gateSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium cursor-pointer"
              >
                {gateSubmitting ? 'Verifying...' : 'Open Owner Dashboard'}
              </button>
            </form>
            <div className="pt-3 border-t border-white/[0.06] text-xs text-zinc-400">
              Private direct messages remain strictly confidential and isolated from governance views.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pendingBkashCount = bkashOrders.filter((o) => o.status === 'PENDING').length;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      <header className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0" />
          <h1 className="font-display font-bold text-sm text-white truncate">
            Owner & Admin Console
          </h1>
          <span className="hidden sm:inline text-xs text-zinc-400">
            · {ROLE_LABELS[statusInfo.platformRole]}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboardData()}
          disabled={loadingData}
          className="px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        <div className="px-4 py-3 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-start gap-3 text-xs text-zinc-300">
          <Lock className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
          <span>
            Confidentiality boundary active: private direct messages and non-member chats cannot be accessed from governance views.
          </span>
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
            {notice}
          </div>
        )}
        {bannerError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {bannerError}
          </div>
        )}

        {/* Overview KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Total Servers</div>
            <div className="mt-1 text-2xl font-display font-bold font-mono-tabular text-white">
              {servers.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Total Users</div>
            <div className="mt-1 text-2xl font-display font-bold font-mono-tabular text-white">
              {securityAnalytics.totalUsers ?? users.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Pending bKash Orders</div>
            <div className="mt-1 text-2xl font-display font-bold font-mono-tabular text-pink-300">
              {pendingBkashCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
            <div className="text-xs text-zinc-400">Open Tickets / Reports</div>
            <div className="mt-1 text-2xl font-display font-bold font-mono-tabular text-[#22D3EE]">
              {tickets.filter((t) => t.status === 'OPEN').length + reports.filter((r) => r.status === 'OPEN').length}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
          {[
            { id: 'servers', label: 'Servers', icon: Globe },
            { id: 'roles', label: 'Users & Roles', icon: Users },
            { id: 'bkash', label: `bKash & Refunds (${pendingBkashCount})`, icon: Smartphone },
            { id: 'marketplace', label: 'Marketplace Review', icon: ShoppingBag },
            { id: 'support', label: 'Support Queue', icon: LifeBuoy },
            { id: 'security', label: 'Security & Reports', icon: ShieldAlert },
            { id: 'audit', label: 'Audit Logs', icon: Activity },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as typeof activeTab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === t.id ? 'bg-[#262830] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Servers Tab */}
        {activeTab === 'servers' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serverSearch}
                  onChange={(e) => setServerSearch(e.target.value)}
                  placeholder="Filter servers..."
                  className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                {(['all', 'public', 'private'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setVisibilityFilter(vis)}
                    className={`px-2.5 py-1 rounded-lg text-xs capitalize cursor-pointer ${
                      visibilityFilter === vis ? 'bg-[#262830] text-white' : 'text-zinc-400'
                    }`}
                  >
                    {vis}
                  </button>
                ))}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ServerStatus)}
                  className="px-3 py-1.5 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-zinc-200"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs text-zinc-400">
                    <th className="py-3 px-4">Server</th>
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4 text-right">Members</th>
                    <th className="py-3 px-4 text-right">Boost</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {servers.map((srv) => (
                    <tr key={srv.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-semibold text-white">
                        {srv.name} {srv.verifiedBadge ? '✓ Verified' : ''}
                      </td>
                      <td className="py-2.5 px-4 text-zinc-300">{srv.ownerUsername}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-zinc-200">{srv.memberCount}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-[#22D3EE]">
                        Lvl {srv.boostLevel} ({srv.boostCount})
                      </td>
                      <td className={`py-2.5 px-4 font-semibold ${STATUS_META[srv.status].colorClass}`}>
                        {STATUS_META[srv.status].label}
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-1.5">
                        <button
                          type="button"
                          disabled={actionBusyId === srv.id}
                          onClick={() =>
                            void handleServerUpdate(srv.id, { verifiedBadge: !srv.verifiedBadge })
                          }
                          className="px-2 py-1 rounded bg-[#22D3EE]/15 text-[#22D3EE] cursor-pointer"
                        >
                          <BadgeCheck className="w-3.5 h-3.5 inline" /> {srv.verifiedBadge ? 'Unverify' : 'Verify'}
                        </button>
                        {srv.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleServerUpdate(srv.id, { status: 'active' })}
                            className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3 inline" /> Activate
                          </button>
                        )}
                        {srv.status !== 'suspended' && (
                          <button
                            type="button"
                            onClick={() => void handleServerUpdate(srv.id, { status: 'suspended' })}
                            className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 cursor-pointer"
                          >
                            <PauseCircle className="w-3 h-3 inline" /> Suspend
                          </button>
                        )}
                        {srv.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={() => void handleServerUpdate(srv.id, { status: 'archived' })}
                            className="px-2 py-1 rounded bg-white/10 text-zinc-300 cursor-pointer"
                          >
                            <Archive className="w-3 h-3 inline" /> Archive
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Users & Roles Tab */}
        {activeTab === 'roles' && (
          <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
            {!statusInfo.canManageRoles ? (
              <div className="p-6 text-xs text-zinc-400">
                Only the Platform Owner can manage accounts, roles, and bans.
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs text-zinc-400">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">NEXORA ID</th>
                    <th className="py-3 px-4">Status / Moderation</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {users.map((usr) => (
                    <tr key={usr.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 flex items-center gap-2">
                        <Avatar src={usr.avatarUrl} username={usr.username} size="xs" />
                        <span className="font-semibold text-white">{usr.username}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-zinc-400">{usr.nexoraId}</td>
                      <td className="py-2.5 px-4">
                        {usr.isBanned ? (
                          <span className="text-rose-400 font-semibold">BANNED</span>
                        ) : usr.isSuspended ? (
                          <span className="text-amber-300 font-semibold">SUSPENDED</span>
                        ) : (
                          <span className="text-emerald-400">Active</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          disabled={actionBusyId === usr.id}
                          value={usr.platformRole}
                          onChange={(e) => void handleRoleChange(usr.id, e.target.value as PlatformRole)}
                          className="px-2.5 py-1 rounded bg-[#111214] border border-white/10 text-white"
                        >
                          <option value="member">Member</option>
                          <option value="moderator">Moderator</option>
                          <option value="platform_owner">Platform Owner</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-1.5">
                        {usr.id !== currentUser.id && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handleModerationUser(usr.id, usr.isSuspended ? 'unsuspend' : 'suspend')
                              }
                              className="px-2 py-1 rounded bg-amber-500/15 text-amber-300 cursor-pointer"
                            >
                              {usr.isSuspended ? 'Unsuspend' : 'Suspend'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleModerationUser(usr.id, usr.isBanned ? 'unban' : 'ban')
                              }
                              className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 cursor-pointer"
                            >
                              <Ban className="w-3 h-3 inline" /> {usr.isBanned ? 'Unban' : 'Ban'}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* bKash Orders & Refunds Tab */}
        {activeTab === 'bkash' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <div className="px-4 py-3 border-b border-white/[0.06] font-display font-bold text-xs text-white">
                Bangladesh bKash Personal Orders (Receiver: 01320355950)
              </div>
              <table className="w-full text-left border-collapse min-w-[740px] text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-zinc-400">
                    <th className="py-2.5 px-4">Order Ref</th>
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-4">Sender / TrxID</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Verify</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {bkashOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-zinc-500">
                        No bKash payment orders submitted yet.
                      </td>
                    </tr>
                  ) : (
                    bkashOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2.5 px-4 font-mono-tabular text-white">{o.orderRef}</td>
                        <td className="py-2.5 px-4 text-zinc-300">{o.username}</td>
                        <td className="py-2.5 px-4 text-zinc-200">{o.itemTitle}</td>
                        <td className="py-2.5 px-4 font-mono-tabular text-zinc-400">
                          {o.senderNumber} · <strong className="text-white">{o.trxId}</strong>
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-pink-300">৳{o.amountBdt}</td>
                        <td className="py-2.5 px-4 font-semibold">{o.status}</td>
                        <td className="py-2.5 px-4 text-right space-x-1.5">
                          {o.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={actionBusyId === o.id}
                                onClick={() => void handleBkashDecision(o.id, true)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === o.id}
                                onClick={() => void handleBkashDecision(o.id, false)}
                                className="px-2.5 py-1 rounded bg-rose-600/30 text-rose-300 font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {refunds.length > 0 && (
              <div className="rounded-xl bg-[#16171B] border border-white/[0.06] p-4 space-y-3">
                <div className="font-display font-bold text-xs text-white">Refund Requests</div>
                {refunds.map((rf) => (
                  <div key={rf.id} className="p-3 rounded-xl bg-[#111214] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {rf.orderRef} · {rf.username} · ৳{rf.amountBdt}
                      </div>
                      <div className="text-zinc-400">{rf.reason}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-300">{rf.status}</span>
                      {rf.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRefundDecision(rf.id, 'APPROVED')}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRefundDecision(rf.id, 'REJECTED')}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Marketplace Review Tab */}
        {activeTab === 'marketplace' && (
          <div className="space-y-3">
            {marketItems.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#16171B] text-center text-xs text-zinc-500">
                No creator marketplace submissions yet.
              </div>
            ) : (
              marketItems.map((item) => (
                <div key={item.id} className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-white">
                      {item.title} · ৳{item.priceBdt} · <span className="text-[#22D3EE]">{item.status}</span>
                    </div>
                    <div className="text-zinc-400">
                      Creator: {item.creatorUsername} · {item.description}
                    </div>
                  </div>
                  {item.status === 'PENDING_REVIEW' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleMarketReview(item.id, 'APPROVED')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMarketReview(item.id, 'REJECTED')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600/30 text-rose-300 font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Support Queue Tab */}
        {activeTab === 'support' && (
          <div className="space-y-3">
            {tickets.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#16171B] text-center text-xs text-zinc-500">
                No support tickets in queue.
              </div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-white">
                      {t.ticketNumber} · {t.subject} ({t.username})
                    </div>
                    <select
                      value={t.status}
                      onChange={(e) =>
                        void api
                          .updateSupportTicketStatus(t.id, e.target.value as SupportTicketRecord['status'])
                          .then((res) => setTickets((prev) => prev.map((x) => (x.id === t.id ? res.ticket : x))))
                      }
                      className="px-2 py-1 rounded bg-[#111214] border border-white/10 text-white"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="PENDING">PENDING</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>
                  <div className="text-zinc-400">
                    Latest: {t.messages[t.messages.length - 1]?.content}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyDrafts[t.id] || ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="Reply as NEXORA Staff..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleTicketReply(t.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#6D5DF6] text-white font-semibold cursor-pointer"
                    >
                      Send Staff Reply
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Security & User Reports Tab */}
        {activeTab === 'security' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-bold text-white">User Safety Reports ({reports.length})</div>
              {reports.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#16171B] text-xs text-zinc-500">No reports submitted.</div>
              ) : (
                reports.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {r.targetType.toUpperCase()}: {r.targetLabel} · Reported by {r.reporterUsername}
                      </div>
                      <div className="text-zinc-400">{r.reason}</div>
                    </div>
                    {r.status === 'OPEN' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void api
                              .resolveUserReport(r.id, 'RESOLVED')
                              .then((res) => setReports((prev) => prev.map((x) => (x.id === r.id ? res.report : x))))
                          }
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void api
                              .resolveUserReport(r.id, 'DISMISSED')
                              .then((res) => setReports((prev) => prev.map((x) => (x.id === r.id ? res.report : x))))
                          }
                          className="px-2.5 py-1 rounded bg-white/10 text-zinc-300 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    ) : (
                      <span className="text-zinc-400">{r.status}</span>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <div className="px-4 py-3 border-b border-white/[0.06] font-bold text-xs text-white">
                Security Event Logs
              </div>
              <div className="divide-y divide-white/[0.05] text-xs max-h-72 overflow-y-auto">
                {securityLogs.map((s) => (
                  <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-mono-tabular text-[#22D3EE]">{s.event}</span> ·{' '}
                      <span className="text-zinc-300">{s.details}</span>
                    </div>
                    <span className="font-mono-tabular text-zinc-500 shrink-0">
                      {formatTimestamp(s.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Audit Logs Tab */}
        {activeTab === 'audit' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search actor, target, details..."
                className="flex-1 max-w-sm px-3.5 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white"
              />
              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white"
              >
                <option value="">All Actions</option>
                <option value="bkash.order_approved">bKash Approved</option>
                <option value="bkash.order_rejected">bKash Rejected</option>
                <option value="server.status_changed">Server Status</option>
                <option value="user.moderated">User Moderated</option>
                <option value="role.updated">Role Updated</option>
              </select>
            </div>
            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[740px] text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-zinc-400">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Actor</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-4">Target</th>
                    <th className="py-2.5 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono-tabular text-zinc-400">{formatTimestamp(log.timestamp)}</td>
                      <td className="py-2.5 px-4 text-zinc-200">{log.actorUsername}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-[#8E82FF]">{log.action}</td>
                      <td className="py-2.5 px-4 text-white">{log.targetLabel}</td>
                      <td className="py-2.5 px-4 text-zinc-300">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
