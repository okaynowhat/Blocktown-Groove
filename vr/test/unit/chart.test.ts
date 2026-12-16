import { describe, expect, it } from 'vitest';
import { ADJ_EASE, BEAT, adjSpeed, easeSpeed, generateChart } from '../../src/game/chart';
import { SIDEWAYS_SAM } from '../../src/game/rivals';
import { hasPlay, loadOriginal } from './parity';

describe('chart generator', () => {
  const chart = generateChart(SIDEWAYS_SAM);

  it('is deterministic for the same rival', () => {
    expect(generateChart(SIDEWAYS_SAM)).toEqual(chart);
  });

  it('differs when the name length differs', () => {
    expect(generateChart({ ...SIDEWAYS_SAM, name: 'Sam' })).not.toEqual(chart);
  });

  it('puts notes on half beats inside the song, in order, in lanes 0 to 3', () => {
    expect(chart.length).toBeGreaterThan(10);
    let prev = -1;
    for (const n of chart) {
      const k = (n.t * 2) / BEAT;
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-9);
      expect(k).toBeGreaterThanOrEqual(10);
      expect(k).toBeLessThan(10 + SIDEWAYS_SAM.len * 2);
      expect(n.t).toBeGreaterThan(prev);
      expect([0, 1, 2, 3]).toContain(n.lane);
      prev = n.t;
    }
  });

  it('makes more notes when the density is higher', () => {
    const dense = generateChart({ ...SIDEWAYS_SAM, dens: 0.9 });
    expect(dense.length).toBeGreaterThan(chart.length);
  });

  it('makes no notes for zero length', () => {
    expect(generateChart({ ...SIDEWAYS_SAM, len: 0 })).toEqual([]);
  });

  it.runIf(hasPlay)('matches the 2D genNotes note for note', () => {
    const original = loadOriginal().genNotes({ name: SIDEWAYS_SAM.name, dens: SIDEWAYS_SAM.dens, len: SIDEWAYS_SAM.len });
    expect(chart.map((n) => [n.t, n.lane])).toEqual(original.map((n) => [n.t, n.lane]));
  });
});

describe('Lightning Hills speed-up, eased (review 0.5.0, finding 8)', () => {
  it('the target is the 2D one: 1 + min(combo, 30) / 50', () => {
    expect(adjSpeed(0)).toBe(1);
    expect(adjSpeed(10)).toBeCloseTo(1.2);
    expect(adjSpeed(30)).toBeCloseTo(1.6);
    expect(adjSpeed(99)).toBeCloseTo(1.6);
  });

  it('a miss after a long combo slows the arrows over about 0.3 s, never in one jump', () => {
    const frame = 1 / 72;
    let shown = adjSpeed(30);
    let biggest = 0;
    for (let k = 0; k < 108; k++) {
      const next = easeSpeed(shown, adjSpeed(0), frame);
      biggest = Math.max(biggest, Math.abs(next - shown) / shown);
      shown = next;
    }
    // At most about 2.5 % of the speed per frame (the 2D jump is 37 %), and settled within a second and a half.
    expect(biggest).toBeLessThan(0.03);
    expect(Math.abs(shown - 1)).toBeLessThan(0.01);
    expect(easeSpeed(1.6, 1, ADJ_EASE)).toBeCloseTo(1 + 0.6 / Math.E);
  });
});
