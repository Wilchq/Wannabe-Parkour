import { SIM_DT } from '../src/core/loop';
import { type InputFrame, NO_INPUT } from '../src/sim/input';
import { Level, TILE } from '../src/sim/level';
import { DEFAULT_PHYSICS, type Physics } from '../src/sim/physics';
import { Player } from '../src/sim/player';

export { SIM_DT, TILE };

/** A wide, tall open room with a flat floor at row `floorRow`. */
export function flatRoom(width = 200, height = 40, floorRow = 30): Level {
  const rows: string[] = [];
  for (let y = 0; y < height; y++) rows.push((y >= floorRow ? '#' : '.').repeat(width));
  return Level.fromAscii(rows);
}

/** Player standing on the floor of `level` at tile column tx. */
export function standingPlayer(level: Level, tx: number, floorRow = 30, phys: Physics = DEFAULT_PHYSICS): Player {
  const p = new Player(tx * TILE, floorRow * TILE - 18);
  p.update(NO_INPUT, phys, level); // settle onto the floor
  return p;
}

export function step(p: Player, level: Level, inp: Partial<InputFrame>, n = 1, phys: Physics = DEFAULT_PHYSICS): void {
  for (let i = 0; i < n; i++) p.update({ ...NO_INPUT, ...inp }, phys, level);
}

/** Steps until `done` or `max` steps; returns the number of steps taken. */
export function stepUntil(
  p: Player,
  level: Level,
  inp: Partial<InputFrame> | ((i: number) => Partial<InputFrame>),
  done: (p: Player) => boolean,
  max = 600,
  phys: Physics = DEFAULT_PHYSICS,
): number {
  for (let i = 0; i < max; i++) {
    const frame = typeof inp === 'function' ? inp(i) : inp;
    p.update({ ...NO_INPUT, ...frame }, phys, level);
    if (done(p)) return i + 1;
  }
  return max;
}
