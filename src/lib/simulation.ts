import type { CreatureRecord, CreatureTraits, FloraRecord } from './types';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type Zone = CreatureTraits['zone'];
export type Diet = CreatureTraits['diet'];
export type ResourceKind = 'cloud' | 'flora' | 'detritus';
export type AgentState = 'wander' | 'forage' | 'hunt' | 'flee' | 'mate' | 'sleep';
export type Locomotion = 'walker' | 'flier' | 'swimmer' | 'amphibious';
export type DeathCause = 'starved' | 'old age' | 'eaten';

export interface Resource {
  id: number;
  kind: ResourceKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  value: number;
  age: number;
  life: number;
  phase: number;
  hue: number;
  plantId?: number;
}

export interface Agent {
  id: number;
  speciesId: string;
  name: string;
  traits: CreatureTraits;
  generation: number;
  seed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  r: number;
  energy: number;
  age: number;
  lifespan: number;
  breedCooldown: number;
  huntTimer: number;
  restTimer: number;
  wanderAngle: number;
  state: AgentState;
  lookX: number;
  lookY: number;
  phase: number;
  blinkTimer: number;
  blink: number;
  spawnT: number;
  eatFlash: number;
  loveFlash: number;
  meals: number;
  offspring: number;
  hue: number;
  dead: boolean;
}

export interface Species {
  id: string;
  record: CreatureRecord;
  alive: number;
  peak: number;
  births: number;
  deaths: number;
  meals: number;
  extinct: boolean;
  addedAt: number;
}

export type SimEvent =
  | { type: 'spawn'; species: Species; agents: Agent[] }
  | { type: 'birth'; species: Species; child: Agent; parent: Agent }
  | { type: 'hunt'; species: Species; hunter: Agent; prey: Agent; preySpecies: Species }
  | { type: 'death'; species: Species; agent: Agent; cause: DeathCause }
  | { type: 'extinct'; species: Species }
  | { type: 'revive'; species: Species }
  | { type: 'world'; kind: WorldEventKind }
  | { type: 'flora-meal'; plant: Plant }
  | { type: 'flora-seed'; plant: Plant; child: Plant };

export type WorldEventKind = 'cloud-bloom' | 'solar-flare' | 'night-chill';

export interface WorldState {
  kind: WorldEventKind;
  t: number;
  duration: number;
}

export const WORLD_EVENT_INFO: Record<WorldEventKind, { label: string; blurb: string }> = {
  'cloud-bloom': { label: 'Cloud Bloom', blurb: 'A feast drifts in. Grazers and cloud-eaters boom.' },
  'solar-flare': { label: 'Solar Flare', blurb: 'Scorching light. Everything burns energy twice as fast.' },
  'night-chill': { label: 'Night Chill', blurb: 'A frost settles. Creatures slow and food grows scarce.' },
};

export type EffectKind = 'ripple' | 'sparkle' | 'heart' | 'burst' | 'ghost' | 'label' | 'wisp' | 'bubbles' | 'spotlight';

export type PlantKind = 'mushroom' | 'tree' | 'fern' | 'flower' | 'bush' | 'kelp' | 'coral' | 'reed' | 'lily' | 'grass';

export interface Plant {
  id: number;
  kind: PlantKind;
  nx: number;
  depth: number;
  h: number;
  hue: number;
  bend: number;
  bendV: number;
  phase: number;
  bloom: number;
  age?: number;
  record?: FloraRecord;
  fruitTimer?: number;
  seedTimer?: number;
  meals?: number;
  seedlings?: number;
}

export type FloraStage = 'sprout' | 'thriving' | 'blooming' | 'ancient';
export function floraStageOf(p: Plant): FloraStage {
  const a = p.age ?? 999;
  return a < 20 ? 'sprout' : a < 70 ? 'thriving' : a < 160 ? 'blooming' : 'ancient';
}
export function floraScale(p: Plant) {
  if (!p.record) return 1;
  const st = floraStageOf(p);
  const a = p.age ?? 999;
  return st === 'sprout' ? 0.4 + 0.4 * (a / 20) : st === 'thriving' ? 0.8 + 0.2 * ((a - 20) / 50) : st === 'blooming' ? 1 : 1.1;
}
export const NATIVE_PLANT_NAMES: Record<string, [string, string]> = {
  mushroom: ['Glowcap Mushroom', 'A native bioluminescent fungus whose caps drop luminous spores for grazers.'],
  tree: ['Ancient Lumen Tree', 'A towering native canopy tree; its crown hides perching fliers and ripe glowfruit.'],
  fern: ['Starlit Fern', 'Curling fronds that store a little moonlight and feed meadow grazers.'],
  flower: ['Wild Glowbloom', 'A tiny native wildflower that opens wider when creatures pass by.'],
  bush: ['Berry Glade Shrub', 'A dense shrub heavy with soft pink berries.'],
  kelp: ['Ribbon Kelp', 'Native kelp that sways with the lagoon current and sheds edible algae.'],
  coral: ['Ember Coral', 'A native coral branch where swimmers tuck in to sleep.'],
  reed: ['Marsh Cattail', 'Shoreline reeds that shelter the marsh edge.'],
  lily: ['Moon Lily Pad', 'A floating pad with a single glowing blossom.'],
  grass: ['Meadow Grass', 'Soft native grass that ripples in the wind.'],
};

export type ActivePeriod = 'diurnal' | 'nocturnal' | 'crepuscular';
export type LifeStage = 'hatchling' | 'adult' | 'elder';
export type DayPhase = 'Dawn' | 'Day' | 'Dusk' | 'Night';

export const DAY_LENGTH = 100;
const PHASE_STARTS: [DayPhase, number][] = [
  ['Dawn', 0.94],
  ['Day', 0.06],
  ['Dusk', 0.42],
  ['Night', 0.56],
];

/** Optional v2 trait fields (added server-side); accessed defensively. */
export interface TraitExtras {
  activePeriod?: ActivePeriod;
  habitat?: string;
  preferredFood?: string;
  customSvg?: string;
}
export function extras(t: CreatureTraits): TraitExtras {
  return t as CreatureTraits & TraitExtras;
}
export function activePeriodOf(t: CreatureTraits): ActivePeriod {
  const v = extras(t).activePeriod;
  if (v === 'diurnal' || v === 'nocturnal' || v === 'crepuscular') return v;
  if (t.pattern === 'glow' || t.diet === 'cloud-eater') return 'nocturnal';
  if (t.aggression >= 7) return 'crepuscular';
  return 'diurnal';
}
export function lifeStageOf(a: Agent): LifeStage {
  const f = a.age / a.lifespan;
  return f < 0.2 ? 'hatchling' : f > 0.75 ? 'elder' : 'adult';
}
export function locomotionOf(t: CreatureTraits): Locomotion {
  const v = (t as CreatureTraits & { locomotion?: string }).locomotion;
  if (v === 'walker' || v === 'flier' || v === 'swimmer' || v === 'amphibious') return v;
  const hab = extras(t).habitat;
  if (t.zone === 'water' || hab === 'lagoon') return t.bodyShape === 'serpent' ? 'amphibious' : 'swimmer';
  if (t.zone === 'sky' || hab === 'cloud_shelf' || t.diet === 'cloud-eater') return 'flier';
  if (t.bodyShape === 'moth' || t.appendage === 'wings') return 'flier';
  if (t.zone === 'canopy' || hab === 'canopy') return t.bodyShape === 'crab' || t.bodyShape === 'beetle' ? 'walker' : 'flier';
  if (t.bodyShape === 'serpent') return 'amphibious';
  if (t.bodyShape === 'jelly' && t.appendage === 'fins') return 'swimmer';
  return 'walker';
}

export interface Effect {
  kind: EffectKind;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
  color2?: string;
  size: number;
  text?: string;
  agent?: Agent;
  x2?: number;
  y2?: number;
}

/* ------------------------------------------------------------------ */
/* Tunables                                                            */
/* ------------------------------------------------------------------ */

const CARRYING_CAPACITY = 88;
const POPULATION_FLOOR = 26;
const MIN_LIVING_SPECIES = 5;
const MAX_EFFECTS = 220;

export const ZONE_BANDS: Record<Zone, [number, number]> = {
  sky: [0.06, 0.32],
  canopy: [0.3, 0.6],
  ground: [0.66, 0.78],
  water: [0.8, 0.94],
  any: [0.08, 0.9],
};

