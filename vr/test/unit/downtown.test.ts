/** The 0.2.0 Downtown rules: story, the Shrinking Dance Floor, deliveries, the shop, players and modes. */
import { downtownLayout } from './world';
import { describe, expect, it } from 'vitest';
import { DISTRICTS, DOWNTOWN } from '../../src/game/districts';
import { ModeMachine } from '../../src/app/modes';
import { freeplayPage, type T } from '../../src/app/pages';
import { DANCER_SPACE, WANDER_SPEED, leaveStep, pickDancerSpot, stepDancer } from '../../src/game/zoneDancers';
import { BOARD_RISE, SHOP_SIDE, TALK_SIDE, boardNeedsMove, boardPose, nearPose, openSidePose, panelClear, type Pose } from '../../src/app/placement';
import { makeRng } from '../../src/core/rng';
import {
  ARRIVE_RADIUS, DELIVERY_2D, FEES, VR_TIME_FACTOR, applyDelivered, deliveryTime, destinationWorld, payFee, pickDestination,
} from '../../src/game/delivery';
import { ALL_ITEMS, isItemId, priceOf } from '../../src/game/items';
import { NAMES, PART_SIZES, lookOf, stepName, stepPart } from '../../src/game/looks';
import { MAX_PENDING } from '../../src/game/node';
import { applyBattleResult } from '../../src/game/progress';
import { DOWNTOWN_NPCS as NPCS, DOWNTOWN_RIVALS as RIVALS, corner2d, rivalById, rivalWears, spotTile, spotToWorld } from '../../src/game/rivals';
import { shopAct } from '../../src/game/shop';
import { bossReady, freeplayOpen, piecesOwned, storyGate, storyStep, wornItems } from '../../src/game/story';
import {
  ZONE_2D, ZONE_CENTER, ZONE_DURATION, ZONE_GRACE, ZONE_MARGIN, ZONE_R0, ZONE_REND, ZoneRun, applyZoneWin, botOutAt, zoneRadius,
} from '../../src/game/zone';
import { chooseProfile, createProfile, deleteProfile, nameOf } from '../../src/save/profiles';
import { COIN_CAP, defaultSave, newProfile, type Profile } from '../../src/save/schema';
import { PANEL_SIZES } from '../../src/ui/panelSizes';
import { obstacleAt } from '../../src/world/layout';
import { Tile, genDowntown, tileAt } from '../../src/world/map';

const win = (p: Profile, id: 'r1' | 'r2' | 'r3' | 'boss') => applyBattleResult(p, rivalById(id), 'story', true, 1000, 'A');

