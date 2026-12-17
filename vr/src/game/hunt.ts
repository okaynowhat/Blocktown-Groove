/**
 * The events of districts two to four as rules: Lifeguard Lulu's shell hunt on Sunset Shore's
 * beach, Keeper Kai's lantern run in Frosty Harbour and Miner Mila's payment rush in Lightning
 * Hills (startHunt, startLanterns and startTx in play.html lines 2409 to 2451, run by the hunt
 * code at lines 2569 to 2579). Walking past a shell, lantern or payment (within 28 2D pixels,
 * 1.75 m) collects it; all of them before the time runs out wins the district's event piece the
 * first time and 15 coins every time, and sends the node a block. Pure functions, so the rules
 * can be tested against the 2D numbers.
 *
 * VR: the time is a multiple of the 2D time (HUNT_TIME_FACTOR), as deliveries double theirs,
 * because the player walks or teleports instead of driving. Each event gets the factor that lets
 * every run be walked at 1.5 m/s along the streets, collecting the nearest one first (checked in
 * test/unit/hunt.test.ts): the 2D runs were made for a car.
 */
import type { Rng } from '../core/rng';
import type { Profile } from '../save/schema';
import { Tile, tileAt, type TileMap } from '../world/map';
import { corner2d, type Spot2d } from './rivals';
import { addPending } from './node';
import { addCoins } from './progress';
import type { DistrictItemId } from './items';
import type { StringKey } from '../i18n/strings';

export type HuntKind = 'shells' | 'lanterns' | 'payments' | 'signs' | 'nodes' | 'flags' | 'beacons' | 'words' | 'fees';

export interface HuntSpec {
  kind: HuntKind;
  /** The 2D time limit (seconds). */
  t2d: number;
  /** VR's time is this many times the 2D one (on foot, never in a car). */
  factor: number;
  total: number;
  item: DistrictItemId;
  /** 2D strings: the win, the win again and the fail (with the VR start and goal lines). */
  win: StringKey;
  win2: StringKey;
  fail: StringKey;
  startVr: StringKey;
  goalVr: StringKey;
  goalDesktop: StringKey;
  /** Beacons and backup words: only the next one in order can be collected (the 2D hunt.order). */
  order?: boolean;
  /** Star Station's block: after `cap` payments the fees must add up to `need` (the 2D hunt.fee). */
  fee?: { cap: number; need: number; low: StringKey };
  /**
   * VR: collects within this many metres instead of COLLECT_RADIUS. Star Station's fee parcels lie
   * on pavement tiles 2 m wide, and every parcel looks alike but for its number, so a parcel is
   * taken only by stepping onto its tile (0.8 m, under half a tile): walking past one on the way
   * to a better one never takes it by accident, and a full block of low fees cannot happen that way.
   */
  radius?: number;
}

/** The three events, by district index (1 Sunset Shore, 2 Frosty Harbour, 3 Lightning Hills). */
export const HUNTS: Readonly<Record<number, HuntSpec>> = {
  1: { kind: 'shells', t2d: 50, factor: 3.5, total: 10, item: 'sandals', win: 'huntWin', win2: 'huntWin2', fail: 'huntFail', startVr: 'huntStartVr', goalVr: 'objHuntVr', goalDesktop: 'objHuntD' },
  2: { kind: 'lanterns', t2d: 75, factor: 3, total: 8, item: 'skates', win: 'lanWin', win2: 'lanWin2', fail: 'lanFail', startVr: 'lanStartVr', goalVr: 'objLanVr', goalDesktop: 'objLanD' },
  3: { kind: 'payments', t2d: 60, factor: 4.6, total: 10, item: 'boots', win: 'txWin', win2: 'txWin2', fail: 'txFail', startVr: 'txStartVr', goalVr: 'objTxVr', goalDesktop: 'objTxD' },
  // Districts five to ten (startSigns to startFees, play.html lines 2418 to 2447).
  4: { kind: 'signs', t2d: 65, factor: 4.2, total: 9, item: 'glowkicks', win: 'neonWin', win2: 'neonWin2', fail: 'neonFail', startVr: 'neonStartVr', goalVr: 'objSignVr', goalDesktop: 'objSignD' },
  5: { kind: 'nodes', t2d: 75, factor: 2.5, total: 8, item: 'windboots', win: 'nodeWin', win2: 'nodeWin2', fail: 'nodeFail', startVr: 'nodeStartVr', goalVr: 'objRelayVr', goalDesktop: 'objRelayD' },
  6: { kind: 'flags', t2d: 60, factor: 5, total: 10, item: 'dshoes', win: 'flagWin', win2: 'flagWin2', fail: 'flagFail', startVr: 'flagStartVr', goalVr: 'objFlagVr', goalDesktop: 'objFlagD' },
  7: { kind: 'beacons', t2d: 85, factor: 3.7, total: 6, item: 'lavaboots', win: 'confWin', win2: 'confWin2', fail: 'confFail', startVr: 'confStartVr', goalVr: 'objConfVr', goalDesktop: 'objConfD', order: true },
  8: { kind: 'words', t2d: 80, factor: 2.5, total: 12, item: 'fins', win: 'seedWin', win2: 'seedWin2', fail: 'seedFail', startVr: 'seedStartVr', goalVr: 'objSeedVr', goalDesktop: 'objSeedD', order: true },
  9: { kind: 'fees', t2d: 70, factor: 7, total: 10, item: 'moonboots', win: 'feeWin', win2: 'feeWin2', fail: 'feeFail', startVr: 'feeStartVr', goalVr: 'objFeeVr', goalDesktop: 'objFeeD', fee: { cap: 6, need: 38, low: 'feeLow' }, radius: 0.8 },
};

