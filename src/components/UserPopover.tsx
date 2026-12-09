import { useState } from 'react';
import { Crown, MessageSquare, ShieldCheck, UserCheck, UserPlus, X } from 'lucide-react';
import { api, PROFILE_THEMES } from '../lib/api';
import type { DmThreadRecord, FriendshipRecord, PublicUser } from '../types';
import { Avatar, STATUS_LABELS } from './Avatar';

interface UserPopoverProps {
  targetUser: PublicUser;
  currentUser: PublicUser;
  isServerOwner?: boolean;
  friendship?: FriendshipRecord;
  onClose: () => void;
  onOpenDm: (thread: DmThreadRecord, targetUser: PublicUser) => void;
  onFriendshipAdded: (
    friendship: FriendshipRecord,
    targetUser: PublicUser,
    dmThread?: DmThreadRecord
  ) => void;
}

export function UserPopover({
  targetUser,
  currentUser,
  isServerOwner = false,
  friendship,
  onClose,
  onOpenDm,
  onFriendshipAdded,
}: UserPopoverProps) {
  const [busy, setBusy] = useState(false);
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

  const metaItems = [STATUS_LABELS[targetUser.effectiveStatus]];
  if (targetUser.isVerifiedOwner) metaItems.push('Platform Owner');
  if (isServerOwner) metaItems.push('Server Owner');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xs rounded-2xl border shadow-2xl overflow-hidden ${theme.cardClass}`}
      >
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

        <div className="px-5 pb-5 -mt-8 space-y-4 relative z-10">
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
            <div className="flex items-center gap-2">
              <h4 className="font-display text-lg font-bold text-white truncate">
                {targetUser.username}
              </h4>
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
            </div>
            <div className={`text-xs ${theme.accentClass}`}>{metaItems.join(' · ')}</div>
          </div>

          {targetUser.bio && (
            <p className="text-xs text-zinc-300 leading-relaxed pt-2 border-t border-white/[0.08]">
              {targetUser.bio}
            </p>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {!isSelf && (
            <div className="flex items-center gap-2 pt-2">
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
          )}
        </div>
      </div>
    </div>
  );
}
