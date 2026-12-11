import { describe, expect, it } from 'vitest';
import { Validator } from '../src/gen/validator';
import { Level } from '../src/sim/level';
import { DEFAULT_PHYSICS as P } from '../src/sim/physics';

/**
 * Fixtures: `S` marks the start tile (standing in it), `E` the exit tile (standing in it).
 * Both letters are air; the validator must get from the span under S to the span under E.
 */
function solvable(rows: string[]): boolean {
  let s = { tx: 0, ty: 0 };
  let e = { tx: 0, ty: 0 };
  const clean = rows.map((r, ty) =>
    [...r]
      .map((ch, tx) => {
        if (ch === 'S') s = { tx, ty };
        if (ch === 'E') e = { tx, ty };
        return ch === 'S' || ch === 'E' ? '.' : ch;
      })
      .join(''),
  );
  const lv = Level.fromAscii(clean);
  const v = new Validator(lv, P, 0, lv.width);
  const from = v.spanOf(s.tx, s.ty + 1);
  const to = v.spanOf(e.tx, e.ty + 1);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThanOrEqual(0);
  return v.findPath(from, { tx: e.tx, ty: e.ty + 1 }, (sp) => sp.id === to) !== null;
}

const gapRoom = (gap: number): string[] => [
  '.'.repeat(40),
  '.'.repeat(40),
  '.'.repeat(40),
  `.S${'.'.repeat(8 + gap + 3)}E${'.'.repeat(40 - 15 - gap)}`.slice(0, 40),
  `${'#'.repeat(10)}${'.'.repeat(gap)}${'#'.repeat(30 - gap)}`,
  `${'#'.repeat(10)}${'.'.repeat(gap)}${'#'.repeat(30 - gap)}`,
];

describe('validator', () => {
  it('clears gaps up to the running-jump distance (plus a ledge grab on the far side), not beyond', () => {
    expect(solvable(gapRoom(4))).toBe(true);
    expect(solvable(gapRoom(6))).toBe(true);
    // Falling just short, the hands still catch the far edge and mantle up.
    expect(solvable(gapRoom(7))).toBe(true);
    expect(solvable(gapRoom(11))).toBe(false);
  });

  it('climbs a 3-tile ledge directly and a 4-tile wall with a jump + grab/wall run, but not 8 tiles', () => {
    const wall = (h: number): string[] => {
      const rows: string[] = [];
      for (let y = 0; y < 14; y++) {
        const top = 12 - h;
        if (y === top - 1) rows.push('...............E....');
        else if (y === 11) rows.push(`.S${'.'.repeat(10)}${y >= top ? '########' : '........'}`);
        else if (y >= 12) rows.push('####################');
        else rows.push(`${'.'.repeat(12)}${y >= top ? '########' : '........'}`);
      }
      return rows;
    };
    expect(solvable(wall(3))).toBe(true);
    expect(solvable(wall(4))).toBe(true);
    expect(solvable(wall(8))).toBe(false);
  });

  it('wall-jumps up a chimney but cannot climb a single tall wall', () => {
    // Open air on the left (the level edge counts as a wall, so keep it far away).
    const shaft = (withLeftWall: boolean): string[] => {
      const rows: string[] = [];
      for (let y = 0; y < 18; y++) {
        const pad = '.'.repeat(16);
        if (y === 3) rows.push(`${pad}........E.......`);
        else if (y < 4) rows.push(`${pad}................`);
        else if (y < 15) rows.push(`${pad}...${withLeftWall && y < 14 ? '#' : '.'}...#########`);
        else if (y === 15) rows.push(`${pad}.S.....#########`);
        else rows.push('#'.repeat(32));
      }
      return rows;
    };
    expect(solvable(shaft(true))).toBe(true);
    expect(solvable(shaft(false))).toBe(false);
  });

  it('gets through a slide tunnel', () => {
    expect(
      solvable([
        '..............................',
        '.........##########...........',
        '.........##########...........',
        '.........##########...........',
        '.........##########...........',
        '.........##########...........',
        '.S.......................E....',
        '##############################',
      ]),
    ).toBe(true);
  });

  it('never routes through spikes', () => {
    expect(
      solvable([
        '..............................',
        '..............................',
        '.S..^^^^^^^^^^^^^^^^^^^^^...E.',
        '##############################',
      ]),
    ).toBe(false);
  });

  it('uses springs to reach high ledges', () => {
    const rows = [
      '....................',
      '..........E.........',
      ...Array.from({ length: 8 }, () => '.........#######....'),
      '.S.......#######....',
      '#####T##############',
    ];
    expect(solvable(rows)).toBe(true);
    expect(solvable(rows.map((r) => r.replace('T', '#')))).toBe(false);
  });

  it('crosses a crumbling bridge', () => {
    expect(
      solvable([
        '..............................',
        '..............................',
        '.S.......................E....',
        '#####~~~~~~~~~~~~~~~~~~~######',
      ]),
    ).toBe(true);
  });
});
