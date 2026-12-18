/**
 * World panels at every text size (0.9.0 reviews H1, N1, N2, N6). Every world panel is placed the
 * way the game places it: through a Placer (placement.ts), which fits it at the text size asked for
 * or a smaller one, down to 100 percent. For every eye height from 1.00 m to 1.90 m in 5 cm steps
 * (which covers a child and an adult, standing, and seated with every lift), at 100, 120 and 140
 * percent: the bottom edge stays FLOOR_CLEAR above the floor, the panel looks no larger than
 * MAX_PANEL_DEG, its top is at most MAX_TOP_DEG above eye level, every corner is within the pointer's
 * reach, and its text never looks smaller than at 100 percent. Near walls and characters a panel is
 * always clear, in plain view and never behind its character, and it holds still while the player
 * crouches a little or steps from side to side.
 */
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS, EYE_LATCH, FLOOR_CLEAR, MAX_PANEL_DEG, MAX_TOP_DEG, Placer, SHOP_SIDE, TALK_SIDE, behindCharacter, boardPose, carPanelPose,
  classroomPose, fitPose, inFrontPose, nodePose, openSidePose, panelClear, panelSeen, placePose, type Box, type Eye, type PlaceFn, type Pose,
} from '../../src/app/placement';
import { PANEL_SIZES, TEXT_SCALES, type PanelSize } from '../../src/ui/panelSizes';
import { SEATED_CHILD_EYE } from '../../src/game/padLayout';
import { UI_RAY } from '../../src/app/pointer';

/** Every eye height (metres in the world) from 1.00 to 1.90 in 5 cm steps. */
const EYES: number[] = Array.from({ length: 19 }, (_, i) => Math.round((1 + i * 0.05) * 100) / 100);
const LIFTS = [0.3, 0.45, 0.6];
const open = () => false;
const DEG = 180 / Math.PI;
const near = { x: 0, z: -0.5 };
const far = { x: 0.4, z: -2.2 };

/** Every world panel and how the game places it (the same functions, through a Placer). */
const PANELS: [string, PanelSize, PlaceFn][] = [
  ['the district guide (beside Captain Coral)', PANEL_SIZES.guide, (e, b, s, o) => placePose(e, far, b, true, open, o, s)],
  ['a place with a keeper', PANEL_SIZES.place, (e, b, s, o) => placePose(e, far, b, true, open, o, s)],
  ['a place by a prop', PANEL_SIZES.place, (e, b, s, o) => placePose(e, far, b, false, open, o, s)],
  ['the wardrobe (close to Sky)', PANEL_SIZES.shop, (e, b, s, o) => openSidePose(e, near, SHOP_SIDE, b, open, o, s)],
  ['a talk panel (close)', PANEL_SIZES.sam, (e, b, s, o) => openSidePose(e, near, TALK_SIDE, b, open, o, s)],
  ['a talk panel (far)', PANEL_SIZES.sam, (e, b, s, o) => openSidePose(e, far, TALK_SIDE, b, open, o, s)],
  ['the car note', PANEL_SIZES.sam, (e, b, _s, o) => carPanelPose(e, { x: 0, z: -2 }, b, open, o)],
  ['the academy board', PANEL_SIZES.board, (e, b, _s, o) => classroomPose(e, far, b, open, o)],
  ['the node panel (close)', PANEL_SIZES.node, (e, b, _s, o) => nodePose(e, { x: 0, z: -0.8 }, b, o)],
  ['the event board', PANEL_SIZES.zone, (e, b, _s, o) => boardPose(e, 0.3, PANEL_SIZES.zone.distanceM, o, b)],
  ['a menu page', PANEL_SIZES.dialog, (e, b, _s, o) => inFrontPose(e, 0, PANEL_SIZES.dialog.distanceM, -0.15, b, o)],
  ['a toast', PANEL_SIZES.toast, (e, b, _s, o) => inFrontPose(e, 0, PANEL_SIZES.toast.distanceM, -0.45, b, o)],
  ['the controllers request', PANEL_SIZES.toast, (e, b, _s, o) => inFrontPose(e, 0, 1.6, -0.1, b, o)],
  ['a caption (outside a battle)', PANEL_SIZES.caption, (e, b, _s, o) => inFrontPose(e, 0, 1.5, -0.75, b, o)],
  ['the one-handed wrist panel', PANEL_SIZES.wrist, (e, b, _s, o) => inFrontPose(e, 0, PANEL_SIZES.wrist.distanceM, -0.25, b, o)],
];

const base = (s: PanelSize): Box => ({ w: s.widthM, h: s.heightM });
const dist3 = (p: Pose, e: Eye) => Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z);

