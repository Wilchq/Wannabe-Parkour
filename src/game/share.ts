/**
 * URL-hash share links. DOM-free so it can be tested.
 *
 *   (no hash)                         today's Daily level
 *   #daily                            same
 *   #seed=amber-fox-42                a Seed level (biome, length, difficulty from the seed)
 *   #seed=…&biome=ruins&len=20&diff=0.6   with explicit overrides
 *   #room=test                        the M1 movement test room
 *
 * A Daily level's share link is its `#seed=daily-YYYY-MM-DD` form, so it keeps working after
 * the day ends.
 */
import { BIOME_IDS, type BiomeId } from '../biomes';
import { type RecipeOverrides, MAX_LENGTH, MIN_LENGTH } from '../gen/recipe';
import { dailySeed, normalizeSeed } from '../gen/seeds';

export type Route =
  | { kind: 'room'; room: 'test' }
  | { kind: 'level'; daily: boolean; seed: string; overrides: RecipeOverrides };

export function parseHash(hash: string, now: Date): Route {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('room') === 'test') return { kind: 'room', room: 'test' };
  const rawSeed = params.get('seed');
  const seed = rawSeed === null ? '' : normalizeSeed(rawSeed);
  if (seed === '') return { kind: 'level', daily: true, seed: dailySeed(now), overrides: {} };

  const overrides: RecipeOverrides = {};
  const biome = params.get('biome');
  if (biome !== null && (BIOME_IDS as readonly string[]).includes(biome)) overrides.biome = biome as BiomeId;
  const len = Number(params.get('len'));
  if (params.has('len') && Number.isFinite(len)) {
    overrides.length = Math.max(MIN_LENGTH, Math.min(MAX_LENGTH, Math.round(len)));
  }
  const diff = Number(params.get('diff'));
  if (params.has('diff') && Number.isFinite(diff)) overrides.difficulty = Math.max(0, Math.min(1, diff));
  return { kind: 'level', daily: seed.startsWith('daily-'), seed, overrides };
}

export function routeToHash(r: Route): string {
  if (r.kind === 'room') return `#room=${r.room}`;
  const p = new URLSearchParams();
  p.set('seed', r.seed);
  if (r.overrides.biome) p.set('biome', r.overrides.biome);
  if (r.overrides.length !== undefined) p.set('len', String(r.overrides.length));
  if (r.overrides.difficulty !== undefined) p.set('diff', String(Math.round(r.overrides.difficulty * 100) / 100));
  return `#${p.toString()}`;
}

/** A stable key for saving results: identical keys mean identical levels. */
export function levelKey(r: Route): string {
  return r.kind === 'room' ? `room:${r.room}` : routeToHash(r).slice(1);
}