/** Water surface (fraction of height) for the cutaway lagoon. */
export const WATER_FRAC = 0.77;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Cross-section terrain height (fraction of H) at normalised x: ridge → meadow → lagoon basin. */
export function terrainFrac(nx: number) {
  // ridge (0-.22) → forest (.22-.46) → meadow (.46-.65) → marsh (.65-.74) → deep lagoon (.74-1)
  const base = 0.665 + 0.02 * Math.sin(nx * 41 + 1) + 0.009 * Math.sin(nx * 97 + 2);
  const forest = smooth(0.18, 0.3, nx) * 0.035;
  const meadow = smooth(0.44, 0.56, nx) * 0.03;
  const marsh = smooth(0.64, 0.72, nx) * 0.035;
  const basin = smooth(0.72, 0.8, nx) * 0.2;
  return Math.min(0.955, base + forest + meadow + marsh + basin);
}

let SHORE_NX = 0.7;
for (let nx = 0.6; nx < 0.95; nx += 0.001) {
  if (terrainFrac(nx) >= WATER_FRAC) {
    SHORE_NX = nx;
    break;
  }
}
export const SHORE_FRAC = SHORE_NX;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const grounded0 = (loco: string, x: number, shoreX: number) => loco === 'walker' || (loco === 'amphibious' && x < shoreX);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hexToHsl(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [180, 70, 60];
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let hue = 0;
  let sat = 0;
  if (max !== min) {
    const d = max - min;
    sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) hue = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
  }
  return [hue, sat * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 100) / 100;
  l = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

export function shiftHue(hex: string, deg: number, dl = 0): string {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h + deg, s, l + dl);
}

function safeHex(c: unknown, fallback: string): string {
  return typeof c === 'string' && /^#?[0-9a-fA-F]{3,8}$/.test(c.trim())
    ? (c.trim().startsWith('#') ? c.trim() : `#${c.trim()}`)
    : fallback;
}

/** Fill in any missing / out-of-range trait values so AI output can never break the sim. */
export function normalizeTraits(t: Partial<CreatureTraits> | null | undefined): CreatureTraits {
  const src = (t ?? {}) as Partial<CreatureTraits>;
  const num = (v: unknown, d: number, lo = 1, hi = 10) =>
    clamp(typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || d, lo, hi);
  const pick = <T extends string>(v: unknown, opts: readonly T[], d: T): T =>
    (opts as readonly string[]).includes(v as string) ? (v as T) : d;
  return {
    ...(src as CreatureTraits),
    diet: pick(src.diet, ['herbivore', 'carnivore', 'omnivore', 'cloud-eater', 'detritivore'] as const, 'herbivore'),
    speed: num(src.speed, 5),
    size: num(src.size, 5),
    vision: num(src.vision, 5),
    aggression: num(src.aggression, 4),
    social: num(src.social, 5),
    reproduction: num(src.reproduction, 5),
    lifespanSec: num(src.lifespanSec, 140, 60, 240),
    zone: pick(src.zone, ['sky', 'canopy', 'ground', 'water', 'any'] as const, 'any'),
    bodyShape: pick(src.bodyShape, ['jelly', 'crab', 'serpent', 'moth', 'orb', 'beetle', 'blob', 'spiky'] as const, 'blob'),
    primaryColor: safeHex(src.primaryColor, '#7cf7d4'),
    secondaryColor: safeHex(src.secondaryColor, '#3a7bd5'),
    accentColor: safeHex(src.accentColor, '#ffe66d'),
    pattern: pick(src.pattern, ['stripes', 'spots', 'glow', 'rings', 'solid'] as const, 'solid'),
    appendage: pick(src.appendage, ['tentacles', 'legs', 'wings', 'fins', 'spikes', 'none'] as const, 'none'),
    behaviorQuirk: typeof src.behaviorQuirk === 'string' ? src.behaviorQuirk : '',
    bio: typeof src.bio === 'string' ? src.bio : '',
  } as CreatureTraits;
}

export function creatureRadius(size: number) {
  return 4.4 + size * 1.0;
}

/* ------------------------------------------------------------------ */
/* Ecosystem                                                           */
/* ------------------------------------------------------------------ */

export class Ecosystem {
  W: number;
  H: number;
  time = 0;
  agents: Agent[] = [];
  resources: Resource[] = [];
  effects: Effect[] = [];
  species = new Map<string, Species>();
  onEvent?: (e: SimEvent) => void;
  world: WorldState | null = null;
  plants: Plant[] = [];
  dayClock = DAY_LENGTH * 0.545;
  private warpTo: number | null = null;

  private nextId = 1;
  private floorTimer = 0;
  private reviveTimer = 0;

  constructor(W: number, H: number) {
    this.W = Math.max(320, W);
    this.H = Math.max(320, H);
    this.generatePlants();
    this.seedResources();
  }

  /* ---------------- plants ---------------- */

  private generatePlants() {
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const W = this.W;
    const plants: Plant[] = [];
    const add = (kind: PlantKind, nx: number, h: number, hue: number, depth = rnd() * 22) =>
      plants.push({ id: this.nextId++, kind, nx, depth, h, hue, bend: 0, bendV: 0, phase: rnd() * 10, bloom: 0 });
    const dens = clamp(W / 1440, 0.5, 4.2);
    const shore = SHORE_FRAC;
    const land = (a: number, b: number) => a + rnd() * (Math.min(b, shore - 0.02) - a);
    const lagoon = () => shore + 0.03 + rnd() * (0.99 - shore - 0.03);
    // Fungi ridge & misty hollow
    for (let i = 0; i < Math.round(8 * dens); i++) add('mushroom', land(0.005, 0.23), i % 3 === 0 ? 110 + rnd() * 90 : 30 + rnd() * 50, rnd() < 0.5 ? 265 : 175);
    for (let i = 0; i < Math.round(1 * dens); i++) add('tree', land(0.02, 0.2), 130 + rnd() * 50, 165);
    // Ancient canopy forest & vine grove
    for (let i = 0; i < Math.round(5 * dens); i++) add('tree', land(0.22, 0.46), 190 + rnd() * 120, 140 + rnd() * 50);
    for (let i = 0; i < Math.round(2 * dens); i++) add('mushroom', land(0.22, 0.46), 30 + rnd() * 40, 175);
    // Sunlit wildflower meadow & berry glade
    for (let i = 0; i < Math.round(1 * dens); i++) add('tree', land(0.48, 0.63), 150 + rnd() * 60, 120);
    for (let i = 0; i < Math.round(20 * dens); i++) add('flower', land(0.44, 0.7), 10 + rnd() * 22, [320, 50, 190, 280, 20][i % 5]);
    for (let i = 0; i < Math.round(8 * dens); i++) add('flower', land(0.0, 0.44), 10 + rnd() * 16, [320, 50, 190, 280, 20][i % 5]);
    for (let i = 0; i < Math.round(6 * dens); i++) add('bush', land(0.44, 0.66), 14 + rnd() * 14, 125 + rnd() * 35);
    for (let i = 0; i < Math.round(10 * dens); i++) add('fern', land(0, 0.5), 18 + rnd() * 28, 115 + rnd() * 45);
    for (let i = 0; i < Math.round(30 * dens); i++) add('grass', land(0, 0.74), 8 + rnd() * 14, 100 + rnd() * 50);
    // Shoreline reed marsh
    for (let i = 0; i < Math.round(8 * dens); i++) add('reed', 0.65 + rnd() * (shore - 0.65 + 0.01), 34 + rnd() * 34, 90 + rnd() * 30, 0);
    // Lagoon: lily pads, kelp, coral
    for (let i = 0; i < Math.round(7 * dens); i++) add('lily', lagoon(), 6 + rnd() * 5, [320, 50, 0][i % 3], 0);
    for (let i = 0; i < Math.round(16 * dens); i++) add('kelp', lagoon(), 40 + rnd() * 90, 150 + rnd() * 30, 0);
    for (let i = 0; i < Math.round(9 * dens); i++) add('coral', lagoon(), 14 + rnd() * 20, [330, 15, 285][i % 3], 0);
    plants.sort((a, b) => a.depth - b.depth);
    this.plants = plants;
  }

  plantBase(p: Plant): [number, number] {
    const x = p.nx * this.W;
    if (p.kind === 'lily') return [x, this.waterY];
    if (p.kind === 'kelp' || p.kind === 'coral') return [x, this.terrainY(x) + 3];
    if (p.kind === 'reed') return [x, Math.max(this.terrainY(x), this.waterY - 4) + 2];
    return [x, this.terrainY(x) + 3 + p.depth * 0.35];
  }

  plantTip(p: Plant): [number, number] {
    const [x, y] = this.plantBase(p);
    const h = p.h * this.scale;
    return [x + p.bend * h * 0.35, y - h];
  }

