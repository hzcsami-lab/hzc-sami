import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Archive,
  Award,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Coins,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LifeBuoy,
  Loader2,
  Lock,
  Megaphone,
  Menu,
  PauseCircle,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { api, resolveApkDownloadUrl } from '../lib/api';
import type {
  ApkReleaseRecord,
  AuditLogRecord,
  BalanceDepositRequest,
  BkashPaymentOrder,
  EmergencyAlertRecord,
  MarketplaceItemRecord,
  OwnerServerSummary,
  OwnerStatusInfo,
  PlatformRole,
  PublicUser,
  RankDefinition,
  RefundRequestRecord,
  SecurityLogRecord,
  ServerStatus,
  ServerVisibility,
  SupportTicketRecord,
  UserReportRecord,
} from '../types';
import { Avatar, RankBadges } from './Avatar';

type OwnerTab =
  | 'servers'
  | 'roles'
  | 'ranks'
  | 'bkash'
  | 'marketplace'
  | 'apk'
  | 'emergency'
  | 'support'
  | 'security'
  | 'audit';

interface OwnerDashboardProps {
  currentUser: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onOpenMobileNav: () => void;
  ranks?: RankDefinition[];
  onRanksUpdated?: (ranks: RankDefinition[]) => void;
  onApkUpdated?: (apk: ApkReleaseRecord | null) => void;
  onEmergencyChanged?: () => void;
  initialTab?: OwnerTab;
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
  ranks: externalRanks,
  onRanksUpdated,
  onApkUpdated,
  onEmergencyChanged,
  initialTab,
}: OwnerDashboardProps) {
  const [statusInfo, setStatusInfo] = useState<OwnerStatusInfo | null>(null);
  const [loadingGate, setLoadingGate] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [gateSubmitting, setGateSubmitting] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<OwnerTab>(initialTab || 'servers');
  const [servers, setServers] = useState<OwnerServerSummary[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [bkashOrders, setBkashOrders] = useState<BkashPaymentOrder[]>([]);
  const [deposits, setDeposits] = useState<BalanceDepositRequest[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestRecord[]>([]);
  const [marketItems, setMarketItems] = useState<MarketplaceItemRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [securityAnalytics, setSecurityAnalytics] = useState<Record<string, number>>({});
  const [securityLogs, setSecurityLogs] = useState<SecurityLogRecord[]>([]);
  const [reports, setReports] = useState<UserReportRecord[]>([]);
  const [localRanks, setLocalRanks] = useState<RankDefinition[]>(externalRanks || []);
  const [apkRelease, setApkRelease] = useState<ApkReleaseRecord | null>(null);
  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlertRecord[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Owner extended tool state
  const [issuedResetToken, setIssuedResetToken] = useState<{
    username: string;
    token: string;
    expiresInMinutes: number;
  } | null>(null);
  const [balanceTargetUser, setBalanceTargetUser] = useState<PublicUser | null>(null);
  const [balanceAction, setBalanceAction] = useState<'add' | 'deduct'>('add');
  const [balanceAmount, setBalanceAmount] = useState('100');
  const [balanceReason, setBalanceReason] = useState('');
  const [rankSelections, setRankSelections] = useState<Record<string, string>>({});

  // Create rank state
  const [rankName, setRankName] = useState('');
  const [rankIcon, setRankIcon] = useState('💠');
  const [rankColor, setRankColor] = useState('#A78BFA');
  const [rankGradient, setRankGradient] = useState('linear-gradient(135deg,#6D5DF6,#06B6D4)');
  const [rankPrice, setRankPrice] = useState('250');
  const [rankDays, setRankDays] = useState('30');
  const [rankPurchasable, setRankPurchasable] = useState(true);
  const [rankDesc, setRankDesc] = useState('');

  // APK upload state
  const [apkVersion, setApkVersion] = useState('2.5.0');
  const [apkNotes, setApkNotes] = useState('');
  const [apkUploading, setApkUploading] = useState(false);

  // Emergency broadcast state
  const [emgTitle, setEmgTitle] = useState('');
  const [emgMessage, setEmgMessage] = useState('');
  const [emgSeverity, setEmgSeverity] = useState<'info' | 'warning' | 'critical'>('critical');
  const [emgTargetMode, setEmgTargetMode] = useState<'all' | 'selected'>('all');
  const [emgSelectedUserIds, setEmgSelectedUserIds] = useState<string[]>([]);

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
        const [usrRes, payRes, depRes, rnkRes, apkRes, emgRes] = await Promise.all([
          api.getOwnerUsers(),
          api.getOwnerPayments(),
          api.getOwnerDeposits(),
          api.getRanks(),
          api.getLatestApk(),
          api.getOwnerEmergencyAlerts(),
        ]);
        setUsers(usrRes.users);
        setBkashOrders(payRes.orders);
        setRefunds(payRes.refunds);
        setDeposits(depRes.deposits);
        setLocalRanks(rnkRes.ranks);
        setApkRelease(apkRes.apkRelease);
        setEmergencyAlerts(emgRes.alerts);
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
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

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

  async function handleIssueResetToken(usr: PublicUser) {
    setActionBusyId(usr.id);
    setBannerError(null);
    try {
      const res = await api.issueOwnerResetToken(usr.id);
      setIssuedResetToken(res);
      setNotice(`One-time password reset token generated for ${res.username}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to generate reset token.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleAssignRank(userId: string, rankId: string, action: 'assign' | 'revoke') {
    if (!rankId) return;
    setActionBusyId(userId);
    setBannerError(null);
    try {
      const res = await api.assignUserRank(userId, { rankId, action });
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      if (userId === currentUser.id) onUserUpdated(res.user);
      setNotice(action === 'assign' ? `Rank assigned to ${res.user.username}.` : `Rank revoked.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update user rank.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleSubmitBalanceAdjust(e: FormEvent) {
    e.preventDefault();
    if (!balanceTargetUser) return;
    const amt = Math.round(Number(balanceAmount) || 0);
    if (amt <= 0 || !balanceReason.trim()) {
      setBannerError('Enter a positive amount and reason.');
      return;
    }
    setActionBusyId(balanceTargetUser.id);
    setBannerError(null);
    try {
      const res = await api.adjustOwnerUserBalance(balanceTargetUser.id, {
        action: balanceAction,
        amountBdt: amt,
        reason: balanceReason.trim(),
      });
      setUsers((prev) => prev.map((u) => (u.id === balanceTargetUser.id ? res.user : u)));
      setNotice(
        `${balanceAction === 'add' ? 'Credited' : 'Deducted'} ৳${amt} for ${res.user.username}. New balance: ৳${res.balanceBdt}.`
      );
      setBalanceTargetUser(null);
      setBalanceReason('');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to adjust balance.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDepositDecision(depositId: string, approve: boolean) {
    setActionBusyId(depositId);
    setBannerError(null);
    try {
      const res = approve
        ? await api.approveBalanceDeposit(depositId)
        : await api.rejectBalanceDeposit(depositId, 'bKash TrxID or amount mismatch');
      setDeposits((prev) => prev.map((d) => (d.id === depositId ? res.deposit : d)));
      setNotice(`Deposit ${res.deposit.depositRef} marked ${res.deposit.status}.`);
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to process deposit.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCreateRank(e: FormEvent) {
    e.preventDefault();
    setBannerError(null);
    setActionBusyId('create-rank');
    try {
      const priceVal = Math.max(0, Math.round(Number(rankPrice) || 0));
      const daysVal = Number(rankDays) > 0 ? Math.round(Number(rankDays)) : null;
      const res = await api.createOwnerRank({
        name: rankName,
        icon: rankIcon,
        color: rankColor,
        bgGradient: rankGradient,
        priceBdt: priceVal,
        durationDays: daysVal,
        purchasable: rankPurchasable && priceVal > 0,
        description: rankDesc || undefined,
      });
      const next = [...localRanks, res.rank];
      setLocalRanks(next);
      onRanksUpdated?.(next);
      setRankName('');
      setRankDesc('');
      setNotice(`Rank "${res.rank.name}" created.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to create rank.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleToggleRankFlag(rank: RankDefinition, field: 'active' | 'purchasable') {
    setActionBusyId(rank.id);
    try {
      const res = await api.updateOwnerRank(rank.id, { [field]: !rank[field] });
      const next = localRanks.map((r) => (r.id === rank.id ? res.rank : r));
      setLocalRanks(next);
      onRanksUpdated?.(next);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update rank.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleApkFilePick(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setBannerError('Please select a valid .apk Android package file.');
      return;
    }
    if (file.size > 14 * 1024 * 1024) {
      setBannerError('APK file must be 14 MB or smaller for direct edge hosting.');
      return;
    }
    if (!apkVersion.trim()) {
      setBannerError('Enter a version number (e.g. 2.5.0) before uploading.');
      return;
    }
    setApkUploading(true);
    setBannerError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read APK file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadOwnerApk({
        version: apkVersion.trim(),
        fileName: file.name,
        releaseNotes: apkNotes.trim(),
        dataBase64,
      });
      setApkRelease(res.apkRelease);
      onApkUpdated?.(res.apkRelease);
      setNotice(`Uploaded ${res.apkRelease.fileName} (v${res.apkRelease.version}).`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to upload APK.');
    } finally {
      setApkUploading(false);
    }
  }

  async function handleDeleteApk() {
    setApkUploading(true);
    try {
      await api.deleteOwnerApk();
      setApkRelease(null);
      onApkUpdated?.(null);
      setNotice('Active APK release removed.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to remove APK.');
    } finally {
      setApkUploading(false);
    }
  }

  async function handleBroadcastEmergency(e: FormEvent) {
    e.preventDefault();
    setBannerError(null);
    setActionBusyId('emergency-send');
    try {
      const res = await api.broadcastEmergencyAlert({
        title: emgTitle.trim(),
        message: emgMessage.trim(),
        severity: emgSeverity,
        targetUserIds: emgTargetMode === 'selected' ? emgSelectedUserIds : null,
      });
      setEmergencyAlerts((prev) => [res.alert, ...prev]);
      onEmergencyChanged?.();
      setEmgTitle('');
      setEmgMessage('');
      setEmgSelectedUserIds([]);
      setNotice(`Emergency alert "${res.alert.title}" broadcasted.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to send emergency alert.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleToggleEmergencyActive(alert: EmergencyAlertRecord) {
    setActionBusyId(alert.id);
    try {
      const res = await api.updateOwnerEmergencyAlert(alert.id, !alert.active);
      setEmergencyAlerts((prev) => prev.map((a) => (a.id === alert.id ? res.alert : a)));
      onEmergencyChanged?.();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update alert.');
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

  const pendingBkashCount =
    bkashOrders.filter((o) => o.status === 'PENDING').length +
    deposits.filter((d) => d.status === 'PENDING').length;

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
            <div className="text-xs text-zinc-400">Pending bKash / Deposits</div>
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
            { id: 'ranks', label: `Ranks (${localRanks.length})`, icon: Award },
            { id: 'bkash', label: `bKash & Deposits (${pendingBkashCount})`, icon: Smartphone },
            { id: 'marketplace', label: 'Marketplace Review', icon: ShoppingBag },
            { id: 'apk', label: 'Android APK', icon: Upload },
            { id: 'emergency', label: 'Emergency Alerts', icon: Megaphone },
            { id: 'support', label: 'Support Queue', icon: LifeBuoy },
            { id: 'security', label: 'Security & Reports', icon: ShieldAlert },
            { id: 'audit', label: 'Audit Logs', icon: Activity },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as OwnerTab)}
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
          <div className="space-y-4">
            {issuedResetToken && (
              <div className="p-4 rounded-xl bg-[#6D5DF6]/15 border border-[#6D5DF6]/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-white">
                    One-Time Password Reset Token for @{issuedResetToken.username}
                  </div>
                  <div className="text-zinc-300 mt-0.5">
                    Share this token securely with the user (expires in {issuedResetToken.expiresInMinutes} mins):{' '}
                    <code className="px-2 py-0.5 rounded bg-[#111214] text-[#22D3EE] font-mono-tabular">
                      {issuedResetToken.token}
                    </code>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(issuedResetToken.token)}
                  className="px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Token</span>
                </button>
              </div>
            )}

            {balanceTargetUser && (
              <form
                onSubmit={handleSubmitBalanceAdjust}
                className="p-4 rounded-xl bg-[#16171B] border border-[#22D3EE]/35 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end text-xs"
              >
                <div className="sm:col-span-5 flex items-center justify-between">
                  <span className="font-semibold text-white">
                    Adjust Store Credit Balance · @{balanceTargetUser.username}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBalanceTargetUser(null)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <select
                  value={balanceAction}
                  onChange={(e) => setBalanceAction(e.target.value as 'add' | 'deduct')}
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                >
                  <option value="add">+ Add Credit (৳)</option>
                  <option value="deduct">- Deduct Credit (৳)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={50000}
                  required
                  value={balanceAmount}
                  onChange={(e) => setBalanceAmount(e.target.value)}
                  placeholder="Amount (BDT)"
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                />
                <input
                  type="text"
                  required
                  value={balanceReason}
                  onChange={(e) => setBalanceReason(e.target.value)}
                  placeholder="Audit reason..."
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                />
                <button
                  type="submit"
                  disabled={actionBusyId === balanceTargetUser.id}
                  className="px-3 py-2 rounded-lg bg-[#6D5DF6] text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  Apply Balance
                </button>
              </form>
            )}

            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              {!statusInfo.canManageRoles ? (
                <div className="p-6 text-xs text-zinc-400">
                  Only the Platform Owner can manage accounts, roles, ranks, and balances.
                </div>
              ) : (
                <table className="w-full text-left border-collapse min-w-[920px]">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-xs text-zinc-400">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">NEXORA ID</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Ranks (click to revoke)</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4 text-right">Owner Tools</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-xs">
                    {users.map((usr) => {
                      const selectedRank = rankSelections[usr.id] || localRanks[0]?.id || '';
                      return (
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
                            <div className="flex flex-wrap items-center gap-1.5">
                              <RankBadges rankIds={usr.rankIds} ranks={localRanks} maxCount={4} />
                              {(usr.rankIds || []).length > 0 && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      void handleAssignRank(usr.id, e.target.value, 'revoke');
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-[#111214] border border-rose-500/30 text-[10px] text-rose-300"
                                >
                                  <option value="">Revoke...</option>
                                  {(usr.rankIds || []).map((rid) => {
                                    const r = localRanks.find((x) => x.id === rid);
                                    return (
                                      <option key={rid} value={rid}>
                                        {r ? r.name : rid}
                                      </option>
                                    );
                                  })}
                                </select>
                              )}
                              <div className="flex items-center gap-1">
                                <select
                                  value={selectedRank}
                                  onChange={(e) =>
                                    setRankSelections((prev) => ({ ...prev, [usr.id]: e.target.value }))
                                  }
                                  className="px-1.5 py-0.5 rounded bg-[#111214] border border-white/10 text-[11px] text-zinc-200 max-w-[120px]"
                                >
                                  {localRanks.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.icon} {r.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={!selectedRank || actionBusyId === usr.id}
                                  onClick={() => void handleAssignRank(usr.id, selectedRank, 'assign')}
                                  className="px-2 py-0.5 rounded bg-[#6D5DF6]/25 text-[#A59BFF] hover:bg-[#6D5DF6]/40 cursor-pointer"
                                >
                                  +Rank
                                </button>
                              </div>
                            </div>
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
                          <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={actionBusyId === usr.id}
                              onClick={() => setBalanceTargetUser(usr)}
                              className="px-2 py-1 rounded bg-[#22D3EE]/15 text-[#22D3EE] cursor-pointer"
                            >
                              <Coins className="w-3 h-3 inline mr-0.5" /> Balance
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === usr.id}
                              onClick={() => void handleIssueResetToken(usr)}
                              className="px-2 py-1 rounded bg-[#6D5DF6]/20 text-[#A59BFF] cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3 inline mr-0.5" /> Reset Key
                            </button>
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
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Custom Ranks Management Tab */}
        {activeTab === 'ranks' && (
          <div className="space-y-5">
            {!statusInfo.canManageRoles ? (
              <div className="p-6 rounded-xl bg-[#16171B] text-xs text-zinc-400">
                Only Verified Platform Owner can create or modify NEXORA Ranks.
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleCreateRank}
                  className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
                >
                  <div className="sm:col-span-3 font-display font-bold text-sm text-white">
                    Create Custom Rank
                  </div>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    value={rankName}
                    onChange={(e) => setRankName(e.target.value)}
                    placeholder="Rank Name (e.g., VANGUARD)"
                    className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    maxLength={4}
                    value={rankIcon}
                    onChange={(e) => setRankIcon(e.target.value)}
                    placeholder="Icon emoji (e.g. 💠)"
                    className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={rankPrice}
                    onChange={(e) => setRankPrice(e.target.value)}
                    placeholder="Price (BDT, 0 = Owner assign only)"
                    className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                  />
                  <input
                    type="text"
                    value={rankColor}
                    onChange={(e) => setRankColor(e.target.value)}
                    placeholder="Text hex (#A78BFA)"
                    className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    value={rankGradient}
                    onChange={(e) => setRankGradient(e.target.value)}
                    placeholder="CSS gradient"
                    className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={rankDays}
                    onChange={(e) => setRankDays(e.target.value)}
                    placeholder="Duration days (0 = Lifetime)"
                    className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                  />
                  <input
                    type="text"
                    maxLength={160}
                    value={rankDesc}
                    onChange={(e) => setRankDesc(e.target.value)}
                    placeholder="Rank description..."
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rankPurchasable}
                        onChange={(e) => setRankPurchasable(e.target.checked)}
                        className="accent-[#6D5DF6]"
                      />
                      <span>Sell in Store</span>
                    </label>
                    <button
                      type="submit"
                      disabled={actionBusyId === 'create-rank'}
                      className="px-4 py-2 rounded-lg bg-[#6D5DF6] text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Create Rank
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {localRanks.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold border border-white/10"
                            style={{ background: r.bgGradient, color: r.color }}
                          >
                            <span>{r.icon}</span>
                            <span>{r.name}</span>
                          </span>
                          <span className="font-mono-tabular text-[#22D3EE]">
                            {r.priceBdt > 0 ? `৳${r.priceBdt}` : 'Assigned'}
                          </span>
                        </div>
                        <p className="text-zinc-400 truncate">{r.description || 'Identity Rank'}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={actionBusyId === r.id}
                          onClick={() => void handleToggleRankFlag(r, 'purchasable')}
                          className={`px-2.5 py-1 rounded border cursor-pointer ${
                            r.purchasable
                              ? 'bg-[#6D5DF6]/20 border-[#6D5DF6]/40 text-white'
                              : 'bg-[#111214] border-white/10 text-zinc-400'
                          }`}
                        >
                          {r.purchasable ? 'Store ON' : 'Store OFF'}
                        </button>
                        <button
                          type="button"
                          disabled={actionBusyId === r.id}
                          onClick={() => void handleToggleRankFlag(r, 'active')}
                          className={`px-2.5 py-1 rounded border cursor-pointer ${
                            r.active
                              ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
                              : 'bg-rose-500/20 border-rose-500/35 text-rose-300'
                          }`}
                        >
                          {r.active ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* bKash Orders, Balance Deposits & Refunds Tab */}
        {activeTab === 'bkash' && (
          <div className="space-y-6">
            {/* Balance Top-Up Deposits */}
            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <div className="px-4 py-3 border-b border-white/[0.06] font-display font-bold text-xs text-white">
                bKash Balance Top-Up Deposits (Manual Verification · Receiver: 01320355950)
              </div>
              <table className="w-full text-left border-collapse min-w-[740px] text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-zinc-400">
                    <th className="py-2.5 px-4">Ref</th>
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-4">Sender / TrxID</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Verify</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {deposits.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-500">
                        No balance top-up deposit requests yet.
                      </td>
                    </tr>
                  ) : (
                    deposits.map((dep) => (
                      <tr key={dep.id}>
                        <td className="py-2.5 px-4 font-mono-tabular text-white">{dep.depositRef}</td>
                        <td className="py-2.5 px-4 text-zinc-300">{dep.username}</td>
                        <td className="py-2.5 px-4 font-mono-tabular text-zinc-400">
                          {dep.senderNumber} · <strong className="text-white">{dep.trxId}</strong>
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-[#22D3EE]">৳{dep.amountBdt}</td>
                        <td className="py-2.5 px-4 font-semibold">{dep.status}</td>
                        <td className="py-2.5 px-4 text-right space-x-1.5">
                          {dep.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={actionBusyId === dep.id}
                                onClick={() => void handleDepositDecision(dep.id, true)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={actionBusyId === dep.id}
                                onClick={() => void handleDepositDecision(dep.id, false)}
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

            <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-x-auto">
              <div className="px-4 py-3 border-b border-white/[0.06] font-display font-bold text-xs text-white">
                Bangladesh bKash Personal Item Orders (Receiver: 01320355950)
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

        {/* Android APK Manager Tab */}
        {activeTab === 'apk' && (
          <div className="space-y-4">
            {!statusInfo.canManageRoles ? (
              <div className="p-6 rounded-xl bg-[#16171B] text-xs text-zinc-400">
                Only Verified Platform Owner can publish the official Android APK release.
              </div>
            ) : (
              <>
                <div className="p-5 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-4 text-xs">
                  <div className="font-display font-bold text-sm text-white">
                    Upload Official NEXORA Android APK (Max 14 MB)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={apkVersion}
                      onChange={(e) => setApkVersion(e.target.value)}
                      placeholder="Version (e.g., 2.5.0)"
                      className="px-3.5 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <label className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white font-semibold text-center cursor-pointer flex items-center justify-center gap-2">
                      <Upload className="w-4 h-4" />
                      <span>{apkUploading ? 'Uploading APK...' : 'Select & Publish .apk File'}</span>
                      <input
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        disabled={apkUploading}
                        onChange={(e) => {
                          void handleApkFilePick(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={apkNotes}
                    onChange={(e) => setApkNotes(e.target.value)}
                    placeholder="Release notes (shown on Download App page)..."
                    className="w-full px-3.5 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                </div>

                {apkRelease ? (
                  <div className="p-5 rounded-xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="font-display font-bold text-sm text-white">
                        Live Release: {apkRelease.fileName} (v{apkRelease.version})
                      </div>
                      <div className="text-zinc-400 font-mono-tabular">
                        Size: {(apkRelease.sizeBytes / (1024 * 1024)).toFixed(2)} MB · Uploaded{' '}
                        {formatTimestamp(apkRelease.uploadedAt)}
                      </div>
                      <div className="text-zinc-300">{apkRelease.releaseNotes}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={resolveApkDownloadUrl()}
                        download={apkRelease.fileName}
                        className="px-3 py-2 rounded-lg bg-[#212329] border border-white/10 text-white font-medium"
                      >
                        Test Download
                      </a>
                      <button
                        type="button"
                        disabled={apkUploading}
                        onClick={() => void handleDeleteApk()}
                        className="px-3 py-2 rounded-lg bg-rose-600/20 border border-rose-500/30 text-rose-300 cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 rounded-xl bg-[#16171B] text-center text-xs text-zinc-500">
                    No Android APK uploaded yet. Users on Download App will see a pending release message until you upload a real .apk build.
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Emergency Broadcasts Tab */}
        {activeTab === 'emergency' && (
          <div className="space-y-5">
            {!statusInfo.canManageRoles ? (
              <div className="p-6 rounded-xl bg-[#16171B] text-xs text-zinc-400">
                Only Verified Platform Owner can issue emergency alerts.
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleBroadcastEmergency}
                  className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-3 text-xs"
                >
                  <div className="font-display font-bold text-sm text-white">
                    Broadcast Emergency / Platform Alert
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={100}
                      value={emgTitle}
                      onChange={(e) => setEmgTitle(e.target.value)}
                      placeholder="Alert title (e.g., Scheduled Maintenance)"
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <select
                      value={emgSeverity}
                      onChange={(e) => setEmgSeverity(e.target.value as 'info' | 'warning' | 'critical')}
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    >
                      <option value="critical">Critical Severity</option>
                      <option value="warning">Warning Severity</option>
                      <option value="info">Info Announcement</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={800}
                    value={emgMessage}
                    onChange={(e) => setEmgMessage(e.target.value)}
                    placeholder="Emergency message details..."
                    className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <input
                          type="radio"
                          checked={emgTargetMode === 'all'}
                          onChange={() => setEmgTargetMode('all')}
                        />
                        <span>All Users</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <input
                          type="radio"
                          checked={emgTargetMode === 'selected'}
                          onChange={() => setEmgTargetMode('selected')}
                        />
                        <span>Specific Users ({emgSelectedUserIds.length})</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={actionBusyId === 'emergency-send'}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                    >
                      Send Broadcast Alert
                    </button>
                  </div>
                  {emgTargetMode === 'selected' && (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-2 border-t border-white/[0.06]">
                      {users.map((u) => {
                        const checked = emgSelectedUserIds.includes(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() =>
                              setEmgSelectedUserIds((prev) =>
                                checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                              )
                            }
                            className={`px-2 py-1 rounded border cursor-pointer ${
                              checked
                                ? 'bg-[#6D5DF6]/25 border-[#6D5DF6] text-white'
                                : 'bg-[#111214] border-white/10 text-zinc-400'
                            }`}
                          >
                            {u.username}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </form>

                <div className="space-y-2.5">
                  {emergencyAlerts.map((al) => (
                    <div
                      key={al.id}
                      className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{al.title}</span>
                          <span className="uppercase text-[10px] font-semibold text-[#22D3EE]">
                            {al.severity}
                          </span>
                          <span className="text-zinc-500 font-mono-tabular">
                            · {al.acknowledgedByIds.length} acknowledged
                          </span>
                        </div>
                        <p className="text-zinc-300">{al.message}</p>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusyId === al.id}
                        onClick={() => void handleToggleEmergencyActive(al)}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                          al.active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/10 text-zinc-400'
                        }`}
                      >
                        {al.active ? 'Active (Click to End)' : 'Inactive (Re-activate)'}
                      </button>
                    </div>
                  ))}
                </div>
              </>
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
