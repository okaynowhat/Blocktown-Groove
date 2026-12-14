import { describe, expect, it } from 'vitest';
import { BlockGrid, GRID_X, GRID_Y, GRID_Z, MAX_PLACED, breakWithFallout, placeRefusal, type PlaceContext } from '../../src/world/blocks';
import { buildLayout } from '../../src/world/layout';
import { castBlockRay, emptyHit, type RayWorld } from '../../src/world/raycast';

const layout = buildLayout();
// The spawn tile (30, 21) is pavement; its cells are 60..61 by 42..43.
const ctx = (grid = new BlockGrid()): PlaceContext => ({ layout, grid, player: { x: 0, z: 0 }, reserved: [layout.node] });

describe('BlockGrid', () => {
  it('adds, finds and removes blocks', () => {
    const g = new BlockGrid();
    expect(g.add(3, 0, 4)).toBe(true);
    expect(g.add(3, 0, 4)).toBe(false);
    expect(g.has(3, 0, 4)).toBe(true);
    expect(g.count).toBe(1);
    expect(g.blocksWalkAt(3.5, 4.2)).toBe(true);
    expect(g.remove(3, 0, 4)).toBe(true);
    expect(g.remove(3, 0, 4)).toBe(false);
    expect(g.count).toBe(0);
  });

  it('refuses cells outside the grid or with fractional coordinates', () => {
    const g = new BlockGrid();
    expect(g.add(-1, 0, 0)).toBe(false);
    expect(g.add(GRID_X, 0, 0)).toBe(false);
    expect(g.add(0, GRID_Y, 0)).toBe(false);
    expect(g.add(0, 0, GRID_Z)).toBe(false);
    expect(g.add(0.5, 0, 0)).toBe(false);
    expect(g.has(-1, 0, 0)).toBe(false);
  });

  it('keeps insertion order for saving', () => {
    const g = new BlockGrid();
    g.add(5, 0, 5); g.add(1, 0, 1); g.add(2, 0, 2);
    g.remove(1, 0, 1);
    expect(g.cells()).toEqual([[5, 0, 5], [2, 0, 2]]);
  });
});

describe('placement rules', () => {
  it('allows pavement next to the spawn', () => {
    expect(placeRefusal(ctx(), 60, 0, 42)).toBe('none');
  });

  it('refuses water, buildings, the stage, reserved tiles and the player\'s own spot', () => {
    expect(placeRefusal(ctx(), 0, 0, 0)).toBe('ground');
    const b = layout.buildings[0]!;
    expect(placeRefusal(ctx(), b.x0, 0, b.z0)).toBe('ground');
    expect(placeRefusal(ctx(), 60, 0, 36)).toBe('ground');
    expect(placeRefusal(ctx(), layout.node.x * 2, 0, layout.node.y * 2 + 1)).toBe('ground');
    const c = ctx();
    c.reserved = [{ x: 30, y: 21 }];
    expect(placeRefusal(c, 60, 0, 42)).toBe('reserved');
    c.reserved = [];
    c.player = { x: 60.5, z: 42.5 };
    expect(placeRefusal(c, 60, 0, 42)).toBe('player');
    expect(placeRefusal(c, 60, 2, 42)).toBe('floating');
  });

  it('refuses floating blocks but allows stacking and side attachment', () => {
    const g = new BlockGrid();
    expect(placeRefusal(ctx(g), 60, 1, 42)).toBe('floating');
    g.add(60, 0, 42);
    expect(placeRefusal(ctx(g), 60, 0, 42)).toBe('occupied');
    expect(placeRefusal(ctx(g), 60, 1, 42)).toBe('none');
    g.add(60, 1, 42);
    expect(placeRefusal(ctx(g), 61, 1, 42)).toBe('none');
    expect(placeRefusal(ctx(g), 60, GRID_Y, 42)).toBe('outside');
  });

  it('stops at the block limit', () => {
    const g = new BlockGrid();
    for (let i = 0; g.count < MAX_PLACED; i++) g.add(i % GRID_X, 0, Math.floor(i / GRID_X));
    expect(placeRefusal(ctx(g), 60, 1, 42)).toBe('limit');
  });
});

describe('building ray', () => {
  const g = new BlockGrid();
  const world: RayWorld = { hasBlock: (x, y, z) => g.has(x, y, z), obstacle: (tx, ty) => (tx === 40 ? 9 : tx < 0 || ty < 0 ? Infinity : 0) };

  it('hits the ground below and reports the ground cell', () => {
    const h = castBlockRay(world, 10.5, 1.6, 10.5, 0, -1, 0, 5, emptyHit());
    expect(h.kind).toBe('ground');
    expect(h.cell).toEqual([10, 0, 10]);
    expect(h.normal).toEqual([0, 1, 0]);
    expect(h.distance).toBeCloseTo(1.6);
  });

  it('hits a placed block and gives the face it entered through', () => {
    g.add(13, 1, 10);
    const h = castBlockRay(world, 10.5, 1.5, 10.5, 1, 0, 0, 8, emptyHit());
    expect(h.kind).toBe('block');
    expect(h.cell).toEqual([13, 1, 10]);
    expect(h.normal).toEqual([-1, 0, 0]);
    g.remove(13, 1, 10);
  });

  it('stops at a building', () => {
    const h = castBlockRay(world, 75, 2, 10.5, 1, 0, 0, 20, emptyHit());
    expect(h.kind).toBe('obstacle');
  });

  it('gives up beyond its reach', () => {
    const h = castBlockRay(world, 10.5, 1.6, 10.5, 0, 0.1, 1, 5, emptyHit());
    expect(h.kind).toBe('none');
  });

  it('handles diagonal rays down to the ground', () => {
    const d = Math.SQRT1_2;
    const h = castBlockRay(world, 10.3, 1.5, 10.5, d, -d, 0, 5, emptyHit());
    expect(h.kind).toBe('ground');
    expect(h.cell[0]).toBe(11);
  });
});

describe('breaking blocks (review 1)', () => {
  it('brings down a block left touching nothing (the placement rule), and returns both', () => {
    const grid = new BlockGrid();
    grid.add(60, 0, 42);
    grid.add(60, 1, 42);
    grid.add(58, 0, 42);
    expect(breakWithFallout(layout, grid, [], 60, 0, 42)).toBe(2);
    expect(grid.count).toBe(1);
    expect(grid.has(58, 0, 42)).toBe(true);
  });

  it('keeps blocks still held by a neighbour, and does nothing for an empty cell', () => {
    const grid = new BlockGrid();
    grid.add(60, 0, 42);
    grid.add(61, 0, 42);
    grid.add(61, 1, 42);
    grid.add(60, 1, 42);
    expect(breakWithFallout(layout, grid, [], 60, 0, 42)).toBe(1);
    expect(grid.count).toBe(3);
    expect(breakWithFallout(layout, grid, [], 70, 0, 40)).toBe(0);
  });
});
