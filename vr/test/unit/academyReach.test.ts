/**
 * The academy in the headset: the board in plain view and readable from everywhere near Professor
 * Block, the GO button within a 140 cm child's reach, and pages short enough to read at a glance.
 */
import { downtownLayout, npc } from './world';
import { describe, expect, it } from 'vitest';
import { GO_RELEASE, GO_TOUCH, ACADEMY_LEAVE } from '../../src/app/academyFeature';
import { lessonKey } from '../../src/app/academyPanels';
import { TALK_RANGE } from '../../src/app/cast';
import { BODY_RADIUS } from '../../src/app/player';
import {
  CLASS_DISTS, CLASS_DROP, CLASS_MOVE, KEEPER_RADIUS, TABLE_AHEAD, TABLE_BELOW, TABLE_HAND_CLEAR, TABLE_HALF, TABLE_MIN_Y, TABLE_SIDES,
  classroomNeedsMove, classroomPose, panelSeen, tableSpot, type Pose, type TableSpot,
} from '../../src/app/placement';
import { COURSES, LESSONS_PER_COURSE } from '../../src/game/academy';
import { CHILD, TIP_OFFSET } from '../../src/game/padLayout';
import { spotToWorld } from '../../src/game/rivals';
import { DOWNTOWN } from '../../src/game/districts';
import { ACADEMY_EN, ACADEMY_ET } from '../../src/i18n/academyStrings';
import { PANEL_SIZES } from '../../src/ui/panelSizes';
import { obstacleAt } from '../../src/world/layout';

const layout = downtownLayout();
const solid = (x: number, z: number) => obstacleAt(layout, Math.floor(x / 2), Math.floor(z / 2)) > 0;
const block = spotToWorld(npc(DOWNTOWN, 'acad').at);
const half = PANEL_SIZES.board.widthM / 2;
const deg = (r: number) => (r * 180) / Math.PI;
/** Board layout: the bottom row's lowest edge, in metres below the board's top (academyPanels: foot line of up to two lines, 20 px gap, 92 px row). */
const ROW_BOTTOM_FROM_TOP = (PANEL_SIZES.board.heightM * PANEL_SIZES.board.pxPerM - 22 - 2 * 45 - 20) / PANEL_SIZES.board.pxPerM;

/** Places from which the board can be opened: a ring of standing spots around Professor Block where a body fits and he is in sight. */
function standingSpots(): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let a = 0; a < 24; a++) {
    for (const d of [0.9, 1.25, 1.8, 2.5, 3.5, TALK_RANGE]) {
      const e = { x: block.x + Math.sin((a * Math.PI) / 12) * d, z: block.z + Math.cos((a * Math.PI) / 12) * d };
      const body = [[0, 0], [BODY_RADIUS, 0], [-BODY_RADIUS, 0], [0, BODY_RADIUS], [0, -BODY_RADIUS]].some(([dx, dz]) => solid(e.x + dx!, e.z + dz!));
      const hidden = Array.from({ length: 24 }, (_, i) => (i + 1) / 25).some((t) => solid(e.x + (block.x - e.x) * t, e.z + (block.z - e.z) * t));
      if (!body && !hidden) out.push(e);
    }
  }
  return out;
}

describe('academy: the board stands beside Professor Block, in plain view (finding 2)', () => {
  const spots = standingSpots();

  it('from every standing spot: 1.6 to 1.9 m away, in plain view, and Block beside it, not behind or in it', () => {
    let clear = 0;
    for (const e of spots) {
      for (const eyeY of [1.0, 1.3]) {
        const eye = { ...e, y: eyeY };
        const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
        const ok = classroomPose(eye, block, half, solid, pose);
        const where = `from ${e.x.toFixed(2)}, ${e.z.toFixed(2)}`;
        expect(ok, where).toBe(true);
        clear++;
        const flat = Math.hypot(pose.x - eye.x, pose.z - eye.z);
        expect(flat, where).toBeGreaterThanOrEqual(CLASS_DISTS[1] - 1e-9);
        expect(flat, where).toBeLessThanOrEqual(CLASS_DISTS[2] + 1e-9);
        expect(Math.hypot(flat, CLASS_DROP)).toBeLessThanOrEqual(PANEL_SIZES.board.distanceM);
        expect(panelSeen(eye, pose, half, solid), where).toBe(true);
        // Block's footprint is clear of the board and of every sight line to it.
        const withBlock = (x: number, z: number) => Math.hypot(x - block.x, z - block.z) < KEEPER_RADIUS;
        expect(panelSeen(eye, pose, half, withBlock), where).toBe(true);
        // And the board does not hide him: the angle between him and the board's nearer edge is open.
        const toBoard = Math.atan2(pose.x - eye.x, pose.z - eye.z);
        const toBlock = Math.atan2(block.x - eye.x, block.z - eye.z);
        const off = Math.abs(Math.atan2(Math.sin(toBoard - toBlock), Math.cos(toBoard - toBlock)));
        expect(off, where).toBeGreaterThan(Math.atan2(half, flat) + Math.atan2(KEEPER_RADIUS, Math.max(0.3, Math.hypot(block.x - eye.x, block.z - eye.z))));
      }
    }
    expect(clear).toBeGreaterThan(100);
  });

  it('its bottom row stays above the GO table, standing or seated (140 cm child)', () => {
    for (const eyeY of [1.0, 1.3]) {
      for (const dist of CLASS_DISTS) {
        const top = -CLASS_DROP + PANEL_SIZES.board.heightM / 2;
        const rowDown = deg(Math.atan2(ROW_BOTTOM_FROM_TOP - top, dist));
        const tableTop = Math.max(TABLE_MIN_Y, eyeY - TABLE_BELOW) + 0.04;
        // The table's far edge seen from the eye: everything above that angle is clear.
        const tableFar = deg(Math.atan2(eyeY - tableTop, TABLE_AHEAD + TABLE_HALF.z));
        expect(rowDown, `eye ${eyeY}, ${dist} m`).toBeLessThan(tableFar - 2);
      }
    }
  });

  it('does not move with the head: it is placed again only after the player moves CLASS_MOVE', () => {
    const from = { x: 10, z: 10 };
    expect(classroomNeedsMove({ x: 10.3, y: 1.3, z: 10.3 }, from)).toBe(false);
    expect(classroomNeedsMove({ x: 10 + CLASS_MOVE + 0.01, y: 1.3, z: 10 }, from)).toBe(true);
  });

  it('does not close at the edge of where Professor Block offers it', () => {
    expect(ACADEMY_LEAVE).toBeGreaterThanOrEqual(TALK_RANGE + 1);
  });
});

