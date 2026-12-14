/**
 * DJ Zone's Shrinking Dance Floor, from the 2D startZone() and its update (play.html lines 2453
 * to 2459 and 2550 to 2566): a circle on the plaza closes from 430 to 75 pixels over 45 seconds,
 * six dancers drop out one by one, and the player must stay inside until the end.
 *
 * VR comfort changes (DESIGN.md): the circle moves, never the player; the player keeps up by
 * walking or teleporting. Because teleporting is slower than the 2D walk, the player counts as
 * inside up to ZONE_MARGIN beyond the circle, and may be outside for ZONE_GRACE seconds (the 2D
 * game allows 1.5) before the run ends. Nothing darkens or tints the view.
 */
import type { Profile } from '../save/schema';
import { addPending } from './node';
import { addCoins } from './progress';

/** The 2D numbers (pixels are 32 per tile; the 3D world is 2 m per tile, so metres = pixels / 16). */
export const ZONE_2D = {
  cx: 30 * 32, cy: 18.5 * 32, r0: 430, rEnd: 75, dur: 45, outGrace: 1.5, outAt0: 6, outAtStep: 6.5, coins: 15,
  bots: ['Bop', 'Zig', 'Mimi', 'Rex', 'Lulu', 'Dash'], botShirts: ['#e55', '#5ae', '#fa3', '#a6e', '#3c9', '#f6c'],
  botSkin: '#f1c27d', botPants: '#333',
} as const;

export const ZONE_CENTER = { x: ZONE_2D.cx / 16, z: ZONE_2D.cy / 16 };
export const ZONE_R0 = ZONE_2D.r0 / 16;
export const ZONE_REND = ZONE_2D.rEnd / 16;
export const ZONE_DURATION = ZONE_2D.dur;
/** VR: counts as inside up to this far past the circle (metres). */
export const ZONE_MARGIN = 1;
/** VR: seconds outside before the run ends (2D: 1.5). */
export const ZONE_GRACE = 3;

/** The circle's radius (metres) after t seconds, as the 2D zone.r. */
export function zoneRadius(t: number): number {
  return ZONE_R0 - (ZONE_R0 - ZONE_REND) * Math.min(1, t / ZONE_DURATION);
}

/** When each dancer drops out (seconds): 6 + i * 6.5, as in 2D. */
export function botOutAt(i: number): number {
  return ZONE_2D.outAt0 + i * ZONE_2D.outAtStep;
}

export type ZoneState = 'running' | 'won' | 'lost';

/** One run of the event. step() advances it; the caller shows what happened. */
export class ZoneRun {
  t = 0;
  outside = 0;
  /** How many dancers have dropped out. */
  botsOut = 0;
  state: ZoneState = 'running';

  /** Advances by dt with the player at distance d (metres) from the centre. Returns dancers who left now. */
  step(dt: number, d: number): number {
    if (this.state !== 'running') return 0;
    this.t += dt;
    let left = 0;
    while (this.botsOut < ZONE_2D.bots.length && this.t > botOutAt(this.botsOut)) {
      this.botsOut++;
      left++;
    }
    if (d > zoneRadius(this.t) + ZONE_MARGIN) {
      this.outside += dt;
      if (this.outside > ZONE_GRACE) this.state = 'lost';
    } else {
      this.outside = 0;
    }
    if (this.state === 'running' && this.t >= ZONE_DURATION) this.state = 'won';
    return left;
  }

  get secondsLeft(): number {
    return Math.max(0, Math.ceil(ZONE_DURATION - this.t));
  }

  get isOutside(): boolean {
    return this.outside > 0;
  }
}

/**
 * The reward, as the 2D game: the gold shoes the first time (worn at once), 15 coins every time,
 * and a block for the node (an event win counts for qEv, play.html line 1188).
 */
export function applyZoneWin(p: Profile): { firstShoes: boolean; coins: number } {
  const firstShoes = !p.items.shoes;
  if (firstShoes) {
    p.items.shoes = true;
    p.wear.shoes = true;
  }
  addCoins(p, ZONE_2D.coins);
  addPending(p.node, 1);
  return { firstShoes, coins: ZONE_2D.coins };
}
