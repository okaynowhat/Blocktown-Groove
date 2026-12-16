/**
 * Work that must happen while the view is black (C3): the car stopping and the player being moved
 * (getting out, standing up, a recentred view, another tab's progress), and a menu asked for while
 * the car moves. One small state machine owns the fade while anything waits:
 *
 *   idle      --add-->            darkening  (claims the fade, fades out)
 *   darkening --add-->            darkening  (queued in order; the same key is not queued twice)
 *   darkening --tick, black-->    running    (beforeRun, then every job in order, each guarded)
 *   running   --add-->            running    (runs in the same pass, still black)
 *   running   --done-->           idle       (gives the fade back and fades in, unless a job hands
 *                                             the light to its own owner, such as a respawn)
 *   darkening --cancelAll-->      idle       (play ends: every job's cancel runs, the fade comes back)
 *
 * While it owns the fade nothing else can clear it (Comfort.claim), so no job is left waiting
 * for a dark that never comes. A job that throws is reported and the others still run; the view
 * always comes back (the finally), and Comfort's watchdog brings it back if anything else ever
 * leaves it black. Pure logic over a small fade interface, tested in test/unit/darkQueue.test.ts.
 */

import type { FadeOwner } from '../xr/comfort';

export interface FadePort {
  readonly dark: boolean;
  fadeOut(): void;
  fadeIn(): void;
  claim(owner: FadeOwner, on: boolean): void;
}

/** How a job ends: 'lit' fades back in; 'handled' means its own owner brings the light back. */
export type JobEnd = 'lit' | 'handled';

export interface DarkJob {
  /** Jobs with the same key are not queued twice (two exit presses are one exit). */
  key: string;
  run: () => JobEnd;
  /** Play ended before it ran: leave things in a defined state. */
  cancel: () => void;
}

export type DarkState = 'idle' | 'darkening' | 'running';

export class DarkQueue {
  private jobs: DarkJob[] = [];
  private current: DarkState = 'idle';
  /** Called once it is black, before the jobs (the car stops there). */
  beforeRun: () => void = () => undefined;
  /** A job that threw (it is reported, never left half done in the dark). */
  onError: (e: unknown) => void = (e) => console.error('dark job failed', e);

  constructor(private readonly fade: FadePort) {}

  get state(): DarkState {
    return this.current;
  }

  /** Is any work waiting for the dark (or running in it)? */
  get pending(): boolean {
    return this.current !== 'idle';
  }

  has(key: string): boolean {
    return this.jobs.some((j) => j.key === key);
  }

  /** Queues work for the dark, after anything already waiting, and starts the fade. */
  add(job: DarkJob): void {
    if (this.has(job.key)) return;
    this.jobs.push(job);
    if (this.current === 'idle') {
      this.current = 'darkening';
      this.fade.claim('queue', true);
      this.fade.fadeOut();
    }
  }

  /** Every frame, menu open or not: once it is black, the work runs. */
  tick(): void {
    if (this.current !== 'darkening') return;
    if (!this.fade.dark) {
      this.fade.fadeOut();
      return;
    }
    this.current = 'running';
    let handled = false;
    try {
      this.guard(() => this.beforeRun());
      while (this.jobs.length > 0) {
        const job = this.jobs.shift()!;
        this.guard(() => {
          if (job.run() === 'handled') handled = true;
        });
      }
    } finally {
      this.current = 'idle';
      this.fade.claim('queue', false);
      if (!handled) this.fade.fadeIn();
    }
  }

  /** Play ended: nothing more waits for the dark. Each job's cancel runs; the view comes back. */
  cancelAll(): void {
    const jobs = this.jobs;
    this.jobs = [];
    this.current = 'idle';
    this.fade.claim('queue', false);
    this.fade.fadeIn();
    for (const j of jobs) this.guard(() => j.cancel());
  }

  private guard(f: () => void): void {
    try {
      f();
    } catch (e) {
      this.onError(e);
    }
  }
}
