/**
 * Sitting is observed, not claimed (0.6.0 reviews 3 and 4). Height traces in the style of a
 * headset's eye height (rig space, metres) at 72 frames a second, for a 140 cm child (eye about
 * 1.30 m standing, about 0.97 m on an ordinary chair) and an adult. One rule for everyone: stand
 * beside the car, press Drive (pressCheck), then sit (SeatWatch).
 */
import { describe, expect, it } from 'vitest';
import {
  CROUCH, EyeFilter, EyeHistory, GLITCH, GLITCH_HOLD, HIGH_WINDOW, LOW_WINDOW, RISE, RISE_HOLD, SIT_DROP, SIT_HOLD, STEADY, SeatWatch,
  pressCheck, pressHeight, type SeatState,
} from '../../src/game/seatWatch';

const DT = 1 / 72;
type Trace = readonly (readonly [number, number])[];

/** Feeds a height trace given as [seconds, height] steps, eased between steps. */
function run(feed: (y: number) => void, steps: Trace, from = steps[0]![1]): void {
  let h = from;
  for (const [dur, target] of steps) {
    const start = h;
    const n = Math.round(dur / DT);
    for (let k = 1; k <= n; k++) {
      h = start + (target - start) * Math.min(1, k / Math.max(1, n * 0.3));
      feed(h);
    }
  }
}

/** The states a watch went through, with the time each began. */
function play(w: SeatWatch, steps: Trace): { t: number; state: SeatState }[] {
  const out: { t: number; state: SeatState }[] = [];
  let t = 0;
  run((h) => {
    const s = w.feed(h, DT);
    t += DT;
    if (out.length === 0 || out[out.length - 1]!.state !== s) out.push({ t, state: s });
  }, steps, w.eye);
  return out;
}

/** A history fed with a trace (on foot before the press). */
function history(steps: Trace): EyeHistory {
  const h = new EyeHistory();
  run((y) => h.feed(y, DT), steps);
  return h;
}

/** The whole rule: the history up to the press, then (if the press counts) the watch from the press height. Null: refused. */
function drive(before: Trace, posture: 'standing' | 'seated', after: Trace): SeatState[] | null {
  const h = history(before);
  if (pressCheck(h, posture === 'seated') !== 'ok') return null;
  return play(new SeatWatch(pressHeight(h)!), after).map((s) => s.state);
}

describe('the sit gate', () => {
  it('a child presses Drive standing, then sits: seated only once the eye is down and has stayed down', () => {
    const w = new SeatWatch(1.3);
    const seen = play(w, [[1.5, 1.3], [1.0, 0.97], [1.0, 0.97]]);
    expect(seen[0]!.state).toBe('waiting');
    const seated = seen.find((s) => s.state === 'seated')!;
    expect(seated.t).toBeGreaterThan(1.5 + SIT_HOLD);
    expect(seated.t).toBeLessThan(1.5 + 1.0 + SIT_HOLD);
    expect(w.baseline).toBeLessThan(1.3 - SIT_DROP);
  });

  for (const posture of ['standing', 'seated'] as const) {
    for (const eye of [1.0, 1.3, 1.6]) {
      it(`posture '${posture}', steady standing at ${eye} m for ten minutes: never seated`, () => {
        const sway: [number, number][] = [];
        for (let k = 0; k < 600; k++) sway.push([1, eye + (k % 2 === 0 ? 0.03 : -0.03)]);
        const states = drive([[5, eye]], posture, sway);
        // Posture 'seated' was never seen lower, so the press itself is refused; otherwise it waits for ever.
        expect(states).toEqual(posture === 'seated' ? null : ['waiting']);
        // And the watch alone, whatever the press: steady standing never opens it.
        expect(play(new SeatWatch(eye), sway).map((s) => s.state)).toEqual(['waiting']);
      });
    }
  }

  it('a child who never sits is never seated (the car never moves)', () => {
    const w = new SeatWatch(1.3);
    expect(play(w, [[3, 1.3], [1, 1.22], [2, 1.28]]).map((s) => s.state)).toEqual(['waiting']);
  });

  it('a short duck is not sitting', () => {
    const w = new SeatWatch(1.3);
    expect(play(w, [[0.5, 1.3], [0.25, 0.95], [0.2, 1.3], [1, 1.3]]).map((s) => s.state)).toEqual(['waiting']);
  });

  it('sits late (after a minute of standing): seated then', () => {
    expect(drive([[5, 1.3]], 'standing', [[60, 1.3], [1, 0.97], [2, 0.97]])).toEqual(['waiting', 'seated']);
  });

  it('a drop just under SIT_DROP is not sitting', () => {
    const w = new SeatWatch(1.3);
    expect(play(w, [[1, 1.3], [1, 1.3 - SIT_DROP + 0.02], [10, 1.3 - SIT_DROP + 0.02]]).map((s) => s.state)).toEqual(['waiting']);
  });
});

