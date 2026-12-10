import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { sanitizeCreatureSvg } from '@/lib/svg-sanitizer';
import type {
  CreatureActivePeriod,
  CreatureAppendage,
  CreatureBodyShape,
  CreatureDiet,
  CreatureHabitat,
  CreatureLocomotion,
  CreaturePattern,
  CreatureRecord,
  CreatureTraits,
  CreatureZone,
  EcosystemEvent,
  SynthesizeRequest,
} from '@/lib/types';

const VALID_ACTIVE_PERIODS: CreatureActivePeriod[] = [
  'diurnal',
  'nocturnal',
  'crepuscular',
];
const VALID_HABITATS: CreatureHabitat[] = [
  'cloud_shelf',
  'fungi_grove',
  'meadow',
  'lagoon',
  'canopy',
];
const VALID_LOCOMOTIONS: CreatureLocomotion[] = [
  'walker',
  'flier',
  'swimmer',
  'amphibious',
];

const ipLastSpawnAt = new Map<string, number>();
const SYNTH_COOLDOWN_MS = 3000;

const VALID_DIETS: CreatureDiet[] = [
  'herbivore',
  'carnivore',
  'omnivore',
  'cloud-eater',
  'detritivore',
];
const VALID_ZONES: CreatureZone[] = ['sky', 'canopy', 'ground', 'water', 'any'];
const VALID_SHAPES: CreatureBodyShape[] = [
  'jelly',
  'crab',
  'serpent',
  'moth',
  'orb',
  'beetle',
  'blob',
  'spiky',
];
const VALID_PATTERNS: CreaturePattern[] = [
  'stripes',
  'spots',
  'glow',
  'rings',
  'solid',
];
const VALID_APPENDAGES: CreatureAppendage[] = [
  'tentacles',
  'legs',
  'wings',
  'fins',
  'spikes',
  'none',
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function pickValid<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof val === 'string') {
    const normalized = val.toLowerCase().trim() as T;
    if (allowed.includes(normalized)) return normalized;
  }
  return fallback;
}

function validHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
    return val.trim().toUpperCase();
  }
  return fallback;
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function spawnCoordsForZone(zone: CreatureZone): { x: number; y: number } {
  const x = Number((0.14 + Math.random() * 0.72).toFixed(3));
  let yMin = 0.22;
  let yMax = 0.78;
  switch (zone) {
    case 'sky':
      yMin = 0.1;
      yMax = 0.27;
      break;
    case 'canopy':
      yMin = 0.32;
      yMax = 0.56;
      break;
    case 'ground':
      yMin = 0.61;
      yMax = 0.74;
      break;
    case 'water':
      yMin = 0.78;
      yMax = 0.9;
      break;
    default:
      yMin = 0.22;
      yMax = 0.78;
  }
  const y = Number((yMin + Math.random() * (yMax - yMin)).toFixed(3));
  return { x, y };
}

interface Palette {
  primary: string;
  secondary: string;
  accent: string;
}

const PALETTES: Array<{ keywords: string[]; palette: Palette }> = [
  {
    keywords: ['neon', 'cyber', 'laser', 'electric', 'synth', 'rave', 'glow'],
    palette: { primary: '#00F5D4', secondary: '#FF2E93', accent: '#FFF3B0' },
  },
  {
    keywords: ['fire', 'lava', 'ember', 'flame', 'volcano', 'magma', 'spicy', 'red', 'crimson'],
    palette: { primary: '#FF595E', secondary: '#FF924C', accent: '#FFF1B8' },
  },
  {
    keywords: ['ice', 'frost', 'snow', 'crystal', 'glacier', 'arctic', 'cold', 'frozen'],
    palette: { primary: '#7DD3FC', secondary: '#E0F2FE', accent: '#FFFFFF' },
  },
  {
    keywords: ['gold', 'sun', 'solar', 'honey', 'amber', 'lemon', 'yellow', 'butter'],
    palette: { primary: '#FACC15', secondary: '#FB923C', accent: '#FEFCE8' },
  },
  {
    keywords: ['moss', 'forest', 'leaf', 'emerald', 'jade', 'fern', 'mint', 'green', 'lime', 'cactus'],
    palette: { primary: '#34D399', secondary: '#A3E635', accent: '#ECFDF5' },
  },
  {
    keywords: ['ocean', 'sea', 'aqua', 'coral', 'lagoon', 'tide', 'blue', 'azure', 'teal'],
    palette: { primary: '#22D3EE', secondary: '#3B82F6', accent: '#E0F2FE' },
  },
  {
    keywords: ['cosmic', 'star', 'galaxy', 'violet', 'purple', 'nebula', 'midnight', 'astral', 'moon'],
    palette: { primary: '#A855F7', secondary: '#6366F1', accent: '#F5D0FE' },
  },
  {
    keywords: ['pink', 'bubblegum', 'cotton', 'blossom', 'peach', 'berry', 'rose', 'pastel'],
    palette: { primary: '#F472B6', secondary: '#FDBA74', accent: '#FFF1F2' },
  },
  {
    keywords: ['shadow', 'void', 'obsidian', 'dark', 'ghost', 'phantom', 'ink', 'goth'],
    palette: { primary: '#6366F1', secondary: '#312E81', accent: '#C4B5FD' },
  },
];

