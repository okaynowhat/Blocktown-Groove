import { GRID_X, GRID_Y, GRID_Z, MAX_PLACED } from '../world/blocks';
import { MAX_PENDING, type NodeState } from '../game/node';
import { ACADEMY_PIECES, DISTRICT_ITEMS, OWNED_ITEMS, type DistrictItemId, type ItemId, type OwnedItemId } from '../game/items';
import { RIVALS, type RivalId } from '../game/rivals';
import { DISTRICTS, DISTRICT_IDS, districtAt, districtOpen, type DistrictId } from '../game/districts';
import { NODE_HOME, buildLayout, nodeTileFree } from '../world/layout';
import { MAP_H, MAP_W } from '../world/map';
import { HAIR_COLORS, NAMES, PANTS, SHIRTS, SKINS } from '../game/looks';
import { CHEST, HUT, KIOSK, newPlaceState, type Chest, type PlaceState } from '../game/places';

/**
 * The key is kept from 0.1.0. Format 2 (0.2.0) holds three player profiles; format 3 (0.3.0) adds
 * each player's place state and the device's buried chest. The chest holds coins, so the format
 * number goes up: an older version then leaves the save alone instead of dropping the chest.
 */
export const SAVE_KEY = 'blocktown-groove-vr-v1';
/**
 * Format 4 (0.4.0) adds each player's Block Academy progress and the academy's six pieces. They
 * are worth something (coins earned, pieces worn), and 0.3.0 would silently drop both and save
 * over them, so the number goes up again: 0.3.0 then leaves a format 4 save alone.
 */
/**
 * Format 5 (0.5.0) adds districts: the district each player is in, their placed blocks per
 * district (the 2D game keeps its builds per district too, s.mods[d]), where their node stands
 * and whether they carry it, the "district complete" page per district, and the new districts'
 * pieces and rivals. Placed blocks change shape (a list per district instead of one list), which
 * 0.4.0 would reset, so the number goes up: 0.4.0 then leaves a format 5 save alone.
 */
/**
 * Format 6 (0.7.0) adds districts five to ten: their placed blocks, pieces, rivals and "district
 * complete" pages, and a district index up to 9. Nothing older changes shape, but 0.6.0 would read
 * a format 5 save made by 0.7.0 and drop everything from the new districts the next time it saved,
 * so the number goes up: 0.6.0 then leaves a format 6 save alone.
 */
/**
 * Format 7 (0.8.0) adds online play: each player's switch (`settings.online`, off by default) and
 * signing key (`sk`). Nothing older changes shape, but 0.7.0 would read a format 6 save made by
 * 0.8.0 and drop the key the next time it saved, and a player's published scores and builds are
 * tied to that key, so the number goes up: 0.7.0 then leaves a format 7 save alone, and a format 5
 * or 6 save is converted once, with a backup of its original text first.
 */
export const SAVE_FORMAT = 7;
export const PROFILE_SLOTS = 3;
/** A new player's blocks, as the 2D game's newSlot() (play.html line 767). */
export const START_BLOCKS = 10;
/** Blocktown's own supply limit: the 2D persist() caps coins here (play.html line 866). */
export const COIN_CAP = 21_000_000;
const MAX_COUNT = 1_000_000;

export type Lang = 'en' | 'et';
export type Posture = 'standing' | 'seated';
export type MoveMode = 'teleport' | 'smooth';
export type TurnStep = 30 | 45;
export type Hand = 'right' | 'left';

