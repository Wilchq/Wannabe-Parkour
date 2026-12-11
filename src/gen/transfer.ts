/**
 * Plain-data form of a GeneratedLevel, for posting between the worker and the main thread
 * (the tile buffer is transferred, not copied).
 */
import { Level } from '../sim/level';
import type { GeneratedLevel } from './generate';

export interface PackedLevel {
  width: number;
  height: number;
  tiles: Uint8Array;
  entities: Level['entities'];
  start: Level['start'];
  recipe: GeneratedLevel['recipe'];
  path: number[][];
  segments: GeneratedLevel['segments'];
  probes: number;
  /** Generation time in ms (diagnostic). */
  ms: number;
}

export function packLevel(g: GeneratedLevel, ms: number): PackedLevel {
  const lv = g.level;
  lv.resetDynamic();
  return {
    width: lv.width,
    height: lv.height,
    tiles: lv.tiles,
    entities: lv.entities,
    start: lv.start,
    recipe: g.recipe,
    path: g.path,
    segments: g.segments,
    probes: g.probes,
    ms,
  };
}

export function unpackLevel(p: PackedLevel): GeneratedLevel & { ms: number } {
  return {
    level: new Level(p.width, p.height, p.tiles, p.entities, p.start),
    recipe: p.recipe,
    path: p.path,
    segments: p.segments,
    probes: p.probes,
    ms: p.ms,
  };
}