const DEFAULT_PALETTES: Palette[] = [
  { primary: '#2DD4BF', secondary: '#818CF8', accent: '#F0FDFA' },
  { primary: '#FB7185', secondary: '#FBBF24', accent: '#FFF1F2' },
  { primary: '#38BDF8', secondary: '#C084FC', accent: '#F0F9FF' },
  { primary: '#4ADE80', secondary: '#22D3EE', accent: '#F0FDF4' },
  { primary: '#F472B6', secondary: '#A78BFA', accent: '#FDF2F8' },
];

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

function titleCase(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : '';
}

function buildFallbackName(prompt: string, shape: CreatureBodyShape, hash: number): string {
  const stopWords = new Set([
    'a', 'an', 'the', 'that', 'who', 'which', 'with', 'and', 'or', 'of', 'in',
    'on', 'at', 'to', 'for', 'eats', 'eat', 'eating', 'lives', 'live', 'loves',
    'love', 'likes', 'like', 'very', 'super', 'really', 'little', 'big', 'creature',
    'monster', 'animal', 'thing', 'into', 'from', 'around', 'through',
  ]);
  const tokens = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  const prefixes = ['Lumen', 'Nimbus', 'Velvet', 'Prism', 'Glimmer', 'Astra', 'Echo', 'Nova'];
  const shapeNouns: Record<CreatureBodyShape, string[]> = {
    jelly: ['Drifter', 'Medusa', 'Bell'],
    crab: ['Snapper', 'Scuttler', 'Pincer'],
    serpent: ['Coil', 'Ribbon', 'Viper'],
    moth: ['Flutter', 'Wing', 'Moth'],
    orb: ['Orb', 'Wisp', 'Pearl'],
    beetle: ['Shell', 'Roller', 'Scarab'],
    blob: ['Puff', 'Mochi', 'Squish'],
    spiky: ['Thorn', 'Urchin', 'Burr'],
  };

  if (tokens.length >= 2) {
    return `${titleCase(tokens[0])} ${titleCase(tokens[1])}`.slice(0, 32);
  }
  if (tokens.length === 1) {
    const noun = shapeNouns[shape][hash % shapeNouns[shape].length];
    return `${titleCase(tokens[0])} ${noun}`.slice(0, 32);
  }
  const prefix = prefixes[hash % prefixes.length];
  const noun = shapeNouns[shape][(hash >> 3) % shapeNouns[shape].length];
  return `${prefix} ${noun}`;
}

