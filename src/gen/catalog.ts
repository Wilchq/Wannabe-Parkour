/** The segment catalog: every parametric section type the generator can build. */

export const SEGMENT_TYPES = [
  'rest',
  'gaps',
  'rooftops',
  'chimney',
  'wallClimb',
  'dropShaft',
  'slideTunnel',
  'spikeCorridor',
  'crumbleBridge',
  'springAscent',
  'onewayStairs',
  'descent',
] as const;
export type SegmentType = (typeof SEGMENT_TYPES)[number];

/** Mechanics a recipe can emphasise, and the segment types that feature each. */
export const MECHANICS = {
  gaps: ['gaps', 'rooftops', 'descent'],
  walls: ['chimney', 'wallClimb'],
  ledges: ['wallClimb', 'dropShaft'],
  slides: ['slideTunnel'],
  vaults: ['rooftops'],
  hazards: ['spikeCorridor', 'dropShaft'],
  crumble: ['crumbleBridge'],
  springs: ['springAscent'],
  climbing: ['chimney', 'onewayStairs', 'springAscent', 'wallClimb'],
} as const satisfies Record<string, readonly SegmentType[]>;
export type Mechanic = keyof typeof MECHANICS;
export const MECHANIC_NAMES = Object.keys(MECHANICS) as Mechanic[];

/** One-line descriptions (shown to the AI in M6, and handy in the debug overlay). */
export const SEGMENT_INFO: Record<SegmentType, string> = {
  rest: 'flat breather, may hold a checkpoint lantern',
  gaps: 'running jumps across gaps between platforms',
  rooftops: 'rooftop run with low vents to vault and small steps',
  chimney: 'narrow shaft climbed by wall jumping between two walls',
  wallClimb: 'tall wall scaled with a wall run or a jump to a ledge grab',
  dropShaft: 'deep drop with ledges, spikes at the bottom on harder levels',
  slideTunnel: 'one-tile-high tunnel that must be slid through',
  spikeCorridor: 'floor spike patches, with a low spiked ceiling on harder levels',
  crumbleBridge: 'bridge of crumbling tiles over a pit',
  springAscent: 'springs launching up to higher ledges',
  onewayStairs: 'staircase of one-way platforms',
  descent: 'stepping down across gaps',
};
