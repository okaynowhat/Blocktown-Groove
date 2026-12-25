/**
 * Driving (experimental, 0.6.0): the cars of the 2D game, and the VR motion model's limits. The
 * limits must hold for any stick input and any frame time: speed, speeding up, slowing down, turning
 * only in steps, never into anything, and no motion without input.
 */
import { describe, expect, it, vi } from 'vitest';
import { DesktopControls } from '../../src/desktop/controls';
import {
  CAR, LOOK_AHEAD, ROLL_GAP, canEaseOff, carOverlaps, rollOn, clearance, exitSpot, insideCar, parkedCar, parkingAllowed, speedCap, squareClear, stepCar, turnCar,
  wantedSpeed, type CarBlocked, type CarState,
} from '../../src/game/drive';
import { DISTRICTS } from '../../src/game/districts';
import { makeRng } from '../../src/core/rng';
import { CAR_COLORS } from '../../src/app/carsFeature';
import { ModeMachine } from '../../src/app/modes';
import { Player } from '../../src/app/player';
import { DASH_AT } from '../../src/app/carsFeature';
import { RISE as STAND_RISE } from '../../src/game/seatWatch';
import { carPanelPose, panelClear } from '../../src/app/placement';
import { cockpitGeometry } from '../../src/world/carMesh';
import { PANEL_SIZES } from '../../src/ui/panelSizes';
import { Vector3 } from 'three';
import { defaultSettings, newProfile, validateSave } from '../../src/save/schema';
import { staticFn, districtLayout } from './world';
import { NODE_HOME } from '../../src/world/layout';
import { fixture } from './parity';

const EPS = 1e-9;
const open: CarBlocked = () => false;
/** A wall across the street at z = wallZ (everything beyond it is blocked). */
const wallAt = (wallZ: number): CarBlocked => (_x, z) => z <= wallZ;

describe('the cars are the 2D cars', () => {
  it('stand where DIST[i].cars puts them, in each district', () => {
    expect(DISTRICTS.map((d) => d.cars.map((c) => [...c]))).toEqual(fixture.districts.map((d) => d.cars));
  });

  it('face as the 2D rule says (north-south roads face south, the rest east), in the 2D colours', () => {
    expect(fixture.cars.angleRule).toBe(true);
    expect([...CAR_COLORS]).toEqual(fixture.cars.colors);
    // Tile 24,13: x % 10 is 4 but y % 9 is 4 (a crossing), so east; 35,18 is on a north-south road.
    expect(parkedCar(24, 13).yaw).toBeCloseTo(-Math.PI / 2);
    expect(parkedCar(35, 18).yaw).toBe(Math.PI);
    expect(parkedCar(28, 22).yaw).toBeCloseTo(-Math.PI / 2);
    const c = parkedCar(28, 22);
    expect([c.x, c.z, c.speed]).toEqual([57, 45, 0]);
  });

  it('are offered within the 2D distance, and the VR car is about the 2D car\'s size', () => {
    expect(CAR.enterRange).toBeCloseTo(fixture.cars.near / 16);
    expect(CAR.width).toBeCloseTo(24 / 16);
    expect(Math.abs(CAR.length - 44 / 16)).toBeLessThan(0.2);
  });

  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: every parked car stands clear of buildings, plants and water', (_id, d) => {
    const blocked = staticFn(districtLayout(d));
    for (const [x, y] of d.cars) expect(carOverlaps(parkedCar(x, y), blocked), `${d.id} ${x},${y}`).toBe(false);
  });

  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: no parked car stands on a tile kept clear (spawn, ferry landing, characters, places, the node\'s first place)', (_id, d) => {
    const l = districtLayout(d);
    const kept = [...l.reserved, ...(d.index === 0 ? [{ x: NODE_HOME.x, y: NODE_HOME.y }] : [])];
    for (const [x, y] of d.cars) {
      const c = parkedCar(x, y);
      for (const r of kept) expect(insideCar(c, r.x * 2 + 1, r.y * 2 + 1, 0.5), `${d.id} car ${x},${y} on ${r.x},${r.y}`).toBe(false);
    }
  });

  it('is much slower than the 2D car (21 m/s), with short ramps instead of long ones', () => {
    expect(fixture.cars.maxSpeed / 16).toBeGreaterThan(7 * CAR.maxSpeed);
    // The comfort limits: 3 m/s forward, 1 m/s back; full speed reached, and left, within 0.4 s.
    expect(CAR.maxSpeed).toBe(3);
    expect(CAR.reverseSpeed).toBe(1);
    expect(CAR.maxSpeed / CAR.accel).toBeLessThanOrEqual(CAR.ramp + 1e-9);
    expect(CAR.maxSpeed / CAR.coast).toBeLessThanOrEqual(CAR.ramp + 1e-9);
    expect(CAR.coast).toBe(CAR.brake);
    expect(CAR.ramp).toBeLessThanOrEqual(0.4);
    expect(CAR.plan).toBeLessThan(CAR.brake);
    expect(CAR.snapMaxSpeed).toBeLessThanOrEqual(2);
  });
});

