import { isWalkableTile, tileAt, worldToTile } from './map';
import { obstacleAt, type Layout } from './layout';

/** Answers "is the ground at this point blocked?" for a point in metres. */
export type BlockedFn = (x: number, z: number) => boolean;

/** Static blockers: water, buildings, plants and props. */
export function staticBlocked(layout: Layout, x: number, z: number): boolean {
  const tx = worldToTile(x);
  const ty = worldToTile(z);
  return !isWalkableTile(tileAt(layout.map, tx, ty)) || obstacleAt(layout, tx, ty) > 0;
}

/** True when a square of half-size r centred at (x, z) touches anything blocked. */
export function boxBlocked(blocked: BlockedFn, x: number, z: number, r: number): boolean {
  return blocked(x - r, z - r) || blocked(x + r, z - r) || blocked(x - r, z + r) || blocked(x + r, z + r);
}

const MAX_STEP = 0.2;

/** How many of the body's four corners and centre are blocked (0 means free). */
export function penetration(blocked: BlockedFn, x: number, z: number, r: number): number {
  return (blocked(x, z) ? 1 : 0) + (blocked(x - r, z - r) ? 1 : 0) + (blocked(x + r, z - r) ? 1 : 0)
    + (blocked(x - r, z + r) ? 1 : 0) + (blocked(x + r, z + r) ? 1 : 0);
}

/**
 * Moves a body by (dx, dz) and slides along walls, one axis at a time, as the 2D game does.
 * Long moves are split into short steps so thin obstacles cannot be skipped. A body that is
 * already inside something (a VR player can walk there in their room) may still move in
 * any direction that does not take it deeper, so it can always get out.
 */
export function moveWithCollision(pos: { x: number; z: number }, dx: number, dz: number, r: number, blocked: BlockedFn): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / MAX_STEP));
  const sx = dx / steps;
  const sz = dz / steps;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0 && canStep(blocked, pos.x, pos.z, pos.x + sx, pos.z, r)) pos.x += sx;
    if (sz !== 0 && canStep(blocked, pos.x, pos.z, pos.x, pos.z + sz, r)) pos.z += sz;
  }
}

function canStep(blocked: BlockedFn, x0: number, z0: number, x1: number, z1: number, r: number): boolean {
  if (!boxBlocked(blocked, x1, z1, r)) return true;
  const now = penetration(blocked, x0, z0, r);
  return now > 0 && penetration(blocked, x1, z1, r) <= now;
}

/**
 * The nearest point to (x, z) where a body of half-size r fits, searched on a 0.25 m grid
 * in growing rings out to maxRadius. Returns null if there is none.
 */
export function nearestFree(blocked: BlockedFn, x: number, z: number, r: number, maxRadius = 12): { x: number; z: number } | null {
  if (!boxBlocked(blocked, x, z, r)) return { x, z };
  const step = 0.25;
  for (let ring = 1; ring * step <= maxRadius; ring++) {
    let best: { x: number; z: number } | null = null;
    let bestD = Infinity;
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const px = x + i * step;
        const pz = z + j * step;
        const d = i * i + j * j;
        if (d < bestD && !boxBlocked(blocked, px, pz, r)) {
          best = { x: px, z: pz };
          bestD = d;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** How far (metres, up to `max`) one can walk from (x, z) along a yaw before something blocks the way. */
export function clearLine(blocked: BlockedFn, x: number, z: number, yaw: number, max = 20): number {
  let len = 0;
  while (len < max && !blocked(x - Math.sin(yaw) * (len + 0.5), z - Math.cos(yaw) * (len + 0.5))) len += 0.5;
  return len;
}

/** Of the eight compass directions, the one with the longest clear way from (x, z) (the first, on a tie). */
export function clearestYaw(blocked: BlockedFn, x: number, z: number): number {
  let best = 0;
  let bestLen = -1;
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI) / 4;
    const len = clearLine(blocked, x, z, yaw);
    if (len > bestLen) {
      bestLen = len;
      best = yaw;
    }
  }
  return best;
}
