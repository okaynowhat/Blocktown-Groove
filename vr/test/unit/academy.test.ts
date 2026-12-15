/**
 * Block Academy against the 2D game: the courses, the scam and fingerprint lists, the strings
 * (every lesson text and answer, in both languages), and every scripted session in
 * test/academyScenarios.mjs replayed through the VR rules and compared step by step with what
 * the 2D code did (stored in the committed fixture).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  COURSES, COURSE_PIECES, HASH_FP, HWORDS, LessonRun, SCAMS, courseLocked, feeQueue, firstOpenCourse, lessonDone, lessonOpen,
  lessonsDone, totalDone, type AcademyPiece, type AcademyWallet,
} from '../../src/game/academy';
import { ACADEMY_EN, ACADEMY_ET } from '../../src/i18n/academyStrings';
import { academySteps } from '../academyScenarios.mjs';
import { academyKeys } from '../parity2d.mjs';
import { fixture, hasPlay, loadOriginal } from './parity';

const A = fixture.academy;
const seq = (xs: readonly number[]) => {
  const q = [...xs];
  return () => q.shift() ?? 0.5;
};

describe('academy: data from the 2D game', () => {
  it('has the 2D courses, answers and mini-games', () => {
    expect(COURSES.map((c) => ({ p: c.p, L: c.L.map((l) => ({ r: l.r, mini: l.mini })) }))).toEqual(A.courses.map((c) => ({ p: c.p, L: c.L })));
  });

  it('has the 2D scam and fingerprint lists, and the fingerprints are the words\' SHA-256', () => {
    expect(SCAMS).toEqual(A.scams);
    expect(HWORDS).toEqual(A.hwords);
    expect(HASH_FP).toEqual(A.fingerprints);
    for (let i = 0; i < HWORDS.length; i++) {
      expect(HASH_FP[i]).toBe(createHash('sha256').update(HWORDS[i] ?? '', 'utf8').digest('hex').slice(0, 16));
    }
  });

  it('every lesson string and every academy text is the 2D one, in English and Estonian', () => {
    const keys = Object.keys(ACADEMY_EN) as (keyof typeof ACADEMY_EN)[];
    expect(keys.length).toBe(A.stringKeys);
    const digest = createHash('sha256').update(JSON.stringify(keys.map((k) => [k, ACADEMY_EN[k], ACADEMY_ET[k]])), 'utf8').digest('hex');
    expect(digest).toBe(A.stringsDigest);
  });

  it.runIf(hasPlay)('the generated strings still match play.html, key by key', () => {
    const L = loadOriginal().L;
    const keys = academyKeys(L.en);
    expect(Object.keys(ACADEMY_EN)).toEqual(keys);
    for (const k of keys) {
      expect(ACADEMY_EN[k as keyof typeof ACADEMY_EN], `en ${k}`).toBe(L.en[k]);
      expect(ACADEMY_ET[k as keyof typeof ACADEMY_ET], `et ${k}`).toBe(L.et[k]);
    }
  });

  it('every lesson has its title, three story pages, a question, three answers and an explanation; courses 2 to 6 a note for grown-ups', () => {
    const has = (k: string) => k in ACADEMY_EN;
    COURSES.forEach((c, ci) => {
      for (let n = 1; n <= 7; n++) {
        for (const part of ['t', 's1', 's2', 's3', 'q', 'o1', 'o2', 'o3', 'x']) expect(has(`${c.p}${n}${part}`), `${c.p}${n}${part}`).toBe(true);
        expect(has(`${c.p}${n}g`)).toBe(ci > 0);
      }
    });
  });
});

describe('academy: every scripted session gives what the 2D game gives', () => {
  const steps = academySteps(A.courses, A.scams);
  const w: AcademyWallet = {
    coins: 0, acad: [0, 0, 0, 0, 0, 0],
    owned: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as Record<AcademyPiece, boolean>,
    wear: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as Record<AcademyPiece, boolean>,
  };
  let run: LessonRun | null = null;
  const rand: number[] = [];
  const rng = () => rand.shift() ?? 0.5;

  it('has as many outcomes as steps', () => {
    expect(A.runs.length).toBe(steps.length);
  });

  steps.forEach((s, k) => {
    it(`step ${k}: ${s.act}${s.c !== undefined ? ` ${s.c}/${s.i}` : ''}`, () => {
      rand.length = 0;
      rand.push(...(s.rand ?? []));
      if (s.act === 'open') {
        if (lessonOpen(w.acad, s.c ?? 0, s.i ?? 0)) run = new LessonRun(s.c ?? 0, s.i ?? 0, rng);
      } else if (run) {
        if (s.act === 'next') run.next(w);
        else if (s.act === 'opt') run.pick(w, s.arg ?? 0);
        else if (s.act === 'fee') run.pickFee(s.arg ?? 0);
        else if (s.act === 'scam') run.pickScam(s.arg ?? 0);
        else if (s.act === 'diff') run.pickDiff(s.arg ?? 0);
        if (run.finished) run = null;
      }
      const want = A.runs[k]!;
      const r = run as LessonRun | null;
      const view = r ? { c: r.c, i: r.i, step: r.step, wrong: r.wrong, doneNow: r.doneNow, mini: r.spec.mini ? r.m[r.spec.mini] : null } : null;
      expect(view).toEqual(want.les);
      // The 2D sound for the step (open plays none; a step with no lesson has none either).
      expect(r && s.act !== 'open' ? r.sound : null).toBe(want.sound);
      expect(w.coins).toBe(want.coins);
      expect(COURSE_PIECES.filter((p) => w.owned[p]).sort()).toEqual(want.owned);
      expect(w.acad).toEqual(want.done);
    });
  });
});

describe('academy: rules at the edges', () => {
  it('opens course 1 at once and each next course when the one before is finished', () => {
    const done = [0, 0, 0, 0, 0, 0];
    expect(courseLocked(done, 0)).toBe(false);
    expect(courseLocked(done, 1)).toBe(true);
    expect(lessonOpen(done, 0, 0)).toBe(true);
    expect(lessonOpen(done, 0, 1)).toBe(false);
    done[0] = 0b0111111;
    expect(courseLocked(done, 1)).toBe(true);
    expect(firstOpenCourse(done)).toBe(0);
    done[0] = 0b1111111;
    expect(courseLocked(done, 1)).toBe(false);
    expect(firstOpenCourse(done)).toBe(1);
    expect(lessonsDone(done, 0)).toBe(7);
    expect(totalDone(done)).toBe(7);
    expect(lessonDone(done, 0, 6)).toBe(true);
  });

  it('pays a lesson once, and a finished course\'s piece once', () => {
    const w: AcademyWallet = {
      coins: 0, acad: [0b0111111, 0, 0, 0, 0, 0],
      owned: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as Record<AcademyPiece, boolean>,
      wear: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as Record<AcademyPiece, boolean>,
    };
    const run = new LessonRun(0, 6, seq([]));
    for (let i = 0; i < 3; i++) run.next(w);
    expect(run.pick(w, 0)).toBeNull();
    expect(run.wrong).toBe(true);
    expect(run.pick(w, 2)).toEqual({ coins: 15, piece: 'hoodie' });
    expect(w.owned.hoodie && w.wear.hoodie).toBe(true);
    const again = new LessonRun(0, 6, seq([]));
    for (let i = 0; i < 3; i++) again.next(w);
    expect(again.pick(w, 2)).toEqual({ coins: 0, piece: null });
    expect(w.coins).toBe(15);
  });

  it('puts the player\'s fee in the 2D queue', () => {
    expect(feeQueue(0)).toEqual([9, 7, 6, 4, 3, -1, 2, 1]);
    expect(feeQueue(1)).toEqual([9, 7, 6, -1, 4, 3, 2, 1]);
    expect(feeQueue(2)).toEqual([-1, 9, 7, 6, 4, 3, 2, 1]);
  });
});

describe('academy: reading again and the page before (VR additions, finding 11b)', () => {
  const wallet = (): AcademyWallet => ({
    coins: 0, acad: [0, 0, 0, 0, 0, 0],
    owned: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as Record<AcademyPiece, boolean>,
    wear: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as Record<AcademyPiece, boolean>,
  });

  it('the page before goes back one story page only', () => {
    const run = new LessonRun(0, 0, () => 0.5);
    run.prev();
    expect(run.step).toBe(0);
    run.next(wallet());
    run.next(wallet());
    run.prev();
    expect(run.step).toBe(1);
    run.next(wallet());
    run.next(wallet());
    expect(run.step).toBe(4);
    run.prev();
    expect(run.step).toBe(4);
  });

  it('reading again from the question keeps the mini-game, stores and pays nothing, and the question then counts as before', () => {
    const w = wallet();
    const rand = [0.1];
    const run = new LessonRun(0, 3, () => rand.shift() ?? 0.05);
    for (let k = 0; k < 3; k++) run.next(w);
    expect(run.step).toBe(3);
    while (run.step === 3) run.next(w);
    run.pick(w, 2);
    expect(run.wrong).toBe(true);
    const mine = JSON.stringify(run.m.mine);
    run.reread();
    expect([run.step, run.wrong, w.coins, w.acad[0]]).toEqual([0, false, 0, 0]);
    for (let k = 0; k < 3; k++) run.next(w);
    // The mine game is finished already: the next GO goes on to the question.
    expect(run.step).toBe(3);
    expect(JSON.stringify(run.m.mine)).toBe(mine);
    run.next(w);
    expect(run.step).toBe(4);
    run.pick(w, COURSES[0]!.L[3]!.r);
    expect([run.step, w.coins, w.acad[0]]).toEqual([5, 15, 8]);
    run.reread();
    expect(run.step).toBe(5);
  });

  it('plays one sound per press, as 2D: win for a right answer (even the first), miss for a wrong one, none for story pages', () => {
    const w = wallet();
    const run = new LessonRun(0, 0, () => 0.5);
    run.next(w);
    expect(run.sound).toBeNull();
    run.next(w);
    run.next(w);
    run.pick(w, (COURSES[0]!.L[0]!.r + 1) % 3);
    expect(run.sound).toBe('miss');
    run.pick(w, COURSES[0]!.L[0]!.r);
    expect([run.sound, w.coins]).toEqual(['win', 15]);
    run.next(w);
    expect(run.sound).toBeNull();
  });
});