describe('story', () => {
  it('goes rivals, then the event, then the boss, then done', () => {
    const p = newProfile();
    expect(storyStep(p, DOWNTOWN)).toEqual({ kind: 'rivals', beaten: 0 });
    win(p, 'r2');
    expect(storyStep(p, DOWNTOWN)).toEqual({ kind: 'rivals', beaten: 1 });
    win(p, 'r1');
    win(p, 'r3');
    expect(storyStep(p, DOWNTOWN)).toEqual({ kind: 'event' });
    applyZoneWin(p);
    expect(storyStep(p, DOWNTOWN)).toEqual({ kind: 'boss' });
    win(p, 'boss');
    // Then the ferry to Sunset Shore, the next district (objFerryTo).
    expect(storyStep(p, DOWNTOWN)).toEqual({ kind: 'ferry', to: DISTRICTS[1] });
    expect(p.items.crown).toBe(true);
  });

  it('after a district is won, points to the first district whose boss is not beaten; done only with all four (review 0.5.0, finding 2)', () => {
    const p = newProfile();
    for (const d of DISTRICTS) for (const r of d.rivals) p.done[r.id] = true;
    for (const d of DISTRICTS) for (const k of d.items) p.items[k] = true;
    // Downtown and Sunset Shore won, Frosty Harbour and Lightning Hills not: both point to Frosty Harbour.
    p.done.fboss = false;
    p.done.hboss = false;
    expect(storyStep(p, DISTRICTS[0]!)).toEqual({ kind: 'ferry', to: DISTRICTS[2] });
    expect(storyStep(p, DISTRICTS[1]!)).toEqual({ kind: 'ferry', to: DISTRICTS[2] });
    // Frosty Harbour won too: everyone points to Lightning Hills, never "all four" yet.
    p.done.fboss = true;
    for (const d of DISTRICTS.slice(0, 3)) expect(storyStep(p, d)).toEqual({ kind: 'ferry', to: DISTRICTS[3] });
    p.done.hboss = true;
    for (const d of DISTRICTS) expect(storyStep(p, d)).toEqual({ kind: 'done' });
  });

  it('lets rivals be beaten in any order, but only once in the story', () => {
    const p = newProfile();
    expect(storyGate(p, rivalById('r3'))).toBe('ok');
    win(p, 'r3');
    expect(storyGate(p, rivalById('r3'))).toBe('already');
    expect(freeplayOpen(p, rivalById('r3'))).toBe(true);
    expect(freeplayOpen(p, rivalById('r1'))).toBe(false);
  });

  it('keeps the boss waiting until the four pieces are owned, however they were got', () => {
    const p = newProfile();
    const boss = rivalById('boss');
    expect(storyGate(p, boss)).toBe('needs');
    p.items.cap = p.items.shades = p.items.jacket = true;
    expect(bossReady(p, DOWNTOWN)).toBe(false);
    p.items.shoes = true;
    expect(bossReady(p, DOWNTOWN)).toBe(true);
    // Taking a piece off does not matter: owning it does.
    p.wear.cap = false;
    expect(storyGate(p, boss)).toBe('ok');
  });

  it('counts worn and owned pieces', () => {
    const p = newProfile();
    expect(wornItems(p)).toEqual([]);
    p.items.cap = true;
    p.owned.cape = true;
    p.wear.cape = false;
    expect(wornItems(p)).toEqual(['cap']);
    expect(piecesOwned(p)).toBe(2);
  });

  it('shows an unbeaten rival in the piece they give, and what they own after', () => {
    const sam = rivalById('r1');
    expect(rivalWears(sam, false)).toEqual(['cap']);
    expect(rivalWears(sam, true)).toEqual([]);
    expect(rivalWears(rivalById('boss'), false)).toEqual(['shades', 'cape']);
  });
});

describe('where characters stand', () => {
  it('uses the 2D corner() and 2 m tiles', () => {
    expect(corner2d(2, 2)).toEqual({ px: 528, py: 496 });
    expect(spotToWorld({ px: 528, py: 496 })).toEqual({ x: 33, z: 31 });
    expect(spotTile({ px: 528, py: 496 })).toEqual({ x: 16, y: 15 });
  });

  it('puts every character on walkable ground, each on their own tile', () => {
    const map = genDowntown();
    const tiles = [...RIVALS, ...NPCS].map((c) => spotTile(c.at));
    for (const t of tiles) expect([Tile.Pavement, Tile.Road, Tile.Stage, Tile.Grass]).toContain(tileAt(map, t.x, t.y));
    expect(new Set(tiles.map((t) => `${t.x},${t.y}`)).size).toBe(tiles.length);
  });
});

