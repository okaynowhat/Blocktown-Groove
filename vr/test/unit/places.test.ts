/**
 * The six Downtown places against the 2D game: where they stand and who runs them, the stamps,
 * and every scripted visit in test/placeScenarios.mjs replayed through the VR rules and compared,
 * step by step, with what the 2D code did (stored in the committed fixture).
 */
import { downtownLayout } from './world';
import { describe, expect, it } from 'vitest';
import {
  BOARD, CHEST, HUT, PLACES, buryChest, chestWords, closeLane, codyHere, codyNo, codyYes, dayOf, dieFace, digChest, finishSlowBuy,
  hutReward, hutRoll, isScamSpotter, placeById, laneBuy, laneRefund, newBoard, newPlaceState, openLane, openVault, pickNote, startSlowBuy, stampOf,
  type Board, type Chest, type PlaceMsg, type PlaceState, type PlaceWallet,
} from '../../src/game/places';
import { spotTile, spotToWorld, corner2d, DOWNTOWN_NPCS as NPCS, DOWNTOWN_RIVALS as RIVALS } from '../../src/game/rivals';
import { STEPS } from '../placeScenarios.mjs';
import { fixture } from './parity';
import { BODY_RADIUS } from '../../src/app/player';
import { panelSeen, placePose, type Pose } from '../../src/app/placement';
import { DIE_TOUCH, KEY_GRAB, KEY_HOOK, LEAVE_RANGE as PLACE_LEAVE_RANGE } from '../../src/app/placesFeature';
import { LEAVE_RANGE as SHOP_LEAVE_RANGE } from '../../src/app/shopFeature';
import { TALK_KEEP, TALK_RANGE } from '../../src/app/cast';
import { CHILD, TIP_OFFSET } from '../../src/game/padLayout';
import { PANEL_SIZES } from '../../src/ui/panelSizes';
import { PROP_HEIGHT, obstacleAt } from '../../src/world/layout';
import { DIE_OFFSET, DIE_SIZE } from '../../src/world/placeProps';

const longHex = (c: string) => (c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c).toLowerCase();
const seq = (xs: readonly number[]) => {
  const q = [...xs];
  return () => q.shift() ?? 0.5;
};

interface Fun2d {
  mine?: PlaceState['mine'];
  vault?: number;
  lane?: number | null;
  notes?: PlaceState['notes'];
  cody?: number;
  nos?: number;
}
/** The 2D fun object in the VR shape (fields the 2D game has not made yet are the VR defaults). */
function asVr(f: Fun2d | null): PlaceState {
  const d = newPlaceState();
  return {
    mine: f?.mine ?? d.mine, vault: f?.vault ?? d.vault, lane: f?.lane ?? d.lane, notes: f?.notes ?? d.notes, cody: f?.cody ?? d.cody, nos: f?.nos ?? d.nos, tried: 0, maxDay: -1, paid: 0,
  };
}

describe('places: where they are and who runs them', () => {
  it('stand at the 2D corners, in the 2D order', () => {
    expect(PLACES.map((p) => [p.id, [...p.corner]])).toEqual(fixture.spots.map((s) => [s.id, s.c]));
  });

  it('have the 2D keepers, looks and outfits (Digger Dee\'s straw hat is not modelled)', () => {
    for (const s of fixture.spots) {
      const p = PLACES.find((x) => x.id === s.id)!;
      if (s.kind === 'box') {
        expect(p.keeper).toBeNull();
        continue;
      }
      expect(p.keeper?.name).toBe(s.name);
      const l = s.look!;
      expect(p.keeper?.look).toEqual({ skin: longHex(l.skin), shirt: longHex(l.shirt), pants: longHex(l.pants), hair: l.hair, hairColor: longHex(l.hairc) });
      expect([...(p.keeper?.wears ?? [])].sort()).toEqual(Object.keys(s.items ?? {}).filter((k) => k !== 'straw').sort());
    }
  });

  it('take no tile a character already stands on', () => {
    const taken = new Set([...RIVALS, ...NPCS].map((c) => JSON.stringify(spotTile(c.at))));
    for (const p of PLACES) expect(taken.has(JSON.stringify(spotTile(corner2d(...p.corner))))).toBe(false);
  });
});

