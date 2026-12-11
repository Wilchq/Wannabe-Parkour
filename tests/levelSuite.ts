/**
 * The many-seeds suite: generates levels across seeds and difficulties for one biome and checks
 * each is beatable. Every segment is proven by the validator during generation; on top of
 * that, every level is re-validated end to end (start -> each checkpoint -> goal) with a fresh
 * validator over the whole level, which also catches mistakes in how segments join.
 */
import { describe, expect, it } from 'vitest';
import type { BiomeId } from '../src/biomes';
import { generateLevel } from '../src/gen/generate';
import { recipeFromSeed } from '../src/gen/recipe';
import { Validator } from '../src/gen/validator';
import { DEFAULT_PHYSICS } from '../src/sim/physics';

export const SEEDS_PER_BIOME = 168; // x 3 biomes = 504 levels
const DIFFICULTIES = [0.05, 0.35, 0.65, 0.95];

export function levelSuite(biome: BiomeId): void {
  describe(`${biome}: ${SEEDS_PER_BIOME} generated levels are beatable`, () => {
    const cases = Array.from({ length: SEEDS_PER_BIOME }, (_, i) => ({
      seed: `suite-${biome}-${i}`,
      difficulty: DIFFICULTIES[i % DIFFICULTIES.length]!,
    }));
    it.each(cases)('$seed @ $difficulty', ({ seed, difficulty }) => {
      const g = generateLevel(recipeFromSeed(seed, { biome, difficulty, length: 12 }));
      const lv = g.level;
      const goal = lv.entities.find((e) => e.kind === 'goal')!;
      expect(goal).toBeDefined();
      // Segments tile the level without gaps or overlaps.
      for (let i = 1; i < g.segments.length; i++) expect(g.segments[i]!.x0).toBe(g.segments[i - 1]!.x1);
      const v = new Validator(lv, DEFAULT_PHYSICS, 0, lv.width);
      const targets = [...lv.entities.filter((e) => e.kind === 'checkpoint'), goal];
      let from = v.spanOf(lv.start.tx, lv.start.ty + 1);
      expect(from).toBeGreaterThanOrEqual(0);
      for (const t of targets) {
        const to = v.spanOf(t.tx, t.ty + 1);
        expect(to, `${t.kind} at ${t.tx},${t.ty} stands on a span`).toBeGreaterThanOrEqual(0);
        const path = v.findPath(from, { tx: t.tx, ty: t.ty + 1 }, (s) => s.id === to);
        expect(path, `reach ${t.kind} at ${t.tx},${t.ty}`).not.toBeNull();
        from = to;
      }
    });
  });
}
