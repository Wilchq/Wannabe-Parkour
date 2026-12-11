/**
 * The player: an explicit state machine over Celeste-style actor movement
 * (integer pixel position + sub-pixel remainder, move X then Y, one pixel at a time).
 * DOM-free and deterministic: same inputs, same result.
 */
import { SIM_DT } from '../core/loop';
import type { InputFrame } from './input';
import { NO_INPUT } from './input';
import { type Level, oneWayAt, overlapsHazard, overlapsSolid, TILE } from './level';
import { fallGravityScale, type Physics, softCapScale } from './physics';

export const PLAYER_W = 10;
export const STAND_H = 18;
export const LOW_H = 10;

export type PlayerState =
  | 'Idle'
  | 'Run'
  | 'Jump'
  | 'Fall'
  | 'WallSlide'
  | 'WallRun'
  | 'LedgeHang'
  | 'Mantle'
  | 'Slide'
  | 'Roll'
  | 'Dead';

/** Things that happened this step, for particles, sound and the camera. */
export type PlayerEvent =
  | 'jump'
  | 'longJump'
  | 'wallJump'
  | 'wallRun'
  | 'vault'
  | 'land'
  | 'hardLand'
  | 'roll'
  | 'slide'
  | 'grab'
  | 'mantle'
  | 'drop'
  | 'spring'
  | 'death';

const DT = SIM_DT;
/** How far (px) a wall can be and still count for wall jumps. */
const WALL_REACH = 2;
/** Upward corner correction and airborne step-up, in px. */
const CORNER_NUDGE = 4;
/** Time after landing in which a jump counts as chaining (flow). */
const CHAIN_WINDOW = 0.12;
/** Standing still this long on the ground ends the flow. */
const STOP_GRACE = 0.1;

function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(v + step, target) : Math.max(v - step, target);
}

const AIR_STATES: ReadonlySet<PlayerState> = new Set(['Jump', 'Fall', 'WallSlide', 'WallRun']);

export class Player {
  x = 0;
  y = 0;
  /** Sub-pixel remainders. */
  rx = 0;
  ry = 0;
  vx = 0;
  vy = 0;
  readonly w = PLAYER_W;
  h = STAND_H;
  /** Position before the last step, for render interpolation. */
  prevX = 0;
  prevY = 0;
  facing: 1 | -1 = 1;
  state: PlayerState = 'Idle';
  stateTime = 0;
  onGround = false;
  /** Extra speed above the base run speed, earned by chaining moves. */
  flow = 0;
  events: PlayerEvent[] = [];
  /** Ignore hazards (debug). */
  god = false;

  private coyote = 0;
  private jumpBuffer = 0;
  private slideBuffer = 0;
  private canCutJump = false;
  private wallDir: 1 | -1 = 1;
  private wallLock = 0;
  private wallLockDir = 0;
  private wallRunUsed = false;
  private grabCooldown = 0;
  private dropThrough = 0;
  private sinceLanding = 1;
  private stopTime = 0;
  private hangHold = 0;
  /** Speed carried into the last ledge grab; fast grabs climb straight over. */
  private grabSpeed = 0;
  private mantleFrom = { x: 0, y: 0 };
  private mantleTo = { x: 0, y: 0 };
  private keepVxTimer = 0;
  /** Highest point (smallest y of the feet) since leaving the ground or a wall. */
  private fallFromY = 0;
  private keptVx = 0;
  private prevInput: InputFrame = NO_INPUT;

  constructor(x = 0, y = 0) {
    this.teleport(x, y);
  }

  /** Puts the player somewhere, standing and still, with no interpolation streak. */
  teleport(x: number, y: number): void {
    this.x = this.prevX = Math.round(x);
    this.y = this.prevY = Math.round(y);
    this.rx = this.ry = 0;
    this.vx = this.vy = 0;
    this.h = STAND_H;
    this.flow = 0;
    this.coyote = this.jumpBuffer = this.slideBuffer = 0;
    this.wallLock = this.grabCooldown = this.dropThrough = this.keepVxTimer = 0;
    this.wallRunUsed = false;
    this.onGround = false;
    this.fallFromY = this.bottom;
    this.setState('Fall');
  }

