import { describe, expect, it } from 'vitest';
import { hashString, Rng } from '../src/core/rng';

const draw = (rng: Rng, n: number): number[] => Array.from({ length: n }, () => rng.nextU32());

describe('Rng', () => {
  it('is deterministic for the same seed', () => {
    expect(draw(new Rng('amber-fox-42'), 1000)).toEqual(draw(new Rng('amber-fox-42'), 1000));
  });

  it('diverges for different seeds', () => {
    const a = draw(new Rng('amber-fox-42'), 32);
    const b = draw(new Rng('amber-fox-43'), 32);
    expect(a.filter((v, i) => v === b[i]).length).toBe(0);
  });

  it('is stable across versions (golden values)', () => {
    // If this fails, every saved seed and share link would produce a different level.
    expect(hashString('afterglow')).toMatchInlineSnapshot(`
      [
        3260678118,
        341262018,
        432242897,
        219558606,
      ]
    `);
    expect(draw(new Rng('afterglow'), 4)).toMatchInlineSnapshot(`
      [
        1550519580,
        3610539154,
        3442221084,
        375633529,
      ]
    `);
  });

  it('keeps helpers within their ranges', () => {
    const rng = new Rng('ranges');
    for (let i = 0; i < 10_000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(-3, 5);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(5);
      const r = rng.range(2, 4);
      expect(r).toBeGreaterThanOrEqual(2);
      expect(r).toBeLessThan(4);
    }
  });

  it('covers every value of int() roughly uniformly', () => {
    const rng = new Rng('uniform');
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[rng.int(0, 5)]!++;
    for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(500);
  });

  it('forks independent, reproducible streams', () => {
    const a = new Rng('parent');
    const b = new Rng('parent');
    expect(draw(a.fork('seg'), 8)).toEqual(draw(b.fork('seg'), 8));
    expect(draw(new Rng('parent').fork('x'), 8)).not.toEqual(draw(new Rng('parent').fork('y'), 8));
  });

  it('pick() throws on empty input and returns members otherwise', () => {
    const rng = new Rng('pick');
    expect(() => rng.pick([])).toThrow();
    const items = ['a', 'b', 'c'] as const;
    for (let i = 0; i < 100; i++) expect(items).toContain(rng.pick(items));
  });
});
