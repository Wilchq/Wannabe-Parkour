import { describe, expect, it } from 'vitest';
import { generateLevel, levelHash } from '../src/gen/generate';
import { Reach } from '../src/gen/reach';
import { type LevelRecipe, RecipeSchema, recipeFromSeed } from '../src/gen/recipe';
import { dailySeed, normalizeSeed, randomSeedName } from '../src/gen/seeds';
import { SEGMENT_TYPES } from '../src/gen/catalog';
import { Rng } from '../src/core/rng';

describe('recipes', () => {
  it('derives the same recipe from the same seed, and it passes the schema', () => {
    const a = recipeFromSeed('amber-fox-42');
    expect(recipeFromSeed('amber-fox-42')).toEqual(a);
    expect(RecipeSchema.safeParse(a).success).toBe(true);
  });

  it('applies overrides', () => {
    const r = recipeFromSeed('x', { biome: 'peaks', length: 7, difficulty: 0.9 });
    expect(r.biome).toBe('peaks');
    expect(r.length).toBe(7);
    expect((r.difficulty.start + r.difficulty.end) / 2).toBeGreaterThan(0.75);
  });

  it('rejects malformed recipes', () => {
    const good = recipeFromSeed('ok');
    const bad: unknown[] = [
      {},
      { ...good, biome: 'moon' },
      { ...good, length: 0 },
      { ...good, length: 1000 },
      { ...good, difficulty: { start: -1, end: 2 } },
      { ...good, segments: [{ type: 'teleporter' }] },
      { ...good, emphasis: ['gaps', 'walls', 'slides', 'vaults', 'hazards'] },
      { ...good, seed: '' },
      'not even an object',
    ];
    for (const b of bad) expect(RecipeSchema.safeParse(b).success).toBe(false);
  });
});

describe('seeds', () => {
  it('formats daily seeds by UTC date', () => {
    expect(dailySeed(new Date('2026-12-11T23:30:00Z'))).toBe('daily-2026-12-11');
  });

  it('makes word-word-number names and normalises typed seeds', () => {
    const rng = new Rng('names');
    expect(randomSeedName(() => rng.next())).toMatch(/^[a-z]+-[a-z]+-\d{1,2}$/);
    expect(normalizeSeed('  Amber Fox 42 ')).toBe('amber-fox-42');
  });
});

describe('reach model', () => {
  it('allows wider gaps when landing lower and narrower when landing higher', () => {
    const r = new Reach();
    expect(r.maxGap(0, 6)).toBeGreaterThanOrEqual(5);
    expect(r.maxGap(-3, 6)).toBeGreaterThan(r.maxGap(0, 6));
    expect(r.maxGap(3, 6)).toBeLessThan(r.maxGap(0, 6));
    expect(r.maxGap(5, 6)).toBe(0); // higher than a jump
    expect(r.maxGap(0, 28)).toBeLessThan(r.maxGap(0, 6));
  });
});

describe('generation', () => {
  it('is deterministic: same recipe, same level hash', () => {
    const r = recipeFromSeed('determinism', { length: 8 });
    expect(levelHash(generateLevel(r).level)).toBe(levelHash(generateLevel(r).level));
  });

  it('different seeds give different levels', () => {
    const a = generateLevel(recipeFromSeed('seed-a', { length: 6 })).level;
    const b = generateLevel(recipeFromSeed('seed-b', { length: 6 })).level;
    expect(levelHash(a)).not.toBe(levelHash(b));
  });

  it('follows a fixed segment list', () => {
    const recipe: LevelRecipe = {
      ...recipeFromSeed('fixed', { biome: 'rooftops', difficulty: 0.3 }),
      length: 4,
      segments: [{ type: 'slideTunnel' }, { type: 'gaps' }, { type: 'chimney' }, { type: 'crumbleBridge' }],
    };
    const g = generateLevel(recipe);
    const challenges = g.segments.filter((s) => s.type !== 'rest').map((s) => s.type);
    expect(challenges).toEqual(['slideTunnel', 'gaps', 'chimney', 'crumbleBridge']);
  });

  it('every segment type can be built and validated', () => {
    for (const type of SEGMENT_TYPES) {
      for (const d of [0, 0.5, 1]) {
        const recipe: LevelRecipe = { ...recipeFromSeed(`type-${type}`, { difficulty: d }), length: 1, segments: [{ type }] };
        const g = generateLevel(recipe);
        const seg = g.segments.find((s) => s.x0 > 10 && s.type !== 'rest') ?? g.segments[1]!;
        expect(seg.fallback, `${type} @ ${d}`).toBe(false);
      }
    }
  });

  it('has a start, a goal and a golden path', () => {
    const g = generateLevel(recipeFromSeed('parts', { length: 6 }));
    expect(g.level.entities.filter((e) => e.kind === 'goal')).toHaveLength(1);
    expect(g.path.length).toBeGreaterThan(0);
    expect(g.level.start.tx).toBeGreaterThan(1);
  });
});
