import { connection, NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { sanitizeFloraSvg } from '@/lib/svg-sanitizer';
import type {
  CreatureHabitat,
  EcosystemEvent,
  FloraCategory,
  FloraPatchRequest,
  FloraRecord,
  FloraSynthesizeRequest,
  FloraTraits,
} from '@/lib/types';

const VALID_CATEGORIES: FloraCategory[] = [
  'tree',
  'mushroom',
  'fern',
  'kelp',
  'coral',
  'flower',
  'vine',
];
const VALID_HABITATS: CreatureHabitat[] = [
  'cloud_shelf',
  'fungi_grove',
  'meadow',
  'lagoon',
  'canopy',
];
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const ipLastFloraAt = new Map<string, number>();
const FLORA_COOLDOWN_MS = 3000;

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

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

function titleCase(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : '';
}

function defaultSpawnXForHabitat(habitat: CreatureHabitat): number {
  let min = 0.25;
  let max = 0.62;
  switch (habitat) {
    case 'fungi_grove':
      min = 0.05;
      max = 0.21;
      break;
    case 'cloud_shelf':
      min = 0.14;
      max = 0.28;
      break;
    case 'canopy':
      min = 0.24;
      max = 0.45;
      break;
    case 'meadow':
      min = 0.47;
      max = 0.66;
      break;
    case 'lagoon':
      min = 0.76;
      max = 0.95;
      break;
  }
  return Number((min + Math.random() * (max - min)).toFixed(3));
}

function synthesizeFloraFallback(prompt: string): {
  name: string;
  traits: FloraTraits;
} {
  const lower = prompt.toLowerCase();
  const h = hashString(lower);

  let category: FloraCategory = VALID_CATEGORIES[h % VALID_CATEGORIES.length];
  if (hasAny(lower, ['mushroom', 'fungi', 'shroom', 'toadstool', 'morel', 'cap', 'spore'])) {
    category = 'mushroom';
  } else if (hasAny(lower, ['kelp', 'seaweed', 'algae', 'seagrass', 'ribbon'])) {
    category = 'kelp';
  } else if (hasAny(lower, ['coral', 'reef', 'anemone', 'polyp'])) {
    category = 'coral';
  } else if (hasAny(lower, ['tree', 'oak', 'willow', 'pine', 'bonsai', 'baobab', 'sakura', 'palm'])) {
    category = 'tree';
  } else if (hasAny(lower, ['vine', 'ivy', 'creeper', 'tendril', 'hanging', 'moss'])) {
    category = 'vine';
  } else if (hasAny(lower, ['fern', 'frond', 'bush', 'shrub', 'bramble', 'cactus'])) {
    category = 'fern';
  } else if (hasAny(lower, ['flower', 'blossom', 'orchid', 'lotus', 'lily', 'rose', 'tulip', 'daisy', 'bloom'])) {
    category = 'flower';
  }

  let habitat: CreatureHabitat = 'meadow';
  if (category === 'kelp' || category === 'coral' || hasAny(lower, ['water', 'lagoon', 'sea', 'ocean', 'pond', 'underwater', 'reef'])) {
    habitat = 'lagoon';
  } else if (category === 'mushroom' || hasAny(lower, ['fungi', 'ridge', 'hollow', 'cave', 'dark', 'shadow'])) {
    habitat = 'fungi_grove';
  } else if (category === 'tree' || hasAny(lower, ['forest', 'canopy', 'tall', 'wood'])) {
    habitat = 'canopy';
  } else if (hasAny(lower, ['cloud', 'sky', 'float', 'air', 'mist', 'cliff'])) {
    habitat = 'cloud_shelf';
  } else {
    habitat = 'meadow';
  }

  const palettes = [
    { keywords: ['crystal', 'ice', 'glass', 'frost', 'cyan', 'aqua'], p: '#38BDF8', s: '#A5F3FC', a: '#F0F9FF' },
    { keywords: ['fire', 'ember', 'sun', 'gold', 'amber', 'flame', 'solar'], p: '#FB923C', s: '#FACC15', a: '#FEF9C3' },
    { keywords: ['pink', 'rose', 'sakura', 'berry', 'blossom', 'magenta', 'coral'], p: '#F472B6', s: '#FB7185', a: '#FFF1F2' },
    { keywords: ['violet', 'purple', 'star', 'moon', 'cosmic', 'galaxy', 'lantern'], p: '#A855F7', s: '#6366F1', a: '#F3E8FF' },
    { keywords: ['emerald', 'jade', 'moss', 'forest', 'mint', 'leaf', 'green'], p: '#34D399', s: '#A3E635', a: '#ECFDF5' },
  ];
  let primaryColor = '#2DD4BF';
  let secondaryColor = '#818CF8';
  let accentColor = '#F0FDFA';
  for (const pal of palettes) {
    if (hasAny(lower, pal.keywords)) {
      primaryColor = pal.p;
      secondaryColor = pal.s;
      accentColor = pal.a;
      break;
    }
  }

  const stop = new Set([
    'a', 'an', 'the', 'that', 'with', 'and', 'of', 'in', 'on', 'for', 'plant', 'flora',
  ]);
  const tokens = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));
  const name =
    tokens.length >= 2
      ? `${titleCase(tokens[0])} ${titleCase(tokens[1])}`.slice(0, 34)
      : tokens.length === 1
        ? `${titleCase(tokens[0])} ${titleCase(category)}`.slice(0, 34)
        : `Lumen ${titleCase(category)}`;

  const traits: FloraTraits = {
    category,
    habitat,
    growthRate: clampInt(5 + (h % 5), 1, 10, 7),
    maxHeight: clampInt(
      category === 'tree' || category === 'kelp' ? 8 : 5 + ((h >> 2) % 4),
      1,
      10,
      6
    ),
    bioluminescence: clampInt(6 + ((h >> 4) % 5), 1, 10, 8),
    fruitNutrition: clampInt(6 + ((h >> 6) % 4), 1, 10, 7),
    maxFruits: clampInt(4 + ((h >> 8) % 4), 2, 8, 5),
    fruitType:
      category === 'mushroom'
        ? 'glowing spore pearls'
        : category === 'kelp'
          ? 'shimmering air-pods'
          : category === 'coral'
            ? 'luminous reef nectar'
            : 'radiant dewberries',
    pollinationStyle:
      habitat === 'lagoon'
        ? 'drifting underwater currents'
        : 'twilight breeze & passing moths',
    primaryColor,
    secondaryColor,
    accentColor,
    quirk: `Sways softly and chimes with glowing pollen whenever curious creatures pass nearby.`,
    bio: `Rooted from "${prompt.slice(0, 68)}", this ${category} enriches the ${habitat.replace('_', ' ')}.`,
  };

  return { name, traits };
}