  get centerX(): number {
    return this.x + this.w / 2;
  }

  get bottom(): number {
    return this.y + this.h;
  }

  /** An independent copy (debug jump-arc preview, validator). */
  clone(): Player {
    const p = new Player();
    Object.assign(p, this);
    p.events = [];
    p.mantleFrom = { ...this.mantleFrom };
    p.mantleTo = { ...this.mantleTo };
    return p;
  }

  die(): void {
    if (this.state === 'Dead') return;
    this.vx = this.vy = 0;
    this.flow = 0;
    this.setState('Dead');
    this.events.push('death');
  }

  update(input: InputFrame, phys: Physics, level: Level): void {
    this.events.length = 0;
    this.prevX = this.x;
    this.prevY = this.y;
    this.stateTime += DT;
    if (this.state === 'Dead') {
      this.prevInput = input;
      return;
    }

    const slideHeld = input.down || input.slide;
    const jumpPressed = input.jump && !this.prevInput.jump;
    const slidePressed = slideHeld && !(this.prevInput.down || this.prevInput.slide);
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    this.jumpBuffer = jumpPressed ? phys.jumpBufferTime : Math.max(0, this.jumpBuffer - DT);
    this.slideBuffer = slidePressed ? phys.rollWindow : Math.max(0, this.slideBuffer - DT);
    if (!this.onGround) this.coyote = Math.max(0, this.coyote - DT);
    this.wallLock = Math.max(0, this.wallLock - DT);
    this.grabCooldown = Math.max(0, this.grabCooldown - DT);
    this.dropThrough = Math.max(0, this.dropThrough - DT);
    this.keepVxTimer = Math.max(0, this.keepVxTimer - DT);
    this.sinceLanding += DT;

    switch (this.state) {
      case 'Idle':
      case 'Run':
        this.updateGround(input, dir, slideHeld, phys, level);
        break;
      case 'Slide':
        this.updateSlide(dir, slideHeld, phys, level);
        break;
      case 'Roll':
        this.updateRoll(dir, phys, level);
        break;
      case 'Jump':
      case 'Fall':
        this.updateAir(input, dir, phys, level);
        break;
      case 'WallSlide':
        this.updateWallSlide(input, dir, phys, level);
        break;
      case 'WallRun':
        this.updateWallRun(input, dir, phys, level);
        break;
      case 'LedgeHang':
        this.updateHang(input, dir, phys);
        break;
      case 'Mantle':
        this.updateMantle(dir, phys);
        break;
    }

    if (this.state !== 'LedgeHang' && this.state !== 'Mantle') {
      this.integrate(input, dir, slideHeld, phys, level);
    }

    if (!this.god && this.isHazardous(level)) this.die();
    this.prevInput = input;
  }

  // ---------------------------------------------------------------- states

  private updateGround(input: InputFrame, dir: number, slideHeld: boolean, phys: Physics, level: Level): void {
    if (this.jumpBuffer > 0) {
      if (input.down && this.standsOnOneWay(level)) this.startDropThrough();
      else this.jump(phys);
      return;
    }
    if (this.slideBuffer > 0 && slideHeld && Math.abs(this.vx) >= phys.slideMinSpeed) {
      this.startSlide();
      return;
    }
    this.runMove(dir, phys, phys.groundAccel, phys.groundDecel, phys.groundDecel);
    if (dir === 0) {
      this.stopTime += DT;
      if (this.stopTime > STOP_GRACE) this.flow = 0;
    } else {
      this.stopTime = 0;
    }
    if (this.tryVault(dir, phys, level)) return;
    this.setState(this.vx !== 0 || dir !== 0 ? 'Run' : 'Idle', false);
  }

