/**
 * Downtown's six places (play.html lines 2236 to 2306: SPOTS and its helpers), as pure rules.
 * Each action changes the player's data and returns the 2D game's message key and arguments, so
 * test/unit/places.test.ts can replay the same visits through the 2D code and compare.
 *
 * The 2D "fun" object holds each player's place state; the buried chest belongs to the device
 * (store.chest in 2D), so any player who knows the words can dig it up.
 */
import type { Rng } from '../core/rng';
import { MAX_PENDING } from './node';
import type { ItemId } from './items';
import type { Look } from './rivals';

/** A day number, as the 2D today(): whole days since 1 January 1970 in UTC (play.html line 2240). */
export const DAY_MS = 86_400_000;
export function dayOf(ms: number): number {
  return Math.floor(ms / DAY_MS);
}

export type PlaceId = 'hut' | 'chest' | 'vault' | 'kiosk' | 'board' | 'cody';

export interface PlaceSpec {
  id: PlaceId;
  /** The 2D corner(bx, by) the place stands at. */
  corner: readonly [number, number];
  /** A person runs it (with this name and look), or it is a box with a sign. */
  keeper: { name: string; look: Look; wears: readonly ItemId[] } | null;
}

/**
 * The places, where the 2D SPOTS put them (play.html lines 2251 to 2299). Digger Dee's straw hat
 * is a Sunset Shore piece with no model yet, so she wears nothing.
 */
export const PLACES: readonly PlaceSpec[] = [
  { id: 'hut', corner: [1, 1], keeper: null },
  { id: 'chest', corner: [1, 2], keeper: { name: 'Digger Dee', look: { skin: '#c68642', shirt: '#8a5a2b', pants: '#3a3d4d', hair: 1, hairColor: '#f2f2f2' }, wears: [] } },
  { id: 'vault', corner: [5, 2], keeper: null },
  { id: 'kiosk', corner: [3, 4], keeper: { name: 'Snack Stan', look: { skin: '#ffdbac', shirt: '#ffd43b', pants: '#22252e', hair: 2, hairColor: '#2b1b12' }, wears: ['party'] } },
  { id: 'board', corner: [4, 4], keeper: null },
  { id: 'cody', corner: [5, 4], keeper: { name: 'Copycat Cody', look: { skin: '#e0ac69', shirt: '#7c3aed', pants: '#111111', hair: 2, hairColor: '#39ff88' }, wears: ['shades', 'cape'] } },
];

/**
 * The places a district has: all six in Downtown, only Copycat Cody elsewhere, and not even him at
 * Sunset Shore (spotOn, play.html line 2309: s.any spots appear where DI !== 1, the rest where DI === 0).
 */
export function placesIn(district: number): readonly PlaceSpec[] {
  if (district === 0) return PLACES;
  return district === 1 ? [] : PLACES.filter((p) => p.id === 'cody');
}

export function placeById(id: PlaceId): PlaceSpec {
  const p = PLACES.find((x) => x.id === id);
  if (!p) throw new Error(`no place ${id}`);
  return p;
}

export function isPlaceId(v: string): v is PlaceId {
  return PLACES.some((p) => p.id === v);
}

/** A message for the place panel: the 2D string key and its arguments, and whether it is good news. */
export interface PlaceMsg {
  ok: boolean;
  key: string;
  args: number[];
}
const say = (ok: boolean, key: string, ...args: number[]): PlaceMsg => ({ ok, key, args });

/** The player's own place state (the 2D save.fun). Days are dayOf() numbers, -1 for never. */
export interface PlaceState {
  mine: { day: number; left: number; t: number; n: number };
  /** Day the vault was last opened. */
  vault: number;
  /** Coins in the open Lightning lane, or -1 when no lane is open. */
  lane: number;
  notes: { day: number; n: number };
  /** Day Cody was last answered. */
  cody: number;
  /** How many times Cody was told no. */
  nos: number;
  /** Places done at least once, one bit each in PLACES order (for the Goals page; VR only). */
  tried: number;
  /** The latest day this player has seen; an earlier clock counts as this day (VR only). */
  maxDay: number;
  /** A normal-way kiosk purchase was paid and its blocks are still to come (VR only, 0 or 1). */
  paid: number;
}

export function newPlaceState(): PlaceState {
  return { mine: { day: -1, left: HUT.rolls, t: HUT.t0, n: 0 }, vault: -1, lane: -1, notes: { day: -1, n: 0 }, cody: -1, nos: 0, tried: 0, maxDay: -1, paid: 0 };
}

/** What the places change in the player's data (a slice of Profile, so the rules stay pure). */
export interface PlaceWallet {
  coins: number;
  blocks: number;
  node: { height: number; pending: number };
  fun: PlaceState;
}