function sanitizeFloraAI(
  raw: Record<string, unknown>,
  fallback: { name: string; traits: FloraTraits }
): { name: string; traits: FloraTraits } {
  const t = (raw.traits && typeof raw.traits === 'object'
    ? (raw.traits as Record<string, unknown>)
    : raw) as Record<string, unknown>;

  const name =
    typeof raw.name === 'string' && raw.name.trim().length > 0
      ? raw.name.trim().slice(0, 36)
      : fallback.name;

  const traits: FloraTraits = {
    category: pickValid(t.category, VALID_CATEGORIES, fallback.traits.category),
    habitat: pickValid(t.habitat, VALID_HABITATS, fallback.traits.habitat),
    growthRate: clampInt(t.growthRate, 1, 10, fallback.traits.growthRate),
    maxHeight: clampInt(t.maxHeight, 1, 10, fallback.traits.maxHeight),
    bioluminescence: clampInt(
      t.bioluminescence,
      1,
      10,
      fallback.traits.bioluminescence
    ),
    fruitNutrition: clampInt(
      t.fruitNutrition,
      1,
      10,
      fallback.traits.fruitNutrition
    ),
    maxFruits: clampInt(t.maxFruits, 2, 8, fallback.traits.maxFruits),
    fruitType:
      typeof t.fruitType === 'string' && t.fruitType.trim().length > 0
        ? t.fruitType.trim().slice(0, 48)
        : fallback.traits.fruitType,
    pollinationStyle:
      typeof t.pollinationStyle === 'string' &&
      t.pollinationStyle.trim().length > 0
        ? t.pollinationStyle.trim().slice(0, 60)
        : fallback.traits.pollinationStyle,
    primaryColor: validHex(t.primaryColor, fallback.traits.primaryColor),
    secondaryColor: validHex(t.secondaryColor, fallback.traits.secondaryColor),
    accentColor: validHex(t.accentColor, fallback.traits.accentColor),
    quirk:
      typeof t.quirk === 'string' && t.quirk.trim().length > 0
        ? t.quirk.trim().slice(0, 140)
        : fallback.traits.quirk,
    bio:
      typeof t.bio === 'string' && t.bio.trim().length > 0
        ? t.bio.trim().slice(0, 160)
        : fallback.traits.bio,
    customSvg: sanitizeFloraSvg(t.customSvg ?? raw.customSvg),
  };

  return { name, traits };
}

