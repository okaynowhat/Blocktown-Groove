import { downtownLayout, staticFn } from './world';
import { describe, expect, it } from 'vitest';
import { BlockGrid, placeRefusal, rebuildPlaced, type Cell } from '../../src/world/blocks';

import { tileCenter } from '../../src/world/map';
import { boxBlocked, moveWithCollision, nearestFree, penetration } from '../../src/world/walk';
import { CHILD, TIP_OFFSET, TOUCH_RADIUS, VR_PADS, gripReach, lookDownDeg } from '../../src/game/padLayout';
import { NEAR_MAX, NEAR_MIN, NODE_HALF, NODE_MAX, NODE_MIN, NODE_TOP, nearPose, nodePose, type Pose } from '../../src/app/placement';
import { PausableClock } from '../../src/audio/clock';
import { FESTIVAL_BLOCKS, chainReward } from '../../src/game/node';
import { RIVAL_GAP, TRACK_MIN, clearAhead, findBattleSpot } from '../../src/game/battleSpot';
import { BODY_RADIUS } from '../../src/app/player';
import { DOWNTOWN_RIVALS as RIVALS, spotToWorld } from '../../src/game/rivals';

const layout = downtownLayout();
const statics = staticFn(layout);
const far = { x: 10, z: 10 };

describe('walking under blocks (H1)', () => {
  it('stops the player walking under an overhang with their head in a block', () => {
    const grid = new BlockGrid();
    const ctx = { layout, grid, player: far, reserved: layout.reserved };
    for (const c of [[56, 0, 47], [56, 1, 47], [57, 1, 47]] as Cell[]) {
      expect(placeRefusal(ctx, ...c)).toBe('none');
      grid.add(...c);
    }
    const blocked = (x: number, z: number) => statics(x, z) || grid.blocksWalkAt(x, z);
    const pos = { x: 58.5, z: 47.5 };
    moveWithCollision(pos, -1, 0, BODY_RADIUS, blocked);
    expect(Math.floor(pos.x - BODY_RADIUS)).toBeGreaterThanOrEqual(58);
    expect(grid.blocksWalkAt(57.5, 47.5)).toBe(true);
  });

  it('still lets the player walk under blocks from 2 m up', () => {
    const grid = new BlockGrid();
    grid.add(57, 2, 47);
    expect(grid.blocksWalkAt(57.5, 47.5)).toBe(false);
  });
});

describe('getting out of walls (M8)', () => {
  const wall = (x: number) => x >= 10 && x < 11;

  it('lets a body inside a wall move out, but not deeper', () => {
    const p = { x: 10.1, z: 0 };
    expect(penetration(wall, p.x, p.z, 0.25)).toBeGreaterThan(0);
    moveWithCollision(p, 0.5, 0, 0.25, wall);
    expect(p.x).toBeCloseTo(10.1);
    moveWithCollision(p, -1, 0, 0.25, wall);
    expect(p.x).toBeLessThan(10 - 0.25 + 1e-9);
  });

  it('keeps normal collision for a body that is outside', () => {
    const p = { x: 9, z: 0 };
    moveWithCollision(p, 2, 0, 0.25, wall);
    expect(p.x).toBeLessThan(10 - 0.25 + 1e-9);
  });
});

describe('spawn (M9)', () => {
  it('reserves the spawn tile so no block can be placed there', () => {
    const grid = new BlockGrid();
    const ctx = { layout, grid, player: far, reserved: layout.reserved };
    for (const [x, z] of [[60, 42], [61, 42], [60, 43], [61, 43]]) expect(placeRefusal(ctx, x!, 0, z!)).toBe('reserved');
  });

  it('finds the nearest free spot when the spawn is blocked anyway', () => {
    const s = tileCenter(layout.spawn.x, layout.spawn.y);
    const blocked = (x: number, z: number) => statics(x, z) || (Math.abs(x - s.x) < 1.2 && Math.abs(z - s.z) < 1.2);
    expect(boxBlocked(blocked, s.x, s.z, BODY_RADIUS)).toBe(true);
    const p = nearestFree(blocked, s.x, s.z, BODY_RADIUS)!;
    expect(boxBlocked(blocked, p.x, p.z, BODY_RADIUS)).toBe(false);
    expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeLessThan(2.5);
    expect(nearestFree(statics, s.x, s.z, BODY_RADIUS)).toEqual(s);
  });
});

