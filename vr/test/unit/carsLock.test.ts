/**
 * The VR driving lock inside CarsFeature itself (0.6.0, review 6, M1): in an XR session, with
 * driving switched on and the player beside a car, no route seats the player or moves a car, and
 * the car's own update (the second layer) stands a car still even if something had let them in.
 * The feature runs against a small stand-in core (no renderer); panels paint into a stand-in canvas.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Object3D, Vector3 } from 'three';
import { CarsFeature } from '../../src/app/carsFeature';
import { DarkQueue } from '../../src/app/darkQueue';
import { ModeMachine } from '../../src/app/modes';
import type { Cast } from '../../src/app/cast';
import type { Core } from '../../src/app/core';
import type { Overlays } from '../../src/app/overlays';
import { Comfort } from '../../src/xr/comfort';
import { defaultSettings, newProfile } from '../../src/save/schema';
import { staticBlocked } from '../../src/world/walk';
import { downtownLayout } from './world';

/** A 2D context that accepts every call; text is 10 px a letter. */
function fakeContext(): unknown {
  const ctx: object = new Proxy({}, {
    get: (_, k) => (k === 'measureText' ? (s: string) => ({ width: s.length * 10, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : () => ctx),
    set: () => true,
  });
  return ctx;
}

const realDocument = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => fakeContext() }),
  };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = realDocument;
});

function world() {
  const layout = downtownLayout();
  const comfort = new Comfort(new Object3D());
  const dark = new DarkQueue(comfort);
  const modes = new ModeMachine();
  modes.to('play');
  const head = new Vector3();
  const blocked = (x: number, z: number) => staticBlocked(layout, x, z);
  const rig = { position: new Vector3(), rotation: { y: 0 }, updateMatrixWorld: () => undefined, worldToLocal: (v: Vector3) => v };
  const profile = { ...newProfile(), settings: { ...defaultSettings(), drive: true } };
  const core = {
    xr: true, t: (k: string) => k, toast: vi.fn(), head, district: { index: 0 }, layout, grid: { blocksWalkAt: () => false },
    blocked, solidAt: blocked, scene: { add: () => undefined }, save: { cur: 0 }, pointerHand: () => 'right', overlay: null,
    hasProfile: true, profile, dark, comfort, modes,
    // The main stick pushed forward and to the side, every frame.
    controllers: { justPressed: () => false, hands: { right: { stickX: 1, stickY: -1 }, left: { stickX: 1, stickY: -1 } } },
    desktop: { moveAxes: (a: { x: number; y: number }) => { a.x = 1; a.y = 1; } },
    renderer: { xr: { updateCamera: () => undefined } },
    player: {
      rig, camera: { position: new Vector3(0, 1.6, 0) }, yaw: 0, pitch: 0,
      headPosition: (v: Vector3) => v.copy(head), headYaw: () => 0,
      applyPosture: () => undefined, seatAt: () => undefined, placeHeadAt: () => undefined,
    },
    carAt: () => false, carOnTile: () => false,
  };
  const overlays = { pages: {}, open: vi.fn(), resume: vi.fn(), show: vi.fn(), replace: vi.fn() };
  const cars = new CarsFeature(core as unknown as Core, overlays as unknown as Overlays, { homes: [] } as unknown as Cast);
  // Beside car 0, where the drive (or, locked, the note) is offered.
  const c0 = cars.list()[0]!;
  head.set(c0.x + 2.2 * Math.cos(c0.yaw), 1.6, c0.z - 2.2 * Math.sin(c0.yaw));
  cars.updateOffer(false);
  // Three seconds standing still, so a press would pass the standing check (only the lock refuses it).
  for (let k = 0; k < 216; k++) cars.watchEyes(1 / 72);
  return { cars, core, overlays, dark };
}

const pose = (cars: CarsFeature) => cars.list().map(({ x, z, yaw }) => [x, z, yaw]);

describe('driving locked in the headset (VR_DRIVING false)', () => {
  it('beside a car the note shows, and nothing offers a drive', () => {
    const { cars } = world();
    expect(cars.lockedNote).toBe(true);
    expect(cars.offering).toBe(false);
  });

  it('every way in (Drive, the warning\'s Drive, ask, placing the car, the stick for 3 s) seats nobody and moves no car', () => {
    const { cars, overlays, dark } = world();
    const before = pose(cars);
    cars.action('car:enter');
    cars.action('car:warnYes');
    (cars as unknown as { ask(): void }).ask();
    cars.placeCar(10, 10, 1);
    for (let k = 0; k < 216; k++) {
      cars.update(1 / 72);
      dark.tick();
    }
    expect(cars.phase).toBe('none');
    expect(cars.car).toBeNull();
    expect(dark.state).toBe('idle');
    expect(overlays.open).not.toHaveBeenCalled();
    expect(pose(cars)).toEqual(before);
  });

  it('ignores a stale warning response and still asks the first time on desktop', () => {
    const { cars, core, overlays } = world();
    cars.action('car:warnYes');
    cars.action('car:warnNo');
    expect(overlays.resume).not.toHaveBeenCalled();
    core.xr = false;
    cars.reset();
    cars.updateOffer(false);
    expect(cars.offering).toBe(true);
    cars.action('car:enter');
    expect(overlays.open).toHaveBeenCalledWith('driveWarn');
    expect(cars.phase).toBe('none');
  });

  it('the second layer: even with the player put in a car, the car\'s update moves nothing and asks for the way out', () => {
    const { cars, dark } = world();
    const before = pose(cars);
    // As if a way in had been missed: in car 0, driving.
    Object.assign(cars as unknown as { driven: number }, { driven: 0 });
    cars.phase = 'driving';
    for (let k = 0; k < 216; k++) cars.update(1 / 72);
    expect(cars.car?.speed).toBe(0);
    expect(pose(cars)).toEqual(before);
    expect(dark.has('exit')).toBe(true);
  });
});
