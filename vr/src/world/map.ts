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
  /** What is left where a building block was broken in 2D (VR never makes it, but saves from the map may hold it). */
  Rubble: 8,
  Palm: 9,
  /** Wooden boardwalk and pier planks (Sunset Shore, Frosty Harbour, the Lightning Hills stage). */
  Wood: 10,
  Sand: 11,
  /** A beach umbrella: the 2D game lets people walk under it (it is not in SOLID, play.html line 102). */
  Umbrella: 12,
  Snow: 19,
  Ice: 20,
  Pine: 21,
  Rock: 23,
  /** A post with a lightning sign (Lightning Hills). */
  Bolt: 24,
  /** A neon sign post (Neon Night). */
  Neon: 25,
  /** A puff of cloud on a post, as a garden hedge (Cloud Harbour). */
  Cloud: 26,
  /** A cactus (Desert Circuit). */
  Cactus: 27,
  /** A glowing lava rock (Volcano Valley). */
  Lava: 28,
  /** A coral (Coral Deep). */
  Coral: 29,
  /** A small satellite dish (Star Station). */
  Dish: 30,
} as const;
export type TileId = (typeof Tile)[keyof typeof Tile];

export type TileMap = Uint8Array;

type Rnd = () => number;
type TileRule = (x: number, y: number, rnd: Rnd) => TileId;

function generate(seed: number, rule: TileRule): TileMap {
  const rnd = makeRng(seed);
  const tiles = new Uint8Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) tiles[y * MAP_W + x] = rule(x, y, rnd);
  }
  return tiles;
}

/** The street grid every district shares: roads on every tenth and ninth line, pavements beside them. */
function street(x: number, y: number): TileId | null {
  const lx = x % 10;
  const ly = y % 9;
  if (lx === 4 || lx === 5 || ly === 4 || ly === 5) return Tile.Road;
  if (lx === 6 || lx === 3 || ly === 6 || ly === 3) return Tile.Pavement;
  return null;
}

/** Downtown, generated with the 2D game's rules and seed (genDown, play.html line 116). */
export function genDowntown(): TileMap {
  return generate(77, (x, y, rnd) => {
    const { bx, by } = blockOf(x, y);
    if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) return Tile.Water;
    const s = street(x, y);
    if (s !== null) return s;
    if (bx === 3 && by === 2) return Tile.Stage;
    const h = (bx * 7 + by * 13 + bx * by * 3) % 10;
    if (h < 3) return rnd() < 0.16 ? Tile.Tree : Tile.Grass;
    return Tile.Building;
  });
}

/**
 * Sunset Shore (genShore, play.html line 129): the city on the north part, a beach of sand with
 * palms and umbrellas below row 24, open sea from row 32, a long pier down to the stage at the
 * south and a boardwalk to the ferry on the west. The 2D order of random draws is kept.
 */
export function genShore(): TileMap {
  const tiles = generate(1234, (x, y, rnd) => {
    const { bx, by } = blockOf(x, y);
    if (x === 0 || y === 0 || x === MAP_W - 1 || y >= 32) return Tile.Water;
    if (y >= 24) return rnd() < 0.05 ? Tile.Palm : rnd() < 0.045 ? Tile.Umbrella : Tile.Sand;
    const s = street(x, y);
    if (s !== null) return s;
    const h = (bx * 5 + by * 11 + bx * by) % 10;
    if (h < 4) return rnd() < 0.14 ? Tile.Palm : Tile.Grass;
    return Tile.Building;
  });
  for (let y = 24; y <= 40; y++) for (let x = 29; x <= 32; x++) tiles[y * MAP_W + x] = Tile.Wood;
  for (let y = 35; y <= 40; y++) {
    for (let x = 26; x <= 35; x++) tiles[y * MAP_W + x] = x === 26 || x === 35 || y === 35 || y === 40 ? Tile.Wood : Tile.Stage;
  }
  for (let y = 24; y <= 35; y++) for (let x = 6; x <= 7; x++) tiles[y * MAP_W + x] = Tile.Wood;
  // Where people stand on the beach is kept clear of palms and umbrellas.
  for (const [cx, cy] of [[44, 28], [20, 26], [9, 26]] as const) {
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        const j = (cy + y) * MAP_W + cx + x;
        if (tiles[j] === Tile.Palm || tiles[j] === Tile.Umbrella) tiles[j] = Tile.Sand;
      }
    }
  }
  return tiles;
}