export interface Settings {
  posture: Posture;
  move: MoveMode;
  turn: TurnStep;
  vignette: boolean;
  hand: Hand;
  /**
   * Driving (experimental): off unless the player switches it on. An optional key in format 5:
   * a 0.5.0 build reads settings key by key and drops this one, which only switches driving off.
   */
  drive: boolean;
  /**
   * Online play (0.8.0, format 7): off unless a grown-up agreed on the Online page. Per player. A
   * missing value (a format 6 save or older) is off.
   */
  online: boolean;
  // Accessibility and performance (0.9.0). Optional keys with defaults: a 0.8.0 build drops them
  // when it saves, which only puts them back to their defaults.
  /** Calm battles: the district twists (dimming, sway, sand, tint, bubbles, spin), the snow and the speed-up are off. */
  calmBattles: boolean;
  /** Calm world: Volcano Valley's embers and Coral Deep's bubbles are off. */
  calmWorld: boolean;
  /** Text size: 0 normal, 1 large, 2 extra large (every panel grows with its text). */
  textSize: TextSize;
  /** High-contrast arrows: white arrows with a dark edge in every lane (the shape still shows the lane). */
  contrast: boolean;
  /** Captions for sounds that carry information. */
  captions: boolean;
  /** Volume of everything, in steps: 0 quiet to 3 full. */
  volume: Volume;
  /** One-handed play: everything on the main hand's controller, the wrist panel floats when called. */
  oneHand: boolean;
  /** How much a seated player is lifted, in centimetres (30, 45 or 60). */
  seatLift: SeatLift;
  /** Lower detail for slower headsets: shorter view, no drifting specks, fewer far figures, a smaller frame. */
  lowDetail: boolean;
  /** Hand tracking (experimental, off unless switched on). */
  hands: boolean;
}

export type TextSize = 0 | 1 | 2;
export type Volume = 0 | 1 | 2 | 3;
export type SeatLift = 30 | 45 | 60;

/** A look as indexes into the 2D creator's palettes (play.html lines 757 to 760). */
export interface LookChoice {
  skin: number;
  hair: number;
  hairc: number;
  shirt: number;
  pants: number;
}

/** One player: name, look, progress and settings (the 2D game keeps settings per player too). */
export interface Profile {
  /**
   * A random number that tells this player apart from one made later in the same slot (0.6.0, an
   * optional key: a save without it gets a new one, and a 0.5.0 build drops it, which only means the
   * driving warning shows again).
   */
  pid: number;
  /** Index into the preset names (no typed names). */
  ni: number;
  look: LookChoice;
  settings: Settings;
  coins: number;
  blocks: number;
  /** The district played in (0 to 3). Where in it is not saved: play starts at its spawn. */
  d: number;
  /** Blocks placed, per district. */
  placed: Record<DistrictId, [number, number, number][]>;
  /** Pieces won in the districts. */
  items: Record<DistrictItemId, boolean>;
  /** Shop items bought. */
  owned: Record<OwnedItemId, boolean>;
  /** Whether each piece is worn (only matters once it is had). */
  wear: Record<ItemId, boolean>;
  /** Rivals beaten in the story. */
  done: Record<RivalId, boolean>;
  /** Best score per rival's song. */
  best: Record<RivalId, number>;
  node: NodeState;
  /** Each district's "complete" page has been shown (it waits for the next play if it was missed). */
  crownSeen: Record<DistrictId, boolean>;
  /** The Downtown places: the hut's rolls, the vault, the Lightning lane, the board, Cody. */
  fun: PlaceState;
  /** Block Academy: for each of the six courses, one bit per lesson passed (0 to 127). */
  acad: number[];
  /**
   * Online play's signing key (0.8.0, format 7): 64 hex digits made with crypto.getRandomValues the
   * first time online play is switched on, or null. It is kept only here, is never shown or sent
   * (only signatures made with it are), and goes when the player is deleted. A key that is not
   * 64 lowercase hex digits for a number from 1 to the curve order minus one is dropped (listed as `sk`).
   */
  sk: string | null;
  /** Team goal payouts in dance rooms today (0.8.0): the day (as the places count days) and how many (at most 5). */
  teamPay: { day: number; n: number };
}

export interface SaveData {
  fmt: typeof SAVE_FORMAT;
  lang: Lang;
  /** The slot played last. */
  cur: number;
  slots: (Profile | null)[];
  /** The buried chest, shared by every player on this device (as the 2D store.chest). */
  chest: Chest | null;
}

export function defaultSettings(): Settings {
  return {
    posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right', drive: false, online: false,
    calmBattles: false, calmWorld: false, textSize: 0, contrast: false, captions: false, volume: 3, oneHand: false, seatLift: 45, lowDetail: false, hands: false,
  };
}

const flags = <K extends string>(keys: readonly K[], v: boolean): Record<K, boolean> =>
  Object.fromEntries(keys.map((k) => [k, v])) as Record<K, boolean>;