function synthesizeFallback(prompt: string): { name: string; traits: CreatureTraits } {
  const lower = prompt.toLowerCase();
  const h = hashString(lower);

  // Body shape
  let bodyShape: CreatureBodyShape = VALID_SHAPES[h % VALID_SHAPES.length];
  if (hasAny(lower, ['crab', 'lobster', 'crustacean', 'pincer', 'claw', 'shrimp'])) {
    bodyShape = 'crab';
  } else if (hasAny(lower, ['jelly', 'squid', 'octo', 'medusa', 'tentacle'])) {
    bodyShape = 'jelly';
  } else if (hasAny(lower, ['snake', 'serpent', 'dragon', 'eel', 'worm', 'wyrm', 'noodle'])) {
    bodyShape = 'serpent';
  } else if (hasAny(lower, ['moth', 'butterfly', 'bird', 'owl', 'bat', 'bee', 'fairy', 'wing', 'fly'])) {
    bodyShape = 'moth';
  } else if (hasAny(lower, ['beetle', 'bug', 'ant', 'turtle', 'snail', 'armadillo', 'shell', 'scarab'])) {
    bodyShape = 'beetle';
  } else if (hasAny(lower, ['spike', 'spiky', 'urchin', 'hedgehog', 'porcupine', 'cactus', 'puffer', 'thorn'])) {
    bodyShape = 'spiky';
  } else if (hasAny(lower, ['blob', 'slime', 'mochi', 'marshmallow', 'cloud', 'pudding', 'squish', 'cat', 'frog'])) {
    bodyShape = 'blob';
  } else if (hasAny(lower, ['orb', 'sphere', 'bubble', 'planet', 'star', 'eye', 'fish', 'wisp'])) {
    bodyShape = 'orb';
  }

  // Diet
  let diet: CreatureDiet = 'herbivore';
  if (hasAny(lower, ['cloud', 'mist', 'fog', 'vapor', 'sky', 'lightning', 'rain', 'thunder'])) {
    diet = 'cloud-eater';
  } else if (hasAny(lower, ['hunt', 'carniv', 'predator', 'fang', 'bite', 'devour', 'shark', 'wolf', 'apex', 'meat', 'eats other', 'vampire'])) {
    diet = 'carnivore';
  } else if (hasAny(lower, ['trash', 'rot', 'decay', 'scaveng', 'detrit', 'compost', 'crumb', 'bone', 'dust', 'recycl', 'mote'])) {
    diet = 'detritivore';
  } else if (hasAny(lower, ['everything', 'anything', 'omniv', 'hungry', 'chaotic', 'glutton', 'snack', 'pizza', 'coffee'])) {
    diet = 'omnivore';
  } else if (hasAny(lower, ['leaf', 'plant', 'flower', 'nectar', 'moss', 'spore', 'grass', 'herbiv', 'vegan', 'berry', 'algae'])) {
    diet = 'herbivore';
  } else {
    const cycle: CreatureDiet[] = ['herbivore', 'omnivore', 'cloud-eater', 'carnivore', 'detritivore'];
    diet = cycle[(h >> 2) % cycle.length];
  }

  // Zone
  let zone: CreatureZone = 'canopy';
  if (diet === 'cloud-eater' || hasAny(lower, ['sky', 'cloud', 'air', 'fly', 'wing', 'soar', 'heaven', 'star', 'wind'])) {
    zone = 'sky';
  } else if (hasAny(lower, ['water', 'sea', 'ocean', 'swim', 'pond', 'river', 'lagoon', 'deep', 'fish', 'coral', 'reef', 'aqua'])) {
    zone = 'water';
  } else if (diet === 'detritivore' || hasAny(lower, ['ground', 'soil', 'floor', 'burrow', 'moss', 'cave', 'rock', 'mud', 'walk'])) {
    zone = 'ground';
  } else if (hasAny(lower, ['tree', 'canopy', 'forest', 'jungle', 'mist', 'branch', 'float'])) {
    zone = 'canopy';
  } else if (hasAny(lower, ['everywhere', 'wander', 'nomad', 'roam'])) {
    zone = 'any';
  } else {
    zone = VALID_ZONES[(h >> 4) % VALID_ZONES.length];
  }

  // Appendage
  let appendage: CreatureAppendage = 'none';
  if (hasAny(lower, ['wing', 'moth', 'bird', 'butterfly', 'fairy', 'bat', 'fly'])) {
    appendage = 'wings';
  } else if (hasAny(lower, ['tentacle', 'jelly', 'octo', 'squid'])) {
    appendage = 'tentacles';
  } else if (hasAny(lower, ['fin', 'fish', 'swim', 'shark', 'eel', 'water', 'ocean'])) {
    appendage = 'fins';
  } else if (hasAny(lower, ['spike', 'thorn', 'urchin', 'cactus', 'spiky', 'quill'])) {
    appendage = 'spikes';
  } else if (hasAny(lower, ['crab', 'leg', 'beetle', 'spider', 'ant', 'scuttle'])) {
    appendage = 'legs';
  } else {
    const byShape: Record<CreatureBodyShape, CreatureAppendage> = {
      jelly: 'tentacles',
      crab: 'legs',
      serpent: 'fins',
      moth: 'wings',
      orb: 'fins',
      beetle: 'legs',
      blob: 'none',
      spiky: 'spikes',
    };
    appendage = byShape[bodyShape];
  }

  // Pattern
  let pattern: CreaturePattern = VALID_PATTERNS[(h >> 5) % VALID_PATTERNS.length];
  if (hasAny(lower, ['stripe', 'tiger', 'zebra', 'banded'])) pattern = 'stripes';
  else if (hasAny(lower, ['spot', 'polka', 'dot', 'speckle', 'freckle'])) pattern = 'spots';
  else if (hasAny(lower, ['glow', 'neon', 'biolum', 'luminous', 'radiant', 'electric', 'star'])) pattern = 'glow';
  else if (hasAny(lower, ['ring', 'ripple', 'halo', 'swirl'])) pattern = 'rings';

  // Palette
  let palette = DEFAULT_PALETTES[h % DEFAULT_PALETTES.length];
  for (const entry of PALETTES) {
    if (hasAny(lower, entry.keywords)) {
      palette = entry.palette;
      break;
    }
  }

  // Numeric stats with personality modifiers
  let speed = 4 + (h % 5);
  let size = 4 + ((h >> 3) % 4);
  let vision = 5 + ((h >> 6) % 4);
  let aggression = diet === 'carnivore' ? 8 : diet === 'omnivore' ? 5 : 2;
  let social = 5 + ((h >> 9) % 4);
  let reproduction = 6 + ((h >> 12) % 3);

  if (hasAny(lower, ['shy', 'timid', 'nervous', 'gentle', 'peaceful', 'sweet', 'kind'])) {
    aggression = 1;
    speed = Math.min(10, speed + 2);
  }
  if (hasAny(lower, ['fierce', 'angry', 'ferocious', 'bold', 'chaotic', 'spicy', 'feisty'])) {
    aggression = Math.min(10, aggression + 3);
  }
  if (hasAny(lower, ['tiny', 'mini', 'micro', 'smol', 'baby', 'little', 'pocket'])) {
    size = Math.max(2, size - 2);
    speed = Math.min(10, speed + 2);
    reproduction = Math.min(10, reproduction + 1);
  }
  if (hasAny(lower, ['giant', 'huge', 'massive', 'chonky', 'colossal', 'big', 'titan'])) {
    size = Math.min(10, size + 3);
    speed = Math.max(2, speed - 2);
  }
  if (hasAny(lower, ['fast', 'swift', 'speedy', 'zippy', 'turbo', 'hyper', 'caffeinated', 'dart'])) {
    speed = Math.min(10, speed + 3);
  }
  if (hasAny(lower, ['slow', 'sleepy', 'lazy', 'chill', 'calm', 'zen', 'dreamy'])) {
    speed = Math.max(2, speed - 2);
  }
  if (hasAny(lower, ['swarm', 'pack', 'flock', 'social', 'friendly', 'party'])) {
    social = Math.min(10, social + 3);
  }
  if (hasAny(lower, ['lonely', 'solitary', 'lone', 'hermit', 'mysterious'])) {
    social = Math.max(1, social - 3);
  }

  const name = buildFallbackName(prompt, bodyShape, h);
  const dietFlavor: Record<CreatureDiet, string> = {
    'cloud-eater': 'nibbles drifting sky-wisps',
    carnivore: 'stalks smaller neighbors in bursts',
    herbivore: 'grazes on luminous biosphere flora',
    detritivore: 'polishes fallen stardust motes into life',
    omnivore: 'samples whatever glowing snack floats past',
  };

  const habitat: CreatureHabitat =
    zone === 'sky'
      ? 'cloud_shelf'
      : zone === 'water'
        ? 'lagoon'
        : zone === 'ground'
          ? hasAny(lower, ['mushroom', 'fungi', 'moss', 'cave', 'rot', 'spore', 'beetle']) ||
            diet === 'detritivore'
            ? 'fungi_grove'
            : 'meadow'
          : hasAny(lower, ['flower', 'meadow', 'berry', 'grass', 'sun', 'pollen'])
            ? 'meadow'
            : 'canopy';

  const activePeriod: CreatureActivePeriod = hasAny(lower, [
    'night',
    'moon',
    'star',
    'shadow',
    'owl',
    'bat',
    'glow',
    'neon',
    'midnight',
    'phantom',
  ])
    ? 'nocturnal'
    : hasAny(lower, ['sun', 'solar', 'day', 'gold', 'morning', 'flower', 'rainbow'])
      ? 'diurnal'
      : hasAny(lower, ['dusk', 'dawn', 'twilight', 'mist', 'cloud'])
        ? 'crepuscular'
        : VALID_ACTIVE_PERIODS[(h >> 7) % VALID_ACTIVE_PERIODS.length];

  const preferredFoodMap: Record<CreatureDiet, Record<CreatureHabitat, string>> = {
    'cloud-eater': {
      cloud_shelf: 'drifting thunderhead wisps',
      canopy: 'high mist ribbons',
      meadow: 'morning dew clouds',
      fungi_grove: 'cool fog tendrils',
      lagoon: 'sea-spray vapor',
    },
    herbivore: {
      cloud_shelf: 'airborne nectar pollen',
      canopy: 'glowing canopy fronds',
      meadow: 'sunlit wildflower berries',
      fungi_grove: 'luminous mushroom caps',
      lagoon: 'swaying lagoon kelp',
    },
    carnivore: {
      cloud_shelf: 'unwary sky-flutterers',
      canopy: 'drifting canopy prey',
      meadow: 'darting meadow hoppers',
      fungi_grove: 'slow grove crawlers',
      lagoon: 'shimmering pond-gliders',
    },
    detritivore: {
      cloud_shelf: 'falling stardust crumbs',
      canopy: 'shed luminescent scales',
      meadow: 'fallen petal nectar',
      fungi_grove: 'ancient glowing spore-dust',
      lagoon: 'sunken reef pearls',
    },
    omnivore: {
      cloud_shelf: 'cloud dew & stray sparks',
      canopy: 'glowing berries & tiny drifters',
      meadow: 'wild berries & curious bugs',
      fungi_grove: 'fungi spores & nimble mites',
      lagoon: 'lagoon algae & shimmering bubbles',
    },
  };

  const locomotion: CreatureLocomotion =
    hasAny(lower, ['frog', 'toad', 'newt', 'salamander', 'turtle', 'otter', 'crocodile', 'amphib', 'serpent', 'snake', 'duck']) ||
    bodyShape === 'serpent'
      ? 'amphibious'
      : zone === 'sky' ||
          diet === 'cloud-eater' ||
          appendage === 'wings' ||
          bodyShape === 'moth' ||
          hasAny(lower, ['fly', 'wing', 'owl', 'bird', 'bat', 'bee', 'dragon', 'butterfly', 'soar', 'cloud', 'sky'])
        ? 'flier'
        : zone === 'water' ||
            habitat === 'lagoon' ||
            appendage === 'fins' ||
            bodyShape === 'jelly' ||
            bodyShape === 'orb' ||
            hasAny(lower, ['swim', 'fish', 'whale', 'shark', 'squid', 'octo', 'jelly', 'reef', 'lagoon', 'pond', 'ocean', 'sea'])
          ? 'swimmer'
          : 'walker';

  const traits: CreatureTraits = {
    diet,
    speed: clampInt(speed, 1, 10, 5),
    size: clampInt(size, 1, 10, 5),
    vision: clampInt(vision, 1, 10, 7),
    aggression: clampInt(aggression, 1, 10, 3),
    social: clampInt(social, 1, 10, 6),
    reproduction: clampInt(reproduction, 1, 10, 7),
    lifespanSec: clampInt(130 + (h % 90), 60, 240, 175),
    zone,
    bodyShape,
    primaryColor: palette.primary,
    secondaryColor: palette.secondary,
    accentColor: palette.accent,
    pattern,
    appendage,
    behaviorQuirk:
      aggression <= 2
        ? `Darts playfully away when startled, then ${dietFlavor[diet]}.`
        : aggression >= 7
          ? `Locks onto targets from afar and ${dietFlavor[diet]}.`
          : `Cruises the ${zone} currents and ${dietFlavor[diet]}.`,
    bio: `Born from "${prompt.slice(0, 72)}", this ${bodyShape} thrives in the ${habitat.replace('_', ' ')}.`,
    activePeriod,
    habitat,
    preferredFood: preferredFoodMap[diet][habitat],
    locomotion,
  };

  return { name, traits };
}

