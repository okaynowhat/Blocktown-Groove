import { spotTile, corner2d } from '../game/rivals';
import { placesIn } from '../game/places';
import type { DistrictSpec } from '../game/districts';
import {
  MAP_H, MAP_W, TILE, Tile, blockOf, buildingColorIndex, isPlantTile, isWalkableTile, tileAt,
  type TileId, type TileMap,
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

export interface Plant extends TilePos {
  kind: TileId;
}

export interface Layout {
  /** The district this layout was built for (its index in DISTRICTS). */
  district: number;
  map: TileMap;
  buildings: BuildingBox[];
  /** Trees, palms, pines, rocks and lightning posts: solid things standing on one tile each. */
  plants: Plant[];
  speakers: TilePos[];
  /** The places without a keeper (the hut, the vault, the board): each a solid prop on its tile. */
  props: TilePos[];
  /** Height in metres of anything solid standing on each tile (0 means open ground). */
  obstacle: Float32Array;
  spawn: TilePos;
  /** Where the player's node stands in this district, or null when it is elsewhere or carried. */
  node: TilePos | null;
  /** Tiles where no block may be placed: where characters stand and the spawn (and the node, while it stands here). */
  reserved: TilePos[];
}

export const FLOOR_HEIGHT = 3;
export const TREE_HEIGHT = 4;
/** How tall each kind of plant or prop tile stands (metres), for walking and the head-in-a-wall dimming. */
export const PLANT_HEIGHT: Partial<Record<TileId, number>> = {
  [Tile.Tree]: TREE_HEIGHT, [Tile.Palm]: 5, [Tile.Pine]: 4.5, [Tile.Rock]: 1.3, [Tile.Bolt]: 3,
  [Tile.Neon]: 3, [Tile.Cloud]: 2.4, [Tile.Cactus]: 2.4, [Tile.Lava]: 1.4, [Tile.Coral]: 1.8, [Tile.Dish]: 2.1,
};
export const SPEAKER_HEIGHT = 2.6;
export const NODE_HEIGHT = 1.4;
/** The place props are about this tall (the hut's table with its die, the vault, the board). */
export const PROP_HEIGHT = 1.9;

export function hash2(x: number, y: number): number {
  return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 0x3fffffff;
}

/** The node's first place: two tiles east of Downtown's spawn (nodeInit, play.html line 2149). */
export const NODE_HOME = { district: 0, x: 32, y: 21 } as const;

/**
 * A district's layout: its map from the 2D generator, its towers, plants and props, and the tiles
 * kept clear for its characters. `node` is where the player's node stands in this district, if it
 * does.
 */
export function buildLayout(d: DistrictSpec, node: TilePos | null): Layout {
  const map = d.gen();
  const buildings = buildingBoxes(map);
  const plants: Plant[] = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = tileAt(map, x, y);
      if (isPlantTile(t)) plants.push({ x, y, kind: t });
    }
  }
  const spawn = { ...d.spawn };
  // Every character's tile stays clear of blocks (they stand where the 2D game puts them).
  const people = [...d.rivals.map((r) => r.at), ...d.npcs.map((n) => n.at)].map(spotTile);
  // The places stand at the 2D corners too (play.html SPOTS); the props only in Downtown.
  const here = placesIn(d.index);
  const places = here.map((p) => spotTile(corner2d(...p.corner)));
  const props = here.filter((p) => !p.keeper).map((p) => spotTile(corner2d(...p.corner)));
  const layout: Layout = {
    district: d.index,
    map,
    buildings,
    plants,
    // DJ Zone's speakers stand beside Downtown's stage.
    speakers: d.index === 0 ? [{ x: 27, y: 16 }, { x: 32, y: 16 }] : [],
    props,
    obstacle: new Float32Array(MAP_W * MAP_H),
    spawn,
    node: null,
    reserved: [spawn, d.ferrySpawn, ...people, ...places],
  };
  fillObstacles(layout);
  setLayoutNode(layout, node);
  return layout;
}

/**
 * Can the node stand on this tile? Open ground inside the water border, nothing solid on it, and
 * not a tile kept clear (a character, a place, the spawn or the ferry landing). The node's own
 * tile counts as free.
 */
export function nodeTileFree(l: Layout, x: number, y: number): boolean {
  if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
  const own = l.node !== null && l.node.x === x && l.node.y === y;
  if (own) return true;
  if (!isWalkableTile(tileAt(l.map, x, y)) || l.obstacle[y * MAP_W + x]! > 0) return false;
  return !l.reserved.some((r) => r.x === x && r.y === y);
}

/** Puts the node on a tile of this layout (it is solid and reserved there), or takes it away. */
export function setLayoutNode(l: Layout, node: TilePos | null): void {
  if (l.node) {
    l.obstacle[l.node.y * MAP_W + l.node.x] = 0;
    const i = l.reserved.indexOf(l.node);
    if (i >= 0) l.reserved.splice(i, 1);
  }
  l.node = node ? { x: node.x, y: node.y } : null;
  if (l.node) {
    l.obstacle[l.node.y * MAP_W + l.node.x] = NODE_HEIGHT;
    l.reserved.push(l.node);
  }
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
  for (const t of l.plants) l.obstacle[t.y * MAP_W + t.x] = PLANT_HEIGHT[t.kind] ?? TREE_HEIGHT;
  for (const s of l.speakers) l.obstacle[s.y * MAP_W + s.x] = SPEAKER_HEIGHT;
  for (const s of l.props) l.obstacle[s.y * MAP_W + s.x] = PROP_HEIGHT;
}

/** Height of static obstacles at a tile; the map edge counts as a wall of water. */
export function obstacleAt(l: Layout, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return Infinity;
  return l.obstacle[ty * MAP_W + tx] ?? 0;
}