/** The 2D rules for where things go: random tiles of one kind in a box, or fixed block corners. */
export const HUNT_2D = {
  /** Shells: 10 tries out of 800 on sand, x 1 to 58, rows 24 to 31. */
  shells: { count: 10, tries: 800, x0: 1, xr: 58, y0: 24, yr: 8, tile: Tile.Sand },
  /** Payments: 10 tries out of 2000 on pavement, x 2 to 57, y 2 to 41. */
  payments: { count: 10, tries: 2000, x0: 2, xr: 56, y0: 2, yr: 40, tile: Tile.Pavement },
  /** Lanterns: eight block corners, one tile east of each corner (c.x + T). */
  lanterns: [[1, 2], [2, 1], [3, 1], [5, 1], [1, 4], [3, 4], [4, 2], [5, 3]] as const,
  /** Neon signs: 9 tries out of 2000 on pavement, as the payments. */
  signs: { count: 9, tries: 2000, x0: 2, xr: 56, y0: 2, yr: 40, tile: Tile.Pavement },
  /** The relay's nodes, the beacons and the backup words: block corners, one tile east, in this order. */
  nodes: [[1, 2], [2, 1], [3, 1], [5, 2], [1, 4], [3, 4], [4, 2], [5, 4]] as const,
  beacons: [[2, 1], [5, 2], [3, 4], [1, 2], [4, 4], [3, 1]] as const,
  words: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [4, 2], [3, 2], [2, 2], [1, 2], [1, 3], [2, 3]] as const,
  /** Flags: 10 tries out of 3000, on a road tile with road to its east; the flag stands on the line between them. */
  flags: { count: 10, tries: 3000, x0: 2, xr: 56, y0: 2, yr: 40 },
  /** Fee payments: 10 tries out of 3000 on pavement, each with one of the fees 10 down to 1 (drawn without repeats). */
  fees: { count: 10, tries: 3000, x0: 2, xr: 56, y0: 2, yr: 40, values: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] },
  /** Walking within this many 2D pixels collects one (1.75 m). */
  radius: 28,
  coins: 15,
} as const;

/** Collecting distance in metres. */
export const COLLECT_RADIUS = HUNT_2D.radius / 16;

export function huntTime(h: HuntSpec): number {
  return h.t2d * h.factor;
}

/**
 * The tiles kept clear of blocks for a district's event: those the fixed lanterns stand on (a
 * lantern on a tile corner keeps the tiles round it clear). The other events place their things
 * on free tiles each run (huntSpots), so they need none.
 */
export function huntKeptClear(district: number): { x: number; y: number }[] {
  const corners = fixedCorners(HUNTS[district]?.kind);
  if (!corners) return [];
  const out: { x: number; y: number }[] = [];
  for (const [bx, by] of corners) {
    const c = corner2d(bx, by);
    for (const dy of [-1, 1]) {
      for (const dx of [-1, 1]) {
        const t = { x: Math.floor((c.px + 32 + dx) / 32), y: Math.floor((c.py + dy) / 32) };
        if (!out.some((o) => o.x === t.x && o.y === t.y)) out.push(t);
      }
    }
  }
  return out;
}

/** The block corners of the events whose things stand at fixed places, in their order. */
function fixedCorners(kind: HuntKind | undefined): readonly (readonly [number, number])[] | null {
  if (kind === 'lanterns') return HUNT_2D.lanterns;
  if (kind === 'nodes') return HUNT_2D.nodes;
  if (kind === 'beacons') return HUNT_2D.beacons;
  if (kind === 'words') return HUNT_2D.words;
  return null;
}

/** A spot with its number: the order (beacons, words) or the fee (payments in Star Station's block). */
export type HuntSpot = Spot2d & { k?: number };

/**
 * Where the things to collect are (2D pixel spots), drawn with the 2D rules. Spots may repeat, as
 * in 2D. VR also skips tiles that are not free (`free`: the player's blocks, the node, a tile kept
 * clear for someone); with every tile free the draws are the 2D ones.
 */