describe('Shrinking Dance Floor', () => {
  it('closes the circle from the 2D start to the 2D end radius over 45 s', () => {
    expect(ZONE_CENTER).toEqual({ x: 60, z: 37 });
    expect(zoneRadius(0)).toBe(ZONE_R0);
    expect(zoneRadius(ZONE_DURATION / 2)).toBeCloseTo((ZONE_R0 + ZONE_REND) / 2, 6);
    expect(zoneRadius(ZONE_DURATION)).toBe(ZONE_REND);
    expect(zoneRadius(999)).toBe(ZONE_REND);
  });

  it('drops the six dancers at 6 + 6.5 i seconds, all before the end', () => {
    expect(ZONE_2D.bots.map((_, i) => botOutAt(i))).toEqual([6, 12.5, 19, 25.5, 32, 38.5]);
    const run = new ZoneRun();
    let out = 0;
    for (let i = 0; i < 45 * 10; i++) out += run.step(0.1, 0);
    expect(out).toBe(6);
    expect(run.state).toBe('won');
  });

  it('is won by staying in the middle; the countdown ends at 0', () => {
    const run = new ZoneRun();
    expect(run.secondsLeft).toBe(45);
    run.step(44.5, 0);
    expect(run.secondsLeft).toBe(1);
    run.step(0.5, 0);
    expect(run.state).toBe('won');
    expect(run.secondsLeft).toBe(0);
    expect(run.step(1, 999)).toBe(0);
    expect(run.state).toBe('won');
  });

  it('counts a player up to the VR margin outside the line as inside', () => {
    const run = new ZoneRun();
    run.step(1, zoneRadius(1) + ZONE_MARGIN - 0.01);
    expect(run.isOutside).toBe(false);
    run.step(0.01, zoneRadius(1.01) + ZONE_MARGIN + 0.01);
    expect(run.isOutside).toBe(true);
  });

  it('gives the VR grace time outside before the run is lost, and resets it on return', () => {
    const run = new ZoneRun();
    const far = 100;
    run.step(ZONE_GRACE - 0.1, far);
    expect(run.state).toBe('running');
    run.step(0.05, 0);
    expect(run.isOutside).toBe(false);
    run.step(ZONE_GRACE, far);
    expect(run.state).toBe('running');
    run.step(0.2, far);
    expect(run.state).toBe('lost');
  });

  it('pays the shoes once, 15 coins every time, and a node block', () => {
    const p = newProfile();
    expect(applyZoneWin(p)).toEqual({ firstShoes: true, coins: 15 });
    expect(p.wear.shoes).toBe(true);
    p.wear.shoes = false;
    expect(applyZoneWin(p)).toEqual({ firstShoes: false, coins: 15 });
    expect(p.wear.shoes).toBe(false);
    expect(p.coins).toBe(30);
    expect(p.node.pending).toBe(2);
  });
});

describe('deliveries', () => {
  const map = genDowntown();
  const pat = NPCS.find((n) => n.kind === 'job')!.at;

  it('always picks a far corner with pavement at the drop-off', () => {
    for (let seed = 1; seed < 300; seed++) {
      const d = pickDestination(makeRng(seed), pat, map);
      expect(d.dPx).toBeGreaterThanOrEqual(DELIVERY_2D.minDist);
      expect(tileAt(map, Math.floor(d.at.px / 32), Math.floor(d.at.py / 32))).toBe(Tile.Pavement);
      expect(d.dPx).toBe(Math.abs(d.at.px - 32 - pat.px) + Math.abs(d.at.py - pat.py));
    }
  });

  it('gives up after 40 tries, as in 2D, and still returns a corner', () => {
    let calls = 0;
    const d = pickDestination(() => {
      calls++;
      return 0.5;
    }, { px: corner2d(3, 3).px, py: corner2d(3, 3).py }, map);
    expect(calls).toBe(80);
    expect(d.dPx).toBe(0);
  });

  it('allows the 2D time times the fee multiplier, doubled for VR walking', () => {
    expect(VR_TIME_FACTOR).toBe(2);
    expect(deliveryTime(500, 0)).toBe(25 * 2);
    expect(deliveryTime(1800, 0)).toBe(40 * 2);
    expect(deliveryTime(1800, 1)).toBe(52 * 2);
    expect(deliveryTime(1800, 2)).toBe(64 * 2);
    expect(deliveryTime(1800, 7)).toBe(40 * 2);
  });

  it('charges the fee only when the player can pay', () => {
    const p = newProfile();
    p.coins = 4;
    expect(payFee(p, 2)).toBe(false);
    expect(p.coins).toBe(4);
    expect(payFee(p, 1)).toBe(true);
    expect(p.coins).toBe(2);
    expect(payFee(p, 0)).toBe(true);
    expect(payFee(p, 3)).toBe(false);
    expect(FEES.map((f) => f[0])).toEqual([0, 2, 5]);
  });

  it('pays 10 coins, 5 blocks and a node block on time, never past the coin cap', () => {
    const p = newProfile();
    const b = p.blocks;
    applyDelivered(p);
    expect([p.coins, p.blocks, p.node.pending]).toEqual([10, b + 5, 1]);
    p.coins = COIN_CAP - 3;
    applyDelivered(p);
    expect(p.coins).toBe(COIN_CAP);
  });

  it('arrives within 3 m (the 2D 48 pixels) of the drop-off', () => {
    expect(ARRIVE_RADIUS).toBe(3);
    expect(destinationWorld({ at: { px: 320, py: 160 }, dPx: 0 })).toEqual({ x: 20, z: 10 });
  });

  it('never queues more node blocks than the node holds', () => {
    const p = newProfile();
    for (let i = 0; i < MAX_PENDING + 5; i++) applyDelivered(p);
    expect(p.node.pending).toBe(MAX_PENDING);
  });
});

