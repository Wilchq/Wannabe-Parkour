/** Fixed-timestep simulation with an accumulator; rendering is interpolated. */

export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

/** Never simulate more than this many steps per frame (e.g. after a stalled tab). */
const MAX_STEPS_PER_FRAME = 8;

/** Pure accumulator logic, separate from requestAnimationFrame so it can be tested. */
export class FixedStepper {
  private accumulator = 0;

  /** Feeds elapsed real time (seconds); returns how many fixed steps to run now. */
  advance(elapsed: number): number {
    this.accumulator += Math.max(0, elapsed);
    let steps = Math.floor(this.accumulator / SIM_DT);
    if (steps > MAX_STEPS_PER_FRAME) {
      steps = MAX_STEPS_PER_FRAME;
      this.accumulator = 0; // drop the backlog instead of spiralling
    } else {
      this.accumulator -= steps * SIM_DT;
    }
    return steps;
  }

  /** How far (0..1) real time is between the last and the next simulation step. */
  get alpha(): number {
    return Math.min(1, this.accumulator / SIM_DT);
  }

  reset(): void {
    this.accumulator = 0;
  }
}

export interface LoopCallbacks {
  /** One fixed simulation step of SIM_DT seconds. */
  update(): void;
  /** Draw; `alpha` interpolates between the previous and current sim state. */
  render(alpha: number): void;
}

/** Starts the browser loop. Returns a function that stops it. */
export function startLoop(callbacks: LoopCallbacks): () => void {
  const stepper = new FixedStepper();
  let last = performance.now();
  let handle = 0;

  const frame = (now: number): void => {
    const steps = stepper.advance((now - last) / 1000);
    last = now;
    for (let i = 0; i < steps; i++) callbacks.update();
    callbacks.render(stepper.alpha);
    handle = requestAnimationFrame(frame);
  };

  // A hidden tab stops rAF; don't try to replay the time it was away.
  const onVisibility = (): void => {
    if (!document.hidden) {
      last = performance.now();
      stepper.reset();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  handle = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(handle);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
