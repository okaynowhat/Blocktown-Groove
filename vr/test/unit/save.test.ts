import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COIN_CAP, SAVE_FORMAT, SAVE_KEY, START_BLOCKS, defaultSave, newProfile, parseSave, validateSave } from '../../src/save/schema';
import { SaveStore, backupKeyFor, type KeyValueStorage } from '../../src/save/store';
import { newPlaceState } from '../../src/game/places';
import { DISTRICT_IDS, DOWNTOWN, districtAt } from '../../src/game/districts';
import { NODE_HOME, buildLayout, nodeTileFree, type Layout } from '../../src/world/layout';
import { MAP_H, MAP_W, Tile, tileAt } from '../../src/world/map';

/** The settings added in 0.9.0, at their defaults (an older save gets these). */
const SETTINGS_09 = { calmBattles: false, calmWorld: false, textSize: 0, contrast: false, captions: false, volume: 3, oneHand: false, seatLift: 45, lowDetail: false, hands: false } as const;

class MemStorage implements KeyValueStorage {
  readonly map = new Map<string, string>();
  failWrites = false;
  failReads = false;
  getItem(k: string): string | null {
    if (this.failReads) throw new Error('blocked');
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
}

const withPlayer = (lang: 'en' | 'et' = 'en') => {
  const s = defaultSave(lang);
  s.slots[0] = newProfile(0, 0);
  return s;
};

describe('parseSave', () => {
  it('reports an empty slot', () => {
    expect(parseSave(null, 'en')).toEqual({ kind: 'empty' });
  });

  it.each([
    ['{not json', 'json'],
    ['[]', 'shape'],
    ['"text"', 'shape'],
    ['{"coins":5}', 'shape'],
    ['{"fmt":"1"}', 'shape'],
    ['{"fmt":0}', 'shape'],
    ['{"fmt":1.5}', 'shape'],
    ['{"fmt":8}', 'newer'],
  ])('refuses %s as %s', (text, reason) => {
    expect(parseSave(text, 'en')).toEqual({ kind: 'unreadable', reason });
  });

  it('round-trips a full save with three players', () => {
    const s = withPlayer('et');
    const p = s.slots[0]!;
    p.coins = 40;
    p.placed.down = [[1, 0, 2], [1, 1, 2]];
    p.placed.frost = [[3, 0, 3]];
    p.items.cap = true;
    p.settings.move = 'smooth';
    s.slots[2] = newProfile(5, 2);
    s.cur = 2;
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r).toEqual({ kind: 'ok', data: s, issues: [], migrated: false });
  });

  it('fills missing fields with defaults without calling them damaged', () => {
    const r = parseSave('{"fmt":7}', 'et');
    expect(r).toEqual({ kind: 'ok', data: defaultSave('et'), issues: [], migrated: false });
    const p = parseSave('{"fmt":7,"slots":[{},null,null]}', 'et');
    // Every field a new player has (a new player id is made for one that has none).
    expect(p.kind === 'ok' && p.data.slots[0]).toEqual({ ...newProfile(), pid: expect.any(Number) });
  });
});

describe('validateSave field checks', () => {
  const one = (slot: Record<string, unknown>) => validateSave({ fmt: 2, slots: [slot, null, null] }, 'en');

  it('resets only the fields with the wrong type', () => {
    const { data, issues } = validateSave({
      fmt: 2, lang: 'fr', cur: 7,
      slots: [{
        coins: -3, blocks: 2.5, settings: { posture: 'seated', turn: 90, vignette: 'yes', hand: 'left' },
        items: { cap: 1 }, done: { r1: true }, best: 'lots', node: { height: 3, pending: 99, rejected: null },
      }, null, null],
    }, 'en');
    const p = data.slots[0]!;
    expect(data.lang).toBe('en');
    expect(data.cur).toBe(0);
    expect(p.coins).toBe(0);
    expect(p.blocks).toBe(START_BLOCKS);
    expect(p.settings).toEqual({ posture: 'seated', move: 'teleport', turn: 30, vignette: true, hand: 'left', drive: false, online: false, ...SETTINGS_09 });
    expect(p.items.cap).toBe(false);
    expect(p.done.r1).toBe(true);
    expect(p.best.r1).toBe(0);
    expect(p.node).toEqual({ ...newProfile().node, height: 3 });
    expect(issues.sort()).toEqual([
      'cur', 'lang', 'slots.0.best', 'slots.0.blocks', 'slots.0.coins', 'slots.0.items.cap', 'slots.0.node.pending', 'slots.0.node.rejected', 'slots.0.settings.turn', 'slots.0.settings.vignette',
    ]);
  });

  it('drops bad, out-of-range and duplicate placed blocks but keeps good ones', () => {
    const { data, issues } = one({ placed: [[1, 0, 1], [1, 0, 1], [-1, 0, 0], [0, 99, 0], [0, 0], 'x', [0.5, 0, 0], [119, 7, 87]] });
    expect(data.slots[0]!.placed.down).toEqual([[1, 0, 1], [119, 7, 87]]);
    expect(issues).toEqual(['slots.0.placed']);
  });

  it('rejects objects where arrays are expected and the other way round', () => {
    expect(one({ placed: {} }).issues).toEqual(['slots.0.placed']);
    expect(one({ settings: [] }).issues).toEqual(['slots.0.settings']);
    expect(one({ node: [] }).issues).toEqual(['slots.0.node']);
    expect(validateSave({ fmt: 2, slots: {} }, 'en').issues).toEqual(['slots']);
    expect(validateSave({ fmt: 2, slots: [1, null, null] }, 'en').issues).toEqual(['slots.0']);
  });

  it('rejects non-finite numbers and clamps coins to the 21 million supply limit', () => {
    const { data, issues } = one({ coins: 1e12, blocks: Infinity });
    expect(data.slots[0]!.coins).toBe(COIN_CAP);
    expect(issues).toEqual(['slots.0.blocks']);
    expect(one({ coins: 2.5 }).issues).toEqual(['slots.0.coins']);
  });

  it('checks look indexes against the 2D palettes', () => {
    const { data, issues } = one({ ni: 99, look: { skin: 5, hair: 4, hairc: 7, shirt: 8, pants: 5 } });
    expect(data.slots[0]!.ni).toBe(0);
    expect(data.slots[0]!.look).toEqual({ skin: 5, hair: 1, hairc: 7, shirt: 0, pants: 5 });
    expect(issues.sort()).toEqual(['slots.0.look.hair', 'slots.0.look.shirt', 'slots.0.ni']);
  });
});

