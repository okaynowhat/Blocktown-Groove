import { Color, Mesh } from 'three';
import { GeometryBuilder, SHADE } from '../render/geometry';
import { placesIn } from '../game/places';
import { corner2d, spotToWorld } from '../game/rivals';
import type { DistrictLook } from '../game/districts';
import { addPlaceProps } from './placeProps';
import { blockyMaterial } from '../render/materials';
import { MAP_H, MAP_W, TILE, Tile, tileAt } from './map';
import { FLOOR_HEIGHT, SPEAKER_HEIGHT, TREE_HEIGHT, hash2, type BuildingBox, type Layout, type Plant } from './layout';
import { COLORS } from './palette';

const WATER_Y = -0.15;
const SEA_SIZE = 700;
/** Paint on the ground (road lines, stage edge) floats this high, so it never flickers into the ground far away. */
export const MARK_Y = 0.03;

/** How one district is drawn: its 2D palette, and whether its streets are icy (Frosty Harbour). */
export interface CityStyle {
  look: DistrictLook;
  slip: boolean;
}

/**
 * A whole district's static city as one merged, vertex-coloured mesh: one draw call. Its
 * geometry is freed when the district is left (the material is shared).
 */
export function buildCityMesh(layout: Layout, style: CityStyle): Mesh {
  const g = new GeometryBuilder();
  addGround(g, layout, style);
  addRoadLines(g, layout);
  for (const b of layout.buildings) addBuilding(g, b, style);
  for (const t of layout.plants) addPlant(g, t);
  for (const t of umbrellas(layout)) addUmbrella(g, t.x, t.y);
  for (const s of layout.speakers) addSpeaker(g, s.x, s.y);
  addPlaceProps(g, Object.fromEntries(placesIn(layout.district).map((p) => [p.id, spotToWorld(corner2d(...p.corner))])));
  addSea(g);
  const mesh = new Mesh(g.build(), blockyMaterial);
  mesh.name = 'city';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function umbrellas(l: Layout): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (tileAt(l.map, tx, ty) === Tile.Umbrella) out.push({ x: tx, y: ty });
  return out;
}

/** Ground colours of the tiles 0.5.0 adds (the 2D drawTile colours, play.html lines 455 to 533). */
const GROUND = {
  sand: '#f0dca0', wood: '#b98b57', woodSeam: '#9c7242', snow: '#eef3f8', ice: '#bfe3ff', iceLine: '#d8efff', rubble: '#9a8f80',
  frostRoad: '#5c6270', frostPave: '#dfe3ea',
} as const;

function addGround(g: GeometryBuilder, l: Layout, style: CityStyle): void {
  const c = new Color();
  // Icy streets look frosted (the 2D D.slip tint), with nothing that moves or slides (C1).
  const road = style.slip ? GROUND.frostRoad : COLORS.road;
  const pave = style.slip ? GROUND.frostPave : COLORS.pavement;
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const t = tileAt(l.map, tx, ty);
      const x0 = tx * TILE;
      const z0 = ty * TILE;
      // A small per-tile brightness change keeps large areas from looking flat.
      const vary = 0.96 + (hash2(tx, ty) % 5) * 0.012;
      switch (t) {
        case Tile.Water:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, WATER_Y, c.set(COLORS.water), 1);
          break;
        case Tile.Stage:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set((tx + ty) % 2 ? COLORS.stageA : COLORS.stageB), 1);
          break;
        case Tile.Road:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(road), vary);
          break;
        case Tile.Pavement:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(pave), vary);
          break;
        case Tile.Sand:
        case Tile.Umbrella:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(GROUND.sand), vary);
          break;
        case Tile.Wood:
          addPlanks(g, x0, z0, c);
          break;
        case Tile.Snow:
        case Tile.Pine:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(GROUND.snow), vary);
          break;
        case Tile.Ice:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(GROUND.ice), vary);
          g.flat(x0 + 0.3, z0 + 0.6, x0 + 1.4, z0 + 0.7, MARK_Y, c.set(GROUND.iceLine), 1);
          break;
        case Tile.Rubble:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(GROUND.rubble), vary);
          break;
        case Tile.Palm:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(ty >= 24 && l.district === 1 ? GROUND.sand : style.look.grass), vary);
          break;
        default:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(style.look.grass), vary);
      }
    }
  }
  addStageEdge(g, l);
}

