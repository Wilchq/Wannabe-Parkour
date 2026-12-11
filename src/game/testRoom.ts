/**
 * The hand-built M1 test room: one section per move, left to right.
 * Built with rectangle fills, then parsed like any ASCII map.
 */
import { Level } from '../sim/level';

const W = 216;
const H = 36;
const FLOOR = 30;

class Grid {
  readonly cells: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));

  fill(x0: number, x1: number, y0: number, y1: number, ch: string): this {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.cells[y]![x] = ch;
    return this;
  }

  set(x: number, y: number, ch: string): this {
    this.cells[y]![x] = ch;
    return this;
  }

  /** A pit in the floor with spikes at the bottom. */
  pit(x0: number, x1: number): this {
    return this.fill(x0, x1, FLOOR, H - 3, '.').fill(x0, x1, H - 2, H - 2, '^');
  }

  rows(): string[] {
    return this.cells.map((r) => r.join(''));
  }
}

export function buildTestRoom(): Level {
  const g = new Grid();
  g.fill(0, W - 1, FLOOR, H - 1, '#'); // floor
  g.fill(0, 1, 0, H - 1, '#').fill(W - 2, W - 1, 0, H - 1, '#'); // side walls

  // A: runway with auto-vault blocks and a 1-tile step.
  g.set(4, FLOOR - 1, 'S');
  g.set(16, FLOOR - 1, '#').set(24, FLOOR - 1, '#');
  g.fill(30, 33, FLOOR - 1, FLOOR - 1, '#');

  // B: gaps of 3, 5 and 6 tiles over spike pits.
  g.pit(38, 40).pit(47, 51).pit(58, 63);
  g.set(70, FLOOR - 1, 'C');

  // C: slide tunnel (a one-tile gap under a block too tall to jump).
  g.fill(76, 86, 18, FLOOR - 2, '#');

  // D: wall-jump chimney up to a plateau.
  g.fill(94, 94, 12, FLOOR - 4, '#');
  g.fill(98, 113, 16, FLOOR - 1, '#');
  g.set(101, 15, 'C');

  // E: wall-run wall on the plateau, then a big drop (landing roll) past a ledge block.
  g.fill(110, 113, 12, 15, '#');
  g.fill(122, 123, 21, 22, '#');
  g.set(136, FLOOR - 1, 'C');

  // F: one-way stairs over spikes, with a shard at the top.
  g.fill(142, 153, FLOOR - 1, FLOOR - 1, '^');
  g.fill(143, 145, 27, 27, '=').fill(147, 149, 24, 24, '=').fill(151, 153, 21, 21, '=');
  g.set(152, 19, '*');

  // G: flow run: vaults, short gaps, a ledge wall, then the goal.
  g.set(162, FLOOR - 1, '#').set(170, FLOOR - 1, '#');
  g.pit(175, 176).set(181, FLOOR - 1, '#').pit(186, 188);
  g.set(192, FLOOR - 1, 'C');
  g.fill(198, 202, 26, FLOOR - 1, '#');
  g.set(209, FLOOR - 1, 'G');

  return Level.fromAscii(g.rows());
}
