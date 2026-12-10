-- Vivaria Living Ecosystem Schema & Seed Data

create extension if not exists pgcrypto;

create table if not exists public.creatures (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  prompt text not null,
  creator_name text not null default 'Anonymous',
  traits jsonb not null,
  generation integer not null default 1 check (generation >= 1),
  parent_id uuid references public.creatures(id) on delete set null,
  spawn_x double precision not null default 0.5 check (spawn_x >= 0 and spawn_x <= 1),
  spawn_y double precision not null default 0.5 check (spawn_y >= 0 and spawn_y <= 1),
  status text not null default 'alive' check (status in ('alive', 'extinct')),
  offspring_count integer not null default 0 check (offspring_count >= 0),
  meals_eaten integer not null default 0 check (meals_eaten >= 0),
  created_at timestamptz not null default now(),
  extinct_at timestamptz
);

create table if not exists public.ecosystem_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('spawn', 'breed', 'hunt', 'extinct')),
  creature_id uuid references public.creatures(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_creatures_status_created
  on public.creatures (status, created_at desc);

create index if not exists idx_ecosystem_events_created
  on public.ecosystem_events (created_at desc);

alter table public.creatures replica identity full;
alter table public.ecosystem_events replica identity full;

-- Public RLS policies for zero-friction live sandbox participation
alter table public.creatures enable row level security;
alter table public.ecosystem_events enable row level security;

drop policy if exists "Public can read creatures" on public.creatures;
create policy "Public can read creatures"
  on public.creatures for select
  using (true);

drop policy if exists "Public can insert creatures" on public.creatures;
create policy "Public can insert creatures"
  on public.creatures for insert
  with check (true);

drop policy if exists "Public can update creatures" on public.creatures;
create policy "Public can update creatures"
  on public.creatures for update
  using (true)
  with check (true);

drop policy if exists "Public can read ecosystem events" on public.ecosystem_events;
create policy "Public can read ecosystem events"
  on public.ecosystem_events for select
  using (true);

drop policy if exists "Public can insert ecosystem events" on public.ecosystem_events;
create policy "Public can insert ecosystem events"
  on public.ecosystem_events for insert
  with check (true);

-- Enable Supabase Realtime on both tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'creatures'
  ) then
    alter publication supabase_realtime add table public.creatures;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ecosystem_events'
  ) then
    alter publication supabase_realtime add table public.ecosystem_events;
  end if;
end $$;

-- Seed 7 vivid, contrasting starter creatures if the biosphere is empty
do $$
declare
  c1_id uuid;
  c2_id uuid;
  c3_id uuid;
