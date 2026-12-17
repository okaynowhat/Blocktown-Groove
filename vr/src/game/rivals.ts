/**
 * The characters of districts one to four as data, from the 2D game's DIST[0] to DIST[3]
 * (play.html lines 251 to 323): names, where they stand, their looks, what they wear, and for
 * rivals the battle settings and the piece they give. Checked against play.html by
 * test/unit/content.test.ts and test/unit/districts.test.ts.
 */
import type { DistrictItemId, WornId } from './items';

export interface Look {
  skin: string;
  shirt: string;
  pants: string;
  /** 0 bald, 1 short, 2 tall, 3 long (as in the 2D game). */
  hair: 0 | 1 | 2 | 3;
  hairColor: string;
}

/** A spot in the 2D game's pixels (32 per tile); the 3D world uses 2 m per tile, so metres = pixels / 16. */
export interface Spot2d {
  px: number;
  py: number;
}

/** The 2D game's corner(bx, by) (play.html line 106): where characters stand at a block corner. */
export function corner2d(bx: number, by: number): Spot2d {
  return { px: (10 * bx - 4) * 32 + 16, py: (9 * by - 3) * 32 + 16 };
}

/** The 2D game's tpos(tx, ty) (play.html line 107): the centre of a tile. */
export function tpos2d(tx: number, ty: number): Spot2d {
  return { px: tx * 32 + 16, py: ty * 32 + 16 };
}

export function spotToWorld(s: Spot2d): { x: number; z: number } {
  return { x: s.px / 16, z: s.py / 16 };
}

export function spotTile(s: Spot2d): { x: number; y: number } {
  return { x: Math.floor(s.px / 32), y: Math.floor(s.py / 32) };
}

export type RivalId =
  | 'r1' | 'r2' | 'r3' | 'boss'
  | 's1' | 's2' | 's3' | 'sboss'
  | 'f1' | 'f2' | 'f3' | 'fboss'
  | 'h1' | 'h2' | 'h3' | 'hboss'
  | 'e1' | 'e2' | 'e3' | 'eboss'
  | 'k1' | 'k2' | 'k3' | 'kboss'
  | 'd1' | 'd2' | 'd3' | 'dboss'
  | 'w1' | 'w2' | 'w3' | 'wboss'
  | 'u1' | 'u2' | 'u3' | 'uboss'
  | 'x1' | 'x2' | 'x3' | 'xboss';

/**
 * The battle twists of districts five to ten (the 2D strobe, sway, storm, quake, bubble and spin).
 * VR keeps each one's idea in a calm form (see BattleView): nothing flashes, shakes or moves the player.
 */
export type Twist = 'strobe' | 'sway' | 'storm' | 'quake' | 'bubble' | 'spin';

export interface RivalSpec {
  id: RivalId;
  kind: 'rival' | 'boss';
  name: string;
  /** The district they live in (0 Downtown, 1 Sunset Shore, 2 Frosty Harbour, 3 Lightning Hills). */
  district: number;
  at: Spot2d;
  look: Look;
  diff: number;
  dens: number;
  len: number;
  /** Chance of a second arrow on a beat (the 2D dbl; 0 for none). */
  dbl: number;
  /** Snow gusts in the 2D battle (Frosty Harbour). VR keeps their rhythm but never flashes (see BattleView). */
  gust: boolean;
  /** Arrows speed up with the combo (the 2D adj, Lightning Hills). */
  adj: boolean;
  /** Districts five to ten: the battle's twist. */
  twist: Twist | null;
  /** The outfit piece a win gives. */
  item: DistrictItemId;
  /** What the character wears while you meet them. */
  wears: readonly WornId[];
}

type RivalRow = Omit<RivalSpec, 'district' | 'dbl' | 'gust' | 'adj' | 'twist'> & Partial<Pick<RivalSpec, 'dbl' | 'gust' | 'adj' | 'twist'>>;
const inDistrict = (district: number, rows: readonly RivalRow[]): RivalSpec[] =>
  rows.map((r) => ({ dbl: 0, gust: false, adj: false, twist: null, ...r, district }));

