import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COIN_CAP, SAVE_FORMAT, SAVE_KEY, START_BLOCKS, defaultSave, newProfile, parseSave, validateSave } from '../../src/save/schema';
import { SaveStore, backupKeyFor, type KeyValueStorage } from '../../src/save/store';
import { newPlaceState } from '../../src/game/places';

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
    ['{"fmt":5}', 'newer'],
  ])('refuses %s as %s', (text, reason) => {
    expect(parseSave(text, 'en')).toEqual({ kind: 'unreadable', reason });
  });

  it('round-trips a full save with three players', () => {
    const s = withPlayer('et');
    const p = s.slots[0]!;
    p.coins = 40;
    p.placed = [[1, 0, 2], [1, 1, 2]];
    p.items.cap = true;
    p.settings.move = 'smooth';
    s.slots[2] = newProfile(5, 2);
    s.cur = 2;
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r).toEqual({ kind: 'ok', data: s, issues: [], migrated: false });
  });

  it('fills missing fields with defaults without calling them damaged', () => {
    const r = parseSave('{"fmt":4}', 'et');
    expect(r).toEqual({ kind: 'ok', data: defaultSave('et'), issues: [], migrated: false });
    const p = parseSave('{"fmt":4,"slots":[{},null,null]}', 'et');
    expect(p.kind === 'ok' && p.data.slots[0]).toEqual(newProfile());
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
    expect(p.settings).toEqual({ posture: 'seated', move: 'teleport', turn: 30, vignette: true, hand: 'left' });
    expect(p.items.cap).toBe(false);
    expect(p.done.r1).toBe(true);
    expect(p.best.r1).toBe(0);
    expect(p.node).toEqual({ height: 3, pending: 0, rejected: 0 });
    expect(issues.sort()).toEqual([
      'cur', 'lang', 'slots.0.best', 'slots.0.blocks', 'slots.0.coins', 'slots.0.items.cap', 'slots.0.node.pending', 'slots.0.node.rejected', 'slots.0.settings.turn', 'slots.0.settings.vignette',
    ]);
  });

  it('drops bad, out-of-range and duplicate placed blocks but keeps good ones', () => {
    const { data, issues } = one({ placed: [[1, 0, 1], [1, 0, 1], [-1, 0, 0], [0, 99, 0], [0, 0], 'x', [0.5, 0, 0], [119, 7, 87]] });
    expect(data.slots[0]!.placed).toEqual([[1, 0, 1], [119, 7, 87]]);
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
    expect(p.settings).toEqual(old.settings);
    expect(p.coins).toBe(old.coins);
    expect(p.blocks).toBe(old.blocks);
    expect(p.placed).toEqual(old.placed);
    expect(p.node).toEqual(old.node);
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
    const newer = '{"fmt":7,"coins":3}';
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
    expect(validateSave(noField({ done }), 'en').data.slots[0]!.crownSeen).toBe(true);
    expect(validateSave(noField({}), 'en').data.slots[0]!.crownSeen).toBe(false);
    expect(validateSave(raw({ done, crownSeen: false }), 'en').data.slots[0]!.crownSeen).toBe(false);
    expect(newProfile().crownSeen).toBe(false);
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
      const { fun, acad, owned, wear, ...rest } = p;
      const { owned: oldOwned, wear: oldWear, ...oldRest } = s as { owned: Record<string, boolean>; wear: Record<string, boolean> };
      expect(rest).toEqual(oldRest);
      expect(wear).toEqual({ ...oldWear, hoodie: true, gown: true, medal: true, sash: true, laurel: true, starcape: true });
      expect(owned).toEqual({ ...oldOwned, hoodie: false, gown: false, medal: false, sash: false, laurel: false, starcape: false });
      expect(fun).toEqual(newPlaceState());
      expect(acad).toEqual([0, 0, 0, 0, 0, 0]);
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
    expect(r.data.fmt).toBe(4);
    expect(r.data.lang).toBe(old.lang);
    expect(r.data.cur).toBe(old.cur);
    expect(r.data.chest).toEqual(old.chest ?? null);
    old.slots.forEach((s, i) => {
      if (!s) {
        expect(r.data.slots[i]).toBeNull();
        return;
      }
      const { acad, owned, wear, ...rest } = r.data.slots[i]!;
      const { owned: oldOwned, wear: oldWear, ...oldRest } = s as { owned: Record<string, boolean>; wear: Record<string, boolean> };
      expect(rest).toEqual(oldRest);
      expect(owned).toEqual({ ...oldOwned, ...ACAD_OFF });
      expect(wear).toEqual({ ...oldWear, ...ACAD_ON });
      expect(acad).toEqual([0, 0, 0, 0, 0, 0]);
    });
  });

  it('backs up the 0.3.0 text once before writing format 4', () => {
    const st = new MemStorage();
    st.map.set(SAVE_KEY, real);
    const a = new SaveStore(st, () => 5);
    const r = a.load('en');
    expect(r.migrated).toBe(true);
    expect(st.map.get(backupKeyFor(5))).toBe(real);
    expect(a.save(r.data)).toBe('saved');
    expect((JSON.parse(st.map.get(SAVE_KEY)!) as { fmt: number }).fmt).toBe(4);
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
    const r = validateSave({ fmt: 4, slots: [p, null, null] }, 'en');
    const q = r.data.slots[0]!;
    expect([q.owned.hoodie, q.owned.gown, q.owned.medal, q.owned.sash, q.owned.laurel]).toEqual([true, false, true, true, false]);
    expect(q.coins).toBe(p.coins);
    expect(r.issues).toEqual([]);
  });
});
