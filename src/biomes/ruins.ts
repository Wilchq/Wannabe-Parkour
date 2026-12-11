import type { Biome } from './types';

/** Overgrown Ruins: dusk, fireflies. Crumbling stone, shafts and old stairways. */
export const ruins: Biome = {
  id: 'ruins',
  name: { en: 'Overgrown Ruins', cs: 'Zarostlé ruiny' },
  timeOfDay: 'dusk',
  weather: 'fireflies',
  segmentWeights: {
    gaps: 2.5,
    rooftops: 1.5,
    chimney: 2.5,
    wallClimb: 2,
    dropShaft: 2.5,
    slideTunnel: 1.5,
    spikeCorridor: 2,
    crumbleBridge: 3,
    springAscent: 1,
    onewayStairs: 2.5,
    descent: 2,
  },
};
