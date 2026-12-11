import { describe, expect, it } from 'vitest';
import { computeViewport, MAX_HEIGHT, MAX_WIDTH, MIN_HEIGHT, MIN_WIDTH } from '../src/render/viewport';

const sizes: Array<[number, number, number]> = [
  [1920, 1080, 1],
  [1366, 768, 1],
  [1440, 900, 2],
  [2560, 1440, 1],
  [3440, 1440, 1],
  [1280, 720, 1.25],
  [1536, 864, 1.25],
  [390, 844, 3], // phone, portrait
  [844, 390, 3], // phone, landscape
  [800, 600, 1],
];

describe('computeViewport (pixel-perfect)', () => {
  it.each(sizes)('%i x %i @ %f uses an integer scale and fits', (w, h, dpr) => {
    const vp = computeViewport(w, h, dpr, 'pixel-perfect');
    expect(Number.isInteger(vp.scale)).toBe(true);
    expect(vp.scale).toBeGreaterThanOrEqual(1);
    expect(vp.height).toBeGreaterThanOrEqual(MIN_HEIGHT);
    expect(vp.height).toBeLessThanOrEqual(MAX_HEIGHT);
    expect(vp.width).toBeGreaterThanOrEqual(MIN_WIDTH);
    expect(vp.width).toBeLessThanOrEqual(MAX_WIDTH);
    // The canvas fits the window, in device pixels.
    expect(vp.width * vp.scale).toBeLessThanOrEqual(Math.floor(w * dpr));
    expect(vp.height * vp.scale).toBeLessThanOrEqual(Math.floor(h * dpr));
    // Offsets land on whole device pixels.
    expect(Number.isInteger(vp.cssLeft * dpr)).toBe(true);
    expect(Number.isInteger(vp.cssTop * dpr)).toBe(true);
  });

  it('gives 1080p a 480x270 view at 4x', () => {
    expect(computeViewport(1920, 1080, 1, 'pixel-perfect')).toMatchObject({ width: 480, height: 270, scale: 4 });
  });

  it('falls back to fractional scaling when the window is tiny', () => {
    const vp = computeViewport(200, 150, 1, 'pixel-perfect');
    expect(vp.scale).toBeLessThan(1);
    expect(vp.width * vp.scale).toBeLessThanOrEqual(200 + 1e-9);
    expect(vp.height * vp.scale).toBeLessThanOrEqual(150 + 1e-9);
  });
});

describe('computeViewport (fill)', () => {
  it.each(sizes)('%i x %i @ %f fills one axis exactly', (w, h, dpr) => {
    const vp = computeViewport(w, h, dpr, 'fill');
    const fillsW = Math.abs(vp.width * vp.scale - Math.floor(w * dpr)) < 1e-6;
    const fillsH = Math.abs(vp.height * vp.scale - Math.floor(h * dpr)) < 1e-6;
    expect(fillsW || fillsH).toBe(true);
  });
});
