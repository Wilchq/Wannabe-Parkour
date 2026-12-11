/** Placeholder runner art for M1: a hooded block with legs and a scarf. Replaced by the atlas in M3. */
import type { Player } from '../sim/player';

const CLOAK = '#e8e1d3';
const CLOAK_SHADE = '#a99fb8';
const FACE = '#1d1428';
const SCARF = '#f2a65a';
const SCARF_DARK = '#c8615a';

/** Draws the player with its hitbox top-left at screen (sx, sy). */
export function drawPlayer(ctx: CanvasRenderingContext2D, p: Player, sx: number, sy: number, t: number): void {
  if (p.state === 'Dead') return;
  const f = p.facing;
  const w = p.w;
  const h = p.h;
  const low = h < 18;

  // Body with a shaded back half.
  ctx.fillStyle = CLOAK;
  ctx.fillRect(sx, sy, w, h - (low ? 0 : 4));
  ctx.fillStyle = CLOAK_SHADE;
  ctx.fillRect(f === 1 ? sx : sx + w - 3, sy + 2, 3, h - (low ? 2 : 6));

  // Face slot on the facing side.
  ctx.fillStyle = FACE;
  const faceX = f === 1 ? sx + w - 4 : sx + 1;
  ctx.fillRect(faceX, sy + (low ? 2 : 3), 3, 2);

  // Legs: alternate with distance travelled while running.
  if (!low) {
    ctx.fillStyle = CLOAK_SHADE;
    const moving = p.state === 'Run' && Math.abs(p.vx) > 10;
    const phase = moving ? Math.floor(p.x / 7) % 2 : 0;
    const air = p.state === 'Jump' || p.state === 'Fall';
    ctx.fillRect(sx + 2 + (phase ? 1 : 0), sy + h - 4, 2, air ? 3 : 4);
    ctx.fillRect(sx + w - 4 - (phase ? 1 : 0), sy + h - 4, 2, air ? 2 : 4);
  }

  // Hands over the edge while hanging.
  if (p.state === 'LedgeHang' || p.state === 'Mantle') {
    ctx.fillStyle = CLOAK;
    const hx = f === 1 ? sx + w - 2 : sx;
    ctx.fillRect(hx, sy - 3, 2, 3);
  }

  // Scarf trails behind, longer and flatter at speed.
  const neckX = f === 1 ? sx + 1 : sx + w - 2;
  const neckY = sy + (low ? 1 : 6);
  const speed = Math.min(1, Math.abs(p.vx) / 200);
  const len = 4 + Math.round(speed * 4);
  for (let i = 1; i <= len; i++) {
    const wave = Math.round(Math.sin(t * 10 - i * 0.9) * (0.4 + i * 0.15));
    const sag = Math.round((1 - speed) * i * 0.5 - Math.max(-1, Math.min(1, p.vy / 300)) * i * 0.3);
    ctx.fillStyle = i > len - 2 ? SCARF_DARK : SCARF;
    ctx.fillRect(neckX - f * i, neckY + wave + sag, 1, 2);
  }
}
