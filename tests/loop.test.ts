import { describe, expect, it } from 'vitest';
import { FixedStepper, SIM_DT } from '../src/core/loop';

describe('FixedStepper', () => {
  it('runs one step per 1/60 s and carries the remainder', () => {
    const s = new FixedStepper();
    expect(s.advance(SIM_DT * 0.5)).toBe(0);
    expect(s.alpha).toBeCloseTo(0.5);
    expect(s.advance(SIM_DT * 0.75)).toBe(1);
    expect(s.alpha).toBeCloseTo(0.25);
  });

  it('runs exactly 60 steps per simulated second regardless of frame rate', () => {
    for (const fps of [30, 60, 75, 144, 240]) {
      const s = new FixedStepper();
      let steps = 0;
      for (let i = 0; i < fps * 10; i++) steps += s.advance(1 / fps);
      expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
    }
  });

  it('caps catch-up after a long stall', () => {
    const s = new FixedStepper();
    expect(s.advance(5)).toBe(8);
    expect(s.alpha).toBe(0);
  });

  it('ignores negative time', () => {
    const s = new FixedStepper();
    expect(s.advance(-1)).toBe(0);
  });
});
