/**
 * The districts as data: the 2D game's DIST[0] to DIST[9] (play.html lines 251 to 432), Downtown to
 * Star Station. Everything that differs from one district to
 * the next is here: the map generator, where the player arrives, the palette, the five pieces won
 * there, the rivals and the boss, the other characters, the song, the event and the delivery job.
 * test/unit/districts.test.ts checks it against play.html through the committed fixture.
 */
import type { StringKey } from '../i18n/strings';
import { genCloud, genCoral, genDesert, genDowntown, genFrost, genHills, genNeon, genShore, genStar, genVolcano, type TileMap } from '../world/map';
import {
  CLOUD_ITEMS, CORAL_ITEMS, DESERT_ITEMS, DOWNTOWN_ITEMS, FROST_ITEMS, HILLS_ITEMS, NEON_ITEMS, SHORE_ITEMS, STAR_ITEMS, VOLCANO_ITEMS, type DistrictItemId,
} from './items';
import {
  CLOUD_NPCS, CLOUD_RIVALS, CORAL_NPCS, CORAL_RIVALS, DESERT_NPCS, DESERT_RIVALS, DOWNTOWN_NPCS, DOWNTOWN_RIVALS, FROST_NPCS, FROST_RIVALS, HILLS_NPCS, HILLS_RIVALS,
  NEON_NPCS, NEON_RIVALS, SHORE_NPCS, SHORE_RIVALS, STAR_NPCS, STAR_RIVALS, VOLCANO_NPCS, VOLCANO_RIVALS,
  type NpcKind, type NpcSpec, type RivalId, type RivalSpec,
} from './rivals';
import type { SongPattern } from './song';

