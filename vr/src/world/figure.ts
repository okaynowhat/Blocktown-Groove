import { Color, Group, Mesh } from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import type { Look } from '../game/rivals';
import type { ItemId } from '../game/items';

/** Size of one 2D drawing unit in metres; a figure is about 13 units tall. */
const U = 0.125;
const EYE = '#222222';
const SHOE = '#1a1a1a';

/**
 * Outfit colours as the 2D guy() draws them (play.html lines 2601 to 2680). The crown is drawn
 * in #ffcf33 there (its icon colour is different); the jacket recolours the body.
 */
const OUTFIT = {
  capTop: '#19d3da', capBrim: '#0fa3a9', shades: '#15131c', shadesDot: '#ffd43b', jacket: '#12a39a', jacketBand: '#ffd43b',
  shoes: '#ffcf33', crown: '#ffcf33', phonesBand: '#444444', phonesCup: '#ff4d6d', cape: '#7c3aed', pack: '#ff8a3d',
  packFlame: '#ffd43b', party: ['#ff6fb5', '#ffd43b', '#4dabf7'], visor: '#00e5ff',
} as const;

/** How tall each hair style is (top of the head is 12.2 units). */
const HAIR_TOP = [12.2, 12.9, 14.4, 12.9] as const;

type BoxFn = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) => void;

/**
 * A blocky character in the style of the 2D guy(): shoes, legs, body, arms, hands, head with
 * eyes, one of four hair styles, and whatever outfit pieces it wears, all in one mesh (one draw
 * call per character). Faces +Z.
 */
export function buildFigureMesh(look: Look, worn: readonly ItemId[] = []): Mesh {
  const g = new GeometryBuilder();
  const b: BoxFn = (x0, y0, z0, x1, y1, z1, c) => g.box(x0 * U, y0 * U, z0 * U, x1 * U, y1 * U, z1 * U, c);
  const has = (k: ItemId) => worn.includes(k);
  const shoe = has('shoes') ? OUTFIT.shoes : SHOE;
  const shirt = has('jacket') ? OUTFIT.jacket : look.shirt;
  // Legs and shoes
  b(-2, 0, -1, -0.4, 1, 1.4, shoe);
  b(0.4, 0, -1, 2, 1, 1.4, shoe);
  b(-1.9, 1, -0.8, -0.5, 4.2, 0.8, look.pants);
  b(0.5, 1, -0.8, 1.9, 4.2, 0.8, look.pants);
  // Body, arms and hands
  b(-3, 4, -1.3, 3, 8.2, 1.3, shirt);
  b(-4, 4.6, -0.6, -3, 8, 0.6, shirt);
  b(3, 4.6, -0.6, 4, 8, 0.6, shirt);
  b(-4.1, 3.4, -0.6, -2.9, 4.6, 0.6, look.skin);
  b(2.9, 3.4, -0.6, 4.1, 4.6, 0.6, look.skin);
  // Head and eyes
  b(-2, 8.2, -2, 2, 12.2, 2, look.skin);
  const eye = new Color(EYE);
  for (const x of [-1.3, 0.5]) {
    g.quad(x * U, 9.7 * U, 2.02 * U, (x + 0.8) * U, 9.7 * U, 2.02 * U, (x + 0.8) * U, 10.5 * U, 2.02 * U, x * U, 10.5 * U, 2.02 * U, eye, 1);
  }
  addHair(b, look);
  addOutfit(b, look, has);
  const mesh = new Mesh(g.build(), blockyMaterial);
  mesh.name = 'figure';
  return mesh;
}

function addHair(b: BoxFn, look: Look): void {
  const c = look.hairColor;
  switch (look.hair) {
    case 1:
      b(-2.1, 12.2, -2.1, 2.1, 12.9, 2.1, c);
      b(-2.1, 10, -2.1, 2.1, 12.2, -1.6, c);
      break;
    case 2:
      b(-2.1, 12.2, -2.1, 2.1, 14.4, 2.1, c);
      b(-2.1, 10, -2.1, 2.1, 12.2, -1.6, c);
      break;
    case 3:
      b(-2.5, 12.2, -2.3, 2.5, 12.9, 2.3, c);
      b(-2.7, 8.6, -2.3, -2, 12.2, 1.2, c);
      b(2, 8.6, -2.3, 2.7, 12.2, 1.2, c);
      b(-2, 8.6, -2.3, 2, 12.2, -1.8, c);
      break;
    default:
      break;
  }
}

