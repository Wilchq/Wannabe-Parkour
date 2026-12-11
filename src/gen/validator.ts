/**
 * Level validator: proves a segment is beatable by stepping the real player physics through a
 * library of input macros between standable positions, building a reachability graph on the
 * fly (breadth-first, stopping once the exit is reached). Every probe starts from a standstill,
 * so a path found here also works when arriving with momentum.
 */
import { type InputFrame, NO_INPUT } from '../sim/input';
import { type Entity, type Level, overlapsSolid, Tile, TILE } from '../sim/level';
import type { Physics } from '../sim/physics';
import { Player, STAND_H } from '../sim/player';
import { stepPlayer } from '../sim/step';

/** A run of standable tiles on one row (inclusive columns). */
export interface Span {
  id: number;
  ty: number;
  tx0: number;
  tx1: number;
}

export type MacroKind = 'jump' | 'edge' | 'walk' | 'chain' | 'slide';

/** A serialisable input recipe for one probe. */
export interface Macro {
  kind: MacroKind;
  dir: 1 | -1;
  /** Start position on the span: far end (max run-up), middle, or near the edge. */
  start: 0 | 1 | 2;
  /**
   * When the move happens. From the far end: once the player is within `at` px of the span's
   * edge in the running direction (so every part of a long span is covered at full speed).
   * From the middle or near the edge: after `at` frames.
   */
  at: number;
  /** Frames jump is held (jump), or frames of sliding before a long jump (slide, 0 = none). */
  hold: number;
  /** Keep steering in the air (true) or let go after take-off. */
  keep: boolean;
}

export interface Edge {
  from: number;
  to: number;
  macro: Macro;
}

const MAX_FRAMES = 300;
/** Distances (px) before the edge at which a running move is triggered. */
const TRIGGERS = [4, 14, 28, 46, 70, 100, 140, 190, 250];
/** Past the last trigger, long spans get one every this many px, so a jump can start anywhere. */
const TRIGGER_STEP = 36;

function* triggers(length: number): Generator<number> {
  for (const at of TRIGGERS) {
    if (at > length + 4) return;
    yield at;
  }
  for (let at = TRIGGERS[TRIGGERS.length - 1]! + TRIGGER_STEP; at <= length + 4; at += TRIGGER_STEP) yield at;
}
const HOLDS = [99, 10, 4];

/** True if a tile can be passed through by the player's body. */
function passable(t: number): boolean {
  return t === Tile.Empty || t === Tile.OneWay;
}

/** True if the player can stand on top of tile (tx, ty). Springs launch, so they are not. */
function standable(lv: Level, tx: number, ty: number): boolean {
  const t = lv.get(tx, ty);
  if (t !== Tile.Solid && t !== Tile.OneWay && t !== Tile.Crumble) return false;
  return passable(lv.get(tx, ty - 1)) && passable(lv.get(tx, ty - 2));
}

export class Validator {
  readonly spans: Span[] = [];
  private readonly spanAt = new Map<number, number>();
  /** Probes run so far (for stats). */
  probes = 0;

  /** Analyses columns [x0, x1) of the level. */
  constructor(
    private readonly lv: Level,
    private readonly phys: Physics,
    x0: number,
    x1: number,
  ) {
    const a = Math.max(0, x0);
    const b = Math.min(lv.width, x1);
    for (let ty = 1; ty < lv.height; ty++) {
      let tx = a;
      while (tx < b) {
        if (!standable(lv, tx, ty)) {
          tx++;
          continue;
        }
        const start = tx;
        while (tx < b && standable(lv, tx, ty)) tx++;
        const span: Span = { id: this.spans.length, ty, tx0: start, tx1: tx - 1 };
        this.spans.push(span);
        for (let i = start; i < tx; i++) this.spanAt.set(ty * lv.width + i, span.id);
      }
    }
  }

  /** The span containing tile (tx, ty), or -1. */
  spanOf(tx: number, ty: number): number {
    return this.spanAt.get(ty * this.lv.width + tx) ?? -1;
  }