  private updateSlide(dir: number, slideHeld: boolean, phys: Physics, level: Level): void {
    const room = this.hasStandingRoom(level);
    if (this.jumpBuffer > 0 && room) {
      this.stand(level);
      this.vy = -phys.slideJumpSpeedY;
      this.vx = this.facing * (Math.max(Math.abs(this.vx), phys.runSpeed) + phys.slideJumpBoostX);
      this.addFlow(phys);
      this.leaveGround('Jump');
      this.events.push('longJump');
      return;
    }
    // Under a low ceiling the slide keeps all its speed (so tunnels flow); in the open, light friction.
    if (!room) {
      if (Math.abs(this.vx) < phys.crawlSpeed) this.vx = this.facing * phys.crawlSpeed;
      return;
    }
    this.vx = approach(this.vx, 0, phys.slideFriction * DT);
    const released = !slideHeld && this.stateTime >= phys.slideMinTime;
    if (released || Math.abs(this.vx) < phys.slideStopSpeed || (dir !== 0 && dir !== this.facing)) {
      this.stand(level);
      this.setState(this.vx !== 0 ? 'Run' : 'Idle');
    }
  }

  private updateRoll(dir: number, phys: Physics, level: Level): void {
    if (this.jumpBuffer > 0 && this.hasStandingRoom(level)) {
      this.stand(level);
      this.jump(phys);
      return;
    }
    const target = this.facing * (phys.runSpeed + this.flow);
    if (dir === this.facing && Math.abs(this.vx) < Math.abs(target)) {
      this.vx = approach(this.vx, target, phys.groundAccel * DT);
    } else {
      this.vx = approach(this.vx, 0, phys.slideFriction * DT);
    }
    if (this.stateTime >= phys.rollTime) {
      if (this.hasStandingRoom(level)) {
        this.stand(level);
        this.setState(this.vx !== 0 ? 'Run' : 'Idle');
      } else {
        this.setState('Slide');
      }
    }
  }

  private updateAir(input: InputFrame, dir: number, phys: Physics, level: Level): void {
    if (this.jumpBuffer > 0) {
      if (this.coyote > 0) {
        this.jump(phys);
        return;
      }
      const wall = this.wallNear(level, dir);
      if (wall !== 0) {
        this.wallJump(wall, phys);
        return;
      }
    }
    if (this.state === 'Jump') {
      if (this.canCutJump && !input.jump && this.vy < 0) {
        this.vy *= phys.jumpCutMult;
        this.canCutJump = false;
      }
      if (this.vy >= 0) this.setState('Fall');
    }
    this.airMove(dir, phys);
  }

  private updateWallSlide(input: InputFrame, dir: number, phys: Physics, level: Level): void {
    if (this.jumpBuffer > 0) {
      this.wallJump(this.wallDir, phys);
      return;
    }
    if (this.stateTime > phys.wallStallTime) this.flow = 0;
    if (dir !== this.wallDir || input.down || !this.touchingWall(level, this.wallDir)) {
      this.setState('Fall');
      this.airMove(dir, phys);
    }
  }

  private updateWallRun(input: InputFrame, dir: number, phys: Physics, level: Level): void {
    if (this.jumpBuffer > 0) {
      this.wallJump(this.wallDir, phys);
      return;
    }
    if (!this.touchingWall(level, this.wallDir)) {
      // Ran off the top of the wall: carry on forward, a ledge grab may still catch it.
      this.vx = this.wallDir * phys.runSpeed * 0.5;
      this.setState('Fall');
      return;
    }
    if (this.vy >= 0 || input.down) {
      this.setState(dir === this.wallDir ? 'WallSlide' : 'Fall');
    }
  }