  private updatePlants(dt: number) {
    const daylight = this.daylight();
    const newPlants: Plant[] = [];
    for (const p of this.plants) {
      p.phase += dt;
      p.age = (p.age ?? 200) + dt;
      p.bloom = Math.max(0, p.bloom - dt * 0.15);
      if (p.record) {
        const ft = p.record.traits;
        const st = floraStageOf(p);
        if (st !== 'sprout') {
          p.fruitTimer = (p.fruitTimer ?? 0) + dt * (0.12 + (ft.growthRate ?? 5) * 0.035) * (0.5 + daylight + p.bloom);
          if (p.fruitTimer >= 1) {
            p.fruitTimer = 0;
            if (this.fruitsOn(p) < Math.max(2, Math.min(8, ft.maxFruits ?? 4))) this.growFruit(p);
          }
          if (st === 'blooming' || st === 'ancient') {
            p.seedTimer = (p.seedTimer ?? rand(20, 50)) - dt * (0.6 + daylight);
            if (p.seedTimer <= 0) {
              p.seedTimer = rand(40, 70);
              const kin = this.plants.filter((q) => q.record?.id === p.record!.id).length + newPlants.filter((q) => q.record?.id === p.record!.id).length;
              if ((p.seedlings ?? 0) < 3 && kin < 5) {
                const child = this.makeFloraPlant(p.record, clamp(p.nx + (Math.random() < 0.5 ? -1 : 1) * rand(0.006, 0.02), 0.01, 0.99), 0);
                if (child) {
                  newPlants.push(child);
                  p.seedlings = (p.seedlings ?? 0) + 1;
                  const [cx, cy] = this.plantBase(child);
                  this.fx({ kind: 'sparkle', x: cx, y: cy - 6, life: 1.2, color: ft.accentColor ?? '#c6ff7a', color2: '#ffffff', size: 22 });
                  this.onEvent?.({ type: 'flora-seed', plant: p, child });
                }
              }
            }
          }
        }
      }
      const [tx, ty] = this.plantTip(p);
      const reach = p.kind === 'tree' || p.kind === 'mushroom' ? 34 : 18;
      for (const a of this.agents) {
        const dx = a.x - tx;
        const dy = a.y - ty;
        if (dx * dx + dy * dy < reach * reach) p.bendV += a.vx * 0.012 * dt * 60 * (1 / Math.max(1, p.h / 60));
      }
      const k = p.kind === 'tree' ? 9 : 14;
      p.bendV += (-p.bend * k - p.bendV * 3.2) * dt;
      p.bend = clamp(p.bend + p.bendV * dt, -0.9, 0.9);
    }
    if (newPlants.length) this.plants.push(...newPlants);
  }

  /* ---------------- inventable flora ---------------- */

  private kindForCategory(c: string): PlantKind {
    switch (c) {
      case 'tree':
        return 'tree';
      case 'mushroom':
        return 'mushroom';
      case 'kelp':
        return 'kelp';
      case 'coral':
        return 'coral';
      case 'flower':
        return 'flower';
      default:
        return 'fern';
    }
  }

  private makeFloraPlant(rec: FloraRecord, nx: number, age: number): Plant | null {
    const t = rec.traits;
    const aquatic = t.category === 'kelp' || t.category === 'coral' || t.habitat === 'lagoon';
    if (aquatic) nx = clamp(Math.max(nx, SHORE_FRAC + 0.02), 0.01, 0.99);
    else nx = clamp(Math.min(nx, SHORE_FRAC - 0.015), 0.01, 0.99);
    const kind = this.kindForCategory(t.category);
    const mh = clamp(Number(t.maxHeight) || 5, 1, 10);
    const h = kind === 'tree' ? 120 + mh * 18 : kind === 'kelp' ? 50 + mh * 10 : 36 + mh * 9;
    const hue = (() => {
      const m = /^#?([0-9a-f]{6})/i.exec(t.primaryColor ?? '');
      if (!m) return 160;
      const n = parseInt(m[1], 16);
      const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (max === min) return 160;
      let hh = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
      hh *= 60;
      return (hh + 360) % 360;
    })();
    return { id: this.nextId++, kind, nx, depth: 1, h, hue, bend: 0, bendV: 1.2, phase: rand(0, 10), bloom: 0.6, age, record: rec, fruitTimer: 0.5, meals: 0, seedlings: 0 };
  }

  hasFlora(id: string) {
    return this.plants.some((p) => p.record?.id === id);
  }

  addFlora(rec: FloraRecord, opts: { celebrate?: boolean; age?: number; nx?: number } = {}): Plant | null {
    const nx = opts.nx ?? (typeof rec.spawn_x === 'number' ? (rec.spawn_x <= 1 ? rec.spawn_x : rec.spawn_x / this.W) : rand(0.05, 0.95));
    const p = this.makeFloraPlant(rec, nx, opts.age ?? 0);
    if (!p) return null;
    this.plants.push(p);
    if (opts.celebrate !== false) {
      const [bx, by] = this.plantBase(p);
      const col = rec.traits.primaryColor ?? '#9be7ff';
      this.fx({ kind: 'ripple', x: bx, y: by, life: 1.6, color: col, size: 90 });
      this.fx({ kind: 'sparkle', x: bx, y: by - 10, life: 1.4, color: rec.traits.accentColor ?? '#fff', color2: col, size: 50 });
      this.fx({ kind: 'label', x: bx, y: by - p.h * this.scale - 18, life: 6, color: col, size: 1, text: rec.name });
    }
    return p;
  }

  setFlora(list: FloraRecord[]) {
    for (const rec of list) {
      if (rec.status === 'withered' || this.hasFlora(rec.id)) continue;
      const p = this.addFlora(rec, { celebrate: false, age: rand(70, 150) });
      if (p) {
        const c = this.makeFloraPlant(rec, p.nx + (Math.random() < 0.5 ? -1 : 1) * rand(0.006, 0.015), rand(25, 60));
        if (c) this.plants.push(c);
      }
    }
  }

  fruitsOn(p: Plant) {
    let n = 0;
    for (const r of this.resources) if (r.plantId === p.id) n++;
    return n;
  }

  private growFruit(p: Plant) {
    const [tx, ty] = this.plantTip(p);
    const sc = floraScale(p);
    const h = p.h * this.scale * sc;
    const aquatic = p.kind === 'kelp' || p.kind === 'coral';
    const r = this.spawnResource(aquatic ? 'flora' : 'flora', tx + rand(-h * 0.25, h * 0.25), ty + h * rand(0.05, 0.45));
    r.plantId = p.id;
    r.value = 14 + (Number(p.record?.traits.fruitNutrition) || 5) * 2;
    r.hue = p.hue;
    r.life = 120;
    r.r = rand(2.6, 4);
  }

  nurturePlant(p: Plant) {
    p.bloom = 1;
    p.bendV += 3;
    const max = p.record ? Math.max(2, Math.min(8, p.record.traits.maxFruits ?? 4)) : 3;
    for (let i = 0; i < 3 && (p.record ? this.fruitsOn(p) < max : true); i++) {
      if (p.record) this.growFruit(p);
      else {
        const [tx, ty] = this.plantTip(p);
        this.spawnResource('flora', tx + rand(-14, 14), ty + rand(0, 20));
      }
    }
    const [tx, ty] = this.plantTip(p);
    this.fx({ kind: 'sparkle', x: tx, y: ty, life: 1.2, color: '#ffe66d', color2: '#c6ff7a', size: 50 });
  }

