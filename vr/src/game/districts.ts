/**
 * The districts as data: Downtown, Sunset Shore, Frosty Harbour and Lightning Hills, the 2D game's
 * DIST[0] to DIST[3] (play.html lines 251 to 323). Everything that differs from one district to
 * the next is here: the map generator, where the player arrives, the palette, the five pieces won
 * there, the rivals and the boss, the other characters, the song, the event and the delivery job.
 * test/unit/districts.test.ts checks it against play.html through the committed fixture.
 */
import type { StringKey } from '../i18n/strings';
import { genDowntown, genFrost, genHills, genShore, type TileMap } from '../world/map';
import { DOWNTOWN_ITEMS, FROST_ITEMS, HILLS_ITEMS, SHORE_ITEMS, type DistrictItemId } from './items';
import {
  DOWNTOWN_NPCS, DOWNTOWN_RIVALS, FROST_NPCS, FROST_RIVALS, HILLS_NPCS, HILLS_RIVALS, SHORE_NPCS, SHORE_RIVALS,
  type NpcKind, type NpcSpec, type RivalId, type RivalSpec,
} from './rivals';
import type { SongPattern } from './song';

export const DISTRICT_IDS = ['down', 'shore', 'frost', 'hills'] as const;
export type DistrictId = (typeof DISTRICT_IDS)[number];

/** How a district looks in 3D: the 2D palette plus the sky and ground the 3D world needs. */
export interface DistrictLook {
  /** Building colours (DIST[i].bld) and the grass (DIST[i].grass). */
  bld: readonly string[];
  grass: string;
  skyTop: string;
  skyHorizon: string;
  /** Fog starts and ends here (metres); a snowy harbour is a little hazier. */
  fogNear: number;
  fogFar: number;
}

export interface DistrictSpec {
  id: DistrictId;
  index: number;
  name: StringKey;
  gen: () => TileMap;
  /** Where play starts in this district after loading (DIST[i].spawn), in tiles. */
  spawn: { x: number; y: number };
  /** Where the ferry arrives (DIST[i].ferrySpawn). */
  ferrySpawn: { x: number; y: number };
  /** The 2D string suffix for the district's delivery and event texts ('' for Downtown). */
  sfx: '' | '2' | '3' | '4';
  /** Icy streets (D.slip): only a look in VR, never a slide (C1, C2). */
  slip: boolean;
  /** The short delivery clock of Lightning Hills (D.fast). */
  fast: boolean;
  look: DistrictLook;
  /** The five pieces won here: three from the rivals, the event's, the boss's crown. */
  items: readonly [DistrictItemId, DistrictItemId, DistrictItemId, DistrictItemId, DistrictItemId];
  rivals: readonly RivalSpec[];
  bossId: RivalId;
  eventItem: DistrictItemId;
  npcs: readonly NpcSpec[];
  song: SongPattern;
  /** Goal and talk keys (DIST[i].objEvent and so on). */
  objEvent: StringKey;
  prEvent: StringKey;
  objBoss: StringKey;
  bossNeed: StringKey;
  winT: StringKey;
  winP: StringKey;
  /** Deliveries go to corners up to this block row (DIST[i].byMax). */
  byMax: number;
  /** Where the parked cars stand at the start of a session (DIST[i].cars), in tiles. */
  cars: readonly (readonly [number, number])[];
}

