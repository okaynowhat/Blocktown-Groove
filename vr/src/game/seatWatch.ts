/**
 * Is the driver sitting? (experimental driving, VR). Sitting is observed, never just claimed, with
 * one rule for everyone (the posture setting is not trusted): stand beside the car, press Drive,
 * then sit. The eye height is followed in the rig's own space (above the floor, without the game's
 * seated offset), cleaned of tracking glitches (EyeFilter) and smoothed over SMOOTH seconds.
 *
 *  - The press counts only from a standing eye (pressCheck): not more than CROUCH below the highest
 *    eye of the last HIGH_WINDOW seconds, and, for a player whose posture setting is 'seated' (so
 *    their on-foot height may be a seated one), at least SIT_DROP above the lowest eye of the last
 *    LOW_WINDOW seconds: they must have been seen getting up. And the eye must be steady: not more
 *    than STEADY above the median of the last STEADY_WINDOW seconds (a press at the top of a jump
 *    would otherwise make the landing look like sitting). The press height is the lower of the two.
 *  - Then the car waits until the eye is SIT_DROP below where it was at the press and has stayed
 *    there SIT_HOLD. A 140 cm child's eye is about 1.30 m standing and about 0.95 to 1.00 m on an
 *    ordinary chair (seat about 0.42 m): some 0.3 m lower; an adult drops 0.4 m or more.
 *  - Once seated, the baseline is the lowest smoothed eye height since, never above the height at
 *    which sitting was confirmed, and standing up is the eye RISE above it for RISE_HOLD.
 *
 * What eye height cannot prove: a squat or a deep bend at the waist held SIT_HOLD counts as sitting
 * (there is no way to see a chair). Pure logic, tested in test/unit/seatWatch.test.ts.
 */

export const SIT_DROP = 0.25;
export const SIT_HOLD = 0.5;
export const RISE = 0.15;
export const RISE_HOLD = 0.3;
export const SMOOTH = 0.2;
/** A press with the eye this far below the highest of the last HIGH_WINDOW seconds is a crouched or seated press. */
export const CROUCH = 0.15;
/** Long enough to cover sitting down and then pressing (seconds). */
export const HIGH_WINDOW = 10;
/** How far back a posture-'seated' player's seated height is looked for (seconds). */
export const LOW_WINDOW = 30;
/** A press with the eye more than this above the median of the last STEADY_WINDOW seconds is not steady (metres). */
export const STEADY = 0.05;
export const STEADY_WINDOW = 1.5;
/** A jump of more than this in one frame is a tracking glitch (metres)... */
export const GLITCH = 0.3;
/** ...held off for at most this long, so a real fast move still counts (seconds). */
export const GLITCH_HOLD = 0.5;

/** Drops samples that jump more than GLITCH in one frame (keeping the last good one), for at most GLITCH_HOLD. */
export class EyeFilter {
  private held = 0;

  /** start: the last good height already known, if any (so a first sample cannot be a glitch taken as good). */
  constructor(private good: number | null = null) {}

  feed(y: number, dt: number): number {
    if (this.good === null || Math.abs(y - this.good) <= GLITCH || this.held >= GLITCH_HOLD) {
      this.good = y;
      this.held = 0;
    } else {
      this.held += dt;
    }
    return this.good;
  }
}

/** One sample every SAMPLE_EVERY seconds, kept for LOW_WINDOW: a fixed ring, so following the eye allocates nothing. */
const SAMPLE_EVERY = 0.1;
const SAMPLES = Math.ceil(LOW_WINDOW / SAMPLE_EVERY) + 1;

/** The smoothed, cleaned eye height on foot, with its highest and lowest over the last seconds. */
export class EyeHistory {
  private readonly filter = new EyeFilter();
  private smoothed: number | null = null;
  private readonly times = new Float64Array(SAMPLES);
  private readonly heights = new Float64Array(SAMPLES);
  private readonly scratch = new Float64Array(SAMPLES);
  private count = 0;
  private next = 0;
  private t = 0;
  private sinceSample = 0;

  feed(y: number, dt: number): void {
    const t = Math.max(0, Math.min(dt, 0.1));
    const clean = this.filter.feed(y, t);
    this.smoothed = this.smoothed === null ? clean : this.smoothed + (clean - this.smoothed) * Math.min(1, t / SMOOTH);
    this.t += t;
    this.sinceSample += t;
    if (this.sinceSample < SAMPLE_EVERY && this.count > 0) return;
    this.sinceSample = 0;
    this.times[this.next] = this.t;
    this.heights[this.next] = this.smoothed;
    this.next = (this.next + 1) % SAMPLES;
    this.count = Math.min(SAMPLES, this.count + 1);
  }