/** The buried chest: four word numbers (0 to 7) and the coins in it. Shared by the device. */
export interface Chest {
  w: [number, number, number, number];
  c: number;
}

// ---------- Miner's hut (play.html lines 2245, 2251 to 2258) ----------

export const HUT = { rolls: 12, t0: 30, tMin: 8, tMax: 50, step: 5, quick: 2, slow: 6, faces: 100, pays: [8, 4, 2, 1], halving: 20 } as const;

/** Coins a found block pays: it halves every 20 blocks of chain height, three times (the halving). */
export function hutReward(height: number): number {
  return HUT.pays[Math.min(3, Math.floor(height / HUT.halving))] ?? 1;
}

/** The hut's state for today: a new day brings 12 rolls (the 2D mineSt). */
export function mineToday(f: PlaceState, day: number): PlaceState['mine'] {
  const m = f.mine;
  if (m.day !== day) {
    m.day = day;
    m.left = HUT.rolls;
  }
  m.t = Math.max(HUT.tMin, Math.min(HUT.tMax, m.t));
  return m;
}

/**
 * One roll of the die (r is 1 to 100). At or under the target finds a block: coins, and the block
 * goes to the node. Finding one within 2 rolls makes the target harder; after 6 or more, easier.
 */
export function hutRoll(w: PlaceWallet, day: number, r: number): PlaceMsg {
  const m = mineToday(w.fun, day);
  const pay = hutReward(w.node.height);
  if (m.left <= 0) return say(false, 'hutTired');
  m.left--;
  m.n++;
  if (r > m.t) return say(false, 'hutMiss', r);
  w.coins += pay;
  w.node.pending = Math.min(MAX_PENDING, w.node.pending + 1);
  if (m.n <= HUT.quick) m.t = Math.max(HUT.tMin, m.t - HUT.step);
  else if (m.n >= HUT.slow) m.t = Math.min(HUT.tMax, m.t + HUT.step);
  m.n = 0;
  return say(true, 'hutFound', r, pay);
}

/** A die roll from a random number in [0, 1), as the 2D 1+floor(random*100). */
export function dieFace(x: number): number {
  return 1 + Math.floor(x * HUT.faces);
}

// ---------- Buried chest (play.html lines 2242, 2259 to 2271) ----------

export const CHEST = { cost: 20, words: 4, choices: 8 } as const;

/** Four words for a new chest, each 0 to 7 (the 2D floor(random*8)). */
export function chestWords(rng: Rng): [number, number, number, number] {
  const w = () => Math.floor(rng() * CHEST.choices);
  return [w(), w(), w(), w()];
}

/** Buries 20 coins under these words. Returns the chest, or the message if the player cannot pay. */
export function buryChest(w: PlaceWallet, words: Chest['w']): Chest | PlaceMsg {
  if (w.coins < CHEST.cost) return say(false, 'notEnough');
  w.coins -= CHEST.cost;
  return { w: [...words], c: CHEST.cost };
}

/** Digging: only the right four words in the right order open it. The chest is then gone. */
export function digChest(w: PlaceWallet, chest: Chest, entry: readonly number[]): PlaceMsg {
  for (let i = 0; i < CHEST.words; i++) if (entry[i] !== chest.w[i]) return say(false, 'chestNo');
  w.coins += chest.c;
  return say(true, 'chestOk', chest.c);
}

// ---------- Two-key vault (play.html lines 2272 to 2277) ----------

export const VAULT = { coins: 5, need: 2 } as const;

/** Opens with two keys of three, once a day. */
export function openVault(w: PlaceWallet, day: number, keys: number): PlaceMsg {
  if (w.fun.vault === day) return say(false, 'vaultDone');
  if (keys < VAULT.need) return say(false, 'vaultNeed');
  w.fun.vault = day;
  w.coins += VAULT.coins;
  return say(true, 'vaultOk');
}

// ---------- Lightning kiosk (play.html lines 2278 to 2291) ----------

export const KIOSK = { price: 3, fee: 1, waitS: 3, blocks: 5, laneIn: 12, laneFee: 1 } as const;

/** The normal way: 3 coins and a 1-coin fee now, the blocks after a wait (see finishSlowBuy). */
export function startSlowBuy(w: PlaceWallet): PlaceMsg | null {
  if (w.coins < KIOSK.price + KIOSK.fee) return say(false, 'notEnough');
  w.coins -= KIOSK.price + KIOSK.fee;
  return null;
}

export function finishSlowBuy(w: PlaceWallet): PlaceMsg {
  w.blocks += KIOSK.blocks;
  return say(true, 'laneSlow');
}

