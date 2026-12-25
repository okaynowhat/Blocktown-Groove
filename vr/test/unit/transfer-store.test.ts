import { describe, expect, it } from 'vitest';
import { SAVE_KEY, defaultSave, newProfile } from '../../src/save/schema';
import { SaveStore, type KeyValueStorage } from '../../src/save/store';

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

describe('Saving an imported player', () => {
  it('only adds a travel copy after storage accepts it and keeps the selected player', () => {
    const st = new MemStorage();
    const store = new SaveStore(st);
    const data = withPlayer();
    const copy = newProfile(2);
    store.load('en');
    expect(store.save(data)).toBe('saved');
    const original = st.getItem(SAVE_KEY);
    expect(store.addCopy(data, 0, copy)).toBe(false);
    st.failReads = true;
    expect(store.addCopy(data, 1, copy)).toBe(false);
    st.failReads = false;
    st.failWrites = true;
    expect(store.addCopy(data, 1, copy)).toBe(false);
    expect(st.getItem(SAVE_KEY)).toBe(original);
    expect(data.slots[1]).toBeNull();
    st.failWrites = false;
    expect(store.addCopy(data, 1, copy)).toBe(true);
    expect(data.cur).toBe(0);
    expect(data.slots[1]).toBe(copy);
    expect(new SaveStore(st).load('en').data).toEqual(data);
  });

  it('refuses a stale travel preview when another tab fills that slot', () => {
    const st = new MemStorage();
    const a = new SaveStore(st);
    const b = new SaveStore(st);
    const data = withPlayer();
    a.load('en');
    a.save(data);
    const stale = b.load('en').data;
    expect(a.addCopy(data, 1, newProfile(2))).toBe(true);
    expect(b.addCopy(stale, 1, newProfile(3))).toBe(false);
    expect(stale.slots[1]).toBeNull();
    expect(b.blocked).toBe('otherTab');
    expect(new SaveStore(st).load('en').data).toEqual(data);
  });
});
