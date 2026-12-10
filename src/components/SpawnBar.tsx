'use client';

import { FormEvent, useEffect, useState } from 'react';
import { LoaderCircle, WandSparkles } from 'lucide-react';
import { PROMPT_EXAMPLES } from './starters';

export default function SpawnBar({
  onSpawn,
  busy,
}: {
  onSpawn: (prompt: string, creatorName: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [prompt, setPrompt] = useState('');
  const [name, setName] = useState('');
  const [exampleIdx, setExampleIdx] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('vivaria:name');
      if (saved) setName(saved);
    } catch {}
    const id = setInterval(() => setExampleIdx((i) => (i + 1) % PROMPT_EXAMPLES.length), 3200);
    return () => clearInterval(id);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = prompt.trim();
    if (!p || busy) return;
    try {
      localStorage.setItem('vivaria:name', name.trim());
    } catch {}
    const ok = await onSpawn(p, name.trim());
    if (ok) setPrompt('');
  }

  return (
    <form
      onSubmit={submit}
      className="glass spawn-glow flex w-[min(640px,calc(100vw-24px))] items-center gap-2 rounded-full p-1.5 pl-5"
    >
      <WandSparkles size={18} className="shrink-0 text-cyan-200/80" />
      <input
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        maxLength={140}
        placeholder={`Type any creature into existence… “${PROMPT_EXAMPLES[exampleIdx]}”`}
        className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-white placeholder:text-white/40 focus:outline-none"
        aria-label="Describe a creature"
        disabled={busy}
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={24}
        placeholder="your name"
        className="hidden w-24 rounded-full bg-white/5 px-3 py-2 text-[13px] text-white/80 placeholder:text-white/30 focus:bg-white/10 focus:outline-none sm:block"
        aria-label="Your name (optional)"
        disabled={busy}
      />
      <button
        type="submit"
        disabled={busy || !prompt.trim()}
        className="release-btn flex shrink-0 items-center gap-1.5 rounded-full px-5 py-2.5 text-[14px] font-semibold text-[#0b0d26] transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? <LoaderCircle size={16} className="animate-spin" /> : null}
        {busy ? 'Evolving…' : 'Release'}
      </button>
    </form>
  );
}
