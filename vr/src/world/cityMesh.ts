import { Color, Mesh } from 'three';
import { GeometryBuilder, SHADE } from '../render/geometry';
import { PLACES } from '../game/places';
import { corner2d, spotToWorld } from '../game/rivals';
import { addPlaceProps } from './placeProps';
import { blockyMaterial } from '../render/materials';
import { MAP_H, MAP_W, TILE, Tile, tileAt } from './map';
import { FLOOR_HEIGHT, SPEAKER_HEIGHT, TREE_HEIGHT, hash2, type BuildingBox, type Layout } from './layout';
import { BUILDING_COLORS, COLORS } from './palette';

const WATER_Y = -0.15;
const SEA_SIZE = 700;
/** Paint on the ground (road lines, stage edge) floats this high, so it never flickers into the ground far away. */
export const MARK_Y = 0.03;

/** The whole static city as one merged, vertex-coloured mesh: one draw call. */
export function buildCityMesh(layout: Layout): Mesh {
  const g = new GeometryBuilder();
  addGround(g, layout);
  addRoadLines(g, layout);
  for (const b of layout.buildings) addBuilding(g, b);
  for (const t of layout.trees) addTree(g, t.x, t.y);
  for (const s of layout.speakers) addSpeaker(g, s.x, s.y);
  addPlaceProps(g, Object.fromEntries(PLACES.map((p) => [p.id, spotToWorld(corner2d(...p.corner))])));
  addSea(g);
  const mesh = new Mesh(g.build(), blockyMaterial);
  mesh.name = 'city';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function addGround(g: GeometryBuilder, l: Layout): void {
  const c = new Color();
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
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(COLORS.road), vary);
          break;
        case Tile.Pavement:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(COLORS.pavement), vary);
          break;
        default:
          g.flat(x0, z0, x0 + TILE, z0 + TILE, 0, c.set(COLORS.grass), vary);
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

function addBuilding(g: GeometryBuilder, b: BuildingBox): void {
  const color = BUILDING_COLORS[b.color] ?? BUILDING_COLORS[0];
  g.box(b.x0, 0, b.z0, b.x1, b.height, b.z1, color);
  addParapet(g, b);
  addWindows(g, b);
  const h = hash2(b.x0, b.z0);
  if (h % 3 === 0) {
    // A blocky rooftop unit on some buildings.
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    g.box(cx - 0.6, b.height, cz - 0.5, cx + 0.6, b.height + 0.8, cz + 0.5, COLORS.roof);
  }
}

function addParapet(g: GeometryBuilder, b: BuildingBox): void {
  const t = 0.25;
  const y0 = b.height;
  const y1 = b.height + 0.4;
  const c = new Color(BUILDING_COLORS[b.color] ?? BUILDING_COLORS[0]).multiplyScalar(0.8);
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

function addTree(g: GeometryBuilder, tx: number, ty: number): void {
  const cx = (tx + 0.5) * TILE;
  const cz = (ty + 0.5) * TILE;
  const leaves = COLORS.leaves[hash2(tx, ty) % COLORS.leaves.length] ?? COLORS.leaves[0];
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