describe('the motion model holds its limits for any input and frame time', () => {
  const run = (seed: number, blocked: CarBlocked, start: CarState) => {
    const rng = makeRng(seed);
    const c = { ...start };
    for (let k = 0; k < 4000; k++) {
      const throttle = rng() < 0.15 ? 0 : rng() * 2.4 - 1.2;
      const dt = rng() < 0.05 ? 0.5 : rng() * 0.12;
      const before = { ...c };
      const moved = stepCar(c, throttle, dt, blocked);
      const t = Math.min(dt, CAR.maxDt);
      // Speed limits.
      expect(c.speed).toBeLessThanOrEqual(CAR.maxSpeed + EPS);
      expect(c.speed).toBeGreaterThanOrEqual(-CAR.reverseSpeed - EPS);
      // Speeding up at most CAR.accel, slowing at most CAR.brake.
      if (Math.abs(c.speed) > Math.abs(before.speed)) expect(Math.abs(c.speed) - Math.abs(before.speed)).toBeLessThanOrEqual(CAR.accel * t + EPS);
      expect(Math.abs(c.speed - before.speed)).toBeLessThanOrEqual(Math.max(CAR.accel, CAR.brake) * t + EPS);
      // The car never turns by itself and only moves along its facing.
      expect(c.yaw).toBe(before.yaw);
      const along = -(c.x - before.x) * Math.sin(c.yaw) - (c.z - before.z) * Math.cos(c.yaw);
      expect(Math.abs(Math.hypot(c.x - before.x, c.z - before.z) - Math.abs(along))).toBeLessThan(1e-9);
      expect(Math.hypot(c.x - before.x, c.z - before.z)).toBeCloseTo(moved, 9);
      expect(moved).toBeLessThanOrEqual(CAR.maxSpeed * t + EPS);
      // The car goes as far as its speed says, unless the gap ahead runs out (then it is cut, never more).
      if (blocked === open) expect(moved).toBeCloseTo(Math.abs(c.speed) * t, 9);
      else expect(moved).toBeLessThanOrEqual(Math.abs(c.speed) * t + EPS);
      // Never into anything.
      expect(carOverlaps(c, blocked)).toBe(false);
    }
  };

  it('in the open, with random sticks and frame times', () => {
    for (let seed = 1; seed <= 6; seed++) run(seed, open, { x: 0, z: 0, yaw: 0.3 * seed, speed: 0 });
  });

  it('between walls, with random sticks and frame times', () => {
    const box: CarBlocked = (x, z) => z < -20 || z > 20 || x < -3 || x > 3;
    for (let seed = 1; seed <= 6; seed++) run(seed, box, { x: 0, z: 0, yaw: 0, speed: 0 });
  });

  it('on the streets of every district', () => {
    for (const d of DISTRICTS) {
      const blocked = staticFn(districtLayout(d));
      const [x, y] = d.cars[0]!;
      run(d.index + 11, blocked, parkedCar(x, y));
    }
  });

  it('nothing moves without input: a moving car, the stick let go, then no input at all', () => {
    const c: CarState = { x: 3, z: 4, yaw: 1, speed: 0 };
    for (let k = 0; k < 72; k++) stepCar(c, 1, 1 / 72, open);
    expect(c.speed).toBe(CAR.maxSpeed);
    let frames = 0;
    while (c.speed !== 0) {
      stepCar(c, frames % 2 ? 0 : CAR.deadZone * 0.9, 1 / 72, open);
      frames++;
    }
    expect(frames / 72).toBeLessThanOrEqual(CAR.ramp + 1 / 72);
    const still = { ...c };
    for (let k = 0; k < 1000; k++) expect(stepCar(c, k % 2 ? 0 : -CAR.deadZone * 0.9, (k % 7) / 50, open)).toBe(0);
    expect(c).toEqual(still);
    expect(wantedSpeed(0.1)).toBe(0);
    expect(wantedSpeed(1)).toBe(CAR.maxSpeed);
    expect(wantedSpeed(-1)).toBe(-CAR.reverseSpeed);
  });

  it('letting go of the stick stops the car within the ramp, at CAR.coast, without stopping dead', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: CAR.maxSpeed };
    let t = 0;
    let last = c.speed;
    while (c.speed > 0) {
      stepCar(c, 0, 1 / 72, open);
      expect(last - c.speed).toBeLessThanOrEqual(CAR.coast / 72 + EPS);
      last = c.speed;
      t += 1 / 72;
    }
    expect(t).toBeCloseTo(CAR.maxSpeed / CAR.coast, 1);
  });
});

