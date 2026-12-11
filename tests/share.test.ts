import { describe, expect, it } from 'vitest';
import { formatTime, loadBest, STORAGE_PREFIX, submitResult, type StorageLike } from '../src/game/saves';
import { levelKey, parseHash, routeToHash } from '../src/game/share';

const NOW = new Date('2026-12-11T15:00:00Z');

describe('share links', () => {
  it('no hash (or #daily) is today\'s Daily level', () => {
    for (const h of ['', '#', '#daily']) {
      expect(parseHash(h, NOW)).toEqual({ kind: 'level', daily: true, seed: 'daily-2026-12-11', overrides: {} });
    }
  });

  it('parses a seed with overrides and round-trips it', () => {
    const r = parseHash('#seed=Amber%20Fox-42&biome=ruins&len=20&diff=0.6', NOW);
    expect(r).toEqual({ kind: 'level', daily: false, seed: 'amber-fox-42', overrides: { biome: 'ruins', length: 20, difficulty: 0.6 } });
    expect(parseHash(routeToHash(r), NOW)).toEqual(r);
  });

  it('ignores or clamps bad values', () => {
    const r = parseHash('#seed=x&biome=moon&len=999&diff=7', NOW);
    expect(r).toEqual({ kind: 'level', daily: false, seed: 'x', overrides: { length: 60, difficulty: 1 } });
    expect(parseHash('#seed=x&len=abc', NOW)).toEqual({ kind: 'level', daily: false, seed: 'x', overrides: {} });
  });

  it('a Daily level shares as its dated seed, so the link outlives the day', () => {
    const daily = parseHash('', NOW);
    expect(routeToHash(daily)).toBe('#seed=daily-2026-12-11');
    expect(parseHash(routeToHash(daily), new Date('2027-01-01'))).toEqual(daily);
  });

  it('keeps the test room reachable', () => {
    expect(parseHash('#room=test', NOW)).toEqual({ kind: 'room', room: 'test' });
    expect(levelKey(parseHash('#room=test', NOW))).toBe('room:test');
  });
});

describe('personal bests', () => {
  const memory = (): StorageLike & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  };
  const res = (frames: number) => ({ frames, deaths: 1, shards: 0, totalShards: 2 });

  it('keeps the fastest time under an afterglow: key', () => {
    const s = memory();
    expect(submitResult(s, 'seed=a', res(600))).toEqual({ previous: null, isBest: true });
    expect(submitResult(s, 'seed=a', res(700)).isBest).toBe(false);
    expect(submitResult(s, 'seed=a', res(500))).toEqual({ previous: res(600), isBest: true });
    expect(loadBest(s, 'seed=a')).toEqual(res(500));
    expect([...s.data.keys()].every((k) => k.startsWith(STORAGE_PREFIX))).toBe(true);
  });

  it('survives missing or broken storage', () => {
    expect(submitResult(null, 'k', res(1)).isBest).toBe(true);
    const s = memory();
    s.data.set(`${STORAGE_PREFIX}pb:k`, '{not json');
    expect(loadBest(s, 'k')).toBeNull();
    const throwing: StorageLike = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
    expect(submitResult(throwing, 'k', res(1)).isBest).toBe(true);
  });

  it('formats times', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(60 * 75 + 30)).toBe('1:15.50');
  });
});