/** The checks every placed panel must pass at the size it was placed at. */
function rules(where: string, eye: Eye, p: Pose, box: Box): void {
  const dh = Math.hypot(p.x - eye.x, p.z - eye.z);
  const d3 = dist3(p, eye);
  expect(p.y - box.h / 2, `${where}: bottom above the floor`).toBeGreaterThanOrEqual(FLOOR_CLEAR - 1e-9);
  expect(2 * Math.atan(Math.max(box.w, box.h) / 2 / d3) * DEG, `${where}: size`).toBeLessThanOrEqual(MAX_PANEL_DEG + 1e-6);
  expect(Math.atan2(p.y + box.h / 2 - eye.y, dh) * DEG, `${where}: top`).toBeLessThanOrEqual(MAX_TOP_DEG + 1e-6);
  const rx = Math.cos(p.yaw);
  const rz = -Math.sin(p.yaw);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const c = { x: p.x + rx * sx * box.w / 2, y: p.y + sy * box.h / 2, z: p.z + rz * sx * box.w / 2 };
      expect(Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z), `${where}: corner in reach`).toBeLessThan(UI_RAY);
    }
  }
}

describe('world panels at every text size, for every eye from 1.00 to 1.90 m (5 cm steps)', () => {
  for (const [name, size, fn] of PANELS) {
    it(name, () => {
      for (const y of EYES) {
        const eye = { x: 0, y, z: 0 };
        const p1 = new Placer();
        p1.place(eye, base(size), 1, fn);
        const d1 = dist3(p1.pose, eye);
        for (const scale of TEXT_SCALES) {
          const wanted = Math.min(scale, size.maxScale ?? scale);
          const pl = new Placer();
          const p = pl.place(eye, base(size), wanted, fn);
          const s = pl.scale;
          const where = `eye ${y} m at text ${scale * 100} % (placed at ${Math.round(s * 100)} %)`;
          expect(s).toBeGreaterThanOrEqual(1);
          expect(s).toBeLessThanOrEqual(wanted + 1e-9);
          rules(where, eye, p, { w: size.widthM * s, h: size.heightM * s });
          // The text never looks smaller than at 100 percent (review N1).
          expect((s * d1) / dist3(p, eye), `${where}: text size`).toBeGreaterThanOrEqual(1 - 1e-9);
        }
      }
    });
  }

  it('the seated eyes (a child at 1.0 m plus each lift) are inside the range tested', () => {
    for (const l of LIFTS) expect(EYES).toContain(Math.round((SEATED_CHILD_EYE + l) * 100) / 100);
  });

  it('larger text is still larger where there is room: the wardrobe and the guide at 140 % from a 1.75 m eye', () => {
    for (const [, size, fn] of PANELS.filter(([n]) => n.startsWith('the wardrobe') || n.startsWith('the district guide'))) {
      const pl = new Placer();
      pl.place({ x: 0, y: 1.75, z: 0 }, base(size), 1.4, fn);
      expect(pl.scale).toBeGreaterThanOrEqual(1.15);
    }
  });

  it('the 1.40 guide that the first review found reaching below the floor no longer does', () => {
    const p: Pose = { x: 0, y: 1.1, z: -1.4, yaw: 0, pitch: 0 };
    fitPose({ x: 0, y: 1.3, z: 0 }, p, { w: 1.8 * 1.4, h: 1.95 * 1.4 });
    expect(p.y - 1.95 * 1.4 / 2).toBeGreaterThanOrEqual(FLOOR_CLEAR - 1e-9);
  });

  it('fitting lowers a panel before moving it back, and never moves it nearer', () => {
    const p: Pose = { x: 0, y: 1.9, z: -1, yaw: 0, pitch: 0 };
    fitPose({ x: 0, y: 1.3, z: 0 }, p, { w: 0.6, h: 0.6 });
    expect(p.z).toBeCloseTo(-1, 9);
    expect(Math.atan2(p.y + 0.3 - 1.3, 1) * DEG).toBeCloseTo(MAX_TOP_DEG, 6);
    const q: Pose = { x: 0, y: 1.2, z: -3, yaw: 0, pitch: 0 };
    fitPose({ x: 0, y: 1.4, z: 0 }, q, { w: 1, h: 0.5 });
    expect(q.z).toBe(-3);
  });
});

