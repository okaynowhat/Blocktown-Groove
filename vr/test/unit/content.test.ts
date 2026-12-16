/**
 * Downtown's characters, songs, prices, fees, palettes and rule numbers against the 2D game:
 * always against the committed fixture (test/fixtures/downtown-parity.json), and against
 * play.html itself when it is next to vr/.
 */
import { describe, expect, it } from 'vitest';
import { BEAT, generateChart } from '../../src/game/chart';
import { FEES, DELIVERY_2D } from '../../src/game/delivery';
import { ALL_ITEMS, DISTRICT_ITEMS, DOWNTOWN_ITEMS, ITEM_COLORS, SHOP_ITEMS } from '../../src/game/items';
import { maxScore, gradeOf } from '../../src/game/judge';
import { HAIR_COLORS, NAMES, PANTS, SHIRTS, SKINS } from '../../src/game/looks';
import { FREEPLAY_NODE_GRADE, WIN_COINS } from '../../src/game/progress';
import { DOWNTOWN_NPCS as NPCS, DOWNTOWN_RIVALS as RIVALS, type Look } from '../../src/game/rivals';
import { DOWNTOWN, bossNeeds } from '../../src/game/districts';
import { stepVoices, type SongPattern, type Voice } from '../../src/game/song';
import { ZONE_2D } from '../../src/game/zone';
import { en, et, type StringKey } from '../../src/i18n/strings';
import { COIN_CAP, START_BLOCKS } from '../../src/save/schema';
import { snapshot } from '../parity2d.mjs';
import type { Npc2d } from '../parity2d.d.mts';
import { fixture, hasPlay, loadOriginal } from './parity';

/** The 2D game writes some colours in short form (#333); the VR data spells them out. */
const longHex = (c: string) => (c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c).toLowerCase();
const look2d = (l: Npc2d['look']): Look => ({
  skin: longHex(l.skin), shirt: longHex(l.shirt), pants: longHex(l.pants), hair: l.hair as Look['hair'], hairColor: longHex(l.hairc),
});
const npc2d = (name: string): Npc2d => {
  const n = fixture.downtown.npcs.find((x) => x.name === name);
  if (!n) throw new Error(`${name} is not in the fixture`);
  return n;
};
const half = (s: { name: string; dens: number; len: number }) => generateChart(s).map((n) => [Math.round((n.t * 2) / BEAT), n.lane]);

describe('the fixture is still what play.html says', () => {
  it.runIf(hasPlay)('every value in the fixture matches a fresh read of play.html', () => {
    expect(JSON.parse(JSON.stringify(snapshot(loadOriginal())))).toEqual(fixture);
  });
});

describe('Downtown rivals (DIST[0].npcs)', () => {
  const rivals2d = fixture.downtown.npcs.filter((n) => n.type === 'rival' || n.type === 'boss');

  it('has the same rivals, in the same order, with the same ids and kinds', () => {
    expect(RIVALS.map((r) => [r.id, r.kind, r.name])).toEqual(rivals2d.map((n) => [n.o.id, n.type, n.name]));
    expect(RIVALS.filter((r) => r.kind === 'rival').map((r) => r.id)).toEqual(fixture.downtown.rids);
    expect(RIVALS.find((r) => r.kind === 'boss')?.id).toBe(fixture.downtown.bossId);
  });

  it.each(RIVALS.map((r) => [r.name, r]))('%s stands, looks, dances and rewards as in 2D', (name, r) => {
    const n = npc2d(name);
    expect(r.at).toEqual({ px: n.px, py: n.py });
    expect(r.look).toEqual(look2d(n.look));
    expect({ diff: r.diff, dens: r.dens, len: r.len, item: r.item }).toEqual({ diff: n.o.diff, dens: n.o.dens, len: n.o.len, item: n.o.item });
    expect([...r.wears].sort()).toEqual(Object.keys(n.o.items ?? {}).sort());
  });

  it.each(RIVALS.map((r) => [r.id, r]))('%s: the VR chart is the 2D chart, note for note', (id, r) => {
    expect(half(r)).toEqual(fixture.charts[id]);
  });

  it('the boss needs the first four Downtown pieces (has4)', () => {
    expect(bossNeeds(DOWNTOWN)).toEqual(fixture.downtown.items.slice(0, 4));
  });
});