describe('loading placed blocks against the world (L11)', () => {
  it('drops blocks inside buildings, on reserved tiles or floating, and keeps the rest', () => {
    const b = layout.buildings[0]!;
    const cells: Cell[] = [
      [56, 0, 47], [56, 1, 47], [57, 1, 47], // a small arch: kept
      [b.x0, 0, b.z0], // inside a building
      [60, 0, 42], // spawn tile
      [70, 5, 47], // floating
      [0, 0, 0], // water
    ];
    const { grid, dropped } = rebuildPlaced(layout, cells, layout.reserved);
    expect(grid.cells()).toEqual([[56, 0, 47], [56, 1, 47], [57, 1, 47]]);
    expect(dropped).toBe(4);
  });

  it('keeps a stack whatever order it was saved in', () => {
    const { grid } = rebuildPlaced(layout, [[56, 2, 47], [56, 1, 47], [56, 0, 47]], layout.reserved);
    expect(grid.count).toBe(3);
  });
});

describe('dance pad comfort and reach (M3)', () => {
  it('puts every pad about 30 to 38 degrees below eye level', () => {
    for (const p of VR_PADS.pads) {
      expect(lookDownDeg(p)).toBeGreaterThanOrEqual(30);
      expect(lookDownDeg(p)).toBeLessThanOrEqual(38);
    }
  });

  it('keeps every pad within a 140 cm child\'s reach from the same-side shoulder', () => {
    for (const p of VR_PADS.pads) {
      expect(gripReach(p)).toBeLessThanOrEqual(0.44);
      expect(gripReach(p) + TIP_OFFSET).toBeLessThan(CHILD.arm);
    }
  });

  it('keeps the touch zones of neighbouring pads apart', () => {
    const pads = VR_PADS.pads;
    for (let i = 1; i < pads.length; i++) {
      const [a, b] = [pads[i - 1]!, pads[i]!];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(2 * TOUCH_RADIUS);
    }
  });
});

describe('panel placement (M4)', () => {
  const out = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  const node = { x: 65, z: 43 };

  /** Does the straight line from a to b pass through the node machine's box? */
  function hitsNode(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    for (let i = 1; i < 50; i++) {
      const t = i / 50;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      if (Math.abs(x - node.x) < NODE_HALF && Math.abs(z - node.z) < NODE_HALF && y < NODE_TOP) return true;
    }
    return false;
  }

  for (const eyeY of [1.3, 1.6]) {
    for (const d of [0.9, 1.2, 1.6, 2.0, 2.6, 3.2]) {
      for (const ang of [0, 1.3, 2.7, -2]) {
        it(`node panel: eye ${eyeY} m, ${d} m away, from ${ang} rad`, () => {
          const eye = { x: node.x + Math.sin(ang) * d, y: eyeY, z: node.z + Math.cos(ang) * d };
          const p = nodePose(eye, node, 0.65, out());
          const dist = Math.hypot(p.x - eye.x, p.z - eye.z);
          expect(dist).toBeGreaterThanOrEqual(NODE_MIN - 1e-9);
          expect(dist).toBeLessThanOrEqual(NODE_MAX + 1e-9);
          expect(eye.y - p.y).toBeCloseTo(0.1);
          expect(p.pitch).toBeLessThan(0);
          // Faces the eye: the yaw points from the panel to the eye.
          expect(Math.abs(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw)).toBeLessThan(1e-9);
          // The machine never hides any part of the panel's bottom edge.
          const rx = Math.cos(p.yaw);
          const rz = -Math.sin(p.yaw);
          for (const s of [-0.65, -0.3, 0, 0.3, 0.65]) {
            const corner = { x: p.x + rx * s, y: p.y - 0.62, z: p.z + rz * s };
            expect(hitsNode(eye, corner)).toBe(false);
          }
        });
      }
    }
  }

  it('talk panels sit at reading distance below eye level, tilted towards the eye', () => {
    const sam = { x: 33, z: 31 };
    for (const d of [1, 2, 3, 4.5]) {
      const eye = { x: sam.x + d, y: 1.6, z: sam.z };
      const p = nearPose(eye, sam, 0.6, out());
      const dist = Math.hypot(p.x - eye.x, p.z - eye.z);
      expect(dist).toBeGreaterThanOrEqual(Math.min(NEAR_MIN, d) - 0.01);
      expect(dist).toBeLessThanOrEqual(Math.hypot(NEAR_MAX, 0.6) + 0.01);
      expect(p.y).toBeCloseTo(1.4);
      expect(p.pitch).toBeLessThan(0);
    }
  });
});

