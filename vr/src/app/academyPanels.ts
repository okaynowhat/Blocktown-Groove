/**
 * The Block Academy board, as pure painters, so the layout check can paint every page of every
 * lesson in both languages with real fonts. One idea per page: a story page, the mini-game, the
 * question, the answer explained, and the note for grown-ups behind its own button. Text is at
 * least 1.0 degree tall at the board's reading distance and every button at least 3 degrees.
 */
import {
  COURSES, COURSE_TITLES, DIFF_GOAL, DIFF_TIMES, DICE_ROLLS, FEE_BLOCK_SLOTS, FEE_SATS, HALVINGS, HALVING_BLOCKS, HALVING_REWARDS, HASH_FP,
  HWORDS, LESSONS_PER_COURSE, courseLocked, feeQueue, lessonDone, lessonOpen, lessonsDone, type LessonRun, type Rewards,
} from '../game/academy';
import type { StringKey } from '../i18n/strings';
import { roundRect, type Painter } from '../ui/panel';
import { UI } from '../ui/theme';

type T = (key: StringKey, ...args: (string | number)[]) => string;

const PAD = 48;
/** Every letter on the board is at least this big (1.0 degree at the reading distance; see panelSizes). */
export const BOARD_MIN_FONT = 36;
const BODY = 42;
const BTN_H = 92;
const GAP = 18;

const COURSE_NAME: readonly StringKey[] = ['course1', 'course2', 'course3', 'course4', 'course5', 'course6'];
const COURSE_LOCKED: readonly StringKey[] = ['course1', 'course2Locked', 'course3Locked', 'course4Locked', 'course5Locked', 'course6Locked'];
const COURSE_DONE: readonly StringKey[] = ['acadDone', 'acad2Done', 'acad3Done', 'acad4Done', 'acad5Done', 'acad6Done'];
const COURSE_P: readonly StringKey[] = ['acadP', 'acadP2', 'acadP3', 'acadP4', 'acadP5', 'acadP6'];

/** A lesson's string, by its 2D key (a1t, b3s2, y7q and so on). */
export function lessonKey(c: number, i: number, part: string): StringKey {
  return `${COURSES[c]?.p ?? 'a'}${i + 1}${part}` as StringKey;
}

/** Does this lesson have a note for grown-ups? (2D shows them from the second course on, line 1852.) */
export function hasNote(c: number): boolean {
  return c >= 1;
}

/**
 * A button whose label wraps. A dim one is drawn greyed but can still be pressed, so a child who
 * tries a locked lesson is told why, as the 2D game does with its toast (acadAct, line 1667).
 */
function textButton(p: Painter, id: string, label: string, x: number, y: number, w: number, h: number, size: number, kind: 'normal' | 'primary' | 'selected', dim = false): void {
  p.button(id, '', x, y, w, h, kind);
  const textH = p.measure(label, 0, size, w - 40);
  p.text(label, x + w / 2, y + (h - textH) / 2, size, dim ? UI.soft : UI.text, 'center', w - 40);
}

/** Buttons side by side in the bottom row, whose top is at y. */
function bottom(p: Painter, y: number, buttons: readonly { id: string; label: string; primary?: boolean }[]): void {
  const w = (p.w - 2 * PAD - GAP * (buttons.length - 1)) / buttons.length;
  buttons.forEach((b, i) => p.button(b.id, b.label, PAD + i * (w + GAP), y, w, BTN_H, b.primary ? 'primary' : 'normal'));
}

/**
 * The largest of `sizes` at which `str` wrapped to `maxW` ends by `limit`, else the smallest.
 * Lesson text is drawn as large as its page allows (never below BOARD_MIN_FONT).
 */
function fit(p: Painter, str: string, y: number, sizes: readonly number[], maxW: number, limit: number): number {
  for (const size of sizes) if (p.measure(str, y, size, maxW) <= limit) return size;
  return sizes[sizes.length - 1] ?? BOARD_MIN_FONT;
}