const RIVAL_IDS: readonly RivalId[] = RIVALS.map((r) => r.id);
const ALL_IDS: readonly ItemId[] = [...DISTRICT_ITEMS, ...OWNED_ITEMS];

/** A new player, as the 2D newSlot() and pickProfile(): the shirt follows the slot number (play.html line 923). */
/** A new player id: a whole number from 1 to 2^31 - 1. */
export function newPid(): number {
  return 1 + Math.floor(Math.random() * 0x7ffffffe);
}

const isPid = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 0x7fffffff;

export function newProfile(ni = 0, slot = 0): Profile {
  return {
    pid: newPid(),
    ni,
    look: { skin: 0, hair: 1, hairc: 0, shirt: slot % SHIRTS.length, pants: 0 },
    settings: defaultSettings(),
    coins: 0,
    blocks: START_BLOCKS,
    d: 0,
    placed: emptyPlaced(),
    items: flags(DISTRICT_ITEMS, false),
    owned: flags(OWNED_ITEMS, false),
    wear: flags(ALL_IDS, true),
    done: flags(RIVAL_IDS, false),
    best: Object.fromEntries(RIVAL_IDS.map((k) => [k, 0])) as Record<RivalId, number>,
    node: newNode(),
    crownSeen: flags(DISTRICT_IDS, false),
    fun: newPlaceState(),
    acad: [0, 0, 0, 0, 0, 0],
    sk: null,
    teamPay: { day: -1, n: 0 },
  };
}

/** The order of secp256k1: a signing key is a number from 1 to this minus one. */
const CURVE_N = 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141';

/** A signing key as stored: 64 lowercase hex digits for a number from 1 to the curve order minus one. */
export function isStoredKey(x: unknown): x is string {
  return typeof x === 'string' && /^[0-9a-f]{64}$/.test(x) && x < CURVE_N && /[1-9a-f]/.test(x);
}

/** A node standing at its first place in Downtown, with nothing checked yet. */
export function newNode(): NodeState {
  return { height: 0, pending: 0, rejected: 0, d: NODE_HOME.district, x: NODE_HOME.x, y: NODE_HOME.y, carry: false };
}

export function defaultSave(lang: Lang): SaveData {
  return { fmt: SAVE_FORMAT, lang, cur: 0, slots: [null, null, null], chest: null };
}

/** Problems found while reading a save. Each one names the field that was reset. */
export type Issue = string;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function count(v: unknown, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
}

function oneOf<T extends string | number>(v: unknown, options: readonly T[]): v is T {
  return options.includes(v as T);
}

/** Reads one field, keeping the default (and noting it) when the stored value has the wrong type. */
function field<T>(src: Record<string, unknown>, key: string, ok: (v: unknown) => v is T, fallback: T, issues: Issue[]): T {
  if (!(key in src)) return fallback;
  if (ok(src[key])) return src[key];
  issues.push(key);
  return fallback;
}

/** Reads a nested object field by field; a missing object is quietly the default. */
function sub<T extends object>(v: unknown, name: string, issues: Issue[], read: (o: Record<string, unknown>, inner: Issue[]) => T, d: T): T {
  if (v === undefined) return d;
  if (!isRecord(v)) {
    issues.push(name);
    return d;
  }
  const inner: Issue[] = [];
  const out = read(v, inner);
  for (const k of inner) issues.push(`${name}.${k}`);
  return out;
}

const isBool = (x: unknown): x is boolean => typeof x === 'boolean';
const isCount = (x: unknown): x is number => count(x, MAX_COUNT);
/** Any whole number from 0 up; too large is clamped by the reader, not thrown away. */
const isWhole = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;
const clampCount = (n: number): number => Math.min(MAX_COUNT, n);

