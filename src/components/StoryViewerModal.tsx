import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Pause, Play, Plus, Trash2, Upload, X } from 'lucide-react';
import { api, readAnyFileAsDataUrl } from '../lib/api';
import type { PublicProfileStory, PublicUser } from '../types';
import { Avatar } from './Avatar';

interface StoryViewerModalProps {
  isOpen: boolean;
  initialUserId?: string | null;
  startWithCreate?: boolean;
  currentUser: PublicUser;
  stories: PublicProfileStory[];
  usersMap: Map<string, PublicUser>;
  onClose: () => void;
  onStoryCreated: (story: PublicProfileStory) => void;
  onStoryViewed: (story: PublicProfileStory) => void;
  onStoryDeleted: (storyId: string) => void;
}

export function StoryViewerModal({
  isOpen,
  initialUserId,
  startWithCreate = false,
  currentUser,
  stories,
  usersMap,
  onClose,
  onStoryCreated,
  onStoryViewed,
  onStoryDeleted,
}: StoryViewerModalProps) {
  const [creating, setCreating] = useState(startWithCreate);
  const [caption, setCaption] = useState('');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [uploading, setUploading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showViewers, setShowViewers] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const orderedStories = useMemo(() => {
    if (!initialUserId) return stories;
    const mine = stories.filter((s) => s.userId === initialUserId);
    const others = stories.filter((s) => s.userId !== initialUserId);
    return [...mine, ...others];
  }, [stories, initialUserId]);

  useEffect(() => {
    if (isOpen) {
      setCreating(startWithCreate || (orderedStories.length === 0 && !initialUserId));
      setActiveIndex(0);
      setProgress(0);
      setPaused(false);
      setShowViewers(false);
      setCreateError(null);
    }
  }, [isOpen, startWithCreate, initialUserId, orderedStories.length]);

  const activeStory = orderedStories[activeIndex] || null;
  const author = activeStory ? usersMap.get(activeStory.userId) : undefined;
  const isAuthor = activeStory?.userId === currentUser.id;

  // Record real story view once when shown
  useEffect(() => {
    if (!isOpen || creating || !activeStory || activeStory.hasViewed || isAuthor) return;
    api
      .viewStory(activeStory.id)
      .then((res) => onStoryViewed(res.story))
      .catch(() => {});
  }, [isOpen, creating, activeStory, isAuthor, onStoryViewed]);

  // Progress bar auto-advance (7s image, 14s video)
  useEffect(() => {
    if (!isOpen || creating || !activeStory || paused || showViewers) return;
    const durationMs = activeStory.mediaType === 'video' ? 14000 : 7000;
    const stepMs = 100;
    const increment = (stepMs / durationMs) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          if (activeIndex < orderedStories.length - 1) {
            setActiveIndex((idx) => idx + 1);
            return 0;
          }
          onClose();
          return 100;
        }
        return prev + increment;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isOpen, creating, activeStory, paused, showViewers, activeIndex, orderedStories.length, onClose]);

  if (!isOpen) return null;

  async function handleFileSelect(file: File) {
    setCreateError(null);
    const isVid = file.type.startsWith('video/');
    const isImg = file.type.startsWith('image/');
    if (!isVid && !isImg) {
      setCreateError('Select an image (PNG/JPG/WEBP/GIF) or MP4/WEBM short video.');
      return;
    }
    try {
      const dataUrl = await readAnyFileAsDataUrl(file, 12);
      setMediaType(isVid ? 'video' : 'image');
      setMediaPreview(dataUrl);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to read story file.');
    }
  }

  async function handlePublishStory() {
    if (!mediaPreview) return;
    setUploading(true);
    setCreateError(null);
    try {
      const up = await api.uploadImage(mediaPreview, 'story');
      const res = await api.createStory({
        mediaUrl: up.url,
        mediaType,
        caption: caption.trim(),
      });
      onStoryCreated(res.story);
      setMediaPreview(null);
      setCaption('');
      setCreating(false);
      setActiveIndex(0);
      setProgress(0);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to publish story.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteCurrent() {
    if (!activeStory) return;
    try {
      await api.deleteStory(activeStory.id);
      onStoryDeleted(activeStory.id);
      if (orderedStories.length <= 1) {
        onClose();
      } else {
        setActiveIndex((i) => Math.max(0, Math.min(i, orderedStories.length - 2)));
        setProgress(0);
      }
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-md h-[88vh] max-h-[780px] rounded-3xl bg-[#141519] border border-white/15 overflow-hidden flex flex-col shadow-2xl">
        {/* Top Bar */}
        <div className="absolute top-0 left-0 right-0 z-20 p-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent space-y-2">
          {!creating && orderedStories.length > 0 && (
            <div className="flex gap-1">
              {orderedStories.map((s, idx) => (
                <div key={s.id} className="h-1 flex-1 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full bg-[#22D3EE] transition-[width] duration-100"
                    style={{
                      width: idx < activeIndex ? '100%' : idx === activeIndex ? `${progress}%` : '0%',
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            {creating ? (
              <div className="text-sm font-display font-bold text-white">Post a 24h Story</div>
            ) : activeStory ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar src={author?.avatarUrl} username={author?.username || 'Member'} size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{author?.username || 'Member'}</div>
                  <div className="text-[11px] text-zinc-300 tabular-nums">
                    {new Date(activeStory.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-sm font-semibold text-white">Stories</div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              {!creating && activeStory && (
                <>
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? 'Resume story' : 'Pause story'}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-black/40 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
                  >
                    {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    title="Post Story"
                    className="min-h-[40px] px-2.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                  {(isAuthor || currentUser.isVerifiedOwner) && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCurrent()}
                      title="Delete story"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-rose-600/30 hover:bg-rose-600/60 text-rose-200 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close stories"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-black/40 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {creating ? (
          <div className="flex-1 pt-16 p-5 flex flex-col justify-between gap-4 overflow-y-auto">
            <div className="space-y-4">
              <p className="text-xs text-zinc-400">
                Share a photo or short clip visible to your friends and server members for 24 hours. Stories expire automatically.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileSelect(f);
                }}
              />
              {mediaPreview ? (
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[9/14] max-h-[380px] mx-auto border border-white/10">
                  {mediaType === 'video' ? (
                    <video src={mediaPreview} controls playsInline className="w-full h-full object-contain" />
                  ) : (
                    <img src={mediaPreview} alt="Story preview" className="w-full h-full object-contain" />
                  )}
                  <button
                    type="button"
                    onClick={() => setMediaPreview(null)}
                    className="absolute top-2 right-2 min-h-[36px] min-w-[36px] rounded-lg bg-black/70 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-56 rounded-2xl border border-dashed border-[#6D5DF6]/50 bg-[#1B1C22] hover:bg-[#22242D] flex flex-col items-center justify-center gap-2 text-zinc-300 cursor-pointer"
                >
                  <Upload className="w-7 h-7 text-[#22D3EE]" />
                  <span className="text-sm font-semibold text-white">Choose Story Photo or Video</span>
                  <span className="text-xs text-zinc-400">PNG, JPG, WEBP, GIF, MP4, or WEBM (max 12 MB)</span>
                </button>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Caption (optional)</label>
                <input
                  type="text"
                  maxLength={180}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a quick update..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1C22] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>

              {createError && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
                  {createError}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {orderedStories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#262830] text-zinc-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                disabled={!mediaPreview || uploading}
                onClick={() => void handlePublishStory()}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {uploading ? 'Publishing Story...' : 'Publish 24h Story'}
              </button>
            </div>
          </div>
        ) : activeStory ? (
          <div className="relative flex-1 bg-black flex items-center justify-center">
            {activeStory.mediaType === 'video' ? (
              <video
                key={activeStory.id}
                src={activeStory.mediaUrl}
                autoPlay
                playsInline
                controls={false}
                className="w-full h-full object-contain"
              />
            ) : (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption || 'Story'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            )}

            {/* Tap Left / Right Navigation */}
            <button
              type="button"
              aria-label="Previous story"
              onClick={() => {
                setActiveIndex((i) => Math.max(0, i - 1));
                setProgress(0);
              }}
              className="absolute inset-y-16 left-0 w-1/3 flex items-center justify-start pl-2 text-white/0 hover:text-white/80 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              aria-label="Next story"
              onClick={() => {
                if (activeIndex < orderedStories.length - 1) {
                  setActiveIndex((i) => i + 1);
                  setProgress(0);
                } else {
                  onClose();
                }
              }}
              className="absolute inset-y-16 right-0 w-1/3 flex items-center justify-end pr-2 text-white/0 hover:text-white/80 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            {/* Caption & Author-Only Real Viewers */}
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent space-y-2.5">
              {activeStory.caption && (
                <p className="text-sm text-white leading-snug">{activeStory.caption}</p>
              )}
              {isAuthor && typeof activeStory.viewerCount === 'number' && (
                <button
                  type="button"
                  onClick={() => setShowViewers((v) => !v)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-2 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#22D3EE]" />
                  <span className="tabular-nums font-medium">
                    {activeStory.viewerCount} {activeStory.viewerCount === 1 ? 'viewer' : 'viewers'}
                  </span>
                </button>
              )}

              {showViewers && isAuthor && (
                <div className="max-h-40 overflow-y-auto rounded-xl bg-[#18191D] border border-white/10 p-2.5 space-y-2">
                  {(activeStory.viewers || []).length === 0 ? (
                    <div className="text-xs text-zinc-400">No viewers yet.</div>
                  ) : (
                    (activeStory.viewers || []).map((v) => (
                      <div key={v.id} className="flex items-center gap-2 text-xs text-white">
                        <Avatar src={v.avatarUrl} username={v.username} size="xs" />
                        <span>{v.username}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="text-sm text-zinc-400">No active 24h stories right now.</p>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
            >
              Share the First Story
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
