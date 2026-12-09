import { useEffect, useState, type FormEvent } from 'react';
import { Bot, Loader2, Send, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';

interface NexoraAiDrawerProps {
  serverName?: string;
  channelName?: string;
  onClose: () => void;
}

export function NexoraAiDrawer({ serverName, channelName, onClose }: NexoraAiDrawerProps) {
  const [status, setStatus] = useState<{ available: boolean; model: string | null } | null>(null);
  const [task, setTask] = useState<'chat' | 'server_setup' | 'rules_faq' | 'support_help'>('chat');
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getAiStatus()
      .then((s) => setStatus(s))
      .catch(() => setStatus({ available: false, model: null }));
  }, []);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned || loading) return;
    setError(null);
    setHistory((prev) => [...prev, { role: 'user', text: cleaned }]);
    setPrompt('');
    setLoading(true);
    try {
      const res = await api.askAiAssistant({
        task,
        prompt: cleaned,
        serverName,
        channelName,
      });
      setHistory((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NEXORA AI is currently unavailable.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
      <div className="w-full max-w-md bg-[#16171B] border-l border-white/10 h-full flex flex-col shadow-2xl">
        <header className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#22D3EE]" />
            <div>
              <h3 className="font-display font-bold text-sm text-white">NEXORA AI Assistant</h3>
              <p className="text-[11px] text-zinc-400">
                {status?.available
                  ? `Ready (${status.model})`
                  : status === null
                  ? 'Checking status...'
                  : 'Disabled (GEMINI_API_KEY not configured)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="p-2 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'chat', label: 'General' },
            { id: 'server_setup', label: 'Server Setup' },
            { id: 'rules_faq', label: 'Rules & FAQ' },
            { id: 'support_help', label: 'Support Helper' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTask(m.id as typeof task)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                task === m.id ? 'bg-[#6D5DF6] text-white' : 'bg-[#212329] text-zinc-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {status && !status.available && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 space-y-1">
              <div className="font-semibold">AI Assistant Disabled</div>
              <p className="text-zinc-300">
                Server secret <code className="text-white">GEMINI_API_KEY</code> is not configured on this deployment. Add it in server secrets to enable live AI guidance.
              </p>
            </div>
          )}

          {history.length === 0 && status?.available && (
            <div className="p-4 rounded-xl bg-[#111214] border border-white/[0.06] text-xs text-zinc-300 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#22D3EE]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>How can I help?</span>
              </div>
              <p className="text-zinc-400">
                Ask for channel & role structures, server rules templates, or troubleshooting help.
              </p>
            </div>
          )}

          {history.map((h, i) => (
            <div
              key={i}
              className={`p-3 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                h.role === 'user'
                  ? 'bg-[#6D5DF6]/20 border border-[#6D5DF6]/35 text-white ml-6'
                  : 'bg-[#111214] border border-white/[0.08] text-zinc-200 mr-4'
              }`}
            >
              {h.text}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE]" />
              <span>Thinking...</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleAsk} className="p-3 border-t border-white/[0.06] flex gap-2">
          <input
            type="text"
            disabled={!status?.available || loading}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              status?.available ? 'Ask NEXORA AI...' : 'GEMINI_API_KEY required'
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!status?.available || loading || !prompt.trim()}
            className="px-3.5 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