/** With a lane open: the blocks at once, 3 coins out of the lane, no fee. */
export function laneBuy(w: PlaceWallet): PlaceMsg {
  const b = w.fun.lane;
  if (b < KIOSK.price) return say(false, 'laneEmpty');
  w.fun.lane = b - KIOSK.price;
  w.blocks += KIOSK.blocks;
  return say(true, 'laneFast');
}

/** Opening a lane: 12 coins go in, plus a 1-coin fee. */
export function openLane(w: PlaceWallet): PlaceMsg {
  if (w.coins < KIOSK.laneIn + KIOSK.laneFee) return say(false, 'notEnough');
  w.coins -= KIOSK.laneIn + KIOSK.laneFee;
  w.fun.lane = KIOSK.laneIn;
  return say(true, 'laneOpened');
}

/** Closing it settles: what is left comes back, less a 1-coin fee. */
export function closeLane(w: PlaceWallet): PlaceMsg {
  w.coins += Math.max(0, w.fun.lane - KIOSK.laneFee);
  w.fun.lane = -1;
  return say(true, 'laneClosed');
}

/** What closing the lane would give back now (shown on its button). */
export function laneRefund(lane: number): number {
  return Math.max(0, lane - KIOSK.laneFee);
}

// ---------- Notice board (play.html lines 2246, 2248, 2292 to 2298) ----------

export const BOARD = { seeds: 510, notes: 3, cells: 9, coins: 2, perDay: 3 } as const;

export interface Board {
  seed: number;
  /** Which note (0 to 2) has the forged stamp. */
  bad: number;
  /** Which square (0 to 8) of it is wrong. */
  flip: number;
}

export function newBoard(rng: Rng): Board {
  const seed = 1 + Math.floor(rng() * BOARD.seeds);
  const bad = Math.floor(rng() * BOARD.notes);
  const flip = Math.floor(rng() * BOARD.cells);
  return { seed, bad, flip };
}

/** A stamp: nine squares, filled or not, from the seed's bits; a forged one has one square flipped. */
export function stampOf(seed: number, flip: number, out: number[] = []): number[] {
  out.length = 0;
  for (let i = 0; i < BOARD.cells; i++) out.push((seed >> i) & 1);
  if (flip >= 0) out[flip] = 1 - (out[flip] ?? 0);
  return out;
}

/** Picking a note as the fake: right pays 2 coins, three times a day. */
export function pickNote(w: PlaceWallet, day: number, board: Board, j: number): PlaceMsg {
  if (w.fun.notes.day !== day) w.fun.notes = { day, n: 0 };
  if (j !== board.bad) return say(false, 'boardNo');
  if (w.fun.notes.n < BOARD.perDay) {
    w.fun.notes.n++;
    w.coins += BOARD.coins;
    return say(true, 'boardOk');
  }
  return say(true, 'boardOk0');
}

// ---------- Copycat Cody (play.html lines 2299 to 2306, 2311) ----------

export const CODY = { offers: 3, double: 10, prize: 5, badgeAt: 3 } as const;

/** Cody comes once a day, until he has been answered. */
export function codyHere(f: PlaceState, day: number): boolean {
  return f.cody !== day;
}

/** Saying no: the third no makes the player a Scam Spotter. */
export function codyNo(f: PlaceState, day: number): PlaceMsg {
  f.cody = day;
  f.nos++;
  return say(true, f.nos === CODY.badgeAt ? 'codyBadge' : 'codyNoR');
}

/**
 * Saying yes costs what the trick asks: offer 0 takes up to 10 coins, offer 2 up to 5, and offer 1
 * (telling him the chest words) loses the buried chest. Returns whether the chest was taken.
 */
export function codyYes(w: PlaceWallet, day: number, offer: number, hasChest: boolean): { msg: PlaceMsg; takeChest: boolean } {
  w.fun.cody = day;
  if (offer === 1) return { msg: say(false, hasChest ? 'codyYesW' : 'codyYesW0'), takeChest: hasChest };
  const lost = Math.min(offer === 0 ? CODY.double : CODY.prize, w.coins);
  w.coins -= lost;
  return { msg: say(false, 'codyYesC', lost), takeChest: false };
}

export function isScamSpotter(f: PlaceState): boolean {
  return f.nos >= CODY.badgeAt;
}

/** Marks a place as done at least once. */
export function markTried(f: PlaceState, id: PlaceId): void {
  const i = PLACES.findIndex((p) => p.id === id);
  if (i >= 0) f.tried |= 1 << i;
}

/** How many of the six places have been done at least once. */
export function triedCount(f: PlaceState): number {
  let n = 0;
  for (let i = 0; i < PLACES.length; i++) if (f.tried & (1 << i)) n++;
  return n;
}
