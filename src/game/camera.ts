/** Follow camera with look-ahead, updated at the fixed step and interpolated for drawing. */
import type { Level } from '../sim/level';
import type { Player } from '../sim/player';

const LOOK_AHEAD = 56;
const LOOK_SPEED = 0.04;
const FOLLOW_X = 0.14;
const FOLLOW_Y = 0.09;
const FOLLOW_Y_FAST = 0.25;

export class Camera {
  x = 0;
  y = 0;
  private prevX = 0;
  private prevY = 0;
  private look = 0;

  constructor(
    public viewW: number,
    public viewH: number,
  ) {}

  /** Jumps straight to the player (level start, respawn). */
  snap(player: Player, level: Level): void {
    this.look = player.facing * LOOK_AHEAD * 0.5;
    const [tx, ty] = this.target(player);
    this.x = this.prevX = tx;
    this.y = this.prevY = ty;
    this.clamp(level);
    this.prevX = this.x;
    this.prevY = this.y;
  }

  update(player: Player, level: Level): void {
    this.prevX = this.x;
    this.prevY = this.y;
    // Look further ahead the faster we move.
    const speedLook = Math.max(-1, Math.min(1, player.vx / 220));
    const wantLook = player.state === 'Idle' ? player.facing * LOOK_AHEAD * 0.4 : speedLook * LOOK_AHEAD;
    this.look += (wantLook - this.look) * LOOK_SPEED;
    const [tx, ty] = this.target(player);
    this.x += (tx - this.x) * FOLLOW_X;
    this.y += (ty - this.y) * (player.vy > 200 ? FOLLOW_Y_FAST : FOLLOW_Y);
    this.clamp(level);
  }

  /** Top-left corner of the view in world pixels, interpolated and snapped to whole pixels. */
  view(alpha: number): { x: number; y: number } {
    return {
      x: Math.round(this.prevX + (this.x - this.prevX) * alpha),
      y: Math.round(this.prevY + (this.y - this.prevY) * alpha),
    };
  }

  private target(player: Player): [number, number] {
    return [player.centerX + this.look - this.viewW / 2, player.y + player.h / 2 - this.viewH * 0.55];
  }

  private clamp(level: Level): void {
    const maxX = Math.max(0, level.pixelWidth - this.viewW);
    const maxY = Math.max(0, level.pixelHeight - this.viewH);
    this.x = Math.max(0, Math.min(maxX, this.x));
    this.y = Math.max(0, Math.min(maxY, this.y));
  }
}
