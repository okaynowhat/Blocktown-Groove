// Types for parity2d.mjs (the 2D game's data, read from play.html).
export interface Npc2d {
  type: string;
  name: string;
  px: number;
  py: number;
  look: { skin: string; shirt: string; pants: string; hair: number; hairc: string };
  o: { id?: string; item?: string; diff?: number; dens?: number; len?: number; dbl?: number; gust?: number; adj?: number; items?: Record<string, number> };
}
export interface Song2d {
  bass: number[];
  roots: number[];
  kick: number[];
  mel: number[] | null;
}
export interface Voice2d {
  kind: 'tone' | 'noise';
  wave?: string;
  f0?: number;
  f1?: number;
  dur: number;
  vol: number;
  highpass?: number;
}
export interface Zone2d {
  cxTiles: number;
  cyTiles: number;
  r0: number;
  rEnd: number;
  dur: number;
  outGrace: number;
  outAt0: number;
  outAtStep: number;
  coins: number;
  bots: string[];
  item: string;
}
export interface Delivery2d {
  fastMin: number;
  fastDiv: number;
  min: number;
  div: number;
  minDist: number;
  radius: number;
  coins: number;
  blocks: number;
  byMax: number;
}
export interface Spot2d {
  id: 'hut' | 'chest' | 'vault' | 'kiosk' | 'board' | 'cody';
  c: [number, number];
  kind: 'box' | 'guy';
  name: string | null;
  look: { skin: string; shirt: string; pants: string; hair: number; hairc: string } | null;
  items: Record<string, number> | null;
  any: boolean;
}
export interface PlaceRun2d {
  msg: { ok: boolean; key: string; args: number[] } | null;
  coins: number;
  blocks: number;
  pending: number;
  fun: Record<string, unknown> | null;
  chest: { w: [number, number, number, number]; c: number } | null;
  board: { seed: number; bad: number; flip: number } | null;
  offer: number | null;
}
export interface AcademyRun2d {
  /** The last sound the 2D lesNext() played in this step, or null. */
  sound: string | null;
  les: { c: number; i: number; step: number; wrong: boolean; doneNow: boolean; mini: unknown } | null;
  coins: number;
  owned: string[];
  done: number[];
}
/** The 2D car rules (pixels, pixels per second, per-second friction factors). */
export interface CarRule2d {
  colors: string[];
  near: number;
  exits: [number, number][];
  exitRadius: number;
  angleRule: boolean;
  accel: number;
  accelSlip: number;
  friction: number;
  frictionSlip: number;
  maxSpeed: number;
  radius: number;
}

/** One of the districts one to four (DIST[0] to DIST[3]) as the fixture stores it. */
export interface District2d {
  id: string;
  index: number;
  nameK: string;
  spawn: [number, number];
  ferrySpawn: [number, number];
  sfx: string;
  slip?: number;
  fast?: number;
  bld: string[];
  grass: string;
  items: string[];
  rids: string[];
  bossId: string;
  eventItem: string;
  objEvent: string;
  prEvent: string;
  objBoss: string;
  bossNeed: string;
  winT: string;
  winP: string;
  byMax: number;
  cars: [number, number][];
  song: Song2d;
  npcs: Npc2d[];
  /** The map, one string per row: each tile is the character with code 48 + tile. */
  rows: string[];
  charts: Record<string, [number, number][]>;
}
export interface Hunt2d {
  fn: string;
  t: number;
  total: number;
  /** The flags between total and shells: order, fee, cap, need and so on. */
  flags: Record<string, number>;
  item: string;
  obj: string;
  win: string;
  win2: string;
  fail: string;
  start: string;
  spots: [number, number][] | null;
  /** For random spots: count, tries, x0, x range, y0, y range, the tile they must be on. */
  rule?: number[];
}
export function hunts2d(src: string, tiles: number[], name: string, randoms: number[]): number[][];
export interface Snapshot {
  districts: District2d[];
  hunts: {
    shore: Hunt2d; frost: Hunt2d; hills: Hunt2d; neon: Hunt2d; cloud: Hunt2d; desert: Hunt2d; volcano: Hunt2d; coral: Hunt2d; star: Hunt2d;
    radius: number; coins: number; runs: { id: string; seed: number; spots: number[][] }[];
  };
  solid: number[];
  mini: Record<string, string>;
  distOpenRule: boolean;
  cars: CarRule2d;
  districtItemColors: Record<string, string>;
  rows: string[];
  samChart: [number, number][];
  charts: Record<string, [number, number][]>;
  downtown: { spawn: [number, number]; items: string[]; rids: string[]; bossId: string; eventItem: string; song: Song2d; npcs: Npc2d[] };
  songs: Song2d[];
  shop: [string, number][];
  dfee: [number, number][];
  palettes: { skins: string[]; hairc: string[]; shirts: string[]; pants: string[] };
  names: string[];
  itemColors: Record<string, string>;
  coinCap: number;
  winCoins: number;
  newSlotBlocks: number;
  zone: Zone2d;
  delivery: Delivery2d;
  nodeTriggers: string[];
  freeplayNodeGrade: number;
  gradeCuts: number[];
  spots: Spot2d[];
  placeRuns: PlaceRun2d[];
  stamps: { seed: number; flip: number; bits: number[] }[];
  academy: {
    courses: { p: string; key: string; L: { r: number; mini: string | null }[] }[];
    scams: number[];
    hwords: string[];
    fingerprints: string[];
    runs: AcademyRun2d[];
    stringKeys: number;
    stringsDigest: string;
  };
}
export interface Loaded extends Omit<Snapshot, 'rows' | 'samChart' | 'charts' | 'downtown' | 'palettes' | 'names' | 'itemColors' | 'shop' | 'dfee' | 'districts' | 'districtItemColors'> {
  districts: (Omit<District2d, 'rows' | 'charts'> & { tiles: number[] })[];
  genShore(): number[];
  genFrost(): number[];
  genHills(): number[];
  L: Record<'en' | 'et', Record<string, string>>;
  genDown(): number[];
  genNotes(n: { name: string; dens: number; len: number; dbl?: number }): { t: number; lane: number }[];
  BEAT: number;
  npcs: Npc2d[];
  SHOP: [string, number][];
  DFEE: [number, number][];
  SKINS: string[];
  HAIRC: string[];
  SHIRTS: string[];
  PANTS: string[];
  NAMES: string[];
  ICOL: Record<string, string>;
  schedStep(song: Song2d, step: number): Voice2d[];
}
export const PLAY_PATH: string;
export const hasPlay: boolean;
export function load2d(): Loaded;
export function academyKeys(en: Record<string, string>): string[];
export function snapshot(o: Loaded): Snapshot;

export interface Online2d {
  CHARTS: { id: string; name: string; type: string; dens: number; len: number; dbl?: number }[];
  consts: { NS: string; RELAY_DEF: string[]; EMOTES: number; ROOM_MAX: number; THEMES: number; KIND: number; TEAM_SHARE: number; TEAM_COINS: number; RESEND: number[]; GONE: number };
  make(now?: number): {
    scope: Record<string, unknown> & { clock: number; started: { id: string; mode: string }[]; room: Record<string, unknown> | null; save: Record<string, unknown> };
    api: Record<string, (...a: unknown[]) => unknown>;
    sent: { kind: number; tags: string[][]; content: string }[];
    subs: Record<string, { f: Record<string, unknown>; on: (ev: unknown) => void }>;
  };
}
export function online2d(): Online2d;