const FOOT_GAP = 22;
/**
 * The 2D safeguard, word for word, as the foot line of every lesson page (2D drawLesson prints it
 * under every page, play.html line 1862). Returns the top of the bottom button row above it.
 */
function foot(p: Painter, t: T): number {
  const note = t('acadNote');
  const top = p.h - FOOT_GAP - (p.measure(note, 0, BOARD_MIN_FONT, p.w - 2 * PAD));
  p.text(note, p.w / 2, top, BOARD_MIN_FONT, UI.soft, 'center', p.w - 2 * PAD);
  return top - 20 - BTN_H;
}

// ---------- the course list ----------

export interface ListView {
  course: number;
  done: readonly number[];
  /** A message after trying a locked lesson or course. */
  msg: StringKey | null;
}

export function paintList(p: Painter, t: T, v: ListView): void {
  p.background();
  p.text(t('acadT'), PAD, 24, 52, UI.accent);
  p.button('acad:close', t('close'), p.w - PAD - 240, 14, 240, 88);
  // Six course tabs, numbered (the course's name is on the line below), a tick when finished.
  const tw = (p.w - 2 * PAD - 5 * GAP) / 6;
  for (let c = 0; c < COURSES.length; c++) {
    const label = `${c + 1}${lessonsDone(v.done, c) === LESSONS_PER_COURSE ? ' ✓' : ''}`;
    p.button(`acad:tab:${c}`, label, PAD + c * (tw + GAP), 116, tw, 88, v.course === c ? 'selected' : 'normal');
  }
  const c = v.course;
  const n = lessonsDone(v.done, c);
  const locked = courseLocked(v.done, c);
  const finished = n === LESSONS_PER_COURSE;
  const status = locked ? t(COURSE_LOCKED[c] ?? 'course2Locked') : `${t(COURSE_NAME[c] ?? 'course1')}: ${n} / ${LESSONS_PER_COURSE}`;
  let y = p.text(status, p.w / 2, 222, 38, finished ? UI.good : UI.accent, 'center', p.w - 2 * PAD) + 4;
  // Then why a lesson is locked, or the title a finished course gives, or the course's own line.
  // The locked reason is already the status line, so it is not said twice.
  const msg = v.msg && !(locked && v.msg === COURSE_LOCKED[c]) ? v.msg : null;
  const line = msg ? t(msg) : finished ? t(COURSE_TITLES[c] ?? 'scholar') : t(COURSE_P[c] ?? 'acadP');
  y = p.text(line, p.w / 2, y, BOARD_MIN_FONT, msg ? UI.bad : finished ? UI.good : UI.soft, 'center', p.w - 2 * PAD) + 4;
  // Seven lessons in two columns: a tick when done, the number when open, grey when not yet.
  const lw = (p.w - 2 * PAD - GAP) / 2;
  const top = Math.max(y + 8, 400);
  for (let i = 0; i < LESSONS_PER_COURSE; i++) {
    const x = PAD + (i % 2) * (lw + GAP);
    const ly = top + Math.floor(i / 2) * 104;
    const done = lessonDone(v.done, c, i);
    const open = lessonOpen(v.done, c, i);
    const label = `${done ? '✓' : `${i + 1}.`} ${t(lessonKey(c, i, 't'))}`;
    textButton(p, `acad:lesson:${i}`, label, x, ly, lw, 96, 36, done ? 'selected' : 'normal', locked || (!open && !done));
  }
  // The 2D safeguard, word for word: this is not advice to buy anything. Below the lessons, or
  // beside the seventh one when the course's lines above took the room.
  const note = t('acadNote');
  const below = top + 4 * 104;
  if (p.measure(note, below, BOARD_MIN_FONT, p.w - 2 * PAD) <= p.h - 12) p.text(note, p.w / 2, below, BOARD_MIN_FONT, UI.soft, 'center', p.w - 2 * PAD);
  else p.text(note, p.w - PAD - lw / 2, top + 3 * 104, BOARD_MIN_FONT, UI.soft, 'center', lw - 20);
}

// ---------- a lesson ----------

