import type { Lane, Note } from './chart';

/** Timing windows in seconds, as in the 2D game. */
export const PERFECT_WINDOW = 0.08;
export const HIT_WINDOW = 0.18;
export const MISS_AFTER = 0.25;
/** The battle ends this long after the last note. */
export const END_PAD = 1.3;

export type Judgement = 'perfect' | 'good' | 'miss' | 'empty';
export type Grade = 'C' | 'B' | 'A' | 'S';

export interface NoteState extends Note {
  /** 0 waiting, 1 hit, 2 missed. */
  state: 0 | 1 | 2;
}

export interface BattleScore {
  notes: NoteState[];
  score: number;
  combo: number;
  bestCombo: number;
  perfects: number;
  hits: number;
  misses: number;
  /** The groove meter: the player wins if it is at least half full at the end. */
  meter: number;
  diff: number;
  /** Index of the first note that is still waiting, so scans stay short. */
  cursor: number;
}

export function newBattleScore(chart: readonly Note[], diff: number): BattleScore {
  return {
    notes: chart.map((n) => ({ t: n.t, lane: n.lane, state: 0 })),
    score: 0, combo: 0, bestCombo: 0, perfects: 0, hits: 0, misses: 0, meter: 0.5, diff, cursor: 0,
  };
}

export function comboBonus(combo: number): number {
  return Math.min(combo, 20) * 2;
}

/** A pad was hit at battle time t. Returns the judgement and updates the score. */
export function pressLane(b: BattleScore, lane: Lane, t: number): Judgement {
  let best: NoteState | null = null;
  let bestD = HIT_WINDOW;
  for (let i = b.cursor; i < b.notes.length; i++) {
    const n = b.notes[i]!;
    if (n.t > t + HIT_WINDOW) break;
    if (n.state !== 0 || n.lane !== lane) continue;
    const d = Math.abs(n.t - t);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  if (!best) {
    b.meter = Math.max(0, b.meter - 0.008);
    return 'empty';
  }
  const perfect = bestD < PERFECT_WINDOW;
  best.state = 1;
  b.combo++;
  b.hits++;
  b.bestCombo = Math.max(b.bestCombo, b.combo);
  b.meter = Math.min(1, b.meter + (perfect ? 0.045 : 0.032));
  b.score += (perfect ? 100 : 60) + comboBonus(b.combo);
  if (perfect) b.perfects++;
  advanceCursor(b);
  return perfect ? 'perfect' : 'good';
}

/** Marks notes that have gone past as missed. Returns how many were missed now. */
export function sweepMisses(b: BattleScore, t: number): number {
  let missed = 0;
  for (let i = b.cursor; i < b.notes.length; i++) {
    const n = b.notes[i]!;
    if (n.t > t) break;
    if (n.state === 0 && t > n.t + MISS_AFTER) {
      n.state = 2;
      b.combo = 0;
      b.misses++;
      b.meter = Math.max(0, b.meter - 0.03 * b.diff);
      missed++;
    }
  }
  advanceCursor(b);
  return missed;
}

function advanceCursor(b: BattleScore): void {
  while (b.cursor < b.notes.length && b.notes[b.cursor]!.state !== 0) b.cursor++;
}

export function battleEndTime(chart: readonly Note[]): number {
  const last = chart[chart.length - 1];
  return (last ? last.t : 0) + END_PAD;
}

/** Highest possible score: every note perfect, combo never broken. */
export function maxScore(noteCount: number): number {
  let m = 0;
  for (let i = 1; i <= noteCount; i++) m += 100 + comboBonus(i);
  return m;
}

export function gradeOf(score: number, noteCount: number): Grade {
  const max = maxScore(noteCount);
  const r = max > 0 ? score / max : 0;
  if (r >= 0.92) return 'S';
  if (r >= 0.78) return 'A';
  if (r >= 0.6) return 'B';
  return 'C';
}

export function isWin(b: BattleScore): boolean {
  return b.meter >= 0.5;
}
