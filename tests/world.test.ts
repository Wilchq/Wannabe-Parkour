import { describe, expect, it } from 'vitest';
import { buildTestRoom } from '../src/game/testRoom';
import { input } from '../src/sim/input';
import { Level, overlapsSolid } from '../src/sim/level';
import { DEFAULT_PHYSICS as P } from '../src/sim/physics';
import { World } from '../src/sim/world';

const runRight = (world: World, frames: number): void => {
  for (let i = 0; i < frames; i++) world.update(input({ right: true }));
};

describe('World', () => {
  it('a checkpoint moves the respawn point', () => {
    const level = Level.fromAscii(['............', '.S...C..^^..', '############']);
    const world = new World(level, P);
    let i = 0;
    while (world.deaths === 0 && i++ < 300) world.update(input({ right: true }));
    expect(world.checkpoint).not.toBeNull();
    expect(world.deaths).toBe(1);
    // Respawned at the checkpoint, not at the start.
    while (world.player.state === 'Dead') world.update(input({}));
    expect(world.player.x).toBe(World.standOn(5, 1).x);
  });

  it('collects shards once and stops the timer at the goal', () => {
    const level = Level.fromAscii(['............', '.S..*...G...', '############']);
    const world = new World(level, P);
    runRight(world, 120);
    expect(world.collected.size).toBe(1);
    expect(world.finished).toBe(true);
    const t = world.frames;
    runRight(world, 30);
    expect(world.frames).toBe(t);
  });

  it('restart resets the clock, deaths and pickups', () => {
    const level = Level.fromAscii(['............', '.S..*...^...', '############']);
    const world = new World(level, P);
    runRight(world, 120);
    world.restart();
    expect(world.frames).toBe(0);
    expect(world.deaths).toBe(0);
    expect(world.collected.size).toBe(0);
  });

  it('freezes for the hit-stop after a death', () => {
    const level = Level.fromAscii(['......', '.S^...', '######']);
    const world = new World(level, P);
    let i = 0;
    while (world.deaths === 0 && i++ < 200) world.update(input({ right: true }));
    expect(world.hitStop).toBe(P.deathHitStopFrames);
    const y = world.player.y;
    world.update(input({}));
    expect(world.player.y).toBe(y);
    expect(world.player.events).toEqual([]);
  });
});

describe('test room', () => {
  it('parses, has a start in open air standing on ground, and has checkpoints and a goal', () => {
    const level = buildTestRoom();
    const world = new World(level, P);
    const p = world.player;
    expect(overlapsSolid(level, p.x, p.y, p.w, p.h)).toBe(false);
    expect(overlapsSolid(level, p.x, p.y + 1, p.w, p.h)).toBe(true);
    expect(level.entities.filter((e) => e.kind === 'checkpoint').length).toBeGreaterThanOrEqual(4);
    expect(level.entities.some((e) => e.kind === 'goal')).toBe(true);
  });
});
