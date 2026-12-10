import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  LockOpen,
  Menu,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, readFileAsDataUrl } from '../lib/api';
import type {
  MemoryCapsuleVisibility,
  PublicMemoryCapsule,
  PublicUser,
} from '../types';
import { Avatar } from './Avatar';

interface MemoryCapsuleViewProps {
  currentUser: PublicUser;
  acceptedFriends: PublicUser[];
  onOpenMobileNav: () => void;
}

interface PendingAttachment {
  url: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: 'image' | 'video';
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  if (diff <= 0) return 'Unlocking...';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

function defaultFutureDateTime(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MemoryCapsuleView({
  currentUser,
  acceptedFriends,
  onOpenMobileNav,
}: MemoryCapsuleViewProps) {
  const [capsules, setCapsules] = useState<PublicMemoryCapsule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'mine' | 'shared'>('mine');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [unlockLocal, setUnlockLocal] = useState(defaultFutureDateTime);
  const [visibility, setVisibility] = useState<MemoryCapsuleVisibility>('private');
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCapsules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMemoryCapsules();
      setCapsules(res.capsules);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Memory Capsules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCapsules();
  }, [loadCapsules]);

  // Live 1s countdown & auto-unlock refresh trigger
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const needsUnlockSync = capsules.some(
        (c) => c.isLocked && new Date(c.unlockAt).getTime() <= current
      );
      if (needsUnlockSync) {
        void loadCapsules();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [capsules, loadCapsules]);

