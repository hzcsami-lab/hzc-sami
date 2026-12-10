import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Flag,
  Gamepad2,
  Link2,
  MessageSquare,
  Music,
  Phone,
  QrCode,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { api, PROFILE_THEMES } from '../lib/api';
import { generateIdentityMatrix } from '../lib/qrCode';
import type {
  DmThreadRecord,
  FriendshipRecord,
  PublicProfileStory,
  PublicUser,
  RankDefinition,
  StoreProductRecord,
  TradingCardDefinition,
} from '../types';
import { Avatar, NameText, RankBadges, STATUS_LABELS } from './Avatar';
import {
  DecorationBadgeChip,
  ProfileBackgroundLayer,
  ProfileBannerLayer,
  ProfileEffectOverlay,
} from './DecorationRenderer';
import { TradingCardGraphic } from './TradingCardGraphic';

interface UserPopoverProps {
  targetUser: PublicUser;
  currentUser: PublicUser;
  isServerOwner?: boolean;
  isBlocked?: boolean;
  friendship?: FriendshipRecord;
  ranks?: RankDefinition[];
  stories?: PublicProfileStory[];
  catalogMap?: Map<string, StoreProductRecord>;
  onOpenStory?: (userId: string) => void;
  onStartCall?: (user: PublicUser, mediaMode: 'audio' | 'video') => void;
  onClose: () => void;
  onOpenDm: (thread: DmThreadRecord, targetUser: PublicUser) => void;
  onFriendshipAdded: (
    friendship: FriendshipRecord,
    targetUser: PublicUser,
    dmThread?: DmThreadRecord
  ) => void;
  onBlockToggle?: (targetUserId: string, block: boolean) => Promise<void>;
}

