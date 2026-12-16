/**
 * The events of districts two to four (the shell hunt, the lantern run, the payment rush) and the
 * deliveries of every district, against the 2D game through the committed fixture, and checked
 * for a calm on-foot pace: everything can be reached walking at 1.5 m/s along the streets, with
 * time to spare.
 */
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/rng';
import { DISTRICTS, type DistrictSpec } from '../../src/game/districts';
import { corner2d } from '../../src/game/rivals';
import { insideCar, parkedCar } from '../../src/game/drive';
import { buildLayout, nodeTileFree } from '../../src/world/layout';
import { ARRIVE_RADIUS, DELIVERY_FAST, VR_FAST_TIME_FACTOR, VR_TIME_FACTOR, deliveryTime, pickDestination } from '../../src/game/delivery';
import { COLLECT_RADIUS, HUNTS, HUNT_2D, applyHuntWin, huntKeptClear, huntSpots, huntTime, startHunt, stepHunt } from '../../src/game/hunt';
import { newProfile } from '../../src/save/schema';
import { MAP_H, MAP_W, isWalkableTile, tileAt, type TileMap } from '../../src/world/map';
import { fixture } from './parity';
import { npc } from './world';

const seq = (seed: number) => {
  let k = 0;
  return () => ((Math.sin(seed * 9301 + k++ * 49297) + 1) / 2) % 1;
};

/**
 * A district as the player finds it: its layout (plants, props), the parked cars, the node standing on a free tile
 * next to the given spot, the lanterns kept clear, and a scatter of the player's blocks on about
 * one free tile in thirty (never where something is kept clear). `solid` says where no one walks.
 */
function cityWithBuilds(d: DistrictSpec, near: { x: number; y: number }, seed: number, density = 1 / 30) {
  const plain = buildLayout(d, null);
  const nodeAt = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => ({ x: near.x + dx!, y: near.y + dy! })).find((t) => nodeTileFree(plain, t.x, t.y)) ?? null;
  const l = buildLayout(d, nodeAt);
  l.reserved.push(...huntKeptClear(d.index));
  const rng = makeRng(seed);
  const built = new Set<number>();
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (nodeTileFree(l, x, y) && !(x === near.x && y === near.y) && rng() < density) built.add(y * MAP_W + x);
    }
  }
  // With driving switched on (0.6.0) the parked cars stand on the streets too: their tiles count as solid.
  const cars = d.cars.map(([x, y]) => parkedCar(x, y));
  const carOn = (x: number, y: number) => cars.some((c) => insideCar(c, x * 2 + 1, y * 2 + 1, 0.5));
  const solid = (x: number, y: number) => !isWalkableTile(tileAt(l.map, x, y)) || l.obstacle[y * MAP_W + x]! > 0 || built.has(y * MAP_W + x) || carOn(x, y);
  const free = (x: number, y: number) => !solid(x, y) && !l.reserved.some((r) => r.x === x && r.y === y);
  return { layout: l, built, solid, free, nodeAt };
}

/** Walking distance (metres) between tiles along open ground, by breadth-first search over the 2 m grid. */
function walkFrom(map: TileMap, sx: number, sy: number, solid: (x: number, y: number) => boolean = (x, y) => !isWalkableTile(tileAt(map, x, y))): Int32Array {
  const dist = new Int32Array(MAP_W * MAP_H).fill(-1);
  const q = [sy * MAP_W + sx];
  dist[q[0]!] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i]!;
    const x = c % MAP_W;
    const y = Math.floor(c / MAP_W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const n = ny * MAP_W + nx;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || dist[n] !== -1 || solid(nx, ny)) continue;
      dist[n] = dist[c]! + 2;
      q.push(n);
    }
  }
  return dist;
}

