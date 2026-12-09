import { useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  ExternalLink,
  Flag,
  MessageSquare,
  Music,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { api, PROFILE_THEMES } from '../lib/api';
import type { DmThreadRecord, FriendshipRecord, PublicUser } from '../types';
import { Avatar, NameText, STATUS_LABELS } from './Avatar';

interface UserPopoverProps {
  targetUser: PublicUser;
  currentUser: PublicUser;
  isServerOwner?: boolean;
  isBlocked?: boolean;
  friendship?: FriendshipRecord;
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
  onClose,
  onOpenDm,
  onFriendshipAdded,
  onBlockToggle,
}: UserPopoverProps) {
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSelf = targetUser.id === currentUser.id;
  const theme = PROFILE_THEMES[targetUser.profileTheme] || PROFILE_THEMES.default;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden relative ${theme.cardClass}`}
      >
        {targetUser.profileBgUrl && (
          <img
            src={targetUser.profileBgUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
          />
        )}

        <div className={`h-24 bg-gradient-to-r ${theme.bannerFallback} relative overflow-hidden`}>
          {targetUser.bannerUrl && (
            <img
              src={targetUser.bannerUrl}
              alt={`${targetUser.username} banner`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/45 text-zinc-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-5 -mt-8 space-y-3.5 relative z-10">
          <Avatar
            src={targetUser.avatarUrl}
            username={targetUser.username}
            size="xl"
            status={targetUser.effectiveStatus}
            showStatus
            decoration={targetUser.avatarDecoration}
            className="ring-4 ring-[#141519] rounded-full"
          />

          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <NameText
                username={targetUser.username}
                effect={targetUser.nameEffect}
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
            <div className={`text-xs ${theme.accentClass}`}>{metaItems.join(' · ')}</div>
            {(targetUser.customStatusEmoji || targetUser.customStatusText) && (
              <div className="text-xs text-zinc-200">
                {targetUser.customStatusEmoji} {targetUser.customStatusText}
              </div>
            )}
          </div>

          {targetUser.bio && (
            <p className="text-xs text-zinc-300 leading-relaxed pt-2 border-t border-white/[0.08]">
              {targetUser.bio}
            </p>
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
                    <span>Add Friend</span>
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
