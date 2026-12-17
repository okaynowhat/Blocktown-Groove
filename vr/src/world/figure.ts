import { Color, Group, Mesh } from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import type { Look } from '../game/rivals';
import type { WornId } from '../game/items';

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
  // The Block Academy pieces (guy(), play.html lines 2610 to 2659).
  gown: '#22252e', gownTrim: '#f7931a', hoodie: '#f7931a', hoodieMark: '#ffffff', hood: '#d97d0f',
  starcape: '#1b1f3a', starGold: '#ffd43b', starWhite: '#ffffff', sash: '#f7931a', sashPin: '#ffd43b',
  medalRibbon: '#4dabf7', medal: '#ffd43b', medalCore: '#f7931a', laurel: '#2f9e44', laurelLight: '#51cf66',
  // Districts two to four (guy(), play.html lines 2610 to 2679).
  straw: '#e8c36a', strawBand: '#e4572e', lei: ['#ff6fb5', '#ffd43b', '#ffffff', '#ff6fb5', '#ffd43b'], palm: '#2f9e44', palmLeaf: '#8ce99a',
  sandals: '#4dabf7', shell: '#ff8fab', shellTip: '#ffffff', beanie: '#e4572e', beanieBand: '#ffffff', scarf: '#d62828', scarfStripe: '#ffffff',
  parka: '#4dabf7', parkaCollar: '#ffffff', parkaLine: '#3a8fd9', skates: '#cfd3dc', blade: '#8a93a3', icecrown: '#9fd0f2', iceTip: '#ffffff',
  miner: '#ffd43b', minerBrim: '#e8a800', minerLamp: '#ffffff', keyChain: '#cfd3dc', key: '#ffd43b', vest: '#3a3d4d', vestBolt: '#ffd43b',
  boots: '#f7931a', blockcrown: '#f7931a', blockLight: '#ffb454', blockSeam: '#d97d0f', stormcape: '#1f3a6e', stormBand: '#ffd43b',
} as const;

/** How tall each hair style is (top of the head is 12.2 units). */
const HAIR_TOP = [12.2, 12.9, 14.4, 12.9] as const;

type BoxFn = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) => void;

/**
 * A blocky character in the style of the 2D guy(): shoes, legs, body, arms, hands, head with
 * eyes, one of four hair styles, and whatever outfit pieces it wears, all in one mesh (one draw
 * call per character). Faces +Z.
 */
