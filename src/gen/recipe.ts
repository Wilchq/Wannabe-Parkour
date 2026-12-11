/**
 * LevelRecipe: everything needed to build a level, defined once in zod.
 * Recipes come from presets, from a seed, or (M6) from the AI.
 */
import { z } from 'zod';
import { BIOME_IDS, BIOMES, TIMES_OF_DAY, WEATHERS } from '../biomes';
import { Rng } from '../core/rng';
import { MECHANIC_NAMES, SEGMENT_TYPES } from './catalog';

export const MIN_LENGTH = 4;
export const MAX_LENGTH = 60;
export const DEFAULT_LENGTH = 16;

export const SegmentSpecSchema = z.object({
  type: z.enum(SEGMENT_TYPES),
  /** 0..1, relative to the level's difficulty at that point. */
  intensity: z.number().min(0).max(1).optional(),
  note: z.string().max(80).optional(),
});

export const RecipeSchema = z.object({
  seed: z.string().min(1).max(64),
  title: z.string().max(60).optional(),
  intro: z.string().max(160).optional(),
  biome: z.enum(BIOME_IDS),
  timeOfDay: z.enum(TIMES_OF_DAY),
  weather: z.enum(WEATHERS),
  /** Number of segments between the start and the goal. */
  length: z.number().int().min(MIN_LENGTH).max(MAX_LENGTH),
  /** Difficulty 0..1 at the start and at the end; it ramps in between, in rhythm groups. */
  difficulty: z.object({ start: z.number().min(0).max(1), end: z.number().min(0).max(1) }),
  emphasis: z.array(z.enum(MECHANIC_NAMES)).max(4),
  /** Optional fixed segment order; otherwise segments are drawn from the biome's weights. */
  segments: z.array(SegmentSpecSchema).max(MAX_LENGTH).optional(),
});

export type LevelRecipe = z.infer<typeof RecipeSchema>;
export type SegmentSpec = z.infer<typeof SegmentSpecSchema>;

export interface RecipeOverrides {
  biome?: LevelRecipe['biome'];
  length?: number;
  /** Overall difficulty 0..1: the curve is centred on it. */
  difficulty?: number;
}

/** A complete recipe derived from a seed; explicit overrides win. */
export function recipeFromSeed(seed: string, o: RecipeOverrides = {}): LevelRecipe {
  const rng = new Rng(`recipe/${seed}`);
  const biome = o.biome ?? rng.pick(BIOME_IDS);
  const b = BIOMES[biome];
  const centre = o.difficulty ?? rng.range(0.2, 0.6);
  const spread = rng.range(0.15, 0.35);
  const emphasis = rng.chance(0.6) ? [rng.pick(MECHANIC_NAMES)] : [];
  return {
    seed,
    biome,
    timeOfDay: b.timeOfDay,
    weather: b.weather,
    length: clampInt(o.length ?? DEFAULT_LENGTH, MIN_LENGTH, MAX_LENGTH),
    difficulty: { start: clamp01(centre - spread / 2), end: clamp01(centre + spread / 2) },
    emphasis,
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}