/**
 * Everything an older save's player had is still there in format 5: the same values, with the
 * placed blocks now Downtown's and the crown page now Downtown's; anything new has its default.
 */
function expectKept(old: Record<string, unknown>, p: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(old)) {
    if (k === 'placed') expect((p.placed as Record<string, unknown>).down).toEqual(v);
    else if (k === 'crownSeen') expect((p.crownSeen as Record<string, unknown>).down).toBe(v);
    else if (v && typeof v === 'object' && !Array.isArray(v)) expect(p[k]).toMatchObject(v);
    else expect(p[k]).toEqual(v);
  }
}

describe('migrating a 0.1.0 save (format 1)', () => {
  const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.1.0.json', import.meta.url)), 'utf8').trim();

  it('turns a real 0.1.0 save into player one with nothing lost', () => {
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    const old = JSON.parse(real);
    const p = r.data.slots[0]!;
    expect(r.data.lang).toBe(old.lang);
    expect(r.data.cur).toBe(0);
    expect(r.data.slots[1]).toBeNull();
    // Every 0.1.0 setting kept; driving (0.6.0) is off, as for every save that never had it.
    expect(p.settings).toEqual({ ...old.settings, drive: false, online: false, ...SETTINGS_09 });
    expect(p.coins).toBe(old.coins);
    expect(p.blocks).toBe(old.blocks);
    expect(p.placed.down).toEqual(old.placed);
    expect(p.node).toMatchObject(old.node);
    expect(p.items.cap).toBe(old.items.neonCap);
    expect(p.done.r1).toBe(old.wins.r1 > 0);
    expect(p.best.r1).toBe(old.best.r1);
    expect(p.wear.cap).toBe(true);
  });

  it('keeps 0.1.0 field checks while migrating', () => {
    const r = parseSave('{"fmt":1,"coins":"x","wins":{"r1":0},"items":{"neonCap":false}}', 'et');
    expect(r.kind === 'ok' && r.issues).toEqual(['coins']);
    expect(r.kind === 'ok' && r.data.slots[0]!.done.r1).toBe(false);
  });

  it('backs the old text up before the first write in the new format', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const store = new SaveStore(st, () => 77);
    const r = store.load('en');
    expect(r.migrated).toBe(true);
    expect(r.backupKey).toBe(backupKeyFor(77));
    expect(st.map.get(backupKeyFor(77))).toBe(real);
    expect(store.save(r.data)).toBe('saved');
    expect(JSON.parse(st.map.get(SAVE_KEY)!).fmt).toBe(SAVE_FORMAT);
  });
});

