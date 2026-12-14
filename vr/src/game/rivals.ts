/**
 * Downtown's characters as data, from the 2D game's DIST[0] (play.html lines 251 to 270):
 * names, where they stand, their looks, what they wear, and for rivals the battle settings and
 * the piece they give. Checked against play.html by test/unit/content.test.ts.
 */
import type { DistrictItemId, ItemId } from './items';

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

export function spotToWorld(s: Spot2d): { x: number; z: number } {
  return { x: s.px / 16, z: s.py / 16 };
}

export function spotTile(s: Spot2d): { x: number; y: number } {
  return { x: Math.floor(s.px / 32), y: Math.floor(s.py / 32) };
}

export type RivalId = 'r1' | 'r2' | 'r3' | 'boss';

export interface RivalSpec {
  id: RivalId;
  kind: 'rival' | 'boss';
  name: string;
  at: Spot2d;
  look: Look;
  diff: number;
  dens: number;
  len: number;
  /** The outfit piece a win gives. */
  item: DistrictItemId;
  /** What the character wears while you meet them. */
  wears: readonly ItemId[];
}

export const RIVALS: readonly RivalSpec[] = [
  { id: 'r1', kind: 'rival', name: 'Sideways Sam', at: corner2d(2, 2), look: { skin: '#c68642', shirt: '#2a9d8f', pants: '#333333', hair: 1, hairColor: '#2b1b12' }, diff: 1, dens: 0.5, len: 24, item: 'cap', wears: [] },
  { id: 'r2', kind: 'rival', name: 'Twirl Tina', at: corner2d(5, 1), look: { skin: '#ffdbac', shirt: '#e76f51', pants: '#555533', hair: 3, hairColor: '#d9a441' }, diff: 1.25, dens: 0.62, len: 28, item: 'shades', wears: [] },
  { id: 'r3', kind: 'rival', name: 'Tiptoe Tony', at: corner2d(1, 4), look: { skin: '#8d5524', shirt: '#9b5de5', pants: '#222222', hair: 2, hairColor: '#2b1b12' }, diff: 1.5, dens: 0.72, len: 32, item: 'jacket', wears: [] },
  // The boss stands on the plaza: { x: 30 * T, y: 18 * T + 16 } in play.html line 262.
  { id: 'boss', kind: 'boss', name: 'The Groovemaster', at: { px: 960, py: 592 }, look: { skin: '#e0ac69', shirt: '#22252e', pants: '#111111', hair: 2, hairColor: '#b06cff' }, diff: 1.8, dens: 0.85, len: 40, item: 'crown', wears: ['shades', 'cape'] },
];

export const SIDEWAYS_SAM: RivalSpec = RIVALS[0]!;

export function rivalById(id: RivalId): RivalSpec {
  const r = RIVALS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown rival ${id}`);
  return r;
}

/** What a character wears now: an unbeaten rival shows the piece you can win (play.html line 2817). */
export function rivalWears(r: RivalSpec, beaten: boolean): readonly ItemId[] {
  return r.kind === 'rival' && !beaten ? [r.item] : r.wears;
}

export type NpcKind = 'event' | 'job' | 'shop' | 'ferry' | 'tag' | 'acad' | 'race';

export interface NpcSpec {
  kind: NpcKind;
  name: string;
  at: Spot2d;
  look: Look;
  wears: readonly ItemId[];
}

/**
 * The other Downtown characters. Foreman Flo wears a straw hat in 2D, a Sunset Shore piece that
 * has no 3D model yet, so she wears nothing here.
 */
export const NPCS: readonly NpcSpec[] = [
  { kind: 'event', name: 'DJ Zone', at: corner2d(3, 2), look: { skin: '#c68642', shirt: '#ffee00', pants: '#0066cc', hair: 0, hairColor: '#111111' }, wears: ['phones'] },
  { kind: 'job', name: 'Pizza Pat', at: corner2d(4, 3), look: { skin: '#ffdbac', shirt: '#ffffff', pants: '#cc2222', hair: 1, hairColor: '#c0392b' }, wears: [] },
  { kind: 'shop', name: 'Stylist Sky', at: corner2d(3, 3), look: { skin: '#e0ac69', shirt: '#b06cff', pants: '#222222', hair: 3, hairColor: '#ff6fb5' }, wears: ['party'] },
  { kind: 'ferry', name: 'Captain Coral', at: corner2d(5, 3), look: { skin: '#c68642', shirt: '#f2f2f2', pants: '#1f5f8b', hair: 1, hairColor: '#f2f2f2' }, wears: ['cap'] },
  { kind: 'tag', name: 'Marshal Max', at: corner2d(4, 2), look: { skin: '#8d5524', shirt: '#22252e', pants: '#f2f2f2', hair: 1, hairColor: '#111111' }, wears: ['visor'] },
  { kind: 'acad', name: 'Professor Block', at: corner2d(2, 1), look: { skin: '#e0ac69', shirt: '#f7931a', pants: '#22252e', hair: 1, hairColor: '#f2f2f2' }, wears: ['shades'] },
  { kind: 'race', name: 'Foreman Flo', at: corner2d(2, 3), look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#5b4636', hair: 3, hairColor: '#6b3e1e' }, wears: [] },
];

export function npcOf(kind: NpcKind): NpcSpec {
  const n = NPCS.find((x) => x.kind === kind);
  if (!n) throw new Error(`no ${kind}`);
  return n;
}

/** The pieces the player must own before the boss will dance (has4, play.html line 2346). */
export const BOSS_NEEDS: readonly ItemId[] = ['cap', 'shades', 'jacket', 'shoes'];

export function isRivalId(v: string): v is RivalId {
  return RIVALS.some((r) => r.id === v);
}
