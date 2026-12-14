import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/game/chart';
import {
  HIT_WINDOW, MISS_AFTER, PERFECT_WINDOW, battleEndTime, gradeOf, isWin, maxScore, newBattleScore, pressLane, sweepMisses,
} from '../../src/game/judge';

const chart: Note[] = [
  { t: 1, lane: 0 },
  { t: 1.5, lane: 1 },
  { t: 2, lane: 0 },
  { t: 2.5, lane: 3 },
];

describe('timing windows', () => {
  it('gives perfect inside the perfect window and good outside it', () => {
    const b = newBattleScore(chart, 1);
    expect(pressLane(b, 0, 1 + PERFECT_WINDOW - 0.001)).toBe('perfect');
    expect(pressLane(b, 1, 1.5 - (PERFECT_WINDOW + 0.001))).toBe('good');
  });

  it('treats exactly the perfect window edge as good (strict, like the 2D game)', () => {
    const b = newBattleScore([{ t: 1, lane: 0 }], 1);
    expect(pressLane(b, 0, 1 + PERFECT_WINDOW)).toBe('good');
  });

  it('ignores presses outside the hit window, and costs a little groove', () => {
    const b = newBattleScore(chart, 1);
    expect(pressLane(b, 0, 1 - HIT_WINDOW - 0.01)).toBe('empty');
    expect(b.meter).toBeCloseTo(0.492);
    expect(b.notes[0]!.state).toBe(0);
  });

  it('only hits a note in the pressed lane', () => {
    const b = newBattleScore(chart, 1);
    expect(pressLane(b, 2, 1)).toBe('empty');
    expect(pressLane(b, 0, 1)).toBe('perfect');
  });

  it('cannot hit the same note twice', () => {
    const b = newBattleScore([{ t: 1, lane: 0 }], 1);
    expect(pressLane(b, 0, 1)).toBe('perfect');
    expect(pressLane(b, 0, 1.01)).toBe('empty');
  });

  it('picks the closest note when two in a lane are in range', () => {
    const b = newBattleScore([{ t: 1, lane: 0 }, { t: 1.15, lane: 0 }], 1);
    pressLane(b, 0, 1.12);
    expect(b.notes[0]!.state).toBe(0);
    expect(b.notes[1]!.state).toBe(1);
  });
});

describe('score, combo and meter', () => {
  it('adds the combo bonus capped at 20', () => {
    const many: Note[] = Array.from({ length: 25 }, (_, i) => ({ t: i, lane: 0 }));
    const b = newBattleScore(many, 1);
    many.forEach((n) => pressLane(b, 0, n.t));
    expect(b.score).toBe(maxScore(25));
    expect(b.bestCombo).toBe(25);
    expect(gradeOf(b.score, 25)).toBe('S');
  });

  it('misses notes that went past and resets the combo', () => {
    const b = newBattleScore(chart, 1.5);
    pressLane(b, 0, 1);
    expect(sweepMisses(b, 1.5 + MISS_AFTER - 0.01)).toBe(0);
    expect(sweepMisses(b, 1.5 + MISS_AFTER + 0.01)).toBe(1);
    expect(b.combo).toBe(0);
    expect(b.meter).toBeCloseTo(0.5 + 0.045 - 0.045);
    expect(b.misses).toBe(1);
  });

  it('keeps the meter between 0 and 1', () => {
    const b = newBattleScore(chart, 10);
    sweepMisses(b, 100);
    expect(b.meter).toBe(0);
    expect(isWin(b)).toBe(false);
    const g = newBattleScore(Array.from({ length: 30 }, (_, i) => ({ t: i, lane: 0 as const })), 1);
    for (let i = 0; i < 30; i++) pressLane(g, 0, i);
    expect(g.meter).toBe(1);
    expect(isWin(g)).toBe(true);
  });

  it('wins with a half-full meter, as the 2D story mode does', () => {
    const b = newBattleScore([], 1);
    expect(isWin(b)).toBe(true);
  });

  it('ends 1.3 seconds after the last note', () => {
    expect(battleEndTime(chart)).toBeCloseTo(3.8);
    expect(battleEndTime([])).toBeCloseTo(1.3);
  });
});

describe('grades', () => {
  const n = 20;
  const m = maxScore(n);
  it.each([
    [m, 'S'], [Math.ceil(m * 0.92), 'S'], [Math.floor(m * 0.92) - 1, 'A'], [Math.ceil(m * 0.78), 'A'],
    [Math.ceil(m * 0.6), 'B'], [Math.floor(m * 0.6) - 1, 'C'], [0, 'C'],
  ])('score %i gives %s', (score, grade) => {
    expect(gradeOf(score, n)).toBe(grade);
  });

  it('handles an empty chart', () => {
    expect(maxScore(0)).toBe(0);
    expect(gradeOf(0, 0)).toBe('C');
  });
});