describe('the press: only from a standing eye', () => {
  it('standing, posture standing: the press counts', () => {
    expect(pressCheck(history([[5, 1.3]]), false)).toBe('ok');
  });

  it('nothing seen yet: refused', () => {
    expect(pressCheck(new EyeHistory(), false)).toBe('standUp');
  });

  it('crouched at the press (more than CROUCH below the highest of the last seconds): refused', () => {
    expect(pressCheck(history([[3, 1.3], [1, 1.3 - CROUCH - 0.05], [0.5, 1.3 - CROUCH - 0.05]]), false)).toBe('standUp');
    expect(pressCheck(history([[3, 1.3], [1, 1.3 - CROUCH + 0.05], [0.5, 1.3 - CROUCH + 0.05]]), false)).toBe('ok');
  });

  it('pressed while seated, having sat down a few seconds before: refused (posture standing)', () => {
    expect(pressCheck(history([[5, 1.3], [1, 0.97], [5, 0.97]]), false)).toBe('standUp');
  });

  it('posture seated, sitting, then stands up and presses: the press counts', () => {
    expect(pressCheck(history([[10, 1.0], [1, 1.3], [2, 1.3]]), true)).toBe('ok');
  });

  it('posture seated, presses while seated or half risen: refused with "sit for a moment, stand up" (review 5, Medium 1)', () => {
    expect(pressCheck(history([[10, 1.0]]), true)).toBe('sitFirst');
    expect(pressCheck(history([[10, 1.0], [1, 1.0 + SIT_DROP - 0.05], [12, 1.0 + SIT_DROP - 0.05]]), true)).toBe('sitFirst');
  });

  it('the highest and lowest forget what is older than their windows', () => {
    // Crouched for longer than HIGH_WINDOW: the crouch is now the highest seen.
    expect(pressCheck(history([[2, 1.3], [1, 1.05], [HIGH_WINDOW + 1, 1.05]]), false)).toBe('ok');
    // A posture-'seated' player who stood up longer than LOW_WINDOW ago: no seated height to rise from.
    expect(pressCheck(history([[5, 1.0], [1, 1.3], [LOW_WINDOW + 1, 1.3]]), true)).toBe('sitFirst');
  });

  it('a press from a chair after sitting a long while passes the check, but sitting still never opens the gate', () => {
    const h = history([[5, 1.3], [1, 0.97], [HIGH_WINDOW + 2, 0.97]]);
    expect(pressCheck(h, false)).toBe('ok');
    expect(play(new SeatWatch(h.eye!), [[60, 0.97]]).map((s) => s.state)).toEqual(['waiting']);
  });

  it('stands, presses, leans forward (held), then straightens up: let in by the lean, put out when straight again', () => {
    // Eye height cannot tell a bend from a chair (documented residual): straightening up is a stand-up.
    expect(drive([[5, 1.3]], 'standing', [[0.5, 1.3], [0.6, 0.95], [1, 0.95], [0.5, 1.3], [1, 1.3]])).toEqual(['waiting', 'seated', 'stood']);
  });
});

describe('the seated baseline', () => {
  it('sits, then stands up: stood, measured from the seated baseline', () => {
    const w = new SeatWatch(1.3);
    const seen = play(w, [[0.5, 1.3], [1.2, 0.97], [2, 0.97], [1, 1.3], [1, 1.3]]);
    expect(seen.map((s) => s.state)).toEqual(['waiting', 'seated', 'stood']);
    expect(seen.find((s) => s.state === 'stood')!.t).toBeGreaterThan(0.5 + 1.2 + 2 + RISE_HOLD);
  });

  it('sits, slumps, sits up straight: nothing (the slump is under RISE)', () => {
    const w = new SeatWatch(1.3);
    const seen = play(w, [[0.5, 1.3], [1.2, 0.97], [1.5, 0.97], [1.5, 0.9], [1.5, 0.97 + 0.05], [2, 0.97]]);
    expect(seen.map((s) => s.state)).toEqual(['waiting', 'seated']);
    expect(w.baseline).toBeLessThan(0.92);
  });

  it('a slow rise after a slump is caught once it is RISE above the lowest seated height', () => {
    const w = new SeatWatch(1.3);
    const seen = play(w, [[0.5, 1.3], [1.2, 0.97], [1, 0.97], [1, 0.88], [4, 0.88 + RISE + 0.03], [1, 0.88 + RISE + 0.03]]);
    expect(seen[seen.length - 1]!.state).toBe('stood');
  });
});

