/**
 * How DJ Zone's six dancers move, as pure functions so the comfort rules can be tested: they
 * stand and walk only on free ground (no buildings, trees, speakers or the node), and never come
 * closer than DANCER_SPACE to the player's head, also when they leave the floor.
 */
import type { Rng } from '../core/rng';

/** Dancers keep at least this far from the player's head (metres). */
export const DANCER_SPACE = 1.2;
/** Walking speeds (metres per second): wandering on the floor, and leaving it (as the 2D bots). */
export const WANDER_SPEED = 1.4;
export const LEAVE_SPEED = 2;

export interface Dancer {
  x: number;
  z: number;
  /** Where the dancer is walking to. */
  tx: number;
  tz: number;
}

export type Solid = (x: number, z: number) => boolean;
interface Point {
  x: number;
  z: number;
}

/** Is this a place a dancer may stand: free ground, not too near the player? */
export function dancerSpotOk(x: number, z: number, head: Point, solid: Solid): boolean {
  return !solid(x, z) && Math.hypot(x - head.x, z - head.z) >= DANCER_SPACE;
}

/**
 * Picks a free spot within `radius` of `center` (tried up to 24 times) and writes it to out.
 * Returns false (out unchanged) if none was found, so the dancer stays where it is.
 */
export function pickDancerSpot(rng: Rng, center: Point, radius: number, head: Point, solid: Solid, out: Point): boolean {
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * radius;
    const x = center.x + Math.cos(a) * r;
    const z = center.z + Math.sin(a) * r;
    if (dancerSpotOk(x, z, head, solid)) {
      out.x = x;
      out.z = z;
      return true;
    }
  }
  return false;
}

/**
 * One step towards the dancer's target at `speed`. A step into something solid, or one that
 * brings the dancer nearer the player inside DANCER_SPACE, is not taken. Returns whether it moved.
 */
export function stepDancer(d: Dancer, dt: number, speed: number, head: Point, solid: Solid): boolean {
  const dx = d.tx - d.x;
  const dz = d.tz - d.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const s = Math.min(len, speed * dt);
  const nx = d.x + (dx / len) * s;
  const nz = d.z + (dz / len) * s;
  const near = Math.hypot(nx - head.x, nz - head.z);
  if (solid(nx, nz) || (near < DANCER_SPACE && near < Math.hypot(d.x - head.x, d.z - head.z))) return false;
  d.x = nx;
  d.z = nz;
  return true;
}

/**
 * A dancer who dropped out walks away from the centre. If the player is in the way, the dancer
 * turns aside (a quarter turn away from the player) for this step instead of passing through.
 * Returns false when it can go no further (something solid), and the caller lets it go.
 */
export function leaveStep(d: Dancer, dt: number, center: Point, head: Point, solid: Solid): boolean {
  const ox = d.x - center.x;
  const oz = d.z - center.z;
  const len = Math.hypot(ox, oz) || 1;
  d.tx = d.x + (ox / len) * 10;
  d.tz = d.z + (oz / len) * 10;
  if (stepDancer(d, dt, LEAVE_SPEED, head, solid)) return true;
  // Turn aside: the perpendicular that points away from the player.
  let px = -oz / len;
  let pz = ox / len;
  if (px * (head.x - d.x) + pz * (head.z - d.z) > 0) {
    px = -px;
    pz = -pz;
  }
  d.tx = d.x + px * 10;
  d.tz = d.z + pz * 10;
  return stepDancer(d, dt, LEAVE_SPEED, head, solid);
}
