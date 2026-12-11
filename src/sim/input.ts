/** One simulation step's worth of player input. Plain data, so runs can be recorded and replayed. */
export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  /** Slide/roll button (Shift). Down does the same on the ground. */
  slide: boolean;
}

export const NO_INPUT: Readonly<InputFrame> = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  slide: false,
});

export function input(partial: Partial<InputFrame>): InputFrame {
  return { ...NO_INPUT, ...partial };
}