export const DISTRICT_IDS = ['down', 'shore', 'frost', 'hills', 'neon', 'cloud', 'desert', 'volcano', 'coral', 'star'] as const;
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
  sfx: '' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10';
  /** Icy streets (D.slip): only a look in VR, never a slide (C1, C2). */
  slip: boolean;
  /** The short delivery clock of Lightning Hills and Desert Circuit (D.fast). */
  fast: boolean;
  /**
   * The 2D district moods of districts five to ten (D.night, D.sky, D.ember, D.sea, D.space with
   * D.lowg). VR shows them only with the sky, the fog and slow small props: no overlay, no tint
   * pulse, nothing that moves the player (low gravity changes nothing on foot).
   */
  mood: 'night' | 'sky' | 'ember' | 'sea' | 'space' | null;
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
    id: 'down', index: 0, name: 'dDown', gen: genDowntown, spawn: { x: 30, y: 21 }, ferrySpawn: { x: 47, y: 24 }, sfx: '', slip: false, fast: false, mood: null,
    look: { bld: ['#e4572e', '#4f86c6', '#f2c14e', '#8f6ac4', '#3fa796', '#d96c9f'], grass: '#6cbf5a', skyTop: '#5fa8f0', skyHorizon: '#d6ecff', fogNear: 45, fogFar: 190 },
    items: DOWNTOWN_ITEMS, rivals: DOWNTOWN_RIVALS, bossId: 'boss', eventItem: 'shoes', npcs: DOWNTOWN_NPCS,
    song: { bass: [0, -1, -1, 0, -1, -1, 12, -1, 0, -1, 10, 12, -1, -1, 7, -1], roots: [82.4, 82.4, 110, 82.4, 82.4, 82.4, 98, 110], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], mel: null },
    objEvent: 'objDj', prEvent: 'prDj', objBoss: 'objBoss', bossNeed: 'bossNeed', winT: 'king', winP: 'kingP', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40], [54, 26]],
  },
  {
    id: 'shore', index: 1, name: 'dShore', gen: genShore, spawn: { x: 9, y: 26 }, ferrySpawn: { x: 9, y: 26 }, sfx: '2', slip: false, fast: false, mood: null,
    look: { bld: ['#ff9aa2', '#ffc9a3', '#8fdcc0', '#8cc8f5', '#b9bfe8', '#ffe08a'], grass: '#7ccf6a', skyTop: '#ff9e7a', skyHorizon: '#ffe3c2', fogNear: 50, fogFar: 200 },
    items: SHORE_ITEMS, rivals: SHORE_RIVALS, bossId: 'sboss', eventItem: 'sandals', npcs: SHORE_NPCS,
    song: { bass: [0, -1, 7, -1, -1, 12, -1, 7, 0, -1, -1, 7, 12, -1, 10, -1], roots: [110, 110, 146.8, 130.8, 110, 110, 98, 130.8], kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0], mel: [-1, 12, -1, 16, 19, -1, 16, -1, 12, -1, 14, -1, 16, -1, -1, -1] },
    objEvent: 'objGuard', prEvent: 'prGuard', objBoss: 'objBoss2', bossNeed: 'bossNeed2', winT: 'king2', winP: 'kingP2', byMax: 2, cars: [[24, 13], [35, 8], [14, 22], [44, 22], [50, 4]],
  },
  {
    id: 'frost', index: 2, name: 'dFrost', gen: genFrost, spawn: { x: 53, y: 13 }, ferrySpawn: { x: 53, y: 13 }, sfx: '3', slip: true, fast: false, mood: null,
    look: { bld: ['#7fa8d9', '#9aa7c7', '#c9d6ea', '#6f8fb8', '#a9c4dd', '#dfe7f2'], grass: '#eef3f8', skyTop: '#8fb4dd', skyHorizon: '#eef4fb', fogNear: 35, fogFar: 160 },
    items: FROST_ITEMS, rivals: FROST_RIVALS, bossId: 'fboss', eventItem: 'skates', npcs: FROST_NPCS,
    song: { bass: [0, -1, -1, 7, -1, 0, -1, -1, 12, -1, -1, 7, -1, 10, -1, -1], roots: [73.4, 73.4, 98, 87.3, 73.4, 73.4, 110, 98], kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0], mel: [19, -1, -1, 16, -1, -1, 12, -1, 14, -1, -1, 16, -1, -1, -1, -1] },
    objEvent: 'objKeeper', prEvent: 'prKeeper', objBoss: 'objBoss3', bossNeed: 'bossNeed3', winT: 'king3', winP: 'kingP3', byMax: 4, cars: [[24, 13], [35, 26], [14, 22], [44, 31], [20, 40]],
  },
  {
    id: 'hills', index: 3, name: 'dHills', gen: genHills, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '4', slip: false, fast: true, mood: null,
    look: { bld: ['#f7931a', '#3a3d4d', '#ffb454', '#5c6078', '#e07b00', '#8a8fa8'], grass: '#4f9a72', skyTop: '#4a7fc2', skyHorizon: '#cfe2f5', fogNear: 45, fogFar: 190 },
    items: HILLS_ITEMS, rivals: HILLS_RIVALS, bossId: 'hboss', eventItem: 'boots', npcs: HILLS_NPCS,
    song: { bass: [0, -1, 12, -1, 0, -1, 7, -1, 0, -1, 12, -1, 10, -1, 7, -1], roots: [98, 98, 130.8, 110, 98, 98, 87.3, 110], kick: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0], mel: [12, -1, 16, -1, 19, -1, 24, -1, 19, -1, 16, -1, 12, -1, -1, -1] },
    objEvent: 'objMila', prEvent: 'prMila', objBoss: 'objBoss4', bossNeed: 'bossNeed4', winT: 'king4', winP: 'kingP4', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
  },
  {
    id: 'neon', index: 4, name: 'dNeon', gen: genNeon, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '5', slip: false, fast: false, mood: 'night',
    look: { bld: ['#3b2f8f', '#7a2a8c', '#1f6f8c', '#8c2a5e', '#4a3fa8', '#2a5e8c'], grass: '#2c3358', skyTop: '#0d0b2e', skyHorizon: '#3a2c74', fogNear: 40, fogFar: 170 },
    items: NEON_ITEMS, rivals: NEON_RIVALS, bossId: 'eboss', eventItem: 'glowkicks', npcs: NEON_NPCS,
    song: { bass: [0, -1, 0, 12, -1, 0, -1, 7, 0, -1, 0, 12, -1, 10, 7, -1], roots: [87.3, 87.3, 116.5, 103.8, 87.3, 87.3, 77.8, 103.8], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0], mel: [24, -1, 19, -1, 24, -1, 19, 15, -1, 19, -1, 22, -1, 19, -1, -1] },
    objEvent: 'objSue', prEvent: 'prSue', objBoss: 'objBoss5', bossNeed: 'bossNeed5', winT: 'king5', winP: 'kingP5', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
  },
  {
    id: 'cloud', index: 5, name: 'dCloud', gen: genCloud, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '6', slip: false, fast: false, mood: 'sky',
    look: { bld: ['#f2f6fb', '#8cc8f5', '#f7931a', '#b9d4ee', '#5fa8e0', '#ffd9a3'], grass: '#cfe3f5', skyTop: '#6fb0f5', skyHorizon: '#f4f9ff', fogNear: 50, fogFar: 200 },
    items: CLOUD_ITEMS, rivals: CLOUD_RIVALS, bossId: 'kboss', eventItem: 'windboots', npcs: CLOUD_NPCS,
    song: { bass: [0, -1, 7, -1, 12, -1, 7, -1, 0, -1, 7, -1, 14, -1, 12, -1], roots: [110, 110, 130.8, 146.8, 110, 110, 98, 146.8], kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], mel: [16, -1, 19, -1, 21, -1, 24, -1, 21, -1, 19, -1, 16, -1, 14, -1] },
    objEvent: 'objRae', prEvent: 'prRae', objBoss: 'objBoss6', bossNeed: 'bossNeed6', winT: 'king6', winP: 'kingP6', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
  },
  {
    id: 'desert', index: 6, name: 'dDesert', gen: genDesert, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '7', slip: false, fast: true, mood: null,
    look: { bld: ['#d98e5a', '#c96f4a', '#e8b87a', '#b85c3c', '#f0d0a0', '#a8744a'], grass: '#e8cf8f', skyTop: '#e89a52', skyHorizon: '#ffe8c2', fogNear: 45, fogFar: 185 },
    items: DESERT_ITEMS, rivals: DESERT_RIVALS, bossId: 'dboss', eventItem: 'dshoes', npcs: DESERT_NPCS,
    song: { bass: [0, -1, 0, -1, 7, -1, 5, -1, 0, -1, 0, 12, -1, 7, 5, -1], roots: [98, 98, 103.8, 98, 130.8, 116.5, 98, 103.8], kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], mel: [12, 13, 16, -1, 13, 12, -1, 10, 12, -1, 16, 17, 16, -1, 13, -1] },
    objEvent: 'objRosa', prEvent: 'prRosa', objBoss: 'objBoss7', bossNeed: 'bossNeed7', winT: 'king7', winP: 'kingP7', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40], [54, 26], [10, 13]],
  },
  {
    id: 'volcano', index: 7, name: 'dVolcano', gen: genVolcano, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '8', slip: false, fast: false, mood: 'ember',
    look: { bld: ['#5c4a4a', '#8a3b2a', '#3f3a44', '#c4552d', '#6e5a52', '#2f2b33'], grass: '#5a4a48', skyTop: '#3a2030', skyHorizon: '#d9774a', fogNear: 40, fogFar: 170 },
    items: VOLCANO_ITEMS, rivals: VOLCANO_RIVALS, bossId: 'wboss', eventItem: 'lavaboots', npcs: VOLCANO_NPCS,
    song: { bass: [0, -1, -1, 0, 3, -1, 0, -1, 0, -1, -1, 0, 5, -1, 3, -1], roots: [73.4, 73.4, 87.3, 73.4, 98, 87.3, 73.4, 65.4], kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0], mel: [12, -1, 15, -1, 12, -1, 19, 17, 15, -1, 12, -1, 10, -1, 12, -1] },
    objEvent: 'objCora', prEvent: 'prCora', objBoss: 'objBoss8', bossNeed: 'bossNeed8', winT: 'king8', winP: 'kingP8', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
  },
  {
    id: 'coral', index: 8, name: 'dCoral', gen: genCoral, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '9', slip: false, fast: false, mood: 'sea',
    look: { bld: ['#3fb8c4', '#2a8fa8', '#7fd6d0', '#1f6f8c', '#55c2e0', '#bfeef0'], grass: '#2a7f8f', skyTop: '#0f5a7a', skyHorizon: '#5fc4d0', fogNear: 30, fogFar: 140 },
    items: CORAL_ITEMS, rivals: CORAL_RIVALS, bossId: 'uboss', eventItem: 'fins', npcs: CORAL_NPCS,
    song: { bass: [0, -1, -1, 7, -1, -1, 12, -1, 0, -1, -1, 7, -1, 10, -1, 7], roots: [65.4, 65.4, 87.3, 77.8, 65.4, 65.4, 98, 87.3], kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], mel: [19, -1, -1, 24, -1, 22, -1, 19, -1, -1, 17, -1, 19, -1, -1, -1] },
    objEvent: 'objDara', prEvent: 'prDara', objBoss: 'objBoss9', bossNeed: 'bossNeed9', winT: 'king9', winP: 'kingP9', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
  },
  {
    id: 'star', index: 9, name: 'dStar', gen: genStar, spawn: { x: 47, y: 24 }, ferrySpawn: { x: 47, y: 24 }, sfx: '10', slip: false, fast: false, mood: 'space',
    look: { bld: ['#8a93a3', '#5c6078', '#cfd3dc', '#3a4a7a', '#a9b4c8', '#f7931a'], grass: '#1b1f3a', skyTop: '#04051a', skyHorizon: '#232a55', fogNear: 55, fogFar: 220 },
    items: STAR_ITEMS, rivals: STAR_RIVALS, bossId: 'xboss', eventItem: 'moonboots', npcs: STAR_NPCS,
    song: { bass: [0, -1, 12, -1, 7, -1, 12, -1, 0, -1, 12, -1, 5, -1, 7, 12], roots: [55, 55, 65.4, 73.4, 55, 55, 82.4, 73.4], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1], mel: [24, -1, -1, 19, -1, -1, 24, 26, -1, 24, -1, 19, -1, 17, 19, -1] },
    objEvent: 'objTess', prEvent: 'prTess', objBoss: 'objBoss10', bossNeed: 'bossNeed10', winT: 'king10', winP: 'kingP10', byMax: 4, cars: [[28, 22], [35, 18], [14, 30], [44, 13], [20, 40]],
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
