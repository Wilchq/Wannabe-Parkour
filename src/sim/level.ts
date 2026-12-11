/** Tile-grid level model. DOM-free. */

export const TILE = 16;

export const Tile = {
  Empty: 0,
  Solid: 1,
  /** Can be jumped through from below and stood on from above. */
  OneWay: 2,
  Spike: 3,
  /** Solid until stood on, then gives way after CRUMBLE_DELAY and returns after CRUMBLE_RESPAWN. */
  Crumble: 4,
  /** Solid floor tile that launches the player upward. */
  Spring: 5,
} as const;
export type TileId = (typeof Tile)[keyof typeof Tile];

/** Which way a spike points. Derived from the solid tile it is attached to. */
export type SpikeDir = 'up' | 'down' | 'left' | 'right';

export type EntityKind = 'checkpoint' | 'shard' | 'goal';

export interface Entity {
  kind: EntityKind;
  /** Tile coordinates. */
  tx: number;
  ty: number;
}

/** Seconds a crumbling tile holds after being stood on, and how long it stays gone. */
export const CRUMBLE_DELAY = 0.5;
export const CRUMBLE_RESPAWN = 2.5;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Level {
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  /** Seconds since each triggered crumble tile was stood on (by tile index). */
  private readonly crumbling = new Map<number, number>();

  constructor(
    readonly width: number,
    readonly height: number,
    readonly tiles: Uint8Array,
    readonly entities: Entity[],
    /** Start position, tile coordinates of the tile the player stands in. */
    public start: { tx: number; ty: number },
  ) {
    this.pixelWidth = width * TILE;
    this.pixelHeight = height * TILE;
  }

  /** Outside the grid, the sides are solid walls; above and below are open (falling out = death). */
  get(tx: number, ty: number): TileId {
    if (tx < 0 || tx >= this.width) return Tile.Solid;
    if (ty < 0 || ty >= this.height) return Tile.Empty;
    return this.tiles[ty * this.width + tx] as TileId;
  }

  set(tx: number, ty: number, t: TileId): void {
    if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) return;
    this.tiles[ty * this.width + tx] = t;
  }

  isSolid(tx: number, ty: number): boolean {
    const t = this.get(tx, ty);
    if (t === Tile.Solid || t === Tile.Spring) return true;
    return t === Tile.Crumble && !this.isCrumbled(tx, ty);
  }

  /** True while a crumble tile has given way. */
  isCrumbled(tx: number, ty: number): boolean {
    const t = this.crumbling.get(ty * this.width + tx);
    return t !== undefined && t >= CRUMBLE_DELAY;
  }

  /** 0..1 progress of a crumble tile towards giving way (for the shake animation). */
  crumbleProgress(tx: number, ty: number): number {
    const t = this.crumbling.get(ty * this.width + tx);
    return t === undefined ? 0 : Math.min(1, t / CRUMBLE_DELAY);
  }

  /** True if any tile under the span [x, x+w) at the pixel row `feetY` is a spring. */
  springAt(x: number, feetY: number, w: number): boolean {
    if (feetY % TILE !== 0) return false;
    const ty = feetY / TILE;
    for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + w - 1) / TILE); tx++) {
      if (this.get(tx, ty) === Tile.Spring) return true;
    }
    return false;
  }

  /**
   * Advances crumble tiles one step. `feet` is the standing player's foot span, or null if
   * airborne. Gone tiles come back once their time is up and nobody is inside them.
   */
  tickDynamic(dt: number, feet: { x: number; y: number; w: number } | null, body: Rect): void {
    if (feet && feet.y % TILE === 0) {
      const ty = feet.y / TILE;
      for (let tx = Math.floor(feet.x / TILE); tx <= Math.floor((feet.x + feet.w - 1) / TILE); tx++) {
        const i = ty * this.width + tx;
        if (this.get(tx, ty) === Tile.Crumble && !this.crumbling.has(i)) this.crumbling.set(i, 0);
      }
    }
    for (const [i, t] of this.crumbling) {
      const nt = t + dt;
      if (nt >= CRUMBLE_DELAY + CRUMBLE_RESPAWN) {
        const tx = i % this.width;
        const ty = (i - tx) / this.width;
        const inside =
          body.x < (tx + 1) * TILE && body.x + body.w > tx * TILE && body.y < (ty + 1) * TILE && body.y + body.h > ty * TILE;
        if (!inside) {
          this.crumbling.delete(i);
          continue;
        }
      }
      this.crumbling.set(i, nt);
    }
  }

  /** Restores every crumble tile (restart, validator probes). */
  resetDynamic(): void {
    this.crumbling.clear();
  }

  /** Spikes point away from the solid tile they sit on (floor first, then ceiling, then walls). */
  spikeDir(tx: number, ty: number): SpikeDir {
    if (this.get(tx, ty + 1) === Tile.Solid) return 'up';
    if (this.get(tx, ty - 1) === Tile.Solid) return 'down';
    if (this.get(tx - 1, ty) === Tile.Solid) return 'right';
    if (this.get(tx + 1, ty) === Tile.Solid) return 'left';
    return 'up';
  }

  /** The deadly part of a spike tile: the half nearest its points, slightly inset. */
  hazardRect(tx: number, ty: number): Rect {
    const x = tx * TILE;
    const y = ty * TILE;
    switch (this.spikeDir(tx, ty)) {
      case 'up':
        return { x: x + 2, y: y + 9, w: 12, h: 7 };
      case 'down':
        return { x: x + 2, y, w: 12, h: 7 };
      case 'left':
        return { x: x + 9, y: y + 2, w: 7, h: 12 };
      case 'right':
        return { x, y: y + 2, w: 7, h: 12 };
    }
  }

  /**
   * Parses an ASCII map. Legend: `#` solid, `=` one-way, `^` spikes, `~` crumbling, `T` spring,
   * `C` checkpoint, `*` shard, `G` goal, `S` start, `.` (or space) air. Rows may differ in length.
   */
  static fromAscii(rows: readonly string[]): Level {
    const height = rows.length;
    const width = Math.max(...rows.map((r) => r.length));
    const tiles = new Uint8Array(width * height);
    const entities: Entity[] = [];
    let start = { tx: 1, ty: 1 };
    rows.forEach((row, ty) => {
      for (let tx = 0; tx < row.length; tx++) {
        const ch = row[tx];
        const i = ty * width + tx;
        switch (ch) {
          case '#':
            tiles[i] = Tile.Solid;
            break;
          case '=':
            tiles[i] = Tile.OneWay;
            break;
          case '^':
            tiles[i] = Tile.Spike;
            break;
          case '~':
            tiles[i] = Tile.Crumble;
            break;
          case 'T':
            tiles[i] = Tile.Spring;
            break;
          case 'C':
            entities.push({ kind: 'checkpoint', tx, ty });
            break;
          case '*':
            entities.push({ kind: 'shard', tx, ty });
            break;
          case 'G':
            entities.push({ kind: 'goal', tx, ty });
            break;
          case 'S':
            start = { tx, ty };
            break;
          case '.':
          case ' ':
            break;
          default:
            throw new Error(`Unknown map character '${ch}' at ${tx},${ty}`);
        }
      }
    });
    return new Level(width, height, tiles, entities, start);
  }
}