export type LessonPage = 'story' | 'mini' | 'question' | 'done' | 'note';

export function pageOf(run: LessonRun, note: boolean): LessonPage {
  if (run.step < 3) return 'story';
  if (run.step === 3) return 'mini';
  if (run.step === 4) return 'question';
  return note ? 'note' : 'done';
}

export interface LessonView {
  run: LessonRun;
  note: boolean;
  /** What passing the lesson gave just now (null before, or when it was passed before). */
  reward: Rewards | null;
  xr: boolean;
}

/** The pages of a lesson, for the page count: three story pages, the mini-game if any, the question, the answer. */
export function pageCount(c: number, i: number): number {
  return 3 + (COURSES[c]?.L[i]?.mini ? 1 : 0) + 2;
}

function header(p: Painter, t: T, run: LessonRun, reread: boolean): number {
  p.text(`${t('courseN', run.c + 1)}  ·  ${t('lessonN', run.i + 1)}`, PAD, 22, BOARD_MIN_FONT, UI.accent);
  p.button('acad:back', t('back'), p.w - PAD - 200, 12, 200, 88);
  // On the question page: back to the first story page to read the lesson again (VR addition).
  if (reread) p.button('acad:reread', t('readAgain'), p.w - PAD - 200 - GAP - 260, 12, 260, 88);
  return p.text(t(lessonKey(run.c, run.i, 't')), p.w / 2, 110, 50, UI.text, 'center', p.w - 2 * PAD) + 16;
}

const STORY_SIZES = [60, 56, 52, 48, 46] as const;
const QUESTION_SIZES = [52, 48, 44, 42] as const;
const OPTION_SIZES = [44, 42, 40, 38] as const;
const ANSWER_SIZES = [52, 48, 44, 42] as const;
const NOTE_SIZES = [46, 44, 42, 40] as const;
const OPT_H = 112;
const OPT_STEP = 126;

export function paintLesson(p: Painter, t: T, v: LessonView): void {
  p.background();
  const run = v.run;
  const page = pageOf(run, v.note);
  let y = header(p, t, run, page === 'question');
  const row = foot(p, t);
  const wide = p.w - 2 * PAD;
  if (page === 'story') {
    p.text(t('pageN', run.step + 1, pageCount(run.c, run.i)), p.w / 2, y, BOARD_MIN_FONT, UI.soft, 'center');
    const story = t(lessonKey(run.c, run.i, `s${run.step + 1}`));
    const limit = row - (v.xr ? 72 : 16);
    p.text(story, p.w / 2, y + 64, fit(p, story, y + 64, STORY_SIZES, wide - 40, limit), UI.text, 'center', wide - 40);
    goButton(p, t, 'next', v.xr, row, run.step > 0);
  } else if (page === 'mini') {
    paintMini(p, t, run, y, v.xr, row);
  } else if (page === 'question') {
    const q = t(lessonKey(run.c, run.i, 'q'));
    const wrongH = run.wrong ? p.measure(t('tryAgain'), 0, BODY, wide) : 0;
    const qSize = fit(p, q, y, QUESTION_SIZES, wide, row + BTN_H - 3 * OPT_STEP - wrongH);
    y = p.text(q, p.w / 2, y, qSize, UI.text, 'center', wide) + 14;
    for (let j = 0; j < 3; j++) {
      const o = t(lessonKey(run.c, run.i, `o${j + 1}`));
      const size = fit(p, o, 0, OPTION_SIZES, wide - 40, OPT_H - 12);
      textButton(p, `acad:opt:${j}`, o, PAD, y, wide, OPT_H, size, run.wrong && run.sel === j ? 'selected' : 'normal');
      y += OPT_STEP;
    }
    if (run.wrong) p.text(t('tryAgain'), p.w / 2, y, BODY, UI.bad, 'center', wide);
  } else if (page === 'done') {
    y = p.text('✓', p.w / 2, y - 4, 56, UI.good, 'center') + 4;
    const x = t(lessonKey(run.c, run.i, 'x'));
    const rewardLine = v.reward && v.reward.coins > 0 ? t(run.doneNow ? COURSE_DONE[run.c] ?? 'acadDone' : 'acadReward') : '';
    const rewardH = rewardLine ? p.measure(rewardLine, 0, 40, wide) + 10 : 0;
    y = p.text(x, p.w / 2, y, fit(p, x, y, ANSWER_SIZES, wide, row - 16 - rewardH), UI.text, 'center', wide) + 10;
    if (rewardLine) p.text(rewardLine, p.w / 2, y, 40, UI.accent, 'center', wide);
    const buttons = hasNote(run.c) ? [{ id: 'acad:note', label: t('grown') }] : [];
    bottom(p, row, [...buttons, { id: 'acad:go', label: t('next'), primary: true }]);
  } else {
    y = p.text(t('grown'), p.w / 2, y, 40, UI.bitcoin, 'center') + 10;
    const g = t(lessonKey(run.c, run.i, 'g'));
    p.text(g, p.w / 2, y, fit(p, g, y, NOTE_SIZES, wide, row - 16), UI.text, 'center', wide);
    bottom(p, row, [{ id: 'acad:noteBack', label: t('back'), primary: true }]);
  }
}