/**
 * Frosty Harbour (genFrost, play.html line 146): snowy blocks with pines, an ice rink with the
 * stage in the middle block, and the sea along the east side with two piers.
 */
export function genFrost(): TileMap {
  const tiles = generate(4242, (x, y, rnd) => {
    const { bx, by } = blockOf(x, y);
    if (x === 0 || y === 0 || y === MAP_H - 1 || x >= 52) return Tile.Water;
    const s = street(x, y);
    if (s !== null) return s;
    if (bx === 3 && by === 2) return x >= 28 && x <= 31 && y >= 17 && y <= 19 ? Tile.Stage : Tile.Ice;
    const h = (bx * 3 + by * 7 + bx * by * 5) % 10;
    if (h < 4) return rnd() < 0.2 ? Tile.Pine : rnd() < 0.12 ? Tile.Ice : Tile.Snow;
    return Tile.Building;
  });
  for (let x = 52; x <= 56; x++) {
    for (const y of [13, 14, 31, 32]) tiles[y * MAP_W + x] = Tile.Wood;
  }
  return tiles;
}

/**
 * Lightning Hills (genHills, play.html line 160): rocks, lightning posts and trees on the green
 * blocks, and a striped wooden stage in the middle block.
 */
export function genHills(): TileMap {
  return generate(2140, (x, y, rnd) => {
    const { bx, by } = blockOf(x, y);
    if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) return Tile.Water;
    const s = street(x, y);
    if (s !== null) return s;
    if (bx === 3 && by === 2) return (x - 27) % 3 === 2 ? Tile.Wood : Tile.Stage;
    const h = (bx * 11 + by * 3 + bx * by * 7) % 10;
    if (h < 4) return rnd() < 0.1 ? Tile.Rock : rnd() < 0.07 ? Tile.Bolt : rnd() < 0.1 ? Tile.Tree : Tile.Grass;
    return Tile.Building;
  });
}

/**
 * Districts five to ten (genNeon to genStar, play.html lines 173 to 250) share one shape: the street
 * grid, a stage block in the middle (with a district pattern of wooden planks), and garden blocks
 * whose props are the district's own. The seeds, hashes and order of random draws are the 2D ones.
 */
function genGarden(seed: number, stage: (x: number, y: number) => boolean, hash: (bx: number, by: number) => number, under: number, garden: (rnd: Rnd) => TileId): TileMap {
  return generate(seed, (x, y, rnd) => {
    const { bx, by } = blockOf(x, y);
    if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) return Tile.Water;
    const s = street(x, y);
    if (s !== null) return s;
    if (bx === 3 && by === 2) return stage(x, y) ? Tile.Wood : Tile.Stage;
    if (hash(bx, by) % 10 < under) return garden(rnd);
    return Tile.Building;
  });
}

/** Neon Night (genNeon): neon sign posts and a few trees in the gardens, a plain stage. */
export function genNeon(): TileMap {
  return genGarden(5150, () => false, (bx, by) => bx * 13 + by * 7 + bx * by * 5, 3, (rnd) => (rnd() < 0.13 ? Tile.Neon : rnd() < 0.07 ? Tile.Tree : Tile.Grass));
}

/** Cloud Harbour (genCloud): cloud puffs and trees, a checkered stage. */
export function genCloud(): TileMap {
  return genGarden(6021, (x, y) => (x + y) % 2 === 1, (bx, by) => bx * 3 + by * 11 + bx * by * 9, 4, (rnd) => (rnd() < 0.14 ? Tile.Cloud : rnd() < 0.05 ? Tile.Tree : Tile.Grass));
}