  private updateHang(input: InputFrame, dir: number, phys: Physics): void {
    if (this.jumpBuffer > 0 && dir === -this.wallDir) {
      // Jump away from the ledge.
      this.jumpBuffer = 0;
      this.vx = -this.wallDir * phys.wallJumpSpeedX;
      this.vy = -phys.jumpSpeed * 0.85;
      this.facing = this.wallDir === 1 ? -1 : 1;
      this.grabCooldown = phys.ledgeDropCooldown;
      this.canCutJump = true;
      this.setState('Jump');
      this.events.push('jump');
      return;
    }
    const upPressed = input.up && !this.prevInput.up;
    const downPressed = input.down && !this.prevInput.down;
    if (downPressed) {
      this.grabCooldown = phys.ledgeDropCooldown;
      this.setState('Fall');
      this.events.push('drop');
      return;
    }
    this.hangHold = dir === this.wallDir ? this.hangHold + DT : 0;
    const speedMantle = dir === this.wallDir && this.grabSpeed >= phys.speedMantleMinSpeed;
    if (!speedMantle) this.grabSpeed = 0;
    if (speedMantle || this.jumpBuffer > 0 || upPressed || this.hangHold >= phys.mantleAutoTime) {
      this.jumpBuffer = 0;
      this.setState('Mantle');
      this.events.push('mantle');
    }
  }

  private updateMantle(dir: number, phys: Physics): void {
    // A speed mantle is quicker and keeps the run going.
    const fast = this.grabSpeed > 0;
    const t = Math.min(1, this.stateTime / (fast ? phys.mantleTime * 0.6 : phys.mantleTime));
    // Up first, then over the edge.
    const up = Math.min(1, t / 0.6);
    const over = Math.max(0, (t - 0.6) / 0.4);
    this.x = Math.round(this.mantleFrom.x + (this.mantleTo.x - this.mantleFrom.x) * over);
    this.y = Math.round(this.mantleFrom.y + (this.mantleTo.y - this.mantleFrom.y) * up);
    if (t >= 1) {
      this.rx = this.ry = 0;
      this.vy = 0;
      const exitSpeed = fast ? Math.max(phys.runSpeed * 0.8, this.grabSpeed) : phys.runSpeed * 0.7;
      this.vx = dir === this.wallDir ? this.wallDir * exitSpeed : 0;
      this.grabSpeed = 0;
      this.onGround = true;
      this.coyote = phys.coyoteTime;
      this.wallRunUsed = false;
      this.setState(this.vx !== 0 ? 'Run' : 'Idle');
    }
  }

  // ---------------------------------------------------------------- moves

  private jump(phys: Physics): void {
    // Jumping again right after landing, at speed, chains flow.
    if (this.sinceLanding < CHAIN_WINDOW && Math.abs(this.vx) >= phys.runSpeed * 0.95) this.addFlow(phys);
    this.vy = -phys.jumpSpeed;
    this.leaveGround('Jump');
    this.events.push('jump');
  }

  private leaveGround(state: PlayerState): void {
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.onGround = false;
    this.canCutJump = state === 'Jump';
    this.setState(state);
  }

  private wallJump(wall: 1 | -1, phys: Physics): void {
    this.vx = -wall * (phys.wallJumpSpeedX + this.flow * 0.5);
    this.vy = -phys.wallJumpSpeedY;
    this.facing = wall === 1 ? -1 : 1;
    this.wallLock = phys.wallJumpLockTime;
    this.wallLockDir = wall;
    this.addFlow(phys);
    this.leaveGround('Jump');
    this.events.push('wallJump');
  }

  /** A spring: straight up at full speed, not cut by releasing jump. */
  private launch(phys: Physics, level: Level): void {
    if (this.h !== STAND_H) this.stand(level);
    this.vy = -phys.springSpeed;
    this.leaveGround('Jump');
    this.canCutJump = false;
    this.wallRunUsed = false;
    this.events.push('spring');
  }

  private startSlide(): void {
    this.slideBuffer = 0;
    this.facing = this.vx > 0 ? 1 : -1;
    this.shrink();
    this.setState('Slide');
    this.events.push('slide');
  }

  private startDropThrough(): void {
    this.jumpBuffer = 0;
    this.dropThrough = 0.15;
    this.onGround = false;
    this.coyote = 0;
    this.setState('Fall');
    this.events.push('drop');
  }

