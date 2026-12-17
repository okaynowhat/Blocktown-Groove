/**
 * Districts two to four (and Downtown again) against the 2D game, through the committed fixture
 * (test/fixtures/downtown-parity.json) and against play.html itself when it is next to vr/: maps
 * tile for tile, where everyone stands, their looks and outfits, the rivals' charts note for note,
 * the songs, the palettes, the pieces, the event and delivery numbers, and the 2D strings.
 */
import { describe, expect, it } from 'vitest';
import { BEAT, generateChart } from '../../src/game/chart';
import { DISTRICTS, bossNeeds, districtOpen, npcIn } from '../../src/game/districts';
import { DISTRICT_ITEMS, ITEM_COLORS } from '../../src/game/items';
import { corner2d, spotTile, spotToWorld, type Look } from '../../src/game/rivals';
import { placesIn } from '../../src/game/places';
import { MIRROR_OFFSET } from '../../src/app/shopFeature';
import { classroomPose } from '../../src/app/placement';
import { obstacleAt } from '../../src/world/layout';
import { districtLayout, npc, staticFn } from './world';
import { clearLine, clearestYaw } from '../../src/world/walk';
import { DISTRICT_EN, DISTRICT_ET } from '../../src/i18n/districtStrings';
import { MAP_W, Tile, isWalkableTile, tileAt } from '../../src/world/map';
import { DISTRICT_KEYS } from '../../scripts/make-district-strings.mjs';
import type { Npc2d } from '../parity2d.d.mts';
import { fixture, hasPlay, loadOriginal } from './parity';

const longHex = (c: string) => (c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c).toLowerCase();
const look2d = (l: Npc2d['look']): Look => ({
  skin: longHex(l.skin), shirt: longHex(l.shirt), pants: longHex(l.pants), hair: l.hair as Look['hair'], hairColor: longHex(l.hairc),
});
const rows = (map: ArrayLike<number>) => Array.from({ length: map.length / MAP_W }, (_, y) =>
  Array.from(map).slice(y * MAP_W, (y + 1) * MAP_W).map((t) => String.fromCharCode(48 + t)).join(''));
const half = (s: { name: string; dens: number; len: number; dbl?: number }) => generateChart(s).map((n) => [Math.round((n.t * 2) / BEAT), n.lane]);

