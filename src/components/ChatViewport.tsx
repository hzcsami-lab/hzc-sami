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
  BarChart2,
  Bell,
  BellOff,
  Bookmark,
  CalendarClock,
  Check,
  CornerUpLeft,
  Download,
  FileText,
  Flag,
  Forward,
  Hash,
  ImagePlus,
  Languages,
  Loader2,
  Lock,
  Menu,
  Mic,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  Search,
  Send,
  Settings,
  SmilePlus,
  Square,
  Sticker,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  api,
  blobToDataUrl,
  CHAT_THEMES,
  readAnyFileAsDataUrl,
  readFileAsDataUrl,
  resolveApiUrl,
} from '../lib/api';
import { CUSTOM_STICKERS } from '../shared/storeCatalog';
import type {
  BookmarkRecord,
  ChannelRecord,
  CustomEmojiRecord,
  CustomStickerRecord,
  GroupDmRecord,
  MessageAttachment,
  MessageRecord,
  PublicProfileStory,
  PublicUser,
  RankDefinition,
  ScheduledMessageRecord,
  ServerRecord,
  StoreProductRecord,
} from '../types';
import { Avatar, NameText, RankBadges, STATUS_LABELS } from './Avatar';
import { DecorationBadgeChip, resolveChatThemeSurface } from './DecorationRenderer';

const EMOJI_PALETTE = [
  '👍',
  '❤️',
  '🔥',
  '🚀',
  '✨',
  '😂',
  '👏',
  '👀',
  '💯',
  '🎉',
  '💜',
  '⚡',
  '💎',
  '🎮',
  '🏆',
  '🤝',
];

const TRANSLATE_LANGS = ['English', 'Bengali', 'Hindi', 'Arabic', 'Spanish', 'Japanese'];

export interface ForwardDestination {
  targetType: 'channel' | 'dm' | 'group_dm';
  targetId: string;
  label: string;
}

