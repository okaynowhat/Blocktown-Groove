import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/rng';
import { BAD_REWARD, GOOD_REWARD, MAX_PENDING, addPending, blockFacts, decide, flawAfterChange, rollFlaw, type NodeState } from '../../src/game/node';

const fresh = (over: Partial<NodeState> = {}): NodeState => ({ height: 0, pending: 1, rejected: 0, d: 0, x: 32, y: 21, carry: false, ...over });

describe('node block facts', () => {
  it('shows an honest block truthfully', () => {
    expect(blockFacts(fresh({ height: 4 }), 0)).toEqual({ number: 5, reward: GOOD_REWARD, linksTo: 4, signed: true });
  });

  it('shows each kind of flaw', () => {
    expect(blockFacts(fresh({ height: 4 }), 1).reward).toBe(BAD_REWARD);
    expect(blockFacts(fresh({ height: 4 }), 2).linksTo).toBe(1);
    expect(blockFacts(fresh({ height: 1 }), 2).linksTo).toBe(6);
    expect(blockFacts(fresh({ height: 4 }), 3).signed).toBe(false);
  });

  it('never shows the right link for a wrong-link block', () => {
    for (let h = 0; h < 50; h++) expect(blockFacts(fresh({ height: h }), 2).linksTo).not.toBe(h);
  });
});

describe('node decisions', () => {
  it('accepts an honest block: the chain grows and nothing is paid', () => {
    const n = fresh();
    expect(decide(n, 0, true)).toBe('accepted');
    expect(n).toMatchObject({ height: 1, pending: 0, rejected: 0 });
  });

  it('rejects a broken block without growing the chain', () => {
    for (const f of [1, 2, 3] as const) {
      const n = fresh();
      expect(decide(n, f, false)).toBe('rejected');
      expect(n).toMatchObject({ height: 0, pending: 0, rejected: 1 });
    }
  });

  it('lets the player retry after a wrong call, changing nothing', () => {
    const n = fresh();
    expect(decide(n, 2, true)).toBe('wrongAccept');
    expect(decide(n, 0, false)).toBe('wrongReject');
    expect(n).toEqual(fresh());
  });

  it('does nothing when no block is waiting', () => {
    const n = fresh({ pending: 0 });
    expect(decide(n, 0, true)).toBe('nothing');
    expect(n.height).toBe(0);
  });

  it('caps the waiting blocks', () => {
    const n = fresh({ pending: MAX_PENDING - 1 });
    addPending(n, 5);
    expect(n.pending).toBe(MAX_PENDING);
  });
});

describe('flaw roll', () => {
  it('breaks a rule about one time in three, spread over all three rules', () => {
    const rng = makeRng(99);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 6000; i++) counts[rollFlaw(rng)]!++;
    const bad = (counts[1]! + counts[2]! + counts[3]!) / 6000;
    expect(bad).toBeGreaterThan(0.3);
    expect(bad).toBeLessThan(0.38);
    for (const c of counts.slice(1)) expect(c).toBeGreaterThan(500);
  });

  it('is repeatable with the same seed', () => {
    const a = makeRng(5);
    const b = makeRng(5);
    for (let i = 0; i < 20; i++) expect(rollFlaw(a)).toBe(rollFlaw(b));
  });
});

describe('the block on show after progress changes (review 6)', () => {
  const rng = () => 0.1;
  it('keeps the block being looked at', () => {
    expect(flawAfterChange(3, 2, true, rng)).toBe(2);
  });
  it('draws the new block at once when the panel is open with none on it', () => {
    expect(flawAfterChange(1, null, true, rng)).not.toBeNull();
  });
  it('waits until the panel opens otherwise, and has none with nothing waiting', () => {
    expect(flawAfterChange(1, null, false, rng)).toBeNull();
    expect(flawAfterChange(0, 1, true, rng)).toBeNull();
  });
});
