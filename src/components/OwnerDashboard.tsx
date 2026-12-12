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
  Download,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  FlaskConical,
  Gem,
  Globe,
  KeyRound,
  LifeBuoy,
  Loader2,
  Lock,
  Megaphone,
  Menu,
  PauseCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, readFileAsDataUrl, resolveApkDownloadUrl } from '../lib/api';
import { STORE_CATEGORIES } from '../shared/storeCatalog';
import { TOPUP_CATEGORIES } from '../shared/topupCatalog';
import type {
  ApkReleaseRecord,
  AuditLogRecord,
  BalanceDepositRequest,
  BkashPaymentOrder,
  DecorationRarity,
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
  StoreCategoryId,
  StoreProductRecord,
  SupportTicketRecord,
  TopupCategoryId,
  TopupOrderRecord,
  TopupOrderStatus,
  TopupPackageRecord,
  TopupPaymentVerificationLog,
  TopupSupplierPublicConfig,
  TradingCardCategory,
  TradingCardDefinition,
  TradingCardRarity,
  UserReportRecord,
} from '../types';
import { ecosystemApi } from '../lib/ecosystemApi';
import { Avatar, RankBadges } from './Avatar';
import { StoreItemThumbnail } from './DecorationRenderer';
import { FeatureLabView } from './FeatureLabView';
import { TradingCardGraphic } from './TradingCardGraphic';
import type {
  AuctionRecord,
  MiniAppRecord,
  PlatformConfigState,
  SystemErrorLogRecord,
  TournamentRecord,
} from '../types';

type OwnerTab =
  | 'servers'
  | 'roles'
  | 'ranks'
  | 'decorations'
  | 'cards'
  | 'topup'
  | 'bkash'
  | 'marketplace'
  | 'apk'
  | 'emergency'
  | 'support'
  | 'security'
  | 'audit'
  | 'feature_lab'
  | 'governance';

interface OwnerDashboardProps {
  currentUser: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onOpenMobileNav: () => void;
  ranks?: RankDefinition[];
  onRanksUpdated?: (ranks: RankDefinition[]) => void;
  onApkUpdated?: (apk: ApkReleaseRecord | null) => void;
  onEmergencyChanged?: () => void;
  onCatalogChanged?: () => void;
  onPlatformConfigChanged?: (cfg: PlatformConfigState) => void;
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
  onCatalogChanged,
  onPlatformConfigChanged,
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
  const [storeProducts, setStoreProducts] = useState<StoreProductRecord[]>([]);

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

  // Decoration Manager state
  const [decSearch, setDecSearch] = useState('');
  const [decCategoryFilter, setDecCategoryFilter] = useState<string>('all');
  const [decRarityFilter, setDecRarityFilter] = useState<string>('all');
  const [decPage, setDecPage] = useState(1);
  const [decTitle, setDecTitle] = useState('');
  const [decDesc, setDecDesc] = useState('');
  const [decCategory, setDecCategory] = useState<StoreCategoryId>('avatar_frames');
  const [decRarity, setDecRarity] = useState<DecorationRarity>('epic');
  const [decCollection, setDecCollection] = useState('Owner Originals');
  const [decPriceBdt, setDecPriceBdt] = useState('180');
  const [decIsFree, setDecIsFree] = useState(false);
  const [decAnimated, setDecAnimated] = useState(false);
  const [decLimited, setDecLimited] = useState(false);
  const [decStock, setDecStock] = useState('');
  const [decPrimary, setDecPrimary] = useState('#6D5DF6');
  const [decSecondary, setDecSecondary] = useState('#22D3EE');
  const [decAccent, setDecAccent] = useState('#A78BFA');
  const [decImageUrl, setDecImageUrl] = useState<string | null>(null);
  const [decUploading, setDecUploading] = useState(false);

  const [editingDec, setEditingDec] = useState<StoreProductRecord | null>(null);
  const [editDecTitle, setEditDecTitle] = useState('');
  const [editDecDesc, setEditDecDesc] = useState('');
  const [editDecCategory, setEditDecCategory] = useState<StoreCategoryId>('avatar_frames');
  const [editDecRarity, setEditDecRarity] = useState<DecorationRarity>('epic');
  const [editDecCollection, setEditDecCollection] = useState('');
  const [editDecPriceBdt, setEditDecPriceBdt] = useState('0');
  const [editDecIsFree, setEditDecIsFree] = useState(false);
  const [editDecActive, setEditDecActive] = useState(true);
  const [editDecAnimated, setEditDecAnimated] = useState(false);
  const [editDecLimited, setEditDecLimited] = useState(false);
  const [editDecStock, setEditDecStock] = useState('');
  const [editDecImageUrl, setEditDecImageUrl] = useState<string | null>(null);
  const [editDecUploading, setEditDecUploading] = useState(false);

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

  // NEXORA TOPUP Owner state
  const [topupPackages, setTopupPackages] = useState<TopupPackageRecord[]>([]);
  const [topupOrders, setTopupOrders] = useState<TopupOrderRecord[]>([]);
  const [topupLogs, setTopupLogs] = useState<TopupPaymentVerificationLog[]>([]);
  const [topupSupplier, setTopupSupplier] = useState<TopupSupplierPublicConfig | null>(null);
  const [topupStats, setTopupStats] = useState<{
    totalPackages: number;
    activePackages: number;
    totalOrders: number;
    awaitingVerification: number;
    readyOrProcessing: number;
    completedOrders: number;
    failedOrRejected: number;
    confirmedRevenueBdt: number;
  } | null>(null);
  const [topupOrderFilter, setTopupOrderFilter] = useState<'ALL' | TopupOrderStatus>('ALL');
  const [topupPkgCategoryFilter, setTopupPkgCategoryFilter] = useState<'all' | TopupCategoryId>('all');

  // Trading Cards Owner Management state
  const [ownerCards, setOwnerCards] = useState<TradingCardDefinition[]>([]);
  const [cardTitle, setCardTitle] = useState('');
  const [cardSubtitle, setCardSubtitle] = useState('Official Edition');
  const [cardDesc, setCardDesc] = useState('');
  const [cardCat, setCardCat] = useState<TradingCardCategory>('special_edition');
  const [cardRarity, setCardRarity] = useState<TradingCardRarity>('epic');
  const [cardGlyph, setCardGlyph] = useState('💎');
  const [cardMaxSupply, setCardMaxSupply] = useState('');
  const [cardClaimable, setCardClaimable] = useState(true);
  const [cardDistTargets, setCardDistTargets] = useState<Record<string, string>>({});
  const [topupPkgSearch, setTopupPkgSearch] = useState('');
  const [topupRejectReasonMap, setTopupRejectReasonMap] = useState<Record<string, string>>({});
  const [topupFulfillModalOrder, setTopupFulfillModalOrder] = useState<TopupOrderRecord | null>(null);
  const [topupFulfillStatus, setTopupFulfillStatus] = useState<'COMPLETED' | 'FAILED' | 'REFUNDED'>('COMPLETED');
  const [topupFulfillRef, setTopupFulfillRef] = useState('');
  const [topupFulfillVoucher, setTopupFulfillVoucher] = useState('');
  const [topupFulfillNote, setTopupFulfillNote] = useState('');

  const [topupSupEnabled, setTopupSupEnabled] = useState(false);
  const [topupSupName, setTopupSupName] = useState('');
  const [topupSupBaseUrl, setTopupSupBaseUrl] = useState('');
  const [topupSupUidUrl, setTopupSupUidUrl] = useState('');
  const [topupSupPartnerId, setTopupSupPartnerId] = useState('');
  const [topupSupAutoDispatch, setTopupSupAutoDispatch] = useState(false);
  const [topupSupApiKey, setTopupSupApiKey] = useState('');

  const [newTopupCat, setNewTopupCat] = useState<TopupCategoryId>('uid_topup');
  const [newTopupName, setNewTopupName] = useState('');
  const [newTopupDiamonds, setNewTopupDiamonds] = useState('');
  const [newTopupPrice, setNewTopupPrice] = useState('');
  const [newTopupBadge, setNewTopupBadge] = useState('');
  const [editingTopupPkg, setEditingTopupPkg] = useState<TopupPackageRecord | null>(null);
  const [editTopupName, setEditTopupName] = useState('');
  const [editTopupPrice, setEditTopupPrice] = useState('');
  const [editTopupBadge, setEditTopupBadge] = useState('');

