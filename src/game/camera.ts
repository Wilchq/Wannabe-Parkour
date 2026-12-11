/**
 * Follow camera, updated at the fixed step and interpolated for drawing.
 * Horizontally it leads in the direction of motion. Vertically it holds the height of the
 * last surface stood on, so jumps don't bob the screen; it follows at once when falling
 * below that surface (easing the view down to show the landing), and when climbing more than
 * a band above it.
 */
import type { Level } from '../sim/level';
import type { Player } from '../sim/player';

const LOOK_AHEAD = 56;
const LOOK_SPEED = 0.035;
const FOLLOW_X = 0.16;
const FOLLOW_Y = 0.07;
const FOLLOW_Y_FALL = 0.22;
/** How far (px) above the last surface the player may go before the camera rises. */
const UP_BAND = 72;
/** Where the focus height sits on screen (fraction of view height from the top). */
const FOCUS_Y = 0.64;
/** While falling fast the focus rises on screen by up to this fraction, to show the landing. */
const FALL_LOOK = 0.22;
/** Fall speeds (px/s) over which the look-down blends in. */
const FALL_LOOK_FROM = 60;
const FALL_LOOK_TO = 220;
/** How quickly the look-down blends in and back out (per step). */
const FALL_LOOK_EASE = 0.06;

export class Camera {
  x = 0;
  y = 0;
  private prevX = 0;
  private prevY = 0;
  private look = 0;
  private focusY = 0;
  private focusFrac = FOCUS_Y;

  constructor(
    public viewW: number,
    public viewH: number,
  ) {}

  /** Jumps straight to the player (level start, respawn). */
  snap(player: Player, level: Level): void {
    this.look = player.facing * LOOK_AHEAD * 0.4;
    this.focusY = player.bottom;
    this.focusFrac = FOCUS_Y;
    this.x = this.targetX(player);
    this.y = this.targetY();
    this.clamp(level);
    this.prevX = this.x;
    this.prevY = this.y;
  }

  update(player: Player, level: Level): void {
    this.prevX = this.x;
    this.prevY = this.y;

    const speedLook = Math.max(-1, Math.min(1, player.vx / 200));
    const wantLook = Math.abs(player.vx) < 20 ? player.facing * LOOK_AHEAD * 0.4 : speedLook * LOOK_AHEAD;
    this.look += (wantLook - this.look) * LOOK_SPEED;
    this.x += (this.targetX(player) - this.x) * FOLLOW_X;

    const anchored = player.onGround || player.state === 'LedgeHang' || player.state === 'Mantle';
    const feet = player.bottom;
    let falling = false;
    if (anchored) this.focusY = feet;
    else if (feet > this.focusY) {
      this.focusY = feet;
      falling = true;
    } else if (feet < this.focusY - UP_BAND) this.focusY = feet + UP_BAND;
    const look = falling ? Math.max(0, Math.min(1, (player.vy - FALL_LOOK_FROM) / (FALL_LOOK_TO - FALL_LOOK_FROM))) : 0;
    this.focusFrac += (FOCUS_Y - FALL_LOOK * look - this.focusFrac) * FALL_LOOK_EASE;
    this.y += (this.targetY() - this.y) * (falling ? FOLLOW_Y_FALL : FOLLOW_Y);
    this.clamp(level);
  }

  /** Interpolated top-left of the view in world pixels (unrounded). */
  view(alpha: number): { x: number; y: number } {
    return {
      x: this.prevX + (this.x - this.prevX) * alpha,
      y: this.prevY + (this.y - this.prevY) * alpha,
    };
  }

  private targetX(player: Player): number {
    return player.centerX + this.look - this.viewW / 2;
  }

  private targetY(): number {
    return this.focusY - this.viewH * this.focusFrac;
  }

  private clamp(level: Level): void {
    const maxX = Math.max(0, level.pixelWidth - this.viewW);
    const maxY = Math.max(0, level.pixelHeight - this.viewH);
    this.x = Math.max(0, Math.min(maxX, this.x));
    this.y = Math.max(0, Math.min(maxY, this.y));
  }
}
