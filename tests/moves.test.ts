import { describe, expect, it } from 'vitest';
import { Level } from '../src/sim/level';
import { DEFAULT_PHYSICS as P } from '../src/sim/physics';
import { Player } from '../src/sim/player';
import { World } from '../src/sim/world';
import { input } from '../src/sim/input';
import { flatRoom, standingPlayer, step, stepUntil, TILE } from './helpers';

/** Builds a map from rows; `S` marks the start. Returns the level and a settled player at S. */
function map(rows: string[]): { level: Level; p: Player } {
  const level = Level.fromAscii(rows);
  const s = World.standOn(level.start.tx, level.start.ty);
  const p = new Player(s.x, s.y);
  step(p, level, {}, 2);
  return { level, p };
}

describe('jump forgiveness', () => {
  it('coyote time: can still jump shortly after running off a ledge', () => {
    const { level, p } = map([
      '..............................',
      '..............................',
      '..............................',
      '..............................',
      '.S............................',
      '########......................',
      '########......................',
    ]);
    stepUntil(p, level, { right: true }, (q) => q.state === 'Fall');
    step(p, level, { right: true }, 3); // 3 frames late
    step(p, level, { right: true, jump: true });
    expect(p.state).toBe('Jump');
    expect(p.vy).toBeLessThan(0);
  });

  it('no jump once coyote time has run out', () => {
    const { level, p } = map(['....', '.S..', '##..', '....', '....', '....', '....', '....', '....', '....']);
    stepUntil(p, level, { right: true }, (q) => q.state === 'Fall');
    step(p, level, {}, 8);
    step(p, level, { jump: true });
    expect(p.state).not.toBe('Jump');
  });

  it('jump buffer: pressing jump just before landing still jumps', () => {
    const level = flatRoom();
    const p = standingPlayer(level, 10);
    p.teleport(p.x, p.y - 40);
    stepUntil(p, level, {}, (q) => q.bottom >= 30 * TILE - 10);
    step(p, level, { jump: true });
    const landedAndJumped = stepUntil(p, level, { jump: true }, (q) => q.vy < 0, 12);
    expect(landedAndJumped).toBeLessThan(12);
  });
});

describe('walls', () => {
  it('wall slide is capped at the wall-slide speed', () => {
    const rows = Array.from({ length: 40 }, (_, y) => (y >= 38 ? '#'.repeat(20) : '.........#..........'));
    const level = Level.fromAscii(rows);
    const p = new Player(9 * TILE - 10 - 1, 2 * TILE);
    step(p, level, { right: true }, 40);
    expect(p.state).toBe('WallSlide');
    expect(p.vy).toBeCloseTo(P.wallSlideSpeed, 0);
  });

  it('climbs a 3-tile chimney by alternating wall jumps', () => {
    const rows: string[] = [];
    for (let y = 0; y < 40; y++) rows.push(y >= 36 ? '#'.repeat(12) : '####...#####');
    const level = Level.fromAscii(rows);
    const p = new Player(4 * TILE + 2, 36 * TILE - 18);
    step(p, level, {}, 2);
    const startY = p.y;
    // Hold toward the far wall with jump held; on touching it, release jump for one frame and press again.
    let dir: 1 | -1 = 1;
    step(p, level, { jump: true, right: true });
    for (let i = 0; i < 400; i++) {
      const touching = dir === 1 ? p.x + p.w >= 7 * TILE - 1 : p.x <= 4 * TILE + 1;
      if (touching && p.state !== 'Jump') {
        step(p, level, {});
        dir = dir === 1 ? -1 : 1;
      }
      step(p, level, { jump: true, right: dir === 1, left: dir === -1 });
    }
    expect(startY - p.y).toBeGreaterThan(20 * TILE);
  });

  it('cannot climb a single wall forever', () => {
    const rows: string[] = [];
    for (let y = 0; y < 40; y++) rows.push(y >= 36 ? '#'.repeat(20) : '..........##########');
    const level = Level.fromAscii(rows);
    const p = new Player(10 * TILE - 10, 36 * TILE - 18);
    step(p, level, {}, 2);
    let best = p.y;
    for (let i = 0; i < 600; i++) {
      // Spam wall jumps while always steering back to the wall.
      step(p, level, { right: true, jump: i % 2 === 0 });
      best = Math.min(best, p.y);
    }
    expect(36 * TILE - 18 - best).toBeLessThan(5 * TILE);
  });

  it('running into a wall at speed becomes a wall run', () => {
    const rows: string[] = [];
    for (let y = 0; y < 20; y++) rows.push(y >= 16 ? '#'.repeat(40) : '.'.repeat(30) + '#'.repeat(10));
    const level = Level.fromAscii(rows);
    const p = new Player(2 * TILE, 16 * TILE - 18);
    step(p, level, {}, 2);
    const seen = new Set<string>();
    stepUntil(p, level, { right: true }, (q) => (seen.add(q.state), q.state === 'WallRun'), 300);
    expect(p.state).toBe('WallRun');
    const y0 = p.y;
    stepUntil(p, level, { right: true }, (q) => q.vy >= 0);
    expect(y0 - p.y).toBeGreaterThan(TILE * 1.5);
  });
});