describe('wardrobe and shop', () => {
  it('buys a shop piece when affordable and wears it at once', () => {
    const p = newProfile();
    p.coins = 30;
    expect(shopAct(p, 'cape')).toBe('notEnough');
    expect(p.coins).toBe(30);
    expect(shopAct(p, 'phones')).toBe('bought');
    expect([p.coins, p.owned.phones, p.wear.phones]).toEqual([0, true, true]);
  });

  it('switches a piece the player has on and off, for free', () => {
    const p = newProfile();
    p.items.cap = true;
    expect(shopAct(p, 'cap')).toBe('unwear');
    expect(shopAct(p, 'cap')).toBe('wear');
    expect(p.coins).toBe(0);
  });

  it('locks Downtown pieces until they are won', () => {
    const p = newProfile();
    p.coins = 1000;
    expect(shopAct(p, 'crown')).toBe('locked');
    expect(p.items.crown).toBe(false);
    expect(p.coins).toBe(1000);
  });

  it('knows every item and its price', () => {
    // Fifty district pieces (five in each of ten districts), five shop items and six academy pieces.
    expect(ALL_ITEMS.length).toBe(61);
    expect(isItemId('starcrown')).toBe(true);
    expect(isItemId('visor')).toBe(true);
    expect(isItemId('straw')).toBe(true);
    expect(isItemId('stormcape')).toBe(false);
    expect(isItemId(3)).toBe(false);
    expect(priceOf('visor')).toBe(60);
    expect(priceOf('cap')).toBeNull();
  });
});

describe('look creator', () => {
  it('wraps round each part in both directions', () => {
    const l = { skin: 0, hair: 0, hairc: 0, shirt: 0, pants: 0 };
    stepPart(l, 'skin', -1);
    expect(l.skin).toBe(PART_SIZES.skin - 1);
    stepPart(l, 'skin', 1);
    expect(l.skin).toBe(0);
    for (let i = 0; i < PART_SIZES.hair; i++) stepPart(l, 'hair', 1);
    expect(l.hair).toBe(0);
    expect(stepName(0, -1)).toBe(NAMES.length - 1);
    expect(stepName(NAMES.length - 1, 1)).toBe(0);
  });

  it('falls back to the first colour for an index out of range', () => {
    const look = lookOf({ skin: 99, hair: 7, hairc: -1, shirt: 3, pants: 0 });
    expect(look.skin).toBe('#f1c27d');
    expect(look.hair).toBe(1);
    expect(look.hairColor).toBe('#2b1b12');
    expect(look.shirt).toBe('#ffd43b');
  });
});

