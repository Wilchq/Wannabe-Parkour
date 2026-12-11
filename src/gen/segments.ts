/**
 * Segment builders: `(context) -> tiles + entities + exit`. Each one writes only inside its own
 * columns [x, end), starts on the entry ground row and ends with a flat exit runway, so
 * segments chain left to right without overlapping. Rows: `gy` is the row of the floor tile the
 * player stands on (feet at gy * 16); smaller rows are higher up.
 */
import type { Rng } from '../core/rng';
import { type Level, Tile, type TileId } from '../sim/level';
import type { SegmentType } from './catalog';
import type { Reach } from './reach';

export interface SegCtx {
  rng: Rng;
  /** Difficulty 0..1. */
  d: number;
  lv: Level;
  /** First column of the segment. */
  x: number;
  /** Entry ground row. */
  gy: number;
  /** Highest and lowest ground rows allowed. */
  minGy: number;
  maxGy: number;
  reach: Reach;
  /** Rest segments only: place a checkpoint lantern. */
  checkpoint?: boolean;
}

export interface SegOut {
  /** One past the last column used. */
  end: number;
  /** Exit ground row. */
  gy: number;
}

/** Widest any builder goes, in columns (for snapshots). */
export const MAX_SEGMENT_WIDTH = 48;

/** Room a builder needs above (rows up) and below (rows down) its entry row. */
export const NEEDS: Record<SegmentType, { up: number; down: number }> = {
  rest: { up: 0, down: 0 },
  gaps: { up: 0, down: 0 },
  rooftops: { up: 0, down: 0 },
  chimney: { up: 7, down: 0 },
  wallClimb: { up: 3, down: 0 },
  dropShaft: { up: 0, down: 5 },
  slideTunnel: { up: 0, down: 0 },
  spikeCorridor: { up: 0, down: 0 },
  crumbleBridge: { up: 0, down: 0 },
  springAscent: { up: 4, down: 0 },
  onewayStairs: { up: 6, down: 0 },
  descent: { up: 0, down: 3 },
};

/** Spare pixels left on every jump: generous on easy levels, tight on hard ones. */
export function margin(d: number): number {
  return Math.round(28 - 22 * d);
}

// ---------------------------------------------------------------- painting helpers

/** Solid ground from row gy down to the bottom, columns [x0, x1). */
function ground(lv: Level, x0: number, x1: number, gy: number): void {
  for (let x = x0; x < x1; x++) for (let y = gy; y < lv.height; y++) lv.set(x, y, Tile.Solid);
}

