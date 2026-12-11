import type { Biome } from './types';

/** Neon Rooftops: night, rain. Gaps between buildings, vents to vault, ducts to slide through. */
export const rooftops: Biome = {
  id: 'rooftops',
  name: { en: 'Neon Rooftops', cs: 'Neonové střechy' },
  timeOfDay: 'night',
  weather: 'rain',
  segmentWeights: {
    gaps: 3,
    rooftops: 4,
    chimney: 2,
    wallClimb: 3,
    dropShaft: 1.5,
    slideTunnel: 2.5,
    spikeCorridor: 1,
    crumbleBridge: 1,
    springAscent: 1,
    onewayStairs: 1.5,
    descent: 2,
  },
};