describe('pausable clock (L5)', () => {
  it('stands still while paused and carries on without a jump', () => {
    let raw = 10;
    const c = new PausableClock(() => raw);
    expect(c.now()).toBe(10);
    c.pause();
    raw = 15;
    expect(c.now()).toBe(10);
    c.resume();
    expect(c.now()).toBe(10);
    raw = 16;
    expect(c.now()).toBe(11);
    expect(c.toRaw(11)).toBe(16);
  });

  it('switches source clocks without a jump, even while paused', () => {
    const c = new PausableClock(() => 100);
    let audio = 3;
    c.setSource(() => audio);
    expect(c.now()).toBe(100);
    audio = 4;
    expect(c.now()).toBe(101);
    c.pause();
    c.setSource(() => 50);
    expect(c.now()).toBe(101);
  });
});

describe('chain rewards (L13)', () => {
  it('pays 10 blocks at heights 20, 40 and 60 only, like the 2D game', () => {
    const paid = Array.from({ length: 120 }, (_, i) => chainReward(i + 1).blocks).reduce((a, b) => a + b, 0);
    expect(paid).toBe(3 * FESTIVAL_BLOCKS);
    expect(chainReward(20).festival).toBe(true);
    expect(chainReward(80).festival).toBe(false);
    expect(chainReward(0).festival).toBe(false);
  });

  it('marks the 2D milestones', () => {
    expect([10, 25, 50, 100].every((h) => chainReward(h).milestone)).toBe(true);
    expect(chainReward(11).milestone).toBe(false);
  });
});

describe('where a battle goes (D2)', () => {
  const sam = spotToWorld(RIVALS[0]!.at);
  const padDepth = 0.45;

  it('uses the facing direction when there is room', () => {
    const spot = findBattleSpot(statics, sam.x + 4, sam.z, Math.PI / 2, padDepth)!;
    expect(spot.yaw).toBeCloseTo(Math.PI / 2);
    expect(spot.track).toBeGreaterThanOrEqual(3);
  });

  it('turns away from a wall right in front, and keeps the rival out of solids', () => {
    // Stand on the pavement just south of a building block, facing it.
    const b = layout.buildings.find((x) => x.z1 < 80 && x.x1 - x.x0 >= 4)!;
    const x = (b.x0 + b.x1) / 2;
    const z = b.z1 + 1;
    expect(statics(x, z)).toBe(false);
    const spot = findBattleSpot(statics, x, z, 0, padDepth)!;
    expect(spot).not.toBeNull();
    expect(Math.abs(Math.sin(spot.yaw))).toBeGreaterThan(0.1);
    const rivalAt = padDepth + spot.track + RIVAL_GAP;
    expect(clearAhead(statics, x, z, spot.yaw, rivalAt + 0.3)).toBeGreaterThanOrEqual(rivalAt);
    expect(spot.track).toBeGreaterThanOrEqual(TRACK_MIN);
  });

  it('refuses when there is no room anywhere', () => {
    const boxed = (px: number, pz: number) => Math.hypot(px - 5, pz - 5) > 1.5;
    expect(findBattleSpot(boxed, 5, 5, 0, padDepth)).toBeNull();
  });
});