begin
  if not exists (select 1 from public.creatures limit 1) then
    insert into public.creatures (name, prompt, creator_name, traits, generation, spawn_x, spawn_y, status, offspring_count, meals_eaten)
    values (
      'Nimbus Snapper',
      'a shy neon crab that eats clouds',
      'Vivaria Genesis',
      '{
        "diet": "cloud-eater",
        "speed": 7,
        "size": 5,
        "vision": 8,
        "aggression": 2,
        "social": 6,
        "reproduction": 7,
        "lifespanSec": 180,
        "zone": "sky",
        "bodyShape": "crab",
        "primaryColor": "#00F5D4",
        "secondaryColor": "#FF2E93",
        "accentColor": "#FFF3B0",
        "pattern": "glow",
        "appendage": "legs",
        "behaviorQuirk": "Skuttles sideways across thunderheads and hides inside mist when startled.",
        "bio": "A translucent sky-crustacean that snips wisps of cumulus with luminous pincers."
      }'::jsonb,
      1, 0.24, 0.18, 'alive', 1, 4
    ) returning id into c1_id;

    insert into public.creatures (name, prompt, creator_name, traits, generation, spawn_x, spawn_y, status, offspring_count, meals_eaten)
    values (
      'Lumen Drifter',
      'a gentle bioluminescent jellyfish floating through misty trees',
      'Vivaria Genesis',
      '{
        "diet": "herbivore",
        "speed": 4,
        "size": 6,
        "vision": 7,
        "aggression": 1,
        "social": 9,
        "reproduction": 8,
        "lifespanSec": 200,
        "zone": "canopy",
        "bodyShape": "jelly",
        "primaryColor": "#7B61FF",
        "secondaryColor": "#38BDF8",
        "accentColor": "#E0F2FE",
        "pattern": "rings",
        "appendage": "tentacles",
        "behaviorQuirk": "Pulses in synchronized rhythm whenever another drifter drifts nearby.",
        "bio": "An airy canopy medusa that sips glowing forest spores on warm updrafts."
      }'::jsonb,
      1, 0.52, 0.42, 'alive', 2, 6
    ) returning id into c2_id;

    insert into public.creatures (name, prompt, creator_name, traits, generation, spawn_x, spawn_y, status, offspring_count, meals_eaten)
    values (
      'Ember Coil',
      'a fast coral serpent hunting through the canopy',
      'Vivaria Genesis',
      '{
        "diet": "carnivore",
        "speed": 8,
        "size": 6,
        "vision": 9,
        "aggression": 8,
        "social": 2,
        "reproduction": 5,
        "lifespanSec": 165,
        "zone": "canopy",
        "bodyShape": "serpent",
        "primaryColor": "#FF595E",
        "secondaryColor": "#FFCA3A",
        "accentColor": "#FFF0F3",
        "pattern": "stripes",
        "appendage": "fins",
        "behaviorQuirk": "Coils briefly before darting in a fiery ribbon after unwary drifters.",
        "bio": "A sleek aerial viper whose striped scales flare brighter right before a strike."
      }'::jsonb,
      1, 0.76, 0.46, 'alive', 0, 3
    ) returning id into c3_id;

    insert into public.creatures (name, prompt, creator_name, traits, generation, spawn_x, spawn_y, status, offspring_count, meals_eaten)
    values
      (
        'Dewdrop Moth',
        'a cheerful mint-winged moth dancing in high breezes',
        'Vivaria Genesis',
        '{
          "diet": "cloud-eater",
          "speed": 7,
          "size": 4,
          "vision": 7,
          "aggression": 1,
          "social": 8,
          "reproduction": 8,
          "lifespanSec": 170,
          "zone": "sky",
          "bodyShape": "moth",
          "primaryColor": "#5EEAD4",
          "secondaryColor": "#FDE047",
          "accentColor": "#FFFFFF",
          "pattern": "spots",
          "appendage": "wings",
          "behaviorQuirk": "Loops in tiny figure-eights around every cloud puff it tastes.",
          "bio": "A feather-light sky pollinator leaving faint trails of mint stardust."
        }'::jsonb,
        1, 0.68, 0.22, 'alive', 1, 5
      ),
      (
        'Glimmer Orb',
        'a curious glowing bubble-fish exploring the twilight lagoon',
        'Vivaria Genesis',
        '{
          "diet": "omnivore",
          "speed": 5,
          "size": 5,
          "vision": 8,
          "aggression": 3,
          "social": 7,
          "reproduction": 7,
          "lifespanSec": 195,
          "zone": "water",
          "bodyShape": "orb",
          "primaryColor": "#22D3EE",
          "secondaryColor": "#818CF8",
          "accentColor": "#F0FDFA",
          "pattern": "glow",
          "appendage": "fins",
          "behaviorQuirk": "Bobs up to inspect ripples whenever a new species enters the biosphere.",
          "bio": "A radiant lagoon dweller that thrives equally on algae blooms and fallen sparks."
        }'::jsonb,
        1, 0.35, 0.84, 'alive', 1, 4
      ),
      (
        'Mossback Roller',
        'a friendly emerald beetle recycling forest floor sparkles',
        'Vivaria Genesis',
        '{
          "diet": "detritivore",
          "speed": 4,
          "size": 5,
          "vision": 6,
          "aggression": 2,
          "social": 6,
          "reproduction": 8,
          "lifespanSec": 220,
          "zone": "ground",
          "bodyShape": "beetle",
          "primaryColor": "#34D399",
          "secondaryColor": "#F59E0B",
          "accentColor": "#ECFDF5",
          "pattern": "spots",
          "appendage": "legs",
          "behaviorQuirk": "Trundles cheerfully toward fallen motes and polishes them into fresh soil.",
          "bio": "The armored caretaker of the mossy floor, turning every ending into new life."
        }'::jsonb,
        1, 0.48, 0.72, 'alive', 2, 7
      ),
      (
        'Starlight Puffer',
        'a spiky violet sea-urchin that swarms with friends',
        'Vivaria Genesis',
        '{
          "diet": "herbivore",
          "speed": 5,
          "size": 5,
          "vision": 6,
          "aggression": 4,
          "social": 8,
          "reproduction": 7,
          "lifespanSec": 185,
          "zone": "water",
          "bodyShape": "spiky",
          "primaryColor": "#C084FC",
          "secondaryColor": "#FB7185",
          "accentColor": "#FDF4FF",
          "pattern": "rings",
          "appendage": "spikes",
          "behaviorQuirk": "Fluffs its neon spines whenever a predator swoops near the waterline.",
          "bio": "A buoyant reef sprite whose shimmering quills deter all but the boldest hunters."
        }'::jsonb,
        1, 0.74, 0.86, 'alive', 1, 3
      );

    insert into public.ecosystem_events (event_type, creature_id, message)
    values
      ('spawn', c1_id, 'Nimbus Snapper drifted into the sky, snipping neon clouds.'),
      ('breed', c2_id, 'Lumen Drifter pulsed in the canopy and welcomed a glowing kin.'),
      ('hunt', c3_id, 'Ember Coil streaked through the mist on an energetic prowl.');
  end if;
end $$;