function addStageEdge(g: GeometryBuilder, l: Layout): void {
  const c = new Color(COLORS.stageEdge);
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (tileAt(l.map, tx, ty) !== Tile.Stage) continue;
      const x0 = tx * TILE;
      const z0 = ty * TILE;
      const y = MARK_Y;
      const w = 0.12;
      if (tileAt(l.map, tx, ty - 1) !== Tile.Stage) g.flat(x0, z0, x0 + TILE, z0 + w, y, c, 1);
      if (tileAt(l.map, tx, ty + 1) !== Tile.Stage) g.flat(x0, z0 + TILE - w, x0 + TILE, z0 + TILE, y, c, 1);
      if (tileAt(l.map, tx - 1, ty) !== Tile.Stage) g.flat(x0, z0, x0 + w, z0 + TILE, y, c, 1);
      if (tileAt(l.map, tx + 1, ty) !== Tile.Stage) g.flat(x0 + TILE - w, z0, x0 + TILE, z0 + TILE, y, c, 1);
    }
  }
}

/** Dashed centre lines between the two lanes of each road, skipping crossings. */
function addRoadLines(g: GeometryBuilder, l: Layout): void {
  const c = new Color(COLORS.roadLine);
  const y = MARK_Y;
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (tileAt(l.map, tx, ty) !== Tile.Road) continue;
      const lx = tx % 10;
      const ly = ty % 9;
      const crossing = (lx === 4 || lx === 5) && (ly === 4 || ly === 5);
      if (crossing) continue;
      if (lx === 4) {
        const x = (tx + 1) * TILE;
        g.flat(x - 0.07, ty * TILE + 0.5, x + 0.07, ty * TILE + 1.5, y, c, 1);
      } else if (ly === 4) {
        const z = (ty + 1) * TILE;
        g.flat(tx * TILE + 0.5, z - 0.07, tx * TILE + 1.5, z + 0.07, y, c, 1);
      }
    }
  }
}

/** A boardwalk tile: wooden planks with dark seams, a little above the water. */
function addPlanks(g: GeometryBuilder, x0: number, z0: number, c: Color): void {
  g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(GROUND.wood), 1);
  for (const dz of [0.45, 0.95, 1.45]) g.flat(x0, z0 + dz, x0 + TILE, z0 + dz + 0.06, MARK_Y, c.set(GROUND.woodSeam), 1);
}

function addBuilding(g: GeometryBuilder, b: BuildingBox, style: CityStyle): void {
  const bld = style.look.bld;
  const color = bld[b.color] ?? bld[0] ?? '#888888';
  g.box(b.x0, 0, b.z0, b.x1, b.height, b.z1, color);
  addParapet(g, b, color);
  // Snow lies on the roofs of an icy district (the 2D white roof edge).
  if (style.slip) g.box(b.x0 + 0.25, b.height, b.z0 + 0.25, b.x1 - 0.25, b.height + 0.12, b.z1 - 0.25, '#ffffff');
  addWindows(g, b);
  const h = hash2(b.x0, b.z0);
  if (h % 3 === 0) {
    // A blocky rooftop unit on some buildings.
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    g.box(cx - 0.6, b.height, cz - 0.5, cx + 0.6, b.height + 0.8, cz + 0.5, COLORS.roof);
  }
}