  /** Auto-vault: at speed, hop over an obstacle at most one tile tall that is just ahead. */
  private tryVault(dir: number, phys: Physics, level: Level): boolean {
    if (dir === 0 || Math.sign(this.vx) !== dir || Math.abs(this.vx) < phys.vaultMinSpeed) return false;
    const reach = Math.ceil(Math.abs(this.vx) * 0.07) + 1;
    let ahead = 0;
    for (let d = 1; d <= reach; d++) {
      if (overlapsSolid(level, this.x + dir * d, this.y, this.w, this.h)) {
        ahead = d;
        break;
      }
    }
    if (ahead === 0) return false;
    const lift = TILE + 1;
    if (overlapsSolid(level, this.x, this.y - lift, this.w, this.h)) return false; // no headroom
    if (overlapsSolid(level, this.x + dir * ahead, this.y - lift, this.w, this.h)) return false; // too tall
    this.vy = -phys.vaultSpeedY;
    this.vx *= phys.vaultSpeedKeep;
    this.keptVx = this.vx;
    this.keepVxTimer = 0.15;
    this.addFlow(phys);
    this.leaveGround('Jump');
    this.canCutJump = false;
    this.events.push('vault');
    return true;
  }

  private addFlow(phys: Physics): void {
    this.flow = Math.min(phys.flowMax, this.flow + phys.flowGain);
  }

  // ---------------------------------------------------------------- movement

  /** `decel` brakes a reversal; `drag` slows down when there is no input. */
  private runMove(dir: number, phys: Physics, accel: number, decel: number, drag: number): void {
    const max = phys.runSpeed + this.flow;
    if (dir === 0) {
      this.vx = approach(this.vx, 0, drag * DT);
      return;
    }
    this.facing = dir === 1 ? 1 : -1;
    if (this.vx * dir < 0) {
      this.flow = 0;
      this.vx = approach(this.vx, dir * max, decel * DT);
    } else if (Math.abs(this.vx) <= max) {
      this.vx = approach(this.vx, dir * max, accel * DT);
    } else {
      this.vx = approach(this.vx, dir * max, phys.overspeedDecel * DT);
    }
  }

  private airMove(dir: number, phys: Physics): void {
    // Partial lock after a wall jump: steering back toward the wall is ignored, and momentum is kept.
    if (this.wallLock > 0 && (dir === this.wallLockDir || dir === 0)) return;
    const max = phys.runSpeed + this.flow;
    if (dir !== 0 && Math.abs(this.vx) > max && Math.sign(this.vx) === dir) {
      this.vx = approach(this.vx, dir * max, phys.overspeedDecel * DT * 0.5);
      return;
    }
    this.runMove(dir, phys, phys.groundAccel * phys.airAccelMult, phys.groundDecel * phys.airDecelMult, phys.airDrag);
  }

