/**
 * The battle twists of districts five to ten, made calm (0.7.0, DESIGN.md C8): nothing flashes or
 * shakes, brightness and motion change slowly, nothing stands between the eye and the pads, nothing
 * pops in or out, and every arrow reaches its pad where and how it would without a twist. Also the
 * world's embers and bubbles (Drift).
 */
import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3, type InstancedMesh, type Mesh, type MeshBasicMaterial } from 'three';
import { BattleView, TWIST_CLEAR, farPad, padLayout } from '../../src/game/battleView';
import { TRACK_MAX, TRACK_MIN } from '../../src/game/battleSpot';
import { BEAT } from '../../src/game/chart';
import type { NoteState } from '../../src/game/judge';
import { RIVALS, type Twist } from '../../src/game/rivals';
import { Drift } from '../../src/world/drift';
import { MAP_H, MAP_W, TILE } from '../../src/world/map';

const DT = 1 / 72;
const SPEED = 3;
const MODES = ['xr', 'desktop'] as const;
const TRACKS = [TRACK_MIN, 2.5, 3, 3.5, TRACK_MAX];

interface Inside {
  arrowMat: MeshBasicMaterial;
  arrows: InstancedMesh;
  sand: Mesh | null;
  bubbles: InstancedMesh | null;
}

function view(twist: Twist | null, notes: NoteState[], mode: 'xr' | 'desktop' = 'xr', track = 6) {
  const v = new BattleView();
  const layout = padLayout(mode, 1.6, track);
  v.build(layout, notes.length, false, twist);
  return { v, layout, inside: v as unknown as Inside };
}

/** One note per lane, each arriving at time t. */
const notesAt = (t: number): NoteState[] => [0, 1, 2, 3].map((lane) => ({ t, lane: lane as 0 | 1 | 2 | 3, state: 0 }));

const pose = (a: InstancedMesh, i: number) => {
  const m = new Matrix4();
  a.getMatrixAt(i, m);
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3();
  m.decompose(p, q, s);
  // (decompose reads a zero scale as 1, so the size is the first column's length.)
  s.setScalar(Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!));
  return { p, q, s };
};

describe('every rival of districts five to ten has the 2D twist of its district', () => {
  it('Neon Night strobe, Cloud Harbour sway, Desert Circuit storm, Volcano Valley quake, Coral Deep bubble, Star Station spin', () => {
    const want: Record<number, Twist> = { 4: 'strobe', 5: 'sway', 6: 'storm', 7: 'quake', 8: 'bubble', 9: 'spin' };
    for (const r of RIVALS) expect(r.twist).toBe(want[r.district] ?? null);
  });
});

