/** Tile-grid level model. DOM-free. */

export const TILE = 16;

export const Tile = {
  Empty: 0,
  Solid: 1,
  /** Can be jumped through from below and stood on from above. */
  OneWay: 2,
  Spike: 3,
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

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Level {
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  private readonly spikeDirs = new Map<number, SpikeDir>();

  constructor(
    readonly width: number,
    readonly height: number,
    readonly tiles: Uint8Array,
    readonly entities: readonly Entity[],
    /** Start position, tile coordinates of the tile the player stands in. */
    readonly start: { tx: number; ty: number },
  ) {
    this.pixelWidth = width * TILE;
    this.pixelHeight = height * TILE;
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        if (this.get(tx, ty) === Tile.Spike) this.spikeDirs.set(ty * width + tx, this.orientSpike(tx, ty));
      }
    }
  }

  /** Outside the grid, the sides are solid walls; above and below are open (falling out = death). */
  get(tx: number, ty: number): TileId {
    if (tx < 0 || tx >= this.width) return Tile.Solid;
    if (ty < 0 || ty >= this.height) return Tile.Empty;
    return this.tiles[ty * this.width + tx] as TileId;
  }

  isSolid(tx: number, ty: number): boolean {
    return this.get(tx, ty) === Tile.Solid;
  }

  spikeDir(tx: number, ty: number): SpikeDir {
    return this.spikeDirs.get(ty * this.width + tx) ?? 'up';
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

  /** Spikes point away from the solid tile they sit on (floor first, then ceiling, then walls). */
  private orientSpike(tx: number, ty: number): SpikeDir {
    if (this.isSolid(tx, ty + 1)) return 'up';
    if (this.isSolid(tx, ty - 1)) return 'down';
    if (this.isSolid(tx - 1, ty)) return 'right';
    if (this.isSolid(tx + 1, ty)) return 'left';
    return 'up';
  }

  /**
   * Parses an ASCII map. Legend: `#` solid, `=` one-way, `^` spikes, `C` checkpoint,
   * `*` shard, `G` goal, `S` start, `.` (or space) air. Rows may differ in length.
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