describe('meeting something on the way: an eased stop, never a crash or a bounce', () => {
  it.each([1 / 90, 1 / 72, 1 / 30, 0.1])('at full speed towards a wall, frame time %f s', (dt) => {
    const wall = wallAt(-30);
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: 0 };
    let last = 0;
    let lastZ = c.z;
    let lastMoved = 0;
    for (let k = 0; k < Math.ceil(40 / dt); k++) {
      const moved = stepCar(c, 1, dt, wall);
      // Slowing for the wall is never harder than CAR.brake, and the car never moves backwards (no bounce).
      if (c.speed < last) expect(last - c.speed).toBeLessThanOrEqual(CAR.brake * dt + EPS);
      expect(c.z).toBeLessThanOrEqual(lastZ + EPS);
      // The car goes as far as its speed says: the stop is spread over the frames, never cut short
      // (by more than the look-ahead's few millimetres of precision).
      expect(c.speed * dt - moved).toBeLessThanOrEqual(0.004);
      // And seen from where it actually went, it never slows faster than CAR.brake.
      expect(lastMoved / dt - moved / dt).toBeLessThanOrEqual(CAR.brake * dt + 1e-6);
      lastMoved = moved;
      last = c.speed;
      lastZ = c.z;
    }
    const front = c.z - CAR.length / 2;
    expect(front - -30).toBeGreaterThanOrEqual(CAR.gap - 1e-6);
    expect(front - -30).toBeLessThan(CAR.gap + 0.15);
    expect(c.speed).toBeLessThan(0.3);
    expect(carOverlaps(c, wall)).toBe(false);
  });

  it('something appearing right in front: it cannot be eased off for, so the car rolls on into its gap at the same speed (under the fade) and never touches it', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: CAR.maxSpeed };
    const wall = wallAt(-(CAR.length / 2 + 0.5));
    expect(canEaseOff(c, 1 / 72, wall)).toBe(false);
    expect(canEaseOff(c, 1 / 72, wallAt(-20))).toBe(true);
    let first = 0;
    for (let k = 0; k < 60; k++) {
      const m = rollOn(c, 1 / 72, wall);
      if (k === 0) first = m;
      expect(c.speed).toBe(CAR.maxSpeed);
      expect(carOverlaps(c, wall)).toBe(false);
    }
    // The first frames go on exactly as before (no lit stop), and it ends a hair short of the wall.
    expect(first).toBeCloseTo(CAR.maxSpeed / 72, 9);
    expect(c.z - CAR.length / 2 - -(CAR.length / 2 + 0.5)).toBeGreaterThanOrEqual(ROLL_GAP - 0.001);
  });

  it('looks far enough ahead to stop from full speed', () => {
    expect(speedCap(LOOK_AHEAD)).toBeGreaterThan(CAR.maxSpeed);
    expect(clearance({ x: 0, z: 0, yaw: 0, speed: 0 }, 1, wallAt(-2.5))).toBeCloseTo(2.5 - CAR.length / 2, 2);
    expect(clearance({ x: 0, z: 0, yaw: 0, speed: 0 }, -1, wallAt(-2.5))).toBe(LOOK_AHEAD);
  });

  it('pulling the stick back stops the car at CAR.brake, then backs it up, never both in one frame', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: CAR.maxSpeed };
    let sawZero = false;
    for (let k = 0; k < 120; k++) {
      const before = c.speed;
      stepCar(c, -1, 1 / 72, open);
      expect(Math.abs(c.speed - before)).toBeLessThanOrEqual(CAR.brake / 72 + EPS);
      if (c.speed === 0) sawZero = true;
      if (c.speed < 0) expect(sawZero).toBe(true);
    }
    expect(c.speed).toBe(-CAR.reverseSpeed);
  });
});