describe('SaveStore', () => {
  it('starts fresh and saves when storage is empty', () => {
    const st = new MemStorage();
    const store = new SaveStore(st);
    const r = store.load('et');
    expect(r.data).toEqual(defaultSave('et'));
    expect(store.save(r.data)).toBe('saved');
    expect(JSON.parse(st.map.get(SAVE_KEY)!).fmt).toBe(SAVE_FORMAT);
  });

  it('backs up unreadable data before anything overwrites it', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, '{broken');
    const store = new SaveStore(st, () => 1234);
    const r = store.load('en');
    expect(r.backupKey).toBe(backupKeyFor(1234));
    expect(st.map.get(backupKeyFor(1234))).toBe('{broken');
    expect(r.issues).toEqual(['unreadable:json']);
    expect(store.save(r.data)).toBe('saved');
  });

  it('never touches a save from a newer version: no backup, no writes', () => {
    const st = new MemStorage();
    const newer = '{"fmt":8,"coins":3}';
    st.map.set(SAVE_KEY, newer);
    const store = new SaveStore(st, () => 9);
    const r = store.load('en');
    expect(r.issues).toEqual(['unreadable:newer']);
    expect(store.blocked).toBe('newer');
    expect(store.failing).toBe(true);
    expect(store.save(r.data)).toBe('blocked');
    expect([...st.map.keys()]).toEqual([SAVE_KEY]);
    expect(st.map.get(SAVE_KEY)).toBe(newer);
  });

  it('never writes over unreadable data when the backup fails', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, 'garbage');
    st.failWrites = true;
    const store = new SaveStore(st);
    const r = store.load('en');
    expect(r.backupKey).toBeNull();
    st.failWrites = false;
    expect(store.save(r.data)).toBe('blocked');
    expect(store.blocked).toBe('backupFailed');
    expect(st.map.get(SAVE_KEY)).toBe('garbage');
  });

  it('reports a failed write and recovers when writing works again', () => {
    const st = new MemStorage();
    const store = new SaveStore(st);
    const { data } = store.load('en');
    st.failWrites = true;
    expect(store.save(data)).toBe('failed');
    expect(store.failing).toBe(true);
    st.failWrites = false;
    expect(store.save(data)).toBe('saved');
    expect(store.failing).toBe(false);
  });

  it('copes with storage that cannot be read or does not exist', () => {
    const st = new MemStorage();
    st.failReads = true;
    const a = new SaveStore(st);
    expect(a.load('en').issues).toEqual(['storage']);
    expect(a.save(defaultSave('en'))).toBe('blocked');
    const b = new SaveStore(null);
    expect(b.load('et').data.lang).toBe('et');
    expect(b.failing).toBe(true);
  });

  it('does not let a stale tab overwrite newer progress from another tab', () => {
    const st = new MemStorage();
    const a = new SaveStore(st);
    const b = new SaveStore(st);
    const dA = a.load('en').data;
    const dB = b.load('en').data;
    dA.lang = 'et';
    expect(a.save(dA)).toBe('saved');
    expect(b.changedElsewhere()).toBe(true);
    expect(b.save(dB)).toBe('conflict');
    expect(b.blocked).toBe('otherTab');
    expect(JSON.parse(st.map.get(SAVE_KEY)!).lang).toBe('et');
    // Tab A keeps saving: its own writes are what it last saw.
    dA.cur = 1;
    expect(a.save(dA)).toBe('saved');
  });

  it('can take over the newer save and then keep saving', () => {
    const st = new MemStorage();
    const a = new SaveStore(st);
    const b = new SaveStore(st);
    const dA = a.load('en').data;
    b.load('en');
    dA.cur = 2;
    a.save(dA);
    const r = b.reload('en');
    expect(r.data.cur).toBe(2);
    expect(b.changedElsewhere()).toBe(false);
    r.data.cur = 1;
    expect(b.save(r.data)).toBe('saved');
  });
});

describe('review findings on saves (9)', () => {
  const raw = (over: Record<string, unknown>) => ({ fmt: 2, lang: 'en', cur: 0, slots: [{ ...newProfile(), ...over }, null, null] });

  it('clamps blocks, best scores and chain height that are too large, instead of resetting them', () => {
    const r = validateSave(raw({ blocks: 5_000_000, best: { r1: 9e9, r2: 10, r3: 0, boss: 0 }, node: { height: 2_000_000, pending: 0, rejected: 0 } }), 'en');
    const p = r.data.slots[0]!;
    expect(p.blocks).toBe(1_000_000);
    expect(p.best.r1).toBe(1_000_000);
    expect(p.best.r2).toBe(10);
    expect(p.node.height).toBe(1_000_000);
    expect(validateSave(raw({ blocks: -3 }), 'en').data.slots[0]!.blocks).toBe(START_BLOCKS);
  });

  it('reads crownSeen, defaulting to whether the boss was beaten', () => {
    const done = { r1: true, r2: true, r3: true, boss: true };
    const noField = (o: Record<string, unknown>) => {
      const x = raw(o);
      delete (x.slots[0] as Record<string, unknown>)['crownSeen'];
      return x;
    };
    expect(validateSave(noField({ done }), 'en').data.slots[0]!.crownSeen.down).toBe(true);
    expect(validateSave(noField({}), 'en').data.slots[0]!.crownSeen.down).toBe(false);
    expect(validateSave(raw({ done, crownSeen: false }), 'en').data.slots[0]!.crownSeen.down).toBe(false);
    expect(newProfile().crownSeen).toEqual(Object.fromEntries(DISTRICT_IDS.map((id) => [id, false])));
  });

  it('backs up the text when a player slot had to be dropped or repaired', () => {
    for (const bad of ['{"fmt":2,"lang":"en","cur":0,"slots":[5,null,null]}', '{"fmt":2,"lang":"en","cur":0,"slots":[null]}']) {
      const st = new MemStorage();
      st.map.set(SAVE_KEY, bad);
      const r = new SaveStore(st, () => 50).load('en');
      expect(r.backupKey).toBe(backupKeyFor(50));
      expect(st.map.get(backupKeyFor(50))).toBe(bad);
    }
  });

  it('makes no second backup of the same text, and keeps only the newest three', () => {
    const st = new MemStorage();
    let t = 100;
    for (let i = 0; i < 5; i++) {
      st.map.set(SAVE_KEY, `{broken ${i}`);
      new SaveStore(st, () => t++).load('en');
      new SaveStore(st, () => t++).load('en');
    }
    const backups = [...st.map.keys()].filter((k) => k.startsWith(`${SAVE_KEY}-backup-`));
    expect(backups.length).toBe(3);
    expect(backups.map((k) => st.map.get(k)).sort()).toEqual(['{broken 2', '{broken 3', '{broken 4']);
  });
});

