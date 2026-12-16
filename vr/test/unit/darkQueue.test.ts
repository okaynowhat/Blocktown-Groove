/**
 * The dark queue (0.6.0 review 2): work that must happen while the view is black, owned by one
 * small state machine. Random sequences of what a player and the game can do (exit, menu, pause and
 * resume, headset off and on, break, stand-up, recentre, another tab, a player switch, leaving VR,
 * driving switched off, a job that throws) against the real comfort fade, checking that:
 *  (a) every queued job runs once or is called off once (never lost, never twice);
 *  (b) the view is never left black: after the work it fades in, and the watchdog brings it back
 *      after about 2 s of black that nobody owns, also for fades that are not the queue's;
 *  (c) getting out (the exit job) runs within a bounded time, whatever else happened;
 *  (e) a menu asked for is opened or, only when play ends, called off: never silently dropped;
 *  and that work only runs while the view is black.
 */
import { describe, expect, it } from 'vitest';
import { Object3D } from 'three';
import { Comfort, OWNED_LIMIT, SNAP_HOLD, WATCHDOG } from '../../src/xr/comfort';
import { DarkQueue } from '../../src/app/darkQueue';
import { makeRng } from '../../src/core/rng';

interface Tracked {
  key: string;
  ran: number;
  cancelled: number;
  addedAt: number;
  ranAt: number;
  darkWhenRun: boolean;
}

function world(seed: number) {
  const comfort = new Comfort(new Object3D());
  const q = new DarkQueue(comfort);
  const errors: unknown[] = [];
  q.onError = (e) => errors.push(e);
  return { comfort, q, errors, rng: makeRng(seed) };
}