  const filteredCapsules = useMemo(() => {
    if (tab === 'mine') {
      return capsules.filter((c) => c.creatorId === currentUser.id);
    }
    return capsules.filter((c) => c.creatorId !== currentUser.id && c.visibility === 'shared');
  }, [capsules, tab, currentUser.id]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploadingMedia(true);
    try {
      const maxFiles = Math.max(0, 5 - attachments.length);
      const selected = Array.from(files).slice(0, maxFiles);
      for (const file of selected) {
        const mime = file.type.toLowerCase();
        const isImg = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(mime);
        const isVid = ['video/mp4', 'video/webm'].includes(mime);
        if (!isImg && !isVid) {
          throw new Error(`Unsupported format "${file.name}". Use PNG, JPG, WEBP, GIF, MP4, or WEBM.`);
        }
        const limitBytes = 12 * 1024 * 1024;
        if (file.size > limitBytes) {
          throw new Error(`"${file.name}" exceeds the 12 MB media cap.`);
        }
        const dataUrl = await readFileAsDataUrl(file);
        const uploaded = await api.uploadImage(dataUrl, 'capsule');
        setAttachments((prev) => [
          ...prev,
          {
            url: uploaded.url,
            name: file.name,
            mimeType: uploaded.mimeType || mime,
            sizeBytes: uploaded.sizeBytes || file.size,
            mediaType: isVid ? 'video' : 'image',
          },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreateCapsule = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2) {
      setError('Capsule title must be at least 2 characters.');
      return;
    }
    const unlockIso = new Date(unlockLocal).toISOString();
    if (Number.isNaN(new Date(unlockIso).getTime()) || new Date(unlockIso).getTime() <= Date.now() + 30000) {
      setError('Choose a future unlock date and time at least 1 minute ahead.');
      return;
    }
    if (visibility === 'shared' && recipientIds.length === 0) {
      setError('Select at least one accepted friend for a shared Memory Capsule.');
      return;
    }
    if (!content.trim() && attachments.length === 0) {
      setError('Add a message or attach a photo/video to seal your capsule.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createMemoryCapsule({
        title: title.trim(),
        description: description.trim(),
        content: content.trim(),
        attachments: attachments.map(({ url, name, mimeType, sizeBytes }) => ({
          url,
          name,
          mimeType,
          sizeBytes,
        })),
        visibility,
        recipientIds: visibility === 'shared' ? recipientIds : [],
        unlockAt: unlockIso,
      });
      setCapsules((prev) => [res.capsule, ...prev]);
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setContent('');
      setAttachments([]);
      setRecipientIds([]);
      setVisibility('private');
      setUnlockLocal(defaultFutureDateTime());
      setTab('mine');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not seal Memory Capsule.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCapsule = async (capsuleId: string) => {
    setDeletingId(capsuleId);
    setError(null);
    try {
      await api.deleteMemoryCapsule(capsuleId);
      setCapsules((prev) => prev.filter((c) => c.id !== capsuleId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete Memory Capsule.');
    } finally {
      setDeletingId(null);
    }
  };

  const mineCount = capsules.filter((c) => c.creatorId === currentUser.id).length;
  const sharedCount = capsules.filter((c) => c.creatorId !== currentUser.id).length;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#07090E] text-zinc-100">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B0D14]/95 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#141724] text-zinc-300 hover:text-white md:hidden"
            aria-label="Open Navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D5DF6] via-[#4F46E5] to-[#22D3EE] text-white shadow-lg shadow-indigo-500/25">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
              Memory Capsule
            </h1>
            <p className="font-mono text-xs tabular-nums text-zinc-400">
              {capsules.length} vaults · {capsules.filter((c) => !c.isLocked).length} unlocked
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setUnlockLocal(defaultFutureDateTime());
            setCreateOpen(true);
          }}
          className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          <span>Seal New Capsule</span>
        </button>
      </header>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#090B12] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#121521] p-1">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition ${
              tab === 'mine'
                ? 'bg-gradient-to-r from-[#6D5DF6]/90 to-[#3B82F6]/90 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            My Capsules ({mineCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('shared')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition ${
              tab === 'shared'
                ? 'bg-gradient-to-r from-[#6D5DF6]/90 to-[#3B82F6]/90 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Shared With Me ({sharedCount})
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 sm:mx-6">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="p-1">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Capsule Cards */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-zinc-400">
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            <span className="text-xs">Checking temporal vaults...</span>
          </div>
        ) : filteredCapsules.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0D101B] p-10 text-center">
            <CalendarClock className="h-10 w-10 text-violet-400" />
            <h3 className="mt-3 text-sm font-semibold text-white">
              {tab === 'mine' ? 'No Memory Capsules Sealed Yet' : 'No Shared Capsules Received'}
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              {tab === 'mine'
                ? 'Preserve notes, photos, or videos in a time-locked capsule for your future self or trusted friends.'
                : 'When accepted friends share a time-locked capsule with you, it will appear here with a live countdown.'}
            </p>
            {tab === 'mine' && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-4 min-h-[40px] rounded-xl bg-[#6D5DF6] px-4 text-xs font-semibold text-white"
              >
                Seal Your First Capsule
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredCapsules.map((cap) => {
              const isCreator = cap.creatorId === currentUser.id;
              return (
                <article
                  key={cap.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 ${
                    cap.isLocked
                      ? 'border-violet-500/25 bg-gradient-to-br from-[#121424] to-[#0B0D16]'
                      : 'border-cyan-500/30 bg-gradient-to-br from-[#0F1B26] to-[#0B0E17]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          src={cap.creatorAvatarUrl}
                          username={cap.creatorUsername}
                          size="md"
                        />
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-bold text-white">{cap.title}</h2>
                          <p className="text-xs text-zinc-400">
                            By {cap.creatorUsername} ·{' '}
                            {cap.visibility === 'shared' ? 'Shared Vault' : 'Private Vault'}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {cap.isLocked ? (
                          <Lock className="h-4 w-4 text-violet-300" />
                        ) : (
                          <LockOpen className="h-4 w-4 text-cyan-300" />
                        )}
                        {isCreator && (
                          <button
                            type="button"
                            disabled={deletingId === cap.id}
                            onClick={() => void handleDeleteCapsule(cap.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                            title="Delete Capsule"
                          >
                            {deletingId === cap.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {cap.description && (
                      <p className="mt-3 text-xs text-zinc-300">{cap.description}</p>
                    )}

                    {/* Locked vs Unlocked Body */}
                    {cap.isLocked ? (
                      <div className="mt-4 rounded-xl border border-violet-500/20 bg-[#090B12]/90 p-4 text-center">
                        <div className="text-[11px] uppercase tracking-wider text-violet-300">
                          Time-Locked Vault
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                          {formatCountdown(cap.unlockAt, nowMs)}
                        </div>
                        <p className="mt-1.5 text-[11px] text-zinc-400">
                          Unlocks {new Date(cap.unlockAt).toLocaleString()} ·{' '}
                          {cap.attachmentCount > 0
                            ? `${cap.attachmentCount} media file(s) sealed`
                            : 'Sealed message'}
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3 rounded-xl border border-cyan-500/20 bg-[#090C14] p-4">
                        <div className="flex items-center justify-between text-[11px] text-cyan-300">
                          <span>Unlocked Memory</span>
                          <span className="font-mono tabular-nums text-zinc-400">
                            Opened {new Date(cap.unlockAt).toLocaleDateString()}
                          </span>
                        </div>
                        {cap.content && (
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">
                            {cap.content}
                          </p>
                        )}
                        {cap.attachments.length > 0 && (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {cap.attachments.map((att) =>
                              att.mediaType === 'video' ? (
                                <video
                                  key={att.id}
                                  src={att.url}
                                  controls
                                  className="max-h-56 w-full rounded-xl border border-white/10 bg-black object-contain"
                                />
                              ) : (
                                <a
                                  key={att.id}
                                  href={att.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block overflow-hidden rounded-xl border border-white/10"
                                >
                                  <img
                                    src={att.url}
                                    alt={att.name}
                                    referrerPolicy="no-referrer"
                                    className="max-h-56 w-full object-cover"
                                  />
                                </a>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Recipients Footer */}
                  {cap.visibility === 'shared' && cap.recipients.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-zinc-400">
                      <Users className="h-3.5 w-3.5 text-cyan-300" />
                      <span>Shared with: {cap.recipients.map((r) => r.username).join(', ')}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Capsule Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateCapsule}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-[#111420] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Seal a New Memory Capsule</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. Our 2026 Galaxy Milestone"
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Short Description (visible while locked)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={280}
                  placeholder="Optional hint about this memory"
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Sealed Message (hidden until unlock time)
                </label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={4}
                  maxLength={4000}
                  placeholder="Write a message to open in the future..."
                  className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {/* Media Upload */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">
                    Photos & Videos (max 5 · PNG/JPG/WEBP/GIF/MP4/WEBM)
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#181C2C] px-3 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-400/50">
                    {uploadingMedia ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{uploadingMedia ? 'Uploading...' : 'Attach Media'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm"
                      multiple
                      disabled={uploadingMedia || attachments.length >= 5}
                      onChange={(e) => {
                        void handleUploadFiles(e.target.files);
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {attachments.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#090B12] p-2.5">
                    {attachments.map((att, idx) => (
                      <div
                        key={att.url + idx}
                        className="flex items-center justify-between gap-2 text-xs text-zinc-300"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {att.mediaType === 'video' ? (
                            <Film className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                          ) : (
                            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                          )}
                          <span className="truncate">{att.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-zinc-500 hover:text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Unlock Date & Time</label>
                  <input
                    type="datetime-local"
                    value={unlockLocal}
                    onChange={(e) => setUnlockLocal(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090B12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Privacy</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setVisibility('private')}
                      className={`min-h-[38px] rounded-xl border text-xs font-medium ${
                        visibility === 'private'
                          ? 'border-violet-400 bg-violet-500/15 text-white'
                          : 'border-white/10 bg-[#090B12] text-zinc-400'
                      }`}
                    >
                      Private
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility('shared')}
                      className={`min-h-[38px] rounded-xl border text-xs font-medium ${
                        visibility === 'shared'
                          ? 'border-cyan-400 bg-cyan-500/15 text-white'
                          : 'border-white/10 bg-[#090B12] text-zinc-400'
                      }`}
                    >
                      Shared
                    </button>
                  </div>
                </div>
              </div>

              {visibility === 'shared' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Select Accepted Friends ({recipientIds.length} selected)
                  </label>
                  {acceptedFriends.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-[#090B12] p-3 text-xs text-zinc-400">
                      Add accepted friends first to share a Memory Capsule.
                    </div>
                  ) : (
                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-[#090B12] p-2">
                      {acceptedFriends.map((fr) => (
                        <label
                          key={fr.id}
                          className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-white/5"
                        >
                          <div className="flex items-center gap-2">
                            <Avatar src={fr.avatarUrl} username={fr.username} size="sm" />
                            <span className="text-zinc-200">{fr.username}</span>
                            <span className="font-mono text-[11px] text-zinc-500">{fr.nexoraId}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={recipientIds.includes(fr.id)}
                            onChange={() =>
                              setRecipientIds((prev) =>
                                prev.includes(fr.id)
                                  ? prev.filter((id) => id !== fr.id)
                                  : [...prev, fr.id]
                              )
                            }
                            className="h-4 w-4 accent-cyan-400"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/10 px-4 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingMedia}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {submitting ? 'Sealing...' : 'Seal Memory Capsule'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