describe('other Downtown characters', () => {
  const others = fixture.downtown.npcs.filter((n) => n.type !== 'rival' && n.type !== 'boss');

  it('are all there, with their 2D kinds and names', () => {
    expect(NPCS.map((n) => [n.kind, n.name])).toEqual(others.map((n) => [n.type, n.name]));
  });

  it.each(NPCS.map((n) => [n.name, n]))('%s stands, looks and dresses as in 2D', (name, n) => {
    const o = npc2d(name);
    expect(n.at).toEqual({ px: o.px, py: o.py });
    expect(n.look).toEqual(look2d(o.look));
    const worn2d = Object.keys(o.o.items ?? {});
    expect([...n.wears].sort()).toEqual(worn2d.sort());
  });
});

describe('items, shop and creator', () => {
  it('Downtown pieces, event piece and shop prices are the 2D ones', () => {
    expect(DOWNTOWN_ITEMS).toEqual(fixture.downtown.items);
    expect(DISTRICT_ITEMS.slice(0, 5)).toEqual(fixture.downtown.items);
    expect(DOWNTOWN.eventItem).toBe(fixture.downtown.eventItem);
    expect(DOWNTOWN.eventItem).toBe(fixture.zone.item);
    expect(SHOP_ITEMS.map((s) => [s.id, s.price])).toEqual(fixture.shop);
  });

  it('item colours are the 2D icon colours', () => {
    const keys = Object.keys(fixture.itemColors) as (keyof typeof ITEM_COLORS)[];
    expect(Object.fromEntries(keys.map((k) => [k, ITEM_COLORS[k]]))).toEqual(fixture.itemColors);
    expect(ALL_ITEMS.filter((k) => !keys.includes(k)).every((k) => fixture.districtItemColors[k] === ITEM_COLORS[k])).toBe(true);
  });

  it('palettes and preset names are the 2D creator\'s', () => {
    expect({ skins: SKINS, hairc: HAIR_COLORS, shirts: SHIRTS, pants: PANTS }).toEqual(fixture.palettes);
    expect(NAMES).toEqual(fixture.names);
  });
});

describe('rule numbers', () => {
  it('coins, start blocks and grades', () => {
    expect(COIN_CAP).toBe(fixture.coinCap);
    expect(WIN_COINS).toBe(fixture.winCoins);
    expect(START_BLOCKS).toBe(fixture.newSlotBlocks);
    expect(['C', 'B', 'A', 'S'].indexOf(FREEPLAY_NODE_GRADE)).toBe(fixture.freeplayNodeGrade);
  });

  it('grade cuts are the 2D ones', () => {
    const max = maxScore(100);
    const [s, a, b] = fixture.gradeCuts as [number, number, number];
    expect([gradeOf(Math.ceil(max * s), 100), gradeOf(Math.ceil(max * s) - 1, 100)]).toEqual(['S', 'A']);
    expect([gradeOf(Math.ceil(max * a), 100), gradeOf(Math.ceil(max * a) - 1, 100)]).toEqual(['A', 'B']);
    expect([gradeOf(Math.ceil(max * b), 100), gradeOf(Math.ceil(max * b) - 1, 100)]).toEqual(['B', 'C']);
  });

  it('delivery fees and timings are the 2D ones (Downtown is not a fast district)', () => {
    expect(FEES).toEqual(fixture.dfee);
    const d = fixture.delivery;
    expect(DELIVERY_2D).toEqual({ min: d.min, div: d.div, minDist: d.minDist, radius: d.radius, coins: d.coins, blocks: d.blocks, byMax: d.byMax });
  });

  it('the Shrinking Dance Floor timings and reward are the 2D ones', () => {
    const z = fixture.zone;
    expect({ cx: ZONE_2D.cx / 32, cy: ZONE_2D.cy / 32 }).toEqual({ cx: z.cxTiles, cy: z.cyTiles });
    expect([ZONE_2D.r0, ZONE_2D.rEnd, ZONE_2D.dur, ZONE_2D.outGrace, ZONE_2D.outAt0, ZONE_2D.outAtStep, ZONE_2D.coins])
      .toEqual([z.r0, z.rEnd, z.dur, z.outGrace, z.outAt0, z.outAtStep, z.coins]);
    expect(ZONE_2D.bots).toEqual(z.bots);
  });
});

