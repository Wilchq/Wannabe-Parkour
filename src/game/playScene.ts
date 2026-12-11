/** Plays one level: steps the world, follows it with the camera and draws everything. */
import type { Input } from '../core/input';
import { SIM_DT } from '../core/loop';
import { Backdrop } from '../render/backdrop';
import { drawDynamicTiles, drawEntities, prerenderLevel } from '../render/levelRenderer';
import { Particles } from '../render/particles';
import { PlayerSprite } from '../render/playerRenderer';
import type { Screen } from '../render/screen';
import { type InputFrame, NO_INPUT } from '../sim/input';
import type { Level } from '../sim/level';
import { DEFAULT_PHYSICS, type Physics } from '../sim/physics';
import { World } from '../sim/world';
import { Camera } from './camera';
import { DebugOverlay, type DebugInfo } from './debug';

const DUST = '#c9b8a6';
const BURST = '#e8e1d3';
const BURST_SCARF = '#f2a65a';
const SPARK = '#ffcf6b';

export interface SceneOptions {
  level: Level;
  debug: DebugInfo;
  /** Open the debug overlay right away (kept open across regenerated levels). */
  debugOpen?: boolean;
  /** Debug R: replace this level with a new one. */
  onRegenerate?: () => void;
  /** Called once when the goal is reached. */
  onFinish?: (world: World) => void;
}

export class PlayScene {
  readonly world: World;
  private readonly level: Level;
  private readonly phys: Physics = { ...DEFAULT_PHYSICS };
  private readonly camera: Camera;
  private readonly backdrop: Backdrop;
  private readonly particles = new Particles();
  private readonly sprite = new PlayerSprite();
  private readonly debug: DebugOverlay;
  private layer: HTMLCanvasElement;
  private lastInput: InputFrame = NO_INPUT;
  private time = 0;
  private readonly unsubscribe: Array<() => void> = [];

  constructor(
    private readonly screen: Screen,
    input: Input,
    private readonly opts: SceneOptions,
  ) {
    const level = (this.level = opts.level);
    this.world = new World(level, this.phys);
    this.camera = new Camera(screen.width, screen.height);
    this.camera.snap(this.world.player, level);
    this.sprite.reset(this.world.player);
    this.backdrop = new Backdrop(opts.debug.seed);
    this.backdrop.resize(screen.width, screen.height);
    this.layer = prerenderLevel(level);
    this.unsubscribe.push(
      screen.onResize((vp) => {
        this.camera.viewW = vp.width;
        this.camera.viewH = vp.height;
        this.backdrop.resize(vp.width, vp.height);
      }),
    );

    this.debug = new DebugOverlay(() => this.world, this.phys, opts.debug, screen.canvas, (sx, sy) => {
      const v = this.camera.view(1);
      return { x: sx + Math.round(v.x), y: sy + Math.round(v.y) };
    });
    if (opts.debugOpen) this.debug.setVisible(true);
    this.unsubscribe.push(
      input.onKey((code) => {
        if (code === 'F3') this.debug.toggle();
        if (!this.debug.visible) return;
        if (code === 'KeyR') opts.onRegenerate?.();
        if (code === 'KeyT') this.restart();
      }),
    );
  }

  get debugOpen(): boolean {
    return this.debug.visible;
  }

  dispose(): void {
    for (const u of this.unsubscribe) u();
    this.debug.dispose();
  }

  update(input: InputFrame): void {
    this.lastInput = input;
    this.time += SIM_DT;
    this.world.update(input);
    this.spawnEffects();
    if (this.world.events.includes('goal')) this.opts.onFinish?.(this.world);
    if (this.world.events.includes('respawn')) {
      this.camera.snap(this.world.player, this.level);
      this.sprite.reset(this.world.player);
    }
    this.camera.update(this.world.player, this.level);
    this.sprite.step(this.world.player, this.time);
    this.particles.update();
  }

  render(alpha: number, now: number): void {
    const { ctx, width: w, height: h } = this.screen;
    // The world scrolls by whole pixels; the player is placed relative to the unrounded camera,
    // so it stays steady on screen instead of jittering by a pixel against it.
    const camF = this.camera.view(alpha);
    const cam = { x: Math.round(camF.x), y: Math.round(camF.y) };
    const p = this.world.player;

    this.backdrop.render(ctx, w, h, cam.x, cam.y, Math.max(0, this.level.pixelHeight - h));
    ctx.drawImage(this.layer, -cam.x, -cam.y);
    drawDynamicTiles(ctx, this.level, cam.x, cam.y, w, h, this.time);
    drawEntities(ctx, this.level.entities, cam.x, cam.y, this.time, this.world.checkpoint, this.world.collected);

    const wx = p.prevX + (p.x - p.prevX) * alpha;
    const wy = p.prevY + (p.y - p.prevY) * alpha;
    this.sprite.draw(ctx, p, wx, wy, Math.round(wx - camF.x), Math.round(wy - camF.y), camF.x, camF.y);
    this.particles.render(ctx, cam.x, cam.y);

    this.debug.frame(now);
    this.debug.draw(ctx, cam.x, cam.y, this.lastInput);
  }

  /** Back to the start: timer, deaths, shards and crumbled tiles reset. */
  restart(): void {
    this.world.restart();
    this.camera.snap(this.world.player, this.level);
    this.sprite.reset(this.world.player);
  }

  private spawnEffects(): void {
    const p = this.world.player;
    const feetX = p.centerX;
    const feetY = p.bottom;
    for (const e of p.events) {
      switch (e) {
        case 'land':
        case 'jump':
        case 'longJump':
          this.particles.emit(feetX, feetY - 1, { count: 5, color: DUST, speed: 40, vy: -20, life: 0.3, gravity: 60 });
          break;
        case 'spring':
          this.particles.emit(feetX, feetY - 1, { count: 10, color: '#d8fbe5', speed: 60, vy: 30, life: 0.35, gravity: 120 });
          break;
        case 'hardLand':
        case 'roll':
          this.particles.emit(feetX, feetY - 1, { count: 12, color: DUST, speed: 80, vy: -30, life: 0.4, gravity: 80 });
          break;
        case 'wallJump':
        case 'wallRun': {
          const wx = p.vx > 0 || p.facing === -1 ? p.x : p.x + p.w;
          this.particles.emit(wx, p.y + p.h / 2, { count: 6, color: DUST, speed: 40, life: 0.3, gravity: 40 });
          break;
        }
        case 'death':
          this.particles.emit(p.centerX, p.y + p.h / 2, { count: 24, color: BURST, speed: 160, life: 0.5, gravity: 200 });
          this.particles.emit(p.centerX, p.y + p.h / 2, { count: 10, color: BURST_SCARF, speed: 120, life: 0.5, gravity: 200 });
          break;
      }
    }
    if (p.state === 'WallSlide' && Math.floor(this.time * 60) % 4 === 0) {
      const wx = p.facing === 1 ? p.x + p.w : p.x;
      this.particles.emit(wx, p.y + 3, { count: 1, color: DUST, speed: 10, vy: -10, life: 0.3, gravity: 0 });
    }
    for (const e of this.world.events) {
      if (e === 'checkpoint' || e === 'shard' || e === 'goal') {
        this.particles.emit(p.centerX, p.y, { count: 14, color: SPARK, speed: 70, vy: -40, life: 0.6, gravity: 60 });
      }
    }
  }
}