  plantHit(x: number, y: number): Plant | null {
    let best: Plant | null = null;
    let bestScore = Infinity;
    for (const p of this.plants) {
      if (p.kind === 'grass') continue;
      const [bx, by] = this.plantBase(p);
      const h = p.h * this.scale * floraScale(p);
      const halfW = Math.max(10, h * (p.kind === 'tree' ? 0.3 : 0.35));
      const tipX = bx + p.bend * h * 0.35;
      const midX = (bx + tipX) / 2;
      if (y > by + 6 || y < by - h - (p.kind === 'tree' ? h * 0.25 : 10)) continue;
      if (Math.abs(x - midX) > halfW) continue;
      const score = Math.abs(x - midX) + (p.record ? -1000 : 0) + (p.kind === 'tree' ? 30 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  plantById(id: number | null | undefined) {
    if (id == null) return null;
    return this.plants.find((p) => p.id === id) ?? null;
  }

  private plantsNear(x: number, y: number, radius: number, cb: (p: Plant, d: number) => void) {
    for (const p of this.plants) {
      const [tx, ty] = this.plantTip(p);
      const d = Math.hypot(tx - x, ty - y);
      if (d < radius) cb(p, d);
    }
  }

  /** Player nurtures the biosphere by clicking empty space. */
  nurture(x: number, y: number) {
    const H = this.H;
    if (y < H * 0.3) {
      const c = this.spawnResource('cloud', x, clamp(y, H * 0.05, H * 0.28));
      c.r = rand(14, 20);
      this.fx({ kind: 'ripple', x, y, life: 1, color: '#e6dcff', size: 50 });
    } else if (y < H * 0.82) {
      for (let i = 0; i < 6; i++) this.spawnResource('flora', x + rand(-36, 36), clamp(y + rand(-24, 24), H * 0.3, H * 0.8));
      this.plantsNear(x, y, 170, (p, d) => {
        p.bendV += (p.nx * this.W < x ? -1 : 1) * (3.5 * (1 - d / 170));
        p.bloom = Math.min(1, p.bloom + 0.6 * (1 - d / 170));
      });
      this.fx({ kind: 'sparkle', x, y, life: 0.9, color: '#c6ff7a', color2: '#ffe66d', size: 46 });
    } else {
      for (let i = 0; i < 5; i++) this.spawnResource('flora', x + rand(-30, 30), clamp(y + rand(-14, 14), H * 0.84, H * 0.97));
      this.plantsNear(x, y, 140, (p) => (p.bendV += rand(-2, 2)));
      this.fx({ kind: 'ripple', x, y, life: 1.4, color: '#8ff0ff', size: 70 });
      this.fx({ kind: 'ripple', x, y, life: 1.9, color: '#8ff0ff', size: 110 });
      this.fx({ kind: 'bubbles', x, y, life: 2.2, color: '#c8fbff', size: 30 });
    }
  }

  /* ---------------- day / night ---------------- */

  get dayFrac() {
    return (((this.dayClock / DAY_LENGTH) % 1) + 1) % 1;
  }

  /** 0 = deep night, 1 = noon. */
  daylight() {
    return clamp(0.5 + 0.95 * Math.sin(2 * Math.PI * this.dayFrac), 0, 1);
  }

  dayNumber() {
    return Math.floor(this.dayClock / DAY_LENGTH) + 1;
  }

  dayPhase(): DayPhase {
    const f = this.dayFrac;
    if (f >= 0.94 || f < 0.06) return 'Dawn';
    if (f < 0.42) return 'Day';
    if (f < 0.56) return 'Dusk';
    return 'Night';
  }

  /** Smoothly fast-forwards to the next phase (stage demo stepper). */
  stepPhase() {
    const order: DayPhase[] = ['Dawn', 'Day', 'Dusk', 'Night'];
    const next = order[(order.indexOf(this.dayPhase()) + 1) % 4];
    const start = PHASE_STARTS.find(([n]) => n === next)![1];
    let delta = start - this.dayFrac;
    if (delta <= 0.001) delta += 1;
    const into = next === 'Night' ? 0.08 : next === 'Day' ? 0.12 : 0.03;
    this.warpTo = this.dayClock + (delta + into) * DAY_LENGTH;
  }

  activity(t: CreatureTraits) {
    const d = this.daylight();
    switch (activePeriodOf(t)) {
      case 'nocturnal':
        return 0.6 + 0.5 * (1 - d);
      case 'crepuscular':
        return 0.65 + 0.5 * (1 - Math.abs(d - 0.5) * 2);
      default:
        return 0.6 + 0.5 * d;
    }
  }

  /* ---------------- world geometry ---------------- */

  get scale() {
    return clamp(Math.min(this.W, this.H) / 820, 0.6, 1.35);
  }

  terrainY(x: number) {
    return terrainFrac(clamp(x / this.W, 0, 1)) * this.H;
  }

  get waterY() {
    return WATER_FRAC * this.H;
  }

  get shoreX() {
    return SHORE_FRAC * this.W;
  }

  inWater(x: number, y: number) {
    return x > this.shoreX - 2 && y > this.waterY;
  }

  /** Which medium a point is in: used for reach checks. */
  medium(x: number, y: number): 'water' | 'ground' | 'air' {
    if (this.inWater(x, y)) return 'water';
    if (y > this.terrainY(x) - 30) return 'ground';
    return 'air';
  }

  canReach(loco: Locomotion, x: number, y: number) {
    const m = this.medium(x, y);
    if (loco === 'walker') return m === 'ground' && x < this.shoreX + 4;
    if (loco === 'swimmer') return m === 'water';
    if (loco === 'flier') return m !== 'water';
    return m !== 'air';
  }

  /** Keep a creature physically inside its habitat (no floating walkers, no flying fish). */
  constrain(a: Agent) {
    const loco = locomotionOf(a.traits);
    const W = this.W;
    const r = a.r;
    a.x = clamp(a.x, 6, W - 6);
    if (loco === 'walker' || (loco === 'amphibious' && a.x < this.shoreX)) {
      if (loco === 'walker' && a.x > this.shoreX - 6) {
        a.x = this.shoreX - 6;
        if (a.vx > 0) a.vx = -Math.abs(a.vx) * 0.5;
        a.wanderAngle = Math.PI - a.wanderAngle;
      }
      a.y = this.terrainY(a.x) - r * 0.75;
      a.vy = 0;
    } else if (loco === 'swimmer' || loco === 'amphibious') {
      const minX = this.shoreX + (loco === 'swimmer' ? 14 : 0);
      if (a.x < minX) {
        a.x = minX;
        if (a.vx < 0) a.vx = Math.abs(a.vx) * 0.5;
        a.wanderAngle = -a.wanderAngle + Math.PI;
      }
      const top = this.waterY + (loco === 'swimmer' ? r + 4 : -r * 0.4);
      const bottom = Math.max(top, this.terrainY(a.x) - r - 2);
      if (a.y < top) {
        a.y = top;
        if (a.vy < 0) a.vy *= -0.4;
      }
      if (a.y > bottom) {
        a.y = bottom;
        if (a.vy > 0) a.vy *= -0.4;
      }
    } else {
      const ceiling = this.H * 0.04 + r;
      const floor = Math.min(this.terrainY(a.x), this.waterY) - r - 4;
      if (a.y < ceiling) a.y = ceiling;
      if (a.y > floor) {
        a.y = floor;
        if (a.vy > 0) a.vy *= -0.3;
      }
    }
  }

  /** Rest spots: perches on tree crowns & mushroom caps. */
  perchNear(x: number, y: number): [number, number] | null {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const p of this.plants) {
      if (p.kind !== 'tree' && p.kind !== 'mushroom') continue;
      const [tx, ty] = this.plantTip(p);
      const py = p.kind === 'tree' ? ty - p.h * this.scale * 0.18 : ty - 6;
      const d = Math.hypot(tx - x, py - y);
      if (d < bd) {
        bd = d;
        best = [tx + ((p.id * 37) % 21) - 10, py];
      }
    }
    return best;
  }

  band(zone: Zone): [number, number] {
    const b = ZONE_BANDS[zone] ?? ZONE_BANDS.any;
    return [b[0] * this.H, b[1] * this.H];
  }

  resize(W: number, H: number) {
    W = Math.max(320, W);
    H = Math.max(320, H);
    const sx = W / this.W;
    const sy = H / this.H;
    if (Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3) return;
    for (const a of this.agents) {
      a.x *= sx;
      a.y *= sy;
    }
    for (const r of this.resources) {
      r.x *= sx;
      r.y *= sy;
    }
    for (const e of this.effects) {
      e.x *= sx;
      e.y *= sy;
    }
    this.W = W;
    this.H = H;
  }

  /* ---------------- species management ---------------- */

  hasSpecies(id: string) {
    return this.species.has(id);
  }

  getSpecies(id: string) {
    return this.species.get(id);
  }

  speciesList(): Species[] {
    return [...this.species.values()];
  }

  stats() {
    let living = 0;
    for (const s of this.species.values()) if (!s.extinct && s.alive > 0) living++;
    return { species: living, alive: this.agents.length, total: this.species.size };
  }

  /** Initial load: populate the tank from DB records (alive ones get founders). */
  setSpecies(records: CreatureRecord[]) {
    const alive = records.filter((r) => r.status !== 'extinct');
    const extinct = records.filter((r) => r.status === 'extinct');
    const living = alive.slice(0, 24);
    const founders = clamp(Math.round(66 / Math.max(1, living.length)), 4, 8);
    for (const rec of living) this.addSpecies(rec, { founders, celebrate: false, randomAge: true });
    for (const rec of extinct) {
      if (this.species.has(rec.id)) continue;
      this.species.set(rec.id, this.makeSpecies(rec, true));
    }
    // bespoke AI-drawn species are the showpiece: bring back a few lost ones
    const bespoke = extinct.filter((r) => typeof extras(normalizeTraits(r.traits)).customSvg === 'string').slice(0, 3);
    for (const rec of bespoke) this.revive(rec.id, false);
    // Make sure the world is never empty on second 0.
    if (this.stats().species < MIN_LIVING_SPECIES) {
      const pool = extinct.slice(0, MIN_LIVING_SPECIES - this.stats().species);
      for (const rec of pool) this.revive(rec.id, false);
    }
  }

  /** Silently removes placeholder (local-*) species once real data arrives. */
  clearLocal() {
    this.agents = this.agents.filter((a) => !a.speciesId.startsWith('local-'));
    for (const id of [...this.species.keys()]) if (id.startsWith('local-')) this.species.delete(id);
  }

  private makeSpecies(record: CreatureRecord, extinct = false): Species {
    const rec = { ...record, traits: normalizeTraits(record.traits) };
    return {
      id: rec.id,
      record: rec,
      alive: 0,
      peak: 0,
      births: 0,
      deaths: 0,
      meals: 0,
      extinct,
      addedAt: this.time,
    };
  }

  addSpecies(
    record: CreatureRecord,
    opts: { founders?: number; x?: number; y?: number; celebrate?: boolean; randomAge?: boolean } = {},
  ): Species {
    const existing = this.species.get(record.id);
    if (existing && !existing.extinct && existing.alive > 0) return existing;
    const sp = existing ?? this.makeSpecies(record);
    sp.extinct = false;
    sp.addedAt = this.time;
    this.species.set(sp.id, sp);

    const t = sp.record.traits;
    const [bt, bb] = this.band(t.zone);
    const nx = typeof opts.x === 'number' ? opts.x : typeof record.spawn_x === 'number' ? record.spawn_x : null;
    const ny = typeof opts.y === 'number' ? opts.y : typeof record.spawn_y === 'number' ? record.spawn_y : null;
    // spawn_x / spawn_y may be normalised (0..1) or absolute px.
    let cx = nx == null ? rand(this.W * 0.15, this.W * 0.85) : nx <= 1 ? nx * this.W : nx;
    let cy = ny == null ? rand(bt, bb) : ny <= 1 ? ny * this.H : ny;
    cx = clamp(cx, 40, this.W - 40);
    cy = clamp(cy, bt - 40, bb + 40);
    const loco0 = locomotionOf(t);
    if (loco0 === 'swimmer') cx = Math.max(cx, this.shoreX + 40 + Math.random() * (this.W - this.shoreX - 80));
    if (loco0 === 'walker' && cx > this.shoreX - 30) cx = rand(this.W * 0.05, this.shoreX - 40);

    const count = opts.founders ?? 3;
    const made: Agent[] = [];
    for (let i = 0; i < count; i++) {
      const a = this.createAgent(sp, cx + rand(-50, 50), cy + rand(-30, 30), sp.record.generation ?? 1, t);
      a.age = opts.randomAge ? rand(0.12, 0.5) * a.lifespan : a.lifespan * 0.2;
      made.push(a);
    }
    if (opts.celebrate !== false) {
      this.fx({ kind: 'ripple', x: cx, y: cy, life: 1.6, color: t.primaryColor, size: 140 });
      this.fx({ kind: 'ripple', x: cx, y: cy, life: 2.2, color: t.accentColor, size: 220 });
      this.fx({ kind: 'sparkle', x: cx, y: cy, life: 1.2, color: t.accentColor, color2: t.primaryColor, size: 70 });
      this.fx({ kind: 'label', x: cx, y: cy - 34, life: 6, color: t.primaryColor, size: 1, text: sp.record.name });
      this.fx({ kind: 'spotlight', x: cx, y: cy, life: 4, color: t.primaryColor, size: 90 });
    }
    this.onEvent?.({ type: 'spawn', species: sp, agents: made });
    return sp;
  }

  revive(id: string, celebrate = true) {
    const sp = this.species.get(id);
    if (!sp) return;
    sp.extinct = false;
    this.addSpecies(sp.record, { founders: 3, celebrate });
    this.onEvent?.({ type: 'revive', species: sp });
  }

  private createAgent(sp: Species, x: number, y: number, generation: number, traits: CreatureTraits): Agent {
    const a: Agent = {
      id: this.nextId++,
      speciesId: sp.id,
      name: sp.record.name,
      traits,
      generation,
      seed: hashString(sp.id) ^ (this.nextId * 2654435761),
      x: clamp(x, 10, this.W - 10),
      y: clamp(y, 10, this.H - 10),
      vx: rand(-20, 20),
      vy: rand(-10, 10),
      facing: Math.random() < 0.5 ? 1 : -1,
      r: creatureRadius(traits.size),
      energy: rand(60, 80),
      age: 0,
      lifespan: traits.lifespanSec * rand(0.85, 1.2),
      breedCooldown: rand(4, 10),
      huntTimer: 0,
      restTimer: 0,
      wanderAngle: rand(0, Math.PI * 2),
      state: 'wander',
      lookX: 1,
      lookY: 0,
      phase: rand(0, 100),
      blinkTimer: rand(1, 4),
      blink: 0,
      spawnT: 0,
      eatFlash: 0,
      loveFlash: 0,
      meals: 0,
      offspring: 0,
      hue: 0,
      dead: false,
    };
    this.constrain(a);
    this.agents.push(a);
    sp.alive++;
    sp.peak = Math.max(sp.peak, sp.alive);
    return a;
  }

  /* ---------------- resources ---------------- */

  private targetCounts() {
    const area = (this.W * this.H) / 10000;
    return {
      cloud: clamp(Math.round(this.W / 95), 8, 22),
      flora: clamp(Math.round(area * 0.95), 45, 120),
    };
  }

  private seedResources() {
    const tc = this.targetCounts();
    for (let i = 0; i < tc.cloud; i++) this.spawnResource('cloud');
    for (let i = 0; i < tc.flora; i++) this.spawnResource('flora');
  }

  private spawnResource(kind: ResourceKind, x?: number, y?: number) {
    const r: Resource = {
      id: this.nextId++,
      kind,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 4,
      value: 20,
      age: 0,
      life: 80,
      phase: rand(0, 100),
      hue: 0,
    };
    if (kind === 'cloud') {
      const [t, b] = this.band('sky');
      r.x = x ?? rand(0, this.W);
      r.y = y ?? rand(t, b - 10);
      r.vx = rand(5, 16) * (Math.random() < 0.5 ? 1 : -1);
      r.r = rand(10, 18);
      r.value = 30;
      r.life = 9999;
      r.hue = rand(250, 300);
    } else if (kind === 'flora') {
      const roll = Math.random();
      const zone: Zone = roll < 0.3 ? 'canopy' : roll < 0.75 ? 'ground' : 'water';
      const [t, b] = this.band(zone);
      r.x = x ?? rand(12, this.W - 12);
      r.y = y ?? rand(t, b);
      if (x == null && this.plants.length && Math.random() < 0.75) {
        const kinds: PlantKind[] = zone === 'canopy' ? ['tree', 'mushroom'] : zone === 'ground' ? ['bush', 'fern', 'flower', 'grass', 'mushroom'] : ['kelp', 'coral'];
        const pool = this.plants.filter((p) => kinds.includes(p.kind));
        if (pool.length) {
          const p = pool[Math.floor(Math.random() * pool.length)];
          const [tx, ty] = this.plantTip(p);
          const spread = p.kind === 'tree' ? 30 : p.kind === 'mushroom' ? 22 : 10;
          r.x = clamp(tx + rand(-spread, spread), 8, this.W - 8);
          r.y = clamp(ty + rand(-spread * 0.6, spread * 0.6), t - 30, b + 10);
        }
      }
      // land spores sit on the terrain surface; algae stay in the lagoon
      if (zone === 'ground' && x == null) {
        r.x = Math.min(r.x, this.shoreX - 8);
        r.y = Math.min(r.y, this.terrainY(r.x) - rand(3, 14));
        if (r.y < this.terrainY(r.x) - 40) r.y = this.terrainY(r.x) - rand(3, 14);
      }
      if (zone === 'water' && x == null) {
        r.x = rand(this.shoreX + 16, this.W - 10);
        r.y = rand(this.waterY + 10, Math.max(this.waterY + 12, this.terrainY(r.x) - 6));
      }
      r.r = rand(2, 4);
      r.value = 21;
      r.life = rand(50, 90);
      r.hue = zone === 'canopy' ? (Math.random() < 0.5 ? 300 : 190) : zone === 'ground' ? rand(85, 140) : rand(170, 200);
    } else {
      r.x = x ?? rand(0, this.W);
      r.y = y ?? rand(0, this.H);
      r.vx = rand(-6, 6);
      r.vy = rand(4, 12);
      r.r = rand(2, 3.5);
      r.value = 26;
      r.life = rand(35, 55);
      r.hue = rand(25, 45);
    }
    this.resources.push(r);
    return r;
  }

  /* ---------------- effects ---------------- */

  fx(e: Omit<Effect, 't'>) {
    if (this.effects.length > MAX_EFFECTS) this.effects.splice(0, this.effects.length - MAX_EFFECTS);
    this.effects.push({ ...e, t: 0 });
  }

  /* ---------------- diet logic ---------------- */

  private foodValue(diet: Diet, kind: ResourceKind): number {
    switch (diet) {
      case 'herbivore':
        return kind === 'flora' ? 1 : 0;
      case 'cloud-eater':
        return kind === 'cloud' ? 1 : kind === 'flora' ? 0.25 : 0;
      case 'omnivore':
        return kind === 'flora' ? 0.85 : kind === 'detritus' ? 0.7 : 0;
      case 'detritivore':
        return kind === 'detritus' ? 1.3 : kind === 'flora' ? 0.55 : 0;
      case 'carnivore':
        return kind === 'detritus' ? 0.45 : 0;
    }
    return 0;
  }

  private canHunt(h: Agent, p: Agent): boolean {
    if (h.speciesId === p.speciesId || p.dead || p.spawnT < 2.5) return false;
    // refuge: the last few of a species hide well, so predation alone rarely wipes a species out
    const psp = this.species.get(p.speciesId);
    if (psp && psp.alive <= 1) return false;
    if (!this.canReach(locomotionOf(h.traits), p.x, p.y)) return false;
    const ht = h.traits;
    if (ht.diet === 'carnivore') return p.traits.size <= ht.size + (ht.aggression >= 8 ? 3 : 1.5);
    if (ht.diet === 'omnivore') return h.energy < 45 && p.traits.size <= ht.size - 1.5 && ht.aggression >= 4;
    return false;
  }

  private isThreat(me: Agent, o: Agent): boolean {
    if (o.speciesId === me.speciesId || o.dead) return false;
    if (this.canHunt(o, me) && (o.state === 'hunt' || o.traits.aggression >= 6)) return true;
    // shy creatures avoid anything noticeably bigger
    return me.traits.aggression <= 3 && o.traits.size >= me.traits.size + 2;
  }

  /* ---------------- main step ---------------- */

  step(dtRaw: number) {
    const dt = clamp(dtRaw, 0, 0.05);
    if (dt <= 0) return;
    this.time += dt;
    const s = this.scale;
    const W = this.W;
    const H = this.H;
    const agents = this.agents;
    const total = agents.length;

    const wm = this.worldMods();
    let carnivores = 0;
    for (const a of agents) if (a.traits.diet === 'carnivore') carnivores++;
    const carnivoreHeavy = carnivores > total * 0.28;

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.dead) continue;
      const t = a.traits;
      a.age += dt;
      a.spawnT += dt;
      a.phase += dt * (0.6 + t.speed * 0.12);
      a.breedCooldown -= dt;
      a.eatFlash = Math.max(0, a.eatFlash - dt * 2);
      a.loveFlash = Math.max(0, a.loveFlash - dt * 1.2);
      a.restTimer = Math.max(0, a.restTimer - dt);

      // blinking
      a.blinkTimer -= dt;
      if (a.blinkTimer <= 0) {
        a.blink = 1;
        a.blinkTimer = rand(2, 5.5);
      }
      a.blink = Math.max(0, a.blink - dt * 7);

      const vision = (60 + t.vision * 20) * s;
      const stage = lifeStageOf(a);
      const maxSpeed = (20 + t.speed * 8) * s * wm.speed * this.activity(t) * (stage === 'elder' ? 0.78 : 1);
      const loco = locomotionOf(t);
      let [bt, bb] = this.band(t.zone);
      if (loco === 'swimmer') [bt, bb] = [this.waterY + 12, this.H * 0.92];
      if (loco === 'flier' && t.zone !== 'sky' && t.zone !== 'canopy') [bt, bb] = [this.H * 0.1, this.H * 0.56];

      let dx = 0;
      let dy = 0;
      let speedMul = 0.45;
      a.state = 'wander';
      const d0 = this.daylight();
      const period = activePeriodOf(t);
      const offCycle = period === 'diurnal' ? d0 < 0.22 : period === 'nocturnal' ? d0 > 0.62 : d0 > 0.9;

      // --- wander
      a.wanderAngle += rand(-1, 1) * 2.2 * dt;
      dx += Math.cos(a.wanderAngle) * 0.6;
      dy += Math.sin(a.wanderAngle) * 0.35;

      if (a.y >= bt && a.y <= bb) dy += (((bt + bb) / 2 - a.y) / Math.max(20, (bb - bt) / 2)) * 0.12;

      // --- walls
      const m = 40;
      if (a.x < m) dx += (m - a.x) / m * 1.6;
      if (a.x > W - m) dx -= (a.x - (W - m)) / m * 1.6;
      if (a.y < m) dy += (m - a.y) / m * 1.6;
      if (a.y > H - 18) dy -= 1.6;

      // --- neighbours: threats, prey, mates, flock
      let threat: Agent | null = null;
      let threatD = Infinity;
      let prey: Agent | null = null;
      let preyD = Infinity;
      let mate: Agent | null = null;
      let mateD = Infinity;
      let cx = 0;
      let cy = 0;
      let avx = 0;
      let avy = 0;
      let flockN = 0;
      let sepX = 0;
      let sepY = 0;
      const readyToBreed =
        a.breedCooldown <= 0 &&
        a.age > 6 &&
        stage !== 'hatchling' &&
        !(t.diet === 'carnivore' && carnivoreHeavy) &&
        a.energy > (t.diet === 'carnivore' ? 80 : 64) &&
        (total < CARRYING_CAPACITY || (this.species.get(a.speciesId)?.alive ?? 0) < 5) &&
        total < CARRYING_CAPACITY + 10;

      for (let j = 0; j < agents.length; j++) {
        if (i === j) continue;
        const o = agents[j];
        if (o.dead) continue;
        const ox = o.x - a.x;
        const oy = o.y - a.y;
        const d2 = ox * ox + oy * oy;
        if (d2 > vision * vision) continue;
        const d = Math.sqrt(d2) || 0.001;

        const minD = a.r + o.r + (o.speciesId === a.speciesId ? 20 : 6);
        if (d < minD) {
          sepX -= (ox / d) * (minD - d) / minD;
          sepY -= (oy / d) * (minD - d) / minD;
        }

        if (o.speciesId === a.speciesId) {
          if (t.social >= 6 && d < 110 * s) {
            cx += o.x;
            cy += o.y;
            avx += o.vx;
            avy += o.vy;
            flockN++;
          }
          if (readyToBreed && o.breedCooldown <= 0 && o.age > 6 && o.energy > 55 && d < mateD) {
            mate = o;
            mateD = d;
          }
        } else {
          if (d < vision * 0.75 && d < threatD && this.isThreat(a, o)) {
            threat = o;
            threatD = d;
          }
          if (a.restTimer <= 0 && d < preyD && this.canHunt(a, o)) {
            prey = o;
            preyD = d;
          }
        }
      }

      dx += sepX * 3;
      dy += sepY * 2.2;

      if (flockN > 0) {
        cx /= flockN;
        cy /= flockN;
        const fd = Math.hypot(cx - a.x, cy - a.y) || 1;
        dx += ((cx - a.x) / fd) * 0.45 * (t.social / 10);
        dy += ((cy - a.y) / fd) * 0.45 * (t.social / 10);
        const av = Math.hypot(avx, avy) || 1;
        dx += (avx / av) * 0.35;
        dy += (avy / av) * 0.35;
      }

      let lookTX = a.x + a.vx;
      let lookTY = a.y + a.vy;

      const hungry = a.energy < (t.diet === 'carnivore' ? 58 : 85);
      const sleepy = offCycle && a.energy > 28 && !threat;

      if (sleepy) {
        a.state = 'sleep';
        speedMul = 0.12;
        dx *= 0.2;
        dy *= 0.2;
        if (loco === 'flier') {
          const perch = this.perchNear(a.x, a.y);
          if (perch) {
            const pd = Math.hypot(perch[0] - a.x, perch[1] - a.y);
            if (pd > 5) {
              dx += ((perch[0] - a.x) / pd) * 2;
              dy += ((perch[1] - a.y) / pd) * 2;
              speedMul = 0.55;
            } else {
              a.x = perch[0];
              a.y = perch[1];
              a.vx *= 0.5;
              a.vy *= 0.5;
              speedMul = 0;
              a.blink = 1;
            }
          }
        } else {
          if (loco === 'swimmer') dy += 0.6;
          a.blink = 1;
        }
      } else if (threat) {
        a.state = 'flee';
        const fx = a.x - threat.x;
        const fy = a.y - threat.y;
        const fd = Math.hypot(fx, fy) || 1;
        dx += (fx / fd) * 2.8;
        dy += (fy / fd) * 2.8;
        speedMul = 1.2;
        lookTX = threat.x;
        lookTY = threat.y;
      } else if (mate && readyToBreed) {
        a.state = 'mate';
        dx += ((mate.x - a.x) / mateD) * 1.8;
        dy += ((mate.y - a.y) / mateD) * 1.8;
        speedMul = 0.75;
        lookTX = mate.x;
        lookTY = mate.y;
        if (mateD < a.r + mate.r + 6) this.breed(a, mate);
      } else if (prey && hungry) {
        a.state = 'hunt';
        a.huntTimer += dt;
        dx += ((prey.x - a.x) / preyD) * 2.4;
        dy += ((prey.y - a.y) / preyD) * 2.4;
        speedMul = 1.28;
        lookTX = prey.x;
        lookTY = prey.y;
        if (preyD < a.r + prey.r * 0.8 + (loco === 'walker' ? 6 : 0)) {
          this.eat(a, prey);
          a.huntTimer = 0;
        } else if (a.huntTimer > 5) {
          a.huntTimer = 0;
          a.restTimer = 4;
        }
      } else {
        a.huntTimer = 0;
        if (hungry) {
          // forage nearest edible resource
          let best: Resource | null = null;
          let bestScore = Infinity;
          for (const r of this.resources) {
            const v = this.foodValue(t.diet, r.kind);
            if (v <= 0) continue;
            if (r.kind !== 'cloud' && !this.canReach(loco, r.x, r.y)) continue;
            if (r.kind === 'cloud' && loco !== 'flier') continue;
            const d = Math.hypot(r.x - a.x, r.y - a.y);
            const reach = r.kind === 'cloud' ? vision * 1.8 : vision;
            if (d > reach) continue;
            const score = d / v;
            if (score < bestScore) {
              bestScore = score;
              best = r;
            }
          }
          if (best) {
            a.state = 'forage';
            const d = Math.hypot(best.x - a.x, best.y - a.y) || 1;
            dx += ((best.x - a.x) / d) * 1.7;
            dy += ((best.y - a.y) / d) * 1.7;
            speedMul = a.energy < 30 ? 0.95 : 0.72;
            lookTX = best.x;
            lookTY = best.y;
            if (best.kind === 'cloud' && d < a.r + best.r + 26) {
              if (a.eatFlash <= 0.2) {
                const v = this.foodValue(t.diet, best.kind);
                a.energy = Math.min(100, a.energy + 11 * v);
                a.meals++;
                a.eatFlash = 1;
                const sp = this.species.get(a.speciesId);
                if (sp) sp.meals++;
                best.r -= 2.2;
                if (best.r < 6) best.life = 0;
                this.fx({ kind: 'wisp', x: best.x, y: best.y, x2: a.x, y2: a.y, life: 0.9, color: '#efe6ff', size: 6 });
              }
            } else if (d < a.r + best.r + 2 || (grounded0(loco, a.x, this.shoreX) && Math.abs(best.x - a.x) < a.r + 3 && Math.abs(best.y - a.y) < a.r + 18)) {
              const v = this.foodValue(t.diet, best.kind);
              a.energy = Math.min(100, a.energy + best.value * v);
              a.meals++;
              a.eatFlash = 1;
              const sp = this.species.get(a.speciesId);
              if (sp) sp.meals++;
              best.life = 0;
              if (best.plantId != null) {
                const host = this.plants.find((q) => q.id === best!.plantId);
                if (host) {
                  host.meals = (host.meals ?? 0) + 1;
                  this.onEvent?.({ type: 'flora-meal', plant: host });
                }
              }
              this.fx({ kind: 'sparkle', x: best.x, y: best.y, life: 0.7, color: t.accentColor, color2: '#ffffff', size: 12 + a.r });
              this.plantsNear(best.x, best.y, 40, (p) => (p.bendV += (Math.random() - 0.5) * 2));
            }
          }
        }
        // lonely breeding (budding) if no partner around for a while
        if (readyToBreed && !mate && a.breedCooldown < -8) this.breed(a, null);
      }

      // --- steering (walkers move along the ground only)
      const grounded = loco === 'walker' || (loco === 'amphibious' && a.x < this.shoreX);
      if (grounded) {
        dy = 0;
        if (Math.abs(dx) < 0.15) dx = Math.cos(a.wanderAngle) >= 0 ? 0.4 : -0.4;
      } else {
        // zone preference for fliers / swimmers
        if (a.y < bt) dy += Math.min(1.6, (bt - a.y) / 40);
        else if (a.y > bb) dy -= Math.min(1.6, (a.y - bb) / 40);
      }
      const dl = Math.hypot(dx, dy) || 1;
      const desiredSpeed = Math.min(maxSpeed * speedMul, maxSpeed * 1.3);
      const tvx = (dx / dl) * desiredSpeed;
      const tvy = (dy / dl) * desiredSpeed;
      const turn = Math.min(1, dt * (1.8 + t.speed * 0.35));
      a.vx += (tvx - a.vx) * turn;
      a.vy += (tvy - a.vy) * turn;
      a.x = clamp(a.x + a.vx * dt, 4, W - 4);
      a.y = clamp(a.y + a.vy * dt, 4, H - 4);
      if (a.state !== 'sleep' || speedMul > 0) this.constrain(a);
      if (Math.abs(a.vx) > 4) a.facing = a.vx > 0 ? 1 : -1;

      const lx = lookTX - a.x;
      const ly = lookTY - a.y;
      const ll = Math.hypot(lx, ly) || 1;
      a.lookX += (lx / ll - a.lookX) * Math.min(1, dt * 6);
      a.lookY += (ly / ll - a.lookY) * Math.min(1, dt * 6);

      // --- metabolism
      const effort = a.state === 'hunt' || a.state === 'flee' ? 1.45 : a.state === 'sleep' ? 0.4 : 1;
      a.energy -= (0.85 + t.size * 0.12 + t.speed * 0.09) * effort * wm.drain * dt;

      if (a.energy <= 0) this.kill(a, 'starved');
      else if (a.age >= a.lifespan) this.kill(a, 'old age');
    }

    // purge dead
    if (agents.some((a) => a.dead)) this.agents = agents.filter((a) => !a.dead);

    if (this.warpTo != null) {
      this.dayClock = Math.min(this.warpTo, this.dayClock + dt * 28);
      if (this.dayClock >= this.warpTo) this.warpTo = null;
    } else this.dayClock += dt;
    this.updatePlants(dt);
    this.updateWorld(dt);
    this.updateResources(dt);
    this.updateEffects(dt);
    this.guardrails(dt);
  }