function addParapet(g: GeometryBuilder, b: BuildingBox, color: string): void {
  const t = 0.25;
  const y0 = b.height;
  const y1 = b.height + 0.4;
  const c = new Color(color).multiplyScalar(0.8);
  g.box(b.x0, y0, b.z0, b.x1, y1, b.z0 + t, c);
  g.box(b.x0, y0, b.z1 - t, b.x1, y1, b.z1, c);
  g.box(b.x0, y0, b.z0 + t, b.x0 + t, y1, b.z1 - t, c);
  g.box(b.x1 - t, y0, b.z0 + t, b.x1, y1, b.z1 - t, c);
}

/** Window quads on all four walls: one per floor for each 2 m of wall. */
function addWindows(g: GeometryBuilder, b: BuildingBox): void {
  const off = 0.03;
  const floors = Math.round(b.height / FLOOR_HEIGHT);
  const dark = new Color(COLORS.window);
  const lit = new Color(COLORS.windowLit);
  for (let f = 0; f < floors; f++) {
    const y0 = f * FLOOR_HEIGHT + (f === 0 ? 0.5 : 1.0);
    const y1 = f * FLOOR_HEIGHT + 2.3;
    for (let x = b.x0; x < b.x1; x += TILE) {
      const c = hash2(x, f * 7 + b.z0) % 7 === 0 ? lit : dark;
      g.quad(x + 0.5, y0, b.z1 + off, x + 1.5, y0, b.z1 + off, x + 1.5, y1, b.z1 + off, x + 0.5, y1, b.z1 + off, c, SHADE.south);
      g.quad(x + 1.5, y0, b.z0 - off, x + 0.5, y0, b.z0 - off, x + 0.5, y1, b.z0 - off, x + 1.5, y1, b.z0 - off, c, SHADE.north);
    }
    for (let z = b.z0; z < b.z1; z += TILE) {
      const c = hash2(z, f * 5 + b.x0) % 7 === 0 ? lit : dark;
      g.quad(b.x1 + off, y0, z + 1.5, b.x1 + off, y0, z + 0.5, b.x1 + off, y1, z + 0.5, b.x1 + off, y1, z + 1.5, c, SHADE.east);
      g.quad(b.x0 - off, y0, z + 0.5, b.x0 - off, y0, z + 1.5, b.x0 - off, y1, z + 1.5, b.x0 - off, y1, z + 0.5, c, SHADE.west);
    }
  }
}