describe('players', () => {
  it('creates a player in an empty slot only, with a preset name and the slot\'s shirt', () => {
    const s = defaultSave('en');
    expect(createProfile(s, 1, () => 0.99)).toBe(true);
    expect(s.cur).toBe(1);
    expect(nameOf(s.slots[1]!.ni)).toBe(NAMES[NAMES.length - 1]);
    expect(s.slots[1]!.look.shirt).toBe(1);
    expect(createProfile(s, 1, () => 0)).toBe(false);
    expect(createProfile(s, 3, () => 0)).toBe(false);
    expect(createProfile(s, -1, () => 0)).toBe(false);
  });

  it('keeps each player\'s progress apart', () => {
    const s = defaultSave('en');
    createProfile(s, 0, () => 0);
    createProfile(s, 2, () => 0);
    s.slots[2]!.coins = 99;
    expect(chooseProfile(s, 0)).toBe(true);
    expect(s.slots[0]!.coins).toBe(0);
    expect(chooseProfile(s, 1)).toBe(false);
    expect(s.cur).toBe(0);
  });

  it('deleting the current player makes the first remaining one current', () => {
    const s = defaultSave('en');
    createProfile(s, 0, () => 0);
    createProfile(s, 2, () => 0);
    expect(s.cur).toBe(2);
    expect(deleteProfile(s, 2)).toBe(true);
    expect(s.cur).toBe(0);
    expect(deleteProfile(s, 2)).toBe(false);
    expect(deleteProfile(s, 0)).toBe(true);
    expect(s.slots).toEqual([null, null, null]);
    expect(s.cur).toBe(0);
  });

  it('falls back to the first name for an unknown index', () => {
    expect(nameOf(99)).toBe(NAMES[0]);
  });
});

describe('mode machine', () => {
  it('allows only the written transitions', () => {
    const m = new ModeMachine();
    expect(m.mode).toBe('start');
    expect(m.can('battle')).toBe(false);
    expect(() => m.to('battle')).toThrow();
    m.to('play');
    m.to('battle');
    m.to('play');
    expect(m.mode).toBe('play');
  });

  it('runs one activity at a time, only during play, and ends it on going to the start screen', () => {
    const m = new ModeMachine();
    expect(m.begin('zone')).toBe(false);
    m.to('play');
    expect(m.begin('zone')).toBe(true);
    expect(m.begin('delivery')).toBe(false);
    m.to('battle');
    expect(m.activity).toBe('zone');
    m.to('start');
    expect(m.activity).toBe('none');
    m.to('play');
    expect(m.begin('delivery')).toBe(true);
    m.end();
    expect(m.activity).toBe('none');
  });
});

