/** Pure viewport math: picks the internal resolution and the scale for a window size. */

export const MIN_HEIGHT = 240;
export const MAX_HEIGHT = 300;
export const MIN_WIDTH = 320;
export const MAX_WIDTH = 640;

export type ScaleMode = 'pixel-perfect' | 'fill';

export interface Viewport {
  /** Internal (game) resolution in art pixels. */
  width: number;
  height: number;
  /** Device pixels per art pixel; an integer in pixel-perfect mode. */
  scale: number;
  /** CSS size of the canvas element. */
  cssWidth: number;
  cssHeight: number;
  /** CSS position of the canvas' top-left corner (centred, device-pixel aligned). */
  cssLeft: number;
  cssTop: number;
}

/**
 * @param winW window width in CSS px
 * @param winH window height in CSS px
 * @param dpr  devicePixelRatio
 */
export function computeViewport(winW: number, winH: number, dpr: number, mode: ScaleMode): Viewport {
  const devW = Math.max(1, Math.floor(winW * dpr));
  const devH = Math.max(1, Math.floor(winH * dpr));

  if (mode === 'pixel-perfect') {
    // Largest integer scale that still shows at least MIN_HEIGHT x MIN_WIDTH art pixels.
    const scale = Math.min(Math.floor(devH / MIN_HEIGHT), Math.floor(devW / MIN_WIDTH));
    if (scale >= 1) {
      const height = Math.min(MAX_HEIGHT, Math.floor(devH / scale));
      const width = Math.min(MAX_WIDTH, Math.floor(devW / scale));
      return finish(width, height, scale, devW, devH, dpr);
    }
    // Window too small for even 1:1, so fall through to fractional scaling.
  }

  // Fill: fractional scale, aspect-correct, letterboxed where the aspect is extreme.
  const height = Math.round((MIN_HEIGHT + MAX_HEIGHT) / 2);
  const width = clamp(Math.round((height * devW) / devH), MIN_WIDTH, MAX_WIDTH);
  const scale = Math.min(devW / width, devH / height);
  return finish(width, height, scale, devW, devH, dpr);
}

function finish(width: number, height: number, scale: number, devW: number, devH: number, dpr: number): Viewport {
  // Offsets are whole device pixels so art pixels never straddle physical ones.
  const offsetX = Math.floor((devW - width * scale) / 2);
  const offsetY = Math.floor((devH - height * scale) / 2);
  return {
    width,
    height,
    scale,
    cssWidth: (width * scale) / dpr,
    cssHeight: (height * scale) / dpr,
    cssLeft: offsetX / dpr,
    cssTop: offsetY / dpr,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
