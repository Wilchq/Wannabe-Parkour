/**
 * LevelRecipe + seed -> Level, fully deterministic. Segments are laid out left to right in
 * rhythm groups with breathers; each one is validated with the real physics, rebuilt from a
 * derived seed at lower difficulty if it fails, and replaced by a known-safe segment as a
 * last resort.
 */
import { BIOMES } from '../biomes';
import { hashString, Rng } from '../core/rng';
import { type Entity, Level, Tile, TILE } from '../sim/level';
import { DEFAULT_PHYSICS, type Physics } from '../sim/physics';
import { MECHANICS, SEGMENT_TYPES, type SegmentType } from './catalog';
import { Reach } from './reach';
import type { LevelRecipe } from './recipe';
import { BUILDERS, MAX_SEGMENT_WIDTH, NEEDS, type SegOut } from './segments';
import { type Edge, Validator } from './validator';

export const LEVEL_HEIGHT = 48;
const MIN_GY = 10;
const MAX_GY = 42;
const START_GY = 30;
const TRIES = 4;
/** Columns of previous level kept in view when validating a segment (its run-up). */
const LOOK_BACK = 8;

export interface SegmentReport {
  type: SegmentType;
  x0: number;
  x1: number;
  difficulty: number;
  /** Builds needed (1 = first try). */
  tries: number;
  /** Replaced by the known-safe fallback. */
  fallback: boolean;
}

export interface GeneratedLevel {
  level: Level;
  recipe: LevelRecipe;
  /** Golden path: one polyline (flat x, y pairs in px) per validated move. */
  path: number[][];
  segments: SegmentReport[];
  /** Validator probes used (performance stat). */
  probes: number;
}

const UP_TYPES: ReadonlySet<SegmentType> = new Set(['chimney', 'wallClimb', 'springAscent', 'onewayStairs']);
const DOWN_TYPES: ReadonlySet<SegmentType> = new Set(['dropShaft', 'descent']);
/** Rough seconds per column of each segment type, for checkpoint pacing. */
const PACE: Partial<Record<SegmentType, number>> = { chimney: 0.35, wallClimb: 0.18, onewayStairs: 0.2, springAscent: 0.18 };

class Builder {
  readonly lv: Level;
  x = 2;
  gy = START_GY;
  readonly path: number[][] = [];
  readonly segments: SegmentReport[] = [];
  probes = 0;
  private readonly reach: Reach;

  constructor(
    readonly recipe: LevelRecipe,
    readonly phys: Physics,
    maxWidth: number,
  ) {
    this.lv = new Level(maxWidth, LEVEL_HEIGHT, new Uint8Array(maxWidth * LEVEL_HEIGHT), [], { tx: 0, ty: 0 });
    this.reach = new Reach(phys);
  }

  /** Builds and validates one segment, retrying and falling back as needed. */
  segment(index: number, type: SegmentType, d: number, checkpoint = false): void {
    const plan: Array<[SegmentType, number]> = [];
    for (let t = 0; t < TRIES; t++) plan.push([type, d * Math.pow(0.6, t)]);
    plan.push(['gaps', 0], ['rest', 0]);
    for (let attempt = 0; attempt < plan.length; attempt++) {
      const [ty, diff] = plan[attempt]!;
      const out = this.tryBuild(index, attempt, ty, diff, checkpoint);
      if (out) {
        this.segments.push({ type: ty, x0: this.x, x1: out.end, difficulty: diff, tries: attempt + 1, fallback: ty !== type });
        this.x = out.end;
        this.gy = out.gy;
        return;
      }
    }
    throw new Error(`segment ${index} could not be built`); // 'rest' always validates
  }

  private tryBuild(index: number, attempt: number, type: SegmentType, d: number, checkpoint: boolean): SegOut | null {
    const lv = this.lv;
    const x0 = this.x;
    const snapshot = this.snapshot(x0);
    const entities = lv.entities.length;
    const rng = new Rng(`${this.recipe.seed}/seg${index}/${type}/try${attempt}`);
    const out = BUILDERS[type]({
      rng,
      d,
      lv,
      x: x0,
      gy: this.gy,
      minGy: MIN_GY,
      maxGy: MAX_GY,
      reach: this.reach,
      checkpoint,
    });
    const ok = out.end - x0 <= MAX_SEGMENT_WIDTH && this.validate(x0, out);
    if (!ok) {
      this.restore(x0, snapshot);
      lv.entities.length = entities;
      return null;
    }
    return out;
  }

