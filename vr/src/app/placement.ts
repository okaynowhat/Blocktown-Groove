/**
 * Where world panels go, as pure maths so comfort rules can be tested. Panels follow where
 * the player stands, never where they look, so they stay still when the head turns.
 */

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis (radians) so the panel faces the player. */
  yaw: number;
  /** Tilt (radians) so the panel faces the eye; negative tips the top away. */
  pitch: number;
}

export interface Eye {
  x: number;
  y: number;
  z: number;
}

/** Comfortable reading distances for panels (metres). */
export const NEAR_MIN = 0.9;
export const NEAR_MAX = 1.8;
export const NODE_MIN = 1.2;
export const NODE_MAX = 1.6;
/** Sideways offsets (metres) of talk panels and the wardrobe, so they do not cover the character. */
export const TALK_SIDE = 0.6;
export const SHOP_SIDE = -0.7;
/** Panels sit a little below eye level. */
export const PANEL_DROP = 0.2;
export const NODE_DROP = 0.1;
/** The node machine as an obstacle for sight lines: half its footprint and its height. */
export const NODE_HALF = 0.55;
export const NODE_TOP = 1.8;

/** Faces a panel at (x, y, z) towards the eye, with a tilt matching the height difference. */
function face(out: Pose, eye: Eye): Pose {
  const dx = eye.x - out.x;
  const dz = eye.z - out.z;
  out.yaw = Math.atan2(dx, dz);
  out.pitch = -Math.atan2(eye.y - out.y, Math.hypot(dx, dz));
  return out;
}

/**
 * A panel on the way to a spot (a character), between NEAR_MIN and NEAR_MAX from the
 * player and offset sideways by `side` metres, a little below eye level.
 */
export function nearPose(eye: Eye, at: { x: number; z: number }, side: number, out: Pose): Pose {
  const dx = eye.x - at.x;
  const dz = eye.z - at.z;
  const d = Math.hypot(dx, dz) || 1;
  const ux = dx / d;
  const uz = dz / d;
  const along = d - Math.min(NEAR_MAX, Math.max(NEAR_MIN, d - 0.8));
  out.x = at.x + ux * along + uz * side;
  out.y = eye.y - PANEL_DROP;
  out.z = at.z + uz * along - ux * side;
  return face(out, eye);
}

/**
 * Whether a panel at this pose is clear of solid things: its two side edges and its centre are
 * tested with `solid(x, z)` (metres). Used to put a panel on the open side of a character.
 */
export function panelClear(p: Pose, halfWidth: number, solid: (x: number, z: number) => boolean): boolean {
  const rx = Math.cos(p.yaw);
  const rz = -Math.sin(p.yaw);
  return !solid(p.x, p.z) && !solid(p.x + rx * halfWidth, p.z + rz * halfWidth) && !solid(p.x - rx * halfWidth, p.z - rz * halfWidth);
}

/**
 * A panel beside a character on the open side: offset by `side`, else by -side, else straight
 * between the player and the character (when something solid is on both sides).
 */
export function openSidePose(eye: Eye, at: { x: number; z: number }, side: number, halfWidth: number,
  solid: (x: number, z: number) => boolean, out: Pose): Pose {
  if (panelClear(nearPose(eye, at, side, out), halfWidth, solid)) return out;
  if (panelClear(nearPose(eye, at, -side, out), halfWidth, solid)) return out;
  return nearPose(eye, at, 0, out);
}

/**
 * The node's panel: NODE_MIN to NODE_MAX from the player, just below eye level, tilted to
 * face the eye. When the player stands close to the machine the panel swings to their right
 * so the machine never blocks the view of it.
 * panelHalfWidth is half the panel's width.
 */
export function nodePose(eye: Eye, node: { x: number; z: number }, panelHalfWidth: number, out: Pose): Pose {
  const dx = node.x - eye.x;
  const dz = node.z - eye.z;
  const d = Math.hypot(dx, dz) || 1;
  const dist = Math.min(NODE_MAX, Math.max(NODE_MIN, d - NODE_HALF - 0.15));
  // In front of the machine already? Then straight ahead; otherwise turn far enough that
  // the panel's near edge clears the machine's far edge as seen from the eye.
  const inFront = dist + 0.05 < d - NODE_HALF;
  const clearDeg = Math.atan2(panelHalfWidth, dist) + Math.atan2(NODE_HALF * 1.42, Math.max(0.3, d - NODE_HALF)) + 0.05;
  const turn = inFront ? 0 : clearDeg;
  const base = Math.atan2(dx, dz);
  const a = base - turn;
  out.x = eye.x + Math.sin(a) * dist;
  out.y = eye.y - NODE_DROP;
  out.z = eye.z + Math.cos(a) * dist;
  return face(out, eye);
}

/** The event board stands this far above eye level, so the floor ring stays in view below it. */
export const BOARD_RISE = 0.15;
/** The board is placed again when it is more than this far (radians) from where the head faces. */
export const BOARD_MAX_ANGLE = (70 * Math.PI) / 180;

/**
 * DJ Zone's countdown board: placed once `dist` metres in front of the head (by its yaw only),
 * upright and a little above eye level, then left where it is, like a menu (C11).
 */
export function boardPose(eye: Eye, headYaw: number, dist: number, out: Pose): Pose {
  out.x = eye.x - Math.sin(headYaw) * dist;
  out.y = eye.y + BOARD_RISE;
  out.z = eye.z - Math.cos(headYaw) * dist;
  face(out, eye);
  out.pitch = 0;
  return out;
}

/**
 * Whether the board should be placed again: the player has turned well away from it, or walked
 * or teleported so that it is too near or too far to read. It then jumps (no animation).
 */
export function boardNeedsMove(eye: Eye, headYaw: number, board: { x: number; z: number }, dist: number): boolean {
  const dx = board.x - eye.x;
  const dz = board.z - eye.z;
  const d = Math.hypot(dx, dz);
  if (d < dist * 0.6 || d > dist * 1.6) return true;
  const toBoard = Math.atan2(-dx, -dz);
  let off = toBoard - headYaw;
  off = Math.atan2(Math.sin(off), Math.cos(off));
  return Math.abs(off) > BOARD_MAX_ANGLE;
}
