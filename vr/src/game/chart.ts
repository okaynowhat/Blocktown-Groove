import { makeRng } from '../core/rng';

export const BPM = 112;
export const BEAT = 60 / BPM;

export type Lane = 0 | 1 | 2 | 3;
/** Lane order matches the 2D game: left, down, up, right. */
export const LANE_NAMES = ['left', 'down', 'up', 'right'] as const;

export interface Note {
  /** Seconds after the battle starts. */
  t: number;
  lane: Lane;
}

export interface ChartSpec {
  name: string;
  dens: number;
  len: number;
}

/**
 * The 2D game's chart generator: seeded by the rival's name length, notes on half beats,
 * on-beat notes more likely than off-beat ones, and lanes rarely repeat.
 */
export function generateChart(spec: ChartSpec): Note[] {
  const rnd = makeRng(spec.name.length * 131 + 7);
  const notes: Note[] = [];
  let last = -1;
  for (let k = 10; k < 10 + spec.len * 2; k++) {
    const chance = k % 2 === 0 ? spec.dens + 0.25 : spec.dens * 0.4;
    if (rnd() < chance) {
      let lane: number;
      do {
        lane = Math.floor(rnd() * 4);
      } while (lane === last && rnd() < 0.6);
      last = lane;
      notes.push({ t: (k * BEAT) / 2, lane: lane as Lane });
    }
  }
  return notes;
}