describe('ledges and vaults', () => {
  it('grabs a ledge, then mantles on top with up', () => {
    const { level, p } = map([
      '............',
      '............',
      '............',
      '.......#####',
      '.......#####',
      '.......#####',
      '.S.....#####',
      '############',
    ]);
    // Jump toward the 4-tile wall: too high to land on, so the hands catch the corner.
    step(p, level, { right: true }, 10);
    stepUntil(p, level, { right: true, jump: true }, (q) => q.state === 'LedgeHang', 120);
    expect(p.state).toBe('LedgeHang');
    step(p, level, { up: true });
    stepUntil(p, level, {}, (q) => q.state !== 'Mantle', 30);
    expect(p.bottom).toBe(3 * TILE);
    expect(p.x).toBeGreaterThanOrEqual(7 * TILE);
  });

  it('down drops from a ledge', () => {
    const { level, p } = map([
      '............',
      '............',
      '............',
      '.......#####',
      '.......#####',
      '.......#####',
      '.S.....#####',
      '############',
    ]);
    step(p, level, { right: true }, 10);
    stepUntil(p, level, { right: true, jump: true }, (q) => q.state === 'LedgeHang', 120);
    step(p, level, { down: true });
    expect(p.state).toBe('Fall');
  });

  it('auto-vaults a 1-tile obstacle at speed with little speed loss', () => {
    const { level, p } = map([
      '..................................',
      '..................................',
      '..................................',
      '.S..................#.............',
      '##################################',
    ]);
    stepUntil(p, level, { right: true }, (q) => q.x > 21 * TILE || q.events.includes('vault'), 300);
    expect(p.events).toContain('vault');
    const vBefore = P.runSpeed;
    stepUntil(p, level, { right: true }, (q) => q.x > 22 * TILE, 120);
    expect(p.x).toBeGreaterThan(22 * TILE);
    expect(p.vx).toBeGreaterThanOrEqual(vBefore * 0.9);
  });
});

describe('slide and roll', () => {
  it('slides under a 1-tile gap and stands up after it', () => {
    const { level, p } = map([
      '..........##########..........',
      '..........##########..........',
      '..........##########..........',
      '.S............................',
      '##############################',
    ]);
    stepUntil(p, level, { right: true }, (q) => q.x > 5 * TILE);
    step(p, level, { right: true, down: true });
    expect(p.state).toBe('Slide');
    stepUntil(p, level, { right: true, down: true }, (q) => q.x > 22 * TILE, 200);
    step(p, level, { right: true }, 20);
    expect(p.x).toBeGreaterThan(22 * TILE);
    expect(p.h).toBe(18);
  });

  it('is forced to keep sliding while under a low ceiling', () => {
    const { level, p } = map([
      '..............................',
      '........######################',
      '........######################',
      '.S............................',
      '##############################',
    ]);
    stepUntil(p, level, { right: true }, (q) => q.x > 5 * TILE);
    stepUntil(p, level, { right: true, down: true }, (q) => q.x > 9 * TILE);
    step(p, level, {}, 100); // release everything inside the tunnel
    expect(p.state).toBe('Slide');
    expect(p.x).toBeGreaterThan(14 * TILE);
  });

  it('a jump out of a slide goes further than a running jump', () => {
    const far = (slide: boolean): number => {
      const level = flatRoom(300);
      const p = standingPlayer(level, 10);
      stepUntil(p, level, { right: true }, (q) => q.vx >= P.runSpeed);
      if (slide) step(p, level, { right: true, down: true }, 4);
      const x0 = p.x;
      step(p, level, { right: true, jump: true });
      stepUntil(p, level, { right: true, jump: true }, (q) => q.onGround);
      return p.x - x0;
    };
    expect(far(true)).toBeGreaterThan(far(false));
  });

  it('rolling on a big landing keeps speed; missing it only costs speed', () => {
    const run = (roll: boolean): { vx: number; state: string; dead: boolean } => {
      const level = flatRoom(300, 60, 50);
      const p = standingPlayer(level, 10, 50);
      p.teleport(p.x, 20 * TILE);
      p.vx = P.runSpeed;
      stepUntil(p, level, { right: true }, (q) => q.bottom > 50 * TILE - 30);
      stepUntil(p, level, { right: true, slide: roll }, (q) => q.onGround);
      return { vx: p.vx, state: p.state, dead: p.state === 'Dead' };
    };
    const rolled = run(true);
    const missed = run(false);
    expect(rolled.state).toBe('Roll');
    expect(rolled.vx).toBeGreaterThanOrEqual(P.runSpeed);
    expect(missed.dead).toBe(false);
    expect(missed.vx).toBeLessThan(P.runSpeed * 0.5);
  });
});