describe('the twists stay calm', () => {
  it('Neon Night: the arrows only dim to 70 percent and back; the fastest change is the exact bound 0.15 x 2 pi / 4 beats per second', () => {
    const { v, inside } = view('strobe', notesAt(30));
    let min = 1;
    let max = 0;
    let fastest = 0;
    let last = 1;
    for (let t = 0; t < 20; t += DT) {
      v.update(notesAt(30), t, SPEED, DT);
      const c = inside.arrowMat.color.r;
      min = Math.min(min, c);
      max = Math.max(max, c);
      fastest = Math.max(fastest, Math.abs(c - last) / DT);
      last = c;
    }
    expect(min).toBeGreaterThanOrEqual(0.7 - 1e-6);
    expect(max).toBeLessThanOrEqual(1 + 1e-6);
    // 0.15 cos(2 pi t / 4 beats) changes at most 0.15 x 2 pi / (4 x BEAT) per second: about 0.44 at 112 bpm,
    // a full swing from 100 to 70 percent taking about a second. The measured rate reaches that bound and no more.
    const bound = (0.15 * 2 * Math.PI) / (4 * BEAT);
    expect(bound).toBeLessThan(0.5);
    expect(fastest).toBeLessThanOrEqual(bound * 1.01);
    expect(fastest).toBeGreaterThan(bound * 0.95);
  });

  it('Volcano Valley: only a warm tint on two beats in eight, easing in and out, never darker than 60 percent in any colour', () => {
    const { v, inside } = view('quake', notesAt(30));
    let tinted = 0;
    let lowest = 1;
    let jump = 0;
    let last = 1;
    for (let t = 0; t < 16 * BEAT; t += DT) {
      v.update(notesAt(30), t, SPEED, DT);
      const c = inside.arrowMat.color;
      if (c.b < 0.99) tinted += DT;
      lowest = Math.min(lowest, c.r, c.g, c.b);
      jump = Math.max(jump, Math.abs(c.b - last));
      last = c.b;
    }
    expect(tinted).toBeGreaterThan(0);
    expect(tinted).toBeLessThanOrEqual(4 * BEAT + DT);
    expect(lowest).toBeGreaterThan(0.6);
    expect(jump).toBeLessThan(0.05);
  });

  it('Cloud Harbour and Star Station: each arrow arrives exactly on its pad, upright, as without a twist', () => {
    const notes = notesAt(5);
    const plain = view(null, notes);
    plain.v.update(notes, 5 - 0.1, SPEED, DT);
    for (const twist of ['sway', 'spin'] as const) {
      const t = view(twist, notes);
      t.v.update(notes, 5 - 0.1, SPEED, DT);
      for (let i = 0; i < 4; i++) {
        const a = pose(t.inside.arrows, i);
        const b = pose(plain.inside.arrows, i);
        expect(a.p.distanceTo(b.p), `${twist} lane ${i}`).toBeLessThan(1e-6);
        expect(a.q.angleTo(b.q), `${twist} lane ${i}`).toBeLessThan(1e-6);
      }
    }
  });

  it('Star Station: upright for the whole last 15 percent of the track, turning before it', () => {
    const track = 6;
    const notes = notesAt(30);
    const plain = view(null, notes, 'xr', track);
    const spin = view('spin', notes, 'xr', track);
    let turned = 0;
    for (let t = 30 - track / SPEED; t < 30; t += DT) {
      plain.v.update(notes, t, SPEED, DT);
      spin.v.update(notes, t, SPEED, DT);
      const ahead = (30 - t) * SPEED;
      const off = pose(spin.inside.arrows, 0).q.angleTo(pose(plain.inside.arrows, 0).q);
      if (ahead <= 0.15 * track) expect(off, `${ahead.toFixed(2)} m ahead`).toBeLessThan(1e-6);
      else turned = Math.max(turned, off);
    }
    expect(turned).toBeGreaterThan(1);
  });

  it('Cloud Harbour: the sway is at most 6 cm and slow (sideways at under 0.2 m/s)', () => {
    const notes = notesAt(30);
    const { v, inside, layout } = view('sway', notes);
    let most = 0;
    let fastest = 0;
    let last: number | null = null;
    // (Each arrow shows for the last 6 m, two seconds; it sways over the first 60 % of that.)
    for (let t = 28; t < 29.95; t += DT) {
      v.update(notes, t, SPEED, DT);
      const dx = pose(inside.arrows, 0).p.x - layout.pads[0]!.x;
      most = Math.max(most, Math.abs(dx));
      if (last !== null) fastest = Math.max(fastest, Math.abs(dx - last) / DT);
      last = dx;
    }
    expect(most).toBeLessThanOrEqual(0.06 + 1e-9);
    expect(most).toBeGreaterThan(0.01);
    expect(fastest).toBeLessThan(0.2);
  });

  for (const mode of MODES) {
    for (const track of TRACKS) {
      it(`${mode}, a ${track} m track: the sand band and the bubbles are always beyond the pads by ${TWIST_CLEAR} m and within the track`, () => {
        for (const twist of ['storm', 'bubble'] as const) {
          const { v, inside, layout } = view(twist, notesAt(300), mode, track);
          const far = farPad(layout);
          for (let t = 0; t < 30; t += 0.05) {
            v.update(notesAt(300), t, SPEED, 0.05);
            const zs: number[] = [];
            if (inside.sand) zs.push(inside.sand.position.z);
            if (inside.bubbles) for (let i = 0; i < inside.bubbles.count; i++) zs.push(pose(inside.bubbles, i).p.z);
            for (const z of zs) {
              expect(z, `${twist} at ${t.toFixed(2)} s`).toBeLessThanOrEqual(far - TWIST_CLEAR + 1e-9);
              expect(z, `${twist} at ${t.toFixed(2)} s`).toBeGreaterThanOrEqual(far - track);
            }
            expect(zs.length).toBeGreaterThan(0);
          }
          const sand = inside.sand;
          if (sand) expect((sand.material as MeshBasicMaterial).opacity).toBeLessThanOrEqual(0.35);
        }
      });
    }
  }

  it('Coral Deep: each bubble grows in from nothing and shrinks away to nothing, never changing size abruptly', () => {
    const { v, inside } = view('bubble', notesAt(300));
    v.update(notesAt(300), 0, SPEED, DT);
    const last: { y: number; size: number }[] = [];
    let biggestStep = 0;
    let wraps = 0;
    for (let t = 0; t < 30; t += DT) {
      v.update(notesAt(300), t, SPEED, DT);
      for (let i = 0; i < inside.bubbles!.count; i++) {
        const { p, s } = pose(inside.bubbles!, i);
        const o = last[i];
        if (o) {
          // Starting again at the bottom: (nearly) no size on both sides of the jump.
          if (p.y < o.y - 0.5) {
            wraps++;
            expect(Math.max(s.x, o.size), `bubble ${i} at ${t.toFixed(2)} s`).toBeLessThan(0.01);
          } else biggestStep = Math.max(biggestStep, Math.abs(s.x - o.size));
        }
        last[i] = { y: p.y, size: s.x };
      }
    }
    expect(wraps).toBeGreaterThan(0);
    expect(biggestStep).toBeLessThan(0.005);
  });
});