  /**
   * Greedy best-first search from `from` to a span satisfying `isGoal`. Every span keeps a
   * resumable list of macros; each step runs the next macro of the open span closest to
   * `target` (tile coords), so mostly left-to-right segments are solved with few probes.
   * Returns the path's edges, or null once every macro of every reached span has failed.
   */
  findPath(from: number, target: { tx: number; ty: number }, isGoal: (s: Span) => boolean): Edge[] | null {
    const start = this.spans[from];
    if (!start) return null;
    if (isGoal(start)) return [];
    const parent = new Map<number, Edge>();
    const open = new Map<number, Generator<Macro>>([[from, this.macrosFor(start)]]);
    const seen = new Set([from]);
    const h = (s: Span): number =>
      Math.abs(target.tx - Math.max(s.tx0, Math.min(s.tx1, target.tx))) + Math.abs(target.ty - s.ty) * 1.5;
    while (open.size > 0) {
      let best = -1;
      let bestH = Infinity;
      for (const sid of open.keys()) {
        const hv = h(this.spans[sid]!);
        if (hv < bestH) {
          bestH = hv;
          best = sid;
        }
      }
      const next = open.get(best)!.next();
      if (next.done) {
        open.delete(best);
        continue;
      }
      const to = this.probe(best, next.value).span;
      if (to < 0 || seen.has(to)) continue;
      seen.add(to);
      parent.set(to, { from: best, to, macro: next.value });
      if (isGoal(this.spans[to]!)) {
        const path: Edge[] = [];
        for (let cur = to; cur !== from; ) {
          const e = parent.get(cur)!;
          path.unshift(e);
          cur = e.from;
        }
        return path;
      }
      open.set(to, this.macrosFor(this.spans[to]!));
    }
    return null;
  }

  /**
   * Looks for a macro from one of `fromSpans` that touches `target` and lands safely on one of
   * `landOn` (spans known to lead to the exit). Used to check that a shard is reachable and
   * escapable.
   */
  reachesAndEscapes(target: Entity, fromSpans: readonly number[], landOn: ReadonlySet<number>): boolean {
    for (const sid of fromSpans) {
      for (const macro of this.macrosFor(this.spans[sid]!)) {
        if ((macro.kind !== 'jump' && macro.kind !== 'edge') || !macro.keep) continue;
        const r = this.probe(sid, macro, target);
        if (r.touched && r.span >= 0 && landOn.has(r.span)) return true;
      }
    }
    return false;
  }

  /**
   * Runs one macro from a span. Returns the span it comes to rest on (-1 for death, timeout or
   * landing back where it started), whether it touched `target`, and optionally the trajectory.
   */
  probe(from: number, m: Macro, target?: Entity, trace?: number[]): { span: number; touched: boolean } {
    this.probes++;
    const lv = this.lv;
    const span = this.spans[from]!;
    lv.resetDynamic();
    const p = new Player(this.startX(span, m), span.ty * TILE - STAND_H);
    p.facing = m.dir;
    stepPlayer(p, NO_INPUT, this.phys, lv);
    if (!p.onGround) return { span: -1, touched: false };

    let touched = false;
    let left = false;
    let wallDir: 1 | -1 = m.dir;
    let flips = 0;
    let releaseFrame = -1;
    let edgeJumpAt = -1;
    let stuck = 0;
    const tRect = target ? { x: target.tx * TILE, y: target.ty * TILE } : null;

    // Rightmost / leftmost standing x on the start span, for distance-to-edge triggers.
    const edgeX = m.dir === 1 ? (span.tx1 + 1) * TILE - p.w : span.tx0 * TILE;
    let go = -1; // frame the move was triggered

    for (let f = 0; f < MAX_FRAMES; f++) {
      if (go < 0) {
        const dist = m.dir === 1 ? edgeX - p.x : p.x - edgeX;
        if (m.start === 0 ? dist <= m.at || !p.onGround : f >= m.at) go = f;
      }
      const t = go < 0 ? -1 : f - go; // frames since the move started
      const inp: InputFrame = { ...NO_INPUT };
      const steer = (d: 1 | -1): void => {
        if (d === 1) inp.right = true;
        else inp.left = true;
      };
      switch (m.kind) {
        case 'jump':
          if (t < 0 || m.keep || p.onGround) steer(m.dir);
          inp.jump = t >= 0 && t < m.hold;
          break;
        case 'edge':
          steer(m.dir);
          if (edgeJumpAt < 0 && !p.onGround) edgeJumpAt = f;
          inp.jump = edgeJumpAt >= 0;
          break;
        case 'walk':
          if (m.keep || !left) steer(m.dir);
          break;
        case 'chain': {
          // Jump, then wall-jump back and forth whenever a wall is touched.
          steer(wallDir);
          if (t < 0) break;
          const atWall =
            !p.onGround &&
            t > 2 &&
            (p.state === 'WallSlide' || p.state === 'WallRun' || overlapsSolid(lv, p.x + wallDir, p.y, p.w, p.h));
          if (atWall && releaseFrame < 0 && flips < 10) releaseFrame = f;
          if (releaseFrame === f) {
            inp.jump = false; // let go for one frame so the next press counts
          } else if (releaseFrame >= 0 && f === releaseFrame + 1) {
            wallDir = wallDir === 1 ? -1 : 1;
            inp.left = wallDir === -1;
            inp.right = wallDir === 1;
            inp.jump = true;
            flips++;
            releaseFrame = -1;
          } else {
            inp.jump = true;
          }
          break;
        }
        case 'slide':
          steer(m.dir);
          if (t >= 0) inp.down = true;
          if (m.hold > 0 && t >= m.hold) {
            inp.down = false;
            inp.jump = true;
          }
          break;
      }
      stepPlayer(p, inp, this.phys, lv);
      if (trace && f % 2 === 0) trace.push(p.centerX, p.bottom);
      if (p.state === 'Dead') return { span: -1, touched };
      if (tRect && !touched) {
        touched = p.x < tRect.x + TILE && p.x + p.w > tRect.x && p.y < tRect.y + TILE && p.y + p.h > tRect.y;
      }
      if (!p.onGround) {
        left = true;
        continue;
      }
      // Pushing against a wall on the ground for a while goes nowhere.
      stuck = Math.abs(p.vx) < 1 ? stuck + 1 : 0;
      if (stuck > 12) return { span: -1, touched };
      const sid = this.spanUnder(p);
      if (sid < 0) continue; // e.g. sliding through a tunnel
      if (sid !== from) return { span: sid, touched };
      if (left) return { span: -1, touched }; // came back down where it started
    }
    return { span: -1, touched };
  }