  private validate(x0: number, out: SegOut): boolean {
    const v = new Validator(this.lv, this.phys, x0 - LOOK_BACK, out.end);
    const entry = v.spanOf(x0, this.gy);
    const exit = { tx: out.end - 1, ty: out.gy };
    const path =
      entry >= 0 ? v.findPath(entry, exit, (s) => s.ty === exit.ty && s.tx0 <= exit.tx && s.tx1 >= exit.tx) : null;
    if (!path) {
      this.probes += v.probes;
      return false;
    }
    this.recordPath(v, path);
    this.tryShard(v, x0, out, entry, path);
    this.probes += v.probes;
    return true;
  }

  /** Re-runs the path's macros to record their trajectories for the debug overlay. */
  private recordPath(v: Validator, path: Edge[]): void {
    for (const e of path) {
      const trace: number[] = [];
      v.probe(e.from, e.macro, undefined, trace);
      this.path.push(trace);
    }
  }

  /** Sometimes places an optional shard above the path, kept only if reachable and escapable. */
  private tryShard(v: Validator, x0: number, out: SegOut, entry: number, path: Edge[]): void {
    const rng = new Rng(`${this.recipe.seed}/shard/${x0}`);
    if (path.length === 0 || !rng.chance(0.45)) return;
    const onPath = new Set([entry, ...path.map((e) => e.to)]);
    const host = v.spans[rng.pick([...onPath])]!;
    const tx = rng.int(host.tx0, host.tx1);
    const ty = host.ty - rng.int(4, 5);
    if (ty < 1 || this.lv.get(tx, ty) !== Tile.Empty || tx < x0 || tx >= out.end) return;
    const shard: Entity = { kind: 'shard', tx, ty };
    if (v.reachesAndEscapes(shard, [host.id], onPath)) this.lv.entities.push(shard);
  }

  private snapshot(x0: number): Uint8Array {
    const lv = this.lv;
    const w = Math.min(MAX_SEGMENT_WIDTH + 1, lv.width - x0);
    const snap = new Uint8Array(w * lv.height);
    for (let y = 0; y < lv.height; y++) snap.set(lv.tiles.subarray(y * lv.width + x0, y * lv.width + x0 + w), y * w);
    return snap;
  }

  private restore(x0: number, snap: Uint8Array): void {
    const lv = this.lv;
    const w = snap.length / lv.height;
    for (let y = 0; y < lv.height; y++) lv.tiles.set(snap.subarray(y * w, y * w + w), y * lv.width + x0);
  }

  /** Copies the used part of the grid into a right-sized level. */
  finish(): Level {
    const lv = this.lv;
    const width = this.x;
    const tiles = new Uint8Array(width * lv.height);
    for (let y = 0; y < lv.height; y++) tiles.set(lv.tiles.subarray(y * lv.width, y * lv.width + width), y * width);
    return new Level(width, lv.height, tiles, lv.entities, lv.start);
  }
}

/** Picks the next challenge type: biome weights, recipe emphasis, and room to climb or drop. */
function pickType(rng: Rng, recipe: LevelRecipe, gy: number, last: SegmentType | null): SegmentType {
  const weights = BIOMES[recipe.biome].segmentWeights;
  const emphasized = new Set<SegmentType>(recipe.emphasis.flatMap((m) => [...MECHANICS[m]]));
  const up = gy - MIN_GY;
  const down = MAX_GY - gy;
  const options: Array<[SegmentType, number]> = [];
  for (const t of SEGMENT_TYPES) {
    if (t === 'rest' || t === last) continue;
    let w = weights[t] ?? 0;
    if (NEEDS[t].up > up || NEEDS[t].down > down) w = 0;
    if (emphasized.has(t)) w *= 3;
    // Drift back towards the middle of the level's height range.
    if (UP_TYPES.has(t)) w *= up > 20 ? 1.6 : up < 10 ? 0.3 : 1;
    if (DOWN_TYPES.has(t)) w *= down > 20 ? 1.6 : down < 10 ? 0.3 : 1;
    if (w > 0) options.push([t, w]);
  }
  const total = options.reduce((s, o) => s + o[1], 0);
  let r = rng.next() * total;
  for (const [t, w] of options) {
    r -= w;
    if (r <= 0) return t;
  }
  return 'gaps';
}