/** Downtown (play.html lines 259 to 262). The boss stands on the plaza: { x: 30 * T, y: 18 * T + 16 }. */
export const DOWNTOWN_RIVALS: readonly RivalSpec[] = inDistrict(0, [
  { id: 'r1', kind: 'rival', name: 'Sideways Sam', at: corner2d(2, 2), look: { skin: '#c68642', shirt: '#2a9d8f', pants: '#333333', hair: 1, hairColor: '#2b1b12' }, diff: 1, dens: 0.5, len: 24, item: 'cap', wears: [] },
  { id: 'r2', kind: 'rival', name: 'Twirl Tina', at: corner2d(5, 1), look: { skin: '#ffdbac', shirt: '#e76f51', pants: '#555533', hair: 3, hairColor: '#d9a441' }, diff: 1.25, dens: 0.62, len: 28, item: 'shades', wears: [] },
  { id: 'r3', kind: 'rival', name: 'Tiptoe Tony', at: corner2d(1, 4), look: { skin: '#8d5524', shirt: '#9b5de5', pants: '#222222', hair: 2, hairColor: '#2b1b12' }, diff: 1.5, dens: 0.72, len: 32, item: 'jacket', wears: [] },
  { id: 'boss', kind: 'boss', name: 'The Groovemaster', at: { px: 960, py: 592 }, look: { skin: '#e0ac69', shirt: '#22252e', pants: '#111111', hair: 2, hairColor: '#b06cff' }, diff: 1.8, dens: 0.85, len: 40, item: 'crown', wears: ['shades', 'cape'] },
]);

