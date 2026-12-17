/**
 * Number cards over numbered things (0.7.0 review, finding 1): in Star Station every parcel looks
 * alike but for its number, so each card must read from every side (it turns towards the player,
 * yaw only, eased, never under a menu), and the beam over a thing must never cover its card.
 * The real HuntFeature runs against a small stand-in core; panels paint into a stand-in canvas.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Color, Matrix4, Object3D, Vector3, type InstancedMesh, type Mesh } from 'three';
import { FEE_HIGH, FEE_LOW, FREEZE_IN, FREEZE_OUT, HuntFeature } from '../../src/app/huntFeature';
import { ModeMachine } from '../../src/app/modes';
import type { Core } from '../../src/app/core';
import { DISTRICTS } from '../../src/game/districts';
import { makeRng } from '../../src/core/rng';
import { newProfile } from '../../src/save/schema';
import { buildLayout } from '../../src/world/layout';

function fakeContext(): unknown {
  const ctx: object = new Proxy({}, {
    get: (_, k) => (k === 'measureText' ? (s: string) => ({ width: s.length * 10, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : () => ctx),
    set: () => true,
  });
  return ctx;
}
const realDocument = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => fakeContext() }) };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = realDocument;
});

interface Inside {
  cards: { visible: boolean; mesh: Object3D }[];
  beams: InstancedMesh;
  things: InstancedMesh;
  run: { spots: { x: number; z: number; k: number; got: boolean }[] } | null;
}

/** A Star Station fee event started with the player at (x, z). */
function started(district: number, x: number, z: number) {
  const modes = new ModeMachine();
  modes.to('play');
  const head = new Vector3(x, 1.6, z);
  const scene = new Object3D();
  const core = {
    scene, district: DISTRICTS[district]!, modes, tour: false, layout: buildLayout(DISTRICTS[district]!, null),
    grid: { cells: () => [] }, obstacle: () => 0, carOnTile: () => false, toast: vi.fn(), t: (k: string) => k, head,
    audio: { sfx: () => undefined }, profile: newProfile(), persist: () => undefined, xr: true,
    player: { headYaw: () => look.yaw },
  };
  const look = { yaw: 0 };
  const hunt = new HuntFeature(core as unknown as Core);
  hunt.rng = makeRng(5);
  hunt.action('hunt:start');
  return { hunt, head, look, inside: hunt as unknown as Inside };
}

/** Is the card's face (its +Z, as a Panel's) turned towards the point? */
function facing(card: Object3D, at: Vector3): number {
  const n = new Vector3(Math.sin(card.rotation.y), 0, Math.cos(card.rotation.y));
  const to = new Vector3(at.x - card.position.x, 0, at.z - card.position.z).normalize();
  return n.dot(to);
}