describe('format 3: places and the shared chest (0.3.0)', () => {
  const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.2.0.json', import.meta.url)), 'utf8');

  it('converts a real 0.2.0 save without loss, with no places played and no chest', () => {
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    const old = JSON.parse(real) as { cur: number; lang: string; slots: (Record<string, unknown> | null)[] };
    expect(r.data.fmt).toBe(SAVE_FORMAT);
    expect(r.data.lang).toBe(old.lang);
    expect(r.data.cur).toBe(old.cur);
    expect(r.data.chest).toBeNull();
    old.slots.forEach((s, i) => {
      if (!s) {
        expect(r.data.slots[i]).toBeNull();
        return;
      }
      const p = r.data.slots[i]!;
      expectKept(s, p as unknown as Record<string, unknown>);
      expect(p.wear).toMatchObject({ hoodie: true, gown: true, medal: true, sash: true, laurel: true, starcape: true });
      expect(p.owned).toMatchObject({ hoodie: false, gown: false, medal: false, sash: false, laurel: false, starcape: false });
      expect(p.fun).toEqual(newPlaceState());
      expect(p.acad).toEqual([0, 0, 0, 0, 0, 0]);
      expect(p.d).toBe(0);
    });
  });

  it('backs up the 0.2.0 text once before writing format 3', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const a = new SaveStore(st, () => 5);
    const r = a.load('en');
    expect(r.migrated).toBe(true);
    expect(st.map.get(backupKeyFor(5))).toBe(real);
    expect(a.save(r.data)).toBe('saved');
    const again = new SaveStore(st, () => 6).load('en');
    expect(again.migrated).toBeFalsy();
    expect(st.map.has(backupKeyFor(6))).toBe(false);
  });

  it('reads the chest, and drops a damaged one only after backing the text up', () => {
    const good = { fmt: 3, chest: { w: [0, 7, 3, 3], c: 20 } };
    expect(validateSave(good, 'en').data.chest).toEqual({ w: [0, 7, 3, 3], c: 20 });
    expect(validateSave({ fmt: 3, chest: { w: [0, 7, 3, 3], c: 9e9 } }, 'en').data.chest?.c).toBe(COIN_CAP);
    for (const bad of [{ w: [0, 8, 1, 1], c: 20 }, { w: [0, 1, 1], c: 20 }, { w: [0, 1, 1, 1], c: -1 }, 'x']) {
      const r = validateSave({ fmt: 3, chest: bad }, 'en');
      expect(r.data.chest).toBeNull();
      expect(r.issues).toEqual(['chest']);
    }
    const st = new MemStorage();
    const text = JSON.stringify({ fmt: 3, chest: { w: [9, 9, 9, 9], c: 20 } });
    st.map.set(SAVE_KEY, text);
    expect(new SaveStore(st, () => 8).load('en').backupKey).toBe(backupKeyFor(8));
  });

  it('clamps the place state to the 2D limits and resets wrong types', () => {
    const fun = { mine: { day: 20000, left: 99, t: 3, n: 2 }, vault: 'x', lane: 40, notes: { day: 20000, n: 5 }, cody: -7, nos: 4, maxDay: 20001, paid: 2 };
    const r = validateSave({ fmt: 3, slots: [{ fun }, null, null] }, 'en');
    // The lane never holds more than the 12 coins it is opened with.
    expect(r.data.slots[0]!.fun).toEqual({ mine: { day: 20000, left: 12, t: 8, n: 2 }, vault: -1, lane: 12, notes: { day: 20000, n: 5 }, cody: -1, nos: 4, tried: 0, maxDay: 20001, paid: 0 });
    expect(r.issues).toEqual(['slots.0.fun.vault', 'slots.0.fun.cody', 'slots.0.fun.paid']);
  });
});

