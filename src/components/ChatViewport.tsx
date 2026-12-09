import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AtSign,
  CornerUpLeft,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  Menu,
  Pencil,
  Search,
  Send,
  SmilePlus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api, readFileAsDataUrl, resolveApiUrl } from '../lib/api';
import type { ChannelRecord, MessageRecord, PublicUser, ServerRecord } from '../types';
import { Avatar, STATUS_LABELS } from './Avatar';

const EMOJI_PALETTE = ['👍', '❤️', '🔥', '🚀', '✨', '😂', '👏', '👀', '💯', '🎉', '💜', '⚡'];

interface ChatViewportProps {
  mode: 'channel' | 'dm';
  channel?: ChannelRecord;
  server?: ServerRecord;
  dmThreadId?: string;
  dmPeer?: PublicUser;
  currentUser: PublicUser;
  usersMap: Map<string, PublicUser>;
  messages: MessageRecord[];
  loadingMessages: boolean;
  messagesError?: string | null;
  onRetryMessages?: () => void;
  showMemberList: boolean;
  onToggleMemberList: () => void;
  onOpenMobileNav: () => void;
  onSelectUser: (user: PublicUser) => void;
  onOptimisticMessage: (message: MessageRecord) => void;
  onMessageSent: (message: MessageRecord) => void;
  onMessageSendFailed: (targetId: string, tempId: string) => void;
  onMessageUpdated: (message: MessageRecord) => void;
  onMessageDeleted: (messageId: string) => void;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatFullDate(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ChatViewport({
  mode,
  channel,
  server,
  dmThreadId,
  dmPeer,
  currentUser,
  usersMap,
  messages,
  loadingMessages,
  messagesError,
  onRetryMessages,
  showMemberList,
  onToggleMemberList,
  onOpenMobileNav,
  onSelectUser,
  onOptimisticMessage,
  onMessageSent,
  onMessageSendFailed,
  onMessageUpdated,
  onMessageDeleted,
}: ChatViewportProps) {
  const [draft, setDraft] = useState('');
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<MessageRecord | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const sendingRef = useRef(false);

  const activeTargetId = mode === 'channel' ? channel?.id : dmThreadId;
  const activeTargetIdRef = useRef(activeTargetId);
  activeTargetIdRef.current = activeTargetId;
  const serverReadOnly = mode === 'channel' && Boolean(server && server.status !== 'active');
  const isRestrictedChannel =
    serverReadOnly ||
    (mode === 'channel' &&
      channel?.permission === 'owner_only' &&
      server?.ownerId !== currentUser.id);

  useEffect(() => {
    setReplyTo(null);
    setEditingId(null);
    setConfirmDeleteId(null);
    setReactionTargetId(null);
    setComposerEmojiOpen(false);
    setError(null);
    setSearchOpen(false);
    setSearchQuery('');
  }, [activeTargetId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeTargetId]);

  function scrollToMessage(msgId: string) {
    const el = document.getElementById(`msg-${msgId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(msgId);
    setTimeout(() => setHighlightedId(null), 1600);
  }

  async function handleImagePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPendingImageDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  }

  async function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith('image/'));
    if (!item) return;
    const file = item.getAsFile();
    if (!file) return;
    e.preventDefault();
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPendingImageDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to paste image.');
    }
  }

  async function submitMessage(e?: FormEvent) {
    e?.preventDefault();
    const content = draft.trim();
    if (
      (!content && !pendingImageDataUrl) ||
      sending ||
      sendingRef.current ||
      isRestrictedChannel ||
      !activeTargetId
    ) {
      return;
    }

    const sendTargetId = activeTargetId;
    const imageSnapshot = pendingImageDataUrl;
    const replySnapshot = replyTo;
    const clientNonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const tempId = `temp_${clientNonce}`;

    sendingRef.current = true;
    setSending(true);
    setError(null);

    onOptimisticMessage({
      id: tempId,
      clientNonce,
      targetType: mode,
      targetId: sendTargetId,
      authorId: currentUser.id,
      content,
      imageUrl: imageSnapshot || null,
      replyTo: replySnapshot
        ? {
            id: replySnapshot.id,
            authorId: replySnapshot.authorId,
            authorUsername: usersMap.get(replySnapshot.authorId)?.username || 'Member',
            content: replySnapshot.content.slice(0, 140),
            hasImage: Boolean(replySnapshot.imageUrl),
          }
        : null,
      reactions: [],
      editedAt: null,
      createdAt: new Date().toISOString(),
    });

    setDraft('');
    setPendingImageDataUrl(null);
    setReplyTo(null);
    setComposerEmojiOpen(false);

    try {
      let uploadedUrl: string | null = null;
      if (imageSnapshot) {
        const up = await api.uploadImage(imageSnapshot);
        uploadedUrl = up.url;
      }
      const res = await api.sendMessage(mode, sendTargetId, {
        content,
        imageUrl: uploadedUrl,
        replyToId: replySnapshot?.id || null,
        clientNonce,
      });
      onMessageSent(res.message);
    } catch (err) {
      onMessageSendFailed(sendTargetId, tempId);
      if (activeTargetIdRef.current === sendTargetId) {
        setDraft((prev) => prev || content);
        if (imageSnapshot) setPendingImageDataUrl((prev) => prev || imageSnapshot);
        if (replySnapshot) setReplyTo((prev) => prev || replySnapshot);
        setError(err instanceof Error ? err.message : 'Failed to send message.');
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  }

  async function handleSaveEdit(messageId: string) {
    setError(null);
    try {
      const res = await api.editMessage(messageId, editDraft);
      onMessageUpdated(res.message);
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to edit message.');
    }
  }

  async function handleDelete(messageId: string) {
    setError(null);
    try {
      await api.deleteMessage(messageId);
      onMessageDeleted(messageId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete message.');
    }
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    setReactionTargetId(null);
    try {
      const res = await api.toggleReaction(messageId, emoji);
      onMessageUpdated(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update reaction.');
    }
  }

  const visibleMessages = searchQuery.trim()
    ? messages.filter((m) =>
        m.content.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : messages;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] relative">
      {/* Top Bar */}
      <header className="h-[52px] shrink-0 px-4 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#1B1C21]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden p-2 -ml-1 rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          {mode === 'channel' && channel ? (
            <>
              <div className="flex items-center gap-1.5 text-white font-display font-semibold text-sm shrink-0">
                {channel.permission === 'owner_only' ? (
                  <Lock className="w-4 h-4 text-[#6D5DF6]" />
                ) : (
                  <Hash className="w-4 h-4 text-zinc-400" />
                )}
                <span>{channel.name}</span>
              </div>
              {channel.description && (
                <span className="hidden md:inline-block text-xs text-zinc-400 truncate border-l border-white/10 pl-3">
                  {channel.description}
                </span>
              )}
            </>
          ) : dmPeer ? (
            <button
              type="button"
              onClick={() => onSelectUser(dmPeer)}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
            >
              <Avatar
                src={dmPeer.avatarUrl}
                username={dmPeer.username}
                size="xs"
                status={dmPeer.effectiveStatus}
                showStatus
                decoration={dmPeer.avatarDecoration}
              />
              <span className="font-display font-semibold text-sm text-white group-hover:underline truncate">
                {dmPeer.username}
              </span>
              <span className="hidden sm:inline text-xs text-zinc-400 shrink-0">
                · {STATUS_LABELS[dmPeer.effectiveStatus]}
              </span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {searchOpen ? (
            <div className="flex items-center gap-1 bg-[#111214] border border-white/10 rounded-lg px-2.5 py-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages..."
                className="w-28 sm:w-44 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                aria-label="Clear search"
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search messages"
              title="Search messages"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {mode === 'channel' && (
            <button
              type="button"
              onClick={onToggleMemberList}
              aria-label="Toggle member list"
              title="Toggle Member List"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                showMemberList
                  ? 'bg-[#2A2D35] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Users className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-1">
        {messagesError && visibleMessages.length > 0 && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-3 text-xs text-rose-300">
            <span>{messagesError}</span>
            {onRetryMessages && (
              <button
                type="button"
                onClick={onRetryMessages}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-white font-medium shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
        {loadingMessages && visibleMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="flex items-center gap-2.5 text-sm text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
              <span>Loading messages...</span>
            </div>
          </div>
        ) : messagesError && visibleMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-sm rounded-2xl bg-[#212329] border border-rose-500/30 p-5 text-center space-y-3">
              <p className="text-sm text-rose-300">{messagesError}</p>
              {onRetryMessages && (
                <button
                  type="button"
                  onClick={onRetryMessages}
                  className="px-4 py-1.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="pt-12 pb-6 max-w-lg space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#212329] border border-white/[0.08] flex items-center justify-center text-[#6D5DF6]">
              {mode === 'channel' ? (
                <Hash className="w-6 h-6" />
              ) : (
                <AtSign className="w-6 h-6" />
              )}
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              {mode === 'channel' && channel
                ? `Welcome to #${channel.name}`
                : dmPeer
                ? `Start a conversation with ${dmPeer.username}`
                : 'Conversation'}
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {searchQuery
                ? `No messages match "${searchQuery}".`
                : mode === 'channel' && channel
                ? channel.description ||
                  `This is the beginning of #${channel.name}. Send the first message below.`
                : dmPeer
                ? `This is the beginning of your private message history with ${dmPeer.username}.`
                : ''}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const author = usersMap.get(msg.authorId);
            const authorName = author?.username || 'Member';
            const prev = visibleMessages[idx - 1];
            const timeDiff = prev
              ? new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime()
              : Infinity;
            const grouped =
              Boolean(prev) &&
              prev.authorId === msg.authorId &&
              !msg.replyTo &&
              timeDiff < 5 * 60 * 1000;

            const isOwn = msg.authorId === currentUser.id;
            const isEditing = editingId === msg.id;
            const isPending = msg.id.startsWith('temp_');

            return (
              <div
                key={msg.id}
                id={`msg-${msg.id}`}
                className={`group relative rounded-xl px-2.5 -mx-2.5 py-1 transition-colors hover:bg-white/[0.025] ${
                  grouped ? 'mt-0.5' : 'mt-3.5 pt-1.5'
                } ${highlightedId === msg.id ? 'bg-[#6D5DF6]/15 ring-1 ring-[#6D5DF6]/40' : ''} ${
                  isPending ? 'opacity-70' : ''
                }`}
              >
                {/* Hover Action Bar */}
                {!isPending && (
                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-3.5 right-2 z-10 flex items-center gap-0.5 p-0.5 rounded-lg bg-[#212329] border border-white/10 shadow-lg">
                  <button
                    type="button"
                    onClick={() =>
                      setReactionTargetId(reactionTargetId === msg.id ? null : msg.id)
                    }
                    title="Add Reaction"
                    aria-label="Add Reaction"
                    className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <SmilePlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(msg);
                      inputRef.current?.focus();
                    }}
                    title="Reply"
                    aria-label="Reply"
                    className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5" />
                  </button>
                  {isOwn && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(msg.id);
                          setEditDraft(msg.content);
                          setConfirmDeleteId(null);
                        }}
                        title="Edit Message"
                        aria-label="Edit Message"
                        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(confirmDeleteId === msg.id ? null : msg.id)
                        }
                        title="Delete Message"
                        aria-label="Delete Message"
                        className="p-1.5 rounded-md text-zinc-300 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
                )}

                {/* Reaction Popover */}
                {reactionTargetId === msg.id && (
                  <div className="absolute right-2 top-5 z-20 p-2 rounded-xl bg-[#18191D] border border-white/15 shadow-xl flex flex-wrap gap-1 w-56">
                    {EMOJI_PALETTE.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleToggleReaction(msg.id, emoji)}
                        className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-base cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* Quoted Reply Banner */}
                {msg.replyTo && (
                  <button
                    type="button"
                    onClick={() => scrollToMessage(msg.replyTo!.id)}
                    className="flex items-center gap-2 ml-11 mb-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer max-w-full"
                  >
                    <CornerUpLeft className="w-3 h-3 text-[#6D5DF6] shrink-0" />
                    <span className="font-semibold text-zinc-300 shrink-0">
                      @{msg.replyTo.authorUsername}
                    </span>
                    <span className="truncate">
                      {msg.replyTo.content || (msg.replyTo.hasImage ? 'Shared an image' : '')}
                    </span>
                  </button>
                )}

                <div className="flex items-start gap-3">
                  {grouped ? (
                    <div className="w-9 shrink-0 flex items-center justify-center">
                      <span className="opacity-0 group-hover:opacity-100 text-[10px] font-mono-tabular text-zinc-500 select-none pt-0.5">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => author && onSelectUser(author)}
                      className="shrink-0 mt-0.5 cursor-pointer"
                    >
                      <Avatar
                        src={author?.avatarUrl}
                        username={authorName}
                        size="md"
                        decoration={author?.avatarDecoration}
                      />
                    </button>
                  )}

                  <div className="flex-1 min-w-0">
                    {!grouped && (
                      <div className="flex items-baseline gap-2">
                        <button
                          type="button"
                          onClick={() => author && onSelectUser(author)}
                          className="font-display font-semibold text-sm text-white hover:underline cursor-pointer"
                        >
                          {authorName}
                        </button>
                        <time
                          dateTime={msg.createdAt}
                          title={formatFullDate(msg.createdAt)}
                          className="text-[11px] font-mono-tabular text-zinc-500"
                        >
                          {formatTime(msg.createdAt)}
                        </time>
                      </div>
                    )}

                    {isEditing ? (
                      <div className="mt-1 space-y-2">
                        <textarea
                          rows={2}
                          autoFocus
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void handleSaveEdit(msg.id);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-[#6D5DF6]/50 text-sm text-white focus:outline-none resize-none"
                        />
                        <div className="flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(msg.id)}
                            className="px-3 py-1 rounded-lg bg-[#6D5DF6] text-white font-medium cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      msg.content && (
                        <p className="text-[15px] leading-[1.5] text-zinc-200 whitespace-pre-wrap break-words">
                          {msg.content}
                          {msg.editedAt && (
                            <span className="ml-1.5 text-[11px] text-zinc-500">(edited)</span>
                          )}
                        </p>
                      )
                    )}

                    {msg.imageUrl && (() => {
                      const resolvedImage = msg.imageUrl.startsWith('/uploads/')
                        ? resolveApiUrl(msg.imageUrl)
                        : msg.imageUrl;
                      return (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(resolvedImage)}
                          className="block rounded-xl overflow-hidden border border-white/10 max-w-sm max-h-72 bg-[#111214] cursor-pointer hover:border-white/25 transition-colors"
                        >
                          <img
                            src={resolvedImage}
                            alt="Shared attachment"
                            referrerPolicy="no-referrer"
                            className="max-h-72 w-auto object-contain"
                          />
                        </button>
                      </div>
                      );
                    })()}

