import type { CreatureRecord, CreatureTraits } from '@/lib/types';

/** Local starter species: only used if the database is unreachable, so the tank is never empty. */
const now = '2026-01-01T00:00:00.000Z';

function rec(id: string, name: string, prompt: string, x: number, y: number, traits: CreatureTraits): CreatureRecord {
  return {
    id,
    name,
    prompt,
    creator_name: 'Vivaria',
    traits,
    generation: 1,
    parent_id: null,
    spawn_x: x,
    spawn_y: y,
    status: 'alive',
    offspring_count: 0,
    meals_eaten: 0,
    created_at: now,
    extinct_at: null,
  };
}

export const STARTER_SPECIES: CreatureRecord[] = [
  rec('local-nimbus-jelly', 'Nimbus Jelly', 'a drifting jelly that sips clouds', 0.3, 0.18, {
    diet: 'cloud-eater', speed: 4, size: 5, vision: 6, aggression: 2, social: 7, reproduction: 6, lifespanSec: 170,
    zone: 'sky', bodyShape: 'jelly', primaryColor: '#9be7ff', secondaryColor: '#7a5cff', accentColor: '#fff3a3',
    pattern: 'glow', appendage: 'tentacles', behaviorQuirk: 'Drifts in lazy spirals when full.', bio: 'Born from the first cloud that ever blushed.',
  }),
  rec('local-lantern-moth', 'Lantern Moth', 'a gentle moth that glows', 0.6, 0.38, {
    diet: 'herbivore', speed: 6, size: 3, vision: 7, aggression: 1, social: 8, reproduction: 7, lifespanSec: 120,
    zone: 'canopy', bodyShape: 'moth', primaryColor: '#ffd36e', secondaryColor: '#ff7eb6', accentColor: '#fff8e1',
    pattern: 'spots', appendage: 'wings', behaviorQuirk: 'Flocks toward the brightest spores.', bio: 'Carries a tiny sunset on each wing.',
  }),
  rec('local-moss-beetle', 'Mossback Beetle', 'a sturdy beetle that grazes moss', 0.45, 0.68, {
    diet: 'herbivore', speed: 3, size: 6, vision: 4, aggression: 3, social: 5, reproduction: 5, lifespanSec: 200,
    zone: 'ground', bodyShape: 'beetle', primaryColor: '#5cf2a0', secondaryColor: '#1d6b4f', accentColor: '#c6ff7a',
    pattern: 'stripes', appendage: 'legs', behaviorQuirk: 'Never hurries, never worries.', bio: 'Its shell grows a new moss stripe every season.',
  }),
  rec('local-ember-serpent', 'Ember Serpent', 'a swift serpent that hunts', 0.75, 0.62, {
    diet: 'carnivore', speed: 8, size: 6, vision: 8, aggression: 8, social: 2, reproduction: 4, lifespanSec: 150,
    zone: 'ground', bodyShape: 'serpent', primaryColor: '#ff6b4a', secondaryColor: '#8a1c3d', accentColor: '#ffd166',
    pattern: 'rings', appendage: 'none', behaviorQuirk: 'Stalks in slow S-curves before striking.', bio: 'Leaves a warm trail wherever it slithers.',
  }),
  rec('local-tide-crab', 'Tide Clicker', 'a shy crab in the shallows', 0.2, 0.9, {
    diet: 'omnivore', speed: 5, size: 4, vision: 5, aggression: 3, social: 6, reproduction: 6, lifespanSec: 160,
    zone: 'water', bodyShape: 'crab', primaryColor: '#4fd1ff', secondaryColor: '#145a8a', accentColor: '#ff9ecd',
    pattern: 'spots', appendage: 'legs', behaviorQuirk: 'Clicks its claws when startled.', bio: 'Collects shiny spores it never eats.',
  }),
  rec('local-gloom-blob', 'Gloom Gobbler', 'a blob that eats what others leave', 0.55, 0.8, {
    diet: 'detritivore', speed: 4, size: 5, vision: 5, aggression: 2, social: 4, reproduction: 6, lifespanSec: 190,
    zone: 'any', bodyShape: 'blob', primaryColor: '#b388ff', secondaryColor: '#4a2a8a', accentColor: '#7cf7d4',
    pattern: 'glow', appendage: 'none', behaviorQuirk: 'Wobbles happily after every meal.', bio: 'The tidiest creature in the biosphere.',
  }),
  rec('local-thorn-orb', 'Thorn Sprite', 'a spiky orb that guards the canopy', 0.82, 0.32, {
    diet: 'omnivore', speed: 7, size: 4, vision: 6, aggression: 6, social: 3, reproduction: 5, lifespanSec: 140,
    zone: 'canopy', bodyShape: 'spiky', primaryColor: '#ff5fd2', secondaryColor: '#5b2a86', accentColor: '#a3fff1',
    pattern: 'solid', appendage: 'spikes', behaviorQuirk: 'Puffs up its spikes at strangers.', bio: 'Small, prickly, secretly sentimental.',
  }),
];

export const PROMPT_EXAMPLES = [
  'a shy neon crab that eats clouds',
  'a grumpy jellyfish that hunts moths',
  'tiny gossiping glow-beetles',
  'a sleepy serpent made of moss',
  'a disco orb that only eats leftovers',
];
