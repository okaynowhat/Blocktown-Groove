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

/**
 * A panel's size in the world (metres), grown by the text size (Panel.worldBox). Placement given a
 * Box fits every pose it tries (fitPose) before checking it is clear; given a plain number (half a
 * width) it only does the layout maths, as before 0.9.0's text sizes.
 */
export interface Box {
  readonly w: number;
  readonly h: number;
}
type Size = number | Box;

/**
 * The largest a panel may look, across or up and down (degrees). The wardrobe at its nearest
 * (1.55 m tall at 0.9 m from the eye, 81 degrees) was the largest before text sizes; at 80 it moves
 * back by 2 cm, and a larger text size moves a panel back instead of letting it grow past this.
 */
export const MAX_PANEL_DEG = 80;
/** A panel's top edge is never more than this far above the eye's level (degrees). */
export const MAX_TOP_DEG = 35;
/** A panel's bottom edge is never lower than this above the floor (metres). */
export const FLOOR_CLEAR = 0.3;

const TAN_HALF_MAX = Math.tan(((MAX_PANEL_DEG / 2) * Math.PI) / 180);
const TAN_TOP = Math.tan((MAX_TOP_DEG * Math.PI) / 180);

/**
 * Keeps a panel of this size comfortable where it stands. Its top may be no more than MAX_TOP_DEG
 * above eye level: it is lowered first, as far as the floor allows (its bottom stays at least
 * FLOOR_CLEAR above the floor, the only hard limit, and it is raised to that if needed). Only then,
 * if it is still too tall or looks larger than MAX_PANEL_DEG, it is moved straight away from the
 * eye. Lowering before moving back keeps larger text larger for a short child (review N1). Faces it
 * to the eye. Never moves a panel nearer.
 */
export function fitPose(eye: Eye, out: Pose, box: Box): Pose {
  const dx = out.x - eye.x;
  const dz = out.z - eye.z;
  const d = Math.hypot(dx, dz);
  const lowest = FLOOR_CLEAR + box.h / 2;
  const topAllowed = eye.y + d * TAN_TOP - box.h / 2;
  out.y = Math.max(lowest, Math.min(out.y, topAllowed));
  const need = Math.max(Math.max(box.w, box.h) / 2 / TAN_HALF_MAX, (out.y + box.h / 2 - eye.y) / TAN_TOP);
  if (d < need) {
    const k = d > 1e-6 ? need / d : 0;
    out.x = d > 1e-6 ? eye.x + dx * k : eye.x;
    out.z = d > 1e-6 ? eye.z + dz * k : eye.z - need;
  }
  return face(out, eye);
}

const halfOf = (s: Size): number => (typeof s === 'number' ? s : s.w / 2);

/**
 * What the last placement call found (no allocation): whether the pose it left in `out` passed every
 * check (clear of solids, in plain view, not behind the character it belongs to), and on which side
 * of the character it went (1 or -1 as asked first, 0 between). Placer reads it.
 */
export const fitResult = { ok: true, side: 1 as 1 | -1 | 0 };

/** A character's footprint as the panels see it (metres): a panel never stands behind it. */
export const CHARACTER_RADIUS = 0.35;

/**
 * Whether a panel stands behind a character as seen from the eye: further away than the character,
 * with the character standing in front of the panel's face (her direction within the panel's width
 * from the eye). A panel nearer than the character, or beside her with at most an edge behind her
 * (as when the player stands right next to her), is fine.
 */