describe('turning: steps only, at walking pace, never into anything, yaw only', () => {
  const step = (30 * Math.PI) / 180;

  it('turns by exactly the step, only when asked', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: 0 };
    expect(turnCar(c, step, open)).toBe('turned');
    expect(c.yaw).toBeCloseTo(step);
    expect(turnCar(c, -2 * step, open)).toBe('turned');
    expect(c.yaw).toBeCloseTo(-step);
  });

  it('not above CAR.snapMaxSpeed', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: CAR.snapMaxSpeed + 0.1 };
    expect(turnCar(c, step, open)).toBe('tooFast');
    expect(c.yaw).toBe(0);
  });

  it('not where the car would not fit, or could not stop in time', () => {
    const narrow: CarBlocked = (x) => Math.abs(x) > 1;
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: 0 };
    expect(turnCar(c, Math.PI / 2, narrow)).toBe('noRoom');
    expect(c.yaw).toBe(0);
    // Turning towards a wall 0.3 m from the car's front while moving at 2 m/s: it could not stop, so no turn.
    const nearWall: CarBlocked = (x) => x < -1.6;
    const m: CarState = { x: 0, z: 0, yaw: 0, speed: 2 };
    expect(turnCar(m, Math.PI / 2, nearWall)).toBe('noRoom');
  });

  it('driving round the streets, turning and stopping: the view stays level and the seat stays over the car (C7)', () => {
    const p = new Player(1);
    p.rig.position.y = 0.45;
    const blocked = staticFn(districtLayout(DISTRICTS[0]!));
    const c = parkedCar(28, 22);
    const rng = makeRng(5);
    const up = new Vector3();
    for (let k = 0; k < 3000; k++) {
      stepCar(c, rng() * 2 - 0.5, 1 / 72, blocked);
      if (k % 90 === 0) turnCar(c, (rng() < 0.5 ? -1 : 1) * (Math.PI / 6), blocked);
      p.seatAt(c.x, c.z, c.yaw + 0.3, 0.2, -0.1);
      p.rig.updateMatrixWorld();
      // The rig's up axis is the world's up: no roll, no pitch, whatever the car did.
      up.setFromMatrixColumn(p.rig.matrixWorld, 1);
      expect(up.x).toBeCloseTo(0, 12);
      expect(up.y).toBeCloseTo(1, 12);
      expect(up.z).toBeCloseTo(0, 12);
      expect(p.rig.position.y).toBe(0.45);
      const seat = p.rig.localToWorld(new Vector3(0.2, 0, -0.1));
      expect(seat.x).toBeCloseTo(c.x, 9);
      expect(seat.z).toBeCloseTo(c.z, 9);
    }
  });
});

