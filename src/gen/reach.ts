/**
 * Reachability model for the builders, measured with the real player physics:
 * how far a full running jump at base speed travels before landing at a given height.
 * (The validator then proves each segment with the actual simulation.)
 */
import { NO_INPUT } from '../sim/input';
import { Level, TILE } from '../sim/level';
import { DEFAULT_PHYSICS, type Physics } from '../sim/physics';
import { PLAYER_W, Player } from '../sim/player';

export class Reach {
  /** Feet trajectory of a running jump: [dx, rise] in px from take-off. */
  private readonly arc: Array<[number, number]> = [];
  readonly peak: number;

  constructor(phys: Physics = DEFAULT_PHYSICS) {
    // A runway that ends right after take-off, over a deep pit, so the arc continues downward.
    const rows = Array.from({ length: 60 }, (_, y) => (y >= 30 ? '#'.repeat(14) : '').padEnd(200, '.'));
    rows[59] = '#'.repeat(200);
    const level = Level.fromAscii(rows);
    const p = new Player(4 * TILE, 30 * TILE - 18);
    const run = { ...NO_INPUT, right: true };
    p.update(NO_INPUT, phys, level);
    for (let i = 0; i < 300 && p.x + 1 < 14 * TILE; i++) p.update(run, phys, level); // to the edge at full speed
    const x0 = p.x;
    const y0 = p.bottom;
    p.update({ ...run, jump: true }, phys, level);
    for (let i = 0; i < 200 && !p.onGround; i++) {
      this.arc.push([p.x - x0, y0 - p.bottom]);
      p.update({ ...run, jump: true }, phys, level);
    }
    this.peak = Math.max(...this.arc.map((a) => a[1]));
  }

  /**
   * Widest gap (tiles) a running jump clears onto a platform `rise` tiles higher (negative =
   * lower), keeping `margin` px spare. 0 if the height can't be reached.
   */
  maxGap(rise: number, margin: number): number {
    const r = rise * TILE;
    if (r > this.peak - 4) return 0;
    let travel = 0;
    let descending = false;
    let prev = 0;
    for (const [dx, h] of this.arc) {
      if (h < prev) descending = true;
      prev = h;
      if (descending && h < r) break;
      travel = dx;
    }
    // Take off with only the last pixel on the edge; land with the first pixel on the far side.
    return Math.max(0, Math.floor((travel + PLAYER_W - 1 - margin) / TILE));
  }
}