export function UserPopover({
  targetUser,
  currentUser,
  isServerOwner = false,
  isBlocked = false,
  friendship,
  ranks = [],
  stories = [],
  catalogMap,
  onOpenStory,
  onStartCall,
  onClose,
  onOpenDm,
  onFriendshipAdded,
  onBlockToggle,
}: UserPopoverProps) {
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSelf = targetUser.id === currentUser.id;
  const theme = PROFILE_THEMES[targetUser.profileTheme] || PROFILE_THEMES.default;
  const userStories = useMemo(
    () => stories.filter((s) => s.userId === targetUser.id),
    [stories, targetUser.id]
  );
  const hasStory = userStories.length > 0;
  const hasUnviewedStory = userStories.some((s) => !s.hasViewed);
  const qrMatrix = useMemo(() => generateIdentityMatrix(targetUser.nexoraId, 21), [targetUser.nexoraId]);
  const [featuredCards, setFeaturedCards] = useState<TradingCardDefinition[]>([]);

  useEffect(() => {
    const ids = targetUser.featuredCardIds || [];
    if (ids.length === 0) {
      setFeaturedCards([]);
      return;
    }
    let cancelled = false;
    api
      .getTradingCardsCatalog()
      .then((res) => {
        if (cancelled) return;
        const map = new Map(res.cards.map((c) => [c.id, c]));
        const resolved: TradingCardDefinition[] = [];
        for (const id of ids) {
          const item = map.get(id);
          if (item) resolved.push(item);
        }
        setFeaturedCards(resolved);
      })
      .catch(() => {
        if (!cancelled) setFeaturedCards([]);
      });
    return () => {
      cancelled = true;
    };
  }, [targetUser.featuredCardIds]);

  async function handleMessage() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.openDm(targetUser.id);
      onOpenDm(res.thread, res.targetUser);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open DM.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddFriend() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.sendFriendRequest(targetUser.username);
      onFriendshipAdded(res.friendship, res.targetUser, res.dmThread);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send friend request.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitReport() {
    if (!reportReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.submitReport({
        targetType: 'user',
        targetId: targetUser.id,
        targetLabel: targetUser.username,
        reason: reportReason.trim(),
      });
      setReporting(false);
      setReportReason('');
      setNotice('User report submitted for safety review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setBusy(false);
    }
  }

  const metaItems = [STATUS_LABELS[targetUser.effectiveStatus], `Lvl ${targetUser.level}`];
  if (targetUser.isVerifiedOwner) metaItems.push('Platform Owner');
  if (isServerOwner) metaItems.push('Server Owner');
  if (targetUser.nitroTier !== 'none') metaItems.push(`Nitro ${targetUser.nitroTier}`);

  const socialEntries = Object.entries(targetUser.socialLinks || {}).filter(
    ([, val]) => typeof val === 'string' && val.trim().length > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden relative max-h-[90vh] overflow-y-auto ${theme.cardClass}`}
      >
        <ProfileBackgroundLayer
          profileBackgroundId={targetUser.equippedItems?.profileBackgroundId}
          profileBgUrl={targetUser.profileBgUrl}
          catalogMap={catalogMap}
        />
        <ProfileEffectOverlay
          profileEffectId={targetUser.equippedItems?.profileEffectId}
          seasonalItemId={targetUser.equippedItems?.seasonalItemId}
          catalogMap={catalogMap}
        />

        <div className="h-24 relative overflow-hidden">
          <ProfileBannerLayer
            bannerItemId={targetUser.equippedItems?.bannerItemId}
            customBannerUrl={targetUser.bannerUrl}
            fallbackGradientClass={theme.bannerFallback}
            catalogMap={catalogMap}
          >
            <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                title="Toggle QR ID Card"
                aria-label="Toggle QR ID Card"
                className="p-1.5 rounded-lg bg-black/45 text-zinc-200 hover:text-white cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile"
                className="p-1.5 rounded-lg bg-black/45 text-zinc-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </ProfileBannerLayer>
        </div>

        <div className="px-5 pb-5 -mt-8 space-y-3.5 relative z-10">
          <Avatar
            src={targetUser.avatarUrl}
            username={targetUser.username}
            size="xl"
            status={targetUser.effectiveStatus}
            showStatus
            decoration={targetUser.avatarDecoration}
            frameId={targetUser.equippedItems?.avatarFrameId}
            animatedDecorationId={targetUser.equippedItems?.animatedDecorationId}
            catalogMap={catalogMap}
            hasStory={hasStory}
            hasUnviewedStory={hasUnviewedStory}
            onStoryClick={
              hasStory && onOpenStory
                ? () => {
                    onClose();
                    onOpenStory(targetUser.id);
                  }
                : undefined
            }
            className="ring-4 ring-[#141519] rounded-full"
          />

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <NameText
                username={targetUser.username}
                effect={targetUser.nameEffect}
                nameColorId={targetUser.equippedItems?.nameColorId}
                usernameEffectId={targetUser.equippedItems?.usernameEffectId}
                catalogMap={catalogMap}
                className="font-display text-lg font-bold truncate"
              />
              {targetUser.isVerifiedOwner && (
                <span title="Verified Platform Owner" className="text-[#8E82FF] shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              )}
              {isServerOwner && (
                <span title="Server Owner" className="text-amber-400 shrink-0">
                  <Crown className="w-4 h-4" />
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(targetUser.nexoraId);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 1500);
                }}
                className="text-[11px] font-mono-tabular text-zinc-400 hover:text-[#22D3EE] flex items-center gap-1 cursor-pointer"
              >
                <span>{targetUser.nexoraId}</span>
                {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>

            {((targetUser.rankIds?.length > 0 && ranks.length > 0) ||
              (targetUser.equippedItems?.badgeIds?.length ?? 0) > 0) && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {targetUser.rankIds?.length > 0 && ranks.length > 0 && (
                  <RankBadges rankIds={targetUser.rankIds} ranks={ranks} />
                )}
                {(targetUser.equippedItems?.badgeIds || []).map((bid) => (
                  <DecorationBadgeChip key={bid} badgeId={bid} catalogMap={catalogMap} size="sm" />
                ))}
              </div>
            )}

            <div className={`text-xs ${theme.accentClass}`}>{metaItems.join(' · ')}</div>

            {(targetUser.customStatusEmoji || targetUser.customStatusText) && (
              <div className="text-xs text-zinc-200">
                {targetUser.customStatusEmoji} {targetUser.customStatusText}
              </div>
            )}

            {targetUser.activityStatus?.label && (
              <div className="text-xs text-[#22D3EE] flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span className="capitalize">{targetUser.activityStatus.type}:</span>
                <span className="text-zinc-200 truncate">{targetUser.activityStatus.label}</span>
              </div>
            )}

            {targetUser.lastActiveAt && (
              <div className="text-[11px] text-zinc-500 flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 shrink-0" />
                <span>Last active {new Date(targetUser.lastActiveAt).toLocaleString()}</span>
              </div>
            )}
          </div>

          {showQr && (
            <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 flex flex-col items-center gap-2 text-center">
              <div className="w-28 h-28 p-2 rounded-xl bg-white">
                <svg viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`} className="w-full h-full">
                  {qrMatrix.map((row, rIdx) =>
                    row.map((filled, cIdx) =>
                      filled ? (
                        <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width={1} height={1} fill="#111214" />
                      ) : null
                    )
                  )}
                </svg>
              </div>
              <div className="text-[11px] font-mono-tabular text-zinc-300">{targetUser.nexoraId}</div>
            </div>
          )}

          {targetUser.bio && (
            <p className="text-xs text-zinc-300 leading-relaxed pt-2 border-t border-white/[0.08]">
              {targetUser.bio}
            </p>
          )}

          {targetUser.favoriteGames && targetUser.favoriteGames.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.08]">
              {targetUser.favoriteGames.map((g) => (
                <span
                  key={g}
                  className="px-2 py-0.5 rounded bg-black/30 border border-white/10 text-[10px] text-zinc-300"
                >
                  {g}
                </span>
              ))}
            </div>
          )}

          {socialEntries.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.08]">
              {socialEntries.map(([platform, val]) => {
                const href = val!.startsWith('http') ? val! : `https://${val}`;
                return (
                  <a
                    key={platform}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-black/30 border border-white/10 hover:border-[#22D3EE]/50 text-[11px] text-[#22D3EE] flex items-center gap-1 capitalize"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>{platform}</span>
                  </a>
                );
              })}
            </div>
          )}

          {/* Profile Stats */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.08] text-center">
            <div>
              <div className="text-xs font-mono-tabular font-bold text-white">
                {targetUser.stats.messagesSent}
              </div>
              <div className="text-[10px] text-zinc-400">Messages</div>
            </div>
            <div>
              <div className="text-xs font-mono-tabular font-bold text-white">
                {targetUser.stats.serversJoined}
              </div>
              <div className="text-[10px] text-zinc-400">Servers</div>
            </div>
            <div>
              <div className="text-xs font-mono-tabular font-bold text-white">
                {targetUser.stats.boostsGiven}
              </div>
              <div className="text-[10px] text-zinc-400">Boosts</div>
            </div>
          </div>

          {featuredCards.length > 0 && (
            <div className="pt-2 border-t border-white/[0.08] space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Featured Trading Cards
              </div>
              <div className="grid grid-cols-2 gap-2">
                {featuredCards.map((card) => (
                  <TradingCardGraphic key={card.id} card={card} compact />
                ))}
              </div>
            </div>
          )}

          {targetUser.profileMusicUrl && (
            <a
              href={targetUser.profileMusicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-[#22D3EE] hover:border-[#22D3EE]/50"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Music className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Profile Anthem</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          )}

          {notice && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
              {notice}
            </div>
          )}
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {reporting && (
            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <textarea
                rows={2}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason for reporting this user..."
                className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReporting(false)} className="text-xs text-zinc-400 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSubmitReport()}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Submit Report
                </button>
              </div>
            </div>
          )}

          {!isSelf && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleMessage}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Message</span>
                </button>

                {onStartCall && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onStartCall(targetUser, 'audio');
                        onClose();
                      }}
                      title="Voice Call"
                      aria-label="Voice Call"
                      className="p-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-200 hover:text-[#22D3EE] cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onStartCall(targetUser, 'video');
                        onClose();
                      }}
                      title="Video Call"
                      aria-label="Video Call"
                      className="p-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-zinc-200 hover:text-[#22D3EE] cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                {friendship?.status === 'accepted' ? (
                  <div className="px-3 py-2 rounded-xl bg-white/5 text-xs text-zinc-300 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Friends</span>
                  </div>
                ) : friendship?.status === 'pending' ? (
                  <div className="px-3 py-2 rounded-xl bg-white/5 text-xs text-zinc-400">
                    Pending
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAddFriend}
                    className="px-3 py-2 rounded-xl bg-[#212329] hover:bg-[#2A2D35] border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] pt-1">
                {onBlockToggle && (
                  <button
                    type="button"
                    onClick={() => void onBlockToggle(targetUser.id, !isBlocked)}
                    className="text-zinc-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Ban className="w-3 h-3" />
                    <span>{isBlocked ? 'Unblock User' : 'Block User'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReporting((v) => !v)}
                  className="text-zinc-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3 h-3" />
                  <span>Report</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
