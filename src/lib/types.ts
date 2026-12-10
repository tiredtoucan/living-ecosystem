export type CreatureDiet =
  | 'herbivore'
  | 'carnivore'
  | 'omnivore'
  | 'cloud-eater'
  | 'detritivore';

export type CreatureZone = 'sky' | 'canopy' | 'ground' | 'water' | 'any';

export type CreatureActivePeriod = 'diurnal' | 'nocturnal' | 'crepuscular';

export type CreatureHabitat =
  | 'cloud_shelf'
  | 'fungi_grove'
  | 'meadow'
  | 'lagoon'
  | 'canopy';

export type CreatureLocomotion = 'walker' | 'flier' | 'swimmer' | 'amphibious';

export type CreatureBodyShape =
  | 'jelly'
  | 'crab'
  | 'serpent'
  | 'moth'
  | 'orb'
  | 'beetle'
  | 'blob'
  | 'spiky';

export type CreaturePattern = 'stripes' | 'spots' | 'glow' | 'rings' | 'solid';

export type CreatureAppendage =
  | 'tentacles'
  | 'legs'
  | 'wings'
  | 'fins'
  | 'spikes'
  | 'none';

export interface CreatureTraits {
  diet: CreatureDiet;
  speed: number; // 1-10
  size: number; // 1-10
  vision: number; // 1-10
  aggression: number; // 1-10
  social: number; // 1-10
  reproduction: number; // 1-10
  lifespanSec: number; // 60-240
  zone: CreatureZone;
  bodyShape: CreatureBodyShape;
  primaryColor: string; // hex
  secondaryColor: string; // hex
  accentColor: string; // hex
  pattern: CreaturePattern;
  appendage: CreatureAppendage;
  behaviorQuirk: string;
  bio: string;
  customSvg?: string;
  activePeriod?: CreatureActivePeriod;
  habitat?: CreatureHabitat;
  preferredFood?: string;
  locomotion?: CreatureLocomotion;
}

export type CreatureStatus = 'alive' | 'extinct';

export interface CreatureRecord {
  id: string;
  name: string;
  prompt: string;
  creator_name: string;
  traits: CreatureTraits;
  generation: number;
  parent_id: string | null;
  spawn_x: number;
  spawn_y: number;
  status: CreatureStatus;
  offspring_count: number;
  meals_eaten: number;
  created_at: string;
  extinct_at: string | null;
}

export type EcosystemEventType = 'spawn' | 'breed' | 'hunt' | 'extinct';

export type AnyEcosystemEventType =
  | EcosystemEventType
  | 'world_event'
  | 'flora_spawn'
  | 'bloom';

export type FloraCategory =
  | 'tree'
  | 'mushroom'
  | 'fern'
  | 'kelp'
  | 'coral'
  | 'flower'
  | 'vine';

export interface FloraTraits {
  category: FloraCategory;
  habitat: CreatureHabitat;
  growthRate: number; // 1-10
  maxHeight: number; // 1-10
  bioluminescence: number; // 1-10
  fruitNutrition: number; // 1-10
  maxFruits: number; // 2-8
  fruitType: string;
  pollinationStyle: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  quirk: string;
  bio: string;
  customSvg?: string;
}

export type FloraStatus = 'thriving' | 'withered';

export interface FloraRecord {
  id: string;
  name: string;
  prompt: string;
  creator_name: string;
  traits: FloraTraits;
  spawn_x: number;
  status: FloraStatus;
  meals_provided: number;
  seedlings_count: number;
  created_at: string;
}

export interface FloraSynthesizeRequest {
  prompt: string;
  creatorName?: string;
  spawnX?: number;
}

export interface FloraSynthesizeResponse {
  flora: FloraRecord;
  event: EcosystemEvent | null;
  source: 'ai' | 'fallback';
}

export interface FloraListResponse {
  flora: FloraRecord[];
}

export interface FloraPatchRequest {
  id: string;
  mealsDelta?: number;
  seedlingsDelta?: number;
  status?: FloraStatus;
}

export type WorldEventKind = 'cloud_bloom' | 'solar_flare' | 'night_chill';

export interface WorldEventRequest {
  kind: WorldEventKind;
  triggeredBy?: string;
  message?: string;
}

export interface EcosystemEvent {
  id: string;
  event_type: EcosystemEventType;
  creature_id: string | null;
  message: string;
  created_at: string;
}

export interface SynthesizeRequest {
  prompt: string;
  creatorName?: string;
}

export interface SynthesizeResponse {
  creature: CreatureRecord;
  event: EcosystemEvent | null;
  source: 'ai' | 'fallback';
}

export interface CreaturesListResponse {
  creatures: CreatureRecord[];
  events: EcosystemEvent[];
}

export interface CreaturePatchRequest {
  id: string;
  status?: CreatureStatus;
  offspring_count?: number;
  meals_eaten?: number;
  extinct_at?: string | null;
  event_type?: EcosystemEventType;
  message?: string;
}