export function behindCharacter(eye: Eye, p: Pose, halfWidth: number, at: { x: number; z: number }): boolean {
  const dc = Math.hypot(at.x - eye.x, at.z - eye.z);
  const dp = Math.hypot(p.x - eye.x, p.z - eye.z);
  if (dp <= dc + CHARACTER_RADIUS * 0.5) return false;
  let diff = Math.atan2(at.x - eye.x, at.z - eye.z) - Math.atan2(p.x - eye.x, p.z - eye.z);
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  return Math.abs(diff) < Math.atan2(halfWidth, dp);
}
/** Faces the panel to the eye, first fitting it when its size is known. */
function settle(out: Pose, eye: Eye, s: Size): Pose {
  return typeof s === 'number' ? face(out, eye) : fitPose(eye, out, s);
}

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
export function openSidePose(eye: Eye, at: { x: number; z: number }, side: number, size: Size,
  solid: (x: number, z: number) => boolean, out: Pose, prefer: 1 | -1 = 1): Pose {
  const halfWidth = halfOf(size);
  // Given a Box (the game), a pose must also be in plain view and not behind the character.
  const sized = typeof size !== 'number';
  for (const k of RIGHT_LEFT) {
    const sign = (k * prefer) as 1 | -1;
    settle(nearPose(eye, at, side * sign, out), eye, size);
    if (sideGood(eye, out, halfWidth, solid, sized, at)) {
      fitResult.ok = true;
      fitResult.side = sign;
      return out;
    }
  }
  settle(nearPose(eye, at, 0, out), eye, size);
  fitResult.ok = !sized || sideGood(eye, out, halfWidth, solid, sized, at);
  fitResult.side = 0;
  return out;
}

/** Clear of solids, and (with a Box) in plain view and not behind the character. */
function sideGood(eye: Eye, out: Pose, halfWidth: number, solid: (x: number, z: number) => boolean, sized: boolean, at: { x: number; z: number }): boolean {
  return panelClear(out, halfWidth, solid) && (!sized || (panelSeen(eye, out, halfWidth, solid) && !behindCharacter(eye, out, halfWidth, at)));
}

/**
 * The panel beside a parked car (experimental driving). A car is long, so the panel is not placed
 * by the car's middle (that could be inside it, as nearPose would put it) but about a metre from
 * the eye, a little to the side of the line to the car, turning further round the player until it
 * is clear of `solid` (which must include the cars).
 */
export function carPanelPose(eye: Eye, car: { x: number; z: number }, size: Size,
  solid: (x: number, z: number) => boolean, out: Pose): Pose {
  const halfWidth = halfOf(size);
  const towards = Math.atan2(car.x - eye.x, car.z - eye.z);
  // From straight towards the car, turning further to either side until the panel is clear.
  for (const [dist, turn] of CAR_PANEL_SPOTS) {
    for (const side of RIGHT_LEFT) {
      const a = towards + side * turn;
      out.x = eye.x + Math.sin(a) * dist;
      out.z = eye.z + Math.cos(a) * dist;
      out.y = eye.y - PANEL_DROP;
      settle(out, eye, size);
      if (panelClear(out, halfWidth, solid) && (typeof size === 'number' || panelSeen(eye, out, halfWidth, solid))) {
        fitResult.ok = true;
        return out;
      }
    }
  }
  // Boxed in: straight ahead of the car's direction, as close as is comfortable (not checked: a
  // placement with a Box reports it, and Placer then tries a smaller size).
  out.x = eye.x + Math.sin(towards) * 0.8;
  out.z = eye.z + Math.cos(towards) * 0.8;
  out.y = eye.y - PANEL_DROP;
  settle(out, eye, size);
  fitResult.ok = typeof size === 'number' || (panelClear(out, halfWidth, solid) && panelSeen(eye, out, halfWidth, solid));
  return out;
}

/** Right, then left (kept here so placing the car's panel every frame allocates nothing). */
const RIGHT_LEFT = [1, -1] as const;

/** Where the car's panel may go, in order: (metres from the eye, radians off the line to the car). */
const CAR_PANEL_SPOTS: readonly (readonly [number, number])[] = [
  [1.35, 0.55], [1.2, 0.8], [1.1, 1.1], [1.0, 1.4], [1.0, 1.75], [1.0, 2.1], [1.0, 2.5], [1.0, 2.9],
];

