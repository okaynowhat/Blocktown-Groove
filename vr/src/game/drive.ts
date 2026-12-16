/**
 * Driving (experimental, off unless the player switches it on): the parked cars of the 2D game
 * (DIST[i].cars, play.html lines 256 to 310 and loadDistrict at line 436) and a car motion model
 * made for comfort in VR. Pure logic: no renderer, tested in test/unit/drive.test.ts.
 *
 * The 2D car is quick and free: up to 340 px/s (21 m/s), 620 px/s² of push, friction 0.25 per
 * second, and it turns at once to wherever the keys point. In a headset that would be the classic
 * cause of motion sickness, so VR keeps the cars and where they stand but drives them its own way:
 *  - slow: at most CAR.maxSpeed forward and CAR.reverseSpeed backwards;
 *  - short ramps: speed reaches what the stick asks within CAR.ramp seconds, and letting go stops
 *    the car just as quickly, so there are no long stretches of speeding up or slowing down (the
 *    part of moving that the body feels most);
 *  - no sliding into things: the car looks ahead and slows so that it stops CAR.gap short of
 *    anything in its way, never faster than CAR.brake, never bouncing;
 *  - turning in steps only (the player's 30 or 45 degree setting, as C6 on foot), and only at
 *    CAR.snapMaxSpeed or slower, so the world never swings smoothly round the player;
 *  - yaw only: the car has no roll, no pitch and no bob (C7).
 */

/**
 * Driving inside a headset (0.6.0: locked). While false, a car never moves in an XR session and
 * nothing seats the player; parked cars are scenery there, and driving is for a computer screen
 * only. Set true only after the observed headset test in docs/TESTING.md (an emulator cannot tell
 * whether the sit gate holds against a real person).
 */
export const VR_DRIVING = false;

export const CAR = {
  /** The 2D car is 44 by 24 pixels (2.75 by 1.5 m); VR's is a little shorter so it fits the lanes. */
  length: 2.6,
  width: 1.5,
  /** m/s: 1.5 times the smooth walking limit (C4), a seventh of the 2D car. */
  maxSpeed: 3,
  reverseSpeed: 1,
  /** Seconds to go from standing to full speed, and from full speed to standing. */
  ramp: 0.4,
  /** m/s²: speeding up, letting go of the stick, pulling it the other way: all maxSpeed / ramp. */
  accel: 7.5,
  coast: 7.5,
  brake: 7.5,
  /** m/s²: the deceleration the look-ahead plans with, below `brake` so a plan can always be kept. */
  plan: 6,
  /** How far short of anything in its way the car stops (metres). */
  gap: 0.3,
  /** Turning steps are allowed at this speed or slower (m/s), the smooth walking limit (C4). */
  snapMaxSpeed: 2,
  /** A stick or key below this does nothing (as walking's dead zone). */
  deadZone: 0.15,
  /** A parked car offers a ride within this distance (2D nearCar: 46 px). */
  enterRange: 46 / 16,
  /** Longer frames are stepped as this long, so a stall never makes a jump. */
  maxDt: 0.1,
} as const;

/** How far ahead the car ever needs to look: its stopping distance from full speed, and a margin. */
export const LOOK_AHEAD = (CAR.maxSpeed * CAR.maxSpeed) / (2 * CAR.plan) + CAR.gap + 0.5;

const PROBE_STEP = 0.05;
/** Across the car's front: these fractions of its width are checked. */
const ACROSS = [-0.5, -0.375, -0.25, -0.125, 0, 0.125, 0.25, 0.375, 0.5] as const;

/** A car: where its middle is (metres), which way it faces (yaw, 0 looks towards -Z) and its speed (m/s, negative backwards). */
export interface CarState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

/** Is this point (metres) blocked for a car? Buildings, plants, props, blocks, characters and other cars. */
export type CarBlocked = (x: number, z: number) => boolean;

/** A parked car's place at the start of a session: tile centre and the 2D facing rule. */
export function parkedCar(tx: number, ty: number): CarState {
  // 2D: cars on the north-south roads (x % 10 of 4 or 5, away from crossings) face south, the rest east.
  const southward = (tx % 10 === 4 || tx % 10 === 5) && !(ty % 9 === 4 || ty % 9 === 5);
  return { x: tx * 2 + 1, z: ty * 2 + 1, yaw: southward ? Math.PI : -Math.PI / 2, speed: 0 };
}

/** Is the point inside the car's outline (with an extra margin, metres)? */
export function insideCar(c: CarState, x: number, z: number, margin = 0): boolean {
  const dx = x - c.x;
  const dz = z - c.z;
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  // Into the car's own axes: across (to its right) and along (backwards positive).
  const across = dx * k - dz * s;
  const along = dx * s + dz * k;
  return Math.abs(across) <= CAR.width / 2 + margin && Math.abs(along) <= CAR.length / 2 + margin;
}

