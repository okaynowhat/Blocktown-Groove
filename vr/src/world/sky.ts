import { BackSide, BufferAttribute, Color, Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { GeometryBuilder } from '../render/geometry';
import { skyMaterial } from '../render/materials';
import { hash2 } from './layout';
import { COLORS } from './palette';

export const SKY_RADIUS = 420;

type Mood = 'night' | 'sky' | 'ember' | 'sea' | 'space' | null;

/** Gradient sky dome plus a few blocky clouds (or steady stars at night and in space). Follows the player so it never gets closer. */
export function buildSky(look: { skyTop: string; skyHorizon: string }, mood: Mood = null): Group {
  const group = new Group();
  group.name = 'sky';
  const geo = new SphereGeometry(SKY_RADIUS, 24, 12);
  geo.setAttribute('color', new BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3), 3));
  const dome = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
  dome.name = 'dome';
  dome.renderOrder = -1;
  group.add(dome);
  group.add(buildClouds());
  group.add(buildStars());
  paintSky(group, look, mood);
  return group;
}

/** Recolours the dome for a district (in place: nothing is allocated on the GPU again but the colours). */
export function paintSky(sky: Group, look: { skyTop: string; skyHorizon: string }, mood: Mood = null): void {
  const dome = sky.getObjectByName('dome') as Mesh | undefined;
  if (!dome) return;
  // Clouds in daylight; steady stars (they never twinkle) at night and in space; under the sea neither.
  const clouds = sky.getObjectByName('clouds');
  const stars = sky.getObjectByName('stars');
  if (clouds) clouds.visible = mood !== 'night' && mood !== 'space' && mood !== 'sea';
  if (stars) stars.visible = mood === 'night' || mood === 'space';
  const pos = dome.geometry.getAttribute('position');
  const col = dome.geometry.getAttribute('color') as BufferAttribute;
  const top = new Color(look.skyTop);
  const horizon = new Color(look.skyHorizon);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, pos.getY(i) / SKY_RADIUS);
    c.copy(horizon).lerp(top, Math.pow(h, 0.6));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

/** About two hundred small, steady stars over the upper sky (one draw call). */
function buildStars(): Mesh {
  const g = new GeometryBuilder();
  for (let i = 0; i < 200; i++) {
    const h = hash2(i * 13 + 5, i * 29 + 7);
    const a = (h % 6283) / 1000;
    const e = 0.15 + ((h >> 4) % 1000) / 1000 * 1.3;
    const r = SKY_RADIUS * 0.9;
    const x = Math.cos(a) * Math.cos(e) * r;
    const z = Math.sin(a) * Math.cos(e) * r;
    const y = Math.sin(e) * r;
    const s = 0.6 + (h % 3) * 0.4;
    g.box(x - s, y - s, z - s, x + s, y + s, z + s, i % 7 === 0 ? '#ffe9a8' : '#ffffff', []);
  }
  const m = new Mesh(g.build(), skyMaterial);
  m.name = 'stars';
  m.visible = false;
  return m;
}

function buildClouds(): Mesh {
  const g = new GeometryBuilder();
  for (let i = 0; i < 14; i++) {
    const h = hash2(i * 17 + 3, i * 31 + 11);
    const a = (i / 14) * Math.PI * 2 + (h % 100) / 100;
    const r = 180 + (h % 120);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = 70 + (h % 40);
    const w = 18 + (h % 16);
    g.box(x - w, y, z - w * 0.4, x + w, y + 6, z + w * 0.4, COLORS.cloud, []);
    g.box(x - w * 0.4, y + 6, z - w * 0.3, x + w * 0.5, y + 11, z + w * 0.3, COLORS.cloud);
  }
  const m = new Mesh(g.build(), skyMaterial);
  m.name = 'clouds';
  return m;
}