/** Outfit pieces, stacked on the head in the 2D order: headphones, cap, party hat, crown. */
function addOutfit(b: BoxFn, look: Look, has: (k: ItemId) => boolean): void {
  if (has('cape')) b(-3.7, 1.4, -1.65, 3.7, 8, -1.35, OUTFIT.cape);
  if (has('pack')) {
    b(-1.6, 4.2, -2.6, 1.6, 7.6, -1.3, OUTFIT.pack);
    b(-1, 3.3, -2.3, 1, 4.2, -1.5, OUTFIT.packFlame);
  }
  if (has('jacket')) b(-3.05, 5.7, -1.35, 3.05, 6.5, 1.35, OUTFIT.jacketBand);
  if (has('shades')) {
    b(-2.2, 9.7, 2, 2.2, 10.9, 2.2, OUTFIT.shades);
    b(1.1, 10.1, 2.2, 1.6, 10.6, 2.25, OUTFIT.shadesDot);
  }
  if (has('visor')) b(-2.2, 9.6, 2, 2.2, 10.9, 2.25, OUTFIT.visor);
  let top: number = HAIR_TOP[look.hair];
  if (has('phones')) {
    b(-2.4, top, -0.3, 2.4, top + 0.5, 0.3, OUTFIT.phonesBand);
    b(-2.9, 9.4, -0.9, -2, 11.3, 0.9, OUTFIT.phonesCup);
    b(2, 9.4, -0.9, 2.9, 11.3, 0.9, OUTFIT.phonesCup);
    top += 0.5;
  }
  if (has('cap')) {
    b(-2.2, 11.7, -2.2, 2.2, 13.4, 2.2, OUTFIT.capTop);
    b(-1.8, 11.7, 2.2, 1.8, 12.1, 3.6, OUTFIT.capBrim);
    top = Math.max(top, 13.4);
  }
  if (has('party')) {
    const [c0, c1, c2] = OUTFIT.party;
    b(-1.3, top, -1.3, 1.3, top + 1.2, 1.3, c0);
    b(-0.9, top + 1.2, -0.9, 0.9, top + 2.3, 0.9, c1);
    b(-0.45, top + 2.3, -0.45, 0.45, top + 3.4, 0.45, c2);
    top += 3.4;
  }
  if (has('crown')) {
    b(-2, top, -2, 2, top + 1, 2, OUTFIT.crown);
    for (const x of [-2, -0.45, 1.1]) b(x, top + 1, -0.45, x + 0.9, top + 1.9, 0.45, OUTFIT.crown);
  }
}

export type DancePose = 'idle' | 'left' | 'down' | 'up' | 'right';

/** A character in the world: body mesh inside a group, with idle bob and simple dance poses. */
export class Figure {
  readonly group = new Group();
  /** Not readonly geometry: dress() swaps it when the outfit changes. */
  readonly body: Mesh;
  private pose: DancePose = 'idle';
  private poseStart = 0;
  private readonly phase: number;

  private look: Look;
  private worn: readonly ItemId[] = [];

  constructor(look: Look, worn: readonly ItemId[] = []) {
    this.look = look;
    this.worn = [...worn];
    this.body = buildFigureMesh(look, this.worn);
    this.group.add(this.body);
    this.phase = (look.shirt.charCodeAt(1) % 10) / 3;
  }

  /** Changes the look and outfit, rebuilding the mesh only if something differs. */
  dress(look: Look, worn: readonly ItemId[]): void {
    const same = look.skin === this.look.skin && look.shirt === this.look.shirt && look.pants === this.look.pants
      && look.hair === this.look.hair && look.hairColor === this.look.hairColor
      && worn.length === this.worn.length && worn.every((w) => this.worn.includes(w));
    if (same) return;
    this.look = look;
    this.worn = [...worn];
    const old = this.body.geometry;
    this.body.geometry = buildFigureMesh(look, this.worn).geometry;
    old.dispose();
  }

  get wearing(): readonly ItemId[] {
    return this.worn;
  }

  setPose(p: DancePose, now: number): void {
    this.pose = p;
    this.poseStart = now;
  }

  /** Gentle idle bob, or a short move like the 2D poses (slide, squat, jump, spin). */
  update(now: number): void {
    const b = this.body;
    const ph = Math.min(1, (now - this.poseStart) / 0.4);
    const s = Math.sin(ph * Math.PI);
    b.position.set(0, 0.03 * Math.sin(now * 2.4 + this.phase) + 0.03, 0);
    b.rotation.set(0, 0, 0);
    b.scale.set(1, 1, 1);
    if (ph >= 1) return;
    switch (this.pose) {
      case 'left': b.position.x = -0.35 * s; break;
      case 'right': b.rotation.y = ph * Math.PI * 2; break;
      case 'up': b.position.y += 0.4 * s; break;
      case 'down': b.scale.y = 1 - 0.15 * s; break;
      default: break;
    }
  }
}
