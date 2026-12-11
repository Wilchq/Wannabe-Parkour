import type { SegmentType } from '../gen/catalog';

export const BIOME_IDS = ['rooftops', 'ruins', 'peaks'] as const;
export type BiomeId = (typeof BIOME_IDS)[number];

export const TIMES_OF_DAY = ['dawn', 'day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const WEATHERS = ['clear', 'rain', 'snow', 'fog', 'fireflies', 'leaves'] as const;
export type Weather = (typeof WEATHERS)[number];

/**
 * Everything that makes a biome, in one data file. M2 uses the generation fields;
 * palette, tiles, background, lights and music are added with the art (M3) and sound (M4).
 */
export interface Biome {
  id: BiomeId;
  name: { en: string; cs: string };
  timeOfDay: TimeOfDay;
  weather: Weather;
  /** Relative weights for picking challenge segments (0 = never). */
  segmentWeights: Partial<Record<SegmentType, number>>;
}
