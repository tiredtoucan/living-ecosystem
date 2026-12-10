'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Heart, Skull, Sparkles, Swords, Zap } from 'lucide-react';
import type { EcosystemEvent } from '@/lib/types';

const ICONS = {
  spawn: { Icon: Sparkles, color: 'text-cyan-300' },
  breed: { Icon: Heart, color: 'text-pink-300' },
  hunt: { Icon: Swords, color: 'text-orange-300' },
  extinct: { Icon: Skull, color: 'text-slate-400' },
  world_event: { Icon: Zap, color: 'text-amber-200' },
} as const;

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return 'now';
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

export default function Chronicle({ events, now }: { events: EcosystemEvent[]; now: number }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (window.innerWidth < 640) setOpen(false);
  }, []);
  // de-noise: at most one birth line so spawns, hunts, extinctions & world events stand out
  const filtered: EcosystemEvent[] = [];
  const repeats = new Map<string, number>();
  let births = 0;
  for (const e of events) {
    const prev = filtered.find((f) => f.message === e.message);
    if (prev) {
      repeats.set(prev.id, (repeats.get(prev.id) ?? 1) + 1);
      continue;
    }
    if (filtered.length >= 6) continue;
    if (e.event_type === 'breed' && births++ >= 1) continue;
    filtered.push(e);
  }
  const shown = filtered.slice(0, open ? 6 : 1);
  return (
    <div className="glass w-[min(320px,calc(100vw-24px))] rounded-2xl px-3 py-2 text-[12.5px] leading-snug">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55 hover:text-white/80"
      >
        <span className="flex items-center gap-1.5">
          <span className="live-dot" /> Chronicle
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      <ul className="mt-1 space-y-1">
        {shown.length === 0 && <li className="text-white/45">The biosphere is quiet… for now.</li>}
        {shown.map((e) => {
          const { Icon, color } = ICONS[e.event_type as keyof typeof ICONS] ?? ICONS.spawn;
          return (
            <li key={e.id} className="chronicle-item flex items-start gap-2 text-white/85">
              <Icon size={13} className={`mt-[2px] shrink-0 ${color}`} />
              <span className="min-w-0 flex-1 line-clamp-2">
                {e.message}
                {(repeats.get(e.id) ?? 1) > 1 && <span className="ml-1.5 rounded-full bg-white/10 px-1.5 text-[10.5px] text-white/60">×{repeats.get(e.id)}</span>}
              </span>
              <span className="shrink-0 tabular-nums text-white/35">{ago(e.created_at, now)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