describe('songs', () => {
  it('Downtown\'s song is the 2D one, and every Downtown rival dances to it', () => {
    expect(DOWNTOWN.song).toEqual(fixture.downtown.song);
  });

  const voices = (song: SongPattern) => {
    const out: Voice[] = [];
    return Array.from({ length: 128 }, (_, s) => stepVoices(song, s, out).map((v) => ({ ...v })));
  };

  it.runIf(hasPlay).each(fixture.songs.map((s, i) => [i, s]))('song %i: every step of 8 bars sounds as the 2D schedStep', (_i, song) => {
    const o = loadOriginal();
    expect(voices(song)).toEqual(Array.from({ length: 128 }, (_, s) => o.schedStep(song, s)));
  });

  it('every 2D song but Downtown\'s has a melody, which the step function plays on even bars', () => {
    const withMel = fixture.songs.filter((s) => s.mel);
    expect(withMel.length).toBe(fixture.songs.length - 1);
    const song = withMel[0]!;
    const out: Voice[] = [];
    const step = song.mel!.findIndex((m) => m >= 0);
    expect(stepVoices(song, step, out).some((v) => v.kind === 'tone' && v.wave === 'sine' && v.vol === 0.16)).toBe(true);
    expect(stepVoices(song, step + 16, out).some((v) => v.kind === 'tone' && v.wave === 'sine' && v.vol === 0.16)).toBe(false);
  });
});

/**
 * Strings that share a key with the 2D game but say something else on purpose. Every other
 * shared key must read exactly as in 2D, in both languages.
 */
const OWN_WORDING: Partial<Record<StringKey, string>> = {
  hintMenu: 'VR has its own controls',
  score: 'the result board shows the number with the word',
  grade: 'the result board shows the grade with the word',
  myNode: '"Your node" / "Sinu sõlm", as the 0.1.0 brief asks',
  youWin: 'Estonian: "Sina võitsid!" (stressed, as said to a child after a battle); English is the same',
  hutP: 'English: one die, so "Roll the die!" (2D says "the dice")',
  hutTired: 'English: one die, so "The die needs a rest."',
  chestShow: 'adds that anyone who knows the words can take the chest',
    vaultK2: 'VR has no way to carry the node itself, so its key is carried to the vault',
  wearing: 'Estonian in VR: "Kannad" (you wear it) fits every piece, not only clothes put on the body',
  wear: 'Estonian in VR: "Kanna", to match "Kannad"',
};

describe('strings shared with the 2D game', () => {
  it.runIf(hasPlay)('read as in 2D, in English and Estonian, unless listed as own wording', () => {
    const L = loadOriginal().L;
    const differ: string[] = [];
    let shared = 0;
    for (const [lang, table] of [['en', en], ['et', et]] as const) {
      for (const k of Object.keys(table) as StringKey[]) {
        const two = L[lang][k];
        if (two === undefined || OWN_WORDING[k]) continue;
        shared++;
        if (table[k] !== two) differ.push(`${lang}.${k}: "${table[k]}" vs 2D "${two}"`);
      }
    }
    expect(differ).toEqual([]);
    expect(shared).toBeGreaterThan(150);
  });

  it.runIf(hasPlay)('every own-wording key really is a 2D key', () => {
    const L = loadOriginal().L;
    expect(Object.keys(OWN_WORDING).filter((k) => L.en[k] === undefined)).toEqual([]);
  });
});