function sanitizeAIResult(
  raw: Record<string, unknown>,
  fallback: { name: string; traits: CreatureTraits }
): { name: string; traits: CreatureTraits } {
  const t = (raw.traits && typeof raw.traits === 'object'
    ? (raw.traits as Record<string, unknown>)
    : raw) as Record<string, unknown>;

  const name =
    typeof raw.name === 'string' && raw.name.trim().length > 0
      ? raw.name.trim().slice(0, 36)
      : fallback.name;

  const traits: CreatureTraits = {
    diet: pickValid(t.diet, VALID_DIETS, fallback.traits.diet),
    speed: clampInt(t.speed, 1, 10, fallback.traits.speed),
    size: clampInt(t.size, 1, 10, fallback.traits.size),
    vision: clampInt(t.vision, 1, 10, fallback.traits.vision),
    aggression: clampInt(t.aggression, 1, 10, fallback.traits.aggression),
    social: clampInt(t.social, 1, 10, fallback.traits.social),
    reproduction: clampInt(t.reproduction, 1, 10, fallback.traits.reproduction),
    lifespanSec: clampInt(t.lifespanSec, 60, 240, fallback.traits.lifespanSec),
    zone: pickValid(t.zone, VALID_ZONES, fallback.traits.zone),
    bodyShape: pickValid(t.bodyShape, VALID_SHAPES, fallback.traits.bodyShape),
    primaryColor: validHex(t.primaryColor, fallback.traits.primaryColor),
    secondaryColor: validHex(t.secondaryColor, fallback.traits.secondaryColor),
    accentColor: validHex(t.accentColor, fallback.traits.accentColor),
    pattern: pickValid(t.pattern, VALID_PATTERNS, fallback.traits.pattern),
    appendage: pickValid(t.appendage, VALID_APPENDAGES, fallback.traits.appendage),
    behaviorQuirk:
      typeof t.behaviorQuirk === 'string' && t.behaviorQuirk.trim().length > 0
        ? t.behaviorQuirk.trim().slice(0, 140)
        : fallback.traits.behaviorQuirk,
    bio:
      typeof t.bio === 'string' && t.bio.trim().length > 0
        ? t.bio.trim().slice(0, 160)
        : fallback.traits.bio,
    customSvg: sanitizeCreatureSvg(t.customSvg ?? raw.customSvg),
    activePeriod: pickValid(
      t.activePeriod,
      VALID_ACTIVE_PERIODS,
      fallback.traits.activePeriod ?? 'crepuscular'
    ),
    habitat: pickValid(
      t.habitat,
      VALID_HABITATS,
      fallback.traits.habitat ?? 'canopy'
    ),
    preferredFood:
      typeof t.preferredFood === 'string' && t.preferredFood.trim().length > 0
        ? t.preferredFood.trim().slice(0, 64)
        : fallback.traits.preferredFood,
    locomotion: pickValid(
      t.locomotion,
      VALID_LOCOMOTIONS,
      fallback.traits.locomotion ?? 'walker'
    ),
  };

  return { name, traits };
}