                    {confirmDeleteId === msg.id && (
                      <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs">
                        <span className="text-rose-200">Delete this message?</span>
                        <button
                          type="button"
                          onClick={() => handleDelete(msg.id)}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white font-medium cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Reactions Row */}
                    {msg.reactions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        {msg.reactions.map((r) => {
                          const reacted = r.userIds.includes(currentUser.id);
                          return (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => handleToggleReaction(msg.id, r.emoji)}
                              className={`px-2 py-0.5 rounded-lg text-xs font-mono-tabular flex items-center gap-1 border transition-colors cursor-pointer ${
                                reacted
                                  ? 'bg-[#6D5DF6]/20 border-[#6D5DF6]/60 text-white'
                                  : 'bg-[#212329] border-white/10 text-zinc-300 hover:border-white/20'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              <span>{r.userIds.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="shrink-0 px-4 sm:px-6 pb-4 pt-1">
        {error && (
          <div className="mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isRestrictedChannel ? (
          <div className="px-4 py-3 rounded-xl bg-[#212329] border border-white/[0.06] text-xs text-zinc-400 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#6D5DF6] shrink-0" />
            <span>
              {serverReadOnly
                ? `This server is currently ${server?.status}. Messaging is disabled.`
                : `You do not have permission to send messages in #${channel?.name}. Only the server owner can post here.`}
            </span>
          </div>
        ) : (
          <form
            onSubmit={submitMessage}
            className="rounded-2xl bg-[#212329] border border-white/[0.08] focus-within:border-[#6D5DF6]/60 transition-colors"
          >
            {replyTo && (
              <div className="px-4 py-2 border-b border-white/[0.06] flex items-center justify-between text-xs text-zinc-300">
                <div className="flex items-center gap-2 min-w-0">
                  <CornerUpLeft className="w-3.5 h-3.5 text-[#6D5DF6] shrink-0" />
                  <span className="truncate">
                    Replying to{' '}
                    <strong className="text-white">
                      {usersMap.get(replyTo.authorId)?.username || 'Member'}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label="Cancel reply"
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {pendingImageDataUrl && (
              <div className="p-3 border-b border-white/[0.06] flex items-start gap-3">
                <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-white/15 bg-[#111214]">
                  <img
                    src={pendingImageDataUrl}
                    alt="Attachment preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingImageDataUrl(null)}
                    aria-label="Remove attachment"
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-end gap-2 px-3 py-2 relative">
              <label
                title="Attach Image"
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <ImagePlus className="w-5 h-5" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImagePick}
                  className="sr-only"
                />
              </label>

              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
                placeholder={
                  mode === 'channel' && channel
                    ? `Message #${channel.name}`
                    : dmPeer
                    ? `Message @${dmPeer.username}`
                    : 'Write a message...'
                }
                className="flex-1 bg-transparent py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none resize-none max-h-36"
              />

              <button
                type="button"
                onClick={() => setComposerEmojiOpen((v) => !v)}
                aria-label="Insert emoji"
                title="Insert Emoji"
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <SmilePlus className="w-5 h-5" />
              </button>

              {composerEmojiOpen && (
                <div className="absolute right-12 bottom-14 z-20 p-2 rounded-xl bg-[#18191D] border border-white/15 shadow-xl flex flex-wrap gap-1 w-56">
                  {EMOJI_PALETTE.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => `${prev}${emoji}`);
                        setComposerEmojiOpen(false);
                        inputRef.current?.focus();
                      }}
                      className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-base cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={sending || (!draft.trim() && !pendingImageDataUrl)}
                aria-label="Send message"
                className="p-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white disabled:opacity-40 cursor-pointer shrink-0 transition-opacity"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[90vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