describe('places: the notice board stamps', () => {
  it('match the 2D stampOf for every stored seed and flip', () => {
    for (const s of fixture.stamps) expect(stampOf(s.seed, s.flip)).toEqual(s.bits);
  });

  it('a forged stamp differs from the real one in exactly one square', () => {
    for (let seed = 1; seed <= BOARD.seeds; seed += 37) {
      for (let flip = 0; flip < 9; flip++) {
        const real = stampOf(seed, -1, []);
        const fake = stampOf(seed, flip, []);
        expect(real.filter((b, i) => b !== fake[i]).length).toBe(1);
      }
    }
  });
});

describe('places: every scripted visit gives what the 2D game gives', () => {
  const w: PlaceWallet = { coins: 0, blocks: 10, node: { height: 0, pending: 0 }, fun: newPlaceState() };
  let chest: Chest | null = null;
  let board: Board = newBoard(seq([0.5, 0.5, 0.5]));
  let offer = 1;
  let open: string | null = null;
  const runs = fixture.placeRuns;

  STEPS.forEach((s, i) => {
    it(`step ${i}: ${s.place} ${s.act}`, () => {
      let msg: PlaceMsg | null = null;
      const rand = seq(s.rand ?? []);
      if (s.act === 'set') {
        if (s.coins !== undefined) w.coins = s.coins;
        if (s.height !== undefined) w.node.height = s.height;
      } else {
        if (s.act === 'open' || open !== s.place) {
          const o = seq(s.act === 'open' ? s.openRand ?? [] : [0.5, 0.5, 0.5, 0.5]);
          offer = Math.floor(o() * 3);
          if (s.place === 'board') board = newBoard(o);
          open = s.place;
        }
        if (s.act === 'roll') msg = hutRoll(w, s.day, dieFace(rand()));
        else if (s.act === 'bury') {
          const r = buryChest(w, chestWords(rand));
          if ('w' in r) chest = r;
          else msg = r;
        } else if (s.act === 'dig' && chest) {
          msg = digChest(w, chest, s.entry ?? []);
          if (msg.ok) chest = null;
        } else if (s.act === 'give') {
          chest = null;
          msg = { ok: false, key: 'chestGone', args: [] };
        } else if (s.act === 'open' && s.place === 'vault') msg = openVault(w, s.day, s.keys ?? 1);
        else if (s.act === 'slow') msg = startSlowBuy(w);
        else if (s.act === 'finish') msg = finishSlowBuy(w);
        else if (s.act === 'lane') msg = openLane(w);
        else if (s.act === 'fast') msg = laneBuy(w);
        else if (s.act === 'close') msg = closeLane(w);
        else if (s.act === 'pick') {
          msg = pickNote(w, s.day, board, s.note ?? 0);
          if (msg.ok) board = newBoard(rand);
        } else if (s.act === 'yes') {
          const r = codyYes(w, s.day, offer, chest !== null);
          msg = r.msg;
          if (r.takeChest) chest = null;
        } else if (s.act === 'no') msg = codyNo(w.fun, s.day);
      }
      const want = runs[i]!;
      expect(msg).toEqual(want.msg);
      expect([w.coins, w.blocks, w.node.pending]).toEqual([want.coins, want.blocks, want.pending]);
      expect(w.fun).toEqual(asVr(want.fun));
      expect(chest).toEqual(want.chest);
      if (want.board) expect(board).toEqual(want.board);
      if (want.offer !== null) expect(offer).toBe(want.offer);
    });
  });
});

