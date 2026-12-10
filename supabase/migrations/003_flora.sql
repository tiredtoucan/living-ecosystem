-- Vivaria v4.0: Inventable, Living, Inspectable Flora + Extended Events

create table if not exists public.flora (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  prompt text not null,
  creator_name text not null default 'Explorer',
  traits jsonb not null,
  spawn_x double precision not null default 0.5 check (spawn_x >= 0 and spawn_x <= 1),
  status text not null default 'thriving' check (status in ('thriving', 'withered')),
  meals_provided integer not null default 0 check (meals_provided >= 0),
  seedlings_count integer not null default 0 check (seedlings_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_flora_status_created
  on public.flora (status, created_at desc);

alter table public.flora replica identity full;
alter table public.flora enable row level security;

drop policy if exists "Public can read flora" on public.flora;
create policy "Public can read flora"
  on public.flora for select
  using (true);

drop policy if exists "Public can insert flora" on public.flora;
create policy "Public can insert flora"
  on public.flora for insert
  with check (true);

drop policy if exists "Public can update flora" on public.flora;
create policy "Public can update flora"
  on public.flora for update
  using (true)
  with check (true);

-- Expand ecosystem_events event_type check to support flora_spawn & bloom
alter table public.ecosystem_events
  drop constraint if exists ecosystem_events_event_type_check;

alter table public.ecosystem_events
  add constraint ecosystem_events_event_type_check
  check (event_type in ('spawn', 'breed', 'hunt', 'extinct', 'world_event', 'flora_spawn', 'bloom'));

-- Enable Supabase Realtime on flora
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'flora'
  ) then
    alter publication supabase_realtime add table public.flora;
  end if;
end $$;

-- Seed 6 contrasting starter flora species across the wide 2.6x biomes
do $$
begin
  if not exists (select 1 from public.flora limit 1) then
    insert into public.flora (name, prompt, creator_name, traits, spawn_x, status, meals_provided, seedlings_count)
    values
      (
        'Lantern Morel',
        'a giant bioluminescent teal mushroom pulsing softly on the misty ridge',
        'Vivaria Genesis',
        '{
          "category": "mushroom",
          "habitat": "fungi_grove",
          "growthRate": 7,
          "maxHeight": 7,
          "bioluminescence": 10,
          "fruitNutrition": 8,
          "maxFruits": 6,
          "fruitType": "luminous spore pearls",
          "pollinationStyle": "drifting midnight spore mist",
          "primaryColor": "#2DD4BF",
          "secondaryColor": "#6366F1",
          "accentColor": "#CCFBF1",
          "quirk": "Pulses like a lighthouse whenever nocturnal beetles scuttle beneath its gills.",
          "bio": "A towering honeycomb toadstool that bathes the fungi ridge in soothing cyan light."
        }'::jsonb,
        0.13, 'thriving', 6, 2
      ),
      (
        'Whispering Willow-Oak',
        'an ancient glowing canopy tree draped in shimmering golden vines',
        'Vivaria Genesis',
        '{
          "category": "tree",
          "habitat": "canopy",
          "growthRate": 5,
          "maxHeight": 10,
          "bioluminescence": 7,
          "fruitNutrition": 9,
          "maxFruits": 7,
          "fruitType": "amber canopy figs",
          "pollinationStyle": "breeze-borne silk petals",
          "primaryColor": "#34D399",
          "secondaryColor": "#F59E0B",
          "accentColor": "#FEF3C7",
          "quirk": "Sways its luminous boughs to shelter sleeping sky-fliers through the night.",
          "bio": "The oldest guardian of the canopy forest, dropping sweet golden fruit at dusk."
        }'::jsonb,
        0.34, 'thriving', 9, 3
      ),
      (
        'Sunburst Berry-Fern',
        'a lush emerald fern crowned with glowing rose-gold meadow berries',
        'Vivaria Genesis',
        '{
          "category": "fern",
          "habitat": "meadow",
          "growthRate": 8,
          "maxHeight": 5,
          "bioluminescence": 6,
          "fruitNutrition": 8,
          "maxFruits": 6,
          "fruitType": "rose-gold dewberries",
          "pollinationStyle": "vibrant daytime moth visits",
          "primaryColor": "#4ADE80",
          "secondaryColor": "#FB7185",
          "accentColor": "#FFE4E6",
          "quirk": "Uncurls its spiral fronds faster during golden noon to ripen berries for walkers.",
          "bio": "A springy meadow fern whose jewel-like berries fuel grazing herbivores."
        }'::jsonb,
        0.55, 'thriving', 8, 2
      ),
      (
        'Skyhook Cloud-Vine',
        'a buoyant violet cliff vine trailing floating nectar blossoms into the mist',
        'Vivaria Genesis',
        '{
          "category": "vine",
          "habitat": "cloud_shelf",
          "growthRate": 7,
          "maxHeight": 8,
          "bioluminescence": 8,
          "fruitNutrition": 7,
          "maxFruits": 5,
          "fruitType": "floating nectar puffs",
          "pollinationStyle": "updrafts & sky-crab pincers",
          "primaryColor": "#A855F7",
          "secondaryColor": "#38BDF8",
          "accentColor": "#F3E8FF",
          "quirk": "Reaches high toward drifting clouds to catch stray thunderhead dew.",
          "bio": "An airy highland climber bridging the mossy ridge and the drifting cloud shelf."
        }'::jsonb,
        0.21, 'thriving', 5, 1
      ),
      (
        'Moonribbon Kelp',
        'tall swaying aquamarine kelp blades dotted with floating light bubbles',
        'Vivaria Genesis',
        '{
          "category": "kelp",
          "habitat": "lagoon",
          "growthRate": 9,
          "maxHeight": 9,
          "bioluminescence": 8,
          "fruitNutrition": 8,
          "maxFruits": 6,
          "fruitType": "shimmering air-pods",
          "pollinationStyle": "gentle underwater lagoon currents",
          "primaryColor": "#14B8A6",
          "secondaryColor": "#38BDF8",
          "accentColor": "#E0F2FE",
          "quirk": "Releases tiny ascending light-bubbles whenever a swimmer brushes its ribbons.",
          "bio": "A swaying underwater forest anchoring the deep lagoon food web."
        }'::jsonb,
        0.82, 'thriving', 7, 2
      ),
      (
        'Prism Reef-Coral',
        'a sculpted magenta-and-amber glowing coral fan sheltering lagoon swimmers',
        'Vivaria Genesis',
        '{
          "category": "coral",
          "habitat": "lagoon",
          "growthRate": 5,
          "maxHeight": 6,
          "bioluminescence": 9,
          "fruitNutrition": 7,
          "maxFruits": 5,
          "fruitType": "luminous reef polyps",
          "pollinationStyle": "twilight tidal shimmer clouds",
          "primaryColor": "#F472B6",
          "secondaryColor": "#FBBF24",
          "accentColor": "#FFF1F2",
          "quirk": "Flushes bright magenta at night, guiding sleepy lagoon fish safely home.",
          "bio": "A crystalline coral spire humming with microscopic bioluminescent life."
        }'::jsonb,
        0.92, 'thriving', 5, 1
      );
  end if;
end $$;
