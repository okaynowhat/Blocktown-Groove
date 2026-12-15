/**
 * Block Academy, as pure rules (play.html lines 1647 to 1721): six courses of seven lessons, the
 * lesson steps of the 2D lesNext() and its eight mini-games, the rewards (15 coins the first time a
 * lesson is passed, a piece of clothing when a course is finished) and the unlock order. The
 * lessons' texts are in src/i18n/academyStrings.ts, copied from the 2D game.
 * test/unit/academy.test.ts replays scripted sessions through the 2D code and these rules.
 */
import type { Rng } from '../core/rng';
import { ACADEMY_PIECES, type AcademyPieceId } from './items';

export type MiniKind = 'mine' | 'fee' | 'ln' | 'diff' | 'hash' | 'dice' | 'halv' | 'scam';

export interface LessonSpec {
  /** The right answer (0, 1 or 2). */
  r: number;
  mini: MiniKind | null;
}

export interface CourseSpec {
  /** Prefix of the course's string keys (a1t, a1s1 and so on). */
  p: 'a' | 'b' | 'c' | 'f' | 'j' | 'y';
  L: readonly LessonSpec[];
}

const L = (r: number, mini: MiniKind | null = null): LessonSpec => ({ r, mini });

/** The six courses (COURSES, play.html line 1648). */
export const COURSES: readonly CourseSpec[] = [
  { p: 'a', L: [L(0), L(1), L(2), L(0, 'mine'), L(1), L(1), L(2)] },
  { p: 'b', L: [L(1), L(0, 'fee'), L(1), L(2), L(2), L(0, 'ln'), L(1)] },
  { p: 'c', L: [L(2), L(0, 'diff'), L(2), L(1), L(0), L(0), L(1)] },
  { p: 'f', L: [L(0, 'hash'), L(1), L(2), L(1), L(0), L(0), L(2)] },
  { p: 'j', L: [L(0), L(1, 'dice'), L(2), L(0), L(0), L(1), L(2)] },
  { p: 'y', L: [L(1, 'halv'), L(0), L(2), L(1), L(0, 'scam'), L(2), L(1)] },
];
export const LESSONS_PER_COURSE = 7;
export const ALL_LESSONS = 42;
const ALL_DONE = (1 << LESSONS_PER_COURSE) - 1;

/** The scam check's four messages: 1 for a trick, 0 for an honest one (SCAMS, line 1654). */
export const SCAMS: readonly number[] = [1, 1, 0, 1];
/** The fingerprint lesson's words (HWORDS, line 1655). */
export const HWORDS: readonly string[] = ['BLOCK', 'BLOCK!', 'CLOCK', 'block'];
/**
 * Their fingerprints as the 2D fpOf() shows them (line 1656): the first 16 hex digits of each
 * word's SHA-256. Computed once; academy.test.ts checks them with node:crypto.
 */
export const HASH_FP: readonly string[] = ['38a42c0b64accd68', '687ee263f4544fe8', '07b17456168777a2', '496aca80e4d8f29f'];

/** Coins for passing a lesson the first time (lesNext, line 1710). */
export const LESSON_COINS = 15;
/** The piece each finished course gives (line 1711), and its title (line 1736). */
export const COURSE_PIECES = ACADEMY_PIECES;
export type AcademyPiece = AcademyPieceId;
export const COURSE_TITLES = ['scholar', 'master', 'captain', 'legend', 'guardian', 'grandmaster'] as const;

// ---------- progress: one bit per lesson, one number per course ----------

export function lessonDone(done: readonly number[], c: number, i: number): boolean {
  return (((done[c] ?? 0) >> i) & 1) === 1;
}

export function lessonsDone(done: readonly number[], c: number): number {
  let n = 0;
  for (let i = 0; i < LESSONS_PER_COURSE; i++) if (lessonDone(done, c, i)) n++;
  return n;
}

export function totalDone(done: readonly number[]): number {
  let n = 0;
  for (let c = 0; c < COURSES.length; c++) n += lessonsDone(done, c);
  return n;
}

/** A course opens when the one before is finished (courseLocked, line 1659). */
export function courseLocked(done: readonly number[], c: number): boolean {
  return c > 0 && lessonsDone(done, c - 1) < LESSONS_PER_COURSE;
}

/** A lesson opens when the one before it in its course is done (acadAct, line 1666). */
export function lessonOpen(done: readonly number[], c: number, i: number): boolean {
  return !courseLocked(done, c) && (i === 0 || lessonDone(done, c, i - 1));
}

/** The course the academy opens at: the first one not finished (openAcad, line 1662). */
export function firstOpenCourse(done: readonly number[]): number {
  let c = 0;
  while (c < COURSES.length - 1 && lessonsDone(done, c) === LESSONS_PER_COURSE) c++;
  return c;
}