interface ChatViewportProps {
  mode: 'channel' | 'dm' | 'group_dm';
  channel?: ChannelRecord;
  server?: ServerRecord;
  dmThreadId?: string;
  dmPeer?: PublicUser;
  groupDm?: GroupDmRecord;
  onManageGroupDm?: () => void;
  currentUser: PublicUser;
  usersMap: Map<string, PublicUser>;
  messages: MessageRecord[];
  loadingMessages: boolean;
  messagesError?: string | null;
  onRetryMessages?: () => void;
  typingUsernames?: string[];
  onEmitTyping?: (isTyping: boolean) => void;
  showMemberList: boolean;
  onToggleMemberList: () => void;
  onOpenMobileNav: () => void;
  onSelectUser: (user: PublicUser) => void;
  onOptimisticMessage: (message: MessageRecord) => void;
  onMessageSent: (message: MessageRecord) => void;
  onMessageSendFailed: (targetId: string, tempId: string) => void;
  onMessageUpdated: (message: MessageRecord) => void;
  onMessageDeleted: (messageId: string) => void;
  onStartCall?: (mediaMode: 'audio' | 'video') => void;
  forwardDestinations?: ForwardDestination[];
  bookmarks?: BookmarkRecord[];
  onToggleBookmark?: (messageId: string) => Promise<void>;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onReportMessage?: (message: MessageRecord) => void;
  ranks?: RankDefinition[];
  stories?: PublicProfileStory[];
  customEmojis?: CustomEmojiRecord[];
  customStickers?: CustomStickerRecord[];
  catalogMap?: Map<string, StoreProductRecord>;
  onOpenStory?: (userId: string) => void;
  onCustomAssetsUpdated?: (emojis: CustomEmojiRecord[], stickers: CustomStickerRecord[]) => void;
  onDraftChange?: (hasUnsavedDraft: boolean) => void;
  onAcceptServerRules?: (serverId: string) => Promise<void>;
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

function renderMessageText(text: string, customEmojis: CustomEmojiRecord[]) {
  if (!customEmojis.length || !text.includes(':')) return text;
  const emojiByName = new Map(customEmojis.map((e) => [e.name.toLowerCase(), e]));
  const parts = text.split(/(:[a-zA-Z0-9_-]{2,24}:)/g);
  return parts.map((part, idx) => {
    if (part.startsWith(':') && part.endsWith(':')) {
      const key = part.slice(1, -1).toLowerCase();
      const found = emojiByName.get(key);
      if (found) {
        return (
          <img
            key={`${found.id}-${idx}`}
            src={resolveApiUrl(found.imageUrl)}
            alt={part}
            title={part}
            referrerPolicy="no-referrer"
            className="inline-block w-5 h-5 object-contain align-text-bottom mx-0.5"
          />
        );
      }
    }
    return part;
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ChatViewport({
  mode,
  channel,
  server,
  dmThreadId,
  dmPeer,
  groupDm,
  onManageGroupDm,
  currentUser,
  usersMap,
  messages,
  loadingMessages,
  messagesError,
  onRetryMessages,
  typingUsernames = [],
  onEmitTyping,
  showMemberList,
  onToggleMemberList,
  onOpenMobileNav,
  onSelectUser,
  onOptimisticMessage,
  onMessageSent,
  onMessageSendFailed,
  onMessageUpdated,
  onMessageDeleted,
  onStartCall,
  forwardDestinations = [],
  bookmarks = [],
  onToggleBookmark,
  isMuted = false,
  onToggleMute,
  onReportMessage,
  ranks = [],
  stories = [],
  customEmojis = [],
  customStickers = [],
  catalogMap,
  onOpenStory,
  onCustomAssetsUpdated,
  onDraftChange,
  onAcceptServerRules,
}: ChatViewportProps) {
  const [draft, setDraft] = useState('');
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<
    Array<{ name: string; mimeType: string; sizeBytes: number; dataUrl: string; kind: 'audio' | 'file'; durationSec?: number }>
  >([]);
  const [replyTo, setReplyTo] = useState<MessageRecord | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);
  const [composerPickerTab, setComposerPickerTab] = useState<'none' | 'emoji' | 'sticker'>('none');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Advanced features state
  const [pinsOpen, setPinsOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [forwardSource, setForwardSource] = useState<MessageRecord | null>(null);
  const [forwarding, setForwarding] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollMulti, setPollMulti] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');
  const [scheduledList, setScheduledList] = useState<ScheduledMessageRecord[]>([]);
  const [loadingScheduled, setLoadingScheduled] = useState(false);

  // Translation
  const [translateTargetId, setTranslateTargetId] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, { lang: string; text: string }>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  // Voice Note Recorder
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecRef = useRef(0);

  const [customAssetName, setCustomAssetName] = useState('');
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [acceptingRules, setAcceptingRules] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const sendingRef = useRef(false);
  const lastTypingEmitRef = useRef(0);

  const activeTargetId =
    mode === 'channel' ? channel?.id : mode === 'group_dm' ? groupDm?.id : dmThreadId;
  const activeTargetIdRef = useRef(activeTargetId);
  activeTargetIdRef.current = activeTargetId;

  const maxUploadMb = currentUser.nitroTier !== 'none' || currentUser.isVerifiedOwner ? 12 : 5;
  const serverReadOnly = mode === 'channel' && Boolean(server && server.status !== 'active');
  const needsRulesAcceptance =
    mode === 'channel' &&
    Boolean(server?.requireRulesAcceptance) &&
    server?.ownerId !== currentUser.id &&
    !(server?.acceptedRulesUserIds || []).includes(currentUser.id);
  const isRestrictedChannel =
    serverReadOnly ||
    needsRulesAcceptance ||
    (mode === 'channel' &&
      channel?.permission === 'owner_only' &&
      server?.ownerId !== currentUser.id);
  const chatSurface = resolveChatThemeSurface(
    currentUser.equippedItems?.chatThemeId || currentUser.chatTheme,
    catalogMap
  );

  useEffect(() => {
    setDraft('');
    setPendingImageDataUrl(null);
    setPendingFiles([]);
    onDraftChange?.(false);
    setReplyTo(null);
    setEditingId(null);
    setConfirmDeleteId(null);
    setReactionTargetId(null);
    setComposerPickerTab('none');
    setTranslateTargetId(null);
    setError(null);
    setNotice(null);
    setSearchOpen(false);
    setSearchQuery('');
    setPinsOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTargetId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeTargetId]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  function scrollToMessage(msgId: string) {
    const el = document.getElementById(`msg-${msgId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(msgId);
    setTimeout(() => setHighlightedId(null), 1600);
  }

  function handleDraftChange(val: string) {
    setDraft(val);
    onDraftChange?.(val.trim().length > 0);
    if (!onEmitTyping) return;
    const now = Date.now();
    if (val.trim().length > 0) {
      if (now - lastTypingEmitRef.current > 2400) {
        lastTypingEmitRef.current = now;
        onEmitTyping(true);
      }
    } else {
      lastTypingEmitRef.current = 0;
      onEmitTyping(false);
    }
  }

  async function handleUploadCustomAsset(kind: 'emoji' | 'sticker', e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const cleanName = (customAssetName.trim() || file.name.replace(/\.[^.]+$/, ''))
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 24);
    if (cleanName.length < 2) {
      setError('Enter a custom name (at least 2 characters) before selecting an image.');
      return;
    }
    setUploadingAsset(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file, 2);
      const res = await api.uploadCustomAsset({
        kind,
        name: cleanName,
        dataUrl,
        serverId: server?.id || null,
      });
      onCustomAssetsUpdated?.(res.customEmojis, res.customStickers);
      setCustomAssetName('');
      setNotice(`Custom ${kind} :${cleanName}: uploaded.`);
      setTimeout(() => setNotice(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to upload custom ${kind}.`);
    } finally {
      setUploadingAsset(false);
    }
  }

  async function handleAcceptServerRulesClick() {
    if (!server) return;
    setAcceptingRules(true);
    setError(null);
    try {
      if (onAcceptServerRules) {
        await onAcceptServerRules(server.id);
      } else {
        await api.acceptServerRules(server.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept server rules.');
    } finally {
      setAcceptingRules(false);
    }
  }

  async function handleImagePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file, maxUploadMb);
      setPendingImageDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  }

  async function handleAnyFilePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readAnyFileAsDataUrl(file, maxUploadMb);
      setPendingFiles((prev) => [
        ...prev.slice(0, 3),
        {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl,
          kind: file.type.startsWith('audio/') ? 'audio' : 'file',
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  }

  async function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith('image/'));
    if (!item) return;
    const file = item.getAsFile();
    if (!file) return;
    e.preventDefault();
    try {
      const dataUrl = await readFileAsDataUrl(file, maxUploadMb);
      setPendingImageDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to paste image.');
    }
  }

  async function toggleVoiceRecording() {
    if (recording) {
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Audio recording is not supported in this browser.');
      return;
    }

    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordChunksRef.current = [];
      recordSecRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: mimeType.split(';')[0] });
        if (blob.size < 256) return;
        try {
          const dataUrl = await blobToDataUrl(blob);
          setPendingFiles((prev) => [
            ...prev.slice(0, 3),
            {
              name: `voice-note-${recordSecRef.current || 1}s.webm`,
              mimeType: blob.type || 'audio/webm',
              sizeBytes: blob.size,
              dataUrl,
              kind: 'audio',
              durationSec: Math.max(1, recordSecRef.current),
            },
          ]);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to process voice note.');
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        recordSecRef.current += 1;
        setRecordSeconds(recordSecRef.current);
        if (recordSecRef.current >= 120) {
          recorder.stop();
          if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
          setRecording(false);
        }
      }, 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Microphone permission denied.');
    }
  }

