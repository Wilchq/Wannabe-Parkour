/**
 * Placeholder runner art (until the M3 atlas): a hooded body with squash & stretch,
 * a four-step run cycle and a verlet scarf.
 */
import { SIM_DT } from '../core/loop';
import type { Player, PlayerEvent } from '../sim/player';
import { Scarf } from './scarf';

const CLOAK = '#e8e1d3';
const CLOAK_SHADE = '#a99fb8';
const FACE = '#1d1428';
const SCARF = '#f2a65a';
const SCARF_TIP = '#c8615a';

/** Squash/stretch targets per event: [scaleX, scaleY]. */
const POSES: Partial<Record<PlayerEvent, [number, number]>> = {
  jump: [0.75, 1.25],
  longJump: [1.2, 0.85],
  wallJump: [0.8, 1.2],
  vault: [0.85, 1.15],
  land: [1.25, 0.8],
  hardLand: [1.4, 0.65],
  grab: [0.85, 1.15],
};

/** Render-side state for the runner: scale springs, run-cycle distance and the scarf. */
export class PlayerSprite {
  private sx = 1;
  private sy = 1;
  private runDist = 0;
  private readonly scarf = new Scarf();

  reset(p: Player): void {
    this.sx = this.sy = 1;
    const n = neck(p, p.x, p.y);
    this.scarf.reset(n.x, n.y, p.facing);
  }

  /** One fixed step, after the simulation step. */
  step(p: Player, t: number): void {
    for (const e of p.events) {
      const pose = POSES[e];
      if (pose) [this.sx, this.sy] = pose;
    }
    this.sx += (1 - this.sx) * 0.22;
    this.sy += (1 - this.sy) * 0.22;
    if (p.state === 'Run') this.runDist += Math.abs(p.vx) * SIM_DT;
    const n = neck(p, p.x, p.y);
    this.scarf.step(n.x, n.y, t);
  }

  /**
   * @param wx interpolated world x of the hitbox
   * @param wy interpolated world y of the hitbox
   * @param sx screen x of the hitbox (already pixel-snapped)
   * @param sy screen y of the hitbox
   */
  draw(ctx: CanvasRenderingContext2D, p: Player, wx: number, wy: number, sx: number, sy: number, camX: number, camY: number): void {
    if (p.state === 'Dead') return;
    const f = p.facing;
    const low = p.h < 18;
    const n = neck(p, wx, wy);
    this.scarf.render(ctx, n.x, n.y, camX, camY, SCARF, SCARF_TIP);

    const running = p.state === 'Run' && Math.abs(p.vx) > 10;
    const phase = running ? Math.floor(this.runDist / 6) % 4 : 0;
    const bob = running && phase % 2 === 1 ? 1 : 0;
    const legH = low ? 0 : 4;

    // Body scaled around the feet.
    const bw = Math.max(6, Math.round(p.w * this.sx));
    const bh = Math.max(6, Math.round((p.h - legH) * this.sy));
    const bx = sx + Math.round((p.w - bw) / 2);
    const by = sy + p.h - legH - bh - bob;
    ctx.fillStyle = CLOAK;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = CLOAK_SHADE;
    ctx.fillRect(f === 1 ? bx : bx + bw - 3, by + 2, 3, bh - 2);
    ctx.fillStyle = FACE;
    ctx.fillRect(f === 1 ? bx + bw - 4 : bx + 1, by + (low ? 2 : 3), 3, 2);

    if (!low) {
      ctx.fillStyle = CLOAK_SHADE;
      const footY = sy + p.h - legH;
      const air = p.state === 'Jump' || p.state === 'Fall';
      if (air) {
        // Tucked legs in the air, trailing behind while rising.
        ctx.fillRect(sx + 2, footY, 2, 3);
        ctx.fillRect(sx + p.w - 4, footY, 2, p.vy < 0 ? 2 : 3);
      } else {
        // Four-step cycle: stride, pass, stride (swapped), pass.
        const stride = [2, 0, -2, 0][phase]!;
        ctx.fillRect(sx + 4 + stride * f - 1, footY, 2, legH);
        ctx.fillRect(sx + 4 - stride * f + 1, footY, 2, legH);
      }
    }

    if (p.state === 'LedgeHang' || p.state === 'Mantle') {
      ctx.fillStyle = CLOAK;
      ctx.fillRect(f === 1 ? sx + p.w - 2 : sx, sy - 3, 2, 3);
    }
  }
}

/** Where the scarf is tied, in world px, for a hitbox at (x, y). */
function neck(p: Player, x: number, y: number): { x: number; y: number } {
  const low = p.h < 18;
  return { x: x + (p.facing === 1 ? 2 : p.w - 2), y: y + (low ? 2 : 6) };
}
