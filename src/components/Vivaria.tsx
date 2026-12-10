'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Leaf, Moon, QrCode, Sun, Sunrise, Sunset } from 'lucide-react';
import type { CreatureRecord, CreaturesListResponse, EcosystemEvent, SynthesizeResponse, FloraRecord, FloraListResponse, FloraSynthesizeResponse } from '@/lib/types';
import { Ecosystem, SimEvent, Species, WORLD_EVENT_INFO } from '@/lib/simulation';
import type { WorldEventKind } from '@/lib/simulation';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Renderer, renderMinimap } from '@/lib/renderer';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import SpawnBar from './SpawnBar';
import Chronicle from './Chronicle';
import Inspector from './Inspector';
import FloraInspector from './FloraInspector';
import { STARTER_SPECIES } from './starters';
import QrModal from './QrModal';
import WorldEvents from './WorldEvents';

const BREED_REPORT_MS = 25_000;
const HUNT_REPORT_MS = 15_000;
const WORLD_SCALE = 2.6;

function isRemote(id: string) {
  return !id.startsWith('local-');
}

let onlineCount = 1;

function patchFlora(body: Record<string, unknown>) {
  if (typeof body.id !== 'string') return;
  if (Math.random() > 1 / Math.max(1, onlineCount)) return;
  fetch('/api/flora', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

function patch(body: Record<string, unknown>) {
  if (typeof body.id !== 'string' || !isRemote(body.id)) return;
  // many open tabs run their own sim: only ~1 in N reports, so the room doesn't flood Realtime
  if (Math.random() > 1 / Math.max(1, onlineCount)) return;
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
  const rendererRef = useRef<Renderer | null>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const selectedPlantRef = useRef<number | null>(null);
  const zoomRef = useRef(1);
  const [zoom, setZoom] = useState(1);
  const selectedRef = useRef<number | null>(null);
  const hoverRef = useRef<number | null>(null);
  const worldChannelRef = useRef<RealtimeChannel | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [world, setWorld] = useState<{ kind: WorldEventKind; progress: number } | null>(null);
  const [clock, setClock] = useState<{ day: number; phase: string }>({ day: 1, phase: 'Day' });
  const [hero, setHero] = useState(true);
  const dragRef = useRef<{ down: boolean; moved: boolean; last: number; x0: number; lx: number; lt: number; v: number }>({
    down: false,
    moved: false,
    last: 0,
    x0: 0,
    lx: 0,
    lt: 0,
    v: 0,
  });

  const [stats, setStats] = useState({ species: 0, alive: 0 });
  const [online, setOnline] = useState(1);
  const [events, setEvents] = useState<EcosystemEvent[]>([]);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<'creature' | 'roster' | 'flora'>('creature');
  const [selectedPlant, setSelectedPlant] = useState<number | null>(null);
  const [selectedSpecies, setSelectedSpecies] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<number | null>(null);
  const [, setTick] = useState(0);

  const pushEvent = useCallback((e: EcosystemEvent) => {
    setEvents((prev) => (prev.some((p) => p.id === e.id) ? prev : [e, ...prev].slice(0, 40)));
  }, []);

  const selectPlant = useCallback((plantId: number | null) => {
    selectedPlantRef.current = plantId;
    setSelectedPlant(plantId);
    if (plantId != null) {
      setDrawerOpen(false);
      selectedRef.current = null;
      setSelectedAgent(null);
      setSelectedSpecies(null);
    }
  }, []);

  const select = useCallback((speciesId: string | null, agentId: number | null, openDrawer = true) => {
    selectedPlantRef.current = null;
    setSelectedPlant(null);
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
    const eco = new Ecosystem(W * WORLD_SCALE, H);
    const renderer = new Renderer(canvas);
    renderer.resize(W, H, window.devicePixelRatio, eco.W);
    ecoRef.current = eco;
    rendererRef.current = renderer;

    // Reporting of emergent events back to Supabase (throttled).
    const lastBreed = new Map<string, number>();
    const floraMeals = new Map<string, number>();
    const lastFloraPatch = new Map<string, number>();
    const reportedExtinct = new Set<string>();
    const lastRevive = new Map<string, number>();
    let lastHunt = 0;
    eco.onEvent = (e: SimEvent) => {
      if (e.type === 'world') return;
      if (e.type === 'flora-meal') {
        const id = e.plant.record?.id;
        if (!id) return;
        floraMeals.set(id, (floraMeals.get(id) ?? 0) + 1);
        if (Date.now() - (lastFloraPatch.get(id) ?? 0) > 30_000) {
          lastFloraPatch.set(id, Date.now());
          patchFlora({ id, mealsDelta: floraMeals.get(id) });
          floraMeals.set(id, 0);
        }
        return;
      }
      if (e.type === 'flora-seed') {
        if (e.plant.record?.id) patchFlora({ id: e.plant.record.id, seedlingsDelta: 1 });
        return;
      }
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
    let frame = 0;
    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      eco.step(dt);
      renderer.selectedPlantId = selectedPlantRef.current;
      renderer.render(eco, { selectedId: selectedRef.current, hoverId: hoverRef.current, zoom: zoomRef.current });
      frame++;
      if (frame % 3 === 0 && minimapRef.current) renderMinimap(minimapRef.current, eco, renderer);
      statAcc += dt;
      if (statAcc > 0.5) {
        statAcc = 0;
        const s = eco.stats();
        setStats({ species: s.species, alive: s.alive });
        setWorld(eco.world ? { kind: eco.world.kind, progress: Math.max(0, 1 - eco.world.t / eco.world.duration) } : null);
        setClock((c) => {
          const day = eco.dayNumber();
          const phase = eco.dayPhase();
          return c.day === day && c.phase === phase ? c : { day, phase };
        });
        setTick((x) => x + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      eco.resize(w * WORLD_SCALE, h);
      renderer.resize(w, h, window.devicePixelRatio, w * WORLD_SCALE);
    };
    window.addEventListener('resize', onResize);
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') renderer.panV = Math.max(-40, renderer.panV - 9);
      if (e.key === 'ArrowRight') renderer.panV = Math.min(40, renderer.panV + 9);
    };
    window.addEventListener('keydown', onKey);

    // initial data (placeholder starters if the network is slow, so the tank is never empty)
    let cancelled = false;
    let usedPlaceholder = false;
    const placeholderTimer = setTimeout(() => {
      if (!cancelled && eco.stats().total === 0) {
        usedPlaceholder = true;
        eco.setSpecies(STARTER_SPECIES);
      }
    }, 1200);
    fetch('/api/flora', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<FloraListResponse>) : Promise.reject()))
      .then((d) => !cancelled && eco.setFlora(d.flora ?? []))
      .catch(() => {});
    fetch('/api/creatures', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<CreaturesListResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (cancelled) return;
        clearTimeout(placeholderTimer);
        const list = data.creatures ?? [];
        if (list.length) {
          if (usedPlaceholder) eco.clearLocal();
          eco.setSpecies(list);
        } else if (!usedPlaceholder) eco.setSpecies(STARTER_SPECIES);
        setEvents((prev) => {
          const merged = [...prev];
          for (const e of data.events ?? []) if (!merged.some((m) => m.id === e.id)) merged.push(e);
          return merged.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 40);
        });
      })
      .catch(() => {
        clearTimeout(placeholderTimer);
        if (!cancelled && eco.stats().total === 0) eco.setSpecies(STARTER_SPECIES);
      });

    return () => {
      cancelled = true;
      clearTimeout(placeholderTimer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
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
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'flora' }, (payload) => {
        const rec = payload.new as FloraRecord;
        const eco = ecoRef.current;
        if (eco && rec?.id && !eco.hasFlora(rec.id)) eco.addFlora(rec, { celebrate: true });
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
        const n = Math.max(1, Object.keys(presence.presenceState()).length);
        onlineCount = n;
        setOnline(n);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await presence.track({ at: Date.now() });
      });

    const worldCh = sb.channel('vivaria-world', { config: { broadcast: { self: false } } });
    worldCh
      .on('broadcast', { event: 'world' }, ({ payload }) => {
        const kind = (payload as { kind?: string })?.kind as WorldEventKind | undefined;
        const eco = ecoRef.current;
        if (eco && kind && kind in WORLD_EVENT_INFO && !eco.world) eco.triggerWorldEvent(kind, 15, rendererRef.current?.cam.cx);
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
    const id = setTimeout(() => setHero(false), 7500);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(id);
  }, [toast]);

  /* ---------------- interactions ---------------- */
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const now = performance.now();
    dragRef.current = { down: true, moved: false, last: now, x0: e.clientX, lx: e.clientX, lt: now, v: 0 };
    rendererRef.current && (rendererRef.current.panV = 0);
    setHero(false);
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    if (d.down && d.moved && rendererRef.current) rendererRef.current.panV = -d.v / rendererRef.current.cam.z;
    d.down = false;
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const r = rendererRef.current;
    if (!r) return;
    r.panX += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / r.cam.z;
  };

  const toWorld = (x: number, y: number): [number, number] => rendererRef.current?.screenToWorld(x, y) ?? [x, y];

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eco = ecoRef.current;
    if (!eco) return;
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    const d = dragRef.current;
    if (d.down) {
      if (!d.moved && Math.abs(e.clientX - d.x0) > 8) d.moved = true;
      if (d.moved && rendererRef.current) {
        const r = rendererRef.current;
        const now = performance.now();
        const dx = e.clientX - d.lx;
        r.panX -= dx / r.cam.z;
        d.v = d.v * 0.6 + (dx / Math.max(1, now - d.lt)) * 16 * 0.4;
        d.lx = e.clientX;
        d.lt = now;
        e.currentTarget.style.cursor = 'grabbing';
      }
      return;
    }
    const hit = eco.hitTest(wx, wy);
    hoverRef.current = hit?.id ?? null;
    e.currentTarget.style.cursor = hit ? 'pointer' : 'crosshair';
  };

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const eco = ecoRef.current;
    if (!eco) return;
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    const hit = eco.hitTest(wx, wy);
    const plantHit = hit ? null : eco.plantHit(wx, wy);
    if (hit) select(hit.speciesId, hit.id);
    else if (plantHit) selectPlant(plantHit.id);
    else {
      selectPlant(null);
      if (!dragRef.current.moved) eco.nurture(wx, wy);
      select(null, null, false);
    }
    dragRef.current.moved = false;
  };

  const onSpawn = useCallback(
    async (prompt: string, creatorName: string, mode: 'creature' | 'flora' = 'creature') => {
      const eco = ecoRef.current;
      setBusy(true);
      setHero(false);
      if (mode === 'flora') {
        try {
          const spawnX = eco && rendererRef.current ? Math.min(0.97, Math.max(0.03, rendererRef.current.cam.cx / eco.W)) : undefined;
          const res = await fetch('/api/flora', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, creatorName: creatorName || undefined, spawnX }),
          });
          if (!res.ok) throw new Error('flora failed');
          const data = (await res.json()) as FloraSynthesizeResponse;
          const rec = data.flora;
          if (!rec?.id) throw new Error('no flora');
          if (eco) {
            let plant = eco.plants.find((p) => p.record?.id === rec.id) ?? null;
            if (!plant) plant = eco.addFlora(rec, { celebrate: true });
            eco.effects = eco.effects.filter((fx) => !(fx.kind === 'label' && fx.text === rec.name));
            if (plant && rendererRef.current) rendererRef.current.panX = plant.nx * eco.W;
            if (plant) selectPlant(plant.id);
          }
          if (data.event) pushEvent(data.event);
          return true;
        } catch {
          setToast('That seed did not take. Try describing the plant another way.');
          return false;
        } finally {
          setBusy(false);
        }
      }
      if (eco) eco.fx({ kind: 'ripple', x: rendererRef.current?.cam.cx ?? eco.W / 2, y: eco.H * 0.6, life: 1.4, color: '#9be7ff', size: 120 });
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
          if (!eco.hasSpecies(rec.id)) eco.addSpecies(rec, { founders: 4, celebrate: true });
          // the selected nametag replaces the floating spawn label (no stacked duplicate)
          eco.effects = eco.effects.filter((fx) => !(fx.kind === 'label' && fx.text === rec.name));
          const first = eco.firstOfSpecies(rec.id);
          if (first && rendererRef.current) rendererRef.current.panX = first.x;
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
    [pushEvent, select, selectPlant],
  );

  const triggerWorld = useCallback(
    (kind: WorldEventKind) => {
      const eco = ecoRef.current;
      if (!eco || eco.world) return;
      eco.triggerWorldEvent(kind, 15, rendererRef.current?.cam.cx);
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
    if (first && rendererRef.current) rendererRef.current.panX = first.x;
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
  const plant = selectedPlant != null && eco ? eco.plantById(selectedPlant) : null;
  const floraMap = new Map<string, { id: string; name: string; color: string; count: number }>();
  if (eco)
    for (const p of eco.plants) {
      if (!p.record) continue;
      const f = floraMap.get(p.record.id) ?? { id: p.record.id, name: p.record.name, color: p.record.traits.primaryColor || '#9be7ff', count: 0 };
      f.count++;
      floraMap.set(p.record.id, f);
    }
  const floraList = [...floraMap.values()];
  const onPickFlora = (id: string) => {
    const p = eco?.plants.find((q) => q.record?.id === id);
    if (!p || !eco) return;
    if (rendererRef.current) rendererRef.current.panX = p.nx * eco.W;
    selectPlant(p.id);
  };

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#060818] text-white">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block touch-none"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onPointerMove={onPointerMove}
        onClick={onClick}
        onWheel={onWheel}
      />

      <div
        className={`pointer-events-none absolute inset-x-0 top-[30%] z-[5] flex flex-col items-center px-6 text-center transition-all duration-1000 ${
          hero ? 'opacity-100' : 'translate-y-[-8px] opacity-0'
        }`}
        style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <div className="hero-scrim" aria-hidden />
        <h1 className="hero-title text-[clamp(28px,5vw,56px)] font-semibold leading-[1.05] tracking-tight text-white">
          Type any creature.
          <br />
          Watch it come alive.
        </h1>
        <p className="hero-sub mt-3 max-w-[520px] text-[clamp(13px,1.4vw,16px)] text-white/85">It hunts, breeds, or goes extinct in a world shared with everyone here.</p>
      </div>

      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-2">
        <div className="pointer-events-auto glass flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-4">
          <span className="logo-orb grid h-7 w-7 place-items-center rounded-full">
            <Leaf size={14} className="text-[#06281f]" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Vivaria</span>
          <span className="h-4 w-px bg-white/15" />
          <span className="text-[12.5px] tabular-nums text-white/70">
            <span className="hidden sm:inline">
              <b className="font-semibold text-white">{stats.species}</b> species ·{' '}
            </span>
            <b className="font-semibold text-white">{stats.alive}</b> alive ·{' '}
            <b className="font-semibold text-emerald-300">{online}</b> <span className="hidden sm:inline">online</span>
            <span className="sm:hidden">here</span>
          </span>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => ecoRef.current?.stepPhase()}
          title="Skip to the next time of day"
          className="pointer-events-auto glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium text-white/85 hover:text-white"
        >
          {clock.phase === 'Day' ? (
            <Sun size={14} className="text-amber-200" />
          ) : clock.phase === 'Night' ? (
            <Moon size={14} className="text-indigo-200" />
          ) : clock.phase === 'Dawn' ? (
            <Sunrise size={14} className="text-orange-200" />
          ) : (
            <Sunset size={14} className="text-pink-200" />
          )}
          <span className="hidden sm:inline">Day {clock.day} · </span>
          {clock.phase}
        </button>
        <button
          type="button"
          onClick={() => {
            const z = zoomRef.current === 1 ? 2 : 1;
            zoomRef.current = z;
            setZoom(z);
          }}
          title="Terrarium lens: zoom in on the selected creature"
          className="glass rounded-full px-3 py-1.5 text-[12.5px] font-semibold tabular-nums text-white/85 hover:text-white"
        >
          {zoom === 1 ? '1×' : '2×'}
        </button>
        </div>
        <div className="pointer-events-auto">
          <Chronicle events={events} now={now} />
        </div>
      </div>

      <div className="absolute right-3 top-[58px] z-10 flex items-center gap-2 sm:top-3">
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
        floraList={floraList}
        onPickFlora={onPickFlora}
      />

      {plant && (
        <FloraInspector
          key={plant.id}
          plant={plant}
          fruits={eco ? eco.fruitsOn(plant) : 0}
          onClose={() => selectPlant(null)}
          onNurture={() => eco?.nurturePlant(plant)}
        />
      )}

      <canvas
        ref={minimapRef}
        className="glass absolute bottom-[92px] right-3 z-10 hidden h-[48px] w-[230px] cursor-pointer rounded-xl sm:block"
        title="Biosphere map: click to travel"
        onPointerDown={(e) => {
          const r = rendererRef.current;
          const eco = ecoRef.current;
          if (!r || !eco) return;
          const rect = e.currentTarget.getBoundingClientRect();
          r.panV = 0;
          r.panX = ((e.clientX - rect.left) / rect.width) * eco.W;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.buttons) return;
          const r = rendererRef.current;
          const eco = ecoRef.current;
          if (!r || !eco) return;
          const rect = e.currentTarget.getBoundingClientRect();
          r.panX = ((e.clientX - rect.left) / rect.width) * eco.W;
        }}
      />

      <div className="absolute inset-x-0 bottom-5 z-10 flex flex-col items-center gap-2 px-3">
        {toast ? (
          <div className="glass rounded-full px-4 py-1.5 text-[12.5px] text-white/85">{toast}</div>
        ) : (
          <div className="rounded-full bg-[#0e102a]/40 px-3 py-1 text-[11.5px] text-white/50 backdrop-blur-sm">Drag to explore · click sky, foliage, or lagoon to nurture</div>
        )}
        <SpawnBar onSpawn={onSpawn} busy={busy} />
      </div>
    </main>
  );
}