describe('the ten districts are the 2D DIST[0] to DIST[9]', () => {
  it('in the 2D order, with the 2D ids, names, spawns, flags and palettes', () => {
    expect(DISTRICTS.map((d) => d.id)).toEqual(fixture.districts.map((d) => d.id));
    for (const [i, d] of DISTRICTS.entries()) {
      const f = fixture.districts[i]!;
      expect(d.index).toBe(f.index);
      expect(d.name).toBe(f.nameK);
      expect([d.spawn.x, d.spawn.y]).toEqual(f.spawn);
      expect([d.ferrySpawn.x, d.ferrySpawn.y]).toEqual(f.ferrySpawn);
      expect(d.sfx).toBe(f.sfx);
      expect(d.slip).toBe(!!f.slip);
      expect(d.fast).toBe(!!f.fast);
      expect([...d.look.bld]).toEqual(f.bld);
      expect(d.look.grass).toBe(f.grass);
      expect([...d.items]).toEqual(f.items);
      expect(d.rivals.filter((r) => r.kind === 'rival').map((r) => r.id)).toEqual(f.rids);
      expect(d.bossId).toBe(f.bossId);
      expect(d.eventItem).toBe(f.eventItem);
      expect([d.objEvent, d.prEvent, d.objBoss, d.bossNeed, d.winT, d.winP]).toEqual([f.objEvent, f.prEvent, f.objBoss, f.bossNeed, f.winT, f.winP]);
      expect(d.byMax).toBe(f.byMax);
      expect(d.song).toEqual(f.song);
    }
  });

  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: the map is the 2D map tile for tile', (_id, d) => {
    expect(rows(d.gen())).toEqual(fixture.districts[d.index]!.rows);
  });

  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: everyone stands, looks and dresses as in 2D, in the 2D order', (_id, d) => {
    const f = fixture.districts[d.index]!;
    const people2d = f.npcs;
    const rivals2d = people2d.filter((n) => n.type === 'rival' || n.type === 'boss');
    expect(d.rivals.map((r) => [r.id, r.kind, r.name])).toEqual(rivals2d.map((n) => [n.o.id, n.type, n.name]));
    for (const r of d.rivals) {
      const n = rivals2d.find((x) => x.o.id === r.id)!;
      expect(r.at).toEqual({ px: n.px, py: n.py });
      expect(r.look).toEqual(look2d(n.look));
      expect({ diff: r.diff, dens: r.dens, len: r.len, item: r.item, dbl: r.dbl, gust: r.gust, adj: r.adj })
        .toEqual({ diff: n.o.diff, dens: n.o.dens, len: n.o.len, item: n.o.item, dbl: n.o.dbl ?? 0, gust: !!n.o.gust, adj: !!n.o.adj });
      expect([...r.wears].sort()).toEqual(Object.keys(n.o.items ?? {}).sort());
      expect(half(r)).toEqual(f.charts[r.id]);
    }
    const others = people2d.filter((n) => n.type !== 'rival' && n.type !== 'boss');
    expect(d.npcs.map((n) => [n.kind, n.name])).toEqual(others.map((n) => [n.type, n.name]));
    for (const n of d.npcs) {
      const o = others.find((x) => x.type === n.kind)!;
      expect(n.at).toEqual({ px: o.px, py: o.py });
      expect(n.look).toEqual(look2d(o.look));
      expect([...n.wears].sort()).toEqual(Object.keys(o.o.items ?? {}).sort());
    }
  });

  it('Professor Block stands where the 2D game has him (not at Sunset Shore, Neon Night or Desert Circuit)', () => {
    expect(DISTRICTS.map((d) => npcIn(d, 'acad') !== null)).toEqual(fixture.districts.map((d) => d.npcs.some((n) => n.type === 'acad')));
    expect(DISTRICTS.map((d) => npcIn(d, 'acad') !== null)).toEqual([true, false, true, true, false, true, false, true, true, true]);
  });

  it('the boss wants the district\'s first four pieces, and a district opens with the previous crown', () => {
    for (const d of DISTRICTS) expect(bossNeeds(d)).toEqual(d.items.slice(0, 4));
    expect(fixture.distOpenRule).toBe(true);
    // Each district opens with the crown of the one before it, all the way to Star Station.
    const done: Record<string, boolean> = {};
    for (let k = 0; k < DISTRICTS.length; k++) {
      expect(DISTRICTS.map((d) => districtOpen(done, d.index))).toEqual(DISTRICTS.map((_, i) => i <= k));
      done[DISTRICTS[k]!.bossId] = true;
    }
  });

  it('every district piece has its 2D icon colour', () => {
    for (const k of DISTRICT_ITEMS) expect(ITEM_COLORS[k]).toBe(fixture.districtItemColors[k] ?? fixture.itemColors[k]);
    expect(ITEM_COLORS.stormcape).toBe(fixture.districtItemColors.stormcape);
  });

  it('solid and walkable tiles are the 2D SOLID set', () => {
    const used = [Tile.Grass, Tile.Road, Tile.Building, Tile.Water, Tile.Stage, Tile.Pavement, Tile.Tree, Tile.Rubble, Tile.Palm, Tile.Wood, Tile.Sand, Tile.Umbrella, Tile.Snow, Tile.Ice, Tile.Pine, Tile.Rock, Tile.Bolt];
    for (const t of used) expect(isWalkableTile(t)).toBe(!fixture.solid.includes(t));
  });
});

describe('the 2D strings for districts two to four', () => {
  it('districtStrings.ts lists exactly the generator\'s keys', () => {
    expect(Object.keys(DISTRICT_EN)).toEqual(DISTRICT_KEYS);
    expect(Object.keys(DISTRICT_ET)).toEqual(DISTRICT_KEYS);
  });

  it.runIf(hasPlay)('every one is word for word the 2D string, in both languages', () => {
    const o = loadOriginal();
    for (const k of DISTRICT_KEYS) {
      expect(DISTRICT_EN[k as keyof typeof DISTRICT_EN]).toBe(o.L.en[k]);
      expect(DISTRICT_ET[k as keyof typeof DISTRICT_ET]).toBe(o.L.et[k]);
    }
  });
});