/** Sunset Shore (play.html lines 279 to 282): double arrows. Sunny Sol stands on the beach (tpos(44, 28)), Queen Tide on the pier stage. */
export const SHORE_RIVALS: readonly RivalSpec[] = inDistrict(1, [
  { id: 's1', kind: 'rival', name: 'Wavy Wes', at: corner2d(1, 1), look: { skin: '#e0ac69', shirt: '#4dabf7', pants: '#f2f2f2', hair: 3, hairColor: '#d9a441' }, diff: 1.5, dens: 0.6, len: 28, dbl: 0.12, item: 'straw', wears: [] },
  { id: 's2', kind: 'rival', name: 'Limbo Lena', at: corner2d(5, 2), look: { skin: '#8d5524', shirt: '#ff6fb5', pants: '#6a2c70', hair: 2, hairColor: '#2b1b12' }, diff: 1.65, dens: 0.68, len: 32, dbl: 0.18, item: 'lei', wears: [] },
  { id: 's3', kind: 'rival', name: 'Sunny Sol', at: tpos2d(44, 28), look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#e4572e', hair: 1, hairColor: '#c0392b' }, diff: 1.8, dens: 0.76, len: 32, dbl: 0.22, item: 'palm', wears: [] },
  { id: 'sboss', kind: 'boss', name: 'Queen Tide', at: { px: 992, py: 1216 }, look: { skin: '#c68642', shirt: '#1f5f8b', pants: '#12a39a', hair: 3, hairColor: '#4dabf7' }, diff: 2, dens: 0.85, len: 44, dbl: 0.28, item: 'shell', wears: ['lei', 'visor'] },
]);

/** Frosty Harbour (play.html lines 296 to 299): snow gusts. Baron Frost dances on the ice rink. */
export const FROST_RIVALS: readonly RivalSpec[] = inDistrict(2, [
  { id: 'f1', kind: 'rival', name: 'Glide Greta', at: corner2d(1, 1), look: { skin: '#ffdbac', shirt: '#4dabf7', pants: '#22252e', hair: 3, hairColor: '#f2f2f2' }, diff: 2, dens: 0.66, len: 32, dbl: 0.14, gust: true, item: 'beanie', wears: [] },
  { id: 'f2', kind: 'rival', name: 'Shiver Shaun', at: corner2d(4, 3), look: { skin: '#c68642', shirt: '#f2f2f2', pants: '#1f5f8b', hair: 1, hairColor: '#2b1b12' }, diff: 2.1, dens: 0.74, len: 36, dbl: 0.18, gust: true, item: 'scarf', wears: [] },
  { id: 'f3', kind: 'rival', name: 'Blizzard Bea', at: corner2d(2, 4), look: { skin: '#8d5524', shirt: '#b06cff', pants: '#f2f2f2', hair: 2, hairColor: '#4dabf7' }, diff: 2.2, dens: 0.8, len: 36, dbl: 0.24, gust: true, item: 'parka', wears: [] },
  { id: 'fboss', kind: 'boss', name: 'Baron Frost', at: { px: 960, py: 592 }, look: { skin: '#e0ac69', shirt: '#1f3a6e', pants: '#111111', hair: 2, hairColor: '#f2f2f2' }, diff: 2.4, dens: 0.88, len: 48, dbl: 0.3, gust: true, item: 'icecrown', wears: ['stormcape', 'scarf'] },
]);

/** Lightning Hills (play.html lines 314 to 317): arrows speed up with the combo. */
export const HILLS_RIVALS: readonly RivalSpec[] = inDistrict(3, [
  { id: 'h1', kind: 'rival', name: 'Nonce Nora', at: corner2d(1, 1), look: { skin: '#ffdbac', shirt: '#f7931a', pants: '#22252e', hair: 2, hairColor: '#2b1b12' }, diff: 2.4, dens: 0.76, len: 36, dbl: 0.2, adj: true, item: 'miner', wears: [] },
  { id: 'h2', kind: 'rival', name: 'Mempool Mo', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#5c6078', pants: '#f7931a', hair: 1, hairColor: '#f2f2f2' }, diff: 2.5, dens: 0.82, len: 40, dbl: 0.24, adj: true, item: 'keyneck', wears: [] },
  { id: 'h3', kind: 'rival', name: 'Fee Fiona', at: corner2d(2, 4), look: { skin: '#e0ac69', shirt: '#ffd43b', pants: '#3a3d4d', hair: 3, hairColor: '#c0392b' }, diff: 2.6, dens: 0.86, len: 40, dbl: 0.28, adj: true, item: 'vest', wears: [] },
  { id: 'hboss', kind: 'boss', name: 'Dame Difficulty', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#22252e', pants: '#111111', hair: 3, hairColor: '#f7931a' }, diff: 2.8, dens: 0.9, len: 52, dbl: 0.32, adj: true, item: 'blockcrown', wears: ['vest', 'keyneck'] },
]);

/** Neon Night (DIST[4]): arrows that flash with the beat in 2D. */
export const NEON_RIVALS: readonly RivalSpec[] = inDistrict(4, [
  { id: 'e1', kind: 'rival', name: 'Flicker Finn', at: corner2d(1, 1), look: { skin: '#e0ac69', shirt: '#39ff88', pants: '#22252e', hair: 1, hairColor: '#00e5ff' }, diff: 2.7, dens: 0.84, len: 40, dbl: 0.22, twist: 'strobe', item: 'glowcap', wears: [] },
  { id: 'e2', kind: 'rival', name: 'Glow Gwen', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#ff4dd2', pants: '#1b1d3a', hair: 3, hairColor: '#ffd43b' }, diff: 2.8, dens: 0.88, len: 40, dbl: 0.26, twist: 'strobe', item: 'specs', wears: [] },
  { id: 'e3', kind: 'rival', name: 'Laser Leo', at: corner2d(2, 4), look: { skin: '#ffdbac', shirt: '#00e5ff', pants: '#3b2f8f', hair: 2, hairColor: '#ff4dd2' }, diff: 2.9, dens: 0.9, len: 44, dbl: 0.3, twist: 'strobe', item: 'lightj', wears: [] },
  { id: 'eboss', kind: 'boss', name: 'Empress Aurora', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#1b1d3a', pants: '#111111', hair: 3, hairColor: '#39ff88' }, diff: 3, dens: 0.92, len: 56, dbl: 0.34, twist: 'strobe', item: 'neoncrown', wears: ['lightj', 'specs'] },
]);

/** Cloud Harbour (DIST[5]): swaying arrows. */
export const CLOUD_RIVALS: readonly RivalSpec[] = inDistrict(5, [
  { id: 'k1', kind: 'rival', name: 'Genesis Gia', at: corner2d(1, 1), look: { skin: '#ffdbac', shirt: '#f7931a', pants: '#1f5f8b', hair: 3, hairColor: '#f2f2f2' }, diff: 3, dens: 0.9, len: 44, dbl: 0.3, twist: 'sway', item: 'aviator', wears: [] },
  { id: 'k2', kind: 'rival', name: 'Halving Hank', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#4dabf7', pants: '#22252e', hair: 1, hairColor: '#2b1b12' }, diff: 3.05, dens: 0.91, len: 44, dbl: 0.32, twist: 'sway', item: 'goggles', wears: [] },
  { id: 'k3', kind: 'rival', name: 'Hodl Holly', at: corner2d(2, 4), look: { skin: '#e0ac69', shirt: '#f2f2f2', pants: '#f7931a', hair: 2, hairColor: '#c0392b' }, diff: 3.1, dens: 0.92, len: 48, dbl: 0.34, twist: 'sway', item: 'flightj', wears: [] },
  { id: 'kboss', kind: 'boss', name: 'Captain Consensus', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#1f3a6e', pants: '#111111', hair: 1, hairColor: '#f2f2f2' }, diff: 3.2, dens: 0.94, len: 60, dbl: 0.36, twist: 'sway', item: 'skycrown', wears: ['flightj', 'goggles'] },
]);

/** Desert Circuit (DIST[6]): a sandstorm over the arrows. */
export const DESERT_RIVALS: readonly RivalSpec[] = inDistrict(6, [
  { id: 'd1', kind: 'rival', name: 'Drift Dina', at: corner2d(1, 1), look: { skin: '#c68642', shirt: '#e4572e', pants: '#f2e6c8', hair: 3, hairColor: '#2b1b12' }, diff: 3.2, dens: 0.94, len: 48, dbl: 0.34, twist: 'storm', item: 'rhelmet', wears: [] },
  { id: 'd2', kind: 'rival', name: 'Turbo Tariq', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#ffd43b', pants: '#22252e', hair: 1, hairColor: '#111111' }, diff: 3.25, dens: 0.95, len: 48, dbl: 0.36, twist: 'storm', item: 'dscarf', wears: [] },
  { id: 'd3', kind: 'rival', name: 'Mirage Mira', at: corner2d(2, 4), look: { skin: '#e0ac69', shirt: '#12a39a', pants: '#f2e6c8', hair: 2, hairColor: '#6b3e1e' }, diff: 3.3, dens: 0.96, len: 52, dbl: 0.38, twist: 'storm', item: 'racesuit', wears: [] },
  { id: 'dboss', kind: 'boss', name: 'Duke Dune', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#b85c3c', pants: '#111111', hair: 2, hairColor: '#ffd43b' }, diff: 3.4, dens: 0.96, len: 64, dbl: 0.4, twist: 'storm', item: 'suncrown', wears: ['racesuit', 'dscarf'] },
]);

/** Volcano Valley (DIST[7]): arrows that shake in 2D. */
export const VOLCANO_RIVALS: readonly RivalSpec[] = inDistrict(7, [
  { id: 'w1', kind: 'rival', name: 'Hash Harriet', at: corner2d(1, 1), look: { skin: '#ffdbac', shirt: '#c4552d', pants: '#2f2b33', hair: 3, hairColor: '#111111' }, diff: 3.4, dens: 0.96, len: 52, dbl: 0.38, twist: 'quake', item: 'lavahat', wears: [] },
  { id: 'w2', kind: 'rival', name: 'Confirm Connor', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#f7931a', pants: '#3f3a44', hair: 1, hairColor: '#f2f2f2' }, diff: 3.45, dens: 0.96, len: 52, dbl: 0.4, twist: 'quake', item: 'heatgog', wears: [] },
  { id: 'w3', kind: 'rival', name: 'Multisig Milo', at: corner2d(2, 4), look: { skin: '#e0ac69', shirt: '#3f3a44', pants: '#c4552d', hair: 2, hairColor: '#c0392b' }, diff: 3.5, dens: 0.97, len: 56, dbl: 0.41, twist: 'quake', item: 'ashcoat', wears: [] },
  { id: 'wboss', kind: 'boss', name: 'Baroness Blockheight', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#2f2b33', pants: '#111111', hair: 3, hairColor: '#ff7a00' }, diff: 3.6, dens: 0.97, len: 68, dbl: 0.42, twist: 'quake', item: 'firecrown', wears: ['ashcoat', 'heatgog'] },
]);

/** Coral Deep (DIST[8]): bubbles over the arrows. */
export const CORAL_RIVALS: readonly RivalSpec[] = inDistrict(8, [
  { id: 'u1', kind: 'rival', name: 'Seed Sasha', at: corner2d(1, 1), look: { skin: '#ffdbac', shirt: '#3fb8c4', pants: '#14506a', hair: 3, hairColor: '#ffd43b' }, diff: 3.6, dens: 0.97, len: 56, dbl: 0.42, twist: 'bubble', item: 'divecap', wears: [] },
  { id: 'u2', kind: 'rival', name: 'Pool Pablo', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#f7931a', pants: '#1f6f8c', hair: 1, hairColor: '#111111' }, diff: 3.65, dens: 0.97, len: 56, dbl: 0.43, twist: 'bubble', item: 'divemask', wears: [] },
  { id: 'u3', kind: 'rival', name: 'Invoice Ivy', at: corner2d(2, 4), look: { skin: '#e0ac69', shirt: '#ff8fab', pants: '#14506a', hair: 2, hairColor: '#2f9e44' }, diff: 3.7, dens: 0.98, len: 60, dbl: 0.44, twist: 'bubble', item: 'wetsuit', wears: [] },
  { id: 'uboss', kind: 'boss', name: 'Admiral Entropy', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#14506a', pants: '#111111', hair: 1, hairColor: '#bfeef0' }, diff: 3.8, dens: 0.98, len: 72, dbl: 0.45, twist: 'bubble', item: 'pearlcrown', wears: ['wetsuit', 'divemask'] },
]);

/** Star Station (DIST[9]): spinning arrows. */
export const STAR_RIVALS: readonly RivalSpec[] = inDistrict(9, [
  { id: 'x1', kind: 'rival', name: 'Orbit Opal', at: corner2d(1, 1), look: { skin: '#ffdbac', shirt: '#cfd3dc', pants: '#3a4a7a', hair: 3, hairColor: '#b06cff' }, diff: 3.8, dens: 0.98, len: 60, dbl: 0.45, twist: 'spin', item: 'spacehelm', wears: [] },
  { id: 'x2', kind: 'rival', name: 'Satellite Sid', at: corner2d(5, 1), look: { skin: '#8d5524', shirt: '#f7931a', pants: '#22252e', hair: 1, hairColor: '#f2f2f2' }, diff: 3.85, dens: 0.98, len: 60, dbl: 0.46, twist: 'spin', item: 'starvisor', wears: [] },
  { id: 'x3', kind: 'rival', name: 'Halley Height', at: corner2d(2, 4), look: { skin: '#e0ac69', shirt: '#3a4a7a', pants: '#cfd3dc', hair: 2, hairColor: '#ffd43b' }, diff: 3.9, dens: 0.99, len: 64, dbl: 0.47, twist: 'spin', item: 'spacesuit', wears: [] },
  { id: 'xboss', kind: 'boss', name: 'Commander Cosmos', at: { px: 960, py: 592 }, look: { skin: '#c68642', shirt: '#22252e', pants: '#111111', hair: 2, hairColor: '#4dabf7' }, diff: 4, dens: 0.99, len: 76, dbl: 0.48, twist: 'spin', item: 'starcrown', wears: ['spacesuit', 'starvisor'] },
]);

/** Every rival and boss, district by district, in the 2D order. */
export const RIVALS: readonly RivalSpec[] = [
  ...DOWNTOWN_RIVALS, ...SHORE_RIVALS, ...FROST_RIVALS, ...HILLS_RIVALS, ...NEON_RIVALS, ...CLOUD_RIVALS, ...DESERT_RIVALS, ...VOLCANO_RIVALS, ...CORAL_RIVALS, ...STAR_RIVALS,
];

export const SIDEWAYS_SAM: RivalSpec = RIVALS[0]!;

export function rivalById(id: RivalId): RivalSpec {
  const r = RIVALS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown rival ${id}`);
  return r;
}

/** What a character wears now: an unbeaten rival shows the piece you can win (play.html line 2817). */
export function rivalWears(r: RivalSpec, beaten: boolean): readonly WornId[] {
  return r.kind === 'rival' && !beaten ? [r.item] : r.wears;
}

export type NpcKind = 'event' | 'job' | 'shop' | 'ferry' | 'tag' | 'acad' | 'race';

export interface NpcSpec {
  kind: NpcKind;
  name: string;
  at: Spot2d;
  look: Look;
  wears: readonly WornId[];
}

const SKY_LOOK: Look = { skin: '#e0ac69', shirt: '#b06cff', pants: '#222222', hair: 3, hairColor: '#ff6fb5' };
const CORAL_LOOK: Look = { skin: '#c68642', shirt: '#f2f2f2', pants: '#1f5f8b', hair: 1, hairColor: '#f2f2f2' };
const BLOCK_LOOK: Look = { skin: '#e0ac69', shirt: '#f7931a', pants: '#22252e', hair: 1, hairColor: '#f2f2f2' };

/**
 * Downtown's other characters (play.html lines 263 to 269). Foreman Flo wears a straw hat in 2D;
 * the hat is modelled since 0.5.0, so she wears it here too.
 */
export const DOWNTOWN_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'DJ Zone', at: corner2d(3, 2), look: { skin: '#c68642', shirt: '#ffee00', pants: '#0066cc', hair: 0, hairColor: '#111111' }, wears: ['phones'] },
  { kind: 'job', name: 'Pizza Pat', at: corner2d(4, 3), look: { skin: '#ffdbac', shirt: '#ffffff', pants: '#cc2222', hair: 1, hairColor: '#c0392b' }, wears: [] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(3, 3), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'tag', name: 'Marshal Max', at: corner2d(4, 2), look: { skin: '#8d5524', shirt: '#22252e', pants: '#f2f2f2', hair: 1, hairColor: '#111111' }, wears: ['visor'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(2, 1), look: BLOCK_LOOK, wears: ['shades'] },
  { kind: 'race', name: 'Foreman Flo', at: corner2d(2, 3), look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#5b4636', hair: 3, hairColor: '#6b3e1e' }, wears: ['straw'] },
];

/** Sunset Shore (play.html lines 283 to 286). The 2D Shore has no Professor Block. Captain Coral waits at the end of the boardwalk. */
export const SHORE_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Lifeguard Lulu', at: tpos2d(20, 26), look: { skin: '#ffdbac', shirt: '#e4572e', pants: '#e4572e', hair: 3, hairColor: '#6b3e1e' }, wears: ['straw'] },
  { kind: 'job', name: 'Gelato Gia', at: corner2d(3, 2), look: { skin: '#e0ac69', shirt: '#ffc9a3', pants: '#f2f2f2', hair: 2, hairColor: '#ff6fb5' }, wears: [] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: { px: 224, py: 1104 }, look: CORAL_LOOK, wears: ['cap'] },
];

/** Frosty Harbour (play.html lines 300 to 304). Captain Coral stands on the north pier. */
export const FROST_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Keeper Kai', at: corner2d(5, 2), look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#5b4636', hair: 1, hairColor: '#6b3e1e' }, wears: ['beanie'] },
  { kind: 'job', name: 'Cocoa Coco', at: corner2d(3, 3), look: { skin: '#8d5524', shirt: '#c8693a', pants: '#f2f2f2', hair: 3, hairColor: '#2b1b12' }, wears: ['scarf'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: { px: 1760, py: 448 }, look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(2, 2), look: BLOCK_LOOK, wears: ['shades'] },
];

/** Lightning Hills (play.html lines 318 to 322). */
export const HILLS_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Miner Mila', at: corner2d(1, 3), look: { skin: '#ffdbac', shirt: '#3a3d4d', pants: '#5b4636', hair: 1, hairColor: '#6b3e1e' }, wears: ['miner'] },
  { kind: 'job', name: 'Zap Zoe', at: corner2d(4, 3), look: { skin: '#8d5524', shirt: '#ffd43b', pants: '#22252e', hair: 2, hairColor: '#b06cff' }, wears: ['vest'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(2, 2), look: BLOCK_LOOK, wears: ['shades'] },
];

/** Neon Night (DIST[4]). */
export const NEON_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Sparky Sue', at: corner2d(1, 3), look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#3a3d4d', hair: 2, hairColor: '#c0392b' }, wears: ['glowcap'] },
  { kind: 'job', name: 'Noodle Nia', at: corner2d(4, 3), look: { skin: '#e0ac69', shirt: '#e4572e', pants: '#22252e', hair: 3, hairColor: '#2b1b12' }, wears: ['specs'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
];

/** Cloud Harbour (DIST[5]). */
export const CLOUD_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Relay Rae', at: corner2d(1, 3), look: { skin: '#ffdbac', shirt: '#5fa8e0', pants: '#3a3d4d', hair: 3, hairColor: '#6b3e1e' }, wears: ['goggles'] },
  { kind: 'job', name: 'Airmail Abe', at: corner2d(4, 3), look: { skin: '#8d5524', shirt: '#f2f2f2', pants: '#1f5f8b', hair: 1, hairColor: '#2b1b12' }, wears: ['aviator'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(2, 2), look: BLOCK_LOOK, wears: ['shades'] },
];

/** Desert Circuit (DIST[6]). */
export const DESERT_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Rally Rosa', at: corner2d(1, 3), look: { skin: '#ffdbac', shirt: '#22252e', pants: '#e4572e', hair: 3, hairColor: '#c0392b' }, wears: ['rhelmet'] },
  { kind: 'job', name: 'Melon Mel', at: corner2d(4, 3), look: { skin: '#8d5524', shirt: '#51cf66', pants: '#f2e6c8', hair: 1, hairColor: '#2b1b12' }, wears: ['dscarf'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
];

/** Volcano Valley (DIST[7]). */
export const VOLCANO_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Confirm Cora', at: corner2d(1, 3), look: { skin: '#ffdbac', shirt: '#f7931a', pants: '#3f3a44', hair: 2, hairColor: '#6b3e1e' }, wears: ['lavahat'] },
  { kind: 'job', name: 'Geyser Gus', at: corner2d(4, 3), look: { skin: '#8d5524', shirt: '#8cc8f5', pants: '#2f2b33', hair: 1, hairColor: '#2b1b12' }, wears: ['heatgog'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(2, 2), look: BLOCK_LOOK, wears: ['shades'] },
];

/** Coral Deep (DIST[8]). */
export const CORAL_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Diver Dara', at: corner2d(1, 4), look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#14506a', hair: 3, hairColor: '#6b3e1e' }, wears: ['divecap'] },
  { kind: 'job', name: 'Kelp Kim', at: corner2d(4, 3), look: { skin: '#8d5524', shirt: '#2f9e44', pants: '#14506a', hair: 2, hairColor: '#2b1b12' }, wears: ['divemask'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(3, 3), look: BLOCK_LOOK, wears: ['shades'] },
];

/** Star Station (DIST[9]). */
export const STAR_NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'Tally Tess', at: corner2d(1, 3), look: { skin: '#ffdbac', shirt: '#f7931a', pants: '#3a4a7a', hair: 2, hairColor: '#2b1b12' }, wears: ['spacehelm'] },
  { kind: 'job', name: 'Rocket Rita', at: corner2d(4, 3), look: { skin: '#8d5524', shirt: '#e4572e', pants: '#cfd3dc', hair: 3, hairColor: '#111111' }, wears: ['starvisor'] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(4, 1), look: SKY_LOOK, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: CORAL_LOOK, wears: ['cap'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(3, 3), look: BLOCK_LOOK, wears: ['shades'] },
];

export function isRivalId(v: string): v is RivalId {
  return RIVALS.some((r) => r.id === v);
}
