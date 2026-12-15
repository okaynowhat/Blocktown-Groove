import { NPCS, RIVALS, spotTile, corner2d } from '../game/rivals';
import { PLACES } from '../game/places';
import {
  MAP_H, MAP_W, TILE, Tile, blockOf, buildingColorIndex, genDowntown, tileAt,
  type TileMap,
} from './map';

/** A building box in metres. */
export interface BuildingBox {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  height: number;
  color: number;
}

export interface TilePos {
  x: number;
  y: number;
}

export interface Layout {
  map: TileMap;
  buildings: BuildingBox[];
  trees: TilePos[];
  speakers: TilePos[];
  /** The places without a keeper (the hut, the vault, the board): each a solid prop on its tile. */
  props: TilePos[];
  /** Height in metres of anything solid standing on each tile (0 means open ground). */
  obstacle: Float32Array;
  spawn: TilePos;
  node: TilePos;
  /** Tiles where no block may be placed: where characters stand, the node and the spawn. */
  reserved: TilePos[];
}

export const FLOOR_HEIGHT = 3;
export const TREE_HEIGHT = 4;
export const SPEAKER_HEIGHT = 2.6;
export const NODE_HEIGHT = 1.4;
/** The place props are about this tall (the hut's table with its die, the vault, the board). */
export const PROP_HEIGHT = 1.9;

export function hash2(x: number, y: number): number {
  return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 0x3fffffff;
}

export function buildLayout(): Layout {
  const map = genDowntown();
  const buildings = buildingBoxes(map);
  const trees: TilePos[] = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) if (tileAt(map, x, y) === Tile.Tree) trees.push({ x, y });
  }
  // Spawn and node positions follow the 2D game (spawn [30,21], node two tiles east).
  const spawn = { x: 30, y: 21 };
  const node = { x: 32, y: 21 };
  // Every character's tile stays clear of blocks (they stand where the 2D game puts them).
  const people = [...RIVALS.map((r) => r.at), ...NPCS.map((n) => n.at)].map(spotTile);
  // The places stand at the 2D corners too (play.html SPOTS).
  const places = PLACES.map((p) => spotTile(corner2d(...p.corner)));
  const props = PLACES.filter((p) => !p.keeper).map((p) => spotTile(corner2d(...p.corner)));
  const layout: Layout = {
    map,
    buildings,
    trees,
    speakers: [{ x: 27, y: 16 }, { x: 32, y: 16 }],
    props,
    obstacle: new Float32Array(MAP_W * MAP_H),
    spawn,
    node,
    reserved: [spawn, node, ...people, ...places],
  };
  fillObstacles(layout);
  return layout;
}

/**
 * Splits each city block's building tiles into towers: one per 2D colour zone
 * (columns that share a colour), each split once front to back with its own height.
 */
function buildingBoxes(map: TileMap): BuildingBox[] {
  const groups = new Map<string, { x0: number; y0: number; x1: number; y1: number; color: number }>();
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (tileAt(map, x, y) !== Tile.Building) continue;
      const { bx, by } = blockOf(x, y);
      const zone = Math.floor(((x + 4) % 10) / 3);
      const key = `${bx},${by},${zone}`;
      const g = groups.get(key);
      if (g) {
        g.x0 = Math.min(g.x0, x); g.y0 = Math.min(g.y0, y);
        g.x1 = Math.max(g.x1, x); g.y1 = Math.max(g.y1, y);
      } else {
        groups.set(key, { x0: x, y0: y, x1: x, y1: y, color: buildingColorIndex(x, y) });
      }
    }
  }
  const out: BuildingBox[] = [];
  for (const g of groups.values()) {
    const depth = g.y1 - g.y0 + 1;
    const h = hash2(g.x0, g.y0);
    const split = depth >= 4 ? g.y0 + 2 + (h % 2) : g.y1 + 1;
    pushTower(out, g.x0, g.y0, g.x1, split - 1, g.color, h);
    if (split <= g.y1) pushTower(out, g.x0, split, g.x1, g.y1, g.color, h >>> 5);
  }
  return out;
}

function pushTower(out: BuildingBox[], tx0: number, ty0: number, tx1: number, ty1: number, color: number, h: number): void {
  const floors = 2 + (h % 4);
  out.push({
    x0: tx0 * TILE, z0: ty0 * TILE, x1: (tx1 + 1) * TILE, z1: (ty1 + 1) * TILE,
    height: floors * FLOOR_HEIGHT, color,
  });
}

function fillObstacles(l: Layout): void {
  for (const b of l.buildings) {
    for (let ty = b.z0 / TILE; ty < b.z1 / TILE; ty++) {
      for (let tx = b.x0 / TILE; tx < b.x1 / TILE; tx++) l.obstacle[ty * MAP_W + tx] = b.height;
    }
  }
  for (const t of l.trees) l.obstacle[t.y * MAP_W + t.x] = TREE_HEIGHT;
  for (const s of l.speakers) l.obstacle[s.y * MAP_W + s.x] = SPEAKER_HEIGHT;
  for (const s of l.props) l.obstacle[s.y * MAP_W + s.x] = PROP_HEIGHT;
  l.obstacle[l.node.y * MAP_W + l.node.x] = NODE_HEIGHT;
}

/** Height of static obstacles at a tile; the map edge counts as a wall of water. */
export function obstacleAt(l: Layout, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return Infinity;
  return l.obstacle[ty * MAP_W + tx] ?? 0;
}