/** Does the car's outline, at its pose, touch anything blocked? Checked on a 0.25 m grid and its edges. */
export function carOverlaps(c: CarState, blocked: CarBlocked): boolean {
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  for (let a = -CAR.width / 2; a <= CAR.width / 2 + 1e-9; a += CAR.width / 6) {
    for (let l = -CAR.length / 2; l <= CAR.length / 2 + 1e-9; l += CAR.length / 10) {
      if (blocked(c.x + a * k + l * s, c.z - a * s + l * k)) return true;
    }
  }
  return false;
}

/** How far the car can move along its facing (dir 1) or backwards (dir -1) before its end meets something, up to `max`. */
export function clearance(c: CarState, dir: 1 | -1, blocked: CarBlocked, max = LOOK_AHEAD): number {
  for (let d = 0; d <= max; d += PROBE_STEP) {
    if (!endHits(c, dir, d, blocked)) continue;
    if (d === 0) return 0;
    // Narrow the last step down to a fifth of a millimetre, so the distance shrinks smoothly as the car nears.
    let lo = d - PROBE_STEP;
    let hi = d;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      if (endHits(c, dir, mid, blocked)) hi = mid;
      else lo = mid;
    }
    return lo;
  }
  return max;
}

/** Would the car's front (dir 1) or back (dir -1), moved d metres that way, touch anything? */
function endHits(c: CarState, dir: 1 | -1, d: number, blocked: CarBlocked): boolean {
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  const reach = (CAR.length / 2 + d) * dir;
  for (const f of ACROSS) {
    const a = f * CAR.width;
    if (blocked(c.x - s * reach + a * k, c.z - k * reach - a * s)) return true;
  }
  return false;
}

/** The fastest the car may go with `free` metres clear ahead, to stop CAR.gap short at the planned rate. */
export function speedCap(free: number, t = 0): number {
  // With a frame of t seconds the car first moves v * t, and must still be able to stop after it:
  // v * v <= 2 * plan * (room - v * t). So the stop is spread over the frames and never cut short.
  const room = Math.max(0, free - CAR.gap);
  const pt = CAR.plan * t;
  return Math.sqrt(pt * pt + 2 * CAR.plan * room) - pt;
}

/** The speed the stick asks for: forward up to maxSpeed, backwards up to reverseSpeed, nothing in the dead zone. */
export function wantedSpeed(throttle: number): number {
  const t = Math.max(-1, Math.min(1, throttle));
  if (Math.abs(t) < CAR.deadZone) return 0;
  return t > 0 ? t * CAR.maxSpeed : t * CAR.reverseSpeed;
}

/**
 * Moves `v` towards `target` by at most the allowed change for this frame. Going the other way
 * first stops the car: a change of direction never happens within one frame.
 */
function approachSpeed(v: number, target: number, letGo: boolean, dt: number): number {
  const speedingUp = Math.abs(target) > Math.abs(v) && (v === 0 || Math.sign(target) === Math.sign(v));
  const rate = speedingUp ? CAR.accel : letGo ? CAR.coast : CAR.brake;
  const step = rate * dt;
  const next = Math.abs(target - v) <= step ? target : v + Math.sign(target - v) * step;
  return v !== 0 && Math.sign(next) === -Math.sign(v) ? 0 : next;
}

/**
 * One frame of driving. `throttle` is the stick (or W and S) from -1 to 1. Speed follows it at the
 * capped rates, then the look-ahead slows the car (never faster than CAR.brake) so it stops short
 * of anything in its way; the car moves along its facing only. Returns how far it moved (metres).
 */
export function stepCar(c: CarState, throttle: number, dt: number, blocked: CarBlocked, known?: number): number {
  const t = Math.min(Math.max(dt, 0), CAR.maxDt);
  if (t === 0) return 0;
  const target = wantedSpeed(throttle);
  let v = approachSpeed(c.speed, target, target === 0, t);
  if (v !== 0) {
    // The way the car goes this frame is travelDir's (a change of direction always stops first),
    // so a clearance worked out for it beforehand can be passed in as `known`.
    const free = known ?? clearance(c, v > 0 ? 1 : -1, blocked);
    const cap = speedCap(free, t);
    // Slowing for something ahead is eased like braking; the plan uses less than CAR.brake, so
    // this keeps the car within the cap unless something appeared right in front of it.
    if (Math.abs(v) > cap) v = Math.sign(v) * Math.min(Math.abs(v), Math.max(cap, Math.abs(c.speed) - CAR.brake * t));
    c.speed = v;
    // Never past the gap, whatever the frame time.
    const move = Math.min(Math.abs(v) * t, Math.max(0, free - CAR.gap));
    const dir = Math.sign(v);
    c.x -= Math.sin(c.yaw) * move * dir;
    c.z -= Math.cos(c.yaw) * move * dir;
    return move;
  }
  c.speed = 0;
  return 0;
}