function readSettings(v: unknown, issues: Issue[]): Settings {
  const d = defaultSettings();
  return sub(v, 'settings', issues, (o, s) => ({
    posture: field(o, 'posture', (x): x is Posture => oneOf(x, ['standing', 'seated'] as const), d.posture, s),
    move: field(o, 'move', (x): x is MoveMode => oneOf(x, ['teleport', 'smooth'] as const), d.move, s),
    turn: field(o, 'turn', (x): x is TurnStep => oneOf(x, [30, 45] as const), d.turn, s),
    vignette: field(o, 'vignette', isBool, d.vignette, s),
    hand: field(o, 'hand', (x): x is Hand => oneOf(x, ['right', 'left'] as const), d.hand, s),
    drive: field(o, 'drive', isBool, d.drive, s),
    online: field(o, 'online', isBool, d.online, s),
    calmBattles: field(o, 'calmBattles', isBool, d.calmBattles, s),
    calmWorld: field(o, 'calmWorld', isBool, d.calmWorld, s),
    textSize: field(o, 'textSize', (x): x is TextSize => oneOf(x, [0, 1, 2] as const), d.textSize, s),
    contrast: field(o, 'contrast', isBool, d.contrast, s),
    captions: field(o, 'captions', isBool, d.captions, s),
    volume: field(o, 'volume', (x): x is Volume => oneOf(x, [0, 1, 2, 3] as const), d.volume, s),
    oneHand: field(o, 'oneHand', isBool, d.oneHand, s),
    seatLift: field(o, 'seatLift', (x): x is SeatLift => oneOf(x, [30, 45, 60] as const), d.seatLift, s),
    lowDetail: field(o, 'lowDetail', isBool, d.lowDetail, s),
    hands: field(o, 'hands', isBool, d.hands, s),
  }), d);
}

function readPlaced(v: unknown, name: string, issues: Issue[]): [number, number, number][] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) {
    issues.push(name);
    return [];
  }
  const seen = new Set<string>();
  const out: [number, number, number][] = [];
  let dropped = false;
  for (const c of v) {
    const ok = Array.isArray(c) && c.length === 3
      && count(c[0], GRID_X - 1) && count(c[1], GRID_Y - 1) && count(c[2], GRID_Z - 1);
    const key = ok ? `${c[0]},${c[1]},${c[2]}` : '';
    if (!ok || seen.has(key) || out.length >= MAX_PLACED) {
      dropped = true;
      continue;
    }
    seen.add(key);
    out.push([c[0], c[1], c[2]]);
  }
  if (dropped) issues.push(name);
  return out;
}

function readNode(v: unknown, done: Readonly<Partial<Record<RivalId, boolean>>>, issues: Issue[]): NodeState {
  const d = newNode();
  return sub(v, 'node', issues, (o, s) => {
    const n: NodeState = {
      height: clampCount(field(o, 'height', isWhole, 0, s)),
      pending: field(o, 'pending', (x): x is number => count(x, MAX_PENDING), 0, s),
      rejected: field(o, 'rejected', isCount, 0, s),
      d: field(o, 'd', (x): x is number => count(x, DISTRICTS.length - 1), d.d, s),
      // Inside the water border; whether the tile is free is checked when the district is built.
      x: field(o, 'x', (x): x is number => count(x, MAP_W - 2) && x >= 1, d.x, s),
      y: field(o, 'y', (x): x is number => count(x, MAP_H - 2) && x >= 1, d.y, s),
      carry: field(o, 'carry', isBool, d.carry, s),
    };
    // A position read only in part is no position, and a node in a district not open yet or on a
    // tile where it cannot stand could never be reached: back to the first place.
    const partial = s.some((k) => k === 'd' || k === 'x' || k === 'y');
    if (partial || !nodePlaceOk(n, done)) {
      if (!partial) s.push('tile');
      Object.assign(n, { d: d.d, x: d.x, y: d.y });
    }
    return n;
  }, d);
}

/** Is the node's saved spot one where it can stand, in a district open to the player? */
function nodePlaceOk(n: NodeState, done: Readonly<Partial<Record<RivalId, boolean>>>): boolean {
  if (!districtOpen(done, n.d)) return false;
  return nodeTileFree(buildLayout(districtAt(n.d), null), n.x, n.y);
}

/** No placed blocks in any district. */
function emptyPlaced(): Record<DistrictId, [number, number, number][]> {
  return Object.fromEntries(DISTRICT_IDS.map((id) => [id, []])) as unknown as Record<DistrictId, [number, number, number][]>;
}