const FLORA_SYSTEM_PROMPT = `You are the master botanist and vector illustrator for Vivaria, a panoramic miniature living terrarium cycling smoothly between Golden Day and Deep Bioluminescent Night.
Convert the user's plant/flora prompt into a whimsical, vivid botanical species JSON object WITH a bespoke, rooted vector illustration in customSvg.
Return ONLY valid JSON with this exact shape:
{
  "name": "Creative 2-3 word botanical species name",
  "traits": {
    "category": "tree" | "mushroom" | "fern" | "kelp" | "coral" | "flower" | "vine",
    "habitat": "cloud_shelf" | "fungi_grove" | "meadow" | "lagoon" | "canopy",
    "growthRate": 1-10,
    "maxHeight": 1-10,
    "bioluminescence": 1-10,
    "fruitNutrition": 1-10,
    "maxFruits": 2-8,
    "fruitType": "vivid 2-4 word fruit/spore name",
    "pollinationStyle": "short 3-6 word pollination habit",
    "primaryColor": "#RRGGBB",
    "secondaryColor": "#RRGGBB",
    "accentColor": "#RRGGBB",
    "quirk": "1 charming sentence about how this plant interacts with creatures or light",
    "bio": "1 short poetic botanical field-guide sentence",
    "customSvg": "<svg viewBox=\\"-50 -90 100 100\\">...</svg>"
  }
}
CRITICAL rules for rooted botanical customSvg:
- Must be a single clean <svg viewBox="-50 -90 100 100"> where (0, 0) is the ROOT BASE anchored into the soil/lagoon floor and the plant grows UPWARD from y=0 up to y=-84 (within x=-44..44)!
- Use ONLY safe elements: svg, g, path, circle, ellipse, rect, polygon, polyline, line, defs, radialGradient, linearGradient, stop. NEVER use text, style, script, filter, image, or external URLs.
- Craft 10-16 lush, unmistakable botanical shapes (curving stems/trunks rooted cleanly at y=0, layered glowing fronds/petals/mushroom caps/coral fans/kelp ribbons, tiny glowing fruit/spore buds).
- DUAL DAY/NIGHT CONTRAST: Include subtle dark contours (stroke="#0B1220" stroke-opacity="0.7" stroke-width="1.8") PLUS luminous glowing accents so it pops in BOTH Golden Day AND Deep Night! Keep under 2400 chars.`;

async function synthesizeFloraWithAI(
  prompt: string,
  fallback: { name: string; traits: FloraTraits }
): Promise<{ name: string; traits: FloraTraits } | null> {
  if (!process.env.OPENAI_API_KEY) return null;

  const attempts: Array<{
    model: string;
    extra: Record<string, unknown>;
    timeoutMs: number;
  }> = [
    {
      model: process.env.OPENAI_MODEL ?? 'gpt-5.4-mini',
      extra: { reasoning_effort: 'none', max_completion_tokens: 2400 },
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
            { role: 'system', content: FLORA_SYSTEM_PROMPT },
            { role: 'user', content: `Invent this botanical species: ${prompt}` },
          ],
        }),
        signal: AbortSignal.timeout(attempt.timeoutMs),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (typeof content === 'string') {
          const parsed = JSON.parse(content) as Record<string, unknown>;
          return sanitizeFloraAI(parsed, fallback);
        }
      }
    } catch (err) {
      console.warn(`[api/flora] OpenAI ${attempt.model} error:`, err);
    }
  }
  return null;
}

