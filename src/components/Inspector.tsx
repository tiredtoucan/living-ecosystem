'use client';

import { Crown, Skull, X } from 'lucide-react';
import type { Agent, Species } from '@/lib/simulation';
import { activePeriodOf, extras, lifeStageOf, locomotionOf } from '@/lib/simulation';
import CreaturePortrait from './CreaturePortrait';

const DIET_LABEL: Record<string, string> = {
  herbivore: 'Herbivore',
  carnivore: 'Carnivore',
  omnivore: 'Omnivore',
  'cloud-eater': 'Cloud-eater',
  detritivore: 'Detritivore',
};

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-[11.5px]">
      <span className="w-[74px] shrink-0 text-white/50">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(value / 10) * 100}%`, background: color }} />
      </div>
      <span className="w-5 text-right tabular-nums text-white/60">{Math.round(value)}</span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-white/[0.06] px-2.5 py-2">
      <div className="text-[15px] font-semibold tabular-nums text-white">{value}</div>
      <div className="text-[10.5px] uppercase tracking-wider text-white/45">{label}</div>
    </div>
  );
}

export default function Inspector({
  open,
  tab,
  setTab,
  species,
  agent,
  roster,
  onClose,
  onPickSpecies,
  floraList = [],
  onPickFlora,
}: {
  open: boolean;
  tab: 'creature' | 'roster' | 'flora';
  setTab: (t: 'creature' | 'roster' | 'flora') => void;
  floraList?: { id: string; name: string; color: string; count: number }[];
  onPickFlora?: (id: string) => void;
  species: Species | null;
  agent: Agent | null;
  roster: Species[];
  onClose: () => void;
  onPickSpecies: (id: string) => void;
}) {
  const living = roster.filter((s) => !s.extinct && s.alive > 0).sort((a, b) => b.alive - a.alive);
  const extinct = roster.filter((s) => s.extinct || s.alive === 0);
  const t = species?.record.traits;
  const ex = t ? extras(t) : null;
  const stage = agent ? lifeStageOf(agent) : null;
  const HABITAT: Record<string, string> = { cloud_shelf: 'Cloud shelf', fungi_grove: 'Fungi grove', meadow: 'Meadow', lagoon: 'Lagoon', canopy: 'Canopy' };
  const ZONE_HABITAT: Record<string, string> = { sky: 'Cloud shelf', canopy: 'Canopy', ground: 'Meadow', water: 'Lagoon', any: 'Roamer' };
  const habitat = ex?.habitat ? HABITAT[ex.habitat] ?? ex.habitat : t ? ZONE_HABITAT[t.zone] : '';
  const cycle = t ? activePeriodOf(t) : 'diurnal';
  const loco = t ? locomotionOf(t) : 'walker';
  const STATE_LABEL: Record<string, [string, string]> = {
    sleep: ['Sleeping', '!text-indigo-200'],
    forage: ['Foraging', '!text-emerald-200'],
    hunt: ['Hunting', '!text-red-300'],
    flee: ['Fleeing', '!text-amber-200'],
    mate: ['Courting', '!text-pink-200'],
    wander: ['Roaming', ''],
  };
  const st = agent ? STATE_LABEL[agent.state] ?? STATE_LABEL.wander : null;

  return (
    <aside
      className={`drawer glass !bg-[#090e1d]/[0.92] backdrop-blur-xl fixed right-3 top-16 bottom-24 z-20 flex w-[min(340px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl ${
        open ? 'drawer-open' : 'drawer-closed'
      }`}
      aria-hidden={!open}
    >
      <div className="flex items-center gap-1 border-b border-white/10 p-2">
        {(['creature', 'roster', 'flora'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
              tab === k ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white/85'
            }`}
          >
            {k === 'creature' ? 'Creature' : k === 'roster' ? `Species · ${living.length}` : `Flora · ${floraList.length}`}
          </button>
        ))}
        <button type="button" onClick={onClose} className="ml-auto rounded-full p-1.5 text-white/55 hover:bg-white/10 hover:text-white" aria-label="Close">
          <X size={16} />
        </button>
      </div>

      <div key={`${tab}-${species?.id ?? ''}`} className="flex-1 overflow-y-auto p-4">
        {tab === 'creature' && species && t ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative h-24 w-24 shrink-0 rounded-2xl bg-gradient-to-b from-white/[0.08] to-white/[0.02]">
                <CreaturePortrait traits={agent?.traits ?? t} seedKey={species.id} className="h-full w-full" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[19px] font-semibold leading-tight text-white">{species.record.name}</h2>
                <p className="mt-0.5 text-[12px] text-white/50">
                  by {species.record.creator_name || 'anonymous'}
                  {agent && agent.generation > 1 ? ` · gen ${agent.generation}` : ''}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {st && <span className={`chip ${st[1]}`}>{st[0]}</span>}
                  {stage && (
                    <span className={`chip capitalize ${stage === 'elder' ? '!text-amber-200' : stage === 'hatchling' ? '!text-sky-200' : ''}`}>{stage}</span>
                  )}
                  <span className="chip">{habitat}</span>
                  {species.extinct || species.alive === 0 ? (
                    <span className="chip !text-slate-300">Extinct</span>
                  ) : (
                    <span className="chip !text-emerald-200">{species.alive} alive</span>
                  )}
                </div>
              </div>
            </div>

            {species.record.prompt && (
              <p className="rounded-xl border border-white/10 px-3 py-2 text-[12.5px] italic text-white/70">“{species.record.prompt}”</p>
            )}
            {t.bio && <p className="text-[13px] leading-relaxed text-white/80">{t.bio}</p>}
            {t.behaviorQuirk && (
              <p className="text-[12.5px] text-white/60">
                <span className="text-white/40">Quirk · </span>
                {t.behaviorQuirk}
              </p>
            )}

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-[12px]">
              <span className="text-white/45">Diet</span>
              <span className="text-right text-white/85">{DIET_LABEL[t.diet] ?? t.diet}</span>
              {ex?.preferredFood && (
                <>
                  <span className="text-white/45">Craves</span>
                  <span className="text-right text-white/85">{ex.preferredFood}</span>
                </>
              )}
              <span className="text-white/45">Active</span>
              <span className="text-right capitalize text-white/85">{cycle}</span>
              <span className="text-white/45">Moves as</span>
              <span className="text-right capitalize text-white/85">{loco}</span>
              <span className="text-white/45">Age</span>
              <span className="text-right tabular-nums text-white/85">
                {agent ? `${Math.round(agent.age)}s of ~${Math.round(agent.lifespan)}s` : '—'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['hatchling', 0.58, 1.35],
                  ['adult', 1, 1],
                  ['elder', 1.12, 1],
                ] as const
              ).map(([k, sc, es]) => (
                <div
                  key={k}
                  className={`flex flex-col items-center rounded-xl border px-1 pb-1.5 pt-1 transition-colors ${
                    stage === k ? 'border-white/30 bg-white/[0.09]' : 'border-white/[0.06] bg-white/[0.02]'
                  }`}
                >
                  <CreaturePortrait traits={t} seedKey={species.id + k} scale={sc * 0.8} eyeScale={es} className="h-12 w-full" />
                  <span className={`text-[10px] capitalize ${stage === k ? 'text-white' : 'text-white/40'} ${k === 'elder' ? '!text-amber-200/80' : ''}`}>{k}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Stat label="Energy" value={agent ? `${Math.max(0, Math.round(agent.energy))}%` : '—'} />
              <Stat label="Meals" value={species.record.meals_eaten + species.meals} />
              <Stat label="Births" value={species.record.offspring_count + species.births} />
            </div>

            <div className="space-y-1.5">
              <Bar label="Speed" value={t.speed} color={t.primaryColor} />
              <Bar label="Size" value={t.size} color={t.primaryColor} />
              <Bar label="Vision" value={t.vision} color={t.primaryColor} />
              <Bar label="Aggression" value={t.aggression} color="#ff7a7a" />
              <Bar label="Social" value={t.social} color={t.accentColor} />
              <Bar label="Fertility" value={t.reproduction} color="#ff9ecd" />
            </div>
          </div>
        ) : tab === 'flora' ? (
          <ul className="space-y-1">
            {floraList.length === 0 && <li className="pt-6 text-center text-[13px] text-white/50">No invented flora yet. Switch the bar to Flora and grow one.</li>}
            {floraList.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => onPickFlora?.(f.id)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-white/[0.07]"
                >
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: f.color, boxShadow: `0 0 10px ${f.color}` }} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-white/90">{f.name}</span>
                  <span className="tabular-nums text-[12px] text-white/50">{f.count}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : tab === 'creature' ? (
          <p className="pt-10 text-center text-[13px] text-white/50">Tap any creature in the tank to meet it.</p>
        ) : (
          <div className="space-y-5">
            <ul className="space-y-1">
              {living.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onPickSpecies(s.id)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-white/[0.07]"
                  >
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.record.traits.primaryColor, boxShadow: `0 0 10px ${s.record.traits.primaryColor}` }} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-white/90">{s.record.name}</span>
                    <span className="tabular-nums text-[12px] text-white/50">{s.alive}</span>
                  </button>
                </li>
              ))}
            </ul>
            {extinct.length > 0 && (
              <div>
                <h3 className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">
                  <Crown size={12} /> Hall of Extinct Legends
                </h3>
                <ul className="space-y-0.5">
                  {extinct.slice(0, 30).map((s) => (
                    <li key={s.id} className="flex items-center gap-2.5 px-2 py-1 text-[12.5px] text-white/45">
                      <Skull size={12} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{s.record.name}</span>
                      <span className="text-[11px] text-white/30">by {s.record.creator_name || 'anon'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
