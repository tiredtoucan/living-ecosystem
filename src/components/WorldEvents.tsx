'use client';

import { Cloudy, Snowflake, Sun } from 'lucide-react';
import type { WorldEventKind } from '@/lib/simulation';
import { WORLD_EVENT_INFO } from '@/lib/simulation';

const BUTTONS: { kind: WorldEventKind; Icon: typeof Sun; tint: string }[] = [
  { kind: 'cloud-bloom', Icon: Cloudy, tint: 'text-pink-200' },
  { kind: 'solar-flare', Icon: Sun, tint: 'text-amber-200' },
  { kind: 'night-chill', Icon: Snowflake, tint: 'text-sky-200' },
];

export default function WorldEvents({
  active,
  progress,
  onTrigger,
}: {
  active: WorldEventKind | null;
  progress: number; // 0..1 remaining
  onTrigger: (k: WorldEventKind) => void;
}) {
  return (
    <div className="glass flex items-center gap-0.5 rounded-full p-1">
      {BUTTONS.map(({ kind, Icon, tint }) => {
        const on = active === kind;
        const info = WORLD_EVENT_INFO[kind];
        return (
          <button
            key={kind}
            type="button"
            title={`${info.label}: ${info.blurb}`}
            disabled={!!active}
            onClick={() => onTrigger(kind)}
            className={`relative flex items-center gap-1.5 overflow-hidden rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-all duration-300 ${
              on ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent'
            }`}
          >
            <Icon size={14} className={tint} />
            <span className="hidden md:inline">{info.label}</span>
            {on && <span className="absolute bottom-0 left-0 h-[2px] bg-white/70 transition-[width] duration-500" style={{ width: `${progress * 100}%` }} />}
          </button>
        );
      })}
    </div>
  );
}
