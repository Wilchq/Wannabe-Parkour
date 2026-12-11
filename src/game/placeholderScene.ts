import { Rng } from '../core/rng';
import { ditheredGradient } from '../render/dither';
import type { Screen } from '../render/screen';

/**
 * M0 placeholder: a dithered dusk sky, two parallax skylines and a runner-sized block,
 * to check pixel-perfect scaling, the fixed-step loop and interpolated rendering.
 * Replaced by the real title scene in M5.
 */

const SKY = ['#14102a', '#2b1f45', '#5a2f5e', '#a2475e', '#e0745a', '#f2a65a'];
const SUN = '#f7d08a';
const FAR = '#4b2d52';
const FAR_WINDOW = '#c8615a';
const NEAR = '#24182f';
const NEAR_WINDOW = '#f2d49b';
const GROUND = '#120d1a';
const GROUND_EDGE = '#e8c39e';
const RUNNER = '#e8e1d3';
const STAR = '#cfc6e0';

const STRIP_W = 512;
const RUN_SPEED = 9 * 16; // px/s: the brief's base run speed (9 tiles/s)

export class PlaceholderScene {
  private sky: HTMLCanvasElement = document.createElement('canvas');
  private readonly far: HTMLCanvasElement;
  private readonly near: HTMLCanvasElement;
  private camX = 0;
  private prevCamX = 0;
  private tick = 0;

  constructor(private readonly screen: Screen) {
    const rng = new Rng('afterglow-m0');
    this.far = makeSkyline(rng.fork('far'), 120, 50, 110, FAR, FAR_WINDOW, 0.04);
    this.near = makeSkyline(rng.fork('near'), 80, 24, 70, NEAR, NEAR_WINDOW, 0.08);
    this.buildSky();
    screen.onResize(() => this.buildSky());
  }

  update(): void {
    this.prevCamX = this.camX;
    this.camX += RUN_SPEED / 60;
    this.tick++;
  }

  render(alpha: number): void {
    const { ctx, width: w, height: h } = this.screen;
    const cam = this.prevCamX + (this.camX - this.prevCamX) * alpha;
    const groundY = h - 40;

    ctx.drawImage(this.sky, 0, 0);
    drawStrip(ctx, this.far, cam * 0.15, groundY - this.far.height + 4, w);
    drawStrip(ctx, this.near, cam * 0.4, groundY - this.near.height + 6, w);

    ctx.fillStyle = GROUND;
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = GROUND_EDGE;
    ctx.fillRect(0, groundY, w, 1);

    // Runner placeholder: 10x18 (the player hitbox), bobbing at a run-cycle rate.
    const bob = Math.round(Math.abs(Math.sin(((this.tick + alpha) / 60) * Math.PI * 4)) * 2);
    ctx.fillStyle = RUNNER;
    ctx.fillRect(Math.round(w * 0.3), groundY - 18 - bob, 10, 18);
  }

  private buildSky(): void {
    const { width: w, height: h } = this.screen;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ditheredGradient(ctx, w, h, SKY);

    const rng = new Rng('afterglow-m0-stars');
    ctx.fillStyle = STAR;
    for (let i = 0; i < w / 6; i++) {
      ctx.fillRect(rng.int(0, w - 1), rng.int(0, Math.floor(h * 0.4)), 1, 1);
    }

    // Low pixel sun just above the horizon.
    const cx = Math.round(w * 0.68);
    const cy = h - 80;
    const r = 22;
    ctx.fillStyle = SUN;
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y));
      ctx.fillRect(cx - half, cy + y, half * 2 + 1, 1);
    }
    this.sky = c;
  }
}

/** A horizontally tileable strip of building silhouettes with a few lit windows. */
function makeSkyline(
  rng: Rng,
  height: number,
  minH: number,
  maxH: number,
  body: string,
  windowColor: string,
  windowChance: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = STRIP_W;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  let x = 0;
  while (x < STRIP_W) {
    const bw = Math.min(rng.int(14, 38), STRIP_W - x);
    const bh = rng.int(minH, maxH);
    const top = height - bh;
    ctx.fillStyle = body;
    ctx.fillRect(x, top, bw, bh);
    if (rng.chance(0.3)) ctx.fillRect(x + rng.int(2, Math.max(2, bw - 4)), top - rng.int(3, 8), 1, 8); // antenna
    ctx.fillStyle = windowColor;
    for (let wy = top + 4; wy < height - 3; wy += 4) {
      for (let wx = x + 3; wx < x + bw - 3; wx += 3) {
        if (rng.chance(windowChance)) ctx.fillRect(wx, wy, 1, 2);
      }
    }
    x += bw + rng.int(0, 3);
  }
  return c;
}

/** Draws a tileable strip scrolled by `offset`, snapped to whole pixels. */
function drawStrip(ctx: CanvasRenderingContext2D, strip: HTMLCanvasElement, offset: number, y: number, w: number): void {
  const start = -(Math.round(offset) % strip.width);
  for (let x = start; x < w; x += strip.width) ctx.drawImage(strip, x, Math.round(y));
}
