/**
 * Flat-colour level rendering for M1 (autotiled pixel art arrives in M3).
 * Static tiles are pre-rendered once; entities are drawn per frame.
 */
import { type Entity, type Level, Tile, TILE } from '../sim/level';

const SOLID = '#17121f';
const SOLID_DOT = '#211a2d';
const SOLID_SIDE = '#3a3052';
const SOLID_TOP = '#e8c39e';
const SOLID_TOP_SHADE = '#a8846a';
const ONEWAY = '#b08560';
const ONEWAY_TOP = '#f2d49b';
/** Reserved hazard colour: nothing else in the game uses it. */
export const HAZARD = '#ff3b5c';
const HAZARD_DARK = '#a3163a';
const LANTERN_POST = '#4b3b63';
const LANTERN_OFF = '#6c5a80';
const LANTERN_ON = '#ffcf6b';
const SHARD = '#9ef0ff';
const SHARD_DARK = '#4fb6d6';
const PORTAL = '#f7d08a';
const PORTAL_CORE = '#fff4d6';
const CRUMBLE = '#7a5a48';
const CRUMBLE_TOP = '#d9a77e';
const CRUMBLE_CRACK = '#3a2a2a';
const CRUMBLE_GHOST = '#5b4660';
const SPRING_BASE = '#3d3358';
const SPRING_COIL = '#9ad1b4';
const SPRING_PAD = '#d8fbe5';

export function prerenderLevel(level: Level): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = level.pixelWidth;
  c.height = level.pixelHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  for (let ty = 0; ty < level.height; ty++) {
    for (let tx = 0; tx < level.width; tx++) {
      const t = level.get(tx, ty);
      const x = tx * TILE;
      const y = ty * TILE;
      if (t === Tile.Solid) drawSolid(ctx, level, tx, ty, x, y);
      else if (t === Tile.OneWay) {
        ctx.fillStyle = ONEWAY;
        ctx.fillRect(x, y, TILE, 5);
        ctx.fillStyle = ONEWAY_TOP;
        ctx.fillRect(x, y, TILE, 1);
      } else if (t === Tile.Spike) drawSpike(ctx, level, tx, ty, x, y);
      else if (t === Tile.Spring) {
        drawSolid(ctx, level, tx, ty, x, y);
        drawSpring(ctx, x, y);
      }
    }
  }
  return c;
}

function drawSolid(ctx: CanvasRenderingContext2D, level: Level, tx: number, ty: number, x: number, y: number): void {
  ctx.fillStyle = SOLID;
  ctx.fillRect(x, y, TILE, TILE);
  // Sparse brick-like texture so solid mass reads as material, not a hole.
  ctx.fillStyle = SOLID_DOT;
  const off = ty % 2 === 0 ? 0 : 8;
  ctx.fillRect(x, y + 7, TILE, 1);
  ctx.fillRect(x + ((off + 3) % TILE), y, 1, 7);
  ctx.fillRect(x + ((off + 11) % TILE), y + 8, 1, 8);
  ctx.fillStyle = SOLID_SIDE;
  if (!level.isSolid(tx - 1, ty)) ctx.fillRect(x, y, 1, TILE);
  if (!level.isSolid(tx + 1, ty)) ctx.fillRect(x + TILE - 1, y, 1, TILE);
  if (!level.isSolid(tx, ty + 1)) ctx.fillRect(x, y + TILE - 1, TILE, 1);
  // Walkable surfaces get a bright top edge.
  if (!level.isSolid(tx, ty - 1)) {
    ctx.fillStyle = SOLID_TOP;
    ctx.fillRect(x, y, TILE, 2);
    ctx.fillStyle = SOLID_TOP_SHADE;
    ctx.fillRect(x, y + 2, TILE, 1);
  }
}

function drawSpike(ctx: CanvasRenderingContext2D, level: Level, tx: number, ty: number, x: number, y: number): void {
  // Three teeth per tile, pointing away from their mount.
  const dir = level.spikeDir(tx, ty);
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 5; k++) {
      const len = 8 - Math.abs(k - 2) * 3; // 8, 5, 2... a tooth's profile
      const along = i * 5 + k + 1;
      const depth = Math.max(1, len);
      ctx.fillStyle = k === 2 ? HAZARD : HAZARD_DARK;
      if (dir === 'up') ctx.fillRect(x + along, y + TILE - depth, 1, depth);
      else if (dir === 'down') ctx.fillRect(x + along, y, 1, depth);
      else if (dir === 'right') ctx.fillRect(x, y + along, depth, 1);
      else ctx.fillRect(x + TILE - depth, y + along, depth, 1);
    }
  }
}

