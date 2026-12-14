/** Characters, with looks and battle settings taken from the 2D game's Downtown entry. */

export interface Look {
  skin: string;
  shirt: string;
  pants: string;
  /** 0 bald, 1 short, 2 tall, 3 long (as in the 2D game). */
  hair: 0 | 1 | 2 | 3;
  hairColor: string;
}

export interface RivalSpec {
  id: 'r1';
  name: string;
  look: Look;
  diff: number;
  dens: number;
  len: number;
}

export const SIDEWAYS_SAM: RivalSpec = {
  id: 'r1',
  name: 'Sideways Sam',
  look: { skin: '#c68642', shirt: '#2a9d8f', pants: '#333333', hair: 1, hairColor: '#2b1b12' },
  diff: 1,
  dens: 0.5,
  len: 24,
};

export interface ExtraSpec {
  id: 'dj' | 'stylist';
  name: string;
  look: Look;
}

export const EXTRAS: readonly ExtraSpec[] = [
  { id: 'dj', name: 'DJ Zone', look: { skin: '#c68642', shirt: '#ffee00', pants: '#0066cc', hair: 0, hairColor: '#111111' } },
  { id: 'stylist', name: 'Stylist Sky', look: { skin: '#e0ac69', shirt: '#b06cff', pants: '#222222', hair: 3, hairColor: '#ff6fb5' } },
];
