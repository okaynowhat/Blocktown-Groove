/**
 * Pizza deliveries, from the 2D startDelivery(), the fee choice (DFEE) and the arrival check
 * (play.html lines 2214 to 2218, 2401 to 2407 and 2546 to 2548).
 *
 * VR change: the 2D player walks about three times faster than a VR player who teleports, so
 * the time limit is multiplied by VR_TIME_FACTOR. The fee multipliers are the 2D ones. Late
 * means the pizza went cold: no pay, as in 2D, and no alarm.
 */
import type { Rng } from '../core/rng';
import type { Profile } from '../save/schema';
import { Tile, tileAt, type TileMap } from '../world/map';
import { addPending } from './node';
import { addCoins } from './progress';
import { corner2d, type Spot2d } from './rivals';

export const DELIVERY_2D = { min: 25, div: 45, minDist: 500, radius: 48, coins: 10, blocks: 5, byMax: 4 } as const;
/** Lightning Hills' short clock (D.fast, play.html line 2405): at least 16 seconds, one per 62 pixels. */
export const DELIVERY_FAST = { min: 16, div: 62 } as const;
/** The fee choices: [coins, time multiplier] (DFEE, play.html line 2214). */
export const FEES: readonly (readonly [number, number])[] = [[0, 1], [2, 1.3], [5, 1.6]];
/** VR: the time limit is this many times the 2D one. */
export const VR_TIME_FACTOR = 2;
/**
 * Lightning Hills' short clock, on foot: twice its 2D time would need almost 2 m/s of walking (the
 * smooth-walking limit), so it gets 2.6 times: no delivery there needs more than 1.5 m/s, and it
 * is still the quickest delivery of the four districts.
 */
export const VR_FAST_TIME_FACTOR = 2.6;
/** Arrival distance in metres (the 2D 48 pixels). */
export const ARRIVE_RADIUS = DELIVERY_2D.radius / 16;

export interface Destination {
  at: Spot2d;
  /** The 2D Manhattan distance in pixels from Pizza Pat, which sets the time. */
  dPx: number;
}

/**
 * Picks where the delivery goes, as the 2D game: a random block corner (bx 1 to 5, by 1 to the
 * district's byMax: 4, or 2 at Sunset Shore) at least 500 pixels from the job's host with
 * pavement to its right, tried up to 40 times; the drop-off is one tile right of the corner.
 */
export function pickDestination(rng: Rng, pat: Spot2d, map: TileMap, byMax: number = DELIVERY_2D.byMax): Destination {
  let c: Spot2d;
  let d: number;
  let tries = 0;
  do {
    const bx = 1 + Math.floor(rng() * 5);
    const by = 1 + Math.floor(rng() * byMax);
    c = corner2d(bx, by);
    tries++;
    d = Math.abs(c.px - pat.px) + Math.abs(c.py - pat.py);
  } while (tries < 40 && (d < DELIVERY_2D.minDist || tileAt(map, Math.floor(c.px / 32) + 1, Math.floor(c.py / 32)) !== Tile.Pavement));
  return { at: { px: c.px + 32, py: c.py }, dPx: d };
}

/**
 * Seconds allowed: the 2D time (Lightning Hills' short one when `fast`), rounded after the fee
 * multiplier, then the VR factor (VR_FAST_TIME_FACTOR in the Hills).
 */
export function deliveryTime(dPx: number, fee: number, fast = false): number {
  const r = fast ? DELIVERY_FAST : DELIVERY_2D;
  const base = Math.max(r.min, Math.round(dPx / r.div));
  const mult = FEES[fee]?.[1] ?? 1;
  return Math.round(Math.round(base * mult) * (fast ? VR_FAST_TIME_FACTOR : VR_TIME_FACTOR));
}

/** Pays the fee if the player can. */
export function payFee(p: Profile, fee: number): boolean {
  const cost = FEES[fee]?.[0];
  if (cost === undefined || p.coins < cost) return false;
  p.coins -= cost;
  return true;
}

/** On time: 10 coins, 5 blocks and a block for the node (qEv 'del'). */
export function applyDelivered(p: Profile): void {
  addCoins(p, DELIVERY_2D.coins);
  p.blocks += DELIVERY_2D.blocks;
  addPending(p.node, 1);
}

/** The drop-off in metres. */
export function destinationWorld(d: Destination): { x: number; z: number } {
  return { x: d.at.px / 16, z: d.at.py / 16 };
}