/**
 * The node's panel: NODE_MIN to NODE_MAX from the player, just below eye level, tilted to
 * face the eye. When the player stands close to the machine the panel swings to their right
 * so the machine never blocks the view of it.
 * panelHalfWidth is half the panel's width.
 */
export function nodePose(eye: Eye, node: { x: number; z: number }, size: Size, out: Pose): Pose {
  const panelHalfWidth = halfOf(size);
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
  fitResult.ok = true;
  return settle(out, eye, size);
}

/**
 * A panel placed once in front of the head (a menu, a toast, a caption): `distance` ahead along the
 * head's yaw and `dy` above the eye, fitted to its size (fitPose) and upright.
 */
export function inFrontPose(eye: Eye, headYaw: number, distance: number, dy: number, box: Box, out: Pose): Pose {
  out.x = eye.x - Math.sin(headYaw) * distance;
  out.y = eye.y + dy;
  out.z = eye.z - Math.cos(headYaw) * distance;
  fitPose(eye, out, box);
  out.pitch = 0;
  fitResult.ok = true;
  return out;
}

/** The event board stands this far above eye level, so the floor ring stays in view below it. */
export const BOARD_RISE = 0.15;
/** The board is placed again when it is more than this far (radians) from where the head faces. */
export const BOARD_MAX_ANGLE = (70 * Math.PI) / 180;

/**
 * DJ Zone's countdown board: placed once `dist` metres in front of the head (by its yaw only),
 * upright and a little above eye level, then left where it is, like a menu (C11).
 */
