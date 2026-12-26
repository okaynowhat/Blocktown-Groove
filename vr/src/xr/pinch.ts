/**
 * Hand tracking (0.9.0, experimental): the pinch and the palm, as plain logic so they can be tested
 * with recorded joint data. Nothing here reads the headset.
 */

/** A pinch closes when the thumb and index tips are nearer than this (metres)... */
export const PINCH_ON = 0.02;
/** ...and opens again only when they are farther than this: the gap between stops it chattering. */
export const PINCH_OFF = 0.04;
/** A pinch must be closed this long before it counts (seconds), so a tip passing by does not press. */
export const PINCH_HOLD = 0.05;

export interface PinchState {
  /** The pinch is held now. */
  down: boolean;
  /** It began this update. */
  pressed: boolean;
  /** It ended this update by opening the fingers (a real release). */
  released: boolean;
  /** It ended this update because the hand was lost: whatever it was doing is called off, never done. */
  cancelled: boolean;
}

/**
 * One hand's pinch, with hysteresis (closes under PINCH_ON after PINCH_HOLD, opens over PINCH_OFF)
 * and a safe end when tracking is lost: a pinch that was held is cancelled, not released. A hand
 * that is seen again (or for the first time) must open its fingers beyond PINCH_OFF before a pinch
 * can count, so fingers still closed from before never press a second time.
 */
export class PinchMachine {
  readonly state: PinchState = { down: false, pressed: false, released: false, cancelled: false };
  private closedFor = 0;
  /** The fingers have been seen open (beyond PINCH_OFF) since the hand was found. */
  private armed = false;

  /** The tip distance this frame (metres), or null when the hand or a tip is not tracked. */
  update(distance: number | null, dt: number): PinchState {
    const s = this.state;
    s.pressed = false;
    s.released = false;
    s.cancelled = false;
    if (distance === null || !Number.isFinite(distance)) {
      if (s.down) s.cancelled = true;
      s.down = false;
      this.closedFor = 0;
      this.armed = false;
      return s;
    }
    if (!this.armed) {
      if (distance > PINCH_OFF) this.armed = true;
      return s;
    }
    if (!s.down) {
      this.closedFor = distance < PINCH_ON ? this.closedFor + dt : 0;
      if (this.closedFor >= PINCH_HOLD) {
        s.down = true;
        s.pressed = true;
      }
    } else if (distance > PINCH_OFF) {
      s.down = false;
      s.released = true;
      this.closedFor = 0;
    }
    return s;
  }

  /** Forgets everything (a hand that went away): nothing held, nothing just happened, open fingers needed first. */
  reset(): void {
    const s = this.state;
    s.down = false;
    s.pressed = false;
    s.released = false;
    s.cancelled = false;
    this.closedFor = 0;
    this.armed = false;
  }
}

/**
 * Is the palm turned towards the eye? `palm` is the direction out of the palm (the wrist's -Y in
 * WebXR), `toEye` the direction from the wrist to the eye; both need not be unit length.
 */
export function palmTowardsEye(palm: { x: number; y: number; z: number }, toEye: { x: number; y: number; z: number }): boolean {
  const lp = Math.hypot(palm.x, palm.y, palm.z);
  const le = Math.hypot(toEye.x, toEye.y, toEye.z);
  if (lp < 1e-6 || le < 1e-6) return false;
  return (palm.x * toEye.x + palm.y * toEye.y + palm.z * toEye.z) / (lp * le) > PALM_COS;
}

/** The palm counts as turned to the eye within about 50 degrees. */
export const PALM_COS = 0.64;

/** The palm must be held up this long (seconds) to call the menu in a battle. */
export const PALM_HOLD_S = 1.0;
/** ...with the wrist moving slower than this (metres a second)... */
export const PALM_STILL = 0.15;
/** ...and no lower than this below the eye (metres): a hand down at the pads never counts. */
export const PALM_HOLD_BELOW_EYE = 0.4;

/**
 * One-handed play with only the main hand tracked has no wrist panel and no button in a battle: a
 * palm turned to the face and held still for PALM_HOLD_S, near eye height, opens the menu (which
 * pauses the battle). Dancing never does it: touching the pads keeps the hand low and moving, and
 * the palm faces the pads. It fires once, then the palm must turn away before it can fire again.
 */
export class PalmHold {
  private held = 0;
  private fired = false;
  private hasLast = false;
  private lx = 0;
  private ly = 0;
  private lz = 0;

  /** One frame: the palm faces the eye, where the wrist is (null when not tracked), the eye's height. Returns true on the frame it fires. */
  update(palmUp: boolean, wrist: { x: number; y: number; z: number } | null, eyeY: number, dt: number): boolean {
    if (!wrist || !palmUp) {
      this.held = 0;
      this.fired = false;
      this.hasLast = false;
      return false;
    }
    // Require consecutive observations. A suspended frame cannot complete a hold.
    const continuous = this.hasLast && dt >= 0 && dt < PALM_HOLD_S / 2;
    const speed = continuous && dt > 0 ? Math.hypot(wrist.x - this.lx, wrist.y - this.ly, wrist.z - this.lz) / dt : 0;
    this.lx = wrist.x;
    this.ly = wrist.y;
    this.lz = wrist.z;
    this.hasLast = true;
    if (!continuous || speed > PALM_STILL || wrist.y < eyeY - PALM_HOLD_BELOW_EYE) {
      this.held = 0;
      return false;
    }
    this.held += dt;
    if (this.fired || this.held < PALM_HOLD_S) return false;
    this.fired = true;
    return true;
  }

  reset(): void {
    this.held = 0;
    this.fired = false;
    this.hasLast = false;
  }
}