// ---------- the mini-games (2D drawMini, play.html lines 1747 to 1826) ----------

/**
 * GO while the mini-game goes on, Next when it is done, or the try-again buttons of the 2D game;
 * on story pages after the first, a button back to the page before (VR addition).
 */
function goButton(p: Painter, t: T, label: StringKey, xr: boolean, row: number, prev = false): void {
  if (xr) p.text(t('touchGo'), p.w / 2, row - 60, BOARD_MIN_FONT, UI.soft, 'center', p.w - 2 * PAD);
  const go = { id: 'acad:go', label: t(label), primary: true };
  bottom(p, row, prev ? [{ id: 'acad:prev', label: t('prevPage') }, go] : [go]);
}

function choices(p: Painter, labels: readonly string[], kind: string, picked: number, y: number): void {
  const w = (p.w - 2 * PAD - GAP * (labels.length - 1)) / labels.length;
  labels.forEach((l, j) => textButton(p, `acad:${kind}:${j}`, l, PAD + j * (w + GAP), y, w, 100, 38, picked === j ? 'selected' : 'normal'));
}

function paintMini(p: Painter, t: T, run: LessonRun, y: number, xr: boolean, row: number): void {
  const m = run.m;
  const c = p.ctx;
  const say = (s: string, ok: boolean | null) => p.text(s, p.w / 2, y, BODY, ok === null ? UI.text : ok ? UI.good : UI.bad, 'center', p.w - 2 * PAD) + 14;
  switch (run.spec.mini) {
    case 'halv': {
      const q = m.halv.n;
      y = say(t(q < HALVINGS ? 'halvT' : 'halvDone'), q < HALVINGS ? null : true);
      p.text(t('halvH'), p.w / 2 - 260, y, BOARD_MIN_FONT, UI.accent, 'center');
      p.text(t('halvR'), p.w / 2 + 260, y, BOARD_MIN_FONT, UI.accent, 'center');
      p.text(String(q * HALVING_BLOCKS), p.w / 2 - 260, y + 50, 56, UI.text, 'center');
      p.text(String(HALVING_REWARDS[q] ?? 0), p.w / 2 + 260, y + 50, 56, UI.bitcoin, 'center');
      for (let i = 0; i <= HALVINGS; i++) {
        c.fillStyle = i <= q ? UI.bitcoin : 'rgba(255,255,255,0.14)';
        c.fillRect(p.w / 2 - 300 + i * 124, y + 140, [100, 50, 25, 13, 7][i] ?? 4, 34);
      }
      goButton(p, t, q < HALVINGS ? 'go' : 'next', xr, row);
      return;
    }
    case 'scam': {
      const s = m.scam;
      const ok = run.scamRight();
      y = say(s.shown ? t(ok ? (`scamR${s.i}` as StringKey) : 'scamNo') : t('scamT', s.i + 1), s.shown ? ok : null);
      roundRect(c, PAD + 40, y, p.w - 2 * PAD - 80, 170, 20);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fill();
      p.text(t(`scamM${s.i}` as StringKey), p.w / 2, y + 20, 40, UI.text, 'center', p.w - 2 * PAD - 140);
      if (!s.shown) {
        choices(p, [t('scamB0'), t('scamB1')], 'scam', s.pick, y + 190);
        goButton(p, t, 'go', xr, row);
      } else goButton(p, t, ok ? 'next' : 'tryAgainD', xr, row);
      return;
    }
    case 'dice': {
      const r = m.dice.r;
      y = say(t(r.length < DICE_ROLLS ? 'diceT' : 'diceDone'), r.length < DICE_ROLLS ? null : true);
      for (let i = 0; i < DICE_ROLLS; i++) {
        const x = p.w / 2 - 3 * 130 + i * 130 + 10;
        roundRect(c, x, y + 10, 110, 110, 16);
        c.fillStyle = i < r.length ? UI.text : 'rgba(255,255,255,0.1)';
        c.fill();
        if (i < r.length) p.text(String(r[i]), x + 55, y + 30, 60, '#160a2a', 'center');
      }
      p.text(t('diceN', r.length), p.w / 2, y + 140, 38, UI.accent, 'center');
      goButton(p, t, r.length < DICE_ROLLS ? 'go' : 'next', xr, row);
      return;
    }
    case 'hash': {
      const q = m.hash.n;
      const fp = HASH_FP[q] ?? '';
      y = say(t(q === 0 ? 'hashT' : q < HWORDS.length - 1 ? 'hashChg' : 'hashDone'), q < HWORDS.length - 1 ? null : true);
      p.text(HWORDS[q] ?? '', p.w / 2, y, 64, UI.text, 'center');
      p.text(t('hashFp'), p.w / 2, y + 84, BOARD_MIN_FONT, UI.accent, 'center');
      // Sixteen digits, each on its own colour: the digit itself is shown too, so colour is not the only cue.
      for (let i = 0; i < 16; i++) {
        const d = parseInt(fp.charAt(i), 16) || 0;
        const x = p.w / 2 - 8 * 64 + i * 64 + 4;
        c.fillStyle = `hsl(${d * 22},85%,${42 + (d % 4) * 6}%)`;
        c.fillRect(x, y + 134, 56, 64);
        p.text(fp.charAt(i), x + 28, y + 142, 40, '#160a2a', 'center');
      }
      goButton(p, t, q < HWORDS.length - 1 ? 'go' : 'next', xr, row);
      return;
    }
    case 'diff': {
      const d = m.diff;
      const q = DIFF_TIMES[d.round] ?? DIFF_TIMES[0];
      const ok = d.pick === d.round;
      y = say(d.shown ? t(ok ? (`diffOk${d.round}` as StringKey) : 'diffNo') : t('diffT', q), d.shown ? ok : null);
      const bx = PAD + 60;
      const bw = p.w - 2 * PAD - 120;
      p.text(t('diffGoal'), bx + (bw * DIFF_GOAL) / 20, y, BOARD_MIN_FONT, UI.accent, 'center');
      p.bar(bx, y + 52, bw, 34, q / 20, q < DIFF_GOAL ? UI.bad : '#4dabf7', DIFF_GOAL / 20);
      p.text(t('diffNow', q), bx + (bw * q) / 20, y + 100, BOARD_MIN_FONT, UI.text, 'center');
      if (!d.shown) {
        choices(p, [t('diffB0'), t('diffB1')], 'diff', d.pick, y + 160);
        goButton(p, t, 'go', xr, row);
      } else goButton(p, t, ok ? 'next' : 'tryAgainD', xr, row);
      return;
    }
    case 'mine': {
      const s = m.mine;
      y = say(s.found ? t('mineFound', s.count) : t(s.round ? 'mineHarder' : 'mineT'), s.found ? true : null);
      p.text(t('mineTarget', s.target), PAD + 40, y, BOARD_MIN_FONT, UI.good);
      p.text(t('mineCount', s.count), p.w - PAD - 40, y, BOARD_MIN_FONT, UI.soft, 'right');
      p.bar(PAD + 40, y + 50, p.w - 2 * PAD - 80, 34, s.target / 100, UI.good, s.guess >= 0 ? s.guess / 100 : -1);
      if (s.guess >= 0) p.text(t('mineGuess', s.guess), p.w / 2, y + 100, 48, s.guess < s.target ? UI.good : UI.text, 'center');
      if (s.found && s.round === 1) p.text(t('mineDone'), p.w / 2, y + 160, BOARD_MIN_FONT, UI.soft, 'center', p.w - 2 * PAD);
      goButton(p, t, s.found ? 'next' : 'go', xr, row);
      return;
    }
    case 'fee': {
      const f = m.fee;
      y = say(f.shown ? t(`feeR${f.pick}` as StringKey) : t('feeT'), f.shown ? f.pick !== 0 : null);
      if (!f.shown) {
        choices(p, FEE_SATS.map((sat, j) => `${t(`feeB${j}` as StringKey)}: ${sat} sat`), 'fee', f.pick, y + 10);
        goButton(p, t, 'go', xr, row);
        return;
      }
      // The waiting payments by fee, the player's among them; the block takes the first five.
      const list = feeQueue(f.pick);
      list.forEach((q, i) => {
        const x = PAD + 20 + i * 136;
        roundRect(c, x, y + 10, 120, 110, 14);
        c.fillStyle = q < 0 ? UI.bitcoin : i < FEE_BLOCK_SLOTS ? 'rgba(81,207,102,0.35)' : 'rgba(255,255,255,0.1)';
        c.fill();
        p.text(q < 0 ? t('feeYou') : `${q}`, x + 60, y + 20, 38, q < 0 ? '#1a0b00' : UI.text, 'center');
        p.text(`${q < 0 ? FEE_SATS[f.pick] ?? 0 : q} sat`, x + 60, y + 66, BOARD_MIN_FONT, q < 0 ? '#1a0b00' : UI.soft, 'center');
      });
      c.fillStyle = UI.accent;
      c.fillRect(PAD + 20 + FEE_BLOCK_SLOTS * 136 - 10, y, 5, 130);
      p.text(t('feeLine'), PAD + 20 + FEE_BLOCK_SLOTS * 136 - 8, y + 140, BOARD_MIN_FONT, UI.accent, 'center');
      goButton(p, t, f.pick === 0 ? 'tryAgainB' : 'next', xr, row);
      return;
    }
    case 'ln': {
      const l = m.ln;
      y = say(t(l.closed ? 'lnDone' : l.n >= 5 ? 'lnClose' : l.open ? 'lnPay' : 'lnT'), l.closed ? true : null);
      // Two people and the channel between them, with a coin for each instant payment.
      for (const x of [PAD + 120, p.w - PAD - 120]) {
        c.fillStyle = UI.soft;
        c.beginPath();
        c.arc(x, y + 50, 34, 0, Math.PI * 2);
        c.fill();
        c.fillRect(x - 40, y + 90, 80, 70);
      }
      c.fillStyle = l.open && !l.closed ? UI.accent : 'rgba(255,255,255,0.2)';
      c.fillRect(PAD + 170, y + 90, p.w - 2 * PAD - 340, 10);
      for (let i = 0; i < l.n; i++) {
        c.fillStyle = UI.accent;
        c.beginPath();
        c.arc(PAD + 250 + i * 120, y + 95, 18, 0, Math.PI * 2);
        c.fill();
      }
      p.text(t('lnInstant', l.n), p.w / 2, y + 130, 38, UI.accent, 'center');
      p.text(t('lnChain', (l.open ? 1 : 0) + (l.closed ? 1 : 0)), p.w / 2, y + 180, 38, UI.text, 'center');
      goButton(p, t, l.closed ? 'next' : 'go', xr, row);
      return;
    }
    default:
      goButton(p, t, 'next', xr, row);
  }
}
