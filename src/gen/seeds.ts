/** Human-readable seeds like `amber-fox-42`, and the daily seed. */

const ADJECTIVES = [
  'amber', 'ashen', 'azure', 'brave', 'calm', 'cedar', 'coral', 'crimson', 'dusky', 'faded',
  'frosty', 'gentle', 'gilded', 'hazy', 'hollow', 'indigo', 'ivory', 'jade', 'lunar', 'misty',
  'mossy', 'neon', 'olive', 'pale', 'quiet', 'rainy', 'rusty', 'silent', 'silver', 'sleepy',
  'snowy', 'solar', 'stormy', 'swift', 'tidal', 'velvet', 'violet', 'wild', 'windy', 'young',
];
const NOUNS = [
  'arch', 'bell', 'birch', 'cloud', 'comet', 'crane', 'dune', 'ember', 'fern', 'finch',
  'fox', 'gate', 'harbor', 'heron', 'kite', 'lantern', 'lark', 'leaf', 'lynx', 'meadow',
  'moth', 'owl', 'peak', 'pine', 'raven', 'reed', 'river', 'roof', 'sparrow', 'spire',
  'stone', 'tide', 'tower', 'vale', 'wave', 'willow', 'wolf', 'wren', 'yarrow', 'zephyr',
];

/** A fresh seed name. `random` is any source of floats in [0, 1) (the UI passes crypto). */
export function randomSeedName(random: () => number): string {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(random() * a.length)] as T;
  return `${pick(ADJECTIVES)}-${pick(NOUNS)}-${Math.floor(random() * 100)}`;
}

/** Today's shared daily seed (UTC date), e.g. `daily-2026-12-11`. */
export function dailySeed(now: Date): string {
  return `daily-${now.toISOString().slice(0, 10)}`;
}

/** Normalises user-typed seeds: trimmed, lower-case, spaces to dashes, max 64 chars. */
export function normalizeSeed(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 64);
}