export async function GET() {
  await connection();
  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('flora')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60);

    if (error) {
      console.error('[api/flora GET] error:', error);
      return NextResponse.json(
        { error: 'Failed to load flora.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { flora: (data ?? []) as FloraRecord[] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[api/flora GET] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not load flora.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    let body: Partial<FloraSynthesizeRequest>;
    try {
      body = (await request.json()) as Partial<FloraSynthesizeRequest>;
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
    const lastTs = ipLastFloraAt.get(clientIp) ?? 0;
    if (now - lastTs < FLORA_COOLDOWN_MS) {
      return NextResponse.json(
        { error: 'Let the soil settle — plant another species in a couple seconds.' },
        { status: 429 }
      );
    }
    ipLastFloraAt.set(clientIp, now);

    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!rawPrompt) {
      return NextResponse.json(
        { error: 'Describe a plant or mushroom to grow.' },
        { status: 400 }
      );
    }

    const prompt = rawPrompt.slice(0, 200);
    const creatorName =
      typeof body.creatorName === 'string' && body.creatorName.trim().length > 0
        ? body.creatorName.trim().slice(0, 40)
        : 'Explorer';

    const fallback = synthesizeFloraFallback(prompt);
    const aiResult = await synthesizeFloraWithAI(prompt, fallback);
    const chosen = aiResult ?? fallback;
    const source: 'ai' | 'fallback' = aiResult ? 'ai' : 'fallback';

    let spawnX = defaultSpawnXForHabitat(chosen.traits.habitat);
    if (
      typeof body.spawnX === 'number' &&
      Number.isFinite(body.spawnX) &&
      body.spawnX >= 0.03 &&
      body.spawnX <= 0.97
    ) {
      // Keep aquatic flora in lagoon and dry flora on land if user-supplied spawnX mismatches
      const isAquatic = chosen.traits.habitat === 'lagoon';
      if ((isAquatic && body.spawnX >= 0.74) || (!isAquatic && body.spawnX < 0.72)) {
        spawnX = Number(body.spawnX.toFixed(3));
      }
    }

    const supabase = getSupabaseServerClient();
    const { data: floraRow, error: insertError } = await supabase
      .from('flora')
      .insert({
        name: chosen.name,
        prompt,
        creator_name: creatorName,
        traits: chosen.traits,
        spawn_x: spawnX,
        status: 'thriving',
        meals_provided: 0,
        seedlings_count: 0,
      })
      .select()
      .single();

    if (insertError || !floraRow) {
      console.error('[api/flora POST] insert error:', insertError);
      return NextResponse.json(
        { error: 'Failed to sprout flora in Vivaria.' },
        { status: 500 }
      );
    }

    const savedFlora = floraRow as FloraRecord;
    const { data: eventRow } = await supabase
      .from('ecosystem_events')
      .insert({
        event_type: 'flora_spawn',
        creature_id: null,
        message: `${savedFlora.name} sprouted in the ${savedFlora.traits.habitat.replace(
          '_',
          ' '
        )} — "${prompt.slice(0, 56)}"`,
      })
      .select()
      .single();

    return NextResponse.json(
      {
        flora: savedFlora,
        event: (eventRow as EcosystemEvent | null) ?? null,
        source,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/flora POST] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not synthesize flora.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    let body: Partial<FloraPatchRequest>;
    try {
      body = (await request.json()) as Partial<FloraPatchRequest>;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) {
      return NextResponse.json({ error: 'Missing flora id.' }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    const { data: existing, error: fetchError } = await supabase
      .from('flora')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      console.error('[api/flora PATCH] fetch error:', fetchError);
      return NextResponse.json(
        { error: 'Failed to find flora.' },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json({ error: 'Flora not found.' }, { status: 404 });
    }

    const mealsDelta =
      typeof body.mealsDelta === 'number' &&
      Number.isFinite(body.mealsDelta) &&
      body.mealsDelta > 0
        ? Math.min(20, Math.round(body.mealsDelta))
        : 0;
    const seedlingsDelta =
      typeof body.seedlingsDelta === 'number' &&
      Number.isFinite(body.seedlingsDelta) &&
      body.seedlingsDelta > 0
        ? Math.min(5, Math.round(body.seedlingsDelta))
        : 0;

    const updatePayload: Record<string, unknown> = {};
    if (mealsDelta > 0) {
      updatePayload.meals_provided = (existing.meals_provided ?? 0) + mealsDelta;
    }
    if (seedlingsDelta > 0) {
      updatePayload.seedlings_count =
        (existing.seedlings_count ?? 0) + seedlingsDelta;
    }
    if (body.status === 'thriving' || body.status === 'withered') {
      updatePayload.status = body.status;
    }

    let updated = existing as FloraRecord;
    if (Object.keys(updatePayload).length > 0) {
      const { data: patched, error: patchError } = await supabase
        .from('flora')
        .update(updatePayload)
        .eq('id', id)
        .select()
        .maybeSingle();

      if (patchError || !patched) {
        console.error('[api/flora PATCH] update error:', patchError);
        return NextResponse.json(
          { error: 'Failed to update flora.' },
          { status: 500 }
        );
      }
      updated = patched as FloraRecord;
    }

    if (seedlingsDelta > 0) {
      await supabase.from('ecosystem_events').insert({
        event_type: 'bloom',
        creature_id: null,
        message: `${updated.name} bloomed and dropped a glowing seedling.`,
      });
    }

    return NextResponse.json({ flora: updated });
  } catch (err) {
    console.error('[api/flora PATCH] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not update flora.' },
      { status: 500 }
    );
  }
}