export const DISTRICTS: readonly DistrictSpec[] = [
  {
    id: 'down', index: 0, name: 'dDown', gen: genDowntown, spawn: { x: 30, y: 21 }, ferrySpawn: { x: 47, y: 24 }, sfx: '', slip: false, fast: false,
    look: { bld: ['#e4572e', '#4f86c6', '#f2c14e', '#8f6ac4', '#3fa796', '#d96c9f'], grass: '#6cbf5a', skyTop: '#5fa8f0', skyHorizon: '#d6ecff', fogNear: 45, fogFar: 190 },
    items: DOWNTOWN_ITEMS, rivals: DOWNTOWN_RIVALS, bossId: 'boss', eventItem: 'shoes', npcs: DOWNTOWN_NPCS,
    song: { bass: [0, -1, -1, 0, -1, -1, 12, -1, 0, -1, 10, 12, -1, -1, 7, -1], roots: [82.4, 82.4, 110, 82.4, 82.4, 82.4, 98, 110], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], mel: null },
    objEvent: 'objDj', prEvent: 'prDj', objBoss: 'objBoss', bossNeed: 'bossNeed', winT: 'king', winP: 'kingP', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40], [54, 26]],
  },
  {
    id: 'shore', index: 1, name: 'dShore', gen: genShore, spawn: { x: 9, y: 26 }, ferrySpawn: { x: 9, y: 26 }, sfx: '2', slip: false, fast: false,
    look: { bld: ['#ff9aa2', '#ffc9a3', '#8fdcc0', '#8cc8f5', '#b9bfe8', '#ffe08a'], grass: '#7ccf6a', skyTop: '#ff9e7a', skyHorizon: '#ffe3c2', fogNear: 50, fogFar: 200 },
    items: SHORE_ITEMS, rivals: SHORE_RIVALS, bossId: 'sboss', eventItem: 'sandals', npcs: SHORE_NPCS,
    song: { bass: [0, -1, 7, -1, -1, 12, -1, 7, 0, -1, -1, 7, 12, -1, 10, -1], roots: [110, 110, 146.8, 130.8, 110, 110, 98, 130.8], kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0], mel: [-1, 12, -1, 16, 19, -1, 16, -1, 12, -1, 14, -1, 16, -1, -1, -1] },
    objEvent: 'objGuard', prEvent: 'prGuard', objBoss: 'objBoss2', bossNeed: 'bossNeed2', winT: 'king2', winP: 'kingP2', byMax: 2, cars: [[24, 13], [35, 8], [14, 22], [44, 22], [50, 4]],
  },
  {
    id: 'frost', index: 2, name: 'dFrost', gen: genFrost, spawn: { x: 53, y: 13 }, ferrySpawn: { x: 53, y: 13 }, sfx: '3', slip: true, fast: false,
    look: { bld: ['#7fa8d9', '#9aa7c7', '#c9d6ea', '#6f8fb8', '#a9c4dd', '#dfe7f2'], grass: '#eef3f8', skyTop: '#8fb4dd', skyHorizon: '#eef4fb', fogNear: 35, fogFar: 160 },
    items: FROST_ITEMS, rivals: FROST_RIVALS, bossId: 'fboss', eventItem: 'skates', npcs: FROST_NPCS,
    song: { bass: [0, -1, -1, 7, -1, 0, -1, -1, 12, -1, -1, 7, -1, 10, -1, -1], roots: [73.4, 73.4, 98, 87.3, 73.4, 73.4, 110, 98], kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0], mel: [19, -1, -1, 16, -1, -1, 12, -1, 14, -1, -1, 16, -1, -1, -1, -1] },
    objEvent: 'objKeeper', prEvent: 'prKeeper', objBoss: 'objBoss3', bossNeed: 'bossNeed3', winT: 'king3', winP: 'kingP3', byMax: 4, cars: [[24, 13], [35, 26], [14, 22], [44, 31], [20, 40]],
  },
  {
    id: 'hills', index: 3, name: 'dHills', gen: genHills, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '4', slip: false, fast: true,
    look: { bld: ['#f7931a', '#3a3d4d', '#ffb454', '#5c6078', '#e07b00', '#8a8fa8'], grass: '#4f9a72', skyTop: '#4a7fc2', skyHorizon: '#cfe2f5', fogNear: 45, fogFar: 190 },
    items: HILLS_ITEMS, rivals: HILLS_RIVALS, bossId: 'hboss', eventItem: 'boots', npcs: HILLS_NPCS,
    song: { bass: [0, -1, 12, -1, 0, -1, 7, -1, 0, -1, 12, -1, 10, -1, 7, -1], roots: [98, 98, 130.8, 110, 98, 98, 87.3, 110], kick: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0], mel: [12, -1, 16, -1, 19, -1, 24, -1, 19, -1, 16, -1, 12, -1, -1, -1] },
    objEvent: 'objMila', prEvent: 'prMila', objBoss: 'objBoss4', bossNeed: 'bossNeed4', winT: 'king4', winP: 'kingP4', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
  },
];

export const DOWNTOWN: DistrictSpec = DISTRICTS[0]!;

export function districtAt(i: number): DistrictSpec {
  return DISTRICTS[i] ?? DOWNTOWN;
}

/** The district a rival lives in. */
export function districtOf(r: RivalSpec): DistrictSpec {
  return districtAt(r.district);
}

/** The pieces the boss wants to see before dancing: the district's first four (has4, play.html line 2346). */
export function bossNeeds(d: DistrictSpec): readonly DistrictItemId[] {
  return d.items.slice(0, 4);
}

/** A character of a district by kind, or null if the district has none (the Shore has no Professor Block). */
export function npcIn(d: DistrictSpec, kind: NpcKind): NpcSpec | null {
  return d.npcs.find((n) => n.kind === kind) ?? null;
}

/** A district is open from the start (Downtown) or once the previous district's boss is beaten (distOpen, play.html line 1873). */
export function districtOpen(done: Readonly<Partial<Record<RivalId, boolean>>>, i: number): boolean {
  const prev = DISTRICTS[i - 1];
  return i === 0 || (!!prev && !!done[prev.bossId]);
}