describe('number cards read from every side', () => {
  it('a player who walks round to the far side of a parcel still sees its number (the card turns, yaw only, within three seconds)', () => {
    const { hunt, head, inside } = started(9, 10, 10);
    const s = inside.run!.spots[0]!;
    const card = inside.cards[0]!;
    expect(card.visible).toBe(true);
    expect(facing(card.mesh, head)).toBeGreaterThan(0.99);
    // Round to the opposite side, 6 m away (well outside the 0.8 m that takes a parcel).
    head.set(s.x + (s.x - 10) / Math.hypot(s.x - 10, s.z - 10) * 6, 1.6, s.z + (s.z - 10) / Math.hypot(s.x - 10, s.z - 10) * 6);
    expect(facing(card.mesh, head)).toBeLessThan(-0.9);
    for (let k = 0; k < 216; k++) hunt.update(1 / 72);
    expect(facing(card.mesh, head)).toBeGreaterThan(0.95);
    expect(card.mesh.rotation.x).toBe(0);
    expect(card.mesh.rotation.z).toBe(0);
  });

  it('walking round a card (no teleport), it turns smoothly: never more than a small step a frame', () => {
    const { hunt, head, inside } = started(9, 10, 10);
    const s = inside.run!.spots[0]!;
    const card = inside.cards[0]!.mesh;
    // Walking round the parcel 3 m away at 1.5 m/s.
    head.set(s.x + 3, 1.6, s.z);
    hunt.update(1 / 72);
    let last = card.rotation.y;
    for (let k = 1; k < 288; k++) {
      const a = (k * 1.5) / 72 / 3;
      head.set(s.x + 3 * Math.cos(a), 1.6, s.z + 3 * Math.sin(a));
      hunt.update(1 / 72);
      const step = Math.abs(Math.atan2(Math.sin(card.rotation.y - last), Math.cos(card.rotation.y - last)));
      // At most 2 rad/s.
      expect(step).toBeLessThanOrEqual(2 / 72 + 1e-9);
      last = card.rotation.y;
    }
  });

  for (const [district, name] of [[7, 'beacons'], [8, 'backup words'], [9, 'fee parcels']] as const) {
    it(`${name}: the beam starts above the number card, so it never hides the number`, () => {
      const { inside } = started(district, 10, 10);
      const m = new Matrix4();
      const p = new Vector3();
      inside.run!.spots.forEach((s, i) => {
        if (s.k === 0 || s.got) return;
        inside.beams.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        const beamBottom = p.y - 2;
        const card = inside.cards[i]!.mesh as Mesh;
        expect(beamBottom, `${name} ${i}`).toBeGreaterThan(card.position.y + 0.18);
      });
    });
  }

  it('every event\'s number cards hang with their bottom edge at 2.05 m or higher, above a tall adult\'s head', () => {
    for (const district of [7, 8, 9]) {
      const { inside } = started(district, 10, 10);
      inside.run!.spots.forEach((s, i) => {
        if (s.k === 0) return;
        const card = inside.cards[i]!.mesh as Mesh;
        expect(card.position.y - 0.36 / 2, `district ${district} card ${i}`).toBeGreaterThanOrEqual(2.05 - 1e-9);
      });
    }
  });

  it('close by (within 1 m) a card holds still whatever the head does, and turns again only beyond 1.3 m', () => {
    const { hunt, head, inside } = started(8, 10, 10);
    const s = inside.run!.spots[3]!;
    const card = inside.cards[3]!.mesh;
    // The player stands under the card and moves the head about (small steps, never a jump).
    head.set(s.x + 0.5, 1.6, s.z);
    hunt.update(1 / 72);
    const held = card.rotation.y;
    for (let k = 0; k < 216; k++) {
      const a = k / 10;
      head.set(s.x + 0.6 * Math.cos(a), 1.6, s.z + 0.6 * Math.sin(a));
      hunt.update(1 / 72);
      expect(card.rotation.y).toBe(held);
    }
    // At the edge (between 1 and 1.3 m) it still holds; beyond 1.3 m it turns again.
    head.set(s.x + 1.15, 1.6, s.z);
    hunt.update(1 / 72);
    expect(card.rotation.y).toBe(held);
    for (let k = 1; k <= 30; k++) {
      head.set(s.x + 1.15 + k * 0.02, 1.6, s.z);
      hunt.update(1 / 72);
    }
    expect(Math.hypot(head.x - s.x, head.z - s.z)).toBeGreaterThan(FREEZE_OUT);
    expect(card.rotation.y).not.toBe(held);
    expect(FREEZE_IN).toBe(1);
  });

  it('after a teleport or a snap turn the cards face the player at once, not after a slow swing', () => {
    const { hunt, head, look, inside } = started(9, 10, 10);
    const s = inside.run!.spots[0]!;
    // A teleport to the far side, 6 m away: one frame later the card faces the player.
    head.set(2 * s.x - 10, 1.6, 2 * s.z - 10);
    hunt.update(1 / 72);
    expect(facing(inside.cards[0]!.mesh, head)).toBeGreaterThan(0.999);
    // A snap turn (30 degrees) while standing: the cards that had not caught up are put right at once.
    const other = inside.run!.spots[5]!;
    head.set(other.x + 5, 1.6, other.z + 5);
    look.yaw += Math.PI / 6;
    hunt.update(1 / 72);
    expect(facing(inside.cards[5]!.mesh, head)).toBeGreaterThan(0.999);
  });

  it('Star Station\'s parcels keep the 2D colours: orange for a fee of 5 or more, brown below (the number card stays)', () => {
    const { inside } = started(9, 10, 10);
    const c = new Color();
    inside.run!.spots.forEach((s, i) => {
      inside.things.getColorAt(i, c);
      expect(`#${c.getHexString()}`, `fee ${s.k}`).toBe(s.k >= 5 ? FEE_HIGH : FEE_LOW);
      expect(inside.cards[i]!.visible).toBe(true);
    });
  });
});
