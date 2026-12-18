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

/** What a press hit: the judgement and the note (null when nothing was in reach). One object, reused. */
export interface Hit {
  j: Judgement;
  note: NoteState | null;
}
const hit: Hit = { j: 'empty', note: null };

/** Scores one note as hit, perfect or good. */
function credit(b: BattleScore, n: NoteState, perfect: boolean): void {
  n.state = 1;
  b.combo++;
  b.hits++;
  b.bestCombo = Math.max(b.bestCombo, b.combo);
  b.meter = Math.min(1, b.meter + (perfect ? 0.045 : 0.032));
  b.score += (perfect ? 100 : 60) + comboBonus(b.combo);
  if (perfect) b.perfects++;
}

/** A pad was hit at battle time t: the judgement and the note it hit (the same object every call). */
export function pressLaneHit(b: BattleScore, lane: Lane, t: number): Readonly<Hit> {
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
  hit.note = best;
  if (!best) {
    b.meter = Math.max(0, b.meter - 0.008);
    hit.j = 'empty';
    return hit;
  }
  const perfect = bestD < PERFECT_WINDOW;
  credit(b, best, perfect);
  advanceCursor(b);
  hit.j = perfect ? 'perfect' : 'good';
  return hit;
}

/** A pad was hit at battle time t. Returns the judgement and updates the score. */
export function pressLane(b: BattleScore, lane: Lane, t: number): Judgement {
  return pressLaneHit(b, lane, t).j;
}

/** After one touch credits both halves of a double arrow, a touch on the other half's pad within this long (seconds) costs nothing. */
export const PAIR_GRACE = 0.25;

/** The other half of the last double arrow credited by one touch: its lane and the battle time (one per battle). */
export interface PairGrace {
  lane: number;
  t: number;
}

/**
 * One-handed play (0.9.0): a double arrow (two notes at the same moment) is hit by touching either
 * of its two pads, since one hand cannot touch two pads at once. Judged as pressLane, and the other
 * note of the very pair that was hit (never another note, and never one already missed) takes the
 * same judgement. With `grace`, a touch on that other half's pad soon after (a second controller, or
 * the hand passing over it) is not judged an empty press (review N8).
 */
export function pressPair(b: BattleScore, lane: Lane, t: number, grace?: PairGrace): Judgement {
  const inGrace = !!grace && grace.lane === lane && t - grace.t >= 0 && t - grace.t < PAIR_GRACE;
  const meter = b.meter;
  const h = pressLaneHit(b, lane, t);
  const note = h.note;
  const j = h.j;
  if (!note) {
    if (inGrace) b.meter = meter;
    return j;
  }
  if (j !== 'perfect' && j !== 'good') return j;
  for (let i = 0; i < b.notes.length; i++) {
    const n = b.notes[i]!;
    if (n.t > note.t + 1e-6) break;
    if (n !== note && n.state === 0 && n.lane !== lane && Math.abs(n.t - note.t) < 1e-6) {
      credit(b, n, j === 'perfect');
      if (grace) {
        grace.lane = n.lane;
        grace.t = t;
      }
    }
  }
  advanceCursor(b);
  return j;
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
