/** Tiny pixel particles (dust, death burst). Stepped at the fixed rate with their own RNG. */
import { Rng } from '../core/rng';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

export interface Burst {
  count: number;
  color: string;
  /** Velocity spread (px/s) around the base velocity. */
  speed: number;
  vx?: number;
  vy?: number;
  life?: number;
  gravity?: number;
}

const DT = 1 / 60;

export class Particles {
  private readonly list: Particle[] = [];
  private readonly rng = new Rng('particles');

  emit(x: number, y: number, b: Burst): void {
    for (let i = 0; i < b.count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const s = this.rng.range(0.3, 1) * b.speed;
      const life = (b.life ?? 0.4) * this.rng.range(0.6, 1);
      this.list.push({
        x,
        y,
        vx: (b.vx ?? 0) + Math.cos(a) * s,
        vy: (b.vy ?? 0) + Math.sin(a) * s,
        life,
        maxLife: life,
        color: b.color,
        gravity: b.gravity ?? 300,
      });
    }
  }

  update(): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]!;
      p.life -= DT;
      if (p.life <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * DT;
      p.vx *= 0.96;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    }
  }

  render(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const p of this.list) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - camX), Math.round(p.y - camY), 1, 1);
    }
  }
}