  /* ---------------- world events ---------------- */

  worldIntensity(): number {
    const w = this.world;
    if (!w) return 0;
    const fadeIn = Math.min(1, w.t / 1.5);
    const fadeOut = Math.min(1, (w.duration - w.t) / 2.5);
    return Math.max(0, Math.min(fadeIn, fadeOut));
  }

  private worldMods() {
    const k = this.worldIntensity();
    const kind = this.world?.kind;
    return {
      speed: kind === 'night-chill' ? 1 - 0.45 * k : kind === 'solar-flare' ? 1 + 0.25 * k : 1,
      drain: kind === 'solar-flare' ? 1 + 1.1 * k : kind === 'night-chill' ? 1 + 0.35 * k : kind === 'cloud-bloom' ? 1 - 0.3 * k : 1,
      flora: kind === 'cloud-bloom' ? 1 + 2.5 * k : kind === 'night-chill' ? 1 - 0.75 * k : kind === 'solar-flare' ? 1 - 0.3 * k : 1,
    };
  }

  triggerWorldEvent(kind: WorldEventKind, duration = 15, cx = this.W / 2) {
    this.world = { kind, t: 0, duration };
    const info = WORLD_EVENT_INFO[kind];
    const color = kind === 'cloud-bloom' ? '#ffb3e6' : kind === 'solar-flare' ? '#ffb347' : '#a8d8ff';
    this.fx({ kind: 'ripple', x: cx, y: this.H * 0.45, life: 2.2, color, size: this.H * 0.9 });
    this.fx({ kind: 'label', x: cx, y: this.H * 0.4, life: 4.5, color, size: 1.25, text: info.label });
    if (kind === 'cloud-bloom') {
      for (let i = 0; i < 12; i++) this.spawnResource('cloud');
      for (let i = 0; i < 40; i++) this.spawnResource('flora');
    }
    this.onEvent?.({ type: 'world', kind });
  }

