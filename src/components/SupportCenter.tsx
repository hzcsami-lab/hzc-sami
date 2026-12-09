import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  LifeBuoy,
  Loader2,
  Menu,
  Paperclip,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { api, readFileAsDataUrl, resolveApiUrl } from '../lib/api';
import type { PublicUser, SupportTicketRecord } from '../types';

const FAQ_ITEMS = [
  {
    q: 'How does Bangladesh bKash checkout work?',
    a: 'Use Send Money in the bKash app to 01320355950 for the exact BDT amount shown, then submit your Sender Number and TrxID in NEXORA Store. Never share your PIN or OTP. An Admin/Owner approves the payment before unlocking your item.',
  },
  {
    q: 'Why can’t I hear or connect on a WebRTC call behind a strict firewall?',
    a: 'NEXORA uses peer-to-peer WebRTC STUN by default. If participants are behind strict symmetric NATs, the server operator can configure TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL in environment secrets.',
  },
  {
    q: 'How do I enable Two-Factor Authentication (2FA)?',
    a: 'Open Profile & Settings → Security & 2FA tab to scan/copy your TOTP secret, verify a 6-digit code, and save your backup recovery codes.',
  },
  {
    q: 'How do I boost a server to unlock banners and priority audio?',
    a: 'Claim or purchase Server Boost credits in the Store, open any server, open NEXORA Studio → Appearance & Boost, and click Boost Server.',
  },
];

interface SupportCenterProps {
  currentUser: PublicUser;
  onOpenMobileNav: () => void;
}

