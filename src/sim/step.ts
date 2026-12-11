import { SIM_DT } from '../core/loop';
import type { InputFrame } from './input';
import type { Level } from './level';
import type { Physics } from './physics';
import type { Player } from './player';

/**
 * One simulation step of the player and the level's moving parts. Shared by the game and the
 * level validator, so both see exactly the same physics.
 */
export function stepPlayer(player: Player, input: InputFrame, phys: Physics, level: Level): void {
  player.update(input, phys, level);
  const feet = player.onGround ? { x: player.x, y: player.bottom, w: player.w } : null;
  level.tickDynamic(SIM_DT, feet, player);
}