  /** Macros to try from a span, most promising first. */
  *macrosFor(span: Span): Generator<Macro> {
    const length = (span.tx1 - span.tx0 + 1) * TILE;
    for (const dir of [1, -1] as const) {
      // Running moves from the far end, triggered at distances before the edge.
      const run = { dir, start: 0 as const, at: 0, hold: 0, keep: true };
      yield { ...run, kind: 'edge' };
      for (const at of triggers(length)) {
        for (const hold of HOLDS) {
          yield { ...run, kind: 'jump', at, hold };
          yield { ...run, kind: 'jump', at, hold, keep: false };
        }
      }
      yield { ...run, kind: 'walk' };
      yield { ...run, kind: 'walk', keep: false };
      for (const at of [4, 28, 70]) if (at <= length + 4) yield { ...run, kind: 'chain', at };
      for (const at of [20, 60, 110]) {
        if (at > length + 4) break;
        for (const hold of [0, 8, 20]) yield { ...run, kind: 'slide', at, hold };
      }
      // Standing moves from the middle and from the edge.
      for (const start of [1, 2] as const) {
        const still = { dir, start, at: 0, hold: 0, keep: true };
        for (const hold of HOLDS) {
          yield { ...still, kind: 'jump', hold };
          yield { ...still, kind: 'jump', hold, keep: false };
        }
        yield { ...still, kind: 'chain' };
      }
    }
  }

  private startX(span: Span, m: Pick<Macro, 'dir' | 'start'>): number {
    const left = span.tx0 * TILE;
    const right = (span.tx1 + 1) * TILE - 10;
    if (m.start === 1) return Math.round((left + right) / 2);
    const far = m.dir === 1 ? left : right;
    const near = m.dir === 1 ? right - 1 : left + 1;
    return m.start === 0 ? far : near;
  }

  private spanUnder(p: Player): number {
    if (p.bottom % TILE !== 0) return -1;
    const ty = p.bottom / TILE;
    const mid = this.spanOf(Math.floor(p.centerX / TILE), ty);
    if (mid >= 0) return mid;
    const l = this.spanOf(Math.floor(p.x / TILE), ty);
    return l >= 0 ? l : this.spanOf(Math.floor((p.x + p.w - 1) / TILE), ty);
  }
}