describe('flow', () => {
  it('chaining moves builds speed above the base run speed, up to the cap', () => {
    const level = flatRoom(800);
    const p = standingPlayer(level, 10);
    let maxVx = 0;
    // Bunny-hop: jump again the moment we land.
    for (let i = 0; i < 1200; i++) {
      step(p, level, { right: true, jump: p.onGround });
      maxVx = Math.max(maxVx, p.vx);
    }
    expect(p.flow).toBeGreaterThan(0);
    expect(maxVx).toBeGreaterThan(P.runSpeed * 1.2);
    expect(maxVx).toBeLessThanOrEqual(P.runSpeed + P.flowMax + 1e-9);
  });

  it('stopping resets the flow', () => {
    const level = flatRoom(800);
    const p = standingPlayer(level, 10);
    p.flow = 40;
    step(p, level, {}, 20);
    expect(p.flow).toBe(0);
  });
});

describe('one-way platforms and hazards', () => {
  it('jumps up through a one-way platform and lands on it', () => {
    const { level, p } = map(['..........', '..........', '...====...', '..........', '....S.....', '##########']);
    step(p, level, { jump: true }, 40);
    stepUntil(p, level, {}, (q) => q.onGround, 60);
    expect(p.bottom).toBe(2 * TILE);
  });

  it('down + jump drops through a one-way platform', () => {
    const { level, p } = map(['..........', '....S.....', '...====...', '..........', '..........', '##########']);
    expect(p.bottom).toBe(2 * TILE);
    step(p, level, { down: true, jump: true });
    stepUntil(p, level, {}, (q) => q.onGround, 60);
    expect(p.bottom).toBe(5 * TILE);
  });

  it('spikes kill, the world counts the death and respawns quickly', () => {
    const level = Level.fromAscii(['..........', '..........', '.S....^^..', '##########']);
    const world = new World(level, P);
    let frames = 0;
    while (world.deaths === 0 && frames < 300) {
      world.update(input({ right: true }));
      frames++;
    }
    expect(world.deaths).toBe(1);
    let respawnFrames = 0;
    while (world.player.state === 'Dead' && respawnFrames < 120) {
      world.update(input({}));
      respawnFrames++;
    }
    expect(respawnFrames / 60).toBeLessThan(0.5);
    expect(world.player.x).toBe(World.standOn(1, 2).x);
  });
});

describe('determinism', () => {
  it('same inputs give the same trajectory', () => {
    const trace = (): string => {
      const level = flatRoom(400);
      const p = standingPlayer(level, 10);
      const out: number[] = [];
      for (let i = 0; i < 900; i++) {
        step(p, level, { right: i % 200 < 150, left: i % 200 >= 170, jump: i % 37 < 9, down: i % 91 > 85 });
        out.push(p.x, p.y, p.vx, p.vy);
      }
      return out.join(',');
    };
    expect(trace()).toBe(trace());
  });
});

describe('vault', () => {
  it('does not turn into a wall run', () => {
    const { level, p } = map([
      '..................................',
      '..................................',
      '..................................',
      '.S..................#.............',
      '##################################',
    ]);
    const seen: string[] = [];
    stepUntil(p, level, { right: true }, (q) => (seen.push(...q.events), q.x > 24 * TILE), 300);
    expect(seen).toContain('vault');
    expect(seen).not.toContain('wallRun');
  });
});

describe('landing', () => {
  it('a normal full jump is not a hard landing', () => {
    const level = flatRoom();
    const p = standingPlayer(level, 10);
    stepUntil(p, level, { right: true }, (q) => q.vx >= P.runSpeed);
    const seen: string[] = [];
    step(p, level, { right: true, jump: true });
    stepUntil(p, level, { right: true, jump: true }, (q) => (seen.push(...q.events), q.onGround));
    expect(seen).toContain('land');
    expect(seen).not.toContain('hardLand');
    expect(p.vx).toBeGreaterThanOrEqual(P.runSpeed);
  });
});