describe('the cockpit, the offer panel and where a car may be left', () => {
  it('the cockpit stays inside the car\'s outline (which is what stops for things), and its roof is above a standing-up rise', () => {
    const box = cockpitGeometry().boundingBox!;
    expect(box.min.x).toBeGreaterThanOrEqual(-CAR.width / 2 - 1e-9);
    expect(box.max.x).toBeLessThanOrEqual(CAR.width / 2 + 1e-9);
    expect(box.min.z).toBeGreaterThanOrEqual(-CAR.length / 2 - 1e-9);
    expect(box.max.z).toBeLessThanOrEqual(CAR.length / 2 + 1e-9);
    // The roof's underside is 0.36 m above the seated eye: standing up is caught before the head reaches it.
    expect(STAND_RISE).toBeLessThan(0.36);
  });

  it('the dashboard card is read from no farther than its size check assumes, and no pillar or the wheel hides it', () => {
    const D = PANEL_SIZES.dash;
    expect(Math.hypot(DASH_AT.x, DASH_AT.y, DASH_AT.z)).toBeLessThanOrEqual(D.distanceM);
    // Its right edge is inside the right front pillar (0.66 m out); its left edge right of the wheel (0.13 m).
    expect(DASH_AT.x + D.widthM / 2).toBeLessThan(0.66);
    expect(DASH_AT.x - D.widthM / 2).toBeGreaterThan(0.1);
  });

  it('the drive panel is never inside the car, from anywhere it is offered, and stays a comfortable distance away', () => {
    const half = PANEL_SIZES.sam.widthM / 2;
    const out = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    let tried = 0;
    for (const yaw of [0, Math.PI / 6, Math.PI / 2, 2]) {
      const car: CarState = { x: 0, z: 0, yaw, speed: 0 };
      const solid = (x: number, z: number) => insideCar(car, x, z, 0.1);
      for (let a = 0; a < 32; a++) {
        for (const r of [1.0, 1.4, 1.9, 2.4, 2.85]) {
          const eye = { x: Math.sin((a * Math.PI) / 16) * r, y: 1.6, z: Math.cos((a * Math.PI) / 16) * r };
          if (insideCar(car, eye.x, eye.z, 0.25)) continue;
          tried++;
          carPanelPose(eye, car, half, solid, out);
          expect(panelClear(out, half, solid), `yaw ${yaw}, eye ${eye.x.toFixed(2)},${eye.z.toFixed(2)}`).toBe(true);
          const d = Math.hypot(out.x - eye.x, out.z - eye.z);
          expect(d).toBeGreaterThan(0.5);
          expect(d).toBeLessThan(1.6);
        }
      }
    }
    expect(tried).toBeGreaterThan(300);
  });

  it('every tile a car touches, at any angle, counts as taken (the node and the events\' things never go under a car)', () => {
    const rng = makeRng(9);
    for (let k = 0; k < 200; k++) {
      const c: CarState = { x: 10 + rng() * 4, z: 10 + rng() * 4, yaw: rng() * 6.3, speed: 0 };
      const s = Math.sin(c.yaw);
      const kk = Math.cos(c.yaw);
      for (let a = -CAR.width / 2; a <= CAR.width / 2; a += 0.1) {
        for (let l = -CAR.length / 2; l <= CAR.length / 2; l += 0.1) {
          const x = c.x + a * kk + l * s;
          const z = c.z - a * s + l * kk;
          const tx = Math.floor(x / 2);
          const ty = Math.floor(z / 2);
          // The tile under this point of the car: its centre is within the outline grown by a tile's half-diagonal.
          expect(insideCar(c, tx * 2 + 1, ty * 2 + 1, Math.SQRT2)).toBe(true);
        }
      }
    }
  });

  it('a car may not be left over a kept-clear tile or close to anyone', () => {
    const c: CarState = { x: 11, z: 11, yaw: 0, speed: 0 };
    expect(parkingAllowed(c, [], [])).toBe(true);
    expect(parkingAllowed(c, [{ x: 5, y: 5 }], [])).toBe(false);
    expect(parkingAllowed(c, [{ x: 5, y: 7 }], [])).toBe(true);
    expect(parkingAllowed(c, [], [{ x: 13.5, z: 11 }])).toBe(false);
    expect(parkingAllowed(c, [], [{ x: 16, z: 11 }])).toBe(true);
  });
});