  async function submitMessage(
    e?: FormEvent,
    override?: { stickerUrl?: string; poll?: { question: string; options: string[]; multiSelect?: boolean } }
  ) {
    e?.preventDefault();
    const content = draft.trim();
    const hasOverride = Boolean(override?.stickerUrl || override?.poll);
    if (
      (!content && !pendingImageDataUrl && pendingFiles.length === 0 && !hasOverride) ||
      sending ||
      sendingRef.current ||
      isRestrictedChannel ||
      !activeTargetId
    ) {
      return;
    }

    const sendTargetId = activeTargetId;
    const imageSnapshot = pendingImageDataUrl;
    const filesSnapshot = [...pendingFiles];
    const replySnapshot = replyTo;
    const clientNonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const tempId = `temp_${clientNonce}`;

    sendingRef.current = true;
    setSending(true);
    setError(null);
    onEmitTyping?.(false);

    onOptimisticMessage({
      id: tempId,
      clientNonce,
      targetType: mode,
      targetId: sendTargetId,
      authorId: currentUser.id,
      content,
      imageUrl: imageSnapshot || null,
      stickerUrl: override?.stickerUrl || null,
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
    onDraftChange?.(false);
    setPendingImageDataUrl(null);
    setPendingFiles([]);
    setReplyTo(null);
    setComposerPickerTab('none');

    try {
      let uploadedUrl: string | null = null;
      if (imageSnapshot) {
        const up = await api.uploadImage(imageSnapshot, 'chat');
        uploadedUrl = up.url;
      }

      const uploadedAttachments: MessageAttachment[] = [];
      for (const f of filesSnapshot) {
        const up = await api.uploadImage(f.dataUrl, f.kind === 'audio' ? 'audio' : 'file');
        uploadedAttachments.push({
          id: `att_${Math.random().toString(36).slice(2, 9)}`,
          url: up.url,
          name: f.name,
          mimeType: f.mimeType,
          sizeBytes: up.sizeBytes || f.sizeBytes,
          kind: f.kind,
          durationSec: f.durationSec,
        });
      }

      const res = await api.sendMessage(mode, sendTargetId, {
        content,
        imageUrl: uploadedUrl,
        attachments: uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
        stickerUrl: override?.stickerUrl || null,
        poll: override?.poll || null,
        replyToId: replySnapshot?.id || null,
        clientNonce,
      });
      onMessageSent(res.message);
    } catch (err) {
      onMessageSendFailed(sendTargetId, tempId);
      if (activeTargetIdRef.current === sendTargetId) {
        setDraft((prev) => prev || content);
        if (imageSnapshot) setPendingImageDataUrl((prev) => prev || imageSnapshot);
        if (filesSnapshot.length > 0) setPendingFiles(filesSnapshot);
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

  async function handleTogglePin(messageId: string) {
    try {
      const res = await api.togglePinMessage(messageId);
      onMessageUpdated(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle pin.');
    }
  }

  async function handleVotePoll(messageId: string, optionId: string) {
    try {
      const res = await api.votePoll(messageId, optionId);
      onMessageUpdated(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record vote.');
    }
  }

  async function handleForward(dest: ForwardDestination) {
    if (!forwardSource) return;
    setForwarding(true);
    try {
      await api.forwardMessage(forwardSource.id, dest.targetType, dest.targetId);
      setForwardSource(null);
      setNotice(`Message forwarded to ${dest.label}.`);
      setTimeout(() => setNotice(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to forward message.');
    } finally {
      setForwarding(false);
    }
  }

  async function handleCreatePoll(e: FormEvent) {
    e.preventDefault();
    const cleanedOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanedOptions.length < 2) {
      setError('Provide a poll question and at least 2 options.');
      return;
    }
    setPollOpen(false);
    await submitMessage(undefined, {
      poll: {
        question: pollQuestion.trim(),
        options: cleanedOptions,
        multiSelect: pollMulti,
      },
    });
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollMulti(false);
  }

  async function openScheduledModal() {
    setScheduleOpen(true);
    setLoadingScheduled(true);
    try {
      const res = await api.getScheduledMessages();
      setScheduledList(res.scheduledMessages.filter((s) => s.status === 'scheduled'));
    } catch {
      // ignore
    } finally {
      setLoadingScheduled(false);
    }
  }

  async function handleScheduleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeTargetId || !draft.trim() || !scheduleAt) {
      setError('Write a message in the composer and choose a future delivery date/time.');
      return;
    }
    try {
      const iso = new Date(scheduleAt).toISOString();
      const res = await api.scheduleMessage({
        targetType: mode,
        targetId: activeTargetId,
        content: draft.trim(),
        deliverAt: iso,
      });
      setScheduledList((prev) => [res.scheduledMessage, ...prev]);
      setDraft('');
      setScheduleAt('');
      setNotice('Scheduled message queued.');
      setTimeout(() => setNotice(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule message.');
    }
  }

  async function handleCancelScheduled(id: string) {
    try {
      await api.cancelScheduledMessage(id);
      setScheduledList((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel scheduled message.');
    }
  }

  async function handleTranslate(msg: MessageRecord, lang: string) {
    setTranslateTargetId(null);
    setTranslatingId(msg.id);
    try {
      const res = await api.translateMessage(msg.content, lang);
      setTranslations((prev) => ({
        ...prev,
        [msg.id]: { lang: res.targetLanguage, text: res.translatedText },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingId(null);
    }
  }

  const pinnedMessages = messages.filter((m) => m.pinned);
  const bookmarkedIds = new Set(bookmarks.map((b) => b.messageId));
  const visibleMessages = searchQuery.trim()
    ? messages.filter((m) =>
        m.content.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : messages;

  const myLatestMessageId = [...messages]
    .reverse()
    .find((m) => m.authorId === currentUser.id && !m.id.startsWith('temp_'))?.id;

  return (
    <div
      className={`flex-1 flex flex-col min-w-0 relative ${chatSurface.className}`}
      style={chatSurface.style}
    >
      {/* Top Bar */}
      <header className="h-[52px] shrink-0 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-white/[0.06] bg-black/20 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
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
                <span className="truncate max-w-[140px] sm:max-w-none">{channel.name}</span>
              </div>
              {channel.description && (
                <span className="hidden md:inline-block text-xs text-zinc-400 truncate border-l border-white/10 pl-3">
                  {channel.description}
                </span>
              )}
            </>
          ) : mode === 'group_dm' && groupDm ? (
            <button
              type="button"
              onClick={onManageGroupDm}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6D5DF6] to-[#06B6D4] flex items-center justify-center text-white shrink-0">
                <Users className="w-3.5 h-3.5" />
              </div>
              <span className="font-display font-semibold text-sm text-white group-hover:underline truncate">
                {groupDm.name}
              </span>
              <span className="hidden sm:inline text-xs text-zinc-400 font-mono-tabular shrink-0">
                · {groupDm.participantIds.length} members
              </span>
            </button>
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
                frameId={dmPeer.equippedItems?.avatarFrameId}
                animatedDecorationId={dmPeer.equippedItems?.animatedDecorationId}
                catalogMap={catalogMap}
              />
              <NameText
                username={dmPeer.username}
                effect={dmPeer.nameEffect}
                nameColorId={dmPeer.equippedItems?.nameColorId}
                usernameEffectId={dmPeer.equippedItems?.usernameEffectId}
                catalogMap={catalogMap}
                className="font-display font-semibold text-sm group-hover:underline truncate"
              />
              <span className="hidden sm:inline text-xs text-zinc-400 shrink-0">
                · {dmPeer.customStatusEmoji ? `${dmPeer.customStatusEmoji} ` : ''}
                {dmPeer.customStatusText || STATUS_LABELS[dmPeer.effectiveStatus]}
              </span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(mode === 'dm' || mode === 'group_dm') && onStartCall && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('audio')}
                title="Start Voice Call"
                aria-label="Start Voice Call"
                className="p-2 rounded-lg text-zinc-400 hover:text-[#22D3EE] hover:bg-white/5 cursor-pointer"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('video')}
                title="Start Video Call"
                aria-label="Start Video Call"
                className="p-2 rounded-lg text-zinc-400 hover:text-[#22D3EE] hover:bg-white/5 cursor-pointer"
              >
                <Video className="w-4 h-4" />
              </button>
            </>
          )}

          {mode === 'group_dm' && onManageGroupDm && (
            <button
              type="button"
              onClick={onManageGroupDm}
              title="Manage Group Members"
              aria-label="Manage Group Members"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setPinsOpen((v) => !v);
              setBookmarksOpen(false);
            }}
            title="Pinned Messages"
            aria-label="Pinned Messages"
            className={`p-2 rounded-lg transition-colors cursor-pointer relative ${
              pinsOpen ? 'bg-[#2A2D35] text-white' : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Pin className="w-4 h-4" />
            {pinnedMessages.length > 0 && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#22D3EE]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setBookmarksOpen((v) => !v);
              setPinsOpen(false);
            }}
            title="Saved Bookmarks"
            aria-label="Saved Bookmarks"
            className={`hidden sm:inline-flex p-2 rounded-lg transition-colors cursor-pointer ${
              bookmarksOpen ? 'bg-[#2A2D35] text-white' : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Bookmark className="w-4 h-4" />
          </button>

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? 'Unmute conversation' : 'Mute conversation'}
              aria-label={isMuted ? 'Unmute conversation' : 'Mute conversation'}
              className="hidden sm:inline-flex p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              {isMuted ? <BellOff className="w-4 h-4 text-amber-400" /> : <Bell className="w-4 h-4" />}
            </button>
          )}

          {searchOpen ? (
            <div className="flex items-center gap-1 bg-[#111214] border border-white/10 rounded-lg px-2.5 py-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-24 sm:w-40 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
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

      {/* Pinned Drawer */}
      {pinsOpen && (
        <div className="border-b border-white/[0.06] bg-[#16171B] px-4 py-3 space-y-2 max-h-56 overflow-y-auto">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
            <span>Pinned Messages · {pinnedMessages.length}</span>
            <button type="button" onClick={() => setPinsOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {pinnedMessages.length === 0 ? (
            <p className="text-xs text-zinc-500">No pinned messages in this conversation yet.</p>
          ) : (
            pinnedMessages.map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => scrollToMessage(pm.id)}
                className="w-full text-left p-2.5 rounded-xl bg-[#212329] hover:bg-[#282B33] text-xs space-y-0.5 cursor-pointer"
              >
                <div className="font-semibold text-white">
                  {usersMap.get(pm.authorId)?.username || 'Member'}{' '}
                  <span className="font-mono-tabular text-[11px] text-zinc-500 font-normal">
                    · {formatFullDate(pm.createdAt)}
                  </span>
                </div>
                <div className="text-zinc-300 truncate">{pm.content || 'Attachment / Poll'}</div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Bookmarks Drawer */}
      {bookmarksOpen && (
        <div className="border-b border-white/[0.06] bg-[#16171B] px-4 py-3 space-y-2 max-h-56 overflow-y-auto">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
            <span>Saved Bookmarks · {bookmarks.length}</span>
            <button type="button" onClick={() => setBookmarksOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {bookmarks.length === 0 ? (
            <p className="text-xs text-zinc-500">Bookmark any important message from its action bar.</p>
          ) : (
            bookmarks.map((bk) => (
              <div key={bk.id} className="p-2.5 rounded-xl bg-[#212329] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-white">{bk.authorUsername}</div>
                  <div className="text-zinc-300 truncate">{bk.snippet}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void onToggleBookmark?.(bk.messageId)}
                  className="text-zinc-400 hover:text-rose-400 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-1">
        {notice && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-[#06B6D4]/15 border border-[#06B6D4]/30 text-xs text-cyan-200 flex items-center justify-between">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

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
              ) : mode === 'group_dm' ? (
                <Users className="w-6 h-6 text-[#22D3EE]" />
              ) : (
                <AtSign className="w-6 h-6" />
              )}
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              {mode === 'channel' && channel
                ? `Welcome to #${channel.name}`
                : mode === 'group_dm' && groupDm
                ? `${groupDm.name}`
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
                : mode === 'group_dm' && groupDm
                ? `Group space with ${groupDm.participantIds.length} members. Start chatting, sharing files, or launch a live group call.`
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
              !msg.forwardedFrom &&
              timeDiff < 5 * 60 * 1000;

            const isOwn = msg.authorId === currentUser.id;
            const isEditing = editingId === msg.id;
            const isPending = msg.id.startsWith('temp_');
            const isBookmarked = bookmarkedIds.has(msg.id);
            const stickerMeta = msg.stickerUrl
              ? CUSTOM_STICKERS.find((s) => s.id === msg.stickerUrl)
              : undefined;
            const customStickerObj =
              msg.stickerUrl && !stickerMeta
                ? customStickers.find((cs) => cs.imageUrl === msg.stickerUrl || cs.id === msg.stickerUrl)
                : undefined;
            const isUploadedStickerUrl = Boolean(
              msg.stickerUrl &&
                !stickerMeta &&
                (msg.stickerUrl.startsWith('/uploads/') ||
                  msg.stickerUrl.startsWith('http') ||
                  msg.stickerUrl.startsWith('data:') ||
                  customStickerObj)
            );
            const authorStories = stories.filter((s) => s.userId === msg.authorId);
            const authorHasUnviewed = authorStories.some((s) => !s.hasViewed);
            const translated = translations[msg.id];
            const readers = (msg.seenBy || []).filter((r) => r.userId !== currentUser.id);

            return (
              <div
                key={msg.id}
                id={`msg-${msg.id}`}
                className={`group relative rounded-xl px-2.5 -mx-2.5 py-1 transition-colors hover:bg-white/[0.025] ${
                  grouped ? 'mt-0.5' : 'mt-3.5 pt-1.5'
                } ${highlightedId === msg.id ? 'bg-[#6D5DF6]/15 ring-1 ring-[#6D5DF6]/40' : ''} ${
                  msg.pinned ? 'border-l-2 border-[#22D3EE] pl-3' : ''
                } ${isPending ? 'opacity-70' : ''}`}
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
                    {forwardDestinations.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setForwardSource(msg)}
                        title="Forward Message"
                        aria-label="Forward Message"
                        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <Forward className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(msg.id)}
                      title={msg.pinned ? 'Unpin' : 'Pin Message'}
                      aria-label={msg.pinned ? 'Unpin Message' : 'Pin Message'}
                      className={`p-1.5 rounded-md hover:bg-white/10 cursor-pointer ${
                        msg.pinned ? 'text-[#22D3EE]' : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    {onToggleBookmark && (
                      <button
                        type="button"
                        onClick={() => void onToggleBookmark(msg.id)}
                        title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Message'}
                        aria-label={isBookmarked ? 'Remove Bookmark' : 'Bookmark Message'}
                        className={`p-1.5 rounded-md hover:bg-white/10 cursor-pointer ${
                          isBookmarked ? 'text-[#6D5DF6]' : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {msg.content && (
                      <button
                        type="button"
                        onClick={() =>
                          setTranslateTargetId(translateTargetId === msg.id ? null : msg.id)
                        }
                        title="Translate Message"
                        aria-label="Translate Message"
                        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <Languages className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!isOwn && onReportMessage && (
                      <button
                        type="button"
                        onClick={() => onReportMessage(msg)}
                        title="Report Message"
                        aria-label="Report Message"
                        className="p-1.5 rounded-md text-zinc-300 hover:text-amber-400 hover:bg-white/10 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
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
                  <div className="absolute right-2 top-5 z-20 p-2 rounded-xl bg-[#18191D] border border-white/15 shadow-xl flex flex-wrap gap-1 w-60">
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

                {/* Translate Language Popover */}
                {translateTargetId === msg.id && (
                  <div className="absolute right-2 top-5 z-20 p-1.5 rounded-xl bg-[#18191D] border border-white/15 shadow-xl w-44 space-y-0.5">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Translate to
                    </div>
                    {TRANSLATE_LANGS.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => void handleTranslate(msg, lang)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                )}

                {/* Forwarded Tag */}
                {msg.forwardedFrom && (
                  <div className="flex items-center gap-1.5 ml-11 mb-1 text-[11px] text-zinc-400 italic">
                    <Forward className="w-3 h-3 text-[#22D3EE]" />
                    <span>
                      Forwarded from @{msg.forwardedFrom.originalAuthorUsername}
                    </span>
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
                      {msg.replyTo.content || (msg.replyTo.hasImage ? 'Shared an attachment' : '')}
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
                        frameId={author?.equippedItems?.avatarFrameId}
                        animatedDecorationId={author?.equippedItems?.animatedDecorationId}
                        catalogMap={catalogMap}
                        hasStory={authorStories.length > 0}
                        hasUnviewedStory={authorHasUnviewed}
                        onStoryClick={
                          authorStories.length > 0 && onOpenStory
                            ? () => onOpenStory(msg.authorId)
                            : undefined
                        }
                      />
                    </button>
                  )}

                  <div className="flex-1 min-w-0">
                    {!grouped && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => author && onSelectUser(author)}
                          className="font-display font-semibold text-sm hover:underline cursor-pointer"
                        >
                          <NameText
                            username={authorName}
                            effect={author?.nameEffect}
                            nameColorId={author?.equippedItems?.nameColorId}
                            usernameEffectId={author?.equippedItems?.usernameEffectId}
                            catalogMap={catalogMap}
                          />
                        </button>
                        <RankBadges rankIds={author?.rankIds} ranks={ranks} maxCount={2} />
                        {(author?.equippedItems?.badgeIds || []).slice(0, 2).map((bid) => (
                          <DecorationBadgeChip key={bid} badgeId={bid} catalogMap={catalogMap} size="xs" />
                        ))}
                        {author?.nitroTier && author.nitroTier !== 'none' && (
                          <span className="text-[10px] font-semibold text-[#22D3EE]">NITRO</span>
                        )}
                        {msg.pinned && (
                          <span className="text-[10px] text-[#22D3EE]">· Pinned</span>
                        )}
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
                          {renderMessageText(msg.content, customEmojis)}
                          {msg.editedAt && (
                            <span className="ml-1.5 text-[11px] text-zinc-500">(edited)</span>
                          )}
                        </p>
                      )
                    )}

                    {/* Translation Result */}
                    {translatingId === msg.id && (
                      <div className="mt-1 text-xs text-zinc-400 flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Translating...</span>
                      </div>
                    )}
                    {translated && (
                      <div className="mt-1.5 px-3 py-2 rounded-xl bg-[#141519] border border-[#22D3EE]/30 text-xs text-zinc-200 space-y-0.5">
                        <div className="text-[10px] font-semibold text-[#22D3EE]">
                          Translated to {translated.lang}
                        </div>
                        <p>{translated.text}</p>
                      </div>
                    )}

                    {/* Sticker */}
                    {stickerMeta ? (
                      <div
                        className={`mt-2 inline-flex flex-col justify-center px-5 py-3.5 rounded-2xl bg-gradient-to-br ${stickerMeta.gradient} text-white shadow-lg border border-white/15`}
                      >
                        <span className="font-display font-extrabold text-xl tracking-tight">
                          {stickerMeta.label}
                        </span>
                        <span className="text-[10px] uppercase tracking-widest opacity-85">
                          {stickerMeta.subtitle}
                        </span>
                      </div>
                    ) : isUploadedStickerUrl && msg.stickerUrl ? (
                      <div className="mt-2">
                        <img
                          src={resolveApiUrl(customStickerObj?.imageUrl || msg.stickerUrl)}
                          alt={customStickerObj?.name || 'Custom sticker'}
                          referrerPolicy="no-referrer"
                          className="w-28 h-28 object-contain rounded-xl bg-[#141519]/60 p-1.5 border border-white/10"
                        />
                      </div>
                    ) : null}

                    {/* Image Attachment */}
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

                    {/* Audio & File Attachments */}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-2 space-y-2 max-w-sm">
                        {msg.attachments.map((att) => {
                          const resolvedUrl = att.url.startsWith('/uploads/')
                            ? resolveApiUrl(att.url)
                            : att.url;
                          if (att.kind === 'audio') {
                            return (
                              <div
                                key={att.id}
                                className="p-2.5 rounded-xl bg-[#141519] border border-white/10 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                                  <span className="flex items-center gap-1.5 text-zinc-200 font-medium">
                                    <Mic className="w-3.5 h-3.5 text-[#22D3EE]" />
                                    Voice Message
                                  </span>
                                  {att.durationSec ? (
                                    <span className="font-mono-tabular">{att.durationSec}s</span>
                                  ) : null}
                                </div>
                                <audio controls preload="metadata" src={resolvedUrl} className="w-full h-8" />
                              </div>
                            );
                          }
                          return (
                            <a
                              key={att.id}
                              href={resolvedUrl}
                              download={att.name}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#141519] border border-white/10 hover:border-[#6D5DF6]/50 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileText className="w-5 h-5 text-[#3B82F6] shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-white truncate">
                                    {att.name}
                                  </div>
                                  <div className="text-[11px] font-mono-tabular text-zinc-500">
                                    {formatBytes(att.sizeBytes)}
                                  </div>
                                </div>
                              </div>
                              <Download className="w-4 h-4 text-zinc-400 shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    )}

                    {/* Poll Card */}
                    {msg.poll && (() => {
                      const totalVotes = msg.poll.options.reduce((s, o) => s + o.voterIds.length, 0);
                      return (
                        <div className="mt-2 max-w-md rounded-2xl bg-[#141519] border border-white/10 p-4 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs text-[#22D3EE] font-semibold">
                            <BarChart2 className="w-3.5 h-3.5" />
                            <span>
                              Poll {msg.poll.multiSelect ? '· Multi-select' : '· Single choice'}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-white">{msg.poll.question}</div>
                          <div className="space-y-1.5">
                            {msg.poll.options.map((opt) => {
                              const voted = opt.voterIds.includes(currentUser.id);
                              const pct =
                                totalVotes > 0 ? Math.round((opt.voterIds.length / totalVotes) * 100) : 0;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => void handleVotePoll(msg.id, opt.id)}
                                  className={`w-full relative overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                                    voted
                                      ? 'border-[#6D5DF6] bg-[#6D5DF6]/15 text-white'
                                      : 'border-white/10 bg-[#1B1C21] text-zinc-200 hover:border-white/25'
                                  }`}
                                >
                                  <div
                                    className="absolute inset-y-0 left-0 bg-[#6D5DF6]/20 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                  <div className="relative flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-1.5 font-medium">
                                      {voted && <Check className="w-3.5 h-3.5 text-[#22D3EE]" />}
                                      {opt.text}
                                    </span>
                                    <span className="font-mono-tabular text-zinc-400">
                                      {opt.voterIds.length} ({pct}%)
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-zinc-500">
                            {totalVotes} total votes
                          </div>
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

                    {/* Read Receipt on own latest message */}
                    {isOwn && msg.id === myLatestMessageId && readers.length > 0 && (
                      <div className="mt-1 text-[10px] text-zinc-500">
                        Seen by{' '}
                        {readers
                          .slice(0, 3)
                          .map((r) => usersMap.get(r.userId)?.username || 'Member')
                          .join(', ')}
                        {readers.length > 3 ? ` +${readers.length - 3}` : ''}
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

      {/* Live Typing Banner */}
      {typingUsernames.length > 0 && (
        <div className="px-4 sm:px-6 pb-1 text-xs text-zinc-400">
          <span className="font-medium text-[#22D3EE]">
            {typingUsernames.slice(0, 3).join(', ')}
          </span>{' '}
          {typingUsernames.length === 1 ? 'is typing...' : 'are typing...'}
        </div>
      )}

      {/* Composer */}
      <div className="shrink-0 px-3 sm:px-6 pb-3 sm:pb-4 pt-1">
        {error && (
          <div className="mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {needsRulesAcceptance && server ? (
          <div className="p-4 rounded-2xl bg-[#18191D] border border-[#6D5DF6]/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-display font-bold text-white">
                Read & Accept Server Rules to Chat in {server.name}
              </div>
              <Lock className="w-4 h-4 text-[#22D3EE] shrink-0" />
            </div>
            {server.rules && server.rules.length > 0 ? (
              <ul className="space-y-1 text-xs text-zinc-300 list-disc pl-4 max-h-28 overflow-y-auto">
                {server.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-zinc-400">
                Be respectful, follow community standards, and keep discussions constructive.
              </p>
            )}
            <button
              type="button"
              disabled={acceptingRules}
              onClick={() => void handleAcceptServerRulesClick()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {acceptingRules ? 'Verifying...' : 'Accept Rules & Unlock Chat'}
            </button>
          </div>
        ) : isRestrictedChannel ? (
          <div className="px-4 py-3 rounded-xl bg-[#212329] border border-white/[0.06] text-xs text-zinc-400 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#6D5DF6] shrink-0" />
            <span>
              {serverReadOnly
                ? `This server is currently ${server?.status}. Messaging is disabled.`
                : `You do not have permission to send messages in #${channel?.name}.`}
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

            {(pendingImageDataUrl || pendingFiles.length > 0) && (
              <div className="p-3 border-b border-white/[0.06] flex flex-wrap items-start gap-3">
                {pendingImageDataUrl && (
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-white/15 bg-[#111214]">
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
                )}
                {pendingFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="relative px-3 py-2 rounded-xl border border-white/15 bg-[#111214] text-xs flex items-center gap-2"
                  >
                    {f.kind === 'audio' ? (
                      <Mic className="w-4 h-4 text-[#22D3EE]" />
                    ) : (
                      <FileText className="w-4 h-4 text-[#3B82F6]" />
                    )}
                    <div className="max-w-[140px] truncate text-zinc-200">{f.name}</div>
                    <button
                      type="button"
                      onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-zinc-400 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-end gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 relative">
              <label
                title={`Attach Image (up to ${maxUploadMb} MB)`}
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

              <label
                title={`Attach File (PDF, TXT, ZIP, JSON up to ${maxUploadMb} MB)`}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <Paperclip className="w-5 h-5" />
                <input
                  type="file"
                  accept=".pdf,.txt,.csv,.json,.zip,.mp3,.wav,.webm"
                  onChange={handleAnyFilePick}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => void toggleVoiceRecording()}
                title={recording ? 'Stop Recording' : 'Record Voice Note'}
                aria-label="Record Voice Note"
                className={`p-2 rounded-xl shrink-0 cursor-pointer transition-colors ${
                  recording
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-400 hover:text-[#22D3EE] hover:bg-white/5'
                }`}
              >
                {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
              </button>

              {recording ? (
                <div className="flex-1 py-2 text-xs font-mono-tabular text-rose-300 flex items-center gap-2">
                  <span>Recording voice note… {recordSeconds}s</span>
                </div>
              ) : (
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  onPaste={handlePaste}
                  placeholder={
                    mode === 'channel' && channel
                      ? `Message #${channel.name}`
                      : mode === 'group_dm' && groupDm
                      ? `Message ${groupDm.name}`
                      : dmPeer
                      ? `Message @${dmPeer.username}`
                      : 'Write a message...'
                  }
                  className="flex-1 bg-transparent py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none resize-none max-h-36 min-w-0"
                />
              )}

              <button
                type="button"
                onClick={() => setPollOpen(true)}
                title="Create Poll"
                aria-label="Create Poll"
                className="hidden sm:inline-flex p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <BarChart2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void openScheduledModal()}
                title="Schedule Message"
                aria-label="Schedule Message"
                className="hidden sm:inline-flex p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <CalendarClock className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setComposerPickerTab((t) => (t === 'sticker' ? 'none' : 'sticker'))
                }
                aria-label="Send sticker"
                title="Send Sticker"
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <Sticker className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setComposerPickerTab((t) => (t === 'emoji' ? 'none' : 'emoji'))
                }
                aria-label="Insert emoji"
                title="Insert Emoji"
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
              >
                <SmilePlus className="w-5 h-5" />
              </button>

              {composerPickerTab === 'emoji' && (
                <div className="absolute right-8 bottom-14 z-20 p-3 rounded-xl bg-[#18191D] border border-white/15 shadow-xl w-72 space-y-2.5">
                  <div className="flex flex-wrap gap-1">
                    {EMOJI_PALETTE.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          handleDraftChange(`${draft}${emoji}`);
                          setComposerPickerTab('none');
                          inputRef.current?.focus();
                        }}
                        className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-base cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  {customEmojis.length > 0 && (
                    <div className="pt-2 border-t border-white/[0.08]">
                      <div className="text-[10px] font-semibold text-zinc-400 mb-1.5">
                        Custom Emojis
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {customEmojis.map((ce) => (
                          <button
                            key={ce.id}
                            type="button"
                            title={`:${ce.name}:`}
                            onClick={() => {
                              handleDraftChange(`${draft} :${ce.name}: `.trimStart());
                              setComposerPickerTab('none');
                              inputRef.current?.focus();
                            }}
                            className="w-8 h-8 rounded-lg hover:bg-white/10 p-1 flex items-center justify-center cursor-pointer"
                          >
                            <img
                              src={resolveApiUrl(ce.imageUrl)}
                              alt={ce.name}
                              className="w-full h-full object-contain"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="pt-2 border-t border-white/[0.08] flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customAssetName}
                      onChange={(e) => setCustomAssetName(e.target.value)}
                      placeholder="Emoji name"
                      maxLength={24}
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#111214] border border-white/10 text-[11px] text-white"
                    />
                    <label className="px-2.5 py-1 rounded-lg bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-[11px] font-medium cursor-pointer whitespace-nowrap">
                      {uploadingAsset ? '...' : 'Upload'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={uploadingAsset}
                        onChange={(e) => void handleUploadCustomAsset('emoji', e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              )}

              {composerPickerTab === 'sticker' && (
                <div className="absolute right-8 bottom-14 z-20 p-3 rounded-xl bg-[#18191D] border border-white/15 shadow-xl w-80 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                    {CUSTOM_STICKERS.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => void submitMessage(undefined, { stickerUrl: stk.id })}
                        className={`p-2.5 rounded-xl bg-gradient-to-br ${stk.gradient} text-left text-white hover:opacity-95 cursor-pointer`}
                      >
                        <div className="font-display font-extrabold text-sm">{stk.label}</div>
                        <div className="text-[10px] opacity-85">{stk.subtitle}</div>
                      </button>
                    ))}
                    {customStickers.map((cs) => (
                      <button
                        key={cs.id}
                        type="button"
                        onClick={() => void submitMessage(undefined, { stickerUrl: cs.imageUrl })}
                        className="p-2 rounded-xl bg-[#111214] border border-white/10 hover:border-[#22D3EE]/50 flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <img
                          src={resolveApiUrl(cs.imageUrl)}
                          alt={cs.name}
                          className="w-16 h-16 object-contain"
                        />
                        <span className="text-[10px] text-zinc-300 truncate max-w-full">
                          {cs.name}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-white/[0.08] flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customAssetName}
                      onChange={(e) => setCustomAssetName(e.target.value)}
                      placeholder="Sticker name"
                      maxLength={24}
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#111214] border border-white/10 text-[11px] text-white"
                    />
                    <label className="px-2.5 py-1 rounded-lg bg-[#06B6D4] hover:brightness-110 text-white text-[11px] font-medium cursor-pointer whitespace-nowrap">
                      {uploadingAsset ? '...' : 'Upload'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={uploadingAsset}
                        onChange={(e) => void handleUploadCustomAsset('sticker', e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  sending || (!draft.trim() && !pendingImageDataUrl && pendingFiles.length === 0)
                }
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white disabled:opacity-40 cursor-pointer shrink-0 transition-opacity"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Forward Message Modal */}
      {forwardSource && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-white">Forward Message</h4>
              <button type="button" onClick={() => setForwardSource(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400 bg-[#111214] p-3 rounded-xl truncate">
              {forwardSource.content || 'Attachment'}
            </p>
            <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.05] border border-white/[0.06] rounded-xl bg-[#111214]">
              {forwardDestinations.map((dest) => (
                <button
                  key={`${dest.targetType}:${dest.targetId}`}
                  type="button"
                  disabled={forwarding}
                  onClick={() => void handleForward(dest)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs text-zinc-200 hover:bg-white/5 cursor-pointer"
                >
                  <span className="truncate">{dest.label}</span>
                  <span className="text-[#22D3EE] font-medium">Send</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Poll Modal */}
      {pollOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePoll}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-white">Create Poll</h4>
              <button type="button" onClick={() => setPollOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={140}
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask your community..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
            />
            <div className="space-y-2">
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={80}
                  value={opt}
                  onChange={(e) =>
                    setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white focus:outline-none focus:border-[#6D5DF6]"
                />
              ))}
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="text-xs text-[#22D3EE] hover:underline cursor-pointer"
                >
                  + Add option
                </button>
              )}
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pollMulti}
                onChange={(e) => setPollMulti(e.target.checked)}
                className="accent-[#6D5DF6]"
              />
              Allow multiple choices
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPollOpen(false)} className="px-4 py-2 text-xs text-zinc-400 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-medium cursor-pointer">
                Post Poll
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Scheduled Messages Modal */}
      {scheduleOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-white">Scheduled Messages</h4>
              <button type="button" onClick={() => setScheduleOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleScheduleSubmit} className="space-y-3">
              <div className="text-xs text-zinc-400">
                Message text from composer:{' '}
                <strong className="text-white">{draft.trim() || '(type in composer first)'}</strong>
              </div>
              <input
                type="datetime-local"
                required
                value={scheduleAt}
                onChange={(e) => setScheduleAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
              <button
                type="submit"
                disabled={!draft.trim() || !scheduleAt}
                className="w-full py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                Schedule Delivery
              </button>
            </form>
            <div className="space-y-2 max-h-44 overflow-y-auto border-t border-white/[0.06] pt-3">
              <div className="text-xs font-semibold text-zinc-300">Queued</div>
              {loadingScheduled ? (
                <div className="text-xs text-zinc-500">Loading...</div>
              ) : scheduledList.length === 0 ? (
                <div className="text-xs text-zinc-500">No scheduled messages queued.</div>
              ) : (
                scheduledList.map((s) => (
                  <div key={s.id} className="p-2.5 rounded-xl bg-[#111214] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-white truncate">{s.content}</div>
                      <div className="text-[10px] font-mono-tabular text-zinc-400">
                        {formatFullDate(s.deliverAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCancelScheduled(s.id)}
                      className="text-rose-400 hover:underline shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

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
