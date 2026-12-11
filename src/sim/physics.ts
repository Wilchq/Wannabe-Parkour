/**
 * Every movement constant lives here. The headline numbers come from the design targets
 * (tiles and seconds) and are derived into pixels and seconds; the rest are feel knobs.
 * The debug overlay edits a copy of `DEFAULT_PHYSICS` live.
 */
import { SIM_DT } from '../core/loop';
import { TILE } from './level';

/** Design targets from docs/DESIGN.md §3 (tiles, tiles/s, seconds). */
export const TARGETS = {
  runSpeed: 9,
  flowCap: 14,
  accelTime: 0.15,
  stopTime: 0.08,
  jumpHeight: 3.5,
  jumpApexTime: 0.35,
  tapHeight: 1.25,
  /** Horizontal distance of a full running jump, take-off to landing at the same height.
   *  With the 10 px hitbox this clears a 6-tile gap comfortably. (The brief's 6 forced a fall
   *  so short that falling felt harsh; 6.5 allows a softer, slower fall. See PLAN.md.) */
  runJumpDistance: 6.5,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  wallSlideSpeed: 5,
  terminalVelocity: 20,
} as const;

/** Apex hang: below this |vy| (px/s), with jump held, gravity is multiplied by APEX_GRAVITY_MULT. */
const APEX_THRESHOLD = 40;
const APEX_GRAVITY_MULT = 0.5;
/** Normal max fall speed (tiles/s); holding down fast-falls up to terminal velocity. */
const MAX_FALL_TILES = 15;
/** Fall gravity blends in over this much downward speed after the apex (px/s). */
const FALL_RAMP = 120;
/** Gravity fades out (smoothstep) over the last 30 % of the fall-speed cap. */
const FALL_SOFT_CAP = 0.3;

export interface Physics {
  // Running
  runSpeed: number;
  flowMax: number;
  flowGain: number;
  groundAccel: number;
  groundDecel: number;
  overspeedDecel: number;
  airAccelMult: number;
  airDecelMult: number;
  /** Horizontal slowdown in the air with no input (px/s²): low, so momentum carries. */
  airDrag: number;
  // Jumping and falling
  gravity: number;
  jumpSpeed: number;
  jumpCutMult: number;
  apexThreshold: number;
  apexGravityMult: number;
  fallGravityMult: number;
  /** After the apex, fall gravity blends in from normal over this much downward speed (px/s). */
  fallGravityRamp: number;
  maxFallSpeed: number;
  /** Gravity fades out over the last fraction of the fall-speed cap, so falls ease into it. */
  fallSoftCap: number;
  fastFallGravityMult: number;
  terminalVelocity: number;
  coyoteTime: number;
  jumpBufferTime: number;
  // Walls
  wallSlideSpeed: number;
  wallJumpSpeedX: number;
  wallJumpSpeedY: number;
  wallJumpLockTime: number;
  wallRunMinSpeed: number;
  wallRunSpeedMult: number;
  wallRunMaxSpeed: number;
  wallRunGravityMult: number;
  wallStallTime: number;
  // Ledges and vaults
  ledgeMaxRise: number;
  mantleTime: number;
  /** Grabbing a ledge at least this fast (px/s) climbs straight over it without stopping. */
  speedMantleMinSpeed: number;
  mantleAutoTime: number;
  ledgeDropCooldown: number;
  vaultMinSpeed: number;
  vaultSpeedY: number;
  vaultSpeedKeep: number;
  // Slide and roll
  slideMinSpeed: number;
  slideFriction: number;
  slideMinTime: number;
  slideStopSpeed: number;
  crawlSpeed: number;
  slideJumpSpeedY: number;
  slideJumpBoostX: number;
  rollWindow: number;
  /** Falling further than this (px, from the highest point of the airtime) is a hard landing. */
  hardLandHeight: number;
  hardLandSpeedKeep: number;
  rollTime: number;
  // Level elements
  /** Launch speed of a spring (px/s). */
  springSpeed: number;
  // Death
  deathHitStopFrames: number;
  respawnDelay: number;
}

/**
 * Solves gravity g and jump speed v0 so that a held jump peaks at height H after time T,
 * including the apex-hang band (|vy| < vh at gravity g*m). From
 *   T = (v0 - vh)/g + vh/(g m),   H = (v0² - vh²)/(2g) + vh²/(2 g m).
 */
function solveJump(H: number, T: number, vh: number, m: number): { g: number; v0: number } {
  const a = vh * (1 - 1 / m); // v0 = gT + a
  const A = T * T;
  const B = 2 * T * a - 2 * H;
  const C = a * a + vh * vh * (1 / m - 1);
  const g = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  return { g, v0: g * T + a };
}

/**
 * Time to fall height H from the apex with jump held, stepped frame by frame exactly like
 * `Player.integrate`: apex hang band, fall gravity blending in over `ramp`, and gravity fading
 * out near the speed cap (`soft`). Returns fractional time at which height H is reached.
 */