// ---------- a lesson: the 2D les object and lesNext() ----------

/** The 2D lesson steps: 0 to 2 story, 3 the mini-game, 4 the question, 5 the answer explained. */
export type Step = 0 | 1 | 2 | 3 | 4 | 5;

export interface MiniState {
  mine: { round: number; target: number; guess: number; count: number; found: boolean };
  fee: { pick: number; shown: boolean };
  ln: { open: boolean; n: number; closed: boolean };
  diff: { round: number; pick: number; shown: boolean };
  hash: { n: number };
  dice: { r: number[] };
  halv: { n: number };
  scam: { i: number; pick: number; shown: boolean };
}

/** The mine mini-game's two targets, the fee choices and the others' 2D numbers (drawMini, lines 1747 to 1826). */
export const MINE_TARGETS = [22, 8] as const;
export const FEE_SATS = [2, 5, 10] as const;
export const FEE_QUEUE = [9, 7, 6, 4, 3, 2, 1] as const;
export const FEE_BLOCK_SLOTS = 5;
export const LN_PAYMENTS = 5;
export const DIFF_TIMES = [7, 14] as const;
export const DIFF_GOAL = 10;
export const HALVINGS = 4;
export const HALVING_BLOCKS = 210_000;
export const HALVING_REWARDS = [50, 25, 12.5, 6.25, 3.125] as const;
export const DICE_ROLLS = 6;

/** The sounds the 2D lesNext() plays (a subset of the game's sound effects). */
export type LessonSound = 'win' | 'block' | 'miss' | 'coin' | 'hit';

export interface Rewards {
  coins: number;
  /** The piece a finished course gives, if this lesson finished it. */
  piece: AcademyPiece | null;
}

/** What the player's data must offer a lesson: coins, the progress bits, and the academy pieces. */
export interface AcademyWallet {
  coins: number;
  acad: number[];
  owned: Record<AcademyPiece, boolean>;
  wear: Record<AcademyPiece, boolean>;
}

/**
 * One lesson being taken, step by step as the 2D game does. next() is the 2D lesNext() (without
 * its 250 ms key-repeat guard, which the feature keeps as GO_COOLDOWN); pick() is choosing an answer; the mini-games' own choices are
 * pickFee, pickScam and pickDiff. Random numbers come from the caller.
 */
export class LessonRun {
  step: Step = 0;
  /** The answer chosen last, and whether it was wrong. */
  sel = 0;
  wrong = false;
  /** This lesson finished its course just now (the 2D doneNow). */
  doneNow = false;
  /** The lesson was left from its last page: back to the course list. */
  finished = false;
  /** The sound the 2D game plays for the last next() or pick(), or null for none. */
  sound: LessonSound | null = null;
  readonly m: MiniState = {
    mine: { round: 0, target: MINE_TARGETS[0], guess: -1, count: 0, found: false },
    fee: { pick: 1, shown: false },
    ln: { open: false, n: 0, closed: false },
    diff: { round: 0, pick: 0, shown: false },
    hash: { n: 0 },
    dice: { r: [] },
    halv: { n: 0 },
    scam: { i: 0, pick: 0, shown: false },
  };

  constructor(readonly c: number, readonly i: number, private readonly rng: Rng) {}

  get spec(): LessonSpec {
    const s = COURSES[this.c]?.L[this.i];
    if (!s) throw new Error(`no lesson ${this.c}/${this.i}`);
    return s;
  }

  /** The Next or GO button, as the 2D lesNext(). Returns the rewards when a lesson is passed. */
  next(w: AcademyWallet): Rewards | null {
    const mini = this.spec.mini;
    this.sound = null;
    if (this.step < 3) {
      this.step = (this.step + 1) as Step;
      if (this.step === 3 && !mini) this.step = 4;
      return null;
    }
    if (this.step === 3) {
      this.miniNext(mini);
      return null;
    }
    if (this.step === 4) return this.answer(w);
    this.finished = true;
    return null;
  }

  /** Choosing an answer on the question page (the 2D fOpt). */
  pick(w: AcademyWallet, j: number): Rewards | null {
    this.sound = null;
    if (this.step !== 4) return null;
    this.sel = j;
    this.wrong = false;
    return this.answer(w);
  }

