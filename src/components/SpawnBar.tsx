'use client';

import { FormEvent, useEffect, useState } from 'react';
import { LoaderCircle, WandSparkles } from 'lucide-react';
import { PROMPT_EXAMPLES } from './starters';

const FLORA_EXAMPLES = ['a singing crystal fern', 'glowing jellyfish-mushroom', 'floating lantern-kelp', 'a sleepy moon tree'];

export default function SpawnBar({
  onSpawn,
  busy,
}: {
  onSpawn: (prompt: string, creatorName: string, mode: 'creature' | 'flora') => Promise<boolean>;
  busy: boolean;
}) {
  const [mode, setMode] = useState<'creature' | 'flora'>('creature');
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < 520);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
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
    const ok = await onSpawn(p, name.trim(), mode);
    if (ok) setPrompt('');
  }

  return (
    <form
      onSubmit={submit}
      className="glass spawn-glow flex w-[min(680px,calc(100vw-24px))] items-center gap-2 rounded-full p-1.5 pl-1.5"
    >
      <div className="flex shrink-0 rounded-full bg-white/[0.06] p-0.5 text-[12px] font-medium">
        {(['creature', 'flora'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-full px-2.5 py-1.5 capitalize transition-colors ${mode === m ? 'bg-white/20 text-white' : 'text-white/55 hover:text-white/85'}`}
          >
            {m}
          </button>
        ))}
      </div>
      <WandSparkles size={16} className="hidden shrink-0 text-cyan-200/80 sm:block" />
      <input
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        maxLength={140}
        placeholder={
          narrow
            ? mode === 'creature'
              ? 'Type a creature…'
              : 'Grow a plant…'
            : mode === 'creature'
              ? `Type any creature… “${PROMPT_EXAMPLES[exampleIdx % PROMPT_EXAMPLES.length]}”`
              : `Grow any plant… “${FLORA_EXAMPLES[exampleIdx % FLORA_EXAMPLES.length]}”`
        }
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
        {busy ? (mode === 'flora' ? 'Sprouting…' : 'Evolving…') : mode === 'flora' ? 'Plant' : 'Release'}
      </button>
    </form>
  );
}