  private updateWorld(dt: number) {
    const w = this.world;
    if (!w) return;
    w.t += dt;
    if (w.kind === 'cloud-bloom' && Math.random() < 3 * dt) this.spawnResource('flora');
    if (w.t >= w.duration) this.world = null;
  }

  private breed(a: Agent, partner: Agent | null) {
    const sp = this.species.get(a.speciesId);
    if (!sp) return;
    const underdog = sp.alive < 5;
    if (this.agents.length >= CARRYING_CAPACITY + (underdog ? 10 : 0)) return;
    const t = a.traits;
    const speciesCap = t.diet === 'carnivore' ? 10 : 20;
    if (sp.alive >= speciesCap) {
      a.breedCooldown = 6;
      return;
    }
    const cooldown = (t.diet === 'carnivore' ? 30 : 22) - t.reproduction * 1.6;
    a.breedCooldown = cooldown * rand(0.9, 1.2);
    a.energy -= 30;
    a.loveFlash = 1;
    if (partner) {
      partner.breedCooldown = cooldown * rand(0.9, 1.2);
      partner.energy -= 15;
      partner.loveFlash = 1;
    }
    const litter = (t.reproduction >= 8 && this.agents.length < CARRYING_CAPACITY - 4) || (underdog && this.agents.length < CARRYING_CAPACITY + 8) ? 2 : 1;
    const mx = partner ? (a.x + partner.x) / 2 : a.x;
    const my = partner ? (a.y + partner.y) / 2 : a.y;
    for (let k = 0; k < litter; k++) {
      const hue = rand(-14, 14);
      const childTraits: CreatureTraits = {
        ...t,
        primaryColor: shiftHue(t.primaryColor, hue),
        secondaryColor: shiftHue(t.secondaryColor, hue * 0.8),
        accentColor: shiftHue(t.accentColor, hue * 0.5),
        size: clamp(t.size + rand(-0.4, 0.4), 1, 10),
      };
      const gen = Math.max(a.generation, partner?.generation ?? 0) + 1;
      const child = this.createAgent(sp, mx + rand(-12, 12), my + rand(-12, 12), gen, childTraits);
      child.energy = 50;
      child.breedCooldown = rand(10, 16);
      child.r = creatureRadius(childTraits.size);
      child.hue = a.hue + hue;
      a.offspring++;
      sp.births++;
      this.onEvent?.({ type: 'birth', species: sp, child, parent: a });
    }
    this.fx({ kind: 'heart', x: mx, y: my - a.r, life: 1.6, color: '#ff7eb6', color2: t.accentColor, size: 10 });
    this.fx({ kind: 'sparkle', x: mx, y: my, life: 1, color: '#ffd1e8', color2: t.primaryColor, size: 34 });
  }