/** Fills columns [x0, x1) and rows y0..y1 (inclusive) with a tile. */
function fill(lv: Level, x0: number, x1: number, y0: number, y1: number, t: TileId = Tile.Solid): void {
  for (let x = x0; x < x1; x++) for (let y = Math.max(0, y0); y <= y1; y++) lv.set(x, y, t);
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- builders

function rest(c: SegCtx): SegOut {
  const len = c.checkpoint ? 8 : c.rng.int(5, 7);
  ground(c.lv, c.x, c.x + len, c.gy);
  if (c.checkpoint) c.lv.entities.push({ kind: 'checkpoint', tx: c.x + Math.floor(len / 2), ty: c.gy - 1 });
  return { end: c.x + len, gy: c.gy };
}

function gaps(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  let cx = c.x;
  let gy = c.gy;
  ground(lv, cx, cx + 3, gy);
  cx += 3;
  const n = Math.min(4, 2 + Math.floor(d * 2.5));
  for (let i = 0; i < n; i++) {
    const ny = clamp(gy - rng.int(-2, d > 0.3 ? 2 : 1), c.minGy, c.maxGy);
    const maxG = c.reach.maxGap(gy - ny, margin(d));
    const g = maxG <= 1 ? 1 : rng.int(Math.max(1, Math.ceil(maxG * (0.4 + d * 0.3))), maxG);
    cx += g;
    gy = ny;
    const len = i === n - 1 ? rng.int(3, 4) : rng.int(d > 0.6 ? 2 : 3, 5);
    ground(lv, cx, cx + len, gy);
    cx += len;
  }
  return { end: cx, gy };
}

function rooftops(c: SegCtx): SegOut {
  const { rng, lv } = c;
  const stop = c.x + rng.int(16, 24);
  let cx = c.x;
  let gy = c.gy;
  ground(lv, cx, cx + 3, gy);
  cx += 3;
  while (cx < stop - 3) {
    const flat = rng.int(3, 6);
    ground(lv, cx, cx + flat, gy);
    cx += flat;
    const f = rng.next();
    if (f < 0.5) {
      // A vent to vault.
      ground(lv, cx, cx + 1, gy);
      lv.set(cx, gy - 1, Tile.Solid);
      cx += 1;
    } else if (f < 0.75) {
      gy = clamp(gy + rng.pick([-1, 1]), c.minGy, c.maxGy);
    } else {
      cx += rng.int(1, 2);
    }
  }
  ground(lv, cx, cx + 3, gy);
  return { end: cx + 3, gy };
}

function chimney(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  const h = clamp(rng.int(4, 6 + Math.round(d * 5)), 4, c.gy - c.minGy - 2);
  ground(lv, c.x, c.x + 3, c.gy);
  const lx = c.x + 3;
  ground(lv, lx, lx + 4, c.gy);
  // Hanging left wall: walk in underneath, climb between it and the plateau.
  fill(lv, lx, lx + 1, c.gy - h - 2, c.gy - 3);
  const rx = lx + 4;
  ground(lv, rx, rx + 4, c.gy - h);
  return { end: rx + 4, gy: c.gy - h };
}

function wallClimb(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  const run = rng.int(5, 7);
  ground(lv, c.x, c.x + run, c.gy);
  let hw = 3 + (rng.next() < d ? 1 : 0) + (d > 0.75 && rng.chance(0.5) ? 1 : 0);
  hw = clamp(hw, 2, c.gy - c.minGy);
  const len = rng.int(4, 6);
  ground(lv, c.x + run, c.x + run + len, c.gy - hw);
  return { end: c.x + run + len, gy: c.gy - hw };
}

function dropShaft(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  const dh = clamp(rng.int(5, 6 + Math.round(d * 5)), 4, c.maxGy - c.gy);
  ground(lv, c.x, c.x + 4, c.gy);
  const sx = c.x + 4;
  const sw = rng.int(3, 4);
  const by = c.gy + dh;
  // Hanging right wall, open at the bottom so the exit runs underneath it.
  fill(lv, sx + sw, sx + sw + 1, c.gy - 2, by - 3);
  // Small ledges on its inner face to catch.
  for (let r = c.gy + 2 + rng.int(0, 1); r <= by - 4; r += rng.int(3, 4)) lv.set(sx + sw - 1, r, Tile.Solid);
  const end = sx + sw + 1 + 4;
  ground(lv, sx, end, by);
  // Harder: spikes straight below the cliff, so the drop needs steering.
  if (d > 0.45) fill(lv, sx, sx + (sw >= 4 ? 2 : 1), by - 1, by - 1, Tile.Spike);
  return { end, gy: by };
}

function slideTunnel(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  const run = rng.int(4, 6);
  const len = clamp(4 + Math.round(d * 6) + rng.int(0, 2), 4, 12);
  const end = c.x + run + len + 3;
  ground(lv, c.x, end, c.gy);
  fill(lv, c.x + run, c.x + run + len, c.gy - 8, c.gy - 2);
  return { end, gy: c.gy };
}

function spikeCorridor(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  const len = rng.int(12, 20);
  const end = c.x + len;
  ground(lv, c.x, end, c.gy);
  const low = d > 0.6 && rng.chance(0.7);
  const maxPatch = low ? 2 : clamp(c.reach.maxGap(0, margin(d)) - 1, 1, 3);
  for (let cx = c.x + 3; cx < end - 4; ) {
    const pw = Math.min(rng.int(1, maxPatch), end - 4 - cx);
    fill(lv, cx, cx + pw, c.gy - 1, c.gy - 1, Tile.Spike);
    cx += pw + rng.int(2, 4);
  }
  if (low) {
    // A spiked ceiling: only short hops fit underneath.
    fill(lv, c.x + 2, end - 2, c.gy - 5, c.gy - 5);
    fill(lv, c.x + 2, end - 2, c.gy - 4, c.gy - 4, Tile.Spike);
  }
  return { end, gy: c.gy };
}

function crumbleBridge(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  const run = rng.int(3, 4);
  const len = clamp(5 + Math.round(d * 5) + rng.int(0, 2), 4, 12);
  ground(lv, c.x, c.x + run, c.gy);
  for (let i = 0; i < len; i++) {
    const hole = d > 0.5 && i % 4 === 2 && i < len - 1;
    if (!hole) lv.set(c.x + run + i, c.gy, Tile.Crumble);
  }
  const exit = c.x + run + len;
  ground(lv, exit, exit + 4, c.gy);
  return { end: exit + 4, gy: c.gy };
}

function springAscent(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  ground(lv, c.x, c.x + 5, c.gy);
  lv.set(c.x + 3, c.gy, Tile.Spring);
  let gy = c.gy - clamp(rng.int(4, 6), 3, c.gy - c.minGy);
  let cx = c.x + 5;
  const blen = rng.int(3, 5);
  ground(lv, cx, cx + blen, gy);
  cx += blen;
  if (d > 0.5 && gy - c.minGy >= 4) {
    // A second spring on the first ledge, under a taller wall.
    lv.set(cx - 2, gy, Tile.Spring);
    gy -= clamp(rng.int(4, 6), 3, gy - c.minGy);
    ground(lv, cx, cx + 4, gy);
    cx += 4;
  } else {
    ground(lv, cx, cx + 2, gy);
    cx += 2;
  }
  return { end: cx, gy };
}

function onewayStairs(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  ground(lv, c.x, c.x + 3, c.gy);
  let cx = c.x + 3;
  let gy = c.gy;
  const steps = rng.int(3, 4);
  for (let i = 0; i < steps && gy - 3 >= c.minGy + 2; i++) {
    cx += rng.int(1, 2);
    gy -= rng.int(2, 3);
    fill(lv, cx, cx + 3, gy, gy, Tile.OneWay);
    cx += 3;
  }
  cx += 1;
  gy = Math.max(c.minGy, gy - rng.int(1, 2));
  // Easy: a floor underneath to retry from. Hard: a drop.
  if (d < 0.5) ground(lv, c.x + 3, cx, c.gy);
  ground(lv, cx, cx + 4, gy);
  return { end: cx + 4, gy };
}

function descent(c: SegCtx): SegOut {
  const { rng, lv, d } = c;
  let cx = c.x;
  let gy = c.gy;
  ground(lv, cx, cx + 3, gy);
  cx += 3;
  const n = rng.int(3, 4);
  for (let i = 0; i < n; i++) {
    const drop = clamp(rng.int(1, 3), 0, c.maxGy - gy);
    const maxG = c.reach.maxGap(-drop, margin(d));
    cx += rng.int(1, Math.max(1, maxG - 1));
    gy += drop;
    const len = i === n - 1 ? 4 : rng.int(3, 5);
    ground(lv, cx, cx + len, gy);
    cx += len;
  }
  return { end: cx, gy };
}

export const BUILDERS: Record<SegmentType, (c: SegCtx) => SegOut> = {
  rest,
  gaps,
  rooftops,
  chimney,
  wallClimb,
  dropShaft,
  slideTunnel,
  spikeCorridor,
  crumbleBridge,
  springAscent,
  onewayStairs,
  descent,
};