/** A tree, palm, pine, rock or lightning post on its tile (the 2D drawTile shapes, made blocky). */
function addPlant(g: GeometryBuilder, p: Plant): void {
  const cx = (p.x + 0.5) * TILE;
  const cz = (p.y + 0.5) * TILE;
  const h = hash2(p.x, p.y);
  switch (p.kind) {
    case Tile.Palm:
      g.box(cx - 0.18, 0, cz - 0.18, cx + 0.18, 4.2, cz + 0.18, '#8a5a24');
      g.box(cx - 1.4, 4.0, cz - 0.35, cx + 1.4, 4.4, cz + 0.35, '#2f9e44', []);
      g.box(cx - 0.35, 4.0, cz - 1.4, cx + 0.35, 4.4, cz + 1.4, '#2f9e44', []);
      g.box(cx - 0.6, 4.4, cz - 0.6, cx + 0.6, 5, cz + 0.6, '#51cf66');
      break;
    case Tile.Pine:
      g.box(cx - 0.18, 0, cz - 0.18, cx + 0.18, 1, cz + 0.18, '#5c3a21');
      g.box(cx - 1.0, 1, cz - 1.0, cx + 1.0, 2.2, cz + 1.0, '#3a8259', []);
      g.box(cx - 0.7, 2.2, cz - 0.7, cx + 0.7, 3.3, cz + 0.7, '#2f6d4a', []);
      g.box(cx - 0.4, 3.3, cz - 0.4, cx + 0.4, 4.2, cz + 0.4, '#3a8259', []);
      g.box(cx - 0.42, 4.2, cz - 0.42, cx + 0.42, 4.5, cz + 0.42, '#ffffff');
      break;
    case Tile.Rock:
      g.box(cx - 0.8, 0, cz - 0.7, cx + 0.8, 0.8, cz + 0.7, '#8a8f9c');
      g.box(cx - 0.5, 0.8, cz - 0.45, cx + 0.45, 1.3, cz + 0.4, '#a4a9b6');
      break;
    case Tile.Bolt:
      g.box(cx - 0.15, 0, cz - 0.15, cx + 0.15, 2.4, cz + 0.15, '#3a3d4d');
      g.box(cx - 0.45, 2.2, cz - 0.08, cx + 0.45, 3, cz + 0.08, '#5c6078');
      g.box(cx - 0.12, 2.35, cz + 0.08, cx + 0.12, 2.85, cz + 0.12, '#ffd43b');
      break;
    case Tile.Neon: {
      // A steady sign (never flashing), its colour from the 2D neon palette.
      const sign = NEON_COLORS[h % NEON_COLORS.length] ?? NEON_COLORS[0];
      g.box(cx - 0.12, 0, cz - 0.12, cx + 0.12, 2.2, cz + 0.12, '#22252e');
      g.box(cx - 0.7, 2.2, cz - 0.1, cx + 0.7, 3, cz + 0.1, sign);
      break;
    }
    case Tile.Cloud:
      g.box(cx - 0.1, 0, cz - 0.1, cx + 0.1, 1, cz + 0.1, '#b9d4ee');
      g.box(cx - 0.9, 1, cz - 0.7, cx + 0.9, 1.9, cz + 0.7, '#ffffff', []);
      g.box(cx - 0.5, 1.9, cz - 0.45, cx + 0.6, 2.4, cz + 0.45, '#f2f6fb');
      break;
    case Tile.Cactus:
      g.box(cx - 0.25, 0, cz - 0.25, cx + 0.25, 2.4, cz + 0.25, '#2f9e44');
      g.box(cx - 0.8, 1, cz - 0.15, cx - 0.25, 1.3, cz + 0.15, '#2f9e44', []);
      g.box(cx - 0.8, 1.3, cz - 0.15, cx - 0.55, 1.9, cz + 0.15, '#37b24d');
      g.box(cx + 0.25, 1.4, cz - 0.15, cx + 0.7, 1.7, cz + 0.15, '#2f9e44', []);
      break;
    case Tile.Lava:
      // A dark rock with a steady warm glow in its cracks (no pulsing).
      g.box(cx - 0.8, 0, cz - 0.7, cx + 0.8, 0.9, cz + 0.7, '#3f3a44');
      g.box(cx - 0.55, 0.9, cz - 0.15, cx + 0.5, 0.96, cz + 0.15, '#ff7a00', []);
      g.box(cx - 0.4, 0.9, cz - 0.4, cx + 0.35, 1.4, cz + 0.35, '#5c4a4a');
      break;
    case Tile.Coral:
      g.box(cx - 0.15, 0, cz - 0.15, cx + 0.15, 1.6, cz + 0.15, '#ff8fab');
      g.box(cx - 0.7, 0.6, cz - 0.12, cx - 0.15, 0.85, cz + 0.12, '#ff8fab', []);
      g.box(cx - 0.7, 0.85, cz - 0.12, cx - 0.45, 1.3, cz + 0.12, '#ffa8c0');
      g.box(cx + 0.15, 0.9, cz - 0.12, cx + 0.6, 1.1, cz + 0.12, '#ff8fab', []);
      g.box(cx + 0.35, 1.1, cz - 0.12, cx + 0.6, 1.8, cz + 0.12, '#ffa8c0');
      break;
    case Tile.Dish:
      g.box(cx - 0.12, 0, cz - 0.12, cx + 0.12, 1.4, cz + 0.12, '#8a93a3');
      g.box(cx - 0.8, 1.4, cz - 0.8, cx + 0.8, 1.55, cz + 0.8, '#cfd3dc', []);
      g.box(cx - 0.06, 1.55, cz - 0.06, cx + 0.06, 2.1, cz + 0.06, '#f7931a');
      break;
    default:
      addTree(g, p.x, p.y, h);
  }
}

