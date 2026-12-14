import { makeRng } from '../core/rng';

/** Map size in tiles, the same grid as the 2D game. */
export const MAP_W = 60;
export const MAP_H = 44;
/** Metres per tile. */
export const TILE = 2;

export const Tile = {
  Grass: 0,
  Road: 1,
  Building: 2,
  Water: 3,
  Stage: 5,
  Pavement: 6,
  Tree: 7,
} as const;
export type TileId = (typeof Tile)[keyof typeof Tile];

export type TileMap = Uint8Array;

/** Downtown, generated with the 2D game's rules and seed. */
export function genDowntown(): TileMap {
  const rnd = makeRng(77);
  const tiles = new Uint8Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      tiles[y * MAP_W + x] = downtownTile(x, y, rnd);
    }
  }
  return tiles;
}

function downtownTile(x: number, y: number, rnd: () => number): TileId {
  const lx = x % 10;
  const ly = y % 9;
  const { bx, by } = blockOf(x, y);
  if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) return Tile.Water;
  if (lx === 4 || lx === 5 || ly === 4 || ly === 5) return Tile.Road;
  if (lx === 6 || lx === 3 || ly === 6 || ly === 3) return Tile.Pavement;
  if (bx === 3 && by === 2) return Tile.Stage;
  const h = (bx * 7 + by * 13 + bx * by * 3) % 10;
  if (h < 3) return rnd() < 0.16 ? Tile.Tree : Tile.Grass;
  return Tile.Building;
}

/** The city block a tile belongs to (blocks are 10 by 9 tiles, offset as in the 2D game). */
export function blockOf(x: number, y: number): { bx: number; by: number } {
  return { bx: Math.floor((x + 4) / 10), by: Math.floor((y + 3) / 9) };
}

export function tileAt(map: TileMap, x: number, y: number): TileId {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return Tile.Water;
  return map[y * MAP_W + x] as TileId;
}

/** Ground a person can stand on (before props and placed blocks are considered). */
export function isWalkableTile(t: TileId): boolean {
  return t === Tile.Grass || t === Tile.Road || t === Tile.Pavement || t === Tile.Stage;
}

/** Where the 2D game puts a character at a block corner. */
export function cornerTile(bx: number, by: number): { x: number; y: number } {
  return { x: 10 * bx - 4, y: 9 * by - 3 };
}

/** Building colour index (0 to 5) as in the 2D game's bcol(). */
export function buildingColorIndex(x: number, y: number): number {
  const { bx, by } = blockOf(x, y);
  return (bx * 3 + by * 5 + Math.floor(((x + 4) % 10) / 3)) % 6;
}

/** World position (metres) of a tile centre. X runs east, Z runs south. */
export function tileCenter(tx: number, ty: number): { x: number; z: number } {
  return { x: (tx + 0.5) * TILE, z: (ty + 0.5) * TILE };
}

export function worldToTile(v: number): number {
  return Math.floor(v / TILE);
}