describe('format 4: Block Academy progress (0.4.0)', () => {
  const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.3.0.json', import.meta.url)), 'utf8');
  const ACAD_OFF = { hoodie: false, gown: false, medal: false, sash: false, laurel: false, starcape: false };
  const ACAD_ON = { hoodie: true, gown: true, medal: true, sash: true, laurel: true, starcape: true };

  it('converts a real 0.3.0 save without loss, with no lessons taken', () => {
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    const old = JSON.parse(real) as { cur: number; lang: string; chest: unknown; slots: (Record<string, unknown> | null)[] };
    expect(r.data.fmt).toBe(SAVE_FORMAT);
    expect(r.data.lang).toBe(old.lang);
    expect(r.data.cur).toBe(old.cur);
    expect(r.data.chest).toEqual(old.chest ?? null);
    old.slots.forEach((s, i) => {
      if (!s) {
        expect(r.data.slots[i]).toBeNull();
        return;
      }
      const p = r.data.slots[i]!;
      expectKept(s, p as unknown as Record<string, unknown>);
      expect(p.owned).toMatchObject(ACAD_OFF);
      expect(p.wear).toMatchObject(ACAD_ON);
      expect(p.acad).toEqual([0, 0, 0, 0, 0, 0]);
    });
  });

  it('backs up the 0.3.0 text once before writing format 5', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const a = new SaveStore(st, () => 5);
    const r = a.load('en');
    expect(r.migrated).toBe(true);
    expect(st.map.get(backupKeyFor(5))).toBe(real);
    expect(a.save(r.data)).toBe('saved');
    expect((JSON.parse(st.map.get(SAVE_KEY)!) as { fmt: number }).fmt).toBe(SAVE_FORMAT);
    const again = new SaveStore(st, () => 6).load('en');
    expect(again.migrated).toBeFalsy();
    expect(st.map.has(backupKeyFor(6))).toBe(false);
  });

  it('round-trips academy progress and pieces', () => {
    const s = defaultSave('et');
    const p = newProfile(2, 0);
    p.acad = [127, 127, 5, 0, 0, 0];
    p.owned.hoodie = true;
    p.owned.gown = true;
    p.wear.gown = false;
    s.slots[0] = p;
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.issues).toEqual([]);
    expect(r.data.slots[0]).toEqual(p);
  });

  it('checks each course on its own: keeps good ones, drops extra bits, resets wrong types', () => {
    const r = validateSave({ fmt: 4, slots: [{ acad: [127, 255, -1, 2.5, '3', 64] }, null, null] }, 'en');
    expect(r.data.slots[0]!.acad).toEqual([127, 127, 0, 0, 0, 64]);
    expect(r.issues).toEqual(['slots.0.acad.1', 'slots.0.acad.2', 'slots.0.acad.3', 'slots.0.acad.4']);
    for (const bad of [[1, 2, 3], { 0: 1 }, 'x', 7]) {
      const b = validateSave({ fmt: 4, slots: [{ acad: bad }, null, null] }, 'en');
      expect(b.data.slots[0]!.acad).toEqual([0, 0, 0, 0, 0, 0]);
      expect(b.issues).toEqual(['slots.0.acad']);
    }
  });

  it('backs up the text before repairing damaged academy progress', () => {
    const st = new MemStorage();
    const s = defaultSave('en');
    s.slots[0] = newProfile(0, 0);
    const text = JSON.stringify({ ...s, slots: [{ ...s.slots[0], acad: [1, 'x', 0, 0, 0, 0] }, null, null] });
    st.map.set(SAVE_KEY, text);
    const r = new SaveStore(st, () => 9).load('en');
    expect(r.backupKey).toBe(backupKeyFor(9));
    expect(st.map.get(backupKeyFor(9))).toBe(text);
    expect(r.data.slots[0]!.acad).toEqual([1, 0, 0, 0, 0, 0]);
  });
});

describe('format 4: a finished course always owns its piece (finding 7)', () => {
  it('fills in a missing piece for a finished course, pays nothing and takes nothing away', () => {
    const p = newProfile(0, 0);
    p.acad = [127, 126, 127, 0, 0, 0];
    p.owned.sash = true;
    const r = validateSave({ fmt: 5, slots: [p, null, null] }, 'en');
    const q = r.data.slots[0]!;
    expect([q.owned.hoodie, q.owned.gown, q.owned.medal, q.owned.sash, q.owned.laurel]).toEqual([true, false, true, true, false]);
    expect(q.coins).toBe(p.coins);
    expect(r.issues).toEqual([]);
  });
});