function drawSpring(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  // Set into the floor: a recessed coil under a bright pad. Reads as "bouncy", never as a hazard.
  ctx.fillStyle = SPRING_BASE;
  ctx.fillRect(x + 1, y + 3, TILE - 2, 8);
  ctx.fillStyle = SPRING_COIL;
  for (let i = 0; i < 3; i++) ctx.fillRect(x + 3 + (i % 2), y + 5 + i * 2, 9, 1);
  ctx.fillStyle = SPRING_PAD;
  ctx.fillRect(x, y, TILE, 3);
  ctx.fillStyle = SPRING_COIL;
  ctx.fillRect(x, y + 2, TILE, 1);
  // Chevrons pointing up on the pad.
  ctx.fillStyle = SPRING_BASE;
  ctx.fillRect(x + 7, y, 2, 1);
}

/**
 * Crumble tiles change while playing, so they are drawn per frame (only the visible ones):
 * cracked slabs that shake once stepped on, and a faint outline while they are gone.
 */
export function drawDynamicTiles(
  ctx: CanvasRenderingContext2D,
  level: Level,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  t: number,
): void {
  const tx0 = Math.max(0, Math.floor(camX / TILE));
  const ty0 = Math.max(0, Math.floor(camY / TILE));
  const tx1 = Math.min(level.width - 1, Math.floor((camX + viewW) / TILE));
  const ty1 = Math.min(level.height - 1, Math.floor((camY + viewH) / TILE));
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (level.get(tx, ty) !== Tile.Crumble) continue;
      const x = tx * TILE - camX;
      const y = ty * TILE - camY;
      if (level.isCrumbled(tx, ty)) {
        ctx.fillStyle = CRUMBLE_GHOST;
        for (let i = 1; i < TILE - 1; i += 4) {
          ctx.fillRect(x + i, y, 2, 1);
          ctx.fillRect(x + i + 2, y + TILE - 2, 2, 1);
        }
        continue;
      }
      const prog = level.crumbleProgress(tx, ty);
      // Shake grows as the tile is about to give way (whole pixels, alternating each frame).
      const shake = prog > 0 ? Math.round(Math.sin(t * 90 + tx) * prog * 1.5) : 0;
      const drop = Math.floor(prog * prog * 2);
      // Full-tile block (it collides as one), visibly loose: a 1px gap at the sides and cracks.
      const bx = x + shake + 1;
      const by = y + drop;
      ctx.fillStyle = CRUMBLE;
      ctx.fillRect(bx, by, TILE - 2, TILE - 1);
      ctx.fillStyle = CRUMBLE_TOP;
      ctx.fillRect(bx, by, TILE - 2, 2);
      ctx.fillStyle = CRUMBLE_CRACK;
      ctx.fillRect(bx + 4, by + 2, 1, 5);
      ctx.fillRect(bx + 5, by + 7, 1, 4);
      ctx.fillRect(bx + 10, by + 4, 1, 7);
      ctx.fillRect(bx, by + 11, TILE - 2, 1);
      if (prog > 0.4) ctx.fillRect(bx + 7, by + 2, 1, 9);
      // Crumbs falling as it goes.
      if (prog > 0.2) {
        ctx.fillStyle = CRUMBLE;
        const k = Math.floor(t * 20) % 3;
        ctx.fillRect(x + 3 + k * 4, y + TILE + ((Math.floor(t * 30) + k * 3) % 8), 1, 1);
      }
    }
  }
}

/** Draws checkpoints, shards and the goal. `t` is time in seconds, for idle animation. */
export function drawEntities(
  ctx: CanvasRenderingContext2D,
  entities: readonly Entity[],
  camX: number,
  camY: number,
  t: number,
  active: Entity | null,
  collected: ReadonlySet<Entity>,
): void {
  for (const e of entities) {
    const x = e.tx * TILE - camX;
    const y = e.ty * TILE - camY;
    if (e.kind === 'checkpoint') {
      ctx.fillStyle = LANTERN_POST;
      ctx.fillRect(x + 7, y - 12, 2, 28);
      ctx.fillRect(x + 4, y - 13, 8, 1);
      ctx.fillStyle = e === active ? LANTERN_ON : LANTERN_OFF;
      ctx.fillRect(x + 4, y - 11, 4, 5);
      if (e === active) {
        ctx.fillStyle = PORTAL_CORE;
        ctx.fillRect(x + 5, y - 10, 2, 3);
      }
    } else if (e.kind === 'shard' && !collected.has(e)) {
      const bob = Math.round(Math.sin(t * 3) * 1.5);
      ctx.fillStyle = SHARD_DARK;
      ctx.fillRect(x + 7, y + 3 + bob, 2, 10);
      ctx.fillRect(x + 5, y + 6 + bob, 6, 4);
      ctx.fillStyle = SHARD;
      ctx.fillRect(x + 7, y + 4 + bob, 1, 8);
      ctx.fillRect(x + 6, y + 7 + bob, 3, 2);
    } else if (e.kind === 'goal') {
      const pulse = Math.round(Math.sin(t * 2) + 1);
      ctx.fillStyle = PORTAL;
      ctx.fillRect(x + 3 - pulse, y - 14, 10 + pulse * 2, 30);
      ctx.fillStyle = PORTAL_CORE;
      ctx.fillRect(x + 5, y - 11, 6, 24);
    }
  }
}