describe('the fixture is still what play.html says about the districts', () => {
  it.runIf(hasPlay)('maps and charts read fresh from play.html', () => {
    const o = loadOriginal();
    const gens = [o.genDown, o.genShore, o.genFrost, o.genHills];
    gens.forEach((g, i) => expect(rows(g())).toEqual(fixture.districts[i]!.rows));
  });
});

describe('standing and walking in every district (C16, the 2D walkable tiles)', () => {
  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: the spawn, the ferry landing and everyone\'s tile are open ground, water is not', (_id, d) => {
    const l = districtLayout(d);
    const blocked = staticFn(l);
    for (const t of [d.spawn, d.ferrySpawn]) expect(blocked(t.x * 2 + 1, t.y * 2 + 1)).toBe(false);
    for (const who of [...d.rivals.map((r) => r.at), ...d.npcs.map((n) => n.at), ...placesIn(d.index).map((p) => corner2d(...p.corner))]) {
      const t = spotTile(who);
      expect(isWalkableTile(tileAt(l.map, t.x, t.y)), `${d.id} ${t.x},${t.y}`).toBe(true);
    }
    for (let y = 0; y < 44; y++) for (let x = 0; x < 60; x++) if (tileAt(l.map, x, y) === Tile.Water) expect(blocked(x * 2 + 1, y * 2 + 1)).toBe(true);
  });

  it.each(DISTRICTS.map((d) => [d.id, d]))('%s: Stylist Sky\'s mirror stands on free ground beside her', (_id, d) => {
    const sky = spotToWorld(npc(d, 'shop').at);
    expect(staticFn(districtLayout(d))(sky.x + MIRROR_OFFSET.x, sky.z + MIRROR_OFFSET.z)).toBe(false);
  });

  it('Professor Block\'s board finds a clear place beside him in Frosty Harbour and Lightning Hills too', () => {
    for (const d of [DISTRICTS[2]!, DISTRICTS[3]!]) {
      const l = districtLayout(d);
      const solid = (x: number, z: number) => obstacleAt(l, Math.floor(x / 2), Math.floor(z / 2)) > 0 || !isWalkableTile(tileAt(l.map, Math.floor(x / 2), Math.floor(z / 2)));
      const at = spotToWorld(npc(d, 'acad').at);
      let tried = 0;
      for (let a = 0; a < 16; a++) {
        const eye = { x: at.x + Math.sin((a * Math.PI) / 8) * 2.5, y: 1.3, z: at.z + Math.cos((a * Math.PI) / 8) * 2.5 };
        if (solid(eye.x, eye.z)) continue;
        tried++;
        expect(classroomPose(eye, at, 0.85, solid, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }), `${d.id} from ${eye.x.toFixed(1)},${eye.z.toFixed(1)}`).toBe(true);
      }
      expect(tried).toBeGreaterThan(5);
    }
  });

  it.each(DISTRICTS.slice(1).map((d) => [d.id, d]))('%s: arriving by ferry, the player faces the longest clear way of the eight, at least 6 m open', (_id, d) => {
    const blocked = staticFn(districtLayout(d));
    const at = { x: d.ferrySpawn.x * 2 + 1, z: d.ferrySpawn.y * 2 + 1 };
    const yaw = clearestYaw(blocked, at.x, at.z);
    const ahead = clearLine(blocked, at.x, at.z, yaw);
    for (let i = 0; i < 8; i++) expect(clearLine(blocked, at.x, at.z, (i * Math.PI) / 4)).toBeLessThanOrEqual(ahead);
    expect(ahead).toBeGreaterThanOrEqual(6);
  });

  it('the places are Downtown\'s, with Copycat Cody also in every district but Sunset Shore (spotOn)', () => {
    expect(DISTRICTS.map((d) => placesIn(d.index).map((p) => p.id))).toEqual([['hut', 'chest', 'vault', 'kiosk', 'board', 'cody'], [], ...Array.from({ length: 8 }, () => ['cody'])]);
  });
});