  get eye(): number | null {
    return this.smoothed;
  }

  private extreme(window: number, high: boolean): number | null {
    let out: number | null = null;
    for (let i = 0; i < this.count; i++) {
      if (this.times[i]! < this.t - window) continue;
      const h = this.heights[i]!;
      if (out === null || (high ? h > out : h < out)) out = h;
    }
    return out;
  }

  /** The median of the samples of the last `window` seconds (null if none). */
  median(window: number): number | null {
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.times[i]! < this.t - window) continue;
      // Insertion into the sorted scratch (a handful of samples).
      let j = n++;
      const h = this.heights[i]!;
      while (j > 0 && this.scratch[j - 1]! > h) {
        this.scratch[j] = this.scratch[j - 1]!;
        j--;
      }
      this.scratch[j] = h;
    }
    if (n === 0) return null;
    return n % 2 === 1 ? this.scratch[(n - 1) / 2]! : (this.scratch[n / 2 - 1]! + this.scratch[n / 2]!) / 2;
  }

  get highest(): number | null {
    return this.extreme(HIGH_WINDOW, true);
  }

  get lowest(): number | null {
    return this.extreme(LOW_WINDOW, false);
  }
}

/**
 * 'standUp': crouched or sitting. 'standStill': the eye is moving up (a jump). 'sitFirst': the
 * posture setting is 'seated' and getting up has not been seen (the way out: sit for a moment, stand up).
 */
export type PressCheck = 'ok' | 'standUp' | 'standStill' | 'sitFirst';

/**
 * May the wait for sitting start? Only from a steady, standing eye: not crouched (within CROUCH of
 * the highest eye of the last HIGH_WINDOW seconds), not rising (within STEADY of the median of the
 * last STEADY_WINDOW seconds), and for a posture-'seated' player also seen getting up (SIT_DROP
 * above their lowest eye of the last LOW_WINDOW seconds).
 */
export function pressCheck(h: EyeHistory, postureSeated: boolean): PressCheck {
  const eye = h.eye;
  const high = h.highest;
  const low = h.lowest;
  const mid = h.median(STEADY_WINDOW);
  if (eye === null || high === null || low === null || mid === null) return 'standUp';
  if (eye > mid + STEADY) return 'standStill';
  if (eye < high - CROUCH) return 'standUp';
  if (postureSeated && eye < low + SIT_DROP) return 'sitFirst';
  return 'ok';
}

/** The height a press is measured from: the eye, or the recent median if that is lower (never the top of a movement). */
export function pressHeight(h: EyeHistory): number | null {
  const eye = h.eye;
  const mid = h.median(STEADY_WINDOW);
  if (eye === null || mid === null) return eye;
  return Math.min(eye, mid);
}

export type SeatState = 'waiting' | 'seated' | 'stood';

export class SeatWatch {
  private readonly filter: EyeFilter;
  private smoothed: number;
  private held = 0;
  private risen = 0;
  state: SeatState = 'waiting';
  /** The lowest smoothed eye height since sitting was confirmed (the seated baseline). */
  baseline = Infinity;

  /** pressEye: the smoothed eye height (rig space) when Drive was pressed, from a standing eye (pressCheck). */
  constructor(private readonly pressEye: number) {
    this.smoothed = pressEye;
    this.filter = new EyeFilter(pressEye);
  }

  /** The smoothed eye height now (metres, rig space). */
  get eye(): number {
    return this.smoothed;
  }

  /** One frame: the eye height (rig space) and the frame time. Returns the state after it. */
  feed(eyeY: number, dt: number): SeatState {
    const t = Math.max(0, Math.min(dt, 0.1));
    const clean = this.filter.feed(eyeY, t);
    this.smoothed += (clean - this.smoothed) * Math.min(1, t / SMOOTH);
    if (this.state === 'waiting') {
      this.held = this.smoothed <= this.pressEye - SIT_DROP ? this.held + t : 0;
      if (this.held >= SIT_HOLD) {
        this.state = 'seated';
        this.baseline = this.smoothed;
      }
      return this.state;
    }
    if (this.state === 'seated') {
      this.baseline = Math.min(this.baseline, this.smoothed);
      this.risen = this.smoothed > this.baseline + RISE ? this.risen + t : 0;
      if (this.risen >= RISE_HOLD) this.state = 'stood';
    }
    return this.state;
  }
}
