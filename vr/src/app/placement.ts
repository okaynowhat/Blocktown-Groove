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