function fallTime(H: number, g: number, mult: number, vh: number, m: number, cap: number, ramp: number, soft: number): number {
  let y = 0;
  let v = 0;
  for (let f = 0; f < 10000; f++) {
    let a = g;
    if (v < vh) a *= m;
    else a *= fallGravityScale(v, { fallGravityMult: mult, fallGravityRamp: ramp }) * softCapScale(v, cap, soft);
    const dy = v * SIM_DT + 0.5 * a * SIM_DT * SIM_DT;
    if (y + dy >= H) return (f + (H - y) / dy) * SIM_DT;
    y += dy;
    v = Math.min(cap, v + a * SIM_DT);
  }
  return Infinity;
}

/** Fall gravity blends in from 1x at the apex to `fallGravityMult` over `fallGravityRamp` px/s. */
export function fallGravityScale(vy: number, phys: Pick<Physics, 'fallGravityMult' | 'fallGravityRamp'>): number {
  const k = phys.fallGravityRamp > 0 ? Math.min(1, vy / phys.fallGravityRamp) : 1;
  return 1 + (phys.fallGravityMult - 1) * k;
}

/**
 * Gravity fades out over the last `soft` fraction of the fall-speed cap (smoothstep, so the
 * acceleration itself changes smoothly): falls ease into top speed instead of hitting a wall.
 */
export function softCapScale(vy: number, cap: number, soft: number): number {
  if (soft <= 0) return 1;
  const knee = cap * (1 - soft);
  if (vy <= knee) return 1;
  const u = Math.min(1, (vy - knee) / (cap - knee));
  return Math.max(0.02, 1 - u * u * (3 - 2 * u));
}

export function derivePhysics(): Physics {
  const T = TARGETS;
  const runSpeed = T.runSpeed * TILE;
  const H = T.jumpHeight * TILE;
  const { g, v0 } = solveJump(H, T.jumpApexTime, APEX_THRESHOLD, APEX_GRAVITY_MULT);
  const maxFallSpeed = MAX_FALL_TILES * TILE;

  // Fall gravity multiplier: bisect so a full running jump covers runJumpDistance.
  const wantFall = (T.runJumpDistance * TILE) / runSpeed - T.jumpApexTime;
  let lo = 0.5;
  let hi = 4;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (fallTime(H, g, mid, APEX_THRESHOLD, APEX_GRAVITY_MULT, maxFallSpeed, FALL_RAMP, FALL_SOFT_CAP) > wantFall) lo = mid;
    else hi = mid;
  }
  const fallGravityMult = (lo + hi) / 2;

  // Jump cut: a one-frame tap rises (v0·dt − g·dt²/2), then is cut to k·v and coasts up to tapHeight.
  const y1 = v0 * SIM_DT - 0.5 * g * SIM_DT * SIM_DT;
  const v1 = v0 - g * SIM_DT;
  const jumpCutMult = Math.sqrt(2 * g * (T.tapHeight * TILE - y1)) / v1;

  return {
    runSpeed,
    flowMax: (T.flowCap - T.runSpeed) * TILE,
    flowGain: 12,
    groundAccel: runSpeed / T.accelTime,
    groundDecel: runSpeed / T.stopTime,
    overspeedDecel: 220,
    airAccelMult: 0.65,
    airDecelMult: 0.45,
    airDrag: 200,

    gravity: g,
    jumpSpeed: v0,
    jumpCutMult,
    apexThreshold: APEX_THRESHOLD,
    apexGravityMult: APEX_GRAVITY_MULT,
    fallGravityMult,
    fallGravityRamp: FALL_RAMP,
    maxFallSpeed,
    fallSoftCap: FALL_SOFT_CAP,
    fastFallGravityMult: 1.6,
    terminalVelocity: T.terminalVelocity * TILE,
    coyoteTime: T.coyoteTime,
    jumpBufferTime: T.jumpBuffer,

    wallSlideSpeed: T.wallSlideSpeed * TILE,
    wallJumpSpeedX: 170,
    wallJumpSpeedY: v0 * 0.85,
    wallJumpLockTime: 0.14,
    wallRunMinSpeed: runSpeed * 0.85,
    wallRunSpeedMult: 1.5,
    wallRunMaxSpeed: 300,
    wallRunGravityMult: 0.6,
    wallStallTime: 0.4,

    ledgeMaxRise: 60,
    mantleTime: 0.16,
    speedMantleMinSpeed: runSpeed * 0.8,
    mantleAutoTime: 0.12,
    ledgeDropCooldown: 0.25,
    vaultMinSpeed: runSpeed * 0.6,
    vaultSpeedY: Math.sqrt(2 * g * (TILE + 8)),
    vaultSpeedKeep: 0.95,

    slideMinSpeed: runSpeed * 0.5,
    slideFriction: 100,
    slideMinTime: 0.2,
    slideStopSpeed: 50,
    crawlSpeed: 60,
    slideJumpSpeedY: v0 * 0.8,
    slideJumpBoostX: 70,
    rollWindow: 0.18,
    hardLandHeight: 7 * TILE,
    hardLandSpeedKeep: 0.35,
    rollTime: 0.28,

    springSpeed: Math.sqrt(2 * g * 7 * TILE), // ~7 tiles high

    deathHitStopFrames: 3,
    respawnDelay: 0.3,
  };
}

export const DEFAULT_PHYSICS: Readonly<Physics> = Object.freeze(derivePhysics());

/** Every tunable key, in declaration order (the debug overlay shows a slider for each). */
export const PHYSICS_KEYS = Object.keys(DEFAULT_PHYSICS) as Array<keyof Physics>;
