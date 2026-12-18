/**
 * Where the dance pads go, as plain numbers so comfort and reach can be unit tested.
 * Battle-local space: the player's eye is at (0, 0, 0) looking down -Z; y is up.
 */

export interface PadSpec {
  /** Pad centres relative to the eye (metres), lanes left, down, up, right. */
  pads: readonly (readonly [number, number, number])[];
  padSize: number;
}

/**
 * VR: a shallow arc about 33 to 35 degrees below eye level. The inner pads sit straight ahead
 * of each shoulder, the outer ones a little out and closer, so a child's arm reaches them
 * seated or standing (the pads follow the head height measured when the battle starts).
 */
export const VR_PADS: PadSpec = {
  pads: [[-0.4, -0.33, -0.3], [-0.15, -0.33, -0.45], [0.15, -0.33, -0.45], [0.4, -0.33, -0.3]],
  padSize: 0.17,
};

/** Desktop: further out so all four are in view with the arrows. */
export const DESKTOP_PADS: PadSpec = {
  pads: [[-0.51, -0.42, -1.6], [-0.17, -0.42, -1.6], [0.17, -0.42, -1.6], [0.51, -0.42, -1.6]],
  padSize: 0.24,
};

/** A touch counts when the controller tip comes this close to a pad centre... */
export const TOUCH_RADIUS = 0.12;
/** ...and the same pad can be touched again once the tip has moved this far away. */
export const TOUCH_RELEASE = 0.16;
/** The tip is this far in front of the grip (where the hand holds the controller). */
export const TIP_OFFSET = 0.06;

/** A small player for reach checks: about 140 cm tall (eye 1.30 m, shoulder 1.15 m). */
export const CHILD = { eyeToShoulderDrop: 0.15, shoulderHalfWidth: 0.15, arm: 0.5 } as const;

/** Angle below the horizon, in degrees, from the eye to a pad centre. */
export function lookDownDeg(p: readonly [number, number, number]): number {
  return (Math.atan2(-p[1], Math.hypot(p[0], p[2])) * 180) / Math.PI;
}

/** How far the grip must travel from the same-side shoulder for the tip to reach a pad centre. */
export function gripReach(p: readonly [number, number, number]): number {
  const sx = Math.sign(p[0]) * CHILD.shoulderHalfWidth;
  return Math.hypot(p[0] - sx, p[1] + CHILD.eyeToShoulderDrop, p[2]) - TIP_OFFSET;
}

/**
 * Seated play (0.9.0): a seated child of about 140 cm has the eye about 1.0 m above the floor (the
 * academy's reach tests use the same), the shoulder CHILD.eyeToShoulderDrop below it, and can reach
 * down beside the chair to about FLOOR_REACH. The game lifts a seated player by the seated-lift
 * setting, so a thing at height h in the game is at h - lift in the room.
 */
export const SEATED_CHILD_EYE = 1.0;
export const FLOOR_REACH = 0.3;

/**
 * Can a seated child with this lift touch a thing at game height `h`, counted as touched within
 * `touch` metres of it, by moving up close (the player may teleport right beside it)?
 */
export function seatedReachable(h: number, touch: number, lift: number): boolean {
  const real = h - lift;
  const shoulder = SEATED_CHILD_EYE - CHILD.eyeToShoulderDrop;
  const top = shoulder + CHILD.arm + TIP_OFFSET + touch;
  return real + touch >= FLOOR_REACH && real - touch <= top;
}
