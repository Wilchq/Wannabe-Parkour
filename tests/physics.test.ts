import { describe, expect, it } from 'vitest';
import { DEFAULT_PHYSICS as P, TARGETS } from '../src/sim/physics';
import { flatRoom, SIM_DT, standingPlayer, step, stepUntil, TILE } from './helpers';

const within = (actual: number, target: number, tol = 0.05): void => {
  expect(Math.abs(actual - target) / target, `${actual} vs target ${target}`).toBeLessThanOrEqual(tol);
};

describe('physics sanity (targets within 5%)', () => {
  const level = flatRoom();

  it('reaches full run speed in ~0.15 s and stops in ~0.08 s', () => {
    const p = standingPlayer(level, 10);
    const up = stepUntil(p, level, { right: true }, (q) => q.vx >= P.runSpeed);
    within(up * SIM_DT, TARGETS.accelTime, 0.12);
    expect(p.vx).toBeCloseTo(TARGETS.runSpeed * TILE);
    const down = stepUntil(p, level, {}, (q) => q.vx === 0);
    within(down * SIM_DT, TARGETS.stopTime, 0.25); // 5 frames ≈ 0.083 s
  });

  it('full jump: 3.5 tiles high, ~0.35 s to apex', () => {
    const p = standingPlayer(level, 10);
    const y0 = p.y;
    let minY = y0;
    let apexFrame = 0;
    for (let i = 1; i < 120; i++) {
      step(p, level, { jump: true });
      if (p.y < minY) {
        minY = p.y;
        apexFrame = i;
      }
    }
    within(y0 - minY, TARGETS.jumpHeight * TILE);
    within(apexFrame * SIM_DT, TARGETS.jumpApexTime, 0.06);
  });

  it('tap jump: ~1.25 tiles high', () => {
    const p = standingPlayer(level, 10);
    const y0 = p.y;
    let minY = y0;
    step(p, level, { jump: true });
    for (let i = 0; i < 60; i++) {
      step(p, level, {});
      minY = Math.min(minY, p.y);
    }
    within(y0 - minY, TARGETS.tapHeight * TILE, 0.08);
  });

  it('running jump at base speed travels ~6 tiles before landing', () => {
    const p = standingPlayer(level, 10);
    stepUntil(p, level, { right: true }, (q) => q.vx >= P.runSpeed);
    step(p, level, { right: true }, 10);
    const x0 = p.x;
    step(p, level, { right: true, jump: true });
    stepUntil(p, level, { right: true, jump: true }, (q) => q.onGround);
    within(p.x - x0, TARGETS.runJumpDistance * TILE);
  });

  it('falls at most at the max fall speed, and at terminal velocity when fast-falling', () => {
    const tall = flatRoom(40, 400, 399);
    const p = standingPlayer(tall, 10, 399);
    p.teleport(p.x, 0);
    step(p, tall, {}, 120);
    expect(p.vy).toBeCloseTo(P.maxFallSpeed);
    step(p, tall, { down: true }, 60);
    within(p.vy, TARGETS.terminalVelocity * TILE);
  });

  it('falls smoothly: gravity eases in after the apex and eases out near the cap, no snaps', () => {
    const tall = flatRoom(40, 400, 399);
    const p = standingPlayer(tall, 10, 399);
    p.teleport(p.x, 0);
    let prev = p.vy;
    let prevDv = 0;
    for (let i = 0; i < 90; i++) {
      step(p, tall, {}, 1);
      const dv = p.vy - prev;
      expect(dv).toBeGreaterThanOrEqual(0);
      // Acceleration never changes by more than 40 % of full fall gravity between frames
      // (a hard speed cap would cut it by 100 % in one frame).
      if (i > 0) expect(Math.abs(dv - prevDv)).toBeLessThan(P.gravity * P.fallGravityMult * SIM_DT * 0.4);
      prev = p.vy;
      prevDv = dv;
    }
  });

  it('derived constants are sane', () => {
    expect(P.gravity).toBeGreaterThan(0);
    expect(P.jumpCutMult).toBeGreaterThan(0);
    expect(P.jumpCutMult).toBeLessThan(1);
    expect(P.fallGravityMult).toBeGreaterThan(1);
    expect(P.flowMax).toBe((TARGETS.flowCap - TARGETS.runSpeed) * TILE);
  });
});