describe('the events are the 2D events', () => {
  it('times, counts, pieces and texts are the 2D ones', () => {
    const f = fixture.hunts;
    for (const [i, id] of [[1, 'shore'], [2, 'frost'], [3, 'hills']] as const) {
      const h = HUNTS[i]!;
      const g = f[id];
      expect({ t: h.t2d, total: h.total, item: h.item, win: h.win, win2: h.win2, fail: h.fail })
        .toEqual({ t: g.t, total: g.total, item: g.item, win: g.win, win2: g.win2, fail: g.fail });
      expect(h.item).toBe(DISTRICTS[i]!.eventItem);
    }
    expect([...HUNT_2D.lanterns].map((s) => [...s])).toEqual(f.frost.spots);
    const r = (o: { count: number; tries: number; x0: number; xr: number; y0: number; yr: number; tile: number }) => [o.count, o.tries, o.x0, o.xr, o.y0, o.yr, o.tile];
    expect(r(HUNT_2D.shells)).toEqual(f.shore.rule);
    expect(r(HUNT_2D.payments)).toEqual(f.hills.rule);
    expect(HUNT_2D.radius).toBe(f.radius);
    expect(HUNT_2D.coins).toBe(f.coins);
  });

  it('puts the shells, lanterns and payments exactly where the 2D game does, for the same random numbers', () => {
    for (const run of fixture.hunts.runs) {
      const i = DISTRICTS.findIndex((d) => d.id === run.id);
      const spots = huntSpots(HUNTS[i]!, DISTRICTS[i]!.gen(), seq(run.seed));
      expect(spots.map((s) => [s.px, s.py])).toEqual(run.spots);
    }
  });

  it('collects by walking past (within 1.75 m), wins with all of them, and loses when time runs out', () => {
    const h = HUNTS[2]!;
    const run = startHunt(h, DISTRICTS[2]!.gen(), makeRng(1));
    expect(run.left).toBe(huntTime(h));
    expect(COLLECT_RADIUS).toBe(1.75);
    const first = run.spots[0]!;
    expect(stepHunt(run, first.x + 1.8, first.z, 0.1).got).toBe(0);
    expect(stepHunt(run, first.x + 1.7, first.z, 0.1).got).toBe(1);
    for (const s of run.spots.slice(1, -1)) stepHunt(run, s.x, s.z, 0.1);
    const last = run.spots[run.spots.length - 1]!;
    expect(stepHunt(run, last.x, last.z, 0.1).state).toBe('won');
    const late = startHunt(h, DISTRICTS[2]!.gen(), makeRng(1));
    expect(stepHunt(late, 0, 0, late.left + 0.1).state).toBe('lost');
  });

  it('pays the piece the first time, 15 coins every time, and a block for the node', () => {
    const p = newProfile();
    const h = HUNTS[1]!;
    expect(applyHuntWin(p, h)).toEqual({ first: true, coins: 15 });
    expect([p.items.sandals, p.wear.sandals, p.coins, p.node.pending]).toEqual([true, true, 15, 1]);
    expect(applyHuntWin(p, h)).toEqual({ first: false, coins: 15 });
    expect(p.coins).toBe(30);
  });

  it.each([1, 2, 3])('district %i: every run can be walked at 1.5 m/s in the VR time, collecting the nearest first, round the player\'s blocks and the node', (i) => {
    const d = DISTRICTS[i]!;
    const host = npc(d, 'event').at;
    const start = { x: Math.floor(host.px / 32), y: Math.floor(host.py / 32) };
    let worst = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const city = cityWithBuilds(d, start, seed);
      const map = city.layout.map;
      const spots = huntSpots(HUNTS[i]!, map, makeRng(seed), city.free).map((s) => ({ x: Math.floor(s.px / 32), y: Math.floor(s.py / 32) }));
      let at = start;
      let metres = 0;
      const left = [...spots];
      while (left.length) {
        const dist = walkFrom(map, at.x, at.y, city.solid);
        let bi = 0;
        let bd = Infinity;
        left.forEach((s, j) => {
          const v = dist[s.y * MAP_W + s.x]!;
          if (v >= 0 && v < bd) {
            bd = v;
            bi = j;
          }
        });
        expect(bd, `${d.id} seed ${seed}: a spot cannot be reached`).toBeLessThan(Infinity);
        // The last 1.75 m need not be walked: passing that close collects it.
        metres += Math.max(0, bd - COLLECT_RADIUS);
        at = left.splice(bi, 1)[0]!;
      }
      worst = Math.max(worst, metres / huntTime(HUNTS[i]!));
    }
    expect(worst).toBeLessThanOrEqual(1.5);
    // Generous, but not endless: a brisk walker still has to keep going.
    expect(worst).toBeGreaterThan(0.9);
  });
});

