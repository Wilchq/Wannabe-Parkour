/**
 * Local personal bests. Keys are prefixed with `afterglow:` (every GitHub Pages project site of
 * one user shares an origin). Storage failures (private mode, quota) are ignored.
 */

export const STORAGE_PREFIX = 'afterglow:';

export interface Result {
  /** Frames at 60 Hz (exact; seconds are derived). */
  frames: number;
  deaths: number;
  shards: number;
  totalShards: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const pbKey = (level: string): string => `${STORAGE_PREFIX}pb:${level}`;

export function loadBest(store: StorageLike | null, level: string): Result | null {
  try {
    const raw = store?.getItem(pbKey(level));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Result>;
    if (typeof v.frames !== 'number' || !Number.isFinite(v.frames)) return null;
    return { frames: v.frames, deaths: v.deaths ?? 0, shards: v.shards ?? 0, totalShards: v.totalShards ?? 0 };
  } catch {
    return null;
  }
}

/** Saves `r` if it beats the stored best (lower time). Returns the previous best and whether this is a new one. */
export function submitResult(
  store: StorageLike | null,
  level: string,
  r: Result,
): { previous: Result | null; isBest: boolean } {
  const previous = loadBest(store, level);
  const isBest = previous === null || r.frames < previous.frames;
  if (isBest) {
    try {
      store?.setItem(pbKey(level), JSON.stringify(r));
    } catch {
      /* storage unavailable */
    }
  }
  return { previous, isBest };
}

/** `m:ss.cc` from 60 Hz frames. */
export function formatTime(frames: number): string {
  const cs = Math.floor((frames * 100) / 60);
  const m = Math.floor(cs / 6000);
  const s = Math.floor(cs / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