  /** Gravity, then the actual X and Y moves with collision, then landing/wall/ledge checks. */
  private integrate(input: InputFrame, dir: number, slideHeld: boolean, phys: Physics, level: Level): void {
    let g = phys.gravity;
    let maxFall = phys.maxFallSpeed;
    const airborne = this.state === 'Jump' || this.state === 'Fall';
    if (this.state === 'WallRun') {
      g *= phys.wallRunGravityMult;
    } else if (airborne && input.jump && Math.abs(this.vy) < phys.apexThreshold) {
      g *= phys.apexGravityMult;
    } else if (this.vy > 0) {
      g *= fallGravityScale(this.vy, phys);
      if (airborne && input.down) {
        g *= phys.fastFallGravityMult;
        maxFall = phys.terminalVelocity;
      }
    }
    if (this.state === 'WallSlide') maxFall = phys.wallSlideSpeed;
    else if (this.vy > 0) g *= softCapScale(this.vy, maxFall, phys.fallSoftCap);
    if (this.onGround && !AIR_STATES.has(this.state)) g = 0;

    // Exact for constant acceleration: dy = v·dt + a·dt²/2.
    let dy = this.vy * DT + 0.5 * g * DT * DT;
    this.vy += g * DT;
    if (this.vy > maxFall) {
      // Above the cap (a wall slide grabbing, or letting go of fast-fall): ease down, never snap.
      const ease = this.state === 'WallSlide' ? phys.gravity * 2 : phys.gravity * 1.5;
      this.vy = approach(this.vy, maxFall, ease * DT);
      dy = Math.min(dy, this.vy * DT);
    }
    if (this.keepVxTimer > 0) this.vx = this.keptVx;

    const impactVx = this.vx;
    this.moveX(this.vx * DT, level, phys, dir);
    const landed = this.moveY(dy, level);
    // Walls and the ground reset the fall height; in free flight track the highest point.
    if (!AIR_STATES.has(this.state) || this.state === 'WallSlide' || this.state === 'WallRun') this.fallFromY = this.bottom;
    else this.fallFromY = Math.min(this.fallFromY, this.bottom);

    const wasGround = this.onGround;
    this.onGround = this.vy >= 0 && this.groundBelow(level);
    if (this.onGround) {
      this.coyote = phys.coyoteTime;
      this.wallRunUsed = false;
      if (AIR_STATES.has(this.state) && (landed || !wasGround)) this.land(this.bottom - this.fallFromY, slideHeld, dir, phys, level);
    } else if (!AIR_STATES.has(this.state)) {
      // Walked or slid off an edge.
      if (this.h !== STAND_H) this.stand(level);
      this.setState('Fall');
    }

    if (this.onGround && level.springAt(this.x, this.bottom, this.w)) this.launch(phys, level);

    if (AIR_STATES.has(this.state)) {
      this.checkWallStates(dir, impactVx, phys, level);
      this.tryLedgeGrab(dir, impactVx, phys, level);
    }
  }

  private land(fallHeight: number, slideHeld: boolean, dir: number, phys: Physics, level: Level): void {
    this.sinceLanding = 0;
    this.vy = 0;
    if (fallHeight >= phys.hardLandHeight) {
      if (this.slideBuffer > 0 || slideHeld) {
        // Landing roll: keep (and restore) speed.
        this.slideBuffer = 0;
        if (dir !== 0) this.facing = dir === 1 ? 1 : -1;
        this.vx = this.facing * Math.max(Math.abs(this.vx), phys.runSpeed);
        this.addFlow(phys);
        this.shrink();
        this.setState('Roll');
        this.events.push('roll');
        return;
      }
      this.vx *= phys.hardLandSpeedKeep;
      this.flow = 0;
      this.events.push('hardLand');
    } else if (slideHeld && Math.abs(this.vx) >= phys.slideMinSpeed && this.slideBuffer > 0) {
      this.events.push('land');
      this.startSlide();
      return;
    } else {
      this.events.push('land');
    }
    if (this.h !== STAND_H) this.stand(level);
    this.setState(this.vx !== 0 || dir !== 0 ? 'Run' : 'Idle');
  }

  private checkWallStates(dir: number, impactVx: number, phys: Physics, level: Level): void {
    if (this.state === 'WallRun' || this.state === 'WallSlide' || this.keepVxTimer > 0) return;
    if (dir === 0 || !this.touchingWall(level, dir === 1 ? 1 : -1)) return;
    const wall = dir === 1 ? 1 : -1;
    // Wall run: hit the wall at speed while not falling fast.
    if (!this.wallRunUsed && Math.sign(impactVx) === dir && Math.abs(impactVx) >= phys.wallRunMinSpeed && this.vy < 100) {
      this.wallRunUsed = true;
      this.wallDir = wall;
      // Never slower than the current climb (e.g. a spring launch).
      this.vy = Math.min(this.vy, -Math.min(phys.wallRunMaxSpeed, Math.abs(impactVx) * phys.wallRunSpeedMult));
      this.vx = 0;
      this.addFlow(phys);
      this.setState('WallRun');
      this.events.push('wallRun');
      return;
    }
    if (this.vy > 0) {
      this.wallDir = wall;
      this.setState('WallSlide');
    }
  }