  private eat(h: Agent, p: Agent) {
    const sp = this.species.get(h.speciesId);
    const psp = this.species.get(p.speciesId);
    h.energy = Math.min(100, h.energy + 38 + p.r * 1.2);
    h.meals++;
    h.eatFlash = 1;
    h.restTimer = 10 - h.traits.aggression * 0.5; // digesting
    if (sp) sp.meals++;
    this.fx({ kind: 'burst', x: p.x, y: p.y, life: 0.9, color: '#ff6b6b', color2: p.traits.primaryColor, size: 40 + p.r });
    if (sp && psp) this.onEvent?.({ type: 'hunt', species: sp, hunter: h, prey: p, preySpecies: psp });
    this.kill(p, 'eaten');
  }

  private kill(a: Agent, cause: DeathCause) {
    if (a.dead) return;
    a.dead = true;
    const sp = this.species.get(a.speciesId);
    this.fx({ kind: 'ghost', x: a.x, y: a.y, life: 1.6, color: a.traits.primaryColor, size: a.r, agent: { ...a } });
    const motes = cause === 'eaten' ? 1 : 2 + Math.floor(a.traits.size / 4);
    for (let k = 0; k < motes; k++) this.spawnResource('detritus', a.x + rand(-10, 10), a.y + rand(-8, 8));
    if (cause === 'old age') {
      for (let k = 0; k < 4; k++) this.spawnResource('flora', a.x + rand(-30, 30), clamp(a.y + rand(-20, 20), this.H * 0.3, this.H * 0.97));
      this.plantsNear(a.x, a.y, 150, (p, d) => (p.bloom = Math.min(1, p.bloom + 0.8 * (1 - d / 150))));
      if (a.x < this.shoreX - 10) {
        this.plants.push({ id: this.nextId++, kind: 'flower', nx: a.x / this.W, depth: 4, h: 16, hue: 50, bend: 0, bendV: 1.5, phase: 0, bloom: 1 });
        if (this.plants.length > 260) {
          const idx = this.plants.findIndex((p) => p.kind === 'flower' && p.bloom === 0);
          if (idx >= 0) this.plants.splice(idx, 1);
        }
      }
      this.fx({ kind: 'sparkle', x: a.x, y: a.y, life: 1.4, color: '#ffe8a3', color2: '#c6ff7a', size: 40 });
    }
    if (!sp) return;
    sp.alive = Math.max(0, sp.alive - 1);
    sp.deaths++;
    this.onEvent?.({ type: 'death', species: sp, agent: a, cause });
    if (sp.alive === 0 && !sp.extinct) {
      // a species cannot vanish in its first few seconds (protects fresh spawns)
      if (this.time - sp.addedAt < 4) {
        const t = sp.record.traits;
        const [bt, bb] = this.band(t.zone);
        this.createAgent(sp, rand(60, this.W - 60), rand(bt, bb), a.generation, t);
        return;
      }
      sp.extinct = true;
      this.fx({ kind: 'label', x: a.x, y: a.y - 30, life: 4.5, color: '#9aa4b8', size: 0.85, text: `${sp.record.name} went extinct` });
      this.onEvent?.({ type: 'extinct', species: sp });
    }
  }

