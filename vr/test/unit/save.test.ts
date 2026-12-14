import { describe, expect, it } from 'vitest';
import { SAVE_KEY, START_BLOCKS, defaultSave, parseSave, validateSave } from '../../src/save/schema';
import { SaveStore, backupKeyFor, type KeyValueStorage } from '../../src/save/store';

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
}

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
    ['{"fmt":2}', 'newer'],
  ])('refuses %s as %s', (text, reason) => {
    expect(parseSave(text, 'en')).toEqual({ kind: 'unreadable', reason });
  });

  it('round-trips a full save', () => {
    const s = defaultSave('et');
    s.coins = 40;
    s.placed = [[1, 0, 2], [1, 1, 2]];
    s.items.neonCap = true;
    s.settings.move = 'smooth';
    const r = parseSave(JSON.stringify(s), 'en');
    expect(r).toEqual({ kind: 'ok', data: s, issues: [] });
  });

  it('fills missing fields with defaults without calling them damaged', () => {
    const r = parseSave('{"fmt":1}', 'et');
    expect(r).toEqual({ kind: 'ok', data: defaultSave('et'), issues: [] });
  });
});

describe('validateSave field checks', () => {
  it('resets only the fields with the wrong type', () => {
    const { data, issues } = validateSave({
      fmt: 1, lang: 'fr', coins: -3, blocks: 2.5, settings: { posture: 'seated', turn: 90, vignette: 'yes', hand: 'left' },
      items: { neonCap: 1 }, wins: { r1: 2 }, best: 'lots', node: { height: 3, pending: 99, rejected: null },
    }, 'en');
    expect(data.lang).toBe('en');
    expect(data.coins).toBe(0);
    expect(data.blocks).toBe(START_BLOCKS);
    expect(data.settings).toEqual({ posture: 'seated', move: 'teleport', turn: 30, vignette: true, hand: 'left' });
    expect(data.items.neonCap).toBe(false);
    expect(data.wins.r1).toBe(2);
    expect(data.best.r1).toBe(0);
    expect(data.node).toEqual({ height: 3, pending: 0, rejected: 0 });
    expect(issues.sort()).toEqual([
      'best', 'blocks', 'coins', 'items.neonCap', 'lang', 'node.pending', 'node.rejected', 'settings.turn', 'settings.vignette',
    ]);
  });

  it('drops bad, out-of-range and duplicate placed blocks but keeps good ones', () => {
    const { data, issues } = validateSave({
      fmt: 1, placed: [[1, 0, 1], [1, 0, 1], [-1, 0, 0], [0, 99, 0], [0, 0], 'x', [0.5, 0, 0], [119, 7, 87]],
    }, 'en');
    expect(data.placed).toEqual([[1, 0, 1], [119, 7, 87]]);
    expect(issues).toEqual(['placed']);
  });

  it('rejects objects where arrays are expected and the other way round', () => {
    expect(validateSave({ fmt: 1, placed: {} }, 'en').issues).toEqual(['placed']);
    expect(validateSave({ fmt: 1, settings: [] }, 'en').issues).toEqual(['settings']);
    expect(validateSave({ fmt: 1, node: [] }, 'en').issues).toEqual(['node']);
  });

  it('rejects huge or non-finite numbers', () => {
    const { data, issues } = validateSave({ fmt: 1, coins: 1e12, blocks: Infinity }, 'en');
    expect(data.coins).toBe(0);
    expect(issues).toContain('coins');
    expect(issues).toContain('blocks');
  });
});

describe('SaveStore', () => {
  it('starts fresh and saves when storage is empty', () => {
    const st = new MemStorage();
    const store = new SaveStore(st);
    const r = store.load('et');
    expect(r.data).toEqual(defaultSave('et'));
    expect(store.save(r.data)).toBe('saved');
    expect(JSON.parse(st.map.get(SAVE_KEY)!).fmt).toBe(1);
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
    dA.coins = 20;
    expect(a.save(dA)).toBe('saved');
    expect(b.changedElsewhere()).toBe(true);
    expect(b.save(dB)).toBe('conflict');
    expect(b.blocked).toBe('otherTab');
    expect(JSON.parse(st.map.get(SAVE_KEY)!).coins).toBe(20);
    // Tab A keeps saving: its own writes are what it last saw.
    dA.coins = 40;
    expect(a.save(dA)).toBe('saved');
  });

  it('can take over the newer save and then keep saving', () => {
    const st = new MemStorage();
    const a = new SaveStore(st);
    const b = new SaveStore(st);
    const dA = a.load('en').data;
    b.load('en');
    dA.coins = 30;
    a.save(dA);
    const r = b.reload('en');
    expect(r.data.coins).toBe(30);
    expect(b.changedElsewhere()).toBe(false);
    r.data.coins = 31;
    expect(b.save(r.data)).toBe('saved');
  });
});
