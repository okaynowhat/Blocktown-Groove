import { downtownLayout, staticFn } from './world';
import { describe, expect, it } from 'vitest';
import { MAP_W, TILE, Tile, tileAt } from '../../src/world/map';
import { obstacleAt } from '../../src/world/layout';
import { DOWNTOWN_RIVALS as RIVALS, spotToWorld } from '../../src/game/rivals';
import { boxBlocked, moveWithCollision } from '../../src/world/walk';

describe('city layout', () => {
  const l = downtownLayout();

  it('covers every building tile with exactly one tower of 2 to 5 floors', () => {
    const cover = new Uint8Array(l.map.length);
    for (const b of l.buildings) {
      expect(b.height).toBeGreaterThanOrEqual(6);
      expect(b.height).toBeLessThanOrEqual(15);
      expect(b.color).toBeGreaterThanOrEqual(0);
      expect(b.color).toBeLessThan(6);
      for (let ty = b.z0 / TILE; ty < b.z1 / TILE; ty++) {
        for (let tx = b.x0 / TILE; tx < b.x1 / TILE; tx++) {
          expect(tileAt(l.map, tx, ty)).toBe(Tile.Building);
          cover[ty * MAP_W + tx]!++;
        }
      }
    }
    l.map.forEach((t, i) => expect(cover[i]).toBe(t === Tile.Building ? 1 : 0));
  });

  it('gives buildings varied heights', () => {
    expect(new Set(l.buildings.map((b) => b.height)).size).toBeGreaterThan(2);
  });

  it('marks trees, speakers and the node as obstacles and leaves the spawn clear', () => {
    for (const t of l.plants) expect(obstacleAt(l, t.x, t.y)).toBeGreaterThan(0);
    expect(obstacleAt(l, l.node.x, l.node.y)).toBeGreaterThan(0);
    expect(obstacleAt(l, l.spawn.x, l.spawn.y)).toBe(0);
    expect(obstacleAt(l, -1, 0)).toBe(Infinity);
  });
});

describe('walking and collision', () => {
  const l = downtownLayout();
  const blocked = staticFn(l);

  it('blocks water, buildings and the node, but not the spawn or Sam\'s corner', () => {
    expect(blocked(1, 1)).toBe(true);
    expect(blocked((l.node.x + 0.5) * TILE, (l.node.y + 0.5) * TILE)).toBe(true);
    expect(blocked((l.spawn.x + 0.5) * TILE, (l.spawn.y + 0.5) * TILE)).toBe(false);
    for (const r of RIVALS) expect(blocked(spotToWorld(r.at).x, spotToWorld(r.at).z)).toBe(false);
    const b = l.buildings[0]!;
    expect(blocked(b.x0 + 0.5, b.z0 + 0.5)).toBe(true);
  });

  it('moves freely in the open', () => {
    const p = { x: (l.spawn.x + 0.5) * TILE, z: (l.spawn.y + 0.5) * TILE };
    moveWithCollision(p, 0.5, 0, 0.25, blocked);
    expect(p.x).toBeCloseTo((l.spawn.x + 0.5) * TILE + 0.5);
  });

  it('stops at a wall and slides along it', () => {
    const wall = (x: number) => x >= 10;
    const p = { x: 9, z: 5 };
    moveWithCollision(p, 3, 1, 0.25, (x) => wall(x));
    expect(p.x).toBeLessThan(10 - 0.25 + 1e-9);
    expect(p.x).toBeGreaterThan(9.5);
    expect(p.z).toBeCloseTo(6);
  });

  it('cannot tunnel through a thin obstacle in one long step', () => {
    const thin = (x: number) => x >= 5 && x < 5.3;
    const p = { x: 4, z: 0 };
    moveWithCollision(p, 3, 0, 0.1, thin);
    expect(p.x).toBeLessThan(5);
  });

  it('checks all four corners of the body', () => {
    expect(boxBlocked((x, z) => x > 1 && z > 1, 0.9, 0.9, 0.2)).toBe(true);
    expect(boxBlocked((x, z) => x > 1 && z > 1, 0.5, 0.5, 0.2)).toBe(false);
  });
});