describe('the dark queue', () => {
  it('runs work only in the dark, in order, then fades back in and gives the fade back', () => {
    const { comfort, q } = world(1);
    const order: string[] = [];
    q.add({ key: 'exit', run: () => { order.push(`exit ${comfort.dark}`); return 'lit'; }, cancel: () => undefined });
    q.add({ key: 'menu:menu', run: () => { order.push(`menu ${comfort.dark}`); return 'lit'; }, cancel: () => undefined });
    q.add({ key: 'exit', run: () => { order.push('second exit'); return 'lit'; }, cancel: () => undefined });
    expect(q.state).toBe('darkening');
    expect(comfort.owned).toBe(true);
    for (let k = 0; k < 20; k++) {
      comfort.update(1 / 72, 0, true, false);
      q.tick();
    }
    expect(order).toEqual(['exit true', 'menu true']);
    expect(q.state).toBe('idle');
    expect(comfort.owned).toBe(false);
    expect(comfort.darkness).toBeLessThan(0.01);
  });

  it('a menu opening (which clears fades) cannot clear the fade work is waiting for', () => {
    const { comfort, q } = world(2);
    let ran = false;
    q.add({ key: 'exit', run: () => { ran = true; return 'lit'; }, cancel: () => undefined });
    comfort.update(1 / 72, 0, true, false);
    comfort.reset();
    for (let k = 0; k < 20; k++) {
      comfort.update(1 / 72, 0, true, false);
      q.tick();
    }
    expect(ran).toBe(true);
  });

  it('a job that throws is reported, the others still run, and the view comes back', () => {
    const { comfort, q, errors } = world(3);
    let after = false;
    q.add({ key: 'a', run: () => { throw new Error('boom'); }, cancel: () => undefined });
    q.add({ key: 'b', run: () => { after = true; return 'lit'; }, cancel: () => undefined });
    for (let k = 0; k < 40; k++) {
      comfort.update(1 / 72, 0, true, false);
      q.tick();
    }
    expect(errors.length).toBe(1);
    expect(after).toBe(true);
    expect(comfort.darkness).toBeLessThan(0.01);
  });

  it('the watchdog brings the view back after about 2 s of black that nobody owns (also fades that are not the queue\'s)', () => {
    const { comfort } = world(4);
    comfort.fadeOut();
    let t = 0;
    while (t < 5 && (t < 0.5 || comfort.darkness > 0.01)) {
      comfort.update(1 / 72, 0, true, false);
      t += 1 / 72;
    }
    expect(comfort.darkness).toBeLessThan(0.01);
    expect(t).toBeLessThan(WATCHDOG + 0.5);
    expect(t).toBeGreaterThan(WATCHDOG);
  });

  it('two owners: the view stays black until the last one gives it back (a respawn waiting while the queue finishes)', () => {
    const { comfort, q } = world(5);
    comfort.claim('respawn', true);
    comfort.fadeOut();
    q.add({ key: 'adopt', run: () => 'lit', cancel: () => undefined });
    for (let k = 0; k < 30; k++) {
      comfort.update(1 / 72, 0, true, false);
      q.tick();
    }
    // The queue has finished and asked to fade in, but the respawn still owns the dark.
    expect(q.pending).toBe(false);
    expect(comfort.darkness).toBeGreaterThan(0.99);
    comfort.claim('respawn', false);
    comfort.fadeIn();
    for (let k = 0; k < 30; k++) comfort.update(1 / 72, 0, true, false);
    expect(comfort.darkness).toBeLessThan(0.01);
  });

  it('calling the queue off while it is idle does not give back a respawn\'s claim (review 4, LOW 7)', () => {
    const { comfort, q } = world(11);
    comfort.claim('respawn', true);
    comfort.fadeOut();
    for (let k = 0; k < 20; k++) comfort.update(1 / 72, 0, true, false);
    q.cancelAll();
    for (let k = 0; k < 30; k++) comfort.update(1 / 72, 0, true, false);
    expect(comfort.owned).toBe(true);
    expect(comfort.darkness).toBeGreaterThan(0.99);
  });

  it('after the watchdog let the queue go, the queue finishing cannot give back a respawn\'s new claim (review 4, LOW 7)', () => {
    const { comfort, q } = world(12);
    q.add({ key: 'exit', run: () => 'lit', cancel: () => undefined });
    // The queue's fade stuck dark (no tick) past OWNED_LIMIT: the watchdog lets it go.
    comfort.fadeOut();
    for (let t = 0; t < OWNED_LIMIT + 0.5; t += 1 / 72) comfort.update(1 / 72, 0, true, false);
    expect(comfort.owned).toBe(false);
    comfort.claim('respawn', true);
    comfort.fadeOut();
    for (let k = 0; k < 30; k++) {
      comfort.update(1 / 72, 0, true, false);
      q.tick();
    }
    expect(q.pending).toBe(false);
    expect(comfort.owned).toBe(true);
    expect(comfort.darkness).toBeGreaterThan(0.99);
  });

  it('an owner taking the fade twice holds one claim, and one give-back frees it', () => {
    const { comfort } = world(13);
    comfort.claim('respawn', true);
    comfort.claim('respawn', true);
    comfort.claim('respawn', false);
    expect(comfort.owned).toBe(false);
  });

  it('a snap to black holds about 0.15 s before fading back in, so it reads as a short fade, not a blink', () => {
    const { comfort } = world(6);
    comfort.snapBlack();
    comfort.fadeIn();
    let black = 0;
    for (let k = 0; k < 72 && comfort.darkness >= 0.99; k++) {
      comfort.update(1 / 72, 0, true, false);
      if (comfort.darkness >= 0.99) black += 1 / 72;
    }
    expect(black).toBeGreaterThanOrEqual(SNAP_HOLD - 1 / 72);
    expect(black).toBeLessThan(SNAP_HOLD + 0.05);
  });

  it('an owner that never gives the fade back is let go after OWNED_LIMIT (the view is never left black)', () => {
    const { comfort } = world(7);
    comfort.claim('respawn', true);
    comfort.fadeOut();
    let t = 0;
    while (t < OWNED_LIMIT + 2 && (t < 0.5 || comfort.darkness > 0.01)) {
      comfort.update(1 / 60, 0, true, false);
      t += 1 / 60;
    }
    expect(comfort.darkness).toBeLessThan(0.01);
    expect(comfort.owned).toBe(false);
  });

  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('random sequence %i: nothing lost, nothing twice, never left black, exit and menus always done', (seed) => {
    const { comfort, q, rng } = world(seed);
    const jobs: Tracked[] = [];
    let frame = 0;
    let blackFor = 0;
    let lastExitAsk = -1;
    const ask = (key: string, opts: { throws?: boolean; handled?: boolean } = {}) => {
      if (q.has(key)) return;
      const j: Tracked = { key, ran: 0, cancelled: 0, addedAt: frame, ranAt: -1, darkWhenRun: false };
      jobs.push(j);
      q.add({
        key,
        run: () => {
          j.ran++;
          j.ranAt = frame;
          j.darkWhenRun = comfort.dark;
          if (opts.throws) throw new Error(`job ${key}`);
          return opts.handled ? 'handled' : 'lit';
        },
        cancel: () => { j.cancelled++; },
      });
    };
    const events = ['exit', 'menu', 'pause', 'resume', 'off', 'on', 'break', 'stand', 'recentre', 'adopt', 'switch', 'leaveVr', 'settingOff', 'throw', 'teleport', 'nothing'];
    for (frame = 0; frame < 1500; frame++) {
      const e = events[Math.floor(rng() * events.length)]!;
      if (rng() < 0.3) {
        if (e === 'exit' || e === 'settingOff') {
          ask('exit');
          if (lastExitAsk < 0) lastExitAsk = frame;
        } else if (e === 'menu' || e === 'break') ask(`menu:${e}`);
        else if (e === 'pause' || e === 'off') comfort.reset();
        else if (e === 'stand') ask('stand');
        else if (e === 'recentre') ask('reseat');
        else if (e === 'adopt' || e === 'switch') ask('adopt', { handled: rng() < 0.5 });
        else if (e === 'throw') ask(`throw${frame % 3}`, { throws: true });
        else if (e === 'leaveVr' && rng() < 0.2) {
          q.cancelAll();
          lastExitAsk = -1;
        } else if (e === 'teleport') comfort.fadeOut();
      }
      const dt = rng() * 0.1;
      comfort.update(dt, 0, true, false);
      q.tick();
      if (lastExitAsk >= 0 && !q.has('exit')) lastExitAsk = -1;
      // (c) a waiting exit never waits long: the fade takes a twelfth of a second, frames here up to 0.1 s.
      if (lastExitAsk >= 0) expect(frame - lastExitAsk).toBeLessThan(30);
      // (b) never black for long with nothing to do.
      blackFor = comfort.darkness >= 0.99 && !q.pending ? blackFor + dt : 0;
      expect(blackFor).toBeLessThan(WATCHDOG + 0.25);
    }
    // Let it settle with no more events.
    for (let k = 0; k < 400; k++) {
      comfort.update(1 / 72, 0, true, false);
      q.tick();
    }
    for (const j of jobs) {
      // (a) and (e): each job ran once or was called off once, and ran only in the dark.
      expect(j.ran + j.cancelled, `${j.key} added at ${j.addedAt}`).toBe(1);
      if (j.ran) expect(j.darkWhenRun).toBe(true);
    }
    expect(q.pending).toBe(false);
    // (b) the view is back.
    expect(comfort.darkness).toBeLessThan(0.01);
  });
});
