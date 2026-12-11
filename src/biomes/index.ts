import { peaks } from './peaks';
import { rooftops } from './rooftops';
import { ruins } from './ruins';
import type { Biome, BiomeId } from './types';

/** Adding a biome = adding its data file and listing it here (and in BIOME_IDS). */
export const BIOMES: Record<BiomeId, Biome> = { rooftops, ruins, peaks };

export * from './types';
