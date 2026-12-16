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

export type HuntKind = 'shells' | 'lanterns' | 'payments';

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
}

/** The three events, by district index (1 Sunset Shore, 2 Frosty Harbour, 3 Lightning Hills). */
export const HUNTS: Readonly<Record<number, HuntSpec>> = {
  1: { kind: 'shells', t2d: 50, factor: 3.5, total: 10, item: 'sandals', win: 'huntWin', win2: 'huntWin2', fail: 'huntFail', startVr: 'huntStartVr', goalVr: 'objHuntVr', goalDesktop: 'objHuntD' },
  2: { kind: 'lanterns', t2d: 75, factor: 3, total: 8, item: 'skates', win: 'lanWin', win2: 'lanWin2', fail: 'lanFail', startVr: 'lanStartVr', goalVr: 'objLanVr', goalDesktop: 'objLanD' },
  3: { kind: 'payments', t2d: 60, factor: 4.6, total: 10, item: 'boots', win: 'txWin', win2: 'txWin2', fail: 'txFail', startVr: 'txStartVr', goalVr: 'objTxVr', goalDesktop: 'objTxD' },
};

/** The 2D rules for where things go: random tiles of one kind in a box, or fixed block corners. */
export const HUNT_2D = {
  /** Shells: 10 tries out of 800 on sand, x 1 to 58, rows 24 to 31. */
  shells: { count: 10, tries: 800, x0: 1, xr: 58, y0: 24, yr: 8, tile: Tile.Sand },
  /** Payments: 10 tries out of 2000 on pavement, x 2 to 57, y 2 to 41. */
  payments: { count: 10, tries: 2000, x0: 2, xr: 56, y0: 2, yr: 40, tile: Tile.Pavement },
  /** Lanterns: eight block corners, one tile east of each corner (c.x + T). */
  lanterns: [[1, 2], [2, 1], [3, 1], [5, 1], [1, 4], [3, 4], [4, 2], [5, 3]] as const,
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
  if (HUNTS[district]?.kind !== 'lanterns') return [];
  const out: { x: number; y: number }[] = [];
  for (const [bx, by] of HUNT_2D.lanterns) {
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

/**
 * Where the things to collect are (2D pixel spots), drawn with the 2D rules. Spots may repeat, as
 * in 2D. VR also skips tiles that are not free (`free`: the player's blocks, the node, a tile kept
 * clear for someone); with every tile free the draws are the 2D ones.
 */
export function huntSpots(h: HuntSpec, map: TileMap, rng: Rng, free: (x: number, y: number) => boolean = () => true): Spot2d[] {
  if (h.kind === 'lanterns') return HUNT_2D.lanterns.map(([bx, by]) => {
    const c = corner2d(bx, by);
    return { px: c.px + 32, py: c.py };
  });
  const r = h.kind === 'shells' ? HUNT_2D.shells : HUNT_2D.payments;
  const out: Spot2d[] = [];
  for (let g = 0; out.length < r.count && g < r.tries; g++) {
    const x = r.x0 + Math.floor(rng() * r.xr);
    const y = r.y0 + Math.floor(rng() * r.yr);
    if (tileAt(map, x, y) === r.tile && free(x, y)) out.push({ px: x * 32 + 16, py: y * 32 + 16 });
  }
  return out;
}

export interface HuntRun {
  spec: HuntSpec;
  /** Where each one is (metres), and whether it has been collected. */
  spots: { x: number; z: number; got: boolean }[];
  left: number;
}

export function startHunt(h: HuntSpec, map: TileMap, rng: Rng, free?: (x: number, y: number) => boolean): HuntRun {
  return {
    spec: h,
    spots: huntSpots(h, map, rng, free).map((s) => ({ x: s.px / 16, z: s.py / 16, got: false })),
    left: huntTime(h),
  };
}

export function collected(run: HuntRun): number {
  let n = 0;
  for (const s of run.spots) if (s.got) n++;
  return n;
}

export type HuntStep = 'on' | 'won' | 'lost';

/**
 * One step: everything within COLLECT_RADIUS of the player (x, z) is collected, then the clock
 * runs. Returns how many were collected this step and whether the run is over.
 */
export function stepHunt(run: HuntRun, x: number, z: number, dt: number): { got: number; state: HuntStep } {
  let got = 0;
  for (const s of run.spots) {
    if (!s.got && (s.x - x) ** 2 + (s.z - z) ** 2 < COLLECT_RADIUS * COLLECT_RADIUS) {
      s.got = true;
      got++;
    }
  }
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