describe('format 5: districts (0.5.0)', () => {
  const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.4.0.json', import.meta.url)), 'utf8');

  it('converts a real 0.4.0 save without loss: its blocks are Downtown\'s, it plays in Downtown, its node stands at home', () => {
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    expect(r.data.fmt).toBe(SAVE_FORMAT);
    const old = JSON.parse(real) as { cur: number; lang: string; slots: (Record<string, unknown> | null)[] };
    old.slots.forEach((s, i) => {
      if (!s) {
        expect(r.data.slots[i]).toBeNull();
        return;
      }
      const p = r.data.slots[i]!;
      expectKept(s, p as unknown as Record<string, unknown>);
      expect(p.placed.down.length).toBeGreaterThan(0);
      expect([p.placed.shore, p.placed.frost, p.placed.hills]).toEqual([[], [], []]);
      expect(p.d).toBe(0);
      expect(p.node).toMatchObject({ d: 0, x: 32, y: 21, carry: false });
      expect(p.items).toMatchObject({ straw: false, sandals: false, beanie: false, skates: false, miner: false, blockcrown: false });
      expect(p.done).toMatchObject({ s1: false, sboss: false, f1: false, fboss: false, h1: false, hboss: false });
      expect(p.crownSeen).toEqual(Object.fromEntries(DISTRICT_IDS.map((id) => [id, false])));
    });
  });

  it('backs up the 0.4.0 text once before writing format 5', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const a = new SaveStore(st, () => 5);
    const r = a.load('en');
    expect(r.migrated).toBe(true);
    expect(st.map.get(backupKeyFor(5))).toBe(real);
    expect(a.save(r.data)).toBe('saved');
    expect((JSON.parse(st.map.get(SAVE_KEY)!) as { fmt: number }).fmt).toBe(SAVE_FORMAT);
    const again = new SaveStore(st, () => 6).load('en');
    expect(again.migrated).toBeFalsy();
    expect(st.map.has(backupKeyFor(6))).toBe(false);
  });

  it('keeps blocks per district and the district played in, if it is open', () => {
    const p = newProfile(0, 0);
    p.done.boss = true;
    p.d = 1;
    p.placed.shore = [[10, 0, 60]];
    p.crownSeen.down = true;
    const r = validateSave({ fmt: 5, slots: [p, null, null] }, 'en');
    expect(r.issues).toEqual([]);
    expect(r.data.slots[0]).toEqual(p);
  });

  it('sends a player in a district that is not open back to Downtown, and says so', () => {
    const p = { ...newProfile(0, 0), d: 3 };
    const r = validateSave({ fmt: 5, slots: [p, null, null] }, 'en');
    expect(r.data.slots[0]!.d).toBe(0);
    expect(r.issues).toEqual(['slots.0.d']);
    expect(validateSave({ fmt: 5, slots: [{ ...p, d: 9 }, null, null] }, 'en').issues).toEqual(['slots.0.d']);
  });

  it('checks placed blocks district by district, and the node\'s place as a whole', () => {
    const r = validateSave({ fmt: 5, slots: [{ placed: { down: [[1, 0, 1]], shore: 'x', frost: [[1, 0, 1], [1, 0, 1]] } }, null, null] }, 'en');
    expect(r.data.slots[0]!.placed).toEqual({ ...Object.fromEntries(DISTRICT_IDS.map((id) => [id, []])), down: [[1, 0, 1]], frost: [[1, 0, 1]] });
    expect(r.issues).toEqual(['slots.0.placed.shore', 'slots.0.placed.frost']);
    expect(validateSave({ fmt: 5, slots: [{ placed: [] }, null, null] }, 'en').issues).toEqual(['slots.0.placed']);
    const n = validateSave({ fmt: 5, slots: [{ node: { height: 2, pending: 1, rejected: 0, d: 2, x: 99, y: 5, carry: true } }, null, null] }, 'en');
    // A place read only in part is no place: the node goes back home, still carried as saved.
    expect(n.data.slots[0]!.node).toEqual({ height: 2, pending: 1, rejected: 0, d: 0, x: 32, y: 21, carry: true });
    expect(n.issues).toEqual(['slots.0.node.x']);
  });

  it('every player has an id that tells them apart from a later player in the same slot (kept, made when missing, a bad one reported)', () => {
    const p = newProfile(0, 0);
    const r = validateSave({ fmt: 5, slots: [p, null, null] }, 'en');
    expect(r.data.slots[0]!.pid).toBe(p.pid);
    const { pid: _drop, ...noId } = p;
    const m = validateSave({ fmt: 5, slots: [noId, null, null] }, 'en');
    expect(m.data.slots[0]!.pid).toBeGreaterThanOrEqual(1);
    expect(m.issues).toEqual([]);
    expect(newProfile(0, 0).pid).not.toBe(newProfile(0, 0).pid);
    expect(validateSave({ fmt: 5, slots: [{ ...p, pid: 'x' }, null, null] }, 'en').issues).toEqual(['slots.0.pid']);
  });

  it('converts a real 0.5.0 save to format 6 without loss (a conversion, so a backup first): driving is off', () => {
    const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.5.0.json', import.meta.url)), 'utf8').trim();
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    const old = JSON.parse(real);
    const p = r.data.slots[0]!;
    expect(p.settings).toEqual({ ...old.slots[0].settings, drive: false, online: false, ...SETTINGS_09 });
    expect(p.placed).toMatchObject(old.slots[0].placed);
    expect(p.blocks).toBe(old.slots[0].blocks);
    expect(p.node).toEqual(old.slots[0].node);
  });

  it('converts a real 0.6.0 save to format 6 without loss, keeping a backup of the original text (0.7.0)', () => {
    const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.6.0.json', import.meta.url)), 'utf8').trim();
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    const old = JSON.parse(real);
    for (const [i, o] of old.slots.entries()) {
      const p = r.data.slots[i];
      if (!o) {
        expect(p).toBeNull();
        continue;
      }
      expect(p).toMatchObject({ ...o, items: expect.objectContaining(o.items), placed: expect.objectContaining(o.placed), crownSeen: expect.objectContaining(o.crownSeen) });
      // The new districts start empty and unseen.
      for (const id of DISTRICT_IDS.slice(4)) {
        expect(p!.placed[id]).toEqual([]);
        expect(p!.crownSeen[id]).toBe(false);
      }
    }
    // Through the store: the original text is backed up once, then format 6 is written.
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const store = new SaveStore(st);
    const loaded = store.load('en');
    expect(loaded.migrated).toBe(true);
    expect(loaded.backupKey).not.toBeNull();
    expect(st.map.get(loaded.backupKey!)).toBe(real);
  });

  describe('the node\'s saved spot (review 0.5.0, finding 1)', () => {
    const down = buildLayout(DOWNTOWN, null);
    const shore = buildLayout(districtAt(1), null);
    const find = (l: Layout, ok: (t: number, x: number, y: number) => boolean): { x: number; y: number } => {
      for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) if (ok(tileAt(l.map, x, y), x, y)) return { x, y };
      throw new Error('no such tile');
    };
    const free = (l: Layout) => (_t: number, x: number, y: number) => nodeTileFree(l, x, y) && !(x === NODE_HOME.x && y === NODE_HOME.y);
    const load = (node: object, done: object = {}) =>
      validateSave({ fmt: 5, slots: [{ done, node: { height: 4, pending: 1, rejected: 0, carry: false, ...node } }, null, null] }, 'en');
    const home = { height: 4, pending: 1, rejected: 0, d: 0, x: NODE_HOME.x, y: NODE_HOME.y, carry: false };

    it('home itself is a spot where the node can stand', () => {
      expect(nodeTileFree(down, NODE_HOME.x, NODE_HOME.y)).toBe(true);
    });
    it('keeps a free spot in an open district', () => {
      const at = find(shore, free(shore));
      const r = load({ d: 1, ...at }, { boss: true });
      expect(r.data.slots[0]!.node).toEqual({ ...home, d: 1, ...at });
      expect(r.issues).toEqual([]);
    });
    const cases: [string, () => { d: number; x: number; y: number }, object][] = [
      ['in a district not open yet', () => ({ d: 1, ...find(shore, free(shore)) }), {}],
      ['on water', () => ({ d: 1, ...find(shore, (t) => t === Tile.Water) }), { boss: true }],
      ['on a building', () => ({ d: 0, ...find(down, (t) => t === Tile.Building) }), {}],
      ['on a tree', () => ({ d: 0, ...find(down, (t) => t === Tile.Tree) }), {}],
      ['on a place\'s prop', () => ({ d: 0, ...down.props[0]! }), {}],
      ['on the spawn (kept clear)', () => ({ d: 0, ...down.spawn }), {}],
      ['on the ferry landing (kept clear)', () => ({ d: 0, ...DOWNTOWN.ferrySpawn }), {}],
      ['where a character stands', () => ({ d: 0, ...down.reserved[2]! }), {}],
    ];
    for (const [name, spot, done] of cases) {
      it(`sends a node ${name} home, and says so`, () => {
        const r = load(spot(), done);
        expect(r.data.slots[0]!.node).toEqual(home);
        expect(r.issues).toEqual(['slots.0.node.tile']);
      });
    }
  });

  it('records the crown pages per district; an old single flag is Downtown\'s', () => {
    const r = validateSave({ fmt: 4, slots: [{ crownSeen: true, done: { boss: true, sboss: true } }, null, null] }, 'en');
    expect(r.data.slots[0]!.crownSeen).toEqual({ ...Object.fromEntries(DISTRICT_IDS.map((id) => [id, false])), down: true, shore: true });
    expect(validateSave({ fmt: 5, slots: [{ crownSeen: { down: 1 } }, null, null] }, 'en').issues).toEqual(['slots.0.crownSeen.down']);
  });
});