describe('getting in and out', () => {
  it('the place to get out is checked as a whole square, not only its middle and corners', () => {
    // A 1 m block cell between the corners of a 1.12 m square: five points would all miss it.
    const cell: CarBlocked = (x, z) => x >= -0.5 && x <= 0.5 && z >= 0.06 && z <= 1.06;
    for (const [x, z] of [[0, 0], [-0.56, -0.56], [0.56, -0.56], [-0.56, 0.56], [0.56, 0.56]]) expect(cell(x!, z!)).toBe(false);
    expect(squareClear(cell, 0, 0, 0.56)).toBe(false);
    expect(squareClear(cell, 0, -2, 0.56)).toBe(true);
  });

  it('gets out beside the driver\'s door when there is room, outside the car and clear', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: 0 };
    const s = exitSpot(c, open)!;
    expect(s.x).toBeLessThan(0);
    expect(insideCar(c, s.x, s.z, 0.5)).toBe(false);
  });

  it('tries the other side, behind and in front when a side is blocked, and gives up only when boxed in', () => {
    const c: CarState = { x: 0, z: 0, yaw: 0, speed: 0 };
    const s = exitSpot(c, (x) => x < 0)!;
    expect(s.x).toBeGreaterThan(0);
    const t = exitSpot(c, (x) => Math.abs(x) > 1)!;
    expect(Math.abs(t.z)).toBeGreaterThan(CAR.length / 2);
    expect(exitSpot(c, (x, z) => !insideCar(c, x, z))).toBeNull();
  });

  it('works for a car at any turning step', () => {
    for (let k = 0; k < 12; k++) {
      const c: CarState = { x: 5, z: 5, yaw: (k * Math.PI) / 6, speed: 0 };
      const s = exitSpot(c, open)!;
      expect(insideCar(c, s.x, s.z, 0.5)).toBe(false);
      expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeLessThan(3);
    }
  });
});

describe('off by default, and nothing else while driving', () => {
  it('is off for every new player and every save that never had it', () => {
    expect(defaultSettings().drive).toBe(false);
    expect(newProfile(0, 0).settings.drive).toBe(false);
    const old = { ...newProfile(0, 0), settings: { posture: 'seated', move: 'teleport', turn: 30, vignette: true, hand: 'right' } };
    const r = validateSave({ fmt: 5, slots: [old, null, null] }, 'en');
    expect(r.data.slots[0]!.settings.drive).toBe(false);
    expect(r.issues).toEqual([]);
  });

  it('is kept per player when switched on, and a bad value switches it off and says so', () => {
    const p = newProfile(0, 0);
    p.settings.drive = true;
    const q = newProfile(1, 1);
    const r = validateSave({ fmt: 5, slots: [p, q, null] }, 'en');
    expect(r.data.slots[0]!.settings.drive).toBe(true);
    expect(r.data.slots[1]!.settings.drive).toBe(false);
    const bad = validateSave({ fmt: 5, slots: [{ ...p, settings: { ...p.settings, drive: 'yes' } }, null, null] }, 'en');
    expect(bad.data.slots[0]!.settings.drive).toBe(false);
    expect(bad.issues).toEqual(['slots.0.settings.drive']);
  });

  it('while driving no other activity can start, and driving cannot start during another', () => {
    const m = new ModeMachine();
    m.to('play');
    expect(m.begin('drive')).toBe(true);
    for (const a of ['zone', 'hunt', 'delivery', 'place', 'key', 'lesson', 'guide', 'travel'] as const) expect(m.begin(a)).toBe(false);
    m.end();
    expect(m.begin('delivery')).toBe(true);
    expect(m.begin('drive')).toBe(false);
  });
});

it('keeps quick steering taps until the frame, ignores auto-repeat and discards input on blur', () => {
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('HTMLButtonElement', class {});
  try {
    const controls = new DesktopControls(new EventTarget() as HTMLCanvasElement);
    controls.enabled = true;
    const key = (type: string, code: string, repeat = false) =>
      events.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
    key('keydown', 'KeyD');
    key('keyup', 'KeyD');
    expect(controls.turnPress).toBe(-1);
    controls.clear();
    key('keydown', 'KeyD', true);
    expect(controls.turnPress).toBe(0);
    key('keydown', 'ArrowLeft');
    expect(controls.turnPress).toBe(1);
    events.dispatchEvent(new Event('blur'));
    expect(controls.turnPress).toBe(0);
    key('keydown', 'KeyW');
    expect(controls.turnPress).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
