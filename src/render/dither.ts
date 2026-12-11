/** Ordered (Bayer 4x4) dithering helpers. */

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Threshold in (0, 1) for pixel (x, y). */
export function bayer4(x: number, y: number): number {
  return ((BAYER4[(y & 3) * 4 + (x & 3)] as number) + 0.5) / 16;
}

/** '#rrggbb' -> [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Fills a w x h vertical gradient through `colors` (top to bottom, '#rrggbb'), dithering
 * between neighbouring colours so that no in-between colours are introduced.
 */
export function ditheredGradient(ctx: CanvasRenderingContext2D, w: number, h: number, colors: readonly string[]): void {
  if (colors.length === 0 || w <= 0 || h <= 0) return;
  const rgb = colors.map(hexToRgb);
  const bands = rgb.length - 1;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    const t = bands === 0 ? 0 : (y / Math.max(1, h - 1)) * bands;
    const i = Math.min(Math.max(0, bands - 1), Math.floor(t));
    const f = t - i;
    const a = rgb[i] as [number, number, number];
    const b = rgb[Math.min(bands, i + 1)] as [number, number, number];
    for (let x = 0; x < w; x++) {
      const c = f > bayer4(x, y) ? b : a;
      const o = (y * w + x) * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
