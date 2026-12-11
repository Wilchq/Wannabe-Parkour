import { computeViewport, type ScaleMode, type Viewport } from './viewport';

/**
 * The game canvas. Its backing store is the internal (art) resolution; the browser
 * upscales it with nearest-neighbour, by an integer factor in pixel-perfect mode.
 */
export class Screen {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  viewport: Viewport;
  private mode: ScaleMode;
  private readonly listeners: Array<(vp: Viewport) => void> = [];

  constructor(canvas: HTMLCanvasElement, mode: ScaleMode = 'pixel-perfect') {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;
    this.mode = mode;
    this.viewport = this.applyViewport();

    window.addEventListener('resize', () => this.resize());
    // Zooming or moving to another monitor changes devicePixelRatio without always firing resize.
    this.watchDpr();
  }

  get width(): number {
    return this.viewport.width;
  }

  get height(): number {
    return this.viewport.height;
  }

  setMode(mode: ScaleMode): void {
    this.mode = mode;
    this.resize();
  }

  /** Returns an unsubscribe. */
  onResize(listener: (vp: Viewport) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private resize(): void {
    this.viewport = this.applyViewport();
    for (const l of this.listeners) l(this.viewport);
  }

  private applyViewport(): Viewport {
    const vp = computeViewport(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, this.mode);
    if (this.canvas.width !== vp.width) this.canvas.width = vp.width;
    if (this.canvas.height !== vp.height) this.canvas.height = vp.height;
    const s = this.canvas.style;
    s.width = `${vp.cssWidth}px`;
    s.height = `${vp.cssHeight}px`;
    s.left = `${vp.cssLeft}px`;
    s.top = `${vp.cssTop}px`;
    // Resizing a canvas resets its context state.
    this.ctx.imageSmoothingEnabled = false;
    return vp;
  }

  private watchDpr(): void {
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener(
      'change',
      () => {
        this.resize();
        this.watchDpr();
      },
      { once: true },
    );
  }
}
