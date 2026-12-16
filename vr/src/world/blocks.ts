import { MAP_H, MAP_W, TILE, Tile, isWalkableTile, tileAt, worldToTile } from './map';
import { obstacleAt, type Layout } from './layout';

/** Placed blocks are 1 metre cubes on their own grid: two cells per tile each way. */
export const CELL = 1;
export const GRID_X = MAP_W * (TILE / CELL);
export const GRID_Z = MAP_H * (TILE / CELL);
export const GRID_Y = 8;
export const MAX_PLACED = 2000;

export type Cell = readonly [x: number, y: number, z: number];

export type PlaceRefusal = 'none' | 'outside' | 'ground' | 'occupied' | 'reserved' | 'player' | 'floating' | 'limit';

/** Occupancy grid of placed blocks, kept in insertion order for saving and drawing. */
export class BlockGrid {
  private readonly occ = new Uint8Array(GRID_X * GRID_Y * GRID_Z);
  private readonly order: Cell[] = [];

  get count(): number {
    return this.order.length;
  }

  cells(): readonly Cell[] {
    return this.order;
  }

  has(x: number, y: number, z: number): boolean {
    if (!inGrid(x, y, z)) return false;
    return this.occ[index(x, y, z)] === 1;
  }

  clear(): void {
    this.occ.fill(0);
    this.order.length = 0;
  }

  add(x: number, y: number, z: number): boolean {
    if (!inGrid(x, y, z) || this.has(x, y, z)) return false;
    this.occ[index(x, y, z)] = 1;
    this.order.push([x, y, z]);
    return true;
  }

  remove(x: number, y: number, z: number): boolean {
    if (!this.has(x, y, z)) return false;
    this.occ[index(x, y, z)] = 0;
    const i = this.order.findIndex((c) => c[0] === x && c[1] === y && c[2] === z);
    this.order.splice(i, 1);
    return true;
  }

  /**
   * Can a person not stand at world point (x, z)? True when a block fills the cell at foot
   * level (y 0) or at head level (y 1, so nobody walks under an overhang with their head in it).
   */
  blocksWalkAt(x: number, z: number): boolean {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    return this.has(cx, 0, cz) || this.has(cx, 1, cz);
  }

  hasNeighbour(x: number, y: number, z: number): boolean {
    return this.has(x - 1, y, z) || this.has(x + 1, y, z) || this.has(x, y - 1, z)
      || this.has(x, y + 1, z) || this.has(x, y, z - 1) || this.has(x, y, z + 1);
  }
}

function inGrid(x: number, y: number, z: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z)
    && x >= 0 && y >= 0 && z >= 0 && x < GRID_X && y < GRID_Y && z < GRID_Z;
}

function index(x: number, y: number, z: number): number {
  return (y * GRID_Z + z) * GRID_X + x;
}

export interface PlaceContext {
  layout: Layout;
  grid: BlockGrid;
  /** Player position in metres, so a block is never placed inside the player. */
  player: { x: number; z: number };
  /** Tiles kept clear (characters, the node). */
  reserved: readonly { x: number; y: number }[];
}

/** Why a block cannot go into a cell, or 'none' when it can. */
export function placeRefusal(ctx: PlaceContext, x: number, y: number, z: number): PlaceRefusal {
  if (!inGrid(x, y, z)) return 'outside';
  if (ctx.grid.count >= MAX_PLACED) return 'limit';
  if (ctx.grid.has(x, y, z)) return 'occupied';
  const tx = worldToTile(x * CELL);
  const ty = worldToTile(z * CELL);
  const t = tileAt(ctx.layout.map, tx, ty);
  if (!isWalkableTile(t) || t === Tile.Stage || obstacleAt(ctx.layout, tx, ty) > 0) return 'ground';
  if (ctx.reserved.some((r) => r.x === tx && r.y === ty)) return 'reserved';
  if (y < 2 && overlapsPlayer(ctx.player, x, z)) return 'player';
  if (y > 0 && !ctx.grid.hasNeighbour(x, y, z)) return 'floating';
  return 'none';
}

function overlapsPlayer(p: { x: number; z: number }, x: number, z: number): boolean {
  const r = 0.35;
  return p.x + r > x * CELL && p.x - r < (x + 1) * CELL && p.z + r > z * CELL && p.z - r < (z + 1) * CELL;
}

/**
 * Keeps only the saved blocks that the placement rules would still allow: on open ground,
 * off reserved tiles, and (above the ground) touching another kept block. Blocks may be saved
 * in any order, so the neighbour rule is checked once all are in. Returns the kept grid and
 * how many were dropped.
 */
export function rebuildPlaced(layout: Layout, cells: readonly Cell[], reserved: readonly { x: number; y: number }[]): { grid: BlockGrid; dropped: number } {
  const grid = new BlockGrid();
  const far = { x: -100, z: -100 };
  for (const [x, y, z] of cells) {
    const r = placeRefusal({ layout, grid, player: far, reserved }, x, y, z);
    if (r === 'none' || r === 'floating') grid.add(x, y, z);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [x, y, z] of [...grid.cells()]) {
      if (y > 0 && !grid.hasNeighbour(x, y, z)) {
        grid.remove(x, y, z);
        changed = true;
      }
    }
  }
  return { grid, dropped: cells.length - grid.count };
}

/**
 * Breaks one block. Blocks left with nothing to hold on to come down with it. Returns how many
 * blocks went back to the supply (the broken one and any that fell), 0 if there was no block.
 */
export function breakWithFallout(layout: Layout, grid: BlockGrid, reserved: readonly { x: number; y: number }[], x: number, y: number, z: number): number {
  if (!grid.has(x, y, z)) return 0;
  grid.remove(x, y, z);
  const { grid: kept, dropped } = rebuildPlaced(layout, [...grid.cells()], reserved);
  if (dropped > 0) {
    grid.clear();
    for (const [cx, cy, cz] of kept.cells()) grid.add(cx, cy, cz);
  }
  return 1 + dropped;
}
