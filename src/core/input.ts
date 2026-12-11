/**
 * Keyboard (by physical key, `event.code`, so QWERTZ/AZERTY layouts work) and gamepad input,
 * sampled once per simulation step into an InputFrame.
 */
import type { InputFrame } from '../sim/input';

export type Action = keyof InputFrame;

export const DEFAULT_BINDINGS: Readonly<Record<Action, readonly string[]>> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ', 'KeyK'],
  slide: ['ShiftLeft', 'ShiftRight'],
};

const ACTIONS = Object.keys(DEFAULT_BINDINGS) as Action[];
const GAME_CODES = new Set(Object.values(DEFAULT_BINDINGS).flat());
const STICK_DEADZONE = 0.4;

export class Input {
  private readonly held = new Set<string>();
  /** Keys pressed since the last sample: a tap shorter than one step still registers. */
  private readonly tapped = new Set<string>();
  private readonly keyListeners: Array<(code: string) => void> = [];

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (GAME_CODES.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.tapped.add(e.code);
      for (const l of [...this.keyListeners]) l(e.code);
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => this.held.clear());
  }

  /** Raw key presses (for debug shortcuts and menus). */
  /** Calls `listener` with the `event.code` of every fresh key press. Returns an unsubscribe. */
  onKey(listener: (code: string) => void): () => void {
    this.keyListeners.push(listener);
    return () => {
      const i = this.keyListeners.indexOf(listener);
      if (i >= 0) this.keyListeners.splice(i, 1);
    };
  }

  sample(): InputFrame {
    const frame = {} as InputFrame;
    for (const action of ACTIONS) {
      frame[action] = DEFAULT_BINDINGS[action].some((c) => this.held.has(c) || this.tapped.has(c));
    }
    this.tapped.clear();
    this.mergeGamepads(frame);
    return frame;
  }

  private mergeGamepads(frame: InputFrame): void {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || pad.mapping !== 'standard') continue;
      const b = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      frame.left ||= b(14) || ax < -STICK_DEADZONE;
      frame.right ||= b(15) || ax > STICK_DEADZONE;
      frame.up ||= b(12) || ay < -STICK_DEADZONE;
      frame.down ||= b(13) || ay > STICK_DEADZONE;
      frame.jump ||= b(0) || b(3);
      frame.slide ||= b(1) || b(2) || b(6) || b(7);
    }
  }
}

interface KeyboardWithLayout {
  getLayoutMap(): Promise<Map<string, string>>;
}

let layoutMap: Map<string, string> | null = null;

/** Loads the user's keyboard layout (where supported) so key labels match the keycaps. */
export async function loadKeyLabels(): Promise<void> {
  const kb = (navigator as Navigator & { keyboard?: KeyboardWithLayout }).keyboard;
  if (!kb?.getLayoutMap) return;
  try {
    layoutMap = await kb.getLayoutMap();
  } catch {
    layoutMap = null; // e.g. blocked in an iframe; fall back to code names
  }
}

const NAMED: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: 'Space',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
};

/** Human label for a key code, e.g. 'KeyZ' -> 'Y' on a Czech/German keyboard. */
export function keyLabel(code: string): string {
  if (NAMED[code]) return NAMED[code];
  const fromLayout = layoutMap?.get(code);
  if (fromLayout) return fromLayout.toUpperCase();
  return code.replace(/^Key|^Digit/, '');
}