  private updateResources(dt: number) {
    const W = this.W;
    let clouds = 0;
    let flora = 0;
    for (const r of this.resources) {
      r.age += dt;
      r.phase += dt;
      if (r.kind === 'cloud') {
        clouds++;
        r.x += r.vx * dt;
        if (r.x < -40) r.x = W + 40;
        if (r.x > W + 40) r.x = -40;
      } else if (r.kind === 'detritus') {
        r.x += r.vx * dt;
        if (r.y < this.terrainY(r.x) - 3) r.y += r.vy * dt * (this.inWater(r.x, r.y) ? 0.4 : 1);
        r.vx *= 1 - dt * 0.5;
      } else {
        flora++;
        r.y += Math.sin(r.phase * 0.8) * 2 * dt;
      }
    }
    this.resources = this.resources.filter((r) => r.age < r.life && r.life > 0);
    const tc = this.targetCounts();
    // regenerate: steady trickle + faster when depleted
    const wm = this.worldMods();
    const floraRate = (3.5 + Math.max(0, tc.flora - flora) * 0.12) * wm.flora * (0.55 + 0.8 * this.daylight());
    const cloudRate = 0.4 + Math.max(0, tc.cloud - clouds) * 0.25;
    if (flora < tc.flora * 1.15 && Math.random() < floraRate * dt) this.spawnResource('flora');
    if (flora < tc.flora * 0.6 && Math.random() < floraRate * dt) this.spawnResource('flora');
    if (clouds < tc.cloud && Math.random() < cloudRate * dt) {
      const left = Math.random() < 0.5;
      const c = this.spawnResource('cloud', left ? -30 : W + 30);
      c.vx = Math.abs(c.vx) * (left ? 1 : -1);
    }
  }

  private updateEffects(dt: number) {
    for (const e of this.effects) e.t += dt;
    if (this.effects.some((e) => e.t >= e.life)) this.effects = this.effects.filter((e) => e.t < e.life);
  }

  private guardrails(dt: number) {
    // 1. population floor: immigrants of the rarest living species keep the tank alive
    this.floorTimer -= dt;
    if (this.agents.length < POPULATION_FLOOR && this.floorTimer <= 0) {
      this.floorTimer = 1.4;
      const living = this.speciesList().filter((s) => !s.extinct && s.alive > 0);
      if (living.length) {
        living.sort((a, b) => a.alive - b.alive);
        const sp = living[0];
        const t = sp.record.traits;
        const [bt, bb] = this.band(t.zone);
        const fromLeft = Math.random() < 0.5;
        const a = this.createAgent(sp, fromLeft ? 12 : this.W - 12, rand(bt, bb), sp.record.generation ?? 1, t);
        a.vx = (fromLeft ? 1 : -1) * 40;
      }
    }
    // 2. biodiversity floor: if too few species survive, a lost one is rediscovered
    this.reviveTimer -= dt;
    if (this.reviveTimer <= 0) {
      this.reviveTimer = 6;
      if (this.stats().species < MIN_LIVING_SPECIES) {
        const lost = this.speciesList().filter((s) => s.extinct);
        if (lost.length) this.revive(lost[Math.floor(Math.random() * lost.length)].id, true);
      }
    }
  }

  /* ---------------- queries ---------------- */

  hitTest(x: number, y: number): Agent | null {
    let best: Agent | null = null;
    let bestD = Infinity;
    for (const a of this.agents) {
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < a.r + 14 && d < bestD) {
        best = a;
        bestD = d;
      }
    }
    return best;
  }

  agentById(id: number | null | undefined) {
    if (id == null) return null;
    return this.agents.find((a) => a.id === id) ?? null;
  }

  firstOfSpecies(speciesId: string) {
    return this.agents.find((a) => a.speciesId === speciesId) ?? null;
  }
}
