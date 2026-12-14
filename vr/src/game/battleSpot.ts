import type { BlockedFn } from '../world/walk';
import { boxBlocked } from '../world/walk';

/** The longest and shortest arrow tracks a battle uses (metres). */
export const TRACK_MAX = 4;
export const TRACK_MIN = 2;
/** The rival stands this far beyond the end of the track. */
export const RIVAL_GAP = 0.7;
/** Half the width of the battle area: the outer pads and lanes, with a margin. */
const HALF_WIDTH = 0.6;
const BODY = 0.3;
const STEP = 0.25;
/** Directions tried, in order: straight ahead first, then turning further each way. */
const TURNS_DEG = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

export interface BattleSpot {
  yaw: number;
  track: number;
}

/**
 * Picks a direction for the battle with room for the pads, the lanes and the rival, so
 * nothing ends up inside a wall. padDepth is how far ahead of the player the pads are.
 * Prefers the direction the player faces; turns only if that is too cramped. Returns null
 * when there is no room anywhere (the player must step somewhere more open).
 */
export function findBattleSpot(blocked: BlockedFn, x: number, z: number, yaw: number, padDepth: number): BattleSpot | null {
  let best: BattleSpot | null = null;
  for (const deg of TURNS_DEG) {
    const y = yaw + (deg * Math.PI) / 180;
    const clear = clearAhead(blocked, x, z, y, padDepth + TRACK_MAX + RIVAL_GAP + BODY);
    const track = Math.min(TRACK_MAX, clear - padDepth - RIVAL_GAP - BODY);
    if (track >= TRACK_MAX - 1) return { yaw: y, track };
    if (track >= TRACK_MIN && (!best || track > best.track)) best = { yaw: y, track };
  }
  return best;
}

/** How far a strip HALF_WIDTH wide is free of obstacles in direction yaw, up to max. */
export function clearAhead(blocked: BlockedFn, x: number, z: number, yaw: number, max: number): number {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  for (let d = STEP; d <= max; d += STEP) {
    for (const side of [-HALF_WIDTH, 0, HALF_WIDTH]) {
      if (boxBlocked(blocked, x + fx * d + rx * side, z + fz * d + rz * side, BODY / 2)) return d - STEP;
    }
  }
  return max;
}