  // Governance & Ecosystem state
  const [govConfig, setGovConfig] = useState<PlatformConfigState | null>(null);
  const [govHealth, setGovHealth] = useState<{
    metrics: Record<string, number>;
    integrations: Record<string, { configured: boolean; status: string }>;
    errorLogs: SystemErrorLogRecord[];
  } | null>(null);
  const [govMiniApps, setGovMiniApps] = useState<MiniAppRecord[]>([]);
  const [govAuctions, setGovAuctions] = useState<AuctionRecord[]>([]);
  const [govTournaments, setGovTournaments] = useState<TournamentRecord[]>([]);
  const [ownerAnalytics, setOwnerAnalytics] = useState<Awaited<
    ReturnType<typeof ecosystemApi.getOwnerAnalytics>
  > | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');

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
      const [srvRes, logRes, tktRes, secRes, mkRes, topRes] = await Promise.all([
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
        api.getOwnerTopupOverview(),
      ]);
      setServers(srvRes.servers);
      setAuditLogs(logRes.logs);
      setTickets(tktRes.tickets);
      setSecurityAnalytics(secRes.analytics);
      setSecurityLogs(secRes.securityLogs);
      setReports(secRes.reports);
      setMarketItems(mkRes.items);
      setTopupPackages(topRes.packages);
      setTopupOrders(topRes.orders);
      setTopupLogs(topRes.logs);
      setTopupSupplier(topRes.supplierConfig);
      setTopupStats(topRes.stats);
      setTopupSupEnabled(topRes.supplierConfig.enabled);
      setTopupSupName(topRes.supplierConfig.providerName);
      setTopupSupBaseUrl(topRes.supplierConfig.apiBaseUrl);
      setTopupSupUidUrl(topRes.supplierConfig.uidLookupUrl);
      setTopupSupPartnerId(topRes.supplierConfig.partnerId);
      setTopupSupAutoDispatch(topRes.supplierConfig.autoSubmitOnApproval);