const NEON_COLORS = ['#ff4dd2', '#39ff88', '#00e5ff', '#ffd43b'] as const;

const UMBRELLA_COLORS = [['#ff4d6d', '#ffffff'], ['#4dabf7', '#ffffff'], ['#ffd43b', '#ff8a3d']] as const;

/** A beach umbrella: a pole and a striped square shade above head height (people walk under it, as in 2D). */
function addUmbrella(g: GeometryBuilder, tx: number, ty: number): void {
  const cx = (tx + 0.5) * TILE;
  const cz = (ty + 0.5) * TILE;
  const pair = UMBRELLA_COLORS[hash2(tx, ty) % UMBRELLA_COLORS.length] ?? UMBRELLA_COLORS[0];
  const a = pair[0];
  const b = pair[1];
  g.box(cx - 0.05, 0, cz - 0.05, cx + 0.05, 2.4, cz + 0.05, '#e9e4d0');
  g.box(cx - 0.9, 2.4, cz - 0.9, cx, 2.55, cz, a, []);
  g.box(cx, 2.4, cz, cx + 0.9, 2.55, cz + 0.9, a, []);
  g.box(cx, 2.4, cz - 0.9, cx + 0.9, 2.55, cz, b, []);
  g.box(cx - 0.9, 2.4, cz, cx, 2.55, cz + 0.9, b, []);
}

function addTree(g: GeometryBuilder, tx: number, ty: number, h: number): void {
  const cx = (tx + 0.5) * TILE;
  const cz = (ty + 0.5) * TILE;
  const leaves = COLORS.leaves[h % COLORS.leaves.length] ?? COLORS.leaves[0];
  g.box(cx - 0.2, 0, cz - 0.2, cx + 0.2, 1.6, cz + 0.2, COLORS.trunk);
  g.box(cx - 0.9, 1.4, cz - 0.9, cx + 0.9, 3.1, cz + 0.9, leaves, []);
  g.box(cx - 0.55, 3.1, cz - 0.55, cx + 0.55, TREE_HEIGHT, cz + 0.55, leaves);
}

function addSpeaker(g: GeometryBuilder, tx: number, ty: number): void {
  const cx = (tx + 0.5) * TILE;
  const cz = (ty + 0.5) * TILE;
  g.box(cx - 0.6, 0, cz - 0.5, cx + 0.6, SPEAKER_HEIGHT, cz + 0.5, COLORS.speaker);
  const cone = new Color(COLORS.speakerCone);
  for (const y of [0.7, 1.7]) {
    g.quad(cx - 0.35, y - 0.35, cz + 0.52, cx + 0.35, y - 0.35, cz + 0.52, cx + 0.35, y + 0.35, cz + 0.52, cx - 0.35, y + 0.35, cz + 0.52, cone, 1);
  }
}

/** Open water around the city, out past the fog. */
function addSea(g: GeometryBuilder): void {
  const c = new Color(COLORS.water);
  const w = MAP_W * TILE;
  const h = MAP_H * TILE;
  const s = SEA_SIZE / 2;
  const cx = w / 2;
  const cz = h / 2;
  // Four strips around the map so the sea does not overlap the city ground.
  g.flat(cx - s, cz - s, cx + s, 0, WATER_Y, c, 1);
  g.flat(cx - s, h, cx + s, cz + s, WATER_Y, c, 1);
  g.flat(cx - s, 0, 0, h, WATER_Y, c, 1);
  g.flat(w, 0, cx + s, h, WATER_Y, c, 1);
}
