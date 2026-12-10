'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Leaf, QrCode } from 'lucide-react';
import type { CreatureRecord, CreaturesListResponse, EcosystemEvent, SynthesizeResponse } from '@/lib/types';
import { Ecosystem, SimEvent, Species, WORLD_EVENT_INFO } from '@/lib/simulation';
import type { WorldEventKind } from '@/lib/simulation';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Renderer } from '@/lib/renderer';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import SpawnBar from './SpawnBar';
import Chronicle from './Chronicle';
import Inspector from './Inspector';
import { STARTER_SPECIES } from './starters';
import QrModal from './QrModal';
import WorldEvents from './WorldEvents';

const BREED_REPORT_MS = 25_000;
const HUNT_REPORT_MS = 15_000;

function isRemote(id: string) {
  return !id.startsWith('local-');
}

function patch(body: Record<string, unknown>) {
  if (typeof body.id !== 'string' || !isRemote(body.id)) return;
  fetch('/api/creatures', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

export default function Vivaria() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ecoRef = useRef<Ecosystem | null>(null);
  const selectedRef = useRef<number | null>(null);
  const hoverRef = useRef<number | null>(null);
  const worldChannelRef = useRef<RealtimeChannel | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [world, setWorld] = useState<{ kind: WorldEventKind; progress: number } | null>(null);

  const [stats, setStats] = useState({ species: 0, alive: 0 });
  const [online, setOnline] = useState(1);
  const [events, setEvents] = useState<EcosystemEvent[]>([]);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<'creature' | 'roster'>('creature');
  const [selectedSpecies, setSelectedSpecies] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<number | null>(null);
  const [, setTick] = useState(0);

  const pushEvent = useCallback((e: EcosystemEvent) => {
    setEvents((prev) => (prev.some((p) => p.id === e.id) ? prev : [e, ...prev].slice(0, 40)));
  }, []);

  const select = useCallback((speciesId: string | null, agentId: number | null, openDrawer = true) => {
    selectedRef.current = agentId;
    setSelectedAgent(agentId);
    setSelectedSpecies(speciesId);
    if (speciesId && openDrawer) {
      setTab('creature');
      setDrawerOpen(true);
    }
  }, []);

  /* ---------------- simulation + rendering loop ---------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const eco = new Ecosystem(W, H);
    const renderer = new Renderer(canvas);
    renderer.resize(W, H, window.devicePixelRatio);
    ecoRef.current = eco;

    // Reporting of emergent events back to Supabase (throttled).
    const lastBreed = new Map<string, number>();
    const reportedExtinct = new Set<string>();
    const lastRevive = new Map<string, number>();
    let lastHunt = 0;
    eco.onEvent = (e: SimEvent) => {
      if (e.type === 'world') return;
      const t = Date.now();
      const rec = e.species.record;
      if (e.type === 'birth') {
        if (t - (lastBreed.get(rec.id) ?? 0) < BREED_REPORT_MS) return;
        lastBreed.set(rec.id, t);
        patch({
          id: rec.id,
          offspring_count: rec.offspring_count + e.species.births,
          event_type: 'breed',
          message: `${rec.name} hatched a generation-${e.child.generation} baby`,
        });
      } else if (e.type === 'hunt') {
        if (t - lastHunt < HUNT_REPORT_MS) return;
        lastHunt = t;
        patch({
          id: rec.id,
          meals_eaten: rec.meals_eaten + e.species.meals,
          event_type: 'hunt',
          message: `${rec.name} caught a ${e.preySpecies.record.name}`,
        });
      } else if (e.type === 'extinct') {
        if (reportedExtinct.has(rec.id) || rec.status === 'extinct') return;
        reportedExtinct.add(rec.id);
        rec.status = 'extinct';
        patch({
          id: rec.id,
          status: 'extinct',
          event_type: 'extinct',
          message: `${rec.name} went extinct after ${e.species.births} births`,
        });
      } else if (e.type === 'revive') {
        if (t - (lastRevive.get(rec.id) ?? 0) < 60_000) return;
        lastRevive.set(rec.id, t);
        reportedExtinct.delete(rec.id);
        if (rec.status === 'extinct') {
          rec.status = 'alive';
          patch({ id: rec.id, status: 'alive', extinct_at: null, event_type: 'spawn', message: `${rec.name} was rediscovered` });
        }
      }
    };

    let raf = 0;
    let last = performance.now();
    let statAcc = 0;
    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      eco.step(dt);
      renderer.render(eco, { selectedId: selectedRef.current, hoverId: hoverRef.current });
      statAcc += dt;
      if (statAcc > 0.5) {
        statAcc = 0;
        const s = eco.stats();
        setStats({ species: s.species, alive: s.alive });
        setWorld(eco.world ? { kind: eco.world.kind, progress: Math.max(0, 1 - eco.world.t / eco.world.duration) } : null);
        setTick((x) => x + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      eco.resize(w, h);
      renderer.resize(w, h, window.devicePixelRatio);
    };
    window.addEventListener('resize', onResize);

    // initial data
    let cancelled = false;
    fetch('/api/creatures', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<CreaturesListResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (cancelled) return;
        const list = data.creatures ?? [];
        eco.setSpecies(list.length ? list : STARTER_SPECIES);
        setEvents((prev) => {
          const merged = [...prev];
          for (const e of data.events ?? []) if (!merged.some((m) => m.id === e.id)) merged.push(e);
          return merged.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 40);
        });
      })
      .catch(() => {
        if (!cancelled && eco.stats().total === 0) eco.setSpecies(STARTER_SPECIES);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      ecoRef.current = null;
    };
  }, []);

  /* ---------------- realtime: new species, events, presence ---------------- */
  useEffect(() => {
    let client: ReturnType<typeof getSupabaseBrowserClient> | null = null;
    try {
      client = getSupabaseBrowserClient();
    } catch {
      return;
    }
    const sb = client;
    const db = sb
      .channel('vivaria-db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'creatures' }, (payload) => {
        const rec = payload.new as CreatureRecord;
        const eco = ecoRef.current;
        if (eco && rec?.id && !eco.hasSpecies(rec.id)) eco.addSpecies(rec, { founders: 3, celebrate: true });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ecosystem_events' }, (payload) => {
        const ev = payload.new as EcosystemEvent;
        if (ev?.id) pushEvent(ev);
      })
      .subscribe();

    const key = Math.random().toString(36).slice(2);
    const presence = sb.channel('vivaria-live', { config: { presence: { key } } });
    presence
      .on('presence', { event: 'sync' }, () => {
        setOnline(Math.max(1, Object.keys(presence.presenceState()).length));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await presence.track({ at: Date.now() });
      });

    const worldCh = sb.channel('vivaria-world', { config: { broadcast: { self: false } } });
    worldCh
      .on('broadcast', { event: 'world' }, ({ payload }) => {
        const kind = (payload as { kind?: string })?.kind as WorldEventKind | undefined;
        const eco = ecoRef.current;
        if (eco && kind && kind in WORLD_EVENT_INFO && !eco.world) eco.triggerWorldEvent(kind);
      })
      .subscribe();
    worldChannelRef.current = worldCh;

    return () => {
      sb.removeChannel(db);
      sb.removeChannel(presence);
      sb.removeChannel(worldCh);
      worldChannelRef.current = null;
    };
  }, [pushEvent]);

  useEffect(() => {
    const tickNow = () => setNow(Date.now());
    const first = setTimeout(tickNow, 0);
    const id = setInterval(tickNow, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(id);
  }, [toast]);

  /* ---------------- interactions ---------------- */
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eco = ecoRef.current;
    if (!eco) return;
    const hit = eco.hitTest(e.clientX, e.clientY);
    hoverRef.current = hit?.id ?? null;
    e.currentTarget.style.cursor = hit ? 'pointer' : 'default';
  };

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const eco = ecoRef.current;
    if (!eco) return;
    const hit = eco.hitTest(e.clientX, e.clientY);
    if (hit) select(hit.speciesId, hit.id);
    else select(null, null, false);
  };

  const onSpawn = useCallback(
    async (prompt: string, creatorName: string) => {
      const eco = ecoRef.current;
      setBusy(true);
      if (eco) eco.fx({ kind: 'ripple', x: eco.W / 2, y: eco.H * 0.6, life: 1.4, color: '#9be7ff', size: 120 });
      try {
        const res = await fetch('/api/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, creatorName: creatorName || undefined }),
        });
        if (!res.ok) throw new Error('synth failed');
        const data = (await res.json()) as SynthesizeResponse;
        const rec = data.creature;
        if (!rec?.id) throw new Error('no creature');
        if (eco) {
          if (!eco.hasSpecies(rec.id)) eco.addSpecies(rec, { founders: 3, celebrate: true });
          const first = eco.firstOfSpecies(rec.id);
          select(rec.id, first?.id ?? null);
        }
        if (data.event) pushEvent(data.event);
        return true;
      } catch {
        setToast('That creature fizzled out. Try describing it another way.');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [pushEvent, select],
  );

  const triggerWorld = useCallback(
    (kind: WorldEventKind) => {
      const eco = ecoRef.current;
      if (!eco || eco.world) return;
      eco.triggerWorldEvent(kind);
      worldChannelRef.current?.send({ type: 'broadcast', event: 'world', payload: { kind } }).catch(() => {});
      const info = WORLD_EVENT_INFO[kind];
      let triggeredBy = '';
      try {
        triggeredBy = localStorage.getItem('vivaria:name') ?? '';
      } catch {}
      fetch('/api/world-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: kind.replace('-', '_'), message: `${info.label}: ${info.blurb}`, triggeredBy: triggeredBy || undefined }),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: { event?: EcosystemEvent }) => d.event && pushEvent(d.event))
        .catch(() =>
          pushEvent({
            id: `local-${Date.now()}`,
            event_type: 'world_event' as EcosystemEvent['event_type'],
            creature_id: null,
            message: `${info.label}: ${info.blurb}`,
            created_at: new Date().toISOString(),
          }),
        );
    },
    [pushEvent],
  );

  const onPickSpecies = (id: string) => {
    const eco = ecoRef.current;
    const first = eco?.firstOfSpecies(id) ?? null;
    select(id, first?.id ?? null);
  };

  /* ---------------- derived view data ---------------- */
  const eco = ecoRef.current;
  const species: Species | null = selectedSpecies && eco ? eco.getSpecies(selectedSpecies) ?? null : null;
  let agent = selectedAgent != null && eco ? eco.agentById(selectedAgent) : null;
  if (!agent && species && eco && selectedAgent != null) {
    // selected individual died: follow another of its kind
    const next = eco.firstOfSpecies(species.id);
    if (next) {
      agent = next;
      selectedRef.current = next.id;
    }
  }
  const roster = eco ? eco.speciesList() : [];

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#060818] text-white">
      <canvas ref={canvasRef} className="absolute inset-0 block" onPointerMove={onPointerMove} onClick={onClick} />

      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-2">
        <div className="pointer-events-auto glass flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-4">
          <span className="logo-orb grid h-7 w-7 place-items-center rounded-full">
            <Leaf size={14} className="text-[#06281f]" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Vivaria</span>
          <span className="h-4 w-px bg-white/15" />
          <span className="text-[12.5px] tabular-nums text-white/70">
            <b className="font-semibold text-white">{stats.species}</b> species · <b className="font-semibold text-white">{stats.alive}</b> alive ·{' '}
            <b className="font-semibold text-emerald-300">{online}</b> online
          </span>
        </div>
        <div className="pointer-events-auto">
          <Chronicle events={events} now={now} />
        </div>
      </div>

      <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
        <WorldEvents active={world?.kind ?? null} progress={world?.progress ?? 0} onTrigger={triggerWorld} />
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          title="Let the room drop creatures in"
          className="glass flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium text-white/80 hover:text-white"
        >
          <QrCode size={14} /> <span className="hidden sm:inline">Join</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (drawerOpen && tab === 'roster') setDrawerOpen(false);
            else {
              setTab('roster');
              setDrawerOpen(true);
            }
          }}
          className="glass hidden rounded-full px-4 py-2 text-[12.5px] font-medium text-white/80 hover:text-white sm:block"
        >
          Species
        </button>
      </div>

      <QrModal open={qrOpen} onClose={() => setQrOpen(false)} />

      <Inspector
        open={drawerOpen}
        tab={tab}
        setTab={setTab}
        species={species}
        agent={agent}
        roster={roster}
        onClose={() => {
          setDrawerOpen(false);
          select(null, null, false);
        }}
        onPickSpecies={onPickSpecies}
      />

      <div className="absolute inset-x-0 bottom-5 z-10 flex flex-col items-center gap-2 px-3">
        {toast && <div className="glass rounded-full px-4 py-1.5 text-[12.5px] text-white/85">{toast}</div>}
        <SpawnBar onSpawn={onSpawn} busy={busy} />
      </div>
    </main>
  );
}