describe('reach and reading distance of the 0.2.0 panels (C-rules, 140 cm child)', () => {
  const out = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  const sky = spotToWorld(NPCS.find((n) => n.kind === 'shop')!.at);
  // Seated and standing eye heights of a 140 cm child, and an adult.
  const eyes = [1.0, 1.3, 1.6];

  it('the wardrobe stays within its reading distance from anywhere it can be opened', () => {
    for (const y of eyes) {
      for (const d of [0.5, 1, 2, 3, 4.5]) {
        for (const a of [0, 1, 2, 3, 4, 5]) {
          const eye = { x: sky.x + Math.sin(a) * d, y, z: sky.z + Math.cos(a) * d };
          const p = nearPose(eye, sky, SHOP_SIDE, out());
          const dist = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
          expect(dist).toBeLessThanOrEqual(PANEL_SIZES.shop.distanceM);
          expect(dist).toBeGreaterThanOrEqual(0.5);
          expect(eye.y - p.y).toBeCloseTo(0.2);
        }
      }
    }
  });

  it('talk panels and the wardrobe always have an open side from wherever the player can talk', () => {
    const layout = downtownLayout();
    const solid = (x: number, z: number) => obstacleAt(layout, Math.floor(x / 2), Math.floor(z / 2)) > 0;
    const cases: [string, { x: number; z: number }, number, number][] = [
      ...[...RIVALS, ...NPCS].map((c): [string, { x: number; z: number }, number, number] => [c.name, spotToWorld(c.at), TALK_SIDE, PANEL_SIZES.sam.widthM / 2]),
      ['wardrobe', sky, SHOP_SIDE, PANEL_SIZES.shop.widthM / 2],
    ];
    for (const [name, at, side, half] of cases) {
      for (let a = 0; a < 16; a++) {
        for (const d of [1.5, 2.5, 3.5, 4.4]) {
          const eye = { x: at.x + Math.sin((a * Math.PI) / 8) * d, y: 1.3, z: at.z + Math.cos((a * Math.PI) / 8) * d };
          // Only where the player can stand and see the character (no wall or speaker in between).
          const hidden = Array.from({ length: 20 }, (_, i) => i / 20).some((t) => solid(eye.x + (at.x - eye.x) * t, eye.z + (at.z - eye.z) * t));
          if (hidden) continue;
          const p = openSidePose(eye, at, side, half, solid, out());
          expect(panelClear(p, half, solid), `${name} from ${eye.x.toFixed(1)}, ${eye.z.toFixed(1)}`).toBe(true);
          expect(Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z)).toBeLessThanOrEqual(PANEL_SIZES.shop.distanceM);
        }
      }
    }
  });

  it('a panel edge in a building is not clear', () => {
    const p = { x: 10, y: 1, z: 10, yaw: 0, pitch: 0 };
    expect(panelClear(p, 0.5, (x) => x > 10.4)).toBe(false);
    expect(panelClear(p, 0.5, (x) => x > 10.6)).toBe(true);
  });

  it('talk panels stay within their reading distance', () => {
    const eye = { x: sky.x + 4.5, y: 1.3, z: sky.z };
    const p = nearPose(eye, sky, TALK_SIDE, out());
    expect(Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z)).toBeLessThanOrEqual(PANEL_SIZES.sam.distanceM);
  });

  it('the event board is placed in front of the head, upright, near eye level, facing the eye', () => {
    for (const y of eyes) {
      for (const yaw of [0, 1, -2.5]) {
        const eye = { x: 50, y, z: 30 };
        const p = boardPose(eye, yaw, PANEL_SIZES.zone.distanceM, out());
        expect(Math.hypot(p.x - eye.x, p.z - eye.z)).toBeCloseTo(PANEL_SIZES.zone.distanceM);
        expect(p.pitch).toBe(0);
        expect(p.y - eye.y).toBeCloseTo(BOARD_RISE);
        expect(Math.atan2(eye.x - p.x, eye.z - p.z)).toBeCloseTo(yaw);
        expect(boardNeedsMove(eye, yaw, p, PANEL_SIZES.zone.distanceM)).toBe(false);
      }
    }
    // Within 5 degrees of the straight-ahead line of sight.
    expect((Math.atan2(BOARD_RISE, PANEL_SIZES.zone.distanceM) * 180) / Math.PI).toBeLessThan(5);
  });

  it('the board stays put for small head turns and steps, and is placed again when out of view or reach', () => {
    const eye = { x: 50, y: 1.3, z: 30 };
    const p = boardPose(eye, 0, 2.5, out());
    expect(boardNeedsMove(eye, 0.9, p, 2.5)).toBe(false);
    expect(boardNeedsMove(eye, 1.4, p, 2.5)).toBe(true);
    expect(boardNeedsMove(eye, -Math.PI, p, 2.5)).toBe(true);
    expect(boardNeedsMove({ ...eye, z: 29.5 }, 0, p, 2.5)).toBe(false);
    expect(boardNeedsMove({ ...eye, z: 32 }, 0, p, 2.5)).toBe(true);
    expect(boardNeedsMove({ ...eye, z: 28.8 }, 0, p, 2.5)).toBe(true);
  });

  it('the ring starts big enough to be inside at once, and the end ring is wider than arm\'s reach', () => {
    expect(ZONE_R0).toBeGreaterThan(20);
    expect(ZONE_REND + ZONE_MARGIN).toBeGreaterThan(5);
  });

  it('a full-time delivery is walkable at a calm pace (no more than 1.5 m/s needed)', () => {
    const map = genDowntown();
    const pat = NPCS.find((n) => n.kind === 'job')!.at;
    for (let seed = 1; seed < 200; seed++) {
      const d = pickDestination(makeRng(seed), pat, map);
      // Manhattan distance in metres is the walking distance along the grid of streets.
      expect(d.dPx / 16 / deliveryTime(d.dPx, 0)).toBeLessThanOrEqual(1.5);
    }
  });
});

