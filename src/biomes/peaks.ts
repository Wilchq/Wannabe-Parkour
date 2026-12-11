import type { Biome } from './types';

/** Frozen Peaks: snow under the aurora. Big climbs and drops, springs, icy ledges. */
export const peaks: Biome = {
  id: 'peaks',
  name: { en: 'Frozen Peaks', cs: 'Zamrzlé štíty' },
  timeOfDay: 'night',
  weather: 'snow',
  segmentWeights: {
    gaps: 2.5,
    rooftops: 1,
    chimney: 3,
    wallClimb: 2.5,
    dropShaft: 2,
    slideTunnel: 1,
    spikeCorridor: 1.5,
    crumbleBridge: 2,
    springAscent: 3,
    onewayStairs: 2,
    descent: 2.5,
  },
};