export function huntSpots(h: HuntSpec, map: TileMap, rng: Rng, free: (x: number, y: number) => boolean = () => true): HuntSpot[] {
  const corners = fixedCorners(h.kind);
  if (corners) return corners.map(([bx, by], i) => {
    const c = corner2d(bx, by);
    return h.order ? { px: c.px + 32, py: c.py, k: i + 1 } : { px: c.px + 32, py: c.py };
  });
  if (h.kind === 'flags') return flagSpots(map, rng, free);
  if (h.kind === 'fees') return feeSpots(map, rng, free);
  const r = h.kind === 'shells' ? HUNT_2D.shells : h.kind === 'signs' ? HUNT_2D.signs : HUNT_2D.payments;
  const out: HuntSpot[] = [];
  for (let g = 0; out.length < r.count && g < r.tries; g++) {
    const x = r.x0 + Math.floor(rng() * r.xr);
    const y = r.y0 + Math.floor(rng() * r.yr);
    if (tileAt(map, x, y) === r.tile && free(x, y)) out.push({ px: x * 32 + 16, py: y * 32 + 16 });
  }
  return out;
}

/** Flags (startFlags): a road tile with road to its east; the flag stands on the line between them. */
function flagSpots(map: TileMap, rng: Rng, free: (x: number, y: number) => boolean): HuntSpot[] {
  const r = HUNT_2D.flags;
  const out: HuntSpot[] = [];
  for (let g = 0; out.length < r.count && g < r.tries; g++) {
    const x = r.x0 + Math.floor(rng() * r.xr);
    const y = r.y0 + Math.floor(rng() * r.yr);
    if (tileAt(map, x, y) === Tile.Road && tileAt(map, x + 1, y) === Tile.Road && free(x, y) && free(x + 1, y)) out.push({ px: x * 32 + 32, py: y * 32 + 16 });
  }
  return out;
}

/** Fee payments (startFees): on pavement, each with a fee from 10 down to 1, drawn after its place, without repeats (of fees or, in VR, of tiles). */
function feeSpots(map: TileMap, rng: Rng, free: (x: number, y: number) => boolean): HuntSpot[] {
  const r = HUNT_2D.fees;
  const values: number[] = [...r.values];
  const out: HuntSpot[] = [];
  for (let g = 0; out.length < r.count && g < r.tries; g++) {
    const x = r.x0 + Math.floor(rng() * r.xr);
    const y = r.y0 + Math.floor(rng() * r.yr);
    // VR: never two parcels on one tile (2D allows it), so each one can be taken on its own.
    if (tileAt(map, x, y) === Tile.Pavement && free(x, y) && !out.some((o) => o.px === x * 32 + 16 && o.py === y * 32 + 16)) {
      const k = Math.floor(rng() * values.length);
      out.push({ px: x * 32 + 16, py: y * 32 + 16, k: values.splice(k, 1)[0]! });
    }
  }
  return out;
}

export interface HuntRun {
  spec: HuntSpec;
  /** Where each one is (metres), its number if it has one, and whether it has been collected. */
  spots: { x: number; z: number; k: number; got: boolean }[];
  left: number;
  /** Fees collected so far (Star Station). */
  sum: number;
}

export function startHunt(h: HuntSpec, map: TileMap, rng: Rng, free?: (x: number, y: number) => boolean): HuntRun {
  return {
    spec: h,
    spots: huntSpots(h, map, rng, free).map((s) => ({ x: s.px / 16, z: s.py / 16, k: s.k ?? 0, got: false })),
    left: huntTime(h),
    sum: 0,
  };
}

export function collected(run: HuntRun): number {
  let n = 0;
  for (const s of run.spots) if (s.got) n++;
  return n;
}

/** 'low': Star Station's block is full but its fees are too small (the 2D feeLow). */
export type HuntStep = 'on' | 'won' | 'lost' | 'low';

/** The one that can be collected next in an ordered event (the first not yet collected), or null. */
export function nextInOrder(run: HuntRun): HuntRun['spots'][number] | null {
  return run.spots.find((s) => !s.got) ?? null;
}

/**
 * One step: everything within COLLECT_RADIUS of the player (x, z) is collected (in an ordered
 * event only the next one), then the clock runs. Returns how many were collected this step and
 * whether the run is over.
 */
export function stepHunt(run: HuntRun, x: number, z: number, dt: number): { got: number; state: HuntStep } {
  let got = 0;
  const next = run.spec.order ? nextInOrder(run) : null;
  const r = run.spec.radius ?? COLLECT_RADIUS;
  for (const s of run.spots) {
    if (s.got || (next && s !== next)) continue;
    if ((s.x - x) ** 2 + (s.z - z) ** 2 < r * r) {
      s.got = true;
      got++;
      run.sum += run.spec.fee ? s.k : 0;
    }
  }
  const fee = run.spec.fee;
  if (fee && collected(run) >= fee.cap) return { got, state: run.sum >= fee.need ? 'won' : 'low' };
  if (run.spots.every((s) => s.got)) return { got, state: 'won' };
  run.left -= dt;
  return { got, state: run.left <= 0 ? 'lost' : 'on' };
}

/** The reward for a won event: the piece the first time (worn at once), 15 coins every time, and a node block. */
export function applyHuntWin(p: Profile, h: HuntSpec): { first: boolean; coins: number } {
  const first = !p.items[h.item];
  if (first) {
    p.items[h.item] = true;
    p.wear[h.item] = true;
  }
  addCoins(p, HUNT_2D.coins);
  addPending(p.node, 1);
  return { first, coins: HUNT_2D.coins };
}