describe('places: rules at the edges', () => {
  it('the hut pays 8, 4, 2, then 1 coin as the chain passes 20, 40 and 60 (the halving)', () => {
    expect([0, 19, 20, 39, 40, 59, 60, 1000].map(hutReward)).toEqual([8, 8, 4, 4, 2, 2, 1, 1]);
    expect(HUT.rolls).toBe(12);
  });

  it('the hut keeps its target between 8 and 50, and a found block waits at the node (at most 12)', () => {
    const w: PlaceWallet = { coins: 0, blocks: 0, node: { height: 0, pending: 12 }, fun: newPlaceState() };
    w.fun.mine.t = 9;
    hutRoll(w, 1, 1);
    expect(w.fun.mine.t).toBe(8);
    expect(w.node.pending).toBe(12);
    expect(dieFace(0)).toBe(1);
    expect(dieFace(0.999999)).toBe(100);
  });

  it('the chest takes 20 coins and opens only with all four words in order', () => {
    const w: PlaceWallet = { coins: 20, blocks: 0, node: { height: 0, pending: 0 }, fun: newPlaceState() };
    const c = buryChest(w, [1, 2, 3, 4]);
    expect(c).toEqual({ w: [1, 2, 3, 4], c: CHEST.cost });
    expect(w.coins).toBe(0);
    if (!('w' in c)) return;
    expect(digChest(w, c, [4, 3, 2, 1]).ok).toBe(false);
    expect(digChest(w, c, [1, 2, 3]).ok).toBe(false);
    expect(digChest(w, c, [1, 2, 3, 4])).toEqual({ ok: true, key: 'chestOk', args: [20] });
    expect(chestWords(() => 0.999)).toEqual([7, 7, 7, 7]);
  });

  it('the lane refund never goes below nothing, and an empty lane sells nothing', () => {
    expect([laneRefund(0), laneRefund(1), laneRefund(12)]).toEqual([0, 0, 11]);
    const w: PlaceWallet = { coins: 0, blocks: 0, node: { height: 0, pending: 0 }, fun: newPlaceState() };
    w.fun.lane = 2;
    expect(laneBuy(w).key).toBe('laneEmpty');
    expect(w.blocks).toBe(0);
  });

  it('Cody comes once a day, and the badge comes with the third no', () => {
    const f = newPlaceState();
    expect(codyHere(f, 5)).toBe(true);
    codyNo(f, 5);
    expect(codyHere(f, 5)).toBe(false);
    expect(codyHere(f, 6)).toBe(true);
    codyNo(f, 6);
    expect(isScamSpotter(f)).toBe(false);
    expect(codyNo(f, 7).key).toBe('codyBadge');
    expect(isScamSpotter(f)).toBe(true);
  });

  it('days are whole UTC days, as the 2D today()', () => {
    expect(dayOf(0)).toBe(0);
    expect(dayOf(86_399_999)).toBe(0);
    expect(dayOf(86_400_000)).toBe(1);
  });
});