      if (statusInfo.canManageRoles) {
        const [usrRes, payRes, depRes, rnkRes, apkRes, emgRes, catRes, crdRes] = await Promise.all([
          api.getOwnerUsers(),
          api.getOwnerPayments(),
          api.getOwnerDeposits(),
          api.getRanks(),
          api.getLatestApk(),
          api.getOwnerEmergencyAlerts(),
          api.getStoreCatalog(),
          api.getOwnerTradingCards(),
        ]);
        setUsers(usrRes.users);
        setBkashOrders(payRes.orders);
        setRefunds(payRes.refunds);
        setDeposits(depRes.deposits);
        setLocalRanks(rnkRes.ranks);
        setApkRelease(apkRes.apkRelease);
        setEmergencyAlerts(emgRes.alerts);
        setStoreProducts(catRes.products);
        setOwnerCards(crdRes.cards);

        const [cfgRes, hlthRes, maRes, aucRes, trnRes, analyticsRes] = await Promise.all([
          ecosystemApi.getOwnerPlatformConfig().catch(() => null),
          ecosystemApi.getOwnerSystemHealth().catch(() => null),
          ecosystemApi.getMiniApps().catch(() => ({ apps: [] })),
          ecosystemApi.getAuctions().catch(() => ({ auctions: [] })),
          ecosystemApi.getTournaments().catch(() => ({ tournaments: [] })),
          ecosystemApi.getOwnerAnalytics().catch(() => null),
        ]);
        if (cfgRes) setGovConfig(cfgRes.config);
        if (hlthRes) setGovHealth(hlthRes);
        if (analyticsRes) setOwnerAnalytics(analyticsRes);
        setGovMiniApps(maRes.apps || []);
        setGovAuctions(aucRes.auctions || []);
        setGovTournaments(trnRes.tournaments || []);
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

  async function handleDecImagePick(file: File | undefined, mode: 'create' | 'edit') {
    if (!file) return;
    setBannerError(null);
    if (mode === 'create') setDecUploading(true);
    else setEditDecUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file, 10);
      const uploaded = await api.uploadImage(dataUrl, 'store');
      if (mode === 'create') setDecImageUrl(uploaded.url);
      else setEditDecImageUrl(uploaded.url);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to upload decoration image.');
    } finally {
      if (mode === 'create') setDecUploading(false);
      else setEditDecUploading(false);
    }
  }

  async function handleCreateDecoration(e: FormEvent) {
    e.preventDefault();
    setBannerError(null);
    setActionBusyId('create-dec');
    try {
      const numericPrice = decIsFree ? 0 : Math.max(0, Math.round(Number(decPriceBdt) || 0));
      const numericStock = decLimited && Number(decStock) > 0 ? Math.round(Number(decStock)) : null;
      const res = await api.createStoreProduct({
        title: decTitle.trim(),
        description: decDesc.trim(),
        category: decCategory,
        rarity: decRarity,
        collection: decCollection.trim() || 'Owner Originals',
        priceBdt: numericPrice,
        isFree: decIsFree || numericPrice === 0,
        animated: decAnimated || decCategory === 'animated_frames' || decCategory === 'animated_banners',
        isLimited: decLimited,
        stock: numericStock,
        imageUrl: decImageUrl,
        primary: decPrimary,
        secondary: decSecondary,
        accent: decAccent,
      });
      setStoreProducts((prev) => [res.product, ...prev]);
      setDecTitle('');
      setDecDesc('');
      setDecImageUrl(null);
      setDecStock('');
      setNotice(`Decoration "${res.product.title}" published to Store.`);
      onCatalogChanged?.();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to create decoration.');
    } finally {
      setActionBusyId(null);
    }
  }

  function handleOpenEditDec(item: StoreProductRecord) {
    setEditingDec(item);
    setEditDecTitle(item.title);
    setEditDecDesc(item.description);
    setEditDecCategory(item.category);
    setEditDecRarity(item.rarity || 'premium');
    setEditDecCollection(item.collection || '');
    setEditDecPriceBdt(String(item.priceBdt));
    setEditDecIsFree(Boolean(item.isFree || item.priceBdt === 0));
    setEditDecActive(item.active);
    setEditDecAnimated(Boolean(item.animated));
    setEditDecLimited(Boolean(item.isLimited));
    setEditDecStock(item.stock !== null && item.stock !== undefined ? String(item.stock) : '');
    setEditDecImageUrl(item.imageUrl || null);
  }

  async function handleSaveEditDec(e: FormEvent) {
    e.preventDefault();
    if (!editingDec) return;
    setBannerError(null);
    setActionBusyId(editingDec.id);
    try {
      const numericPrice = editDecIsFree ? 0 : Math.max(0, Math.round(Number(editDecPriceBdt) || 0));
      const numericStock = editDecLimited && Number(editDecStock) > 0 ? Math.round(Number(editDecStock)) : null;
      const res = await api.updateStoreProduct(editingDec.id, {
        title: editDecTitle.trim(),
        description: editDecDesc.trim(),
        category: editDecCategory,
        rarity: editDecRarity,
        collection: editDecCollection.trim(),
        priceBdt: numericPrice,
        isFree: editDecIsFree || numericPrice === 0,
        active: editDecActive,
        animated: editDecAnimated,
        isLimited: editDecLimited,
        stock: numericStock,
        imageUrl: editDecImageUrl,
      });
      setStoreProducts((prev) => prev.map((p) => (p.id === editingDec.id ? res.product : p)));
      setEditingDec(null);
      setNotice(`Updated "${res.product.title}".`);
      onCatalogChanged?.();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update decoration.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleToggleDecActive(item: StoreProductRecord) {
    setActionBusyId(item.id);
    setBannerError(null);
    try {
      const res = await api.updateStoreProduct(item.id, { active: !item.active });
      setStoreProducts((prev) => prev.map((p) => (p.id === item.id ? res.product : p)));
      setNotice(`${res.product.title} is now ${res.product.active ? 'active' : 'disabled'}.`);
      onCatalogChanged?.();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to toggle item status.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDeleteDec(item: StoreProductRecord) {
    setActionBusyId(item.id);
    setBannerError(null);
    try {
      await api.deleteStoreProduct(item.id);
      setStoreProducts((prev) => prev.filter((p) => p.id !== item.id));
      setNotice(`Removed "${item.title}" from store catalog.`);
      onCatalogChanged?.();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to remove decoration.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleTopupVerify(orderId: string, decision: 'approve' | 'reject') {
    setActionBusyId(orderId);
    setBannerError(null);
    try {
      const reason = topupRejectReasonMap[orderId]?.trim() || 'bKash transaction could not be verified.';
      const res = await api.verifyOwnerTopupPayment(orderId, decision, decision === 'reject' ? reason : undefined);
      setNotice(
        decision === 'approve'
          ? `Approved bKash payment for ${res.order.orderRef}.${res.dispatchMessage ? ` ${res.dispatchMessage}` : ''}`
          : `Rejected order ${res.order.orderRef}.`
      );
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update top-up verification.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleTopupDispatch(order: TopupOrderRecord) {
    setActionBusyId(order.id);
    setBannerError(null);
    try {
      const res = await api.dispatchOwnerTopupOrder(order.id, order.status === 'FAILED' || order.status === 'PROCESSING');
      setNotice(`Dispatched ${res.order.orderRef} -> status ${res.order.status}.`);
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Supplier API dispatch failed.');
      await loadDashboardData();
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleTopupReconcileSubmit(e: FormEvent) {
    e.preventDefault();
    if (!topupFulfillModalOrder) return;
    setActionBusyId(topupFulfillModalOrder.id);
    setBannerError(null);
    try {
      const res = await api.updateOwnerTopupOrderStatus(topupFulfillModalOrder.id, {
        status: topupFulfillStatus,
        note: topupFulfillNote.trim() || undefined,
        supplierOrderRef: topupFulfillRef.trim() || undefined,
        voucherCode: topupFulfillVoucher.trim() || undefined,
      });
      setTopupFulfillModalOrder(null);
      setTopupFulfillRef('');
      setTopupFulfillVoucher('');
      setTopupFulfillNote('');
      setNotice(`Order ${res.order.orderRef} updated to ${res.order.status}.`);
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update order status.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleSaveTopupSupplier(e: FormEvent) {
    e.preventDefault();
    setActionBusyId('topup-supplier');
    setBannerError(null);
    try {
      const res = await api.saveOwnerTopupSupplier({
        enabled: topupSupEnabled,
        providerName: topupSupName,
        apiBaseUrl: topupSupBaseUrl,
        uidLookupUrl: topupSupUidUrl,
        partnerId: topupSupPartnerId,
        autoSubmitOnApproval: topupSupAutoDispatch,
        apiKey: topupSupApiKey.trim() || undefined,
      });
      setTopupSupplier(res.supplierConfig);
      setTopupSupApiKey('');
      setNotice('Saved Free Fire Top-Up Supplier API settings.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to save supplier configuration.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCreateTopupPackage(e: FormEvent) {
    e.preventDefault();
    setActionBusyId('topup-create-pkg');
    setBannerError(null);
    try {
      const res = await api.createOwnerTopupPackage({
        category: newTopupCat,
        name: newTopupName.trim(),
        diamonds: newTopupDiamonds.trim() ? Math.round(Number(newTopupDiamonds)) : null,
        priceBdt: Math.round(Number(newTopupPrice)),
        badge: newTopupBadge.trim() || null,
      });
      setNewTopupName('');
      setNewTopupDiamonds('');
      setNewTopupPrice('');
      setNewTopupBadge('');
      setNotice(`Added top-up package "${res.package.name}" (৳${res.package.priceBdt}).`);
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to add top-up package.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleSaveTopupPkgEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingTopupPkg) return;
    setActionBusyId(editingTopupPkg.id);
    setBannerError(null);
    try {
      const res = await api.updateOwnerTopupPackage(editingTopupPkg.id, {
        name: editTopupName.trim(),
        priceBdt: Math.round(Number(editTopupPrice)),
        badge: editTopupBadge.trim() || null,
      });
      setEditingTopupPkg(null);
      setNotice(`Updated "${res.package.name}" to ৳${res.package.priceBdt}.`);
      await loadDashboardData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update package.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleToggleTopupPkgActive(pkg: TopupPackageRecord) {
    setActionBusyId(pkg.id);
    setBannerError(null);
    try {
      const res = await api.updateOwnerTopupPackage(pkg.id, { active: !pkg.active });
      setTopupPackages((prev) => prev.map((p) => (p.id === pkg.id ? res.package : p)));
      setNotice(`${res.package.name} is now ${res.package.active ? 'active' : 'disabled'}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to toggle top-up package.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleExportTopupCsv() {
    setActionBusyId('topup-export');
    try {
      const res = await api.exportOwnerTopupOrders();
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice(`Exported ${res.filename}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to export top-up CSV.');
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
            { id: 'decorations', label: `Decorations (${storeProducts.length})`, icon: Sparkles },
            { id: 'cards', label: `Trading Cards (${ownerCards.length})`, icon: Award },
            {
              id: 'topup',
              label: `NEXORA TOPUP (${topupStats?.awaitingVerification ?? 0})`,
              icon: Gem,
            },
            { id: 'bkash', label: `bKash & Deposits (${pendingBkashCount})`, icon: Smartphone },
            { id: 'marketplace', label: 'Marketplace Review', icon: ShoppingBag },
            { id: 'apk', label: 'Android APK', icon: Upload },
            { id: 'emergency', label: 'Emergency Alerts', icon: Megaphone },
            { id: 'support', label: 'Support Queue', icon: LifeBuoy },
            { id: 'security', label: 'Security & Reports', icon: ShieldAlert },
            { id: 'audit', label: 'Audit Logs', icon: Activity },
            { id: 'feature_lab', label: 'Feature Lab (1,200+)', icon: FlaskConical },
            { id: 'governance', label: 'Governance & Ecosystem', icon: ShieldCheck },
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

        {/* Decorations & Store Catalog Manager Tab */}
        {activeTab === 'decorations' && (() => {
          const PAGE_SIZE = 24;
          const q = decSearch.trim().toLowerCase();
          const filtered = storeProducts.filter((p) => {
            if (decCategoryFilter !== 'all' && p.category !== decCategoryFilter) return false;
            if (decRarityFilter !== 'all' && (p.rarity || 'common') !== decRarityFilter) return false;
            if (q) {
              return (
                p.title.toLowerCase().includes(q) ||
                p.id.toLowerCase().includes(q) ||
                (p.collection || '').toLowerCase().includes(q)
              );
            }
            return true;
          });
          const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
          const safePage = Math.min(decPage, totalPages);
          const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

          return (
            <div className="space-y-5">
              {!statusInfo.canManageRoles ? (
                <div className="p-6 rounded-xl bg-[#16171B] text-xs text-zinc-400">
                  Only the Verified Platform Owner can create, price, upload, edit, or delete store decorations.
                </div>
              ) : (
                <>
                  {/* Create Custom Decoration Form */}
                  <form
                    onSubmit={handleCreateDecoration}
                    className="p-4 sm:p-5 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display font-bold text-sm text-white flex items-center gap-2">
                        <Plus className="w-4 h-4 text-[#22D3EE]" />
                        <span>Add New Decoration / Cosmetic Item</span>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-zinc-400">
                        Total Catalog: {storeProducts.length} items
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={decTitle}
                        onChange={(e) => setDecTitle(e.target.value)}
                        placeholder="Decoration title (e.g. Celestial Crown)"
                        className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                      />
                      <select
                        value={decCategory}
                        onChange={(e) => setDecCategory(e.target.value as StoreCategoryId)}
                        className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                      >
                        {STORE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={decRarity}
                        onChange={(e) => setDecRarity(e.target.value as DecorationRarity)}
                        className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                      >
                        <option value="free">Free</option>
                        <option value="premium">Premium</option>
                        <option value="epic">Epic</option>
                        <option value="legendary">Legendary</option>
                        <option value="exclusive">Exclusive</option>
                        <option value="limited">Limited</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={180}
                        value={decDesc}
                        onChange={(e) => setDecDesc(e.target.value)}
                        placeholder="Description shown in store preview..."
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                      />
                      <input
                        type="text"
                        value={decCollection}
                        onChange={(e) => setDecCollection(e.target.value)}
                        placeholder="Collection name"
                        className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          disabled={decIsFree}
                          value={decIsFree ? '0' : decPriceBdt}
                          onChange={(e) => setDecPriceBdt(e.target.value)}
                          placeholder="Price BDT"
                          className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white disabled:opacity-50 font-mono-tabular"
                        />
                        <label className="flex items-center gap-1 text-zinc-300 whitespace-nowrap cursor-pointer">
                          <input
                            type="checkbox"
                            checked={decIsFree}
                            onChange={(e) => setDecIsFree(e.target.checked)}
                            className="accent-[#6D5DF6]"
                          />
                          <span>Free</span>
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <span>Primary</span>
                        <input
                          type="color"
                          value={decPrimary}
                          onChange={(e) => setDecPrimary(e.target.value)}
                          className="w-7 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <span>Secondary</span>
                        <input
                          type="color"
                          value={decSecondary}
                          onChange={(e) => setDecSecondary(e.target.value)}
                          className="w-7 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <span>Accent</span>
                        <input
                          type="color"
                          value={decAccent}
                          onChange={(e) => setDecAccent(e.target.value)}
                          className="w-7 h-6 rounded bg-transparent cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={decAnimated}
                          onChange={(e) => setDecAnimated(e.target.checked)}
                          className="accent-[#22D3EE]"
                        />
                        <span>Animated</span>
                      </label>

                      <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={decLimited}
                          onChange={(e) => setDecLimited(e.target.checked)}
                          className="accent-amber-400"
                        />
                        <span>Limited Stock</span>
                      </label>

                      {decLimited && (
                        <input
                          type="number"
                          min={1}
                          value={decStock}
                          onChange={(e) => setDecStock(e.target.value)}
                          placeholder="Stock qty"
                          className="w-24 px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                        />
                      )}

                      <label className="px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-200 flex items-center gap-1.5 cursor-pointer">
                        {decUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE]" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-[#22D3EE]" />
                        )}
                        <span>{decImageUrl ? 'Replace Image / GIF' : 'Upload Image / GIF'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(e) => {
                            void handleDecImagePick(e.target.files?.[0], 'create');
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>

                      {decImageUrl && (
                        <button
                          type="button"
                          onClick={() => setDecImageUrl(null)}
                          className="text-rose-300 hover:underline cursor-pointer"
                        >
                          Clear image
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={actionBusyId === 'create-dec' || decUploading}
                        className="ml-auto px-4 py-2 rounded-lg bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {actionBusyId === 'create-dec' ? 'Publishing...' : 'Create Decoration'}
                      </button>
                    </div>
                  </form>

                  {/* Catalog Search & Filter Bar */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={decSearch}
                        onChange={(e) => {
                          setDecSearch(e.target.value);
                          setDecPage(1);
                        }}
                        placeholder="Search by title, ID, or collection..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-xs text-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={decCategoryFilter}
                        onChange={(e) => {
                          setDecCategoryFilter(e.target.value);
                          setDecPage(1);
                        }}
                        className="px-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-white"
                      >
                        <option value="all">All Categories ({storeProducts.length})</option>
                        {STORE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={decRarityFilter}
                        onChange={(e) => {
                          setDecRarityFilter(e.target.value);
                          setDecPage(1);
                        }}
                        className="px-3 py-2 rounded-xl bg-[#16171B] border border-white/[0.08] text-white"
                      >
                        <option value="all">All Rarities</option>
                        <option value="free">Free</option>
                        <option value="premium">Premium</option>
                        <option value="epic">Epic</option>
                        <option value="legendary">Legendary</option>
                        <option value="exclusive">Exclusive</option>
                        <option value="limited">Limited</option>
                      </select>
                      <span className="font-mono-tabular text-zinc-400">
                        {filtered.length} matching
                      </span>
                    </div>
                  </div>

                  {/* Catalog Items Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {pageItems.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl bg-[#16171B] border flex flex-col justify-between gap-3 text-xs ${
                          item.active ? 'border-white/[0.07]' : 'border-rose-500/25 opacity-65'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-20 shrink-0 flex justify-center">
                            <StoreItemThumbnail item={item} />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-white truncate">{item.title}</span>
                              <span className="font-mono-tabular font-semibold text-[#22D3EE] shrink-0">
                                {item.isFree || item.priceBdt === 0 ? 'FREE' : `৳${item.priceBdt}`}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {item.category.replace(/_/g, ' ')} · {item.rarity || 'standard'}
                              {item.collection ? ` · ${item.collection}` : ''}
                            </div>
                            <div className="text-[10px] font-mono-tabular text-zinc-500 truncate">
                              {item.id}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
                          <span className={item.active ? 'text-emerald-400' : 'text-rose-400'}>
                            {item.active ? 'Active' : 'Disabled'}
                            {item.isLimited && item.stock !== null && item.stock !== undefined
                              ? ` · Stock ${item.stock}`
                              : ''}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditDec(item)}
                              className="px-2.5 py-1 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === item.id}
                              onClick={() => void handleToggleDecActive(item)}
                              className="px-2.5 py-1 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-300 cursor-pointer"
                            >
                              {item.active ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === item.id}
                              onClick={() => void handleDeleteDec(item)}
                              title="Remove item"
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-xs">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setDecPage((p) => Math.max(1, p - 1))}
                        className="px-3.5 py-1.5 rounded-lg bg-[#16171B] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer"
                      >
                        Previous
                      </button>
                      <span className="font-mono-tabular text-zinc-400">
                        Page {safePage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setDecPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3.5 py-1.5 rounded-lg bg-[#16171B] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  )}

                  {/* Edit Decoration Modal */}
                  {editingDec && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
                      <form
                        onSubmit={handleSaveEditDec}
                        className="w-full max-w-lg rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3.5 text-xs shadow-2xl"
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-display font-bold text-sm text-white">
                            Edit Decoration · <span className="font-mono-tabular text-[#22D3EE]">{editingDec.id}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingDec(null)}
                            className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={editDecTitle}
                            onChange={(e) => setEditDecTitle(e.target.value)}
                            placeholder="Title"
                            className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                          />
                          <select
                            value={editDecCategory}
                            onChange={(e) => setEditDecCategory(e.target.value as StoreCategoryId)}
                            className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                          >
                            {STORE_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <textarea
                          rows={2}
                          required
                          value={editDecDesc}
                          onChange={(e) => setEditDecDesc(e.target.value)}
                          placeholder="Description"
                          className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                        />

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          <select
                            value={editDecRarity}
                            onChange={(e) => setEditDecRarity(e.target.value as DecorationRarity)}
                            className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                          >
                            <option value="free">Free</option>
                            <option value="premium">Premium</option>
                            <option value="epic">Epic</option>
                            <option value="legendary">Legendary</option>
                            <option value="exclusive">Exclusive</option>
                            <option value="limited">Limited</option>
                          </select>
                          <input
                            type="text"
                            value={editDecCollection}
                            onChange={(e) => setEditDecCollection(e.target.value)}
                            placeholder="Collection"
                            className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                          />
                          <input
                            type="number"
                            min={0}
                            disabled={editDecIsFree}
                            value={editDecIsFree ? '0' : editDecPriceBdt}
                            onChange={(e) => setEditDecPriceBdt(e.target.value)}
                            placeholder="Price BDT"
                            className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular disabled:opacity-50"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editDecIsFree}
                              onChange={(e) => setEditDecIsFree(e.target.checked)}
                              className="accent-[#6D5DF6]"
                            />
                            <span>Free Item</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editDecActive}
                              onChange={(e) => setEditDecActive(e.target.checked)}
                              className="accent-emerald-500"
                            />
                            <span>Active</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editDecAnimated}
                              onChange={(e) => setEditDecAnimated(e.target.checked)}
                              className="accent-[#22D3EE]"
                            />
                            <span>Animated</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editDecLimited}
                              onChange={(e) => setEditDecLimited(e.target.checked)}
                              className="accent-amber-400"
                            />
                            <span>Limited</span>
                          </label>
                          {editDecLimited && (
                            <input
                              type="number"
                              min={0}
                              value={editDecStock}
                              onChange={(e) => setEditDecStock(e.target.value)}
                              placeholder="Stock"
                              className="w-20 px-2.5 py-1 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <label className="px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-200 flex items-center gap-1.5 cursor-pointer">
                            {editDecUploading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE]" />
                            ) : (
                              <Upload className="w-3.5 h-3.5 text-[#22D3EE]" />
                            )}
                            <span>{editDecImageUrl ? 'Change Image / GIF' : 'Upload Image / GIF'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => {
                                void handleDecImagePick(e.target.files?.[0], 'edit');
                                e.target.value = '';
                              }}
                              className="sr-only"
                            />
                          </label>
                          {editDecImageUrl && (
                            <button
                              type="button"
                              onClick={() => setEditDecImageUrl(null)}
                              className="text-rose-300 hover:underline cursor-pointer"
                            >
                              Revert to vector artwork
                            </button>
                          )}
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => setEditingDec(null)}
                            className="px-3.5 py-2 text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={actionBusyId === editingDec.id || editDecUploading}
                            className="px-4 py-2 rounded-lg bg-[#6D5DF6] text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {actionBusyId === editingDec.id ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {/* NEXORA TOPUP Manager Tab */}
        {activeTab === 'topup' && (() => {
          const filteredTopupOrders = topupOrders.filter((o) =>
            topupOrderFilter === 'ALL' ? true : o.status === topupOrderFilter
          );
          const q = topupPkgSearch.trim().toLowerCase();
          const filteredTopupPackages = topupPackages.filter((p) => {
            if (topupPkgCategoryFilter !== 'all' && p.category !== topupPkgCategoryFilter) return false;
            if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false;
            return true;
          });

          return (
            <div className="space-y-6 text-xs">
              {/* Top-Up Revenue & Queue KPIs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                  <div className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06]">
                    <div className="text-zinc-400">Awaiting bKash Check</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono-tabular text-[#22D3EE]">
                      {topupStats?.awaitingVerification ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06]">
                    <div className="text-zinc-400">Ready / Processing</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono-tabular text-amber-300">
                      {topupStats?.readyOrProcessing ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06]">
                    <div className="text-zinc-400">Completed Top-Ups</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono-tabular text-emerald-400">
                      {topupStats?.completedOrders ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06]">
                    <div className="text-zinc-400">Confirmed Revenue</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono-tabular text-white">
                      ৳{(topupStats?.confirmedRevenueBdt ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={actionBusyId === 'topup-export'}
                  onClick={() => void handleExportTopupCsv()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-100 font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#22D3EE]" />
                  <span>Export Orders CSV</span>
                </button>
              </div>

              {/* Orders & Manual bKash Verification Queue */}
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display font-bold text-sm text-white flex items-center gap-2">
                    <Flame className="w-4 h-4 text-[#22D3EE]" />
                    <span>Top-Up Orders & bKash Verification Queue ({filteredTopupOrders.length})</span>
                  </div>
                  <select
                    value={topupOrderFilter}
                    onChange={(e) => setTopupOrderFilter(e.target.value as 'ALL' | TopupOrderStatus)}
                    className="px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white"
                  >
                    <option value="ALL">All Statuses ({topupOrders.length})</option>
                    <option value="PAYMENT_SUBMITTED">Payment Submitted</option>
                    <option value="PAYMENT_VERIFIED">Payment Verified (Ready)</option>
                    <option value="PROCESSING">Processing</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="FAILED">Failed</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="PENDING_PAYMENT">Pending Payment</option>
                    <option value="REFUNDED">Refunded</option>
                  </select>
                </div>

                {filteredTopupOrders.length === 0 ? (
                  <div className="p-6 text-center text-zinc-500">
                    No Free Fire top-up orders match this filter.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredTopupOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tabular font-bold text-[#22D3EE]">{ord.orderRef}</span>
                              <span className="font-bold text-white">{ord.packageName}</span>
                              {ord.quantity > 1 && (
                                <span className="font-mono-tabular text-zinc-400">×{ord.quantity}</span>
                              )}
                              <span className="text-zinc-400">· Buyer: {ord.username}</span>
                            </div>
                            <div className="text-zinc-400 mt-0.5">
                              {formatTimestamp(ord.createdAt)}
                              {ord.playerUid ? ` · Player UID: ${ord.playerUid}` : ' · Voucher Order'}
                              {ord.verifiedPlayerName ? ` (${ord.verifiedPlayerName})` : ''}
                              {ord.trxId ? ` · Sender ${ord.senderNumber} · TrxID ${ord.trxId}` : ''}
                            </div>
                            {ord.supplierError && (
                              <div className="text-rose-300 mt-1">Supplier notice: {ord.supplierError}</div>
                            )}
                            {ord.supplierVoucherCode && (
                              <div className="text-emerald-300 mt-1 font-mono-tabular">
                                Voucher: {ord.supplierVoucherCode}
                              </div>
                            )}
                          </div>

                          <div className="text-right">
                            <div className="font-mono-tabular font-bold text-sm text-white">
                              ৳{ord.totalAmountBdt.toLocaleString()}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-[#22D3EE]">
                              {ord.status} · {ord.deliveryStatus}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
                          {ord.status === 'PAYMENT_SUBMITTED' && (
                            <div className="flex flex-wrap items-center gap-2 w-full">
                              <button
                                type="button"
                                disabled={actionBusyId === ord.id}
                                onClick={() => void handleTopupVerify(ord.id, 'approve')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Approve bKash
                              </button>
                              <input
                                type="text"
                                value={topupRejectReasonMap[ord.id] || ''}
                                onChange={(e) =>
                                  setTopupRejectReasonMap((prev) => ({ ...prev, [ord.id]: e.target.value }))
                                }
                                placeholder="Reject reason (if rejecting)..."
                                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-[#16171B] border border-white/10 text-white"
                              />
                              <button
                                type="button"
                                disabled={actionBusyId === ord.id}
                                onClick={() => void handleTopupVerify(ord.id, 'reject')}
                                className="px-3 py-1.5 rounded-lg bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Reject Payment
                              </button>
                            </div>
                          )}

                          {statusInfo.canManageRoles &&
                            (ord.status === 'PAYMENT_VERIFIED' ||
                              ord.status === 'FAILED' ||
                              ord.status === 'PROCESSING') && (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={actionBusyId === ord.id}
                                  onClick={() => void handleTopupDispatch(ord)}
                                  className="px-3 py-1.5 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>
                                    {ord.status === 'FAILED' ? 'Retry Supplier API' : 'Dispatch Supplier API'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTopupFulfillModalOrder(ord);
                                    setTopupFulfillStatus('COMPLETED');
                                    setTopupFulfillRef(ord.supplierOrderRef || '');
                                    setTopupFulfillVoucher(ord.supplierVoucherCode || '');
                                    setTopupFulfillNote('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-100 font-semibold cursor-pointer"
                                >
                                  Update / Fulfill Status
                                </button>
                              </div>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Authorized Supplier API Configuration (Owner Only) */}
              {statusInfo.canManageRoles && (
                <form
                  onSubmit={handleSaveTopupSupplier}
                  className="p-4 sm:p-5 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display font-bold text-sm text-white">
                      Authorized Top-Up Supplier API Configuration
                    </div>
                    <span className={topupSupplier?.hasApiKey ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                      {topupSupplier?.hasApiKey ? 'API Key Saved Server-Side' : 'External Supplier Credentials Not Configured'}
                    </span>
                  </div>
                  <p className="text-zinc-400">
                    Orders remain safely in PAYMENT_VERIFIED until a real authorized supplier API delivers them or you record verified fulfillment/refund manually. Keys are stored server-side only and never returned to clients.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={topupSupName}
                      onChange={(e) => setTopupSupName(e.target.value)}
                      placeholder="Provider Name (e.g. Authorized Partner)"
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <input
                      type="url"
                      value={topupSupBaseUrl}
                      onChange={(e) => setTopupSupBaseUrl(e.target.value)}
                      placeholder="Supplier Orders Base URL (https://...)"
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <input
                      type="url"
                      value={topupSupUidUrl}
                      onChange={(e) => setTopupSupUidUrl(e.target.value)}
                      placeholder="UID Lookup Endpoint URL (optional)"
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <input
                      type="text"
                      value={topupSupPartnerId}
                      onChange={(e) => setTopupSupPartnerId(e.target.value)}
                      placeholder="Partner / Merchant ID (optional)"
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <input
                      type="password"
                      value={topupSupApiKey}
                      onChange={(e) => setTopupSupApiKey(e.target.value)}
                      placeholder={topupSupplier?.hasApiKey ? 'Enter new API key to replace...' : 'Supplier API Key'}
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <div className="flex items-center gap-4 px-2">
                      <label className="flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={topupSupEnabled}
                          onChange={(e) => setTopupSupEnabled(e.target.checked)}
                          className="accent-[#22D3EE]"
                        />
                        <span>Enable API</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={topupSupAutoDispatch}
                          onChange={(e) => setTopupSupAutoDispatch(e.target.checked)}
                          className="accent-[#6D5DF6]"
                        />
                        <span>Auto-submit</span>
                      </label>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={actionBusyId === 'topup-supplier'}
                      className="px-4 py-2 rounded-lg bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {actionBusyId === 'topup-supplier' ? 'Saving...' : 'Save Supplier Config'}
                    </button>
                  </div>
                </form>
              )}

              {/* 56-Package Catalog & Price Manager (Owner Only) */}
              {statusInfo.canManageRoles && (
                <div className="p-4 sm:p-5 rounded-xl bg-[#16171B] border border-white/[0.06] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display font-bold text-sm text-white">
                      Free Fire Top-Up Packages ({filteredTopupPackages.length} / {topupPackages.length})
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={topupPkgSearch}
                        onChange={(e) => setTopupPkgSearch(e.target.value)}
                        placeholder="Search package..."
                        className="px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white"
                      />
                      <select
                        value={topupPkgCategoryFilter}
                        onChange={(e) => setTopupPkgCategoryFilter(e.target.value as 'all' | TopupCategoryId)}
                        className="px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white"
                      >
                        <option value="all">All Categories</option>
                        {TOPUP_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Add Custom Package */}
                  <form onSubmit={handleCreateTopupPackage} className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-1">
                    <select
                      value={newTopupCat}
                      onChange={(e) => setNewTopupCat(e.target.value as TopupCategoryId)}
                      className="px-2.5 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    >
                      {TOPUP_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={newTopupName}
                      onChange={(e) => setNewTopupName(e.target.value)}
                      placeholder="Package name"
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      value={newTopupDiamonds}
                      onChange={(e) => setNewTopupDiamonds(e.target.value)}
                      placeholder="Diamonds (opt)"
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      value={newTopupPrice}
                      onChange={(e) => setNewTopupPrice(e.target.value)}
                      placeholder="Price ৳"
                      className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                    />
                    <button
                      type="submit"
                      disabled={actionBusyId === 'topup-create-pkg'}
                      className="px-3 py-2 rounded-lg bg-[#22D3EE] text-[#09121B] font-bold cursor-pointer disabled:opacity-50"
                    >
                      + Add Package
                    </button>
                  </form>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {filteredTopupPackages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className={`p-3 rounded-xl bg-[#111214] border flex items-center justify-between gap-2 ${
                          pkg.active ? 'border-white/[0.06]' : 'border-rose-500/25 opacity-60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{pkg.name}</div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {pkg.category.replace(/_/g, ' ')} ·{' '}
                            <span className="font-mono-tabular font-bold text-[#22D3EE]">
                              ৳{pkg.priceBdt}
                            </span>
                            {pkg.badge ? ` · ${pkg.badge}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTopupPkg(pkg);
                              setEditTopupName(pkg.name);
                              setEditTopupPrice(String(pkg.priceBdt));
                              setEditTopupBadge(pkg.badge || '');
                            }}
                            className="px-2.5 py-1 rounded bg-[#212329] border border-white/10 text-zinc-200 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === pkg.id}
                            onClick={() => void handleToggleTopupPkgActive(pkg)}
                            className="px-2.5 py-1 rounded bg-[#212329] border border-white/10 text-zinc-300 cursor-pointer"
                          >
                            {pkg.active ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment Verification Logs */}
              <div className="rounded-xl bg-[#16171B] border border-white/[0.06] overflow-hidden">
                <div className="px-4 py-3 border-b border-white/[0.06] font-bold text-white">
                  Top-Up Verification & Delivery Logs ({topupLogs.length})
                </div>
                <div className="divide-y divide-white/[0.05] max-h-60 overflow-y-auto">
                  {topupLogs.length === 0 ? (
                    <div className="p-4 text-zinc-500">No verification events recorded yet.</div>
                  ) : (
                    topupLogs.map((lg) => (
                      <div key={lg.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono-tabular text-[#22D3EE]">{lg.orderRef}</span> ·{' '}
                          <span className="font-semibold text-white">{lg.action}</span> ·{' '}
                          <span className="text-zinc-300">{lg.note}</span>
                        </div>
                        <span className="font-mono-tabular text-zinc-500 shrink-0">
                          ৳{lg.amountBdt} · {formatTimestamp(lg.timestamp)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Edit Topup Package Modal */}
              {editingTopupPkg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
                  <form
                    onSubmit={handleSaveTopupPkgEdit}
                    className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3"
                  >
                    <div className="font-display font-bold text-sm text-white">
                      Edit Package · {editingTopupPkg.id}
                    </div>
                    <input
                      type="text"
                      required
                      value={editTopupName}
                      onChange={(e) => setEditTopupName(e.target.value)}
                      placeholder="Package name"
                      className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="number"
                        required
                        min={1}
                        value={editTopupPrice}
                        onChange={(e) => setEditTopupPrice(e.target.value)}
                        placeholder="Price ৳"
                        className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                      />
                      <input
                        type="text"
                        value={editTopupBadge}
                        onChange={(e) => setEditTopupBadge(e.target.value)}
                        placeholder="Badge (optional)"
                        className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingTopupPkg(null)}
                        className="px-3 py-1.5 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusyId === editingTopupPkg.id}
                        className="px-4 py-1.5 rounded-lg bg-[#6D5DF6] text-white font-semibold cursor-pointer"
                      >
                        Save Price
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Reconcile / Manual Fulfill Modal */}
              {topupFulfillModalOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
                  <form
                    onSubmit={handleTopupReconcileSubmit}
                    className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-3"
                  >
                    <div className="font-display font-bold text-sm text-white">
                      Update Order {topupFulfillModalOrder.orderRef}
                    </div>
                    <select
                      value={topupFulfillStatus}
                      onChange={(e) =>
                        setTopupFulfillStatus(e.target.value as 'COMPLETED' | 'FAILED' | 'REFUNDED')
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    >
                      <option value="COMPLETED">COMPLETED (Delivered)</option>
                      <option value="FAILED">FAILED (Delivery Error)</option>
                      <option value="REFUNDED">REFUNDED</option>
                    </select>
                    <input
                      type="text"
                      value={topupFulfillRef}
                      onChange={(e) => setTopupFulfillRef(e.target.value)}
                      placeholder="Supplier / Fulfillment Ref ID"
                      className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <input
                      type="text"
                      value={topupFulfillVoucher}
                      onChange={(e) => setTopupFulfillVoucher(e.target.value)}
                      placeholder="Unipin Voucher Code / PIN (if applicable)"
                      className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                    />
                    <input
                      type="text"
                      required={topupFulfillStatus === 'COMPLETED' && !topupFulfillRef && !topupFulfillVoucher}
                      value={topupFulfillNote}
                      onChange={(e) => setTopupFulfillNote(e.target.value)}
                      placeholder="Verification / delivery note"
                      className="w-full px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setTopupFulfillModalOrder(null)}
                        className="px-3 py-1.5 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusyId === topupFulfillModalOrder.id}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Confirm Update
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          );
        })()}

        {/* Trading Cards Tab */}
        {activeTab === 'cards' && statusInfo.canManageRoles && (
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setActionBusyId('card-create');
                setBannerError(null);
                try {
                  const res = await api.createOwnerTradingCard({
                    title: cardTitle.trim(),
                    subtitle: cardSubtitle.trim(),
                    description: cardDesc.trim(),
                    category: cardCat,
                    rarity: cardRarity,
                    glyph: cardGlyph.trim() || '💎',
                    maxSupply: cardMaxSupply.trim() ? Number(cardMaxSupply) : null,
                    claimable: cardClaimable,
                    tradable: true,
                    active: true,
                  });
                  setOwnerCards((prev) => [res.card, ...prev]);
                  setCardTitle('');
                  setCardDesc('');
                  setCardMaxSupply('');
                  setNotice(`Created official trading card "${res.card.title}".`);
                } catch (err) {
                  setBannerError(err instanceof Error ? err.message : 'Failed to create trading card.');
                } finally {
                  setActionBusyId(null);
                }
              }}
              className="rounded-xl bg-[#16171B] border border-white/[0.06] p-4 sm:p-5 space-y-3 text-xs"
            >
              <div className="font-display font-bold text-sm text-white">
                Create Official Trading Card
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={cardTitle}
                  onChange={(e) => setCardTitle(e.target.value)}
                  placeholder="Card Title (e.g. Nova Champion)"
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                />
                <input
                  type="text"
                  value={cardSubtitle}
                  onChange={(e) => setCardSubtitle(e.target.value)}
                  placeholder="Subtitle"
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                />
                <input
                  type="text"
                  value={cardGlyph}
                  onChange={(e) => setCardGlyph(e.target.value)}
                  placeholder="Glyph Emoji"
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={cardCat}
                  onChange={(e) => setCardCat(e.target.value as TradingCardCategory)}
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                >
                  <option value="member">Member</option>
                  <option value="achievement">Achievement</option>
                  <option value="event">Event</option>
                  <option value="seasonal">Seasonal</option>
                  <option value="special_edition">Special Edition</option>
                  <option value="community">Community</option>
                </select>
                <select
                  value={cardRarity}
                  onChange={(e) => setCardRarity(e.target.value as TradingCardRarity)}
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                >
                  <option value="common">Common</option>
                  <option value="rare">Rare</option>
                  <option value="epic">Epic</option>
                  <option value="legendary">Legendary</option>
                  <option value="exclusive">Exclusive</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={cardMaxSupply}
                  onChange={(e) => setCardMaxSupply(e.target.value)}
                  placeholder="Max supply (optional)"
                  className="px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white font-mono-tabular"
                />
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cardClaimable}
                    onChange={(e) => setCardClaimable(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Public Claimable</span>
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={cardDesc}
                  onChange={(e) => setCardDesc(e.target.value)}
                  placeholder="Card description..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#111214] border border-white/10 text-white"
                />
                <button
                  type="submit"
                  disabled={actionBusyId === 'card-create'}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {actionBusyId === 'card-create' ? 'Creating...' : 'Create Trading Card'}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {ownerCards.map((card) => (
                <div
                  key={card.id}
                  className={`rounded-xl bg-[#16171B] border p-4 space-y-3 text-xs ${
                    card.active ? 'border-white/[0.06]' : 'border-rose-500/30 opacity-70'
                  }`}
                >
                  <TradingCardGraphic card={card} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tabular text-zinc-400">
                      Minted: {card.claimedCount}{card.maxSupply ? `/${card.maxSupply}` : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={actionBusyId === card.id}
                        onClick={async () => {
                          setActionBusyId(card.id);
                          try {
                            const res = await api.updateOwnerTradingCard(card.id, { active: !card.active });
                            setOwnerCards((prev) => prev.map((c) => (c.id === card.id ? res.card : c)));
                          } finally {
                            setActionBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#212329] border border-white/10 text-zinc-200 cursor-pointer"
                      >
                        {card.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === card.id}
                        onClick={async () => {
                          setActionBusyId(card.id);
                          try {
                            const res = await api.updateOwnerTradingCard(card.id, { tradable: !card.tradable });
                            setOwnerCards((prev) => prev.map((c) => (c.id === card.id ? res.card : c)));
                          } finally {
                            setActionBusyId(null);
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#212329] border border-white/10 text-zinc-200 cursor-pointer"
                      >
                        {card.tradable ? 'Tradable' : 'Locked'}
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-1.5 pt-1 border-t border-white/[0.06]">
                    <input
                      type="text"
                      value={cardDistTargets[card.id] || ''}
                      onChange={(e) =>
                        setCardDistTargets((prev) => ({ ...prev, [card.id]: e.target.value }))
                      }
                      placeholder="Username or NXR-00001"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white"
                    />
                    <button
                      type="button"
                      disabled={actionBusyId === `dist-${card.id}`}
                      onClick={async () => {
                        const target = (cardDistTargets[card.id] || '').trim();
                        if (!target) return;
                        setActionBusyId(`dist-${card.id}`);
                        setBannerError(null);
                        try {
                          const res = await api.distributeOwnerTradingCard(card.id, target);
                          setCardDistTargets((prev) => ({ ...prev, [card.id]: '' }));
                          setNotice(`Granted "${card.title}" #${res.granted.serialNumber} to ${res.targetUser.username}.`);
                          const fresh = await api.getOwnerTradingCards();
                          setOwnerCards(fresh.cards);
                        } catch (err) {
                          setBannerError(err instanceof Error ? err.message : 'Distribution failed.');
                        } finally {
                          setActionBusyId(null);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#22D3EE] text-[#09121B] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Grant
                    </button>
                  </div>
                </div>
              ))}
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

        {/* Feature Lab Owner Tab */}
        {activeTab === 'feature_lab' && (
          <div className="rounded-2xl border border-white/[0.07] bg-[#16171B] overflow-hidden">
            <FeatureLabView currentUser={currentUser} embeddedInOwner />
          </div>
        )}

        {/* Governance & Ecosystem Tab */}
        {activeTab === 'governance' && (
          <div className="space-y-6">
            {/* Executive Ecosystem Analytics (100% Real DB Telemetry) */}
            {ownerAnalytics && (
              <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-base text-white">
                      Executive Ecosystem Analytics (Live DB)
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Real-time platform activity, registrations, storage footprint, theme distribution, and Feature Lab progress.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-cyan-300">
                    Updated {new Date(ownerAnalytics.generatedAt).toLocaleTimeString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.05]">
                    <div className="text-zinc-400">Users (24h / 7d Active)</div>
                    <div className="mt-1 font-display font-bold text-lg font-mono-tabular text-white">
                      {ownerAnalytics.users.totalUsers}{' '}
                      <span className="text-xs text-cyan-300">
                        ({ownerAnalytics.users.activeUsers24h} / {ownerAnalytics.users.activeUsers7d})
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-300">
                      +{ownerAnalytics.users.newUsers7d} new in 7d · {ownerAnalytics.users.onlineNow} online
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.05]">
                    <div className="text-zinc-400">Communities & Messages</div>
                    <div className="mt-1 font-display font-bold text-lg font-mono-tabular text-white">
                      {ownerAnalytics.communities.totalMessages.toLocaleString()} msgs
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {ownerAnalytics.communities.publicServers} public · {ownerAnalytics.communities.privateServers} private servers
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.05]">
                    <div className="text-zinc-400">Cloud & DB Storage</div>
                    <div className="mt-1 font-display font-bold text-lg font-mono-tabular text-white">
                      {(ownerAnalytics.storage.estimatedDbBytes / 1024).toFixed(1)} KB DB
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {ownerAnalytics.storage.cloudFileCount} Cloud files (
                      {(ownerAnalytics.storage.totalCloudBytes / 1024).toFixed(1)} KB)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.05]">
                    <div className="text-zinc-400">Themes & Feature Lab</div>
                    <div className="mt-1 font-display font-bold text-lg font-mono-tabular text-white">
                      {ownerAnalytics.featureLab.statusCounts.COMPLETED}/{ownerAnalytics.featureLab.totalFeatures}
                    </div>
                    <div className="text-[11px] text-violet-300">
                      Dark: {ownerAnalytics.themes.dark} · Light: {ownerAnalytics.themes.light} · City visits:{' '}
                      {ownerAnalytics.moderation.cityCheckInsCount}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Maintenance Mode & Feature Flags */}
            {govConfig && (
              <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-white">
                      Maintenance Mode & Feature Flags
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Maintenance mode returns HTTP 503 for non-owner users while keeping Owner Console accessible.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await ecosystemApi.updateOwnerPlatformConfig({
                        maintenanceMode: !govConfig.maintenanceMode,
                      });
                      setGovConfig(next.config);
                      onPlatformConfigChanged?.(next.config);
                      setNotice(
                        next.config.maintenanceMode
                          ? 'Maintenance Mode ENABLED.'
                          : 'Maintenance Mode DISABLED.'
                      );
                    }}
                    className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      govConfig.maintenanceMode
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#212329] border border-white/10 text-zinc-200'
                    }`}
                  >
                    {govConfig.maintenanceMode ? 'Maintenance: ON (Disable)' : 'Maintenance: OFF (Enable)'}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={govConfig.maintenanceMessage}
                    onChange={(e) =>
                      setGovConfig({ ...govConfig, maintenanceMessage: e.target.value })
                    }
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await ecosystemApi.updateOwnerPlatformConfig({
                        maintenanceMessage: govConfig.maintenanceMessage,
                      });
                      setGovConfig(next.config);
                      onPlatformConfigChanged?.(next.config);
                      setNotice('Maintenance banner message saved.');
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Message
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {Object.entries(govConfig.featureFlags).map(([flagKey, enabled]) => (
                    <button
                      key={flagKey}
                      type="button"
                      onClick={async () => {
                        const next = await ecosystemApi.updateOwnerPlatformConfig({
                          featureFlags: { [flagKey]: !enabled },
                        });
                        setGovConfig(next.config);
                        onPlatformConfigChanged?.(next.config);
                        setNotice(`Feature "${flagKey}" ${!enabled ? 'enabled' : 'disabled'}.`);
                      }}
                      className={`p-3 rounded-xl border text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        enabled
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                          : 'bg-[#111214] border-white/10 text-zinc-400'
                      }`}
                    >
                      <span className="font-medium capitalize">{flagKey}</span>
                      <span className="font-mono-tabular font-bold">{enabled ? 'ON' : 'OFF'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Database JSON Backup & Safe Restore */}
            <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-base text-white">
                    Full Ecosystem JSON Backup & Restore
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Export all users, servers, messages, transactions, and ecosystem modules, or restore safely with merge/replace mode.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const backup = await ecosystemApi.exportOwnerFullBackup();
                    const blob = new Blob([JSON.stringify(backup, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `nexora-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                    setNotice('Full database JSON backup downloaded.');
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Full Backup</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/[0.06] text-xs">
                <select
                  value={restoreMode}
                  onChange={(e) => setRestoreMode(e.target.value as 'merge' | 'replace')}
                  className="min-h-[38px] px-3 rounded-xl bg-[#111214] border border-white/10 text-white"
                >
                  <option value="merge">Safe Merge Mode (Preserve existing records)</option>
                  <option value="replace">Full Snapshot Replace Mode</option>
                </select>
                <label className="min-h-[38px] px-4 py-2 rounded-xl bg-[#212329] border border-white/10 hover:border-[#22D3EE]/40 text-zinc-200 cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#22D3EE]" />
                  <span>Upload & Restore JSON</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const text = await file.text();
                        const parsed = JSON.parse(text);
                        const snapshot = parsed.snapshot || parsed;
                        const res = await ecosystemApi.restoreOwnerFullBackup(snapshot, restoreMode);
                        setNotice(
                          `Restored (${res.mode}): ${res.usersCount} users, ${res.serversCount} servers.`
                        );
                        void loadDashboardData();
                      } catch (err) {
                        setBannerError(
                          err instanceof Error ? err.message : 'Invalid backup JSON file.'
                        );
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {/* External Integrations Status & System Health */}
            {govHealth && (
              <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4">
                <h2 className="font-display font-bold text-base text-white">
                  System Health & External Integrations Status
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(govHealth.integrations).map(([key, info]) => (
                    <div
                      key={key}
                      className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.06] space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white uppercase">{key}</span>
                        <span
                          className={`font-mono-tabular font-bold ${
                            info.configured ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {info.configured ? 'CONFIGURED' : 'NOT CONFIGURED'}
                        </span>
                      </div>
                      <p className="text-zinc-400">{info.status}</p>
                    </div>
                  ))}
                </div>

                {govHealth.errorLogs.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h3 className="text-xs font-semibold text-zinc-300">Recent Server Error Logs</h3>
                    <div className="max-h-48 overflow-y-auto space-y-1.5">
                      {govHealth.errorLogs.map((errLog) => (
                        <div
                          key={errLog.id}
                          className="p-2.5 rounded-lg bg-[#111214] border border-rose-500/20 text-xs flex items-center justify-between gap-2"
                        >
                          <span className="text-rose-300 truncate">
                            [{errLog.statusCode}] {errLog.path} — {errLog.message}
                          </span>
                          <span className="text-zinc-500 font-mono-tabular shrink-0">
                            {formatTimestamp(errLog.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mini App Approvals & Ecosystem Moderation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3">
                <h2 className="font-display font-bold text-sm text-white">
                  Mini App Review Queue ({govMiniApps.length})
                </h2>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {govMiniApps.map((app) => (
                    <div
                      key={app.id}
                      className="p-3 rounded-xl bg-[#111214] border border-white/[0.05] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{app.name}</div>
                        <div className="text-zinc-400">
                          {app.developerUsername} · {app.status}
                        </div>
                      </div>
                      {app.status !== 'APPROVED' && (
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await ecosystemApi.reviewOwnerMiniApp(app.id, 'APPROVED');
                              setGovMiniApps((prev) =>
                                prev.map((a) => (a.id === app.id ? res.app : a))
                              );
                              setNotice(`Approved mini app "${app.name}".`);
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await ecosystemApi.reviewOwnerMiniApp(
                                app.id,
                                'REJECTED',
                                'Policy review rejected'
                              );
                              setGovMiniApps((prev) =>
                                prev.map((a) => (a.id === app.id ? res.app : a))
                              );
                              setNotice(`Rejected mini app "${app.name}".`);
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600/30 text-rose-300 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3">
                <h2 className="font-display font-bold text-sm text-white">
                  Active Auctions ({govAuctions.filter((a) => a.status === 'active').length}) & Tournaments ({govTournaments.filter((t) => t.status !== 'cancelled').length})
                </h2>
                <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                  {govAuctions
                    .filter((a) => a.status === 'active')
                    .map((a) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-xl bg-[#111214] border border-white/[0.05] flex items-center justify-between gap-2"
                      >
                        <span className="text-white truncate">
                          Auction: {a.title} (৳{a.currentBidBdt})
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await ecosystemApi.cancelAuction(a.id);
                            setGovAuctions((prev) =>
                              prev.map((x) => (x.id === a.id ? res.auction : x))
                            );
                            setNotice(`Cancelled auction "${a.title}".`);
                          }}
                          className="px-2.5 py-1 rounded bg-rose-600/25 text-rose-300 cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                  {govTournaments
                    .filter((t) => t.status === 'registration' || t.status === 'live')
                    .map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-[#111214] border border-white/[0.05] flex items-center justify-between gap-2"
                      >
                        <span className="text-white truncate">
                          Tournament: {t.title} ({t.participants.length} players)
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await ecosystemApi.cancelTournament(t.id);
                            setGovTournaments((prev) =>
                              prev.map((x) => (x.id === t.id ? res.tournament : x))
                            );
                            setNotice(`Cancelled tournament "${t.title}".`);
                          }}
                          className="px-2.5 py-1 rounded bg-rose-600/25 text-rose-300 cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