describe('tracking glitches (LOW 4)', () => {
  it('the filter holds the last good value through a jump, for at most GLITCH_HOLD', () => {
    const f = new EyeFilter(1.0);
    expect(f.feed(1.0 - GLITCH - 0.1, DT)).toBe(1.0);
    expect(f.feed(1.1, DT)).toBeCloseTo(1.1);
    let out = 0;
    for (let t = 0; t <= GLITCH_HOLD + 2 * DT; t += DT) out = f.feed(0.4, DT);
    // A real move (held longer) registers.
    expect(out).toBe(0.4);
  });

  it('one low dropout sample while seated does not pin the baseline low (no false stand-up)', () => {
    const w = new SeatWatch(1.3);
    play(w, [[0.5, 1.3], [1.2, 0.97], [1.5, 0.97]]);
    expect(w.state).toBe('seated');
    const base = w.baseline;
    w.feed(0, DT);
    for (let k = 0; k < 3 * 72; k++) w.feed(0.97, DT);
    expect(w.state).toBe('seated');
    expect(w.baseline).toBeCloseTo(base, 2);
  });

  it('dropouts to the floor of a few frames, again and again, are ignored', () => {
    const w = new SeatWatch(1.3);
    play(w, [[0.5, 1.3], [1.2, 0.97], [1.5, 0.97]]);
    for (let r = 0; r < 20; r++) {
      for (let k = 0; k < 4; k++) w.feed(0, DT);
      for (let k = 0; k < 36; k++) w.feed(0.97, DT);
    }
    expect(w.state).toBe('seated');
    expect(w.baseline).toBeGreaterThan(0.9);
  });

  it('a jump up of one or two frames is not standing', () => {
    const w = new SeatWatch(1.3);
    play(w, [[0.5, 1.3], [1.2, 0.97], [1.5, 0.97]]);
    for (let k = 0; k < 2; k++) w.feed(1.6, DT);
    for (let k = 0; k < 144; k++) w.feed(0.97, DT);
    expect(w.state).toBe('seated');
  });

  it('short dropouts while waiting do not open the gate', () => {
    const w = new SeatWatch(1.3);
    for (let r = 0; r < 30; r++) {
      for (let k = 0; k < 20; k++) w.feed(0, DT);
      for (let k = 0; k < 10; k++) w.feed(1.3, DT);
    }
    expect(w.state).toBe('waiting');
  });

  it('the first sample after the press cannot be a glitch taken as good', () => {
    const w = new SeatWatch(1.3);
    w.feed(0.2, DT);
    for (let k = 0; k < 5 * 72; k++) w.feed(1.3, DT);
    expect(w.state).toBe('waiting');
  });

  it('a dropout in the history does not make a standing press look crouched', () => {
    const h = history([[5, 1.3]]);
    h.feed(2.5, DT);
    h.feed(0, DT);
    run((y) => h.feed(y, DT), [[1, 1.3]]);
    expect(pressCheck(h, false)).toBe('ok');
  });
});

describe('review 5: the press must be steady, and what a frozen watch would see', () => {
  /** A jump: the eye up 0.45 m within a third of a second (pressed at the top). */
  const jumpTo = (top: number): Trace => [[2, 1.3], [0.3, top]];

  it('a press at the top of a jump is refused ("Stand still"), and the landing is never read as sitting (HIGH 2)', () => {
    const h = history(jumpTo(1.75));
    expect(pressCheck(h, false)).toBe('standStill');
  });

  it('even a press that passes after a hop is measured from the steady height, so landing is not a drop', () => {
    // A small hop (under STEADY at the press), then standing for ever: never seated.
    const h = history([[2, 1.3], [0.1, 1.3 + STEADY * 0.8]]);
    const press = pressHeight(h)!;
    expect(press).toBeLessThanOrEqual(h.eye!);
    expect(press).toBeLessThan(1.3 + 0.02);
    expect(play(new SeatWatch(press), [[0.2, 1.3], [60, 1.3]]).map((x) => x.state)).toEqual(['waiting']);
  });

  it('without the steady press (old rule), a jump-then-press reaches seated on landing', () => {
    // What HIGH 2 found: measured from the top of the jump, standing still afterwards reads as a drop.
    const h = history(jumpTo(1.75));
    expect(play(new SeatWatch(h.eye!), [[0.3, 1.3], [3, 1.3]]).map((x) => x.state)).toContain('seated');
  });

  it('a steady stand then press passes, at the eye height', () => {
    const h = history([[3, 1.3]]);
    expect(pressCheck(h, false)).toBe('ok');
    expect(pressHeight(h)).toBeCloseTo(1.3, 3);
  });

  it('the median is of the recent samples only', () => {
    const h = history([[5, 1.0], [0.2, 1.3], [3, 1.3]]);
    expect(h.median(1.5)).toBeCloseTo(1.3, 2);
  });

  it('a headset handed over to a shorter standing child under the pause: a frozen watch, fed again, reads it as sitting (HIGH 1, why the pause now gets the player out)', () => {
    // Adult presses at 1.6 m; under the pause (watch not fed) the headset goes to a child standing at 1.3 m.
    const w = new SeatWatch(1.6);
    play(w, [[1, 1.6]]);
    expect(w.state).toBe('waiting');
    // Fed again after the pause: the child's standing height is 0.3 m lower, held: 'seated'.
    for (let k = 0; k < 3 * 72; k++) w.feed(1.3, DT);
    expect(w.state).toBe('seated');
  });
});