describe('format 7: online play (0.8.0)', () => {
  const read = (name: string) => readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8').trim();

  it('converts a real 0.7.0 save (format 6) without loss, online play off and no key, keeping a backup first', () => {
    const real = read('save-0.7.0.json');
    const old = JSON.parse(real);
    expect(old.fmt).toBe(6);
    const r = parseSave(real, 'en');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.migrated).toBe(true);
    expect(r.issues).toEqual([]);
    expect(r.data.lang).toBe(old.lang);
    for (const [i, o] of old.slots.entries()) {
      const p = r.data.slots[i];
      if (!o) {
        expect(p).toBeNull();
        continue;
      }
      expect(p).toEqual({ ...o, settings: { ...o.settings, online: false, ...SETTINGS_09 }, sk: null, teamPay: { day: -1, n: 0 } });
    }
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const loaded = new SaveStore(st).load('en');
    expect(loaded.migrated).toBe(true);
    expect(loaded.backupKey).not.toBeNull();
    expect(st.map.get(loaded.backupKey!)).toBe(real);
  });

  it('converts a real 0.6.0 save (format 5) with online play off and no key, too', () => {
    const r = parseSave(read('save-0.6.0.json'), 'en');
    expect(r.kind === 'ok' && r.migrated && r.data.slots.every((p) => !p || (p.settings.online === false && p.sk === null))).toBe(true);
  });

  it('keeps a player\'s switch and key; each player has their own', () => {
    const s = defaultSave('en');
    s.slots[0] = newProfile(1, 0);
    s.slots[1] = newProfile(2, 1);
    s.slots[0].settings.online = true;
    s.slots[0].sk = 'b7e151628aed2a6abf7158809cf4f3c762e7160f38b4da56a784d9045190cfef';
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r.kind === 'ok' && r.data.slots[0]?.settings.online && r.data.slots[0].sk === s.slots[0].sk).toBe(true);
    expect(r.kind === 'ok' && r.data.slots[1]?.settings.online === false && r.data.slots[1].sk === null).toBe(true);
    expect(r.kind === 'ok' && r.issues).toEqual([]);
  });

  it.each([
    ['too short', 'abc'],
    ['capitals', 'B7E151628AED2A6ABF7158809CF4F3C762E7160F38B4DA56A784D9045190CFEF'],
    ['zero', '0'.repeat(64)],
    ['the curve order', 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141'],
    ['a number', 12345],
    ['free text', '<script>'],
  ])('drops a damaged key (%s) and says so; online play then makes a new one', (_name, sk) => {
    const s = defaultSave('en');
    s.slots[0] = newProfile(1, 0);
    const raw = JSON.parse(JSON.stringify(s));
    raw.slots[0].sk = sk;
    const r = parseSave(JSON.stringify(raw), 'en');
    expect(r.kind === 'ok' && r.data.slots[0]?.sk).toBeNull();
    expect(r.kind === 'ok' && r.issues).toEqual(['slots.0.sk']);
  });

  it('a switch that is not true or false is off, and listed', () => {
    const s = JSON.parse(JSON.stringify({ ...defaultSave('en'), slots: [newProfile(1, 0), null, null] }));
    s.slots[0].settings.online = 'yes';
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r.kind === 'ok' && r.data.slots[0]?.settings.online).toBe(false);
    expect(r.kind === 'ok' && r.issues).toEqual(['slots.0.settings.online']);
  });

  it('deleting a player deletes their key with them', async () => {
    const { deleteProfile } = await import('../../src/save/profiles');
    const s = defaultSave('en');
    s.slots[0] = newProfile(1, 0);
    s.slots[1] = newProfile(2, 1);
    s.slots[1].sk = 'b7e151628aed2a6abf7158809cf4f3c762e7160f38b4da56a784d9045190cfef';
    deleteProfile(s, 1);
    expect(JSON.stringify(s)).not.toContain('b7e151628aed');
  });
});