export function generateLevel(recipe: LevelRecipe, phys: Physics = DEFAULT_PHYSICS): GeneratedLevel {
  const rng = new Rng(`gen/${recipe.seed}`);
  const n = recipe.length;
  const b = new Builder(recipe, phys, (Math.ceil(n * 1.7) + 6) * MAX_SEGMENT_WIDTH);
  const lv = b.lv;

  // Start: a wall on the left and a short runway.
  for (let y = 0; y < lv.height; y++) lv.set(0, y, Tile.Solid), lv.set(1, y, Tile.Solid);
  lv.start = { tx: b.x + 2, ty: b.gy - 1 };
  b.segment(-1, 'rest', 0);

  const fixed = recipe.segments;
  let index = 0;
  let sinceCheckpoint = 0;
  let checkpointEvery = rng.range(30, 45);
  let last: SegmentType | null = null;
  while (index < n) {
    // A rhythm group of 2-4 challenges with rising intensity, then a breather.
    const group = Math.min(n - index, rng.int(2, 4));
    for (let j = 0; j < group; j++, index++) {
      const t = n === 1 ? 0 : index / (n - 1);
      const base = recipe.difficulty.start + (recipe.difficulty.end - recipe.difficulty.start) * t;
      const spec = fixed?.[index];
      let type: SegmentType = spec?.type ?? pickType(rng, recipe, b.gy, last);
      if (NEEDS[type].up > b.gy - MIN_GY || NEEDS[type].down > MAX_GY - b.gy) type = 'gaps';
      const ramp = group > 1 ? (j / (group - 1) - 0.5) * 0.16 : 0;
      const intensity = spec?.intensity !== undefined ? (spec.intensity - 0.5) * 0.4 : 0;
      const d = Math.max(0, Math.min(1, base + ramp + intensity));
      const x0 = b.x;
      b.segment(index, type, d, type === 'rest' && sinceCheckpoint > 15);
      sinceCheckpoint += (b.x - x0) * (PACE[type] ?? 0.13);
      last = type;
    }
    if (index >= n) break;
    const due = sinceCheckpoint >= checkpointEvery;
    b.segment(1000 + index, 'rest', 0, due);
    if (due) {
      sinceCheckpoint = 0;
      checkpointEvery = rng.range(30, 45);
    }
  }

  // Goal: a final runway with the portal, and a wall on the right.
  const gx = b.x;
  for (let x = gx; x < gx + 10; x++) for (let y = b.gy; y < lv.height; y++) lv.set(x, y, Tile.Solid);
  lv.entities.push({ kind: 'goal', tx: gx + 6, ty: b.gy - 1 });
  for (let y = 0; y < lv.height; y++) lv.set(gx + 10, y, Tile.Solid), lv.set(gx + 11, y, Tile.Solid);
  b.x = gx + 12;

  return { level: b.finish(), recipe, path: b.path, segments: b.segments, probes: b.probes };
}

/** Stable fingerprint of a level's tiles and entities (for determinism tests and caching). */
export function levelHash(level: Level): string {
  const ents = level.entities.map((e) => `${e.kind}${e.tx},${e.ty}`).join(';');
  let tiles = '';
  for (let i = 0; i < level.tiles.length; i += 4096) tiles += String.fromCharCode(...level.tiles.subarray(i, i + 4096));
  return hashString(`${level.width}x${level.height}|${level.start.tx},${level.start.ty}|${ents}|${tiles}`)
    .map((h) => h.toString(16).padStart(8, '0'))
    .join('');
}

export { TILE };