const SYSTEM_PROMPT = `You are the geneticist and vector illustrator for Vivaria, a panoramic cross-section miniature living terrarium (Fungi Ridge on left, Canopy Forest & Wildflower Meadow in center, Cutaway Lagoon on right) cycling smoothly between Golden Day and Deep Bioluminescent Night.
Convert the user's creature description into a whimsical, vivid, unmistakable species JSON object WITH grounded biology and a bespoke, ultra-crisp miniature vector illustration in customSvg.
Return ONLY valid JSON with this exact shape:
{
  "name": "Creative 2-3 word species name",
  "traits": {
    "diet": "herbivore" | "carnivore" | "omnivore" | "cloud-eater" | "detritivore",
    "speed": 1-10,
    "size": 1-10,
    "vision": 1-10,
    "aggression": 1-10,
    "social": 1-10,
    "reproduction": 1-10,
    "lifespanSec": 90-240,
    "zone": "sky" | "canopy" | "ground" | "water" | "any",
    "habitat": "cloud_shelf" | "fungi_grove" | "meadow" | "lagoon" | "canopy",
    "locomotion": "walker" | "flier" | "swimmer" | "amphibious",
    "activePeriod": "diurnal" | "nocturnal" | "crepuscular",
    "preferredFood": "short vivid 2-5 word diet phrase (e.g. 'thunderhead wisps', 'glowing fern berries', 'slow pond-gliders')",
    "bodyShape": "jelly" | "crab" | "serpent" | "moth" | "orb" | "beetle" | "blob" | "spiky",
    "primaryColor": "#RRGGBB (vivid, pops in both golden daylight and deep night)",
    "secondaryColor": "#RRGGBB",
    "accentColor": "#RRGGBB (bright luminous highlight)",
    "pattern": "stripes" | "spots" | "glow" | "rings" | "solid",
    "appendage": "tentacles" | "legs" | "wings" | "fins" | "spikes" | "none",
    "behaviorQuirk": "1 vivid sentence describing a charming or dramatic habit",
    "bio": "1 short poetic field-guide sentence",
    "customSvg": "<svg viewBox=\\"-50 -50 100 100\\">...</svg>"
  }
}
CRITICAL rules for biology & locomotion:
- Choose locomotion faithfully: ground beetles/crabs/mammals/blobs → "walker" (stays on dry hills/meadow); fish/jellies/sea creatures → "swimmer" (stays inside the lagoon water); moths/owls/birds/cloud-eaters/winged spirits → "flier" (soars in sky/canopy and perches on branches); frogs/serpents/otters/turtles → "amphibious" (walks dry land AND swims in the lagoon).
- Match activePeriod ("diurnal" | "nocturnal" | "crepuscular") naturally to the creature's vibe so day/night sleep vs hunting rhythms feel authentic and dramatic!
CRITICAL rules for ultra-crisp miniature customSvg readability:
- Must be a single clean <svg viewBox="-50 -50 100 100"> facing RIGHT (+x is front/head, -x is tail/back), centered at (0,0), boldly filling roughly -42..42 so it stays unmistakable even at miniature 18-32px scale!
- Use ONLY safe elements: svg, g, path, circle, ellipse, rect, polygon, polyline, line, defs, radialGradient, linearGradient, stop. NEVER use text, style, script, filter, image, or external URLs.
- Craft 10-15 bold, clean layered silhouettes with a crisp dark outer contour (stroke="#0B1220" stroke-opacity="0.78" stroke-width="2.2") PLUS bright luminous inner highlights so the creature reads crisply against BOTH bright Golden Day skies AND Deep Bioluminescent Night!
- Include clearly readable eyes facing right (+x) with bright white specular dots. Keep customSvg compact (under 2400 characters).`;