describe('the lead-in: battle time starts below zero', () => {
  // The first bar is at least 1.2 s away and at most a bar more (Audio.nextBarStart(1.2)): the earliest battle time.
  const EARLIEST = -(1.2 + 4 * BEAT) - 0.05;
  for (const twist of ['strobe', 'sway', 'storm', 'quake', 'bubble', 'spin'] as const) {
    it(`${twist}: from ${EARLIEST.toFixed(2)} s on, everything stays in its calm bounds (no negative or oversized bubble, band beyond the pads)`, () => {
      const { v, inside, layout } = view(twist, notesAt(4));
      const far = farPad(layout);
      for (let t = EARLIEST; t < 2; t += DT) {
        v.update(notesAt(4), t, SPEED, DT);
        const c = inside.arrowMat.color;
        for (const x of [c.r, c.g, c.b]) {
          expect(x).toBeGreaterThanOrEqual(0.6);
          expect(x).toBeLessThanOrEqual(1 + 1e-9);
        }
        if (inside.sand) {
          expect(inside.sand.position.z).toBeLessThanOrEqual(far - TWIST_CLEAR + 1e-9);
          expect(inside.sand.position.z).toBeGreaterThanOrEqual(far - layout.trackLength);
        }
        if (inside.bubbles) {
          for (let i = 0; i < inside.bubbles.count; i++) {
            const m = new Matrix4();
            inside.bubbles.getMatrixAt(i, m);
            // The first column's x: negative would be a mirrored bubble; over 0.12 m, an oversized one.
            expect(m.elements[0], `bubble ${i} at ${t.toFixed(2)} s`).toBeGreaterThanOrEqual(0);
            expect(m.elements[0]).toBeLessThanOrEqual(0.12 + 1e-9);
            expect(pose(inside.bubbles, i).p.z).toBeLessThanOrEqual(far - TWIST_CLEAR + 1e-9);
          }
        }
        for (let i = 0; i < 4; i++) expect(Number.isFinite(pose(inside.arrows, i).p.x)).toBe(true);
      }
    });
  }
});

describe('embers and bubbles in the world (Drift)', () => {
  it('a new mood places every particle before the mesh is shown (none at the origin at full size)', () => {
    for (const mood of ['ember', 'sea'] as const) {
      const d = new Drift();
      d.setMood(mood);
      expect(d.mesh.visible).toBe(true);
      for (let i = 0; i < d.mesh.count; i++) {
        const m = new Matrix4();
        d.mesh.getMatrixAt(i, m);
        expect(m.equals(new Matrix4()), `${mood} particle ${i} still where it was made`).toBe(false);
        expect(Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!)).toBeLessThan(0.2);
      }
    }
  });

  /** Every particle's height and size after one more step. */
  const read = (d: Drift) => Array.from({ length: d.mesh.count }, (_, i) => {
    const m = new Matrix4();
    d.mesh.getMatrixAt(i, m);
    const p = new Vector3();
    const s = new Vector3();
    m.decompose(p, new Quaternion(), s);
    return { p, size: Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!) };
  });

  for (const mood of ['ember', 'sea'] as const) {
    it(`${mood}: no particle appears or vanishes at more than a speck's size, and all stand in the district (nothing follows the view)`, () => {
      const d = new Drift();
      d.setMood(mood);
      expect(d.mesh.visible).toBe(true);
      d.update(DT);
      let prev = read(d);
      for (let k = 0; k < 72 * 12; k++) {
        d.update(DT);
        const now = read(d);
        now.forEach((n, i) => {
          const o = prev[i]!;
          // Starting again at the bottom (height drops): both sizes are (nearly) zero.
          if (n.p.y < o.p.y - 0.5) expect(Math.max(n.size, o.size), `particle ${i}`).toBeLessThan(0.01);
          else expect(Math.abs(n.size - o.size)).toBeLessThan(0.01);
          expect(n.p.x).toBeGreaterThan(-1);
          expect(n.p.x).toBeLessThan(MAP_W * TILE + 1);
          expect(n.p.z).toBeGreaterThan(-1);
          expect(n.p.z).toBeLessThan(MAP_H * TILE + 1);
        });
        prev = now;
      }
      // It is placed in the world by whoever shows it, never under a camera.
      expect(d.mesh.parent).toBeNull();
    });
  }

  it('its clock runs only while it is updated: no time passes under a menu, and nothing jumps after', () => {
    const d = new Drift();
    d.setMood('ember');
    for (let k = 0; k < 72; k++) d.update(DT);
    const before = d.clock;
    const at = read(d);
    // A menu open for a minute: the game does not call update(), so nothing moves...
    const still = read(d);
    expect(still).toEqual(at);
    // ...and the next frame goes on from where it stopped.
    d.update(DT);
    expect(d.clock).toBeCloseTo(before + DT, 9);
  });
});
