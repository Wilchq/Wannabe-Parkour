/** One running level: the player, checkpoints, collectibles, deaths and the clock. DOM-free. */
import { SIM_DT } from '../core/loop';
import type { InputFrame } from './input';
import { type Entity, type Level, TILE } from './level';
import type { Physics } from './physics';
import { Player, STAND_H } from './player';
import { stepPlayer } from './step';

export type WorldEvent = 'checkpoint' | 'shard' | 'goal' | 'respawn';

export class World {
  readonly player: Player;
  /** Frames of play (the timer stops at the goal). */
  frames = 0;
  deaths = 0;
  finished = false;
  /** Frames the whole simulation stays frozen (hit-stop). */
  hitStop = 0;
  events: WorldEvent[] = [];
  readonly collected = new Set<Entity>();
  checkpoint: Entity | null = null;
  private respawnPoint: { x: number; y: number };

  constructor(
    readonly level: Level,
    readonly phys: Physics,
  ) {
    this.respawnPoint = World.standOn(level.start.tx, level.start.ty);
    this.player = new Player(this.respawnPoint.x, this.respawnPoint.y);
  }

  /** Where the player stands when spawning in tile (tx, ty): feet on its bottom edge, centred. */
  static standOn(tx: number, ty: number): { x: number; y: number } {
    return { x: tx * TILE + 3, y: (ty + 1) * TILE - STAND_H };
  }

  update(input: InputFrame): void {
    this.events.length = 0;
    if (this.hitStop > 0) {
      this.hitStop--;
      this.player.events.length = 0;
      return;
    }
    if (!this.finished) this.frames++;
    const p = this.player;
    stepPlayer(p, input, this.phys, this.level);

    if (p.events.includes('death')) {
      this.deaths++;
      this.hitStop = this.phys.deathHitStopFrames;
    }
    if (p.state === 'Dead') {
      if (p.stateTime >= this.phys.respawnDelay) this.respawn();
      return;
    }
    this.touchEntities();
  }

  respawn(): void {
    this.player.teleport(this.respawnPoint.x, this.respawnPoint.y);
    this.player.facing = 1;
    this.events.push('respawn');
  }

  /** Back to the start with a fresh clock (debug R, pause menu "restart"). */
  restart(): void {
    this.respawnPoint = World.standOn(this.level.start.tx, this.level.start.ty);
    this.checkpoint = null;
    this.collected.clear();
    this.frames = this.deaths = this.hitStop = 0;
    this.finished = false;
    this.level.resetDynamic();
    this.respawn();
  }

  get seconds(): number {
    return this.frames * SIM_DT;
  }

  private touchEntities(): void {
    const p = this.player;
    for (const e of this.level.entities) {
      // Checkpoints and the goal are two tiles tall (lantern / portal); shards one tile.
      const tall = e.kind !== 'shard';
      const ex = e.tx * TILE;
      const ey = (tall ? e.ty - 1 : e.ty) * TILE;
      const eh = tall ? TILE * 2 : TILE;
      const overlap = p.x < ex + TILE && p.x + p.w > ex && p.y < ey + eh && p.y + p.h > ey;
      if (!overlap) continue;
      if (e.kind === 'checkpoint' && this.checkpoint !== e) {
        this.checkpoint = e;
        this.respawnPoint = World.standOn(e.tx, e.ty);
        this.events.push('checkpoint');
      } else if (e.kind === 'shard' && !this.collected.has(e)) {
        this.collected.add(e);
        this.events.push('shard');
      } else if (e.kind === 'goal' && !this.finished) {
        this.finished = true;
        this.events.push('goal');
      }
    }
  }
}