let gatewayAuthDisabled = false;

async function synthesizeWithAI(
  prompt: string,
  fallback: { name: string; traits: CreatureTraits }
): Promise<{ name: string; traits: CreatureTraits } | null> {
  // 1. OpenAI API Key: primary gpt-5.4-mini (sharp bespoke SVGs, fast with reasoning_effort: none),
  //    automatic fallback to gpt-4.1-mini before deterministic fallback.
  if (process.env.OPENAI_API_KEY) {
    const attempts: Array<{
      model: string;
      extra: Record<string, unknown>;
      timeoutMs: number;
    }> = [
      {
        model: process.env.OPENAI_MODEL ?? 'gpt-5.4-mini',
        extra: { reasoning_effort: 'none', max_completion_tokens: 1600 },
        timeoutMs: 10000,
      },
      {
        model: 'gpt-4.1-mini',
        extra: { temperature: 0.9, max_completion_tokens: 1600 },
        timeoutMs: 8000,
      },
    ];

    for (const attempt of attempts) {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: attempt.model,
            ...attempt.extra,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: `Invent this creature: ${prompt}` },
            ],
          }),
          signal: AbortSignal.timeout(attempt.timeoutMs),
        });
        if (res.ok) {
          const data = await res.json();
          const content = data?.choices?.[0]?.message?.content;
          if (typeof content === 'string') {
            const parsed = JSON.parse(content) as Record<string, unknown>;
            return sanitizeAIResult(parsed, fallback);
          }
        } else {
          console.warn(
            `[synthesize] OpenAI ${attempt.model} HTTP ${res.status}, trying fallback`
          );
        }
      } catch (err) {
        console.warn(`[synthesize] OpenAI ${attempt.model} error, trying fallback:`, err);
      }
    }
  }

  // 2. Gemini API Key (Google AI Studio)
  const geminiKey =
    process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ parts: [{ text: `Invent this creature: ${prompt}` }] }],
            generationConfig: {
              temperature: 0.9,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof content === 'string') {
          const parsed = JSON.parse(content) as Record<string, unknown>;
          return sanitizeAIResult(parsed, fallback);
        }
      }
    } catch (err) {
      console.warn('[synthesize] Gemini error, trying next fallback:', err);
    }
  }

  // 3. Vercel AI Gateway (explicit key or automatic Vercel OIDC token)
  const gatewayToken =
    process.env.AI_GATEWAY_API_KEY ??
    (gatewayAuthDisabled ? undefined : process.env.VERCEL_OIDC_TOKEN);
  if (gatewayToken) {
    try {
      const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gatewayToken}`,
        },
        body: JSON.stringify({
          model: process.env.AI_GATEWAY_MODEL ?? 'openai/gpt-4o-mini',
          temperature: 0.9,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `Invent this creature: ${prompt}` },
          ],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (typeof content === 'string') {
          const parsed = JSON.parse(content) as Record<string, unknown>;
          return sanitizeAIResult(parsed, fallback);
        }
      } else if (
        (res.status === 402 || res.status === 403) &&
        !process.env.AI_GATEWAY_API_KEY
      ) {
        gatewayAuthDisabled = true;
      }
    } catch (err) {
      console.warn('[synthesize] Vercel AI Gateway error, falling back:', err);
    }
  }

  return null;
}

export async function POST(request: NextRequest) {
  try {
    let body: Partial<SynthesizeRequest>;
    try {
      body = (await request.json()) as Partial<SynthesizeRequest>;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      request.headers.get('x-real-ip') ??
      'local';
    const now = Date.now();
    const lastSpawn = ipLastSpawnAt.get(clientIp) ?? 0;
    if (now - lastSpawn < SYNTH_COOLDOWN_MS) {
      return NextResponse.json(
        { error: 'Give the biosphere a moment — try releasing again in a couple seconds.' },
        { status: 429 }
      );
    }
    ipLastSpawnAt.set(clientIp, now);
    if (ipLastSpawnAt.size > 500) {
      for (const [k, ts] of ipLastSpawnAt) {
        if (now - ts > 30000) ipLastSpawnAt.delete(k);
      }
    }

    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    if (!rawPrompt) {
      return NextResponse.json(
        { error: 'Please describe a creature to bring to life.' },
        { status: 400 }
      );
    }

    const prompt = rawPrompt.slice(0, 200);
    const creatorName =
      typeof body.creatorName === 'string' && body.creatorName.trim().length > 0
        ? body.creatorName.trim().slice(0, 40)
        : 'Explorer';

    const fallback = synthesizeFallback(prompt);
    const aiResult = await synthesizeWithAI(prompt, fallback);
    const chosen = aiResult ?? fallback;
    const source: 'ai' | 'fallback' = aiResult ? 'ai' : 'fallback';

    const { x, y } = spawnCoordsForZone(chosen.traits.zone);
    const supabase = getSupabaseServerClient();

    const { data: creature, error: insertError } = await supabase
      .from('creatures')
      .insert({
        name: chosen.name,
        prompt,
        creator_name: creatorName,
        traits: chosen.traits,
        generation: 1,
        parent_id: null,
        spawn_x: x,
        spawn_y: y,
        status: 'alive',
        offspring_count: 0,
        meals_eaten: 0,
      })
      .select()
      .single();

    if (insertError || !creature) {
      console.error('[synthesize] Supabase insert error:', insertError);
      return NextResponse.json(
        { error: 'Failed to release creature into Vivaria.' },
        { status: 500 }
      );
    }

    const savedCreature = creature as CreatureRecord;
    const spawnMsg = `${savedCreature.name} emerged in the ${savedCreature.traits.zone} — "${prompt.slice(
      0,
      64
    )}"`;

    const { data: eventRow } = await supabase
      .from('ecosystem_events')
      .insert({
        event_type: 'spawn',
        creature_id: savedCreature.id,
        message: spawnMsg,
      })
      .select()
      .single();

    return NextResponse.json(
      {
        creature: savedCreature,
        event: (eventRow as EcosystemEvent | null) ?? null,
        source,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[synthesize] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not synthesize creature.' },
      { status: 500 }
    );
  }
}
