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
  /** Chance of a second arrow on an on-beat note, in another lane (Sunset Shore on; play.html line 981). */
  dbl?: number;
}

/**
 * The 2D game's chart generator: seeded by the rival's name length, notes on half beats,
 * on-beat notes more likely than off-beat ones, and lanes rarely repeat. With `dbl`, some on-beat
 * notes get a second arrow at the same moment in another lane.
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
      if (spec.dbl && k % 2 === 0 && rnd() < spec.dbl) notes.push({ t: (k * BEAT) / 2, lane: ((lane + 1 + Math.floor(rnd() * 3)) % 4) as Lane });
    }
  }
  return notes;
}

/** Lightning Hills: the arrows' speed for a combo, up to 1.6 times (b.n.adj, play.html line 3231). */
export function adjSpeed(combo: number): number {
  return 1 + Math.min(combo, 30) / 50;
}

/** How long (seconds) the arrows take to settle at a new speed. */
export const ADJ_EASE = 0.3;

/**
 * The speed shown moves towards the combo's speed over about ADJ_EASE seconds. 2D changes it at
 * once, so a miss after a long combo makes every arrow jump about a third nearer; easing keeps
 * the track calm. Notes still reach the pads on their beat (their place is (t - now) x speed).
 */
export function easeSpeed(shown: number, target: number, dt: number): number {
  return target + (shown - target) * Math.exp(-dt / ADJ_EASE);
}
