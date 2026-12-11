/** The runner's scarf: a verlet chain pinned at the neck, stepped at the fixed rate. */

const SEGMENTS = 8;
const SEG_LEN = 2;
const DAMPING = 0.86;
const GRAVITY = 0.09;
const ITERATIONS = 3;

interface Pt {
  x: number;
  y: number;
  px: number;
  py: number;
}

export class Scarf {
  private readonly pts: Pt[] = [];
  private anchorX = 0;
  private anchorY = 0;

  /** Lays the scarf out flat behind the anchor (spawn, respawn). */
  reset(x: number, y: number, facing: number): void {
    this.pts.length = 0;
    for (let i = 0; i < SEGMENTS; i++) {
      const px = x - facing * i * SEG_LEN;
      this.pts.push({ x: px, y, px, py: y });
    }
    this.anchorX = x;
    this.anchorY = y;
  }

  /** One fixed step with the neck at (x, y); `t` (s) drives a gentle flutter. */
  step(x: number, y: number, t: number): void {
    if (this.pts.length === 0) this.reset(x, y, 1);
    this.anchorX = x;
    this.anchorY = y;
    for (let i = 1; i < this.pts.length; i++) {
      const p = this.pts[i]!;
      const vx = (p.x - p.px) * DAMPING;
      const vy = (p.y - p.py) * DAMPING;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY + Math.sin(t * 9 + i * 0.8) * 0.05 * i;
    }
    const head = this.pts[0]!;
    head.x = head.px = x;
    head.y = head.py = y;
    for (let k = 0; k < ITERATIONS; k++) {
      for (let i = 1; i < this.pts.length; i++) {
        const a = this.pts[i - 1]!;
        const b = this.pts[i]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d <= SEG_LEN) continue;
        const f = SEG_LEN / d;
        b.x = a.x + dx * f;
        b.y = a.y + dy * f;
      }
    }
  }

  /**
   * Draws the chain. (ox, oy) shifts the whole scarf so it follows the interpolated neck
   * position between fixed steps.
   */
  render(ctx: CanvasRenderingContext2D, neckX: number, neckY: number, camX: number, camY: number, main: string, tip: string): void {
    const ox = neckX - this.anchorX - camX;
    const oy = neckY - this.anchorY - camY;
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1]!;
      const b = this.pts[i]!;
      ctx.fillStyle = i >= this.pts.length - 2 ? tip : main;
      line(ctx, Math.round(a.x + ox), Math.round(a.y + oy), Math.round(b.x + ox), Math.round(b.y + oy));
      // The first segments are two pixels thick.
      if (i <= 3) ctx.fillRect(Math.round(b.x + ox), Math.round(b.y + oy) + 1, 1, 1);
    }
  }
}

/** Bresenham line of 1-px rects. */
function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