export function SupportCenter({ currentUser, onOpenMobileNav }: SupportCenterProps) {
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const [searchFaq, setSearchFaq] = useState('');

  // Create Ticket modal
  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicketRecord['category']>('General');
  const [priority, setPriority] = useState<SupportTicketRecord['priority']>('normal');
  const [message, setMessage] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reply
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSupportTickets();
      setTickets(res.tickets);
      if (!selectedId && res.tickets.length > 0) setSelectedId(res.tickets[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function handlePickAttachment(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 5);
      setAttachmentDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Attachment error.');
    }
  }

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      let attachmentUrl: string | null = null;
      if (attachmentDataUrl) {
        const up = await api.uploadImage(attachmentDataUrl, 'support');
        attachmentUrl = up.url;
      }
      const res = await api.createSupportTicket({
        subject: subject.trim(),
        category,
        priority,
        message: message.trim(),
        attachmentUrl,
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSelectedId(res.ticket.id);
      setCreateOpen(false);
      setSubject('');
      setMessage('');
      setAttachmentDataUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReply(e: FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    setReplying(true);
    setError(null);
    try {
      const res = await api.replySupportTicket(selectedId, { content: replyText.trim() });
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setReplyText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setReplying(false);
    }
  }

  async function handleStatusChange(ticketId: string, status: SupportTicketRecord['status']) {
    try {
      const res = await api.updateSupportTicketStatus(ticketId, status);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket status.');
    }
  }

  const selected = tickets.find((t) => t.id === selectedId) || null;
  const filteredFaq = FAQ_ITEMS.filter(
    (item) =>
      !searchFaq.trim() ||
      item.q.toLowerCase().includes(searchFaq.toLowerCase()) ||
      item.a.toLowerCase().includes(searchFaq.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      <header className="h-[52px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <LifeBuoy className="w-4 h-4 text-[#22D3EE]" />
          <h1 className="font-display font-bold text-sm text-white">
            Support & Help Center
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Ticket</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* FAQ Section */}
          <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#6D5DF6]" />
                <h2 className="font-display font-bold text-sm text-white">
                  Frequently Asked Questions
                </h2>
              </div>
              <input
                type="text"
                value={searchFaq}
                onChange={(e) => setSearchFaq(e.target.value)}
                placeholder="Search help articles..."
                className="px-3 py-1.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white sm:w-64"
              />
            </div>
            <div className="divide-y divide-white/[0.06]">
              {filteredFaq.map((item, idx) => {
                const open = faqOpen === idx;
                return (
                  <div key={item.q} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => setFaqOpen(open ? null : idx)}
                      className="w-full flex items-center justify-between text-left text-xs font-semibold text-white py-1 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      {open ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                    </button>
                    {open && <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Private Support Tickets Workspace */}
          <div className="grid lg:grid-cols-[320px_1fr] gap-4 min-h-[380px]">
            <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-white/[0.06] text-xs font-semibold text-zinc-300">
                Your Private Tickets · {tickets.length}
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
                {loading ? (
                  <div className="p-6 text-xs text-zinc-400 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500 text-center">
                    No support tickets yet. Click “New Ticket” if you need assistance.
                  </div>
                ) : (
                  tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={`w-full p-3.5 text-left hover:bg-white/[0.03] transition-colors cursor-pointer ${
                        selectedId === t.id ? 'bg-[#6D5DF6]/15 border-l-2 border-[#6D5DF6]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                        <span className="text-[#22D3EE]">{t.ticketNumber}</span>
                        <span
                          className={
                            t.status === 'RESOLVED' || t.status === 'CLOSED'
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }
                        >
                          {t.status}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-white truncate mt-1">
                        {t.subject}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {t.category} · {t.priority}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] flex flex-col overflow-hidden">
              {selected ? (
                <>
                  <div className="px-5 py-3.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">
                        {selected.subject}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-zinc-400">
                        {selected.ticketNumber} · {selected.category} · {selected.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {selected.status !== 'CLOSED' ? (
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(selected.id, 'CLOSED')}
                          className="px-3 py-1 rounded-lg bg-[#212329] hover:bg-[#2A2D35] text-xs text-zinc-200 cursor-pointer"
                        >
                          Close Ticket
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(selected.id, 'OPEN')}
                          className="px-3 py-1 rounded-lg bg-[#6D5DF6] text-xs text-white cursor-pointer"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[340px]">
                    {selected.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3.5 rounded-xl text-xs space-y-1 ${
                          m.isStaff
                            ? 'bg-[#6D5DF6]/15 border border-[#6D5DF6]/35'
                            : 'bg-[#111214] border border-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">
                            {m.authorUsername} {m.isStaff ? '· NEXORA Staff' : ''}
                          </span>
                          <span className="text-[10px] font-mono-tabular text-zinc-500">
                            {new Date(m.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-zinc-200 whitespace-pre-wrap leading-relaxed">{m.content}</p>
                        {m.attachmentUrl && (
                          <img
                            src={m.attachmentUrl.startsWith('/uploads/') ? resolveApiUrl(m.attachmentUrl) : m.attachmentUrl}
                            alt="Ticket attachment"
                            className="mt-2 max-h-48 rounded-lg border border-white/10"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  {selected.status !== 'CLOSED' && (
                    <form onSubmit={handleReply} className="p-3 border-t border-white/[0.06] flex gap-2">
                      <input
                        type="text"
                        required
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={
                          currentUser.isVerifiedOwner
                            ? 'Reply as NEXORA Staff...'
                            : 'Write a reply to support...'
                        }
                        className="flex-1 px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={replying}
                        className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-zinc-500 space-y-2">
                  <CheckCircle2 className="w-6 h-6 text-zinc-600" />
                  <p>Select a ticket on the left or create a new private support ticket.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Create Ticket Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTicket}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white">Create Support Ticket</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-zinc-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicketRecord['category'])}
                className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                <option value="General">General</option>
                <option value="Payment">bKash Payment</option>
                <option value="Nitro">Nitro</option>
                <option value="Server Boost">Server Boost</option>
                <option value="Account">Account & 2FA</option>
                <option value="Technical">Technical Bug</option>
              </select>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as SupportTicketRecord['priority'])}
                className="px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              >
                <option value="low">Low Priority</option>
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <input
              type="text"
              required
              maxLength={100}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ticket subject"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
            />
            <textarea
              rows={4}
              required
              maxLength={1500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the issue clearly..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white resize-none"
            />
            <div className="flex items-center justify-between">
              <label className="text-xs text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer">
                <Paperclip className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>{attachmentDataUrl ? 'Screenshot attached' : 'Attach Screenshot'}</span>
                <input type="file" accept="image/*" onChange={handlePickAttachment} className="sr-only" />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Creating...' : 'Submit Ticket'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