export function buildFigureMesh(look: Look, worn: readonly WornId[] = []): Mesh {
  const g = new GeometryBuilder();
  const b: BoxFn = (x0, y0, z0, x1, y1, z1, c) => g.box(x0 * U, y0 * U, z0 * U, x1 * U, y1 * U, z1 * U, c);
  const has = (k: WornId) => worn.includes(k);
  // Shoes and body colours in the 2D order of priority (guy(), play.html line 2610).
  const shoe = LATER_SHOES.find(([k]) => has(k))?.[1]
    ?? (has('boots') ? OUTFIT.boots : has('skates') ? OUTFIT.skates : has('sandals') ? OUTFIT.sandals : has('shoes') ? OUTFIT.shoes : SHOE);
  const shirt = has('gown') ? OUTFIT.gown : has('hoodie') ? OUTFIT.hoodie : LATER_BODIES.find(([k]) => has(k))?.[1]
    ?? (has('parka') ? OUTFIT.parka : has('palm') ? OUTFIT.palm : has('jacket') ? OUTFIT.jacket : look.shirt);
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
function addOutfit(b: BoxFn, look: Look, has: (k: WornId) => boolean): void {
  addAcademy(b, has);
  addDistrictWear(b, has);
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
  // Hats from the other districts sit on the head like the cap (guy() lines 65 to 67).
  if (has('miner')) {
    b(-2.4, 11.6, -2.4, 2.4, 13.2, 2.4, OUTFIT.miner);
    b(-2.8, 11.3, -2.8, 2.8, 11.9, 2.8, OUTFIT.minerBrim);
    b(-0.6, 12.6, 2.4, 0.6, 13.6, 2.6, OUTFIT.minerLamp);
    top = Math.max(top, 13.6);
  }
  if (has('beanie')) {
    b(-2.2, 11.6, -2.2, 2.2, 13.3, 2.2, OUTFIT.beanie);
    b(-2.3, 11.5, -2.3, 2.3, 12.2, 2.3, OUTFIT.beanieBand);
    b(-0.6, 13.2, -0.6, 0.6, 14.4, 0.6, OUTFIT.beanieBand);
    top = Math.max(top, 14.4);
  }
  if (has('straw')) {
    b(-3.3, top - 0.3, -3.3, 3.3, top + 0.5, 3.3, OUTFIT.straw);
    b(-2, top + 0.5, -2, 2, top + 1.9, 2, OUTFIT.straw);
    b(-2.05, top + 0.9, -2.05, 2.05, top + 1.3, 2.05, OUTFIT.strawBand);
    top += 1.9;
  }
  if (has('crown')) {
    b(-2, top, -2, 2, top + 1, 2, OUTFIT.crown);
    for (const x of [-2, -0.45, 1.1]) b(x, top + 1, -0.45, x + 0.9, top + 1.9, 0.45, OUTFIT.crown);
  }
  if (has('blockcrown')) {
    b(-1.6, top, -1.6, 1.6, top + 2.2, 1.6, OUTFIT.blockcrown);
    b(-1.65, top + 1.7, -1.65, 1.65, top + 2.2, 1.65, OUTFIT.blockLight);
    b(-0.2, top + 0.2, 1.6, 0.2, top + 1.7, 1.66, OUTFIT.blockSeam);
    top += 2.2;
  }
  if (has('icecrown')) {
    b(-2, top, -2, 2, top + 1, 2, OUTFIT.icecrown);
    b(-2, top + 1, -0.45, -1.1, top + 2.2, 0.45, OUTFIT.icecrown);
    b(-0.45, top + 1, -0.45, 0.45, top + 2.6, 0.45, OUTFIT.iceTip);
    b(1.1, top + 1, -0.45, 2, top + 2.2, 0.45, OUTFIT.icecrown);
  }
  top = addLaterHeadwear(b, has, top);
  if (has('shell')) {
    b(-2, top, -2, 2, top + 1, 2, OUTFIT.shell);
    b(-2, top + 1, -0.45, -1.1, top + 1.9, 0.45, OUTFIT.shell);
    b(-0.45, top + 1, -0.45, 0.45, top + 2.2, 0.45, OUTFIT.shellTip);
    b(1.1, top + 1, -0.45, 2, top + 1.9, 0.45, OUTFIT.shell);
  }
}

/**
 * Districts five to ten (guy(), play.html lines 2610 to 2690), as 2D rectangles: x, then y and
 * height in 2D units upwards from the feet as negative numbers (the 2D canvas), width and height.
 */
type Rect2d = readonly [number, number, number, number, string];

/** Body and shoe colours of the later suits and shoes, in the 2D order of priority (after gown and hoodie). */
const LATER_BODIES: readonly (readonly [WornId, string])[] = [
  ['spacesuit', '#e8ecf2'], ['wetsuit', '#1f6f8c'], ['ashcoat', '#3f3a44'], ['racesuit', '#e4572e'], ['flightj', '#8b5a2b'], ['lightj', '#1b1d3a'],
];
const LATER_SHOES: readonly (readonly [WornId, string])[] = [
  ['moonboots', '#cfd3dc'], ['fins', '#ffd43b'], ['lavaboots', '#ff7a00'], ['dshoes', '#f2f2f2'], ['windboots', '#4dabf7'], ['glowkicks', '#39ff88'],
];

/** Suit details on the front of the body (only the first suit worn shows them, as in 2D). */
const SUIT_DETAILS: readonly (readonly [WornId, readonly Rect2d[]])[] = [
  ['spacesuit', [[-3, -6.4, 6, 0.5, '#f7931a'], [-1.1, -7.6, 2.2, 1.6, '#3a4a7a'], [-0.8, -7.3, 0.5, 0.5, '#51cf66'], [0.2, -7.3, 0.5, 0.5, '#ff4d6d']]],
  ['wetsuit', [[-3, -6.2, 6, 0.4, '#ffd43b'], [-0.3, -8, 0.6, 4.2, '#14506a'], [-3, -4.3, 6, 0.5, '#14506a']]],
  ['ashcoat', [[-3, -8.5, 6, 0.9, '#2f2b33'], [-3, -4.4, 6, 0.6, '#ff7a00'], [-0.3, -7.4, 0.6, 0.6, '#ffd43b'], [-0.3, -6.2, 0.6, 0.6, '#ffd43b'], [-0.3, -5, 0.6, 0.6, '#ffd43b']]],
  ['racesuit', [[-3, -6.4, 6, 0.5, '#ffffff'], [-0.3, -8, 0.6, 4.2, '#ffd43b'], [-3, -4.3, 6, 0.5, '#22252e']]],
  ['flightj', [[-3, -8.5, 6, 0.9, '#f2e6c8'], [-2.3, -6.7, 1.1, 1.1, '#f7931a'], [-0.2, -7.6, 0.4, 3.8, '#6b4420']]],
  ['lightj', [[-3, -7.3, 6, 0.45, '#00e5ff'], [-3, -6.2, 6, 0.45, '#ff4dd2'], [-3, -5.1, 6, 0.45, '#39ff88']]],
];
const DSCARF: readonly Rect2d[] = [[-2.3, -8.4, 4.6, 1, '#f2e6c8'], [-2.3, -7.5, 1, 2.2, '#e8b87a'], [-1.1, -8.4, 0.6, 1, '#e8b87a'], [0.6, -8.4, 0.6, 1, '#e8b87a']];
const EYEWEAR: readonly (readonly [WornId, readonly Rect2d[]])[] = [
  ['starvisor', [[-2.4, -11.2, 4.8, 1.5, '#22252e'], [-2, -10.9, 4, 0.9, '#b06cff'], [-1.4, -10.8, 0.5, 0.4, '#ffffff'], [0.9, -10.5, 0.4, 0.3, '#ffffff']]],
  ['divemask', [[-2.5, -11.4, 5, 1.8, '#22252e'], [-2, -11, 4, 1.1, '#8fe3ff'], [-1.6, -10.8, 0.8, 0.4, '#ffffff']]],
  ['heatgog', [[-2.4, -11.2, 4.8, 1.5, '#2f2b33'], [-1.9, -10.9, 1.6, 0.9, '#ff7a00'], [0.3, -10.9, 1.6, 0.9, '#ff7a00']]],
  ['goggles', [[-2.4, -11.2, 4.8, 1.5, '#cfd3dc'], [-1.9, -10.9, 1.6, 0.9, '#4dabf7'], [0.3, -10.9, 1.6, 0.9, '#4dabf7']]],
  ['specs', [[-2.3, -11, 2, 1.3, '#ff4dd2'], [0.3, -11, 2, 1.3, '#00e5ff'], [-0.3, -10.6, 0.6, 0.35, '#ffffff']]],
];
const HEADWEAR: readonly (readonly [WornId, number, readonly Rect2d[]])[] = [
  ['spacehelm', 14.4, [[-2.7, -13.6, 5.4, 2, '#e8ecf2'], [-3, -12, 0.9, 3.4, '#e8ecf2'], [2.1, -12, 0.9, 3.4, '#e8ecf2'], [-2.7, -12.1, 5.4, 0.4, '#f7931a'], [-0.3, -14.4, 0.6, 0.9, '#8a93a3']]],
  ['divecap', 13.3, [[-2.3, -13.3, 4.6, 1.8, '#1f6f8c'], [-2.3, -12, 4.6, 0.45, '#ffd43b']]],
  ['lavahat', 13.9, [[-2.5, -13.5, 5, 2, '#3f3a44'], [-3.1, -11.9, 6.2, 0.6, '#3f3a44'], [-2.5, -12.3, 5, 0.4, '#ff7a00'], [-0.5, -13.9, 1, 0.8, '#ffd43b']]],
  ['rhelmet', 13.6, [[-2.5, -13.6, 5, 2.4, '#e4572e'], [-0.4, -13.6, 0.8, 2.4, '#ffffff'], [-2.8, -11.5, 0.8, 2.6, '#e4572e'], [2, -11.5, 0.8, 2.6, '#e4572e']]],
  ['aviator', 13.3, [[-2.3, -13.3, 4.6, 1.9, '#8b5a2b'], [-2.8, -12, 0.8, 3.2, '#8b5a2b'], [2, -12, 0.8, 3.2, '#8b5a2b'], [-2.3, -11.9, 4.6, 0.5, '#f2e6c8']]],
  ['glowcap', 13.4, [[-2.2, -13.4, 4.4, 1.7, '#ff4dd2'], [1, -12.3, 2.8, 0.6, '#00e5ff'], [-2.2, -12.5, 4.4, 0.4, '#39ff88']]],
];
/** The crowns: their 2D height above the head, then their rectangles relative to that height (zy = top - height). */
const LATER_CROWNS: readonly (readonly [WornId, number, readonly Rect2d[]])[] = [
  ['starcrown', 2, [[-2, 1, 4, 1, '#ffd43b'], [-2, 0.2, 0.9, 1, '#ffd43b'], [-0.45, -0.7, 0.9, 1.9, '#ffffff'], [1.1, 0.2, 0.9, 1, '#ffd43b'], [-0.2, 1.2, 0.4, 0.5, '#4dabf7']]],
  ['pearlcrown', 1.9, [[-2, 0.8, 4, 1, '#bfeef0'], [-2, 0, 0.9, 1, '#ffffff'], [-0.45, -0.5, 0.9, 1.5, '#ff8fab'], [1.1, 0, 0.9, 1, '#ffffff']]],
  ['firecrown', 2.1, [[-2, 1, 4, 1, '#c4552d'], [-2, 0, 0.9, 1.2, '#ff7a00'], [-0.45, -0.8, 0.9, 2, '#ffd43b'], [1.1, 0, 0.9, 1.2, '#ff7a00'], [-1.7, -0.5, 0.4, 0.6, '#ffd43b'], [1.3, -0.5, 0.4, 0.6, '#ffd43b']]],
  ['suncrown', 1.9, [[-2, 0.8, 4, 1, '#ffb300'], [-2, 0, 0.9, 1, '#ffb300'], [-0.45, -0.6, 0.9, 1.6, '#ff7a00'], [1.1, 0, 0.9, 1, '#ffb300'], [-0.2, 1, 0.4, 0.5, '#ffe680']]],
  ['skycrown', 1.9, [[-2, 0.8, 4, 1, '#ffffff'], [-2, 0, 0.9, 1, '#4dabf7'], [-0.45, -0.5, 0.9, 1.5, '#f7931a'], [1.1, 0, 0.9, 1, '#4dabf7']]],
  ['neoncrown', 1.9, [[-2, 0.8, 4, 1, '#ff4dd2'], [-2, 0, 0.9, 1, '#00e5ff'], [-0.45, -0.5, 0.9, 1.5, '#39ff88'], [1.1, 0, 0.9, 1, '#ffd43b']]],
];

/** A 2D rectangle as a box from z0 to z1 (VR heights are the 2D ones turned upwards). */
function rect(b: BoxFn, [x, y, w, h, c]: Rect2d, z0: number, z1: number): void {
  b(x, -y - h, z0, x + w, -y, z1, c);
}

/** Depth of a hat part: wide parts go round the head, ear flaps at the sides, small ones on top or in front. */
function hatDepth(x: number, w: number): readonly [number, number] {
  if (w >= 6) return [-2.9, 2.9];
  if (w >= 4) return [-2.3, 2.3];
  if (w < 1 && (x <= -2.5 || x >= 2)) return [-1.4, 1.4];
  if (w < 1) return [-w / 2, w / 2];
  return [2.2, 2.6];
}

/** Hats, eyewear and crowns of districts five to ten; returns the new top of the head. */
function addLaterHeadwear(b: BoxFn, has: (k: WornId) => boolean, top0: number): number {
  let top = top0;
  for (const [k, rects] of EYEWEAR) {
    if (!has(k)) continue;
    rects.forEach((r, i) => rect(b, r, 2 + i * 0.1, 2.2 + i * 0.1));
  }
  for (const [k, hatTop, rects] of HEADWEAR) {
    if (!has(k)) continue;
    for (const r of rects) {
      const [z0, z1] = hatDepth(r[0], r[2]);
      rect(b, r, z0, z1);
    }
    top = Math.max(top, hatTop);
  }
  for (const [k, h, rects] of LATER_CROWNS) {
    if (!has(k)) continue;
    for (const [x, dy, w, hh, c] of rects) {
      const d = w >= 3.5 ? 2 : 0.45;
      b(x, top + h - dy - hh, -d, x + w, top + h - dy, d, c);
    }
    top += h + 0.7;
  }
  return top;
}

/** The pieces of Sunset Shore, Frosty Harbour and Lightning Hills below the head (guy(), play.html lines 2610 to 2644). */
function addDistrictWear(b: BoxFn, has: (k: WornId) => boolean): void {
  const front = (x: number, y: number, w: number, h: number, c: string) => b(x, -y - h, 1.3, x + w, -y, 1.42, c);
  if (has('stormcape')) {
    b(-3.7, 1.4, -1.7, 3.7, 8, -1.4, OUTFIT.stormcape);
    b(-3.7, 1.4, -1.75, 3.7, 1.9, -1.7, OUTFIT.stormBand);
  }
  if (has('parka') && !has('gown')) {
    b(-3.05, 7.5, -1.35, 3.05, 8.5, 1.35, OUTFIT.parkaCollar);
    for (const y of [6.3, 5]) front(-3, -y - 0.4, 6, 0.4, OUTFIT.parkaLine);
  } else if (has('palm') && !has('gown') && !has('hoodie')) {
    front(-2.2, -7.2, 0.9, 0.9, OUTFIT.palmLeaf);
    front(0.9, -6.4, 0.9, 0.9, OUTFIT.palmLeaf);
    front(-0.8, -5.2, 0.9, 0.9, OUTFIT.palmLeaf);
  }
  if (has('vest') && !has('gown')) {
    front(-3.05, -8, 2, 4.2, OUTFIT.vest);
    front(1.05, -8, 2, 4.2, OUTFIT.vest);
    b(-3.05, 3.8, -1.35, 3.05, 8, -1.3, OUTFIT.vest);
    front(-2.4, -6.8, 0.9, 0.5, OUTFIT.vestBolt);
    front(-2.6, -6.3, 0.9, 0.5, OUTFIT.vestBolt);
    front(-2.2, -5.8, 0.7, 0.9, OUTFIT.vestBolt);
  }
  if (has('lei')) OUTFIT.lei.forEach((c, i) => front(-2.6 + i * 1.05, i === 2 ? -7.4 : i % 2 ? -7.6 : -7.9, 1, 0.9, c));
  if (has('keyneck')) {
    front(-1.6, -8, 0.4, 1.6, OUTFIT.keyChain);
    front(1.2, -8, 0.4, 1.6, OUTFIT.keyChain);
    front(-0.5, -6.6, 1, 1, OUTFIT.key);
    front(-0.2, -5.6, 0.4, 1.4, OUTFIT.key);
    front(0.2, -4.8, 0.5, 0.4, OUTFIT.key);
  }
  if (has('scarf')) {
    b(-2.3, 7.4, -1.6, 2.3, 8.4, 1.6, OUTFIT.scarf);
    for (const x of [-1.2, 0.6]) b(x, 7.4, 1.6, x + 0.8, 8.4, 1.65, OUTFIT.scarfStripe);
    front(1.4, -7.5, 1, 2, OUTFIT.scarf);
    front(1.4, -6.6, 1, 0.5, OUTFIT.scarfStripe);
  }
  const suit = SUIT_DETAILS.find(([k]) => has(k));
  if (suit && !has('gown') && !has('hoodie')) {
    for (const r of suit[1]) {
      if (r[2] >= 6) rect(b, r, -1.36, 1.36);
      else rect(b, r, 1.3, 1.42);
    }
  }
  if (has('dscarf')) DSCARF.forEach((r, i) => (i === 0 ? rect(b, r, -1.6, 1.6) : rect(b, r, 1.6, 1.65)));
  if (has('skates')) {
    // Blades under the soles, in the 2D grey (the feet stay on the ground).
    b(-2.2, 0, -1.4, -0.2, 0.15, 1.8, OUTFIT.blade);
    b(0.2, 0, -1.4, 2.2, 0.15, 1.8, OUTFIT.blade);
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
  private worn: readonly WornId[] = [];

  constructor(look: Look, worn: readonly WornId[] = []) {
    this.look = look;
    this.worn = [...worn];
    this.body = buildFigureMesh(look, this.worn);
    this.group.add(this.body);
    this.phase = (look.shirt.charCodeAt(1) % 10) / 3;
  }

  /** Changes the look and outfit, rebuilding the mesh only if something differs. */
  dress(look: Look, worn: readonly WornId[]): void {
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

  get wearing(): readonly WornId[] {
    return this.worn;
  }

  /** Frees the figure's geometry (its material is shared). */
  dispose(): void {
    this.group.removeFromParent();
    this.body.geometry.dispose();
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

/** The Block Academy pieces, from the 2D guy() rectangles (2D y is down; here y is up). */
function addAcademy(b: BoxFn, has: (k: WornId) => boolean): void {
  const front = (x: number, y: number, w: number, h: number, c: string) => b(x, -y - h, 1.3, x + w, -y, 1.42, c);
  const back = (x: number, y: number, w: number, h: number, c: string) => b(x, -y - h, -1.82, x + w, -y, -1.7, c);
  if (has('starcape')) {
    b(-3.7, 1.4, -1.7, 3.7, 8, -1.4, OUTFIT.starcape);
    back(-2.8, -6.6, 0.6, 0.6, OUTFIT.starGold);
    back(2, -5.2, 0.6, 0.6, OUTFIT.starWhite);
    back(-1, -3, 0.6, 0.6, OUTFIT.starGold);
    back(2.6, -2.6, 0.5, 0.5, OUTFIT.starWhite);
  }
  if (has('gown')) {
    b(-3.05, 1.4, -1.35, 3.05, 4, 1.35, OUTFIT.gown);
    front(-3, -8, 0.8, 6.6, OUTFIT.gownTrim);
    front(2.2, -8, 0.8, 6.6, OUTFIT.gownTrim);
    front(-3, -1.9, 6, 0.5, OUTFIT.gownTrim);
  } else if (has('hoodie')) {
    front(-0.9, -7.2, 1.8, 0.5, OUTFIT.hoodieMark);
    front(-0.3, -7.2, 0.6, 2.6, OUTFIT.hoodieMark);
    front(-0.9, -6.2, 1.8, 0.5, OUTFIT.hoodieMark);
    front(-0.9, -5.1, 1.8, 0.5, OUTFIT.hoodieMark);
    b(-3.05, 7.8, -1.4, 3.05, 8.6, 1.4, OUTFIT.hood);
  }
  if (has('sash') && !has('gown')) {
    front(-3, -8, 1.4, 1, OUTFIT.sash);
    front(-2, -7, 1.4, 1, OUTFIT.sash);
    front(-1, -6, 1.4, 1, OUTFIT.sash);
    front(0, -5, 1.4, 1, OUTFIT.sash);
    front(1, -4.3, 1.4, 0.6, OUTFIT.sash);
    b(1.6, 3.5, 1.42, 2.4, 4.3, 1.5, OUTFIT.sashPin);
  }
  if (has('medal')) {
    b(0.9, 6.5, 1.42, 1.8, 8, 1.5, OUTFIT.medalRibbon);
    b(0.6, 5.1, 1.42, 2.1, 6.6, 1.55, OUTFIT.medal);
    b(1, 5.5, 1.55, 1.7, 6.2, 1.6, OUTFIT.medalCore);
  }
  if (has('laurel')) {
    for (const x of [-2.6, 1.6]) b(x, 11, -1.2, x + 1, 12.9, 2.25, OUTFIT.laurel);
    for (const x of [-2.2, 1]) b(x, 12.9, -1, x + 1.2, 13.4, 2.25, OUTFIT.laurelLight);
  }
}