describe('academy: the GO table (findings 1, 3 and 6)', () => {
  const out: TableSpot = { x: 0, y: 0, z: 0, yaw: 0 };

  it('every spot it may take is within easy reach of a 140 cm child, and not far below the eye', () => {
    for (const side of TABLE_SIDES) {
      const plateTop = -TABLE_BELOW + 0.04;
      // The nearer shoulder is on the plate's side.
      const reach = Math.hypot(Math.abs(side) - CHILD.shoulderHalfWidth, plateTop + CHILD.eyeToShoulderDrop, TABLE_AHEAD) - TIP_OFFSET;
      expect(reach, `side ${side}`).toBeLessThanOrEqual(CHILD.arm * 0.8);
    }
    const down = deg(Math.atan2(TABLE_BELOW, TABLE_AHEAD));
    expect(down).toBeGreaterThan(20);
    expect(down).toBeLessThan(45);
    expect(GO_RELEASE).toBeGreaterThan(GO_TOUCH);
  });

  it('is never put where a pointing hand already is (so placing it never presses it)', () => {
    const eye = { x: 0, y: 1.3, z: 0 };
    // A child pointing the main hand at the board ahead: the tip 0.35 m ahead, 0.2 m low, a little to the side.
    for (const hand of [1, -1] as const) {
      for (const yaw of [0, 1, 2.5, -2]) {
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const pointing = { x: fx * 0.38 - fz * 0.12 * hand, y: 1.03, z: fz * 0.38 + fx * 0.12 * hand };
        expect(tableSpot(eye, yaw, hand, [pointing], () => false, out)).toBe(true);
        expect(Math.hypot(out.x - pointing.x, out.y + 0.04 - pointing.y, out.z - pointing.z)).toBeGreaterThanOrEqual(TABLE_HAND_CLEAR);
        // Still ahead of the eye, towards the board.
        expect(out.x * fx + out.z * fz).toBeCloseTo(TABLE_AHEAD, 5);
      }
    }
  });

  it('is never put in a wall, and there is no table when nothing is open (the board buttons do everything)', () => {
    const eye = { x: 0, y: 1.3, z: 0 };
    // A wall right in front: x beyond 0.3 m is solid, facing +x.
    const wall = (x: number) => x > 0.3;
    expect(tableSpot(eye, Math.PI / 2, 1, [], (x) => wall(x), out)).toBe(false);
    // A wall on one side only: the spots on the other side are used.
    const side = (_x: number, z: number) => z > 0.2;
    expect(tableSpot(eye, Math.PI / 2, 1, [], side, out)).toBe(true);
    expect(side(out.x, out.z)).toBe(false);
  });

  it('a seated child gets the table at no less than TABLE_MIN_Y', () => {
    expect(tableSpot({ x: 0, y: 0.8, z: 0 }, 0, 1, [], () => false, out)).toBe(true);
    expect(out.y).toBe(TABLE_MIN_Y);
  });
});

/** Words on a page: story pages are one text each, the question page the question, the answer page the explanation, the note page the grown-up note. */
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('academy: short pages, about 45 words at most', () => {
  for (const [lang, table] of [['en', ACADEMY_EN], ['et', ACADEMY_ET]] as const) {
    it(`no page is longer than 50 words, and story pages no longer than 45 (${lang})`, () => {
      const strings = table as Readonly<Record<string, string>>;
      let most = 0;
      for (let c = 0; c < COURSES.length; c++) {
        for (let i = 0; i < LESSONS_PER_COURSE; i++) {
          for (const part of ['s1', 's2', 's3', 'q', 'x'] as const) {
            const n = words(strings[lessonKey(c, i, part)] ?? '');
            expect(n, `${lessonKey(c, i, part)}`).toBeGreaterThan(0);
            expect(n, `${lessonKey(c, i, part)}`).toBeLessThanOrEqual(45);
          }
          if (c >= 1) {
            const n = words(strings[lessonKey(c, i, 'g')] ?? '');
            most = Math.max(most, n);
            // The grown-up note is for the adult and is the 2D text unchanged.
            expect(n, `${lessonKey(c, i, 'g')}`).toBeLessThanOrEqual(50);
          }
        }
      }
      expect(most).toBeGreaterThan(0);
    });
  }
});