  /** Auto-grab when the hands reach a ledge corner while moving toward it. */
  private tryLedgeGrab(dir: number, impactVx: number, phys: Physics, level: Level): void {
    if (this.grabCooldown > 0 || dir === 0) return;
    if (this.vy < -phys.ledgeMaxRise && this.state !== 'WallRun') return;
    if (this.h !== STAND_H) return;
    const side = dir === 1 ? 1 : -1;
    for (let reach = 1; reach <= WALL_REACH + 1; reach++) {
      const px = side === 1 ? this.x + this.w - 1 + reach : this.x - reach;
      const tx = Math.floor(px / TILE);
      // Corner = top of a solid tile with air above it, near hand height.
      const tyMin = Math.floor((this.y - 4) / TILE);
      const tyMax = Math.floor((this.y + 8) / TILE);
      for (let ty = tyMin; ty <= tyMax; ty++) {
        const cornerY = ty * TILE;
        if (cornerY < this.y - 4 || cornerY > this.y + 8) continue;
        if (!level.isSolid(tx, ty) || level.isSolid(tx, ty - 1)) continue;
        const hangX = side === 1 ? tx * TILE - this.w : (tx + 1) * TILE;
        const hangY = cornerY + 2;
        if (overlapsSolid(level, hangX, hangY, this.w, this.h)) continue;
        const topX = side === 1 ? tx * TILE + 1 : (tx + 1) * TILE - 1 - this.w;
        const topY = cornerY - STAND_H;
        if (overlapsSolid(level, topX, topY, this.w, STAND_H)) continue;
        this.x = hangX;
        this.y = hangY;
        this.rx = this.ry = 0;
        this.vx = this.vy = 0;
        this.wallDir = side;
        this.facing = side;
        this.hangHold = 0;
        this.mantleFrom = { x: hangX, y: hangY };
        this.mantleTo = { x: topX, y: topY };
        this.fallFromY = this.bottom;
        // A wall run up to the ledge counts as arriving at running speed.
        this.grabSpeed = this.state === 'WallRun' ? phys.runSpeed : Math.abs(impactVx);
        this.setState('LedgeHang');
        this.events.push('grab');
        return;
      }
    }
  }

  private moveX(amount: number, level: Level, phys: Physics, dir: number): void {
    this.rx += amount;
    let move = Math.round(this.rx);
    if (move === 0) return;
    this.rx -= move;
    const step = Math.sign(move);
    while (move !== 0) {
      if (!overlapsSolid(level, this.x + step, this.y, this.w, this.h)) {
        this.x += step;
        move -= step;
        continue;
      }
      // Airborne step-up: clipping a corner with the feet pops the player onto it.
      if (!this.onGround && this.vy >= 0 && this.popUp(step, level)) {
        move -= step;
        continue;
      }
      this.onHitWall(dir, phys);
      return;
    }
  }

  private popUp(step: number, level: Level): boolean {
    for (let k = 1; k <= CORNER_NUDGE; k++) {
      if (!overlapsSolid(level, this.x + step, this.y - k, this.w, this.h)) {
        this.x += step;
        this.y -= k;
        return true;
      }
    }
    return false;
  }

  private onHitWall(dir: number, phys: Physics): void {
    this.rx = 0;
    if (this.keepVxTimer > 0) return; // mid-vault: keep the speed
    const intoWall = dir !== 0 && dir === Math.sign(this.vx);
    // Running into a wall at speed converts the momentum into a wall run.
    if (this.state === 'Run' && this.onGround && intoWall && !this.wallRunUsed && Math.abs(this.vx) >= phys.wallRunMinSpeed) {
      this.wallRunUsed = true;
      this.wallDir = dir === 1 ? 1 : -1;
      this.vy = -Math.min(phys.wallRunMaxSpeed, Math.abs(this.vx) * phys.wallRunSpeedMult);
      this.vx = 0;
      this.onGround = false;
      this.coyote = 0;
      this.addFlow(phys);
      this.setState('WallRun');
      this.events.push('wallRun');
      return;
    }
    // Any other wall contact on the ground is a bonk and ends the flow; in the air the wall states take over.
    if (this.onGround) this.flow = 0;
    this.vx = 0;
  }