describe('DJ Zone dancers (review 5)', () => {
  const layout = downtownLayout();
  const solid = (x: number, z: number) => obstacleAt(layout, Math.floor(x / 2), Math.floor(z / 2)) > 0;

  it('stand only on free ground and never near the player', () => {
    const rng = makeRng(7);
    const head = { x: ZONE_CENTER.x + 2, z: ZONE_CENTER.z };
    const p = { x: 0, z: 0 };
    for (let i = 0; i < 500; i++) {
      for (const r of [ZONE_R0 * 0.7, 9, ZONE_REND * 0.7]) {
        if (!pickDancerSpot(rng, ZONE_CENTER, r, head, solid, p)) continue;
        expect(solid(p.x, p.z)).toBe(false);
        expect(Math.hypot(p.x - head.x, p.z - head.z)).toBeGreaterThanOrEqual(DANCER_SPACE);
        expect(Math.hypot(p.x - ZONE_CENTER.x, p.z - ZONE_CENTER.z)).toBeLessThanOrEqual(r + 1e-9);
      }
    }
  });

  it('never walk into the player or into something solid', () => {
    const head = { x: 60, z: 37 };
    const d = { x: 57, z: 37, tx: 63, tz: 37 };
    for (let i = 0; i < 100; i++) stepDancer(d, 0.05, WANDER_SPEED, head, solid);
    expect(Math.hypot(d.x - head.x, d.z - head.z)).toBeGreaterThanOrEqual(DANCER_SPACE - 1e-9);
    const wall = { x: 0, z: 0, tx: 5, tz: 0 };
    expect(stepDancer(wall, 0.1, 2, { x: 99, z: 99 }, (x) => x > 0.1)).toBe(false);
    expect(wall.x).toBe(0);
  });

  it('when leaving, turn aside around the player instead of passing through them', () => {
    const head = { x: 65, z: 37 };
    const d = { x: 62, z: 37, tx: 0, tz: 0 };
    let closest = Infinity;
    for (let i = 0; i < 200; i++) {
      leaveStep(d, 0.05, ZONE_CENTER, head, () => false);
      closest = Math.min(closest, Math.hypot(d.x - head.x, d.z - head.z));
    }
    expect(closest).toBeGreaterThanOrEqual(DANCER_SPACE - 1e-9);
    expect(Math.hypot(d.x - ZONE_CENTER.x, d.z - ZONE_CENTER.z)).toBeGreaterThan(5);
  });
});

describe('activities and battles (review 3, 7)', () => {
  it('reports when an activity begins and ends, and says when one could begin', () => {
    const m = new ModeMachine();
    let n = 0;
    m.onActivity = () => n++;
    m.to('play');
    expect(m.canBegin()).toBe(true);
    m.begin('delivery');
    expect(m.canBegin()).toBe(false);
    m.end();
    m.begin('zone');
    m.to('start');
    expect(n).toBe(4);
    expect(m.canBegin()).toBe(false);
  });

  it('Freeplay starts no song during an activity, and says why', () => {
    const p = newProfile();
    p.done.r1 = true;
    const t: T = (k) => k;
    const busy = freeplayPage(t, p, true, 0);
    expect(busy.lines).toEqual(['busyNow']);
    // The first row only switches districts; the songs below it are all off.
    expect(busy.rows.slice(1).every((r) => r.options.every((o) => o.disabled))).toBe(true);
    expect(freeplayPage(t, p, false, 0).rows[1]!.options[0]!.disabled).toBe(false);
    expect(freeplayPage(t, p, false, 2).rows.slice(1).map((r) => r.label)).toEqual(['notYet', 'notYet', 'notYet', 'notYet']);
  });
});

describe('mode change notice', () => {
  it('tells the listener once per real change, so a teleport aim can be cancelled', () => {
    const m = new ModeMachine();
    const seen: string[] = [];
    m.onMode = (to) => seen.push(to);
    m.to('play');
    m.to('play');
    m.to('battle');
    m.to('play');
    expect(seen).toEqual(['play', 'battle', 'play']);
  });
});
