import { useEffect, useState } from 'react';
import { BookOpen, GraduationCap, Languages, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { EduAiThreadRecord } from '../types';

const SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English Grammar & Writing',
  'Bangla Literature & Grammar',
  'Computer Science & Coding',
  'History & General Knowledge',
];

const LEVELS = ['School (Class 6-10)', 'College (HSC / A-Level)', 'University / Honours', 'Job & Admission Prep'];

export function EduAiView() {
  const [threads, setThreads] = useState<EduAiThreadRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [level, setLevel] = useState(LEVELS[0]);
  const [language, setLanguage] = useState<'en' | 'bn'>('en');
  const [mode, setMode] = useState<'explain' | 'steps' | 'quiz'>('explain');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadThreads() {
    setLoading(true);
    try {
      const res = await api.getEduAiThreads();
      setThreads(res.threads);
      if (res.threads.length > 0 && !activeId) {
        setActiveId(res.threads[0].id);
        setSubject(res.threads[0].subject);
        setLevel(res.threads[0].level);
        setLanguage(res.threads[0].language);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load study sessions.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadThreads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeThread = threads.find((t) => t.id === activeId) || null;

  async function handleNewSession() {
    setError(null);
    try {
      const res = await api.createEduAiThread({ subject, level, language });
      setThreads((prev) => [res.thread, ...prev]);
      setActiveId(res.thread.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create study session.');
    }
  }

  async function handleDeleteSession(id: string) {
    try {
      await api.deleteEduAiThread(id);
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeId === id) setActiveId(null);
    } catch {
      // ignore
    }
  }

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || asking) return;
    setAsking(true);
    setError(null);
    try {
      let targetThreadId = activeThread?.id;
      if (!targetThreadId) {
        const created = await api.createEduAiThread({ subject, level, language });
        setThreads((prev) => [created.thread, ...prev]);
        setActiveId(created.thread.id);
        targetThreadId = created.thread.id;
      }
      const res = await api.askEduAi(targetThreadId, {
        prompt: prompt.trim(),
        mode,
        subject,
        level,
        language,
      });
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Study AI request failed.');
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col lg:flex-row bg-[#16171B] overflow-hidden">
      {/* Study Sessions Sidebar */}
      <aside className="w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-white/[0.06] bg-[#131418] p-3 flex flex-col gap-3 max-h-56 lg:max-h-none overflow-y-auto shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#22D3EE]">
            <GraduationCap className="w-4 h-4" />
            <span>Study Sessions</span>
          </div>
          <button
            type="button"
            onClick={() => void handleNewSession()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="space-y-1.5">
          {loading ? (
            <div className="text-xs text-zinc-500 p-2">Loading sessions...</div>
          ) : threads.length === 0 ? (
            <div className="text-xs text-zinc-500 p-2">Ask a question below to start your first study notebook.</div>
          ) : (
            threads.map((t) => (
              <div
                key={t.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs cursor-pointer transition-colors ${
                  t.id === activeId
                    ? 'bg-[#6D5DF6]/20 text-white border border-[#6D5DF6]/40'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
                onClick={() => {
                  setActiveId(t.id);
                  setSubject(t.subject);
                  setLevel(t.level);
                  setLanguage(t.language);
                }}
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{t.title}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {t.subject} · {t.language === 'bn' ? 'বাংলা' : 'EN'}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Delete session"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    void handleDeleteSession(t.id);
                  }}
                  className="opacity-60 group-hover:opacity-100 p-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Tutor Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="p-4 border-b border-white/[0.06] bg-[#18191E] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#22D3EE]" />
                <span>NEXORA Educational AI Tutor</span>
              </h2>
              <p className="text-xs text-zinc-400">
                Strictly academic & educational assistance (Math, Science, Coding, Bangla, English, Exam Prep). Off-topic queries are declined.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#111216] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  language === 'en' ? 'bg-[#6D5DF6] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>English</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  language === 'bn' ? 'bg-[#6D5DF6] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#111216] border border-white/10 text-xs text-white focus:outline-none focus:border-[#22D3EE]"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#111216] border border-white/10 text-xs text-white focus:outline-none focus:border-[#22D3EE]"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-[#111216] p-1 rounded-xl border border-white/10">
              {(
                [
                  { id: 'explain', label: 'Concept Explain' },
                  { id: 'steps', label: 'Step-by-Step' },
                  { id: 'quiz', label: 'Practice Quiz' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    mode === m.id ? 'bg-[#22D3EE]/20 text-[#22D3EE]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {!activeThread || activeThread.messages.length === 0 ? (
            <div className="max-w-xl mx-auto mt-8 rounded-2xl bg-[#1B1C22] border border-white/10 p-6 space-y-3 text-center">
              <Sparkles className="w-7 h-7 text-[#22D3EE] mx-auto" />
              <div className="font-display font-bold text-base text-white">Ready for Study Help</div>
              <p className="text-xs text-zinc-400">
                Choose a subject and ask a question in English or বাংলা. Examples:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                {[
                  'Solve 2x² - 7x + 3 = 0 step by step',
                  'Explain Newton’s Second Law with a daily example',
                  'নিউটনের গতির তৃতীয় সূত্র সহজভাবে বুঝিয়ে দাও',
                  'Give me 3 MCQ practice questions on Photosynthesis',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setPrompt(sample)}
                    className="p-2.5 rounded-xl bg-[#141519] hover:bg-[#232530] border border-white/5 text-xs text-zinc-200 text-left cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeThread.messages.map((msg) => (
              <div
                key={msg.id}
                className={`max-w-3xl rounded-2xl p-4 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'ml-auto bg-[#6D5DF6]/20 border border-[#6D5DF6]/35 text-white'
                    : 'mr-auto bg-[#1B1C22] border border-white/10 text-zinc-100'
                }`}
              >
                <div className="text-[11px] font-semibold text-[#22D3EE] mb-1 flex items-center gap-2">
                  <span>{msg.role === 'user' ? 'Student Question' : 'NEXORA Study Tutor'}</span>
                  {msg.mode && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{msg.mode}</span>
                    </>
                  )}
                </div>
                {msg.content}
              </div>
            ))
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleAsk(e)} className="p-4 border-t border-white/[0.06] bg-[#18191E] flex items-center gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              language === 'bn'
                ? 'আপনার পড়াশোনার প্রশ্ন লিখুন (গণিত, বিজ্ঞান, ইংরেজি, বাংলা, কোডিং)...'
                : 'Ask a study question (Math, Physics, Chemistry, English, Bangla, Coding)...'
            }
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#111216] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22D3EE]"
          />
          <button
            type="submit"
            disabled={!prompt.trim() || asking}
            className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{asking ? 'Thinking...' : 'Ask Tutor'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