describe('places: reach and reading (C11, C12, 140 cm child)', () => {
  const layout = downtownLayout();
  const solid = (x: number, z: number) => obstacleAt(layout, Math.floor(x / 2), Math.floor(z / 2)) > 0;
  const out = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });

  it('the big die sits at hand height, within arm\'s reach of open ground beside the hut', () => {
    const hut = spotToWorld(corner2d(...placeById('hut').corner));
    const die = { x: hut.x + DIE_OFFSET.x, y: DIE_OFFSET.y, z: hut.z + DIE_OFFSET.z };
    expect(die.y).toBeGreaterThan(0.8);
    expect(die.y).toBeLessThan(1.3);
    // The nearest place a body can stand: the edge of the free tile beyond the hut's tile.
    const standX = Math.floor(hut.x / 2) * 2 + 2 + BODY_RADIUS;
    expect(solid(standX, die.z)).toBe(false);
    expect(standX - die.x - DIE_SIZE / 2).toBeLessThanOrEqual(DIE_TOUCH + 0.3);
  });

  it('every place panel is in plain view from every place the player can stand, the closest included', () => {
    const half = PANEL_SIZES.place.widthM / 2;
    let checked = 0;
    for (const p of PLACES) {
      const at = spotToWorld(corner2d(...p.corner));
      const own = (x: number, z: number) => Math.floor(x / 2) === Math.floor(at.x / 2) && Math.floor(z / 2) === Math.floor(at.z / 2);
      // Something solid other than the place's own prop.
      const other = (x: number, z: number) => solid(x, z) && !own(x, z);
      for (let a = 0; a < 24; a++) {
        for (const d of [1.25, 1.4, 1.8, 2.5, 3.5, 5.0]) {
          const eye = { x: at.x + Math.sin((a * Math.PI) / 12) * d, y: 1.3, z: at.z + Math.cos((a * Math.PI) / 12) * d };
          const body = [[0, 0], [BODY_RADIUS, 0], [-BODY_RADIUS, 0], [0, BODY_RADIUS], [0, -BODY_RADIUS]].some(([dx, dz]) => solid(eye.x + dx!, eye.z + dz!));
          // Only where a body fits and the place itself is in sight.
          const hidden = Array.from({ length: 24 }, (_, i) => (i + 1) / 25).some((t) => other(eye.x + (at.x - eye.x) * t, eye.z + (at.z - eye.z) * t));
          if (body || hidden) continue;
          const pose = placePose(eye, at, half, p.keeper !== null, solid, out());
          for (const y of [1.0, 1.3]) {
            const e = { ...eye, y };
            const seen = panelSeen(e, { ...pose, y: y - 0.2 }, half, solid);
            expect(seen, `${p.id} from ${eye.x.toFixed(2)}, ${eye.z.toFixed(2)} (${d} m)`).toBe(true);
          }
          const dist = Math.hypot(pose.x - eye.x, pose.y - eye.y, pose.z - eye.z);
          expect(dist).toBeLessThanOrEqual(PANEL_SIZES.place.distanceM);
          expect(dist).toBeGreaterThanOrEqual(1.0);
          checked++;
        }
      }
    }
    // Every place is checked from many spots, the props from close range too.
    expect(checked).toBeGreaterThan(200);
  });

  it('the node key hangs where a relaxed arm reaches it from the nearest place to stand', () => {
    const node = { x: layout.node.x * 2 + 1, z: layout.node.y * 2 + 1 };
    const hook = { x: node.x + KEY_HOOK.x, y: KEY_HOOK.y, z: node.z + KEY_HOOK.z };
    expect(solid(hook.x, hook.z)).toBe(true);
    // The nearest standing spot on the hook's side, and a 140 cm child's shoulders there (standing;
    // seated play lifts the player to the same height).
    const stand = { x: Math.floor(node.x / 2) * 2 - BODY_RADIUS, z: hook.z };
    expect(solid(stand.x, stand.z)).toBe(false);
    const eyeY = 1.3;
    let best = Infinity;
    for (const side of [-1, 1]) {
      const shoulder = { x: stand.x, y: eyeY - CHILD.eyeToShoulderDrop, z: stand.z + side * CHILD.shoulderHalfWidth };
      best = Math.min(best, Math.hypot(hook.x - shoulder.x, hook.y - shoulder.y, hook.z - shoulder.z) - TIP_OFFSET - KEY_GRAB);
    }
    // Comfortably inside the arm (CHILD.arm is a full stretch).
    expect(best).toBeLessThanOrEqual(CHILD.arm * 0.8);
  });

  it('a panel does not close or flicker at the edge of where Visit is offered', () => {
    expect(PLACE_LEAVE_RANGE).toBeGreaterThanOrEqual(TALK_RANGE + 1);
    expect(SHOP_LEAVE_RANGE).toBeGreaterThanOrEqual(TALK_RANGE + 1);
    expect(TALK_KEEP).toBeGreaterThan(TALK_RANGE);
  });

  it('the props stand on their own tiles, which nobody can build on', () => {
    for (const t of layout.props) {
      expect(obstacleAt(layout, t.x, t.y)).toBeCloseTo(PROP_HEIGHT);
      expect(layout.reserved.some((r) => r.x === t.x && r.y === t.y)).toBe(true);
    }
    expect(layout.props.length).toBe(3);
  });
});