/** Placed blocks per district (format 5), or the one list of earlier formats, which were all in Downtown. */
function readPlacedAll(v: unknown, fmt: number, issues: Issue[]): Record<DistrictId, [number, number, number][]> {
  const out = emptyPlaced();
  if (fmt < 5) {
    out.down = readPlaced(v, 'placed', issues);
    return out;
  }
  if (v === undefined) return out;
  if (!isRecord(v)) {
    issues.push('placed');
    return out;
  }
  for (const id of DISTRICT_IDS) out[id] = readPlaced(v[id], `placed.${id}`, issues);
  return out;
}

function readFlags<K extends string, T>(v: unknown, name: string, keys: readonly K[], ok: (x: unknown) => x is T, d: Record<K, T>, issues: Issue[]): Record<K, T> {
  return sub(v, name, issues, (o, s) => {
    const out = { ...d };
    for (const k of keys) out[k] = field(o, k, ok, d[k], s);
    return out;
  }, d);
}

/** Coins above Blocktown's supply limit are clamped to it, as the 2D game does, not thrown away. */
function readCoins(src: Record<string, unknown>, issues: Issue[]): number {
  const v = src['coins'];
  if (v === undefined) return 0;
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return Math.min(COIN_CAP, v);
  issues.push('coins');
  return 0;
}

function readLook(v: unknown, issues: Issue[], d: LookChoice): LookChoice {
  const idx = (n: number) => (x: unknown): x is number => count(x, n - 1);
  return sub(v, 'look', issues, (o, s) => ({
    skin: field(o, 'skin', idx(SKINS.length), d.skin, s),
    hair: field(o, 'hair', idx(4), d.hair, s),
    hairc: field(o, 'hairc', idx(HAIR_COLORS.length), d.hairc, s),
    shirt: field(o, 'shirt', idx(SHIRTS.length), d.shirt, s),
    pants: field(o, 'pants', idx(PANTS.length), d.pants, s),
  }), d);
}

/** Days are whole numbers from -1 (never) up; anything else is reset. */
const isDay = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= -1 && x <= 10_000_000;