/** Desert Circuit (genDesert): cacti, palms and rocks, a striped stage. */
export function genDesert(): TileMap {
  return genGarden(7707, (x) => x % 3 === 0, (bx, by) => bx * 9 + by * 5 + bx * by * 11, 5,
    (rnd) => (rnd() < 0.1 ? Tile.Cactus : rnd() < 0.08 ? Tile.Palm : rnd() < 0.04 ? Tile.Rock : Tile.Grass));
}

/** Volcano Valley (genVolcano): lava rocks and plain rocks. */
export function genVolcano(): TileMap {
  return genGarden(8128, (x, y) => (x + 2 * y) % 3 === 0, (bx, by) => bx * 5 + by * 9 + bx * by * 13, 4, (rnd) => (rnd() < 0.14 ? Tile.Lava : rnd() < 0.1 ? Tile.Rock : Tile.Grass));
}

/** Coral Deep (genCoral): corals and rocks. */
export function genCoral(): TileMap {
  return genGarden(9349, (x, y) => (x * y) % 4 === 0, (bx, by) => bx * 7 + by * 3 + bx * by * 17, 4, (rnd) => (rnd() < 0.16 ? Tile.Coral : rnd() < 0.05 ? Tile.Rock : Tile.Grass));
}

/** Star Station (genStar): satellite dishes and rocks. */
export function genStar(): TileMap {
  return genGarden(1010, (x, y) => (x + y) % 3 === 0, (bx, by) => bx * 11 + by * 7 + bx * by * 19, 4, (rnd) => (rnd() < 0.12 ? Tile.Dish : rnd() < 0.05 ? Tile.Rock : Tile.Grass));
}

/** The city block a tile belongs to (blocks are 10 by 9 tiles, offset as in the 2D game). */
export function blockOf(x: number, y: number): { bx: number; by: number } {
  return { bx: Math.floor((x + 4) / 10), by: Math.floor((y + 3) / 9) };
}

export function tileAt(map: TileMap, x: number, y: number): TileId {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return Tile.Water;
  return map[y * MAP_W + x] as TileId;
}

/** Tiles the 2D game treats as solid (SOLID, play.html line 102), among the ones these districts use. */
const SOLID_TILES: ReadonlySet<number> = new Set([Tile.Building, Tile.Water, Tile.Tree, Tile.Palm, Tile.Pine, Tile.Rock, Tile.Bolt, Tile.Neon, Tile.Cloud, Tile.Cactus, Tile.Lava, Tile.Coral, Tile.Dish]);

/** Ground a person can stand on (before props and placed blocks are considered). */
export function isWalkableTile(t: TileId): boolean {
  return !SOLID_TILES.has(t);
}

/** Solid ground features that are drawn as props: trees, palms, pines, rocks, posts and the later districts' props. */
export function isPlantTile(t: TileId): boolean {
  return t === Tile.Tree || t === Tile.Palm || t === Tile.Pine || t === Tile.Rock || t === Tile.Bolt || t >= Tile.Neon;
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

/** The 2D minimap colour of each tile (MINI, play.html line 433), for the district guide's little maps. */
export const MINI_COLORS: Readonly<Record<number, string>> = {
  0: '#6cbf5a', 1: '#4a4a52', 2: '#b0b0c0', 3: '#3b8fd9', 5: '#ff00ff', 6: '#c9c4b8', 7: '#2f7d32', 8: '#9a8f80', 9: '#2f7d32',
  10: '#b98b57', 11: '#f0dca0', 12: '#e4572e', 19: '#eef3f8', 20: '#bfe3ff', 21: '#2f6d4a', 23: '#8a8f9c', 24: '#ffd43b',
  25: '#ff4dd2', 26: '#ffffff', 27: '#2f9e44', 28: '#ff7a00', 29: '#ff8fab', 30: '#cfd3dc',
};