export function boardPose(eye: Eye, headYaw: number, dist: number, out: Pose, box?: Box): Pose {
  out.x = eye.x - Math.sin(headYaw) * dist;
  out.y = eye.y + BOARD_RISE;
  out.z = eye.z - Math.cos(headYaw) * dist;
  settle(out, eye, box ?? 0);
  fitResult.ok = true;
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

/** Points sampled along a sight line, so a thin solid cannot slip between two of them. */
const SIGHT_STEPS = 16;

/** Does the straight line from a to b (on the ground plan) cross anything solid? */
function lineBlocked(ax: number, az: number, bx: number, bz: number, solid: (x: number, z: number) => boolean): boolean {
  for (let i = 1; i <= SIGHT_STEPS; i++) {
    const t = i / SIGHT_STEPS;
    if (solid(ax + (bx - ax) * t, az + (bz - az) * t)) return true;
  }
  return false;
}

/**
 * Whether the whole panel can be seen: its centre and both side edges are on open ground and the
 * lines from the eye to them cross nothing solid. Solids are as tall as the panel, so this also
 * covers its bottom row of buttons, for a child standing or seated.
 */
export function panelSeen(eye: Eye, p: Pose, halfWidth: number, solid: (x: number, z: number) => boolean): boolean {
  const rx = Math.cos(p.yaw);
  const rz = -Math.sin(p.yaw);
  for (const s of SIDES) {
    const x = p.x + rx * halfWidth * s;
    const z = p.z + rz * halfWidth * s;
    if (solid(x, z) || lineBlocked(eye.x, eye.z, x, z, solid)) return false;
  }
  return true;
}
const SIDES = [-1, 0, 1] as const;

/** Distances (metres) and turns (radians, smallest first) tried for a panel beside a prop. */
const PROP_DISTS = [1.4, 1.2, 1.6, 1.8] as const;
// Up to 120 degrees: pressed against a prop, the panel stands beside the player rather than in it.
const PROP_TURNS = [0, 0.26, -0.26, 0.52, -0.52, 0.79, -0.79, 1.05, -1.05, 1.31, -1.31, 1.57, -1.57, 1.83, -1.83, 2.09, -2.09] as const;

/**
 * A place's panel beside a solid prop (the hut, the vault, the board): at a reading distance from
 * the eye, turned from the prop only as far as needed for the whole panel to be in plain view.
 * Like the node's panel, it never stands in or behind the prop. Returns whether a clear pose was
 * found (if none is, the widest turn to the right is used).
 */
export function propPose(eye: Eye, at: { x: number; z: number }, size: Size, solid: (x: number, z: number) => boolean, out: Pose): boolean {
  const halfWidth = halfOf(size);
  const base = Math.atan2(at.x - eye.x, at.z - eye.z);
  for (const turn of PROP_TURNS) {
    for (const dist of PROP_DISTS) {
      const a = base - turn;
      out.x = eye.x + Math.sin(a) * dist;
      out.y = eye.y - PANEL_DROP;
      out.z = eye.z + Math.cos(a) * dist;
      settle(out, eye, size);
      if (panelSeen(eye, out, halfWidth, solid)) return (fitResult.ok = true);
    }
  }
  const a = base - Math.PI / 2;
  out.x = eye.x + Math.sin(a) * PROP_DISTS[0];
  out.y = eye.y - PANEL_DROP;
  out.z = eye.z + Math.cos(a) * PROP_DISTS[0];
  settle(out, eye, size);
  return (fitResult.ok = false);
}

/**
 * A place's panel: beside a keeper on the open side (like the wardrobe) when that is in plain
 * view; otherwise, and always beside a solid prop, turned until it is (propPose).
 */
export function placePose(eye: Eye, at: { x: number; z: number }, size: Size, keeper: boolean, solid: (x: number, z: number) => boolean, out: Pose, prefer: 1 | -1 = 1): Pose {
  if (keeper) {
    openSidePose(eye, at, SHOP_SIDE, size, solid, out, prefer);
    if (panelSeen(eye, out, halfOf(size), solid) && (typeof size === 'number' || fitResult.ok)) {
      fitResult.ok = true;
      return out;
    }
  }
  propPose(eye, at, size, solid, out);
  fitResult.side = 0;
  return out;
}

// ---------- the Block Academy's board and GO table ----------

/** Professor Block's footprint as seen by the board (metres): he stands visibly beside it, never behind or in it. */
export const KEEPER_RADIUS = 0.45;
/** Distances from the eye (metres) the board is tried at, the first preferred. */
export const CLASS_DISTS = [1.75, 1.6, 1.9] as const;
/** The board's centre is this far below the eye, so its bottom row stays clear above the GO table. */
export const CLASS_DROP = 0.1;
/** The board is placed again (a jump, no animation) once the eye has moved this far from where it was placed. */
export const CLASS_MOVE = 0.6;
/** The smallest gap (radians) left between the board's edge and Professor Block, as seen from the eye. */
const CLASS_GAP = 0.06;
const CLASS_TURN_STEP = 0.12;
const CLASS_TURN_MAX = 2.4;

/**
 * The academy board, placed once (not every frame): CLASS_DISTS from the eye, a little below eye
 * level, turned from Professor Block just far enough that he stands beside it in plain sight, and
 * with the whole board in plain view (map solids and Block's footprint both count). Tries his
 * right-hand side first, then the left, turning further step by step. Returns false if no pose was
 * clear; `out` then holds the first one tried.
 */
export function classroomPose(eye: Eye, keeper: { x: number; z: number }, size: Size, solid: (x: number, z: number) => boolean, out: Pose): boolean {
  const halfWidth = halfOf(size);
  const solidOrKeeper = (x: number, z: number) => solid(x, z) || Math.hypot(x - keeper.x, z - keeper.z) < KEEPER_RADIUS;
  const dk = Math.max(0.3, Math.hypot(keeper.x - eye.x, keeper.z - eye.z));
  const base = Math.atan2(keeper.x - eye.x, keeper.z - eye.z);
  const keeperHalf = Math.atan2(KEEPER_RADIUS, dk);
  const at = (turn: number, dist: number) => {
    const a = base + turn;
    out.x = eye.x + Math.sin(a) * dist;
    out.y = eye.y - CLASS_DROP;
    out.z = eye.z + Math.cos(a) * dist;
    settle(out, eye, size);
  };
  for (const dist of CLASS_DISTS) {
    const min = Math.atan2(halfWidth, dist) + keeperHalf + CLASS_GAP;
    for (let turn = min; turn <= CLASS_TURN_MAX; turn += CLASS_TURN_STEP) {
      for (const side of [-1, 1]) {
        at(side * turn, dist);
        if (panelSeen(eye, out, halfWidth, solidOrKeeper)) return (fitResult.ok = true);
      }
    }
  }
  at(-(Math.atan2(halfWidth, CLASS_DISTS[0]) + keeperHalf + CLASS_GAP), CLASS_DISTS[0]);
  return (fitResult.ok = false);
}

/** Whether the board should be placed again: the eye walked or teleported away from where it was placed. */
export function classroomNeedsMove(eye: Eye, placedFrom: { x: number; z: number }): boolean {
  return Math.hypot(eye.x - placedFrom.x, eye.z - placedFrom.z) > CLASS_MOVE;
}

/** Where the GO table goes, from the eye towards the board: ahead, below and to one side (metres). */
export const TABLE_AHEAD = 0.42;
export const TABLE_BELOW = 0.34;
/** Sideways offsets tried, the main hand's side first (multiplied by +1 for the right hand, -1 for the left). */
export const TABLE_SIDES = [0.12, -0.12, 0.26, -0.26] as const;
/** The table top's half size (metres), for keeping it out of walls. */
export const TABLE_HALF = { x: 0.22, z: 0.16 } as const;
/** The plate is never placed within this distance of a hand, so placing it never presses it. */
export const TABLE_HAND_CLEAR = 0.25;
/** The lowest the table top goes (metres above the floor). */
export const TABLE_MIN_Y = 0.6;

export interface TableSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/**
 * The GO table: in front of the eye on the line to the board (by `yaw`, the board's direction),
 * TABLE_BELOW under the eye, on the first side in TABLE_SIDES whose table top is on open ground
 * and whose plate is at least TABLE_HAND_CLEAR from every tracked hand tip. If every open spot is
 * near a hand, the one furthest from the hands is used (the plate is not armed until hands leave
 * it). Returns false when no spot is on open ground: then there is no table, only the board's
 * buttons.
 */
export function tableSpot(eye: Eye, yaw: number, hand: 1 | -1, tips: readonly Eye[], solid: (x: number, z: number) => boolean, out: TableSpot): boolean {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const y = Math.max(TABLE_MIN_Y, eye.y - TABLE_BELOW);
  let best = -1;
  let found = false;
  for (const s of TABLE_SIDES) {
    const side = s * hand;
    // Right of the facing direction (fx, fz) is (-fz, fx), y being up.
    const x = eye.x + fx * TABLE_AHEAD - fz * side;
    const z = eye.z + fz * TABLE_AHEAD + fx * side;
    if (!tableClear(x, z, fx, fz, solid)) continue;
    let near = Infinity;
    for (const t of tips) near = Math.min(near, Math.hypot(t.x - x, t.y - (y + 0.04), t.z - z));
    if (near > best) {
      best = near;
      out.x = x;
      out.y = y;
      out.z = z;
      out.yaw = yaw;
      found = true;
    }
    if (near >= TABLE_HAND_CLEAR) return true;
  }
  return found;
}

function tableClear(x: number, z: number, fx: number, fz: number, solid: (x: number, z: number) => boolean): boolean {
  for (const [a, b] of TABLE_CORNERS) {
    const cx = x - fz * a * TABLE_HALF.x + fx * b * TABLE_HALF.z;
    const cz = z + fx * a * TABLE_HALF.x + fz * b * TABLE_HALF.z;
    if (solid(cx, cz)) return false;
  }
  return true;
}
const TABLE_CORNERS = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

// ---------- one panel's placement over time: its text size, its side, its eye height ----------

/** A placement: given the eye, the panel's size and the side to try first, leaves a pose and fitResult. */
export type PlaceFn = (eye: Eye, box: Box, prefer: 1 | -1, out: Pose) => void;

/** The eye height a panel is fitted from changes only when the eye moves up or down by more than this (metres). */
export const EYE_LATCH = 0.15;
/** Text sizes are stepped down by this when a panel does not fit at the size asked for. */
export const SCALE_STEP = 0.05;
/** A panel held smaller than asked tries the asked size again once the player has moved this far (metres). */
export const RETRY_MOVE = 0.5;

/**
 * One panel's placement, frame after frame (or once). It fits the panel at the text size asked for
 * when that passes every check (clear, in plain view, not behind its character) and its text looks
 * at least as large as at 100 percent from the same eye; otherwise it steps the size down, to 100
 * percent at least, rather than place the panel badly (review N1, N2). Steadiness (N2, N6): the
 * eye height it fits from is latched (EYE_LATCH), the side last used is tried first, and a pose that
 * still passes at the size last used is kept, so the panel does not jump between beside and behind,
 * between sizes, or creep with a crouch.
 */
export class Placer {
  readonly pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  /** The text size it was placed at (1 is 100 percent). */
  scale = 1;
  private side: 1 | -1 = 1;
  private eyeY = Number.NaN;
  private placed = false;
  private wantedAt = 0;
  private fromX = 0;
  private fromZ = 0;
  private readonly eye = { x: 0, y: 0, z: 0 };
  private readonly box = { w: 0, h: 0 };
  private readonly probe: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

  /** Forgets the last placement (a panel placed once, or shown again). */
  reset(): void {
    this.placed = false;
    this.eyeY = Number.NaN;
  }

  place(eye: Eye, base: Box, wanted: number, fn: PlaceFn): Pose {
    if (Number.isNaN(this.eyeY) || Math.abs(eye.y - this.eyeY) > EYE_LATCH) this.eyeY = eye.y;
    const e = this.eye;
    e.x = eye.x;
    e.y = this.eyeY;
    e.z = eye.z;
    const retry = !this.placed || wanted !== this.wantedAt
      || (this.scale < wanted && Math.hypot(eye.x - this.fromX, eye.z - this.fromZ) > RETRY_MOVE);
    if (!retry && this.tryAt(this.scale, base, fn)) return this.pose;
    for (let s = wanted; s > 1 + 1e-9; s = Math.round((s - SCALE_STEP) * 100) / 100) {
      if (this.tryAt(s, base, fn) && this.textHolds(s, base, fn)) return this.commit(s, wanted);
    }
    this.tryAt(1, base, fn);
    return this.commit(1, wanted);
  }

  private commit(s: number, wanted: number): Pose {
    this.scale = s;
    this.placed = true;
    this.wantedAt = wanted;
    this.fromX = this.eye.x;
    this.fromZ = this.eye.z;
    return this.pose;
  }

  private tryAt(s: number, base: Box, fn: PlaceFn): boolean {
    this.box.w = base.w * s;
    this.box.h = base.h * s;
    fn(this.eye, this.box, this.side, this.pose);
    if (fitResult.side !== 0) this.side = fitResult.side;
    return fitResult.ok;
  }

  /** At size s the text looks at least as large as at 100 percent from the same eye (N1). */
  private textHolds(s: number, base: Box, fn: PlaceFn): boolean {
    const side = this.side;
    this.box.w = base.w;
    this.box.h = base.h;
    fn(this.eye, this.box, side, this.probe);
    this.side = side;
    const e = this.eye;
    const d1 = Math.hypot(this.probe.x - e.x, this.probe.y - e.y, this.probe.z - e.z);
    const ds = Math.hypot(this.pose.x - e.x, this.pose.y - e.y, this.pose.z - e.z);
    return (s * d1) / ds >= 1 - 1e-9;
  }
}