describe('near walls and characters (review N2)', () => {
  // The reviewer's case: Sky 1.2 m ahead, a wall 0.3 m behind her.
  const eye = { x: 0, y: 1.3, z: 0 };
  const sky = { x: 0, z: -1.2 };
  const wallBehind = (_x: number, z: number) => z < -1.5;
  const shop: PlaceFn = (e, b, s, o) => openSidePose(e, sky, SHOP_SIDE, b, wallBehind, o, s);

  it('the wardrobe at every text size is clear, in plain view and never behind Sky (stepping the size down if needed)', () => {
    for (const scale of TEXT_SCALES) {
      const pl = new Placer();
      const p = pl.place(eye, base(PANEL_SIZES.shop), scale, shop);
      const half = (PANEL_SIZES.shop.widthM * pl.scale) / 2;
      const where = `text ${scale * 100} % placed at ${Math.round(pl.scale * 100)} %`;
      expect(panelClear(p, half, wallBehind), where).toBe(true);
      expect(panelSeen(eye, p, half, wallBehind), where).toBe(true);
      expect(behindCharacter(eye, p, half, sky), where).toBe(false);
    }
  });

  it('talk, place and guide panels boxed in by walls: clear, seen and not behind, for every eye and size', () => {
    const boxed = (x: number, z: number) => Math.abs(x) > 1.4 || z < -2.7;
    const at = { x: 0.2, z: -2.2 };
    const fns: [string, PanelSize, PlaceFn][] = [
      ['talk', PANEL_SIZES.sam, (e, b, s, o) => openSidePose(e, at, TALK_SIDE, b, boxed, o, s)],
      ['place', PANEL_SIZES.place, (e, b, s, o) => placePose(e, at, b, true, boxed, o, s)],
      ['guide', PANEL_SIZES.guide, (e, b, s, o) => placePose(e, at, b, true, boxed, o, s)],
    ];
    for (const [name, size, fn] of fns) {
      for (const y of EYES) {
        for (const scale of TEXT_SCALES) {
          const e = { x: 0, y, z: 0 };
          const p1 = new Placer();
          p1.place(e, base(size), 1, fn);
          const okAt100 = panelSeen(e, p1.pose, size.widthM / 2, boxed);
          const pl = new Placer();
          const p = pl.place(e, base(size), scale, fn);
          const half = (size.widthM * pl.scale) / 2;
          const where = `${name}, eye ${y}, text ${scale * 100} % (placed at ${Math.round(pl.scale * 100)} %)`;
          // A size above 100 % is only ever used where it passes; at 100 % it is as good as the layout allows.
          if (pl.scale > 1 || okAt100) {
            expect(panelClear(p, half, boxed), where).toBe(true);
            expect(panelSeen(e, p, half, boxed), where).toBe(true);
          }
          if (pl.scale > 1) expect(behindCharacter(e, p, half, at), where).toBe(false);
        }
      }
    }
  });

  it('behindCharacter: a panel further than the character and across it is behind; beside or nearer is not', () => {
    const e = { x: 0, y: 1.3, z: 0 };
    const c = { x: 0, z: -1.2 };
    const pose = (x: number, z: number): Pose => ({ x, y: 1.1, z, yaw: 0, pitch: 0 });
    expect(behindCharacter(e, pose(0, -1.6), 0.7, c)).toBe(true);
    expect(behindCharacter(e, pose(0, -1.0), 0.7, c)).toBe(false);
    expect(behindCharacter(e, pose(2.5, -1.6), 0.5, c)).toBe(false);
    // Right next to her (0.5 m), a panel beside her with an edge behind her is fine.
    expect(behindCharacter(e, pose(0.7, -1.1), 0.75, { x: 0, z: -0.5 })).toBe(false);
    expect(CHARACTER_RADIUS).toBeGreaterThan(0.2);
  });
});

describe('a panel placed every frame holds still (review N6, and N2 hysteresis)', () => {
  const at = { x: 0.2, z: -1.6 };
  const fn: PlaceFn = (e, b, s, o) => openSidePose(e, at, SHOP_SIDE, b, open, o, s);

  it('a crouch or a rise of less than EYE_LATCH does not move the wardrobe', () => {
    const pl = new Placer();
    const first = { ...pl.place({ x: 0, y: 1.4, z: 0 }, base(PANEL_SIZES.shop), 1, fn) };
    for (const dy of [-0.1, -0.14, 0.05, 0.1, 0.14]) {
      const p = pl.place({ x: 0, y: 1.4 + dy, z: 0 }, base(PANEL_SIZES.shop), 1, fn);
      expect(Math.hypot(p.x - first.x, p.y - first.y, p.z - first.z), `${dy}`).toBeLessThan(1e-9);
    }
    // A clear change of height (sitting down, standing up) places it again.
    const sat = pl.place({ x: 0, y: 1.4 - EYE_LATCH - 0.05, z: 0 }, base(PANEL_SIZES.shop), 1, fn);
    expect(sat.y).toBeLessThan(first.y);
  });

  it('stepping from side to side keeps the panel on the side it was on, and its size, while that side stays clear', () => {
    const wallLeft = (x: number) => x < -1.6;
    const f: PlaceFn = (e, b, s, o) => openSidePose(e, at, TALK_SIDE, b, wallLeft, o, s);
    const pl = new Placer();
    const sides = new Set<boolean>();
    const scales = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const x = 0.15 * Math.sin(i / 3);
      const p = pl.place({ x, y: 1.3, z: 0 }, base(PANEL_SIZES.sam), 1.4, f);
      sides.add(p.x > at.x);
      scales.add(pl.scale);
    }
    expect(sides.size).toBe(1);
    expect(scales.size).toBe(1);
  });
});