/** The places' state of one player; out-of-range numbers are clamped to the 2D limits. */
function readPlaces(v: unknown, issues: Issue[]): PlaceState {
  const d = newPlaceState();
  return sub(v, 'fun', issues, (o, s) => {
    const mine = sub(o['mine'], 'mine', s, (m, ms) => ({
      day: field(m, 'day', isDay, d.mine.day, ms),
      left: Math.min(HUT.rolls, field(m, 'left', isWhole, d.mine.left, ms)),
      t: Math.max(HUT.tMin, Math.min(HUT.tMax, field(m, 't', isWhole, d.mine.t, ms))),
      n: clampCount(field(m, 'n', isWhole, d.mine.n, ms)),
    }), d.mine);
    const notes = sub(o['notes'], 'notes', s, (m, ms) => ({
      day: field(m, 'day', isDay, d.notes.day, ms),
      n: clampCount(field(m, 'n', isWhole, d.notes.n, ms)),
    }), d.notes);
    return {
      mine,
      vault: field(o, 'vault', isDay, d.vault, s),
      // An open lane never holds more than the 12 coins it was opened with.
      lane: Math.min(KIOSK.laneIn, field(o, 'lane', (x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= -1, d.lane, s)),
      notes,
      cody: field(o, 'cody', isDay, d.cody, s),
      nos: clampCount(field(o, 'nos', isWhole, d.nos, s)),
      tried: field(o, 'tried', (x): x is number => count(x, 63), d.tried, s),
      maxDay: field(o, 'maxDay', isDay, d.maxDay, s),
      paid: field(o, 'paid', (x): x is number => count(x, 1), d.paid, s),
    };
  }, d);
}

/** Academy progress: six numbers of seven lesson bits each. A wrong shape is reset (and listed). */
function readAcademy(v: unknown, issues: Issue[]): number[] {
  const d = [0, 0, 0, 0, 0, 0];
  if (v === undefined) return d;
  if (!Array.isArray(v) || v.length !== d.length) {
    issues.push('acad');
    return d;
  }
  // Each course is a bitmask of its seven lessons. Bits above the seventh mean nothing and are
  // dropped (the lessons that are there are kept); anything that is not a whole number resets
  // that course only.
  return d.map((_, i) => {
    const x: unknown = v[i];
    if (count(x, 127)) return x;
    issues.push(`acad.${i}`);
    return isWhole(x) && x > 0 ? x & 127 : 0;
  });
}

/** The device's chest: four words (0 to 7) and its coins (clamped to the supply limit), or none. */
function readChest(v: unknown, issues: Issue[]): Chest | null {
  if (v === undefined || v === null) return null;
  const word = (x: unknown): x is number => count(x, CHEST.choices - 1);
  if (isRecord(v) && Array.isArray(v['w']) && v['w'].length === CHEST.words && v['w'].every(word) && isWhole(v['c'])) {
    const w = v['w'] as number[];
    return { w: [w[0] ?? 0, w[1] ?? 0, w[2] ?? 0, w[3] ?? 0], c: Math.min(COIN_CAP, v['c']) };
  }
  issues.push('chest');
  return null;
}

/** Checks every field of one profile; a bad field falls back to its default and is listed. */
export function validateProfile(raw: Record<string, unknown>, issues: Issue[], fmt = SAVE_FORMAT): Profile {
  const d = newProfile();
  const done = readFlags(raw['done'], 'done', RIVAL_IDS, isBool, d.done, issues);
  const best = readFlags(raw['best'], 'best', RIVAL_IDS, isWhole, d.best, issues);
  for (const k of RIVAL_IDS) best[k] = clampCount(best[k]);
  const acad = readAcademy(raw['acad'], issues);
  const owned = readFlags(raw['owned'], 'owned', OWNED_ITEMS, isBool, d.owned, issues);
  // A finished course always owns its piece. Fills a gap only (progress and pieces saved apart can
  // disagree); it pays nothing and never takes a piece away.
  ACADEMY_PIECES.forEach((piece, c) => {
    if (acad[c] === 127) owned[piece] = true;
  });
  const p: Profile = {
    pid: field(raw, 'pid', isPid, d.pid, issues),
    ni: field(raw, 'ni', (x): x is number => count(x, NAMES.length - 1), d.ni, issues),
    look: readLook(raw['look'], issues, d.look),
    settings: readSettings(raw['settings'], issues),
    coins: readCoins(raw, issues),
    blocks: clampCount(field(raw, 'blocks', isWhole, d.blocks, issues)),
    d: readDistrict(raw, done, issues),
    placed: readPlacedAll(raw['placed'], fmt, issues),
    items: readFlags(raw['items'], 'items', DISTRICT_ITEMS, isBool, d.items, issues),
    owned,
    wear: readFlags(raw['wear'], 'wear', ALL_IDS, isBool, d.wear, issues),
    done,
    best,
    node: readNode(raw['node'], done, issues),
    crownSeen: readCrowns(raw['crownSeen'], done, issues),
    fun: readPlaces(raw['fun'], issues),
    acad,
    sk: raw['sk'] === undefined || raw['sk'] === null ? null : field(raw, 'sk', isStoredKey, null as string | null, issues),
    teamPay: sub(raw['teamPay'], 'teamPay', issues, (o, s) => ({
      day: field(o, 'day', isDay, -1, s),
      n: Math.min(5, field(o, 'n', isWhole, 0, s)),
    }), { day: -1, n: 0 }),
  };
  // Online play without a usable key would only say "Connecting..." for ever: it is switched off (and listed).
  if (p.settings.online && p.sk === null) {
    p.settings.online = false;
    issues.push('settings.online');
  }
  return p;
}

/** The district played in: one that exists and is open to this player (a closed one is Downtown). */
function readDistrict(raw: Record<string, unknown>, done: Record<RivalId, boolean>, issues: Issue[]): number {
  const v = field(raw, 'd', (x): x is number => count(x, DISTRICTS.length - 1), 0, issues);
  if (districtOpen(done, v)) return v;
  issues.push('d');
  return 0;
}

/**
 * Which "district complete" pages were shown. Earlier formats had one flag for Downtown; a page
 * not yet recorded counts as seen when that district's boss was already beaten (as 0.2.0 did).
 */
function readCrowns(v: unknown, done: Record<RivalId, boolean>, issues: Issue[]): Record<DistrictId, boolean> {
  const d = Object.fromEntries(DISTRICTS.map((x) => [x.id, done[x.bossId]])) as Record<DistrictId, boolean>;
  if (typeof v === 'boolean') return { ...d, down: v };
  return readFlags(v, 'crownSeen', DISTRICT_IDS, isBool, d, issues);
}

/** Format 2: the language, the current slot and three profiles (each may be empty). */
export function validateSave(raw: Record<string, unknown>, fallbackLang: Lang): { data: SaveData; issues: Issue[] } {
  const issues: Issue[] = [];
  const fmt = typeof raw['fmt'] === 'number' ? raw['fmt'] : SAVE_FORMAT;
  const lang = field(raw, 'lang', (x): x is Lang => oneOf(x, ['en', 'et'] as const), fallbackLang, issues);
  const cur = field(raw, 'cur', (x): x is number => count(x, PROFILE_SLOTS - 1), 0, issues);
  const slots: (Profile | null)[] = [null, null, null];
  const rawSlots = raw['slots'];
  if (Array.isArray(rawSlots) && rawSlots.length === PROFILE_SLOTS) {
    rawSlots.forEach((s, i) => {
      if (s === null) return;
      if (!isRecord(s)) {
        issues.push(`slots.${i}`);
        return;
      }
      const inner: Issue[] = [];
      slots[i] = validateProfile(s, inner, fmt);
      for (const k of inner) issues.push(`slots.${i}.${k}`);
    });
  } else if (rawSlots !== undefined) {
    issues.push('slots');
  }
  return { data: { fmt: SAVE_FORMAT, lang, cur, slots, chest: readChest(raw['chest'], issues) }, issues };
}

/**
 * Format 1 (0.1.0) held one player. It becomes slot one with nothing lost: settings, coins,
 * blocks and placed blocks, the node, the Neon Cap (now the "cap" piece), a win against Sam
 * (now "beaten") and his best score. The name and look are the 2D defaults.
 */
export function migrateV1(raw: Record<string, unknown>, fallbackLang: Lang): { data: SaveData; issues: Issue[] } {
  const issues: Issue[] = [];
  const p = newProfile(0, 0);
  p.settings = readSettings(raw['settings'], issues);
  p.coins = readCoins(raw, issues);
  // 0.1.0 started players with 20 blocks; keep whatever they had.
  p.blocks = clampCount(field(raw, 'blocks', isWhole, 20, issues));
  p.placed.down = readPlaced(raw['placed'], 'placed', issues);
  p.node = readNode(raw['node'], {}, issues);
  p.items.cap = readFlags(raw['items'], 'items', ['neonCap'] as const, isBool, { neonCap: false }, issues).neonCap;
  p.done.r1 = readFlags(raw['wins'], 'wins', ['r1'] as const, isCount, { r1: 0 }, issues).r1 > 0;
  p.best.r1 = clampCount(readFlags(raw['best'], 'best', ['r1'] as const, isWhole, { r1: 0 }, issues).r1);
  const lang = field(raw, 'lang', (x): x is Lang => oneOf(x, ['en', 'et'] as const), fallbackLang, issues);
  return { data: { fmt: SAVE_FORMAT, lang, cur: 0, slots: [p, null, null], chest: null }, issues };
}

export type ParseResult =
  | { kind: 'empty' }
  | { kind: 'ok'; data: SaveData; issues: Issue[]; migrated: boolean }
  | { kind: 'unreadable'; reason: 'json' | 'shape' | 'newer' };

/** Parses stored text. Anything that cannot be understood is reported, never silently replaced. */
export function parseSave(text: string | null, fallbackLang: Lang): ParseResult {
  if (text === null) return { kind: 'empty' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'unreadable', reason: 'json' };
  }
  if (!isRecord(raw) || typeof raw['fmt'] !== 'number' || !Number.isInteger(raw['fmt']) || raw['fmt'] < 1) {
    return { kind: 'unreadable', reason: 'shape' };
  }
  if (raw['fmt'] > SAVE_FORMAT) return { kind: 'unreadable', reason: 'newer' };
  if (raw['fmt'] === 1) return { kind: 'ok', ...migrateV1(raw, fallbackLang), migrated: true };
  // Format 2 (0.2.0) reads as format 3 with no places played and no chest; it counts as converted,
  // so its original text is backed up and the new format is written once.
  return { kind: 'ok', ...validateSave(raw, fallbackLang), migrated: raw['fmt'] < SAVE_FORMAT };
}