  /** Moves vertically; returns true if it landed on something. */
  private moveY(amount: number, level: Level): boolean {
    this.ry += amount;
    let move = Math.round(this.ry);
    if (move === 0) return false;
    this.ry -= move;
    const step = Math.sign(move);
    while (move !== 0) {
      const blocked =
        overlapsSolid(level, this.x, this.y + step, this.w, this.h) ||
        (step > 0 && this.dropThrough <= 0 && oneWayAt(level, this.x, this.y + this.h, this.w));
      if (!blocked) {
        this.y += step;
        move -= step;
        continue;
      }
      if (step < 0 && this.nudgeAroundCeiling(level)) continue;
      this.ry = 0;
      if (step < 0) {
        this.vy = 0;
        return false;
      }
      return true;
    }
    return false;
  }

  /** Corner correction: bumping the head on a ceiling edge slides the player past it. */
  private nudgeAroundCeiling(level: Level): boolean {
    const order = this.vx < 0 ? [-1, 1] : [1, -1];
    for (let k = 1; k <= CORNER_NUDGE; k++) {
      for (const s of order) {
        if (!overlapsSolid(level, this.x + s * k, this.y - 1, this.w, this.h)) {
          this.x += s * k;
          return true;
        }
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- queries

  private groundBelow(level: Level): boolean {
    return (
      overlapsSolid(level, this.x, this.y + 1, this.w, this.h) ||
      (this.dropThrough <= 0 && oneWayAt(level, this.x, this.y + this.h, this.w))
    );
  }

  private standsOnOneWay(level: Level): boolean {
    return oneWayAt(level, this.x, this.y + this.h, this.w) && !overlapsSolid(level, this.x, this.y + 1, this.w, this.h);
  }

  private touchingWall(level: Level, side: 1 | -1): boolean {
    return overlapsSolid(level, this.x + side, this.y, this.w, this.h);
  }

  /** Wall within reach for a wall jump: prefers the side being held, then the facing side. */
  private wallNear(level: Level, dir: number): 1 | -1 | 0 {
    const sides: Array<1 | -1> = dir === -1 || (dir === 0 && this.facing === -1) ? [-1, 1] : [1, -1];
    for (const s of sides) {
      for (let d = 1; d <= WALL_REACH; d++) {
        if (overlapsSolid(level, this.x + s * d, this.y, this.w, this.h)) return s;
      }
    }
    return 0;
  }

  private hasStandingRoom(level: Level): boolean {
    return !overlapsSolid(level, this.x, this.bottom - STAND_H, this.w, STAND_H);
  }

  private isHazardous(level: Level): boolean {
    if (this.y > level.pixelHeight + TILE * 2) return true;
    return overlapsHazard(level, this.x + 1, this.y + 1, this.w - 2, this.h - 2);
  }

  private shrink(): void {
    if (this.h === LOW_H) return;
    this.y += STAND_H - LOW_H;
    this.prevY += STAND_H - LOW_H;
    this.h = LOW_H;
  }

  /** Grows back to standing height (keeping the feet in place) if there is room. */
  private stand(level: Level): void {
    if (this.h === STAND_H || !this.hasStandingRoom(level)) return;
    this.y -= STAND_H - LOW_H;
    this.prevY -= STAND_H - LOW_H;
    this.h = STAND_H;
  }

  private setState(state: PlayerState, resetTime = true): void {
    if (this.state === state) return;
    this.state = state;
    if (resetTime) this.stateTime = 0;
  }
}
