import { describe, expect, it } from 'vitest';
import { BEAT, generateChart } from '../../src/game/chart';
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