  private answer(w: AcademyWallet): Rewards | null {
    if (this.sel !== this.spec.r) {
      this.wrong = true;
      this.sound = 'miss';
      return null;
    }
    this.step = 5;
    this.wrong = false;
    this.sound = 'win';
    if (lessonDone(w.acad, this.c, this.i)) return { coins: 0, piece: null };
    w.acad[this.c] = (w.acad[this.c] ?? 0) | (1 << this.i);
    w.coins += LESSON_COINS;
    let piece: AcademyPiece | null = null;
    if ((w.acad[this.c] ?? 0) === ALL_DONE) {
      piece = COURSE_PIECES[this.c] ?? null;
      if (piece) {
        w.owned[piece] = true;
        w.wear[piece] = true;
      }
      this.doneNow = true;
    }
    return { coins: LESSON_COINS, piece };
  }

  /**
   * Back one story page (a VR addition: the 2D lesson only goes forward). Nothing else changes.
   */
  prev(): void {
    if (this.step === 1 || this.step === 2) this.step = (this.step - 1) as Step;
  }

  /**
   * From the question back to the first story page, to read the lesson again (a VR addition, so
   * "have another look" can be followed). The mini-game keeps its state and nothing is stored or
   * paid; the question is answered as before when it comes round again.
   */
  reread(): void {
    if (this.step !== 4) return;
    this.step = 0;
    this.wrong = false;
  }

  pickFee(j: number): void {
    this.sound = null;
    if (this.step === 3 && !this.m.fee.shown && j >= 0 && j < FEE_SATS.length) this.m.fee.pick = j;
  }

  pickScam(j: number): void {
    this.sound = null;
    if (this.step === 3 && !this.m.scam.shown && (j === 0 || j === 1)) this.m.scam.pick = j;
  }

  pickDiff(j: number): void {
    this.sound = null;
    if (this.step === 3 && !this.m.diff.shown && (j === 0 || j === 1)) this.m.diff.pick = j;
  }

  /** Is the scam pick right? Pick 0 says "a trick", 1 says "honest". */
  scamRight(): boolean {
    return this.m.scam.pick === (SCAMS[this.m.scam.i] ? 0 : 1);
  }

  private miniNext(kind: MiniKind | null): void {
    const m = this.m;
    if (kind === 'mine') {
      const s = m.mine;
      if (s.found) {
        if (s.round === 0) Object.assign(s, { round: 1, target: MINE_TARGETS[1], guess: -1, count: 0, found: false });
        else this.step = 4;
        return;
      }
      s.guess = Math.floor(this.rng() * 100);
      s.count++;
      if (s.guess < s.target) s.found = true;
      this.sound = s.found ? 'win' : 'block';
    } else if (kind === 'fee') {
      const f = m.fee;
      if (f.shown && f.pick >= 1) this.step = 4;
      else if (f.shown) f.shown = false;
      else {
        f.shown = true;
        this.sound = f.pick === 0 ? 'miss' : 'win';
      }
    } else if (kind === 'halv') {
      if (m.halv.n < HALVINGS) {
        m.halv.n++;
        this.sound = 'coin';
      } else this.step = 4;
    } else if (kind === 'scam') {
      const s = m.scam;
      const right = this.scamRight();
      if (!s.shown) {
        s.shown = true;
        this.sound = right ? 'win' : 'miss';
      } else if (!right) s.shown = false;
      else if (s.i < SCAMS.length - 1) Object.assign(s, { i: s.i + 1, shown: false, pick: 0 });
      else this.step = 4;
    } else if (kind === 'dice') {
      if (m.dice.r.length < DICE_ROLLS) {
        m.dice.r.push(1 + Math.floor(this.rng() * 6));
        this.sound = 'block';
      } else this.step = 4;
    } else if (kind === 'hash') {
      if (m.hash.n < HWORDS.length - 1) {
        m.hash.n++;
        this.sound = 'block';
      } else this.step = 4;
    } else if (kind === 'diff') {
      const d = m.diff;
      if (!d.shown) {
        d.shown = true;
        this.sound = d.pick === d.round ? 'win' : 'miss';
      } else if (d.pick !== d.round) d.shown = false;
      else if (d.round === 0) Object.assign(d, { round: 1, shown: false, pick: 0 });
      else this.step = 4;
    } else if (kind === 'ln') {
      const l = m.ln;
      if (!l.open) {
        l.open = true;
        this.sound = 'block';
      } else if (l.n < LN_PAYMENTS) {
        l.n++;
        this.sound = 'hit';
      } else if (!l.closed) {
        l.closed = true;
        this.sound = 'win';
      } else this.step = 4;
    } else {
      this.step = 4;
    }
  }
}

/** Where the player's fee lands in the 2D fee queue (drawMini, line 1795): the queue with "you" in it. */
export function feeQueue(pick: number): number[] {
  const mine = FEE_SATS[pick] ?? FEE_SATS[0];
  const list: number[] = [...FEE_QUEUE];
  let pos = 0;
  while (pos < list.length && (list[pos] ?? 0) > mine) pos++;
  list.splice(pos, 0, -1);
  return list;
}