describe('the things to collect never lie on a tile that is not free (review 0.5.0, finding 7)', () => {
  it.each([1, 3])('district %i: no spot on a block, the node or a kept-clear tile, and with every tile free the 2D draws', (i) => {
    const d = DISTRICTS[i]!;
    const host = npc(d, 'event').at;
    const start = { x: Math.floor(host.px / 32), y: Math.floor(host.py / 32) };
    for (let seed = 1; seed <= 30; seed++) {
      const city = cityWithBuilds(d, start, seed);
      for (const s of huntSpots(HUNTS[i]!, city.layout.map, makeRng(seed), city.free)) {
        const x = Math.floor(s.px / 32);
        const y = Math.floor(s.py / 32);
        expect(city.built.has(y * MAP_W + x) || (city.nodeAt?.x === x && city.nodeAt.y === y)).toBe(false);
        expect(city.layout.reserved.some((r) => r.x === x && r.y === y)).toBe(false);
      }
      expect(huntSpots(HUNTS[i]!, city.layout.map, makeRng(seed), () => true)).toEqual(huntSpots(HUNTS[i]!, city.layout.map, makeRng(seed)));
    }
  });

  it('the lanterns\' tiles are kept clear of blocks in Frosty Harbour only', () => {
    expect(huntKeptClear(2).length).toBeGreaterThanOrEqual(8);
    expect(huntKeptClear(0)).toEqual([]);
    expect(huntKeptClear(1)).toEqual([]);
    expect(huntKeptClear(3)).toEqual([]);
    for (const [bx, by] of HUNT_2D.lanterns) {
      const c = corner2d(bx, by);
      const t = { x: Math.floor((c.px + 32) / 32), y: Math.floor(c.py / 32) };
      expect(huntKeptClear(2)).toContainEqual(t);
    }
  });
});

describe('deliveries in every district', () => {
  it('the Hills keep their short 2D clock, made walkable', () => {
    expect(DELIVERY_FAST).toEqual({ min: fixture.delivery.fastMin, div: fixture.delivery.fastDiv });
    expect(deliveryTime(62 * 20, 0, true)).toBe(Math.round(20 * VR_FAST_TIME_FACTOR));
    expect(deliveryTime(45 * 30, 0, false)).toBe(30 * VR_TIME_FACTOR);
    expect(DISTRICTS.map((d) => d.fast)).toEqual([false, false, false, true]);
    expect(DISTRICTS.map((d) => d.byMax)).toEqual(fixture.districts.map((d) => d.byMax));
  });

  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: a full-time delivery is walkable at no more than 1.5 m/s, to a reachable drop-off, round the player\'s blocks and the node', (_id, d) => {
    const host = npc(d, 'job').at;
    const start = { x: Math.floor(host.px / 32), y: Math.floor(host.py / 32) };
    for (let seed = 1; seed < 200; seed++) {
      const city = cityWithBuilds(d, start, seed);
      const map = city.layout.map;
      const dest = pickDestination(makeRng(seed), host, map, d.byMax);
      // Delivered on coming within ARRIVE_RADIUS of the drop-off: the nearest such tile counts,
      // so a block of the player's on the drop-off itself only makes the walk longer.
      const dist = walkFrom(map, start.x, start.y, city.solid);
      let walk = -1;
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          const v = dist[y * MAP_W + x]!;
          if (v < 0 || Math.hypot(x * 2 + 1 - dest.at.px / 16, y * 2 + 1 - dest.at.py / 16) >= ARRIVE_RADIUS) continue;
          if (walk < 0 || v < walk) walk = v;
        }
      }
      expect(walk, `${d.id} seed ${seed}`).toBeGreaterThanOrEqual(0);
      expect(walk / deliveryTime(dest.dPx, 0, d.fast)).toBeLessThanOrEqual(1.5);
    }
  });
});
