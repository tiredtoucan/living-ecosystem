'use client';

import { Sparkles, Sprout, X } from 'lucide-react';
import type { Plant, FloraStage } from '@/lib/simulation';
import { floraStageOf, NATIVE_PLANT_NAMES } from '@/lib/simulation';

const HABITAT: Record<string, string> = {
  cloud_shelf: 'Cloud shelf',
  fungi_grove: 'Fungi ridge',
  meadow: 'Meadow',
  lagoon: 'Lagoon',
  canopy: 'Canopy',
};
const KIND_HABITAT: Record<string, string> = {
  mushroom: 'Fungi ridge',
  tree: 'Canopy',
  fern: 'Meadow',
  flower: 'Meadow',
  bush: 'Berry glade',
  kelp: 'Lagoon',
  coral: 'Lagoon',
  reed: 'Reed marsh',
  lily: 'Lagoon',
  grass: 'Meadow',
};

function svgUrl(svg?: string) {
  if (!svg) return null;
  let m = svg.trim();
  if (!/xmlns=/.test(m)) m = m.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(m)}`;
}

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-[11.5px]">
      <span className="w-[74px] shrink-0 text-white/50">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${(Math.max(0, Math.min(10, value)) / 10) * 100}%`, background: color }} />
      </div>
      <span className="w-5 text-right tabular-nums text-white/60">{Math.round(value)}</span>
    </div>
  );
}

export default function FloraInspector({
  plant,
  fruits,
  onClose,
  onNurture,
}: {
  plant: Plant;
  fruits: number;
  onClose: () => void;
  onNurture: () => void;
}) {
  const rec = plant.record;
  const t = rec?.traits;
  const native = NATIVE_PLANT_NAMES[plant.kind] ?? ['Native plant', ''];
  const name = rec?.name ?? native[0];
  const stage: FloraStage = floraStageOf(plant);
  const img = svgUrl(t?.customSvg);
  const color = t?.primaryColor ?? `hsl(${plant.hue},70%,60%)`;
  const habitat = t?.habitat ? HABITAT[t.habitat] ?? t.habitat : KIND_HABITAT[plant.kind] ?? 'Biosphere';
  const maxFruits = t ? Math.max(2, Math.min(8, t.maxFruits ?? 4)) : 3;
  const stages: FloraStage[] = ['sprout', 'thriving', 'blooming', 'ancient'];
  const stageScale: Record<FloraStage, number> = { sprout: 0.45, thriving: 0.75, blooming: 0.95, ancient: 1.05 };

  return (
    <aside className="drawer drawer-open glass !bg-[#090e1d]/[0.92] backdrop-blur-xl fixed right-3 top-16 bottom-24 z-20 flex w-[min(340px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl">
      <div className="flex items-center gap-1 border-b border-white/10 p-2">
        <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12.5px] font-medium text-white">
          <Sprout size={13} /> Flora
        </span>
        <button type="button" onClick={onClose} className="ml-auto rounded-full p-1.5 text-white/55 hover:bg-white/10 hover:text-white" aria-label="Close">
          <X size={16} />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-white/[0.08] to-white/[0.02]">
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="" className="h-20 w-20 object-contain" />
            ) : (
              <Sprout size={40} style={{ color }} />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold leading-tight text-white">{name}</h2>
            <p className="mt-0.5 text-[12px] text-white/50">{rec ? `by ${rec.creator_name || 'anonymous'}` : 'Native species'}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <span className="chip capitalize">{stage}</span>
              <span className="chip">{habitat}</span>
              {t?.category && <span className="chip capitalize">{t.category}</span>}
            </div>
          </div>
        </div>

        {rec?.prompt && <p className="rounded-xl border border-white/10 px-3 py-2 text-[12.5px] italic text-white/70">“{rec.prompt}”</p>}
        <p className="text-[13px] leading-relaxed text-white/80">{t?.bio || native[1]}</p>
        {t?.quirk && (
          <p className="text-[12.5px] text-white/60">
            <span className="text-white/40">Quirk · </span>
            {t.quirk}
          </p>
        )}

        <div className="grid grid-cols-4 gap-1.5">
          {stages.map((s) => (
            <div
              key={s}
              className={`flex flex-col items-center justify-end rounded-xl border px-1 pb-1.5 pt-1 ${
                stage === s ? 'border-white/30 bg-white/[0.09]' : 'border-white/[0.06] bg-white/[0.02]'
              }`}
            >
              <div className="grid h-11 w-full place-items-end justify-center">
                {img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" style={{ height: `${stageScale[s] * 44}px` }} className="object-contain" />
                ) : (
                  <Sprout size={Math.round(stageScale[s] * 30)} style={{ color }} />
                )}
              </div>
              <span className={`text-[10px] capitalize ${stage === s ? 'text-white' : 'text-white/40'}`}>{s}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-[12px]">
          <span className="text-white/45">Age</span>
          <span className="text-right tabular-nums text-white/85">{Math.round(plant.age ?? 0)}s</span>
          <span className="text-white/45">Ripe {t?.fruitType ? t.fruitType : 'fruit'}</span>
          <span className="text-right tabular-nums text-white/85">
            {fruits}/{maxFruits}
          </span>
          <span className="text-white/45">Meals provided</span>
          <span className="text-right tabular-nums text-white/85">{(rec?.meals_provided ?? 0) + (plant.meals ?? 0)}</span>
          <span className="text-white/45">Seedlings</span>
          <span className="text-right tabular-nums text-white/85">{(rec?.seedlings_count ?? 0) + (plant.seedlings ?? 0)}</span>
          {t?.pollinationStyle && (
            <>
              <span className="text-white/45">Pollination</span>
              <span className="text-right text-white/85">{t.pollinationStyle}</span>
            </>
          )}
        </div>

        {t && (
          <div className="space-y-1.5">
            <Bar label="Nutrition" value={Number(t.fruitNutrition) || 5} color={color} />
            <Bar label="Growth" value={Number(t.growthRate) || 5} color={t.accentColor || color} />
            <Bar label="Glow" value={Number(t.bioluminescence) || 5} color="#9be7ff" />
          </div>
        )}

        <button
          type="button"
          onClick={onNurture}
          className="release-btn flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-[#0b0d26]"
        >
          <Sparkles size={15} /> Nurture
        </button>
      </div>
    </aside>
  );
}