describe('L2: online play without a key', () => {
  it('is switched off on load and listed, so the player is never stuck on "Connecting..."', () => {
    const s = JSON.parse(JSON.stringify({ ...defaultSave('en'), slots: [newProfile(1, 0), null, null] }));
    s.slots[0].settings.online = true;
    s.slots[0].sk = null;
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r.kind === 'ok' && r.data.slots[0]?.settings.online).toBe(false);
    expect(r.kind === 'ok' && r.issues).toEqual(['slots.0.settings.online']);
    s.slots[0].sk = 'ab';
    const r2 = parseSave(JSON.stringify(s), 'en');
    expect(r2.kind === 'ok' && r2.data.slots[0]?.settings.online).toBe(false);
    expect(r2.kind === 'ok' && r2.issues).toEqual(['slots.0.sk', 'slots.0.settings.online']);
  });
});

describe('0.9.0: the accessibility settings', () => {
  it('a real 0.8.0 save (format 7) is read as it is, not converted (no backup needed), with the new settings at their defaults', () => {
    const real = readFileSync(fileURLToPath(new URL('../fixtures/save-0.8.0.json', import.meta.url)), 'utf8').trim();
    const old = JSON.parse(real);
    expect(old.fmt).toBe(7);
    const r = parseSave(real, 'en');
    expect(r.kind === 'ok' && r.migrated).toBe(false);
    expect(r.kind === 'ok' && r.issues).toEqual([]);
    const p = r.kind === 'ok' ? r.data.slots[0]! : null;
    expect(p).toEqual({ ...old.slots[0], settings: { ...old.slots[0].settings, ...SETTINGS_09 } });
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const loaded = new SaveStore(st).load('en');
    expect(loaded.migrated ?? false).toBe(false);
    expect(loaded.backupKey).toBeNull();
  });

  it('keeps every new setting, and resets only a bad one (listed)', () => {
    const s = defaultSave('en');
    s.slots[0] = newProfile(1, 0);
    Object.assign(s.slots[0].settings, { calmBattles: true, calmWorld: true, textSize: 2, contrast: true, captions: true, volume: 1, oneHand: true, seatLift: 60, lowDetail: true, hands: true });
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r.kind === 'ok' && r.data.slots[0]?.settings).toEqual(s.slots[0].settings);
    const raw = JSON.parse(JSON.stringify(s));
    raw.slots[0].settings.textSize = 3;
    raw.slots[0].settings.seatLift = 50;
    const r2 = parseSave(JSON.stringify(raw), 'en');
    expect(r2.kind === 'ok' && r2.data.slots[0]?.settings.textSize).toBe(0);
    expect(r2.kind === 'ok' && r2.data.slots[0]?.settings.seatLift).toBe(45);
    expect(r2.kind === 'ok' && r2.issues).toEqual(['slots.0.settings.textSize', 'slots.0.settings.seatLift']);
  });
});