/** True if the box overlaps any solid tile. */
export function overlapsSolid(level: Level, x: number, y: number, w: number, h: number): boolean {
  const tx0 = Math.floor(x / TILE);
  const tx1 = Math.floor((x + w - 1) / TILE);
  const ty0 = Math.floor(y / TILE);
  const ty1 = Math.floor((y + h - 1) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (level.isSolid(tx, ty)) return true;
    }
  }
  return false;
}

/** True if the pixel row at `feetY` is the top surface of a one-way tile under the span [x, x+w). */
export function oneWayAt(level: Level, x: number, feetY: number, w: number): boolean {
  if (feetY % TILE !== 0) return false;
  const ty = feetY / TILE;
  const tx0 = Math.floor(x / TILE);
  const tx1 = Math.floor((x + w - 1) / TILE);
  for (let tx = tx0; tx <= tx1; tx++) {
    if (level.get(tx, ty) === Tile.OneWay) return true;
  }
  return false;
}

/** True if the box touches the deadly part of any spike. */
export function overlapsHazard(level: Level, x: number, y: number, w: number, h: number): boolean {
  const tx0 = Math.floor(x / TILE);
  const tx1 = Math.floor((x + w - 1) / TILE);
  const ty0 = Math.floor(y / TILE);
  const ty1 = Math.floor((y + h - 1) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (level.get(tx, ty) !== Tile.Spike) continue;
      const r = level.hazardRect(tx, ty);
      if (x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y) return true;
    }
  }
  return false;
}