/** How close rolling on in a fade may bring the car to something (metres). */
export const ROLL_GAP = 0.02;

/**
 * One frame of rolling on at the same speed while the view fades to black (a stop the player did
 * not ease into: the menu, getting out, something appearing in front). Only a hair short of
 * anything does it stop, using the gap the car normally keeps. Returns how far it moved.
 */
export function rollOn(c: CarState, dt: number, blocked: CarBlocked, known?: number): number {
  const t = Math.min(Math.max(dt, 0), CAR.maxDt);
  if (c.speed === 0 || t === 0) return 0;
  const dir = c.speed > 0 ? 1 : -1;
  const move = Math.min(Math.abs(c.speed) * t, Math.max(0, (known ?? clearance(c, dir, blocked)) - ROLL_GAP));
  c.x -= Math.sin(c.yaw) * move * dir;
  c.z -= Math.cos(c.yaw) * move * dir;
  return move;
}

/** Can the car still ease to a stop for what is ahead, at the braking it is allowed? */
export function canEaseOff(c: CarState, dt: number, blocked: CarBlocked, known?: number): boolean {
  if (c.speed === 0) return true;
  const t = Math.min(Math.max(dt, 0), CAR.maxDt);
  return Math.abs(c.speed) - CAR.brake * t <= speedCap(known ?? clearance(c, c.speed > 0 ? 1 : -1, blocked), t) + 1e-9;
}

/** Which way the car goes this frame for this stick: its current way, or the stick's from a standstill (0: not at all). */
export function travelDir(c: CarState, throttle: number): -1 | 0 | 1 {
  const v = c.speed !== 0 ? c.speed : wantedSpeed(throttle);
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

export type TurnResult = 'turned' | 'tooFast' | 'noRoom';

/**
 * A turning step (the player's 30 or 45 degrees). Only at CAR.snapMaxSpeed or slower, only if the
 * car fits at the new facing, and only if it could still stop in time in the new direction.
 */
export function turnCar(c: CarState, angle: number, blocked: CarBlocked): TurnResult {
  if (Math.abs(c.speed) > CAR.snapMaxSpeed) return 'tooFast';
  const turned: CarState = { x: c.x, z: c.z, yaw: c.yaw + angle, speed: c.speed };
  if (carOverlaps(turned, blocked)) return 'noRoom';
  if (c.speed !== 0 && speedCap(clearance(turned, c.speed > 0 ? 1 : -1, blocked)) < Math.abs(c.speed)) return 'noRoom';
  c.yaw = turned.yaw;
  return 'turned';
}

/**
 * Where the player stands after getting out: beside the driver's door first, then the other side,
 * behind, in front, and a little farther out, in the car's own axes (2D exitCar tries fixed offsets
 * of 30 and 44 px in the map's axes; VR's cars can face any of the turning steps). The spot must
 * be clear for a body (`clearOf` metres round it) and outside the car.
 */
export function exitSpot(c: CarState, blocked: CarBlocked, clearOf = 9 / 16): { x: number; z: number } | null {
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  const side = CAR.width / 2 + clearOf + 0.15;
  const end = CAR.length / 2 + clearOf + 0.15;
  const tries: readonly (readonly [number, number])[] = [[-side, 0], [side, 0], [0, end], [0, -end], [-side - 0.8, 0], [side + 0.8, 0], [0, end + 0.8], [0, -end - 0.8]];
  for (const [a, l] of tries) {
    const x = c.x + a * k + l * s;
    const z = c.z - a * s + l * k;
    if (insideCar(c, x, z, clearOf)) continue;
    if (squareClear(blocked, x, z, clearOf)) return { x, z };
  }
  return null;
}

/** Is the whole square of half-size r round (x, z) free? Sampled every quarter metre or closer, edges included. */
export function squareClear(blocked: CarBlocked, x: number, z: number, r: number): boolean {
  const n = Math.max(2, Math.ceil((2 * r) / 0.25));
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      if (blocked(x - r + (2 * r * i) / n, z - r + (2 * r * j) / n)) return false;
    }
  }
  return true;
}

/**
 * May a car stand here for good? Not over a tile kept clear (a spawn, the ferry landing, the node,
 * someone's or a place's tile) and not within `personRoom` metres of anyone, so it never walls in a
 * character, a battle's approach or a landing. Checked on the car's outline grown by half a metre.
 */
export function parkingAllowed(c: CarState, kept: readonly { x: number; y: number }[], people: readonly { x: number; z: number }[], personRoom = 3): boolean {
  for (const t of kept) {
    if (insideCar(c, t.x * 2 + 1, t.y * 2 + 1, 1.5)) return false;
  }
  for (const p of people) {
    if (insideCar(c, p.x, p.z, personRoom)) return false;
  }
  return true;
}
