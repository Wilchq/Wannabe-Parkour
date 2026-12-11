import { Rng } from '../core/rng';
import { ditheredGradient } from './dither';

/**
 * Dusk backdrop: a dithered sky with stars and a low sun, plus two parallax skylines.
 * A stand-in until the per-biome parallax layers of M3.
 */

const SKY = ['#14102a', '#2b1f45', '#5a2f5e', '#a2475e', '#e0745a', '#f2a65a'];
const SUN = '#f7d08a';
const FAR = '#6a3a5e';
const FAR_WINDOW = '#b5575e';
const NEAR = '#45284c';
const NEAR_WINDOW = '#d9935f';
const STAR = '#cfc6e0';

const STRIP_W = 512;

export class Backdrop {
  private sky: HTMLCanvasElement = document.createElement('canvas');
  private readonly far: HTMLCanvasElement;
  private readonly near: HTMLCanvasElement;

  constructor(seed: string) {
    const rng = new Rng(`${seed}/backdrop`);
    this.far = makeSkyline(rng.fork('far'), 120, 50, 110, FAR, FAR_WINDOW, 0.04);
    this.near = makeSkyline(rng.fork('near'), 80, 24, 70, NEAR, NEAR_WINDOW, 0.08);
  }

  /** Rebuilds the sky for a new view size. */
  resize(w: number, h: number): void {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ditheredGradient(ctx, w, h, SKY);
    const rng = new Rng('backdrop-stars');
    ctx.fillStyle = STAR;
    for (let i = 0; i < w / 6; i++) ctx.fillRect(rng.int(0, w - 1), rng.int(0, Math.floor(h * 0.4)), 1, 1);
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

  /**
   * Skylines sit near the bottom of the view and sink as the camera climbs above the level floor.
   * @param camY  camera y in world px
   * @param maxCamY camera y when it shows the bottom of the level
   */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, camY: number, maxCamY: number): void {
    ctx.drawImage(this.sky, 0, 0);
    const climb = Math.max(0, maxCamY - camY);
    drawStrip(ctx, this.far, camX * 0.15, h - 190 + climb * 0.12, w);
    drawStrip(ctx, this.near, camX * 0.35, h - 160 + climb * 0.25, w);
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
  c.height = height + 200; // body continues below the skyline so vertical parallax never shows a gap
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  let x = 0;
  while (x < STRIP_W) {
    const bw = Math.min(rng.int(14, 38), STRIP_W - x);
    const bh = rng.int(minH, maxH);
    const top = height - bh;
    ctx.fillStyle = body;
    ctx.fillRect(x, top, bw, c.height - top);
    if (rng.chance(0.3)) ctx.fillRect(x + rng.int(2, Math.max(2, bw - 4)), top - rng.int(3, 8), 1, 8);
    ctx.fillStyle = windowColor;
    for (let wy = top + 4; wy < c.height - 3; wy += 4) {
      for (let wx = x + 3; wx < x + bw - 3; wx += 3) {
        if (rng.chance(windowChance)) ctx.fillRect(wx, wy, 1, 2);
      }
    }
    x += bw + rng.int(0, 3);
  }
  // Below the skyline the strip is solid, so vertical parallax never reveals sky underneath.
  ctx.fillStyle = body;
  ctx.fillRect(0, height, STRIP_W, c.height - height);
  return c;
}

/** Draws a tileable strip scrolled by `offset`, snapped to whole pixels. */
function drawStrip(ctx: CanvasRenderingContext2D, strip: HTMLCanvasElement, offset: number, y: number, w: number): void {
  const start = -(((Math.round(offset) % strip.width) + strip.width) % strip.width);
  for (let x = start; x < w; x += strip.width) ctx.drawImage(strip, x, Math.round(y));
}
