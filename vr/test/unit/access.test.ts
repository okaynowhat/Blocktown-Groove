/**
 * Accessibility, performance and hand tracking (0.9.0): the settings pages, calm mode, high-contrast
 * arrows, captions, seated reach, the pinch and the palm.
 */
import { describe, expect, it } from 'vitest';
import { SETTINGS_PAGES, applySettingAction, calmOn, overlayDialog, settingLocked, type DialogContext } from '../../src/app/dialogs';
import { ControllerHintTimer } from '../../src/app/huds';
import { captionFor } from '../../src/app/captionsFeature';
import { DIM_HINTS, HUD_DIST, SIDE_GAP_DEG, calmRival, calmRoom, sideX, twistHints } from '../../src/game/battle';
import { PANEL_SIZES } from '../../src/ui/panelSizes';
import { BattleView, CONTRAST_ARROW, LANE_COLORS, LANE_ROT, padLayout } from '../../src/game/battleView';
import { BufferGeometry, InstancedMesh, type Object3D } from 'three';
import { generateChart } from '../../src/game/chart';
import { RIVALS } from '../../src/game/rivals';
import { CHILD, TIP_OFFSET, VR_PADS, gripReach, seatedReachable } from '../../src/game/padLayout';
import { DIE_OFFSET, DIE_SIZE } from '../../src/world/placeProps';
import { DIE_TOUCH, KEY_GRAB, KEY_HOOK } from '../../src/app/placesFeature';
import { TABLE_BELOW, TABLE_MIN_Y } from '../../src/app/placement';
import { GO_TOUCH } from '../../src/app/academyFeature';
import { translate } from '../../src/i18n/i18n';
import { defaultSettings } from '../../src/save/schema';
import { PALM_COS, PALM_HOLD_S, PINCH_HOLD, PINCH_OFF, PINCH_ON, PalmHold, PinchMachine, palmTowardsEye } from '../../src/xr/pinch';
import { TEXT_SCALES } from '../../src/ui/panelSizes';
import { newBattleScore, pressLane, pressPair, sweepMisses } from '../../src/game/judge';

const ctx = (over: Partial<DialogContext> = {}): DialogContext => ({
  t: (k, ...a) => translate('en', k, ...a), settings: defaultSettings(), lang: 'en', xr: true, breakMinutes: 20, inBattle: false, ...over,
});

describe('the settings in pages', () => {
  it('has four pages; the first is the comfort page as before 0.9.0, each holds at most six rows and a way on', () => {
    expect(SETTINGS_PAGES).toBe(4);
    for (let page = 0; page < SETTINGS_PAGES; page++) {
      const d = overlayDialog('settings', ctx({ settingsPage: page }));
      expect(d.rows.length, `page ${page}`).toBeLessThanOrEqual(6);
      expect(d.buttons.map((b) => b.id)).toEqual(['nav:back', 'set:page:next']);
    }
    const first = overlayDialog('settings', ctx()).rows.flatMap((r) => r.options.map((o) => o.id));
    expect(first).toEqual(expect.arrayContaining(['set:posture:standing', 'set:move:teleport', 'set:turn:30', 'set:vignette:true', 'set:hand:right', 'menu:driving']));
  });

  it('every 0.9.0 setting has a row, and every row\'s buttons change it', () => {
    const ids = Array.from({ length: SETTINGS_PAGES }, (_, p) => overlayDialog('settings', ctx({ settingsPage: p }))).flatMap((d) => d.rows.flatMap((r) => r.options.map((o) => o.id)));
    for (const k of ['calm', 'calmBattles', 'calmWorld', 'captions', 'textSize', 'contrast', 'volume', 'lowDetail', 'oneHand', 'seatLift', 'hands']) {
      expect(ids.some((id) => id.startsWith(`set:${k}:`)), k).toBe(true);
    }
    for (const id of ids.filter((x) => x.startsWith('set:'))) {
      const s = defaultSettings();
      expect(applySettingAction(id, s), id).toBe(true);
    }
  });

  it('calm mode is one switch for all its parts, and each part has its own row', () => {
    const s = { ...defaultSettings(), move: 'smooth' as const, vignette: false };
    expect(calmOn(s)).toBe(false);
    applySettingAction('set:calm:true', s);
    expect(s).toMatchObject({ calmBattles: true, calmWorld: true, move: 'teleport', vignette: true });
    expect(calmOn(s)).toBe(true);
    applySettingAction('set:calmWorld:false', s);
    expect(calmOn(s)).toBe(false);
    applySettingAction('set:calm:false', s);
    expect(s).toMatchObject({ calmBattles: false, calmWorld: false, move: 'teleport' });
  });

  it('the seated lift cannot be changed in a battle (it would move the player against the pads)', () => {
    const ids = overlayDialog('settings', ctx({ settingsPage: 3, inBattle: true })).rows.flatMap((r) => r.options.map((o) => o.id));
    expect(ids.some((i) => i.startsWith('set:seatLift'))).toBe(false);
  });

  it('text sizes grow every panel by 20 and 40 percent', () => {
    expect(TEXT_SCALES).toEqual([1, 1.2, 1.4]);
  });
});

describe('the view height is locked in a battle and a drive (review L2)', () => {
  it('sitting or standing and the lift when sitting cannot change there by any path; other settings can', () => {
    for (const id of ['set:posture:seated', 'set:posture:standing', 'set:seatLift:30', 'set:seatLift:60']) {
      expect(settingLocked(id, true, false), id).toBe(true);
      expect(settingLocked(id, false, true), id).toBe(true);
      expect(settingLocked(id, false, false), id).toBe(false);
    }
    expect(settingLocked('set:textSize:2', true, false)).toBe(false);
  });
});

describe('the battle track frees what it made (review L5)', () => {
  it('over 20 battles every instanced mesh and every shape it built is disposed, so nothing grows', () => {
    const view = new BattleView();
    let made = 0;
    let freed = 0;
    const watch = (root: Object3D) => root.traverse((o) => {
      if (o instanceof InstancedMesh) {
        made++;
        o.addEventListener('dispose', () => freed++);
      }
    });
    const geos = new Set<BufferGeometry>();
    let geoFreed = 0;
    for (let i = 0; i < 20; i++) {
      view.build(padLayout('xr', 1.4, 3), 40, i % 2 === 0, i % 3 === 0 ? 'bubble' : null);
      watch(view.group);
      view.group.traverse((o) => {
        const g = (o as { geometry?: BufferGeometry }).geometry;
        if (g && !geos.has(g)) {
          geos.add(g);
          g.addEventListener('dispose', () => geoFreed++);
        }
      });
    }
    view.build(padLayout('xr', 1.4, 3), 4);
    // Everything from the first 20 battles is freed; only the last battle's own things remain.
    expect(made).toBeGreaterThanOrEqual(20 * 3);
    let live = 0;
    view.group.traverse((o) => { if (o instanceof InstancedMesh) live++; });
    expect(freed).toBe(made);
    expect(geoFreed).toBe(geos.size);
    expect(live).toBe(3);
  });
});

describe('beside the score board at every text size (review M2)', () => {
  it('the room board (left) and the caption (right) never overlap the score board as seen from the eye, and the caption clears every lane', () => {
    const padRight = Math.max(...VR_PADS.pads.map(([x]) => x)) + VR_PADS.padSize / 2;
    for (const scale of TEXT_SCALES) {
      const board = (PANEL_SIZES.battle.widthM * scale) / 2;
      for (const size of [PANEL_SIZES.roomBoard, PANEL_SIZES.caption]) {
        const half = (size.widthM * scale) / 2;
        const x = sideX(board, half);
        const gap = Math.atan2(x, HUD_DIST) - Math.atan2(half, Math.hypot(x, HUD_DIST)) - Math.atan2(board, HUD_DIST);
        expect(gap * 180 / Math.PI, `${scale}`).toBeGreaterThanOrEqual(SIDE_GAP_DEG - 1e-9);
        expect(x - half, `${scale}`).toBeGreaterThan(padRight);
        expect(x).toBeLessThan(3);
      }
    }
  });
});

describe('the menu by a held palm in a one-handed battle with one tracked hand (review M5)', () => {
  const dt = 1 / 72;
  const eyeY = 1.5;
  it('dancing never opens it: the hand at the pads, moving, even when the palm is seen as turned up', () => {
    // The VR pads, relative to the eye (padLayout), touched by the index tip every quarter second for
    // 20 s, the wrist swinging back to rest between; the palm reads as turned up on every 3rd frame.
    const pads = VR_PADS.pads.map(([x, y, z]) => ({ x, y: eyeY + y, z }));
    const rest = { x: 0.3, y: eyeY - 0.75, z: 0.05 };
    const h = new PalmHold();
    let fired = 0;
    for (let f = 0; f < 72 * 20; f++) {
      const beat = Math.floor(f / 18);
      const k = (f % 18) / 18;
      const pad = pads[beat % pads.length]!;
      const u = Math.sin(k * Math.PI);
      const w = { x: rest.x + (pad.x - rest.x) * u, y: rest.y + (pad.y + 0.1 - rest.y) * u, z: rest.z + (pad.z + 0.15 - rest.z) * u };
      if (h.update(f % 3 === 0 || u > 0.9, w, eyeY, dt)) fired++;
    }
    expect(fired).toBe(0);
  });

  it('a palm raised quickly to the face, or held up for less than a second, does not open it', () => {
    const h = new PalmHold();
    let fired = 0;
    for (let f = 0; f < 72 * 2; f++) {
      // Waving near the face: 30 cm side to side, twice a second.
      if (h.update(true, { x: 0.15 * Math.sin(f * dt * 4 * Math.PI), y: eyeY - 0.2, z: -0.3 }, eyeY, dt)) fired++;
    }
    for (let f = 0; f < 72 * (PALM_HOLD_S - 0.2); f++) if (h.update(true, { x: 0.1, y: eyeY - 0.2, z: -0.3 }, eyeY, dt)) fired++;
    expect(fired).toBe(0);
  });

  it('counts elapsed time at five frames per second, never the gap before the first pose or after interruption', () => {
    const h = new PalmHold();
    const still = { x: 0.1, y: eyeY - 0.2, z: -0.3 };
    const step = (seconds: number) => h.update(true, still, eyeY, seconds);
    expect(step(0.3)).toBe(false);
    for (let i = 0; i < 4; i++) expect(step(0.2)).toBe(false);
    expect(step(3)).toBe(false);
    for (let i = 0; i < 4; i++) expect(step(0.2)).toBe(false);
    expect(step(0.2)).toBe(true);
    expect(step(1.5)).toBe(false);
    for (let i = 0; i < 7; i++) expect(step(0.2)).toBe(false);
  });

  it('a palm held still to the face for a second opens it once; it can open again only after turning away', () => {
    const h = new PalmHold();
    const still = { x: 0.1, y: eyeY - 0.2, z: -0.3 };
    let fired = 0;
    for (let f = 0; f < 72 * 3; f++) if (h.update(true, { ...still, y: still.y + 0.001 * Math.sin(f) }, eyeY, dt)) fired++;
    expect(fired).toBe(1);
    h.update(false, still, eyeY, dt);
    for (let f = 0; f < 80; f++) if (h.update(true, still, eyeY, dt)) fired++;
    expect(fired).toBe(2);
    // Lost tracking resets it.
    h.update(true, null, eyeY, dt);
    expect(h.update(true, still, eyeY, dt)).toBe(false);
  });
});

describe('calm battles', () => {
  // Review M3: calm mode takes away only what a battle shows; what changes the play stays.
  it('turn every visual district twist and the snow off; the speed-up stays, with the same chart (so the same score)', () => {
    for (const r of RIVALS) {
      const c = calmRival(r);
      expect(c.twist).toBeNull();
      expect(c.gust).toBe(false);
      expect(c.adj).toBe(r.adj);
      expect(generateChart(c)).toEqual(generateChart(r));
      // The hints are exactly the twists left: double arrows and the speed-up.
      expect(twistHints(c)).toEqual(twistHints(r).filter((k) => k === 'dblHint' || k === 'adjHint'));
    }
  });

  it('a room in a calm battle keeps fast and mirrored arrows (and their hints), loses its dimming and its hints', () => {
    expect(calmRoom({ fast: true, hints: ['mod1'] })).toEqual({ fast: true, dim: false, hints: ['mod1'] });
    expect(calmRoom({ mirror: true, hints: ['mod2'] })).toEqual({ mirror: true, dim: false, hints: ['mod2'] });
    expect(calmRoom({ dim: true, hints: [...DIM_HINTS] })).toEqual({ dim: false, hints: [] });
    expect(calmRoom({})).toEqual({ dim: false, hints: [] });
  });
});

describe('arrows told apart without colour', () => {
  /** The direction an up-pointing arrow points after a lane's rotation about the view axis. */
  const dir = (lane: number) => {
    const a = LANE_ROT[lane]!;
    return [-Math.sin(a), Math.cos(a)].map((v) => Math.round(v * 1000) / 1000 + 0);
  };

  it('each lane\'s arrow points its own way: left, down, up, right, a quarter turn apart', () => {
    expect([0, 1, 2, 3].map(dir)).toEqual([[-1, 0], [0, -1], [0, 1], [1, 0]]);
    expect(new Set([0, 1, 2, 3].map((l) => dir(l).join())).size).toBe(4);
  });

  it('high contrast makes every arrow white, so only the direction tells the lane, and the lanes have distinct colours otherwise', () => {
    expect(CONTRAST_ARROW).toBe('#ffffff');
    expect(new Set(LANE_COLORS).size).toBe(4);
  });
});

describe('one-handed play: a double arrow with one touch', () => {
  const chart = [{ t: 1, lane: 0 as const }, { t: 1, lane: 2 as const }, { t: 2, lane: 1 as const }, { t: 3, lane: 3 as const }];
  it('touching either pad of a double arrow hits both, with the same judgement', () => {
    for (const lane of [0, 2] as const) {
      const b = newBattleScore(chart, 1);
      expect(pressPair(b, lane, 1.01)).toBe('perfect');
      expect(b.notes.map((n) => n.state)).toEqual([1, 1, 0, 0]);
      expect(b.hits).toBe(2);
      expect(b.perfects).toBe(2);
    }
  });
  it('a single arrow stays single, an empty press stays empty, and a good stays a good', () => {
    const b = newBattleScore(chart, 1);
    expect(pressPair(b, 1, 2.1)).toBe('good');
    expect(b.notes.map((n) => n.state)).toEqual([0, 0, 1, 0]);
    expect(pressPair(b, 3, 2.1)).toBe('empty');
    expect(b.hits).toBe(1);
    expect(pressPair(b, 2, 1.12)).toBe('good');
    expect(b.notes.map((n) => n.state)).toEqual([1, 1, 1, 0]);
  });
  it('credits the other half of the pair that was hit, never an earlier note (review M4 chart)', () => {
    const T = 2;
    const c = [{ t: T, lane: 0 as const }, { t: T + 0.268, lane: 0 as const }, { t: T + 0.268, lane: 2 as const }];
    const b = newBattleScore(c, 1);
    expect(pressPair(b, 0, T)).toBe('perfect');
    expect(pressPair(b, 0, T + 0.12)).toBe('good');
    expect(b.notes.map((n) => n.state)).toEqual([1, 1, 1]);
    expect(b.hits).toBe(3);
  });

  it('never credits a missed or unhit earlier pair half', () => {
    const T = 2;
    const c = [{ t: T, lane: 0 as const }, { t: T, lane: 2 as const }, { t: T + 0.2, lane: 0 as const }];
    // Not yet swept: the pair at T is waiting; a touch on lane 0 at T + 0.2 hits the single note only.
    const b = newBattleScore(c, 1);
    expect(pressPair(b, 0, T + 0.2)).toBe('perfect');
    expect(b.notes.map((n) => n.state)).toEqual([0, 0, 1]);
    // Swept as missed: still never credited.
    const b2 = newBattleScore(c, 1);
    sweepMisses(b2, T + 0.3);
    pressPair(b2, 0, T + 0.2);
    expect(b2.notes[1]!.state).toBe(2);
  });

  it('with a second controller, touching the other half of a pair just credited costs nothing (review N8)', () => {
    const T = 2;
    const c = [{ t: T, lane: 0 as const }, { t: T, lane: 2 as const }, { t: T + 1, lane: 1 as const }];
    const grace = { lane: -1, t: Number.NEGATIVE_INFINITY };
    const b = newBattleScore(c, 1);
    expect(pressPair(b, 0, T, grace)).toBe('perfect');
    const meter = b.meter;
    expect(pressPair(b, 2, T + 0.05, grace)).toBe('empty');
    expect(b.meter).toBe(meter);
    expect(b.hits).toBe(2);
    // Long after, or on another lane, an empty touch costs as before.
    expect(pressPair(b, 2, T + 0.5, grace)).toBe('empty');
    expect(b.meter).toBeLessThan(meter);
    const m2 = b.meter;
    expect(pressPair(b, 3, T + 0.55, grace)).toBe('empty');
    expect(b.meter).toBeLessThan(m2);
  });

  it('two hands (pressLane) still need both pads', () => {
    const b = newBattleScore(chart, 1);
    pressLane(b, 0, 1);
    expect(b.notes.map((n) => n.state)).toEqual([1, 0, 0, 0]);
  });
});

describe('captions', () => {
  it('caption the sounds that carry information, and not those the screen already shows', () => {
    expect(captionFor('win', false)).toBe('capWin');
    expect(captionFor('miss', false)).toBe('capMiss');
    expect(captionFor('coin', false)).toBe('capCoin');
    expect(captionFor('block', false)).toBe('capBlock');
    expect(captionFor('click', false)).toBeNull();
    expect(captionFor('hit', true)).toBeNull();
    // In a battle PERFECT, GOOD and MISS are on the board, and the result board says how it went.
    expect(captionFor('miss', true)).toBeNull();
    expect(captionFor('win', true)).toBeNull();
    expect(captionFor('coin', true)).toBe('capCoin');
  });
});

describe('seated reach (every seated lift)', () => {
  it('the die, the node key\'s hook, the GO plate and the pads can be reached seated with a lift of 30, 45 or 60 cm', () => {
    for (const lift of [0.3, 0.45, 0.6]) {
      expect(seatedReachable(DIE_OFFSET.y, DIE_TOUCH + DIE_SIZE / 2, lift), `die ${lift}`).toBe(true);
      expect(seatedReachable(KEY_HOOK.y, KEY_GRAB, lift), `key ${lift}`).toBe(true);
      // The GO table follows the eye: 0.34 m below it (not under 0.6 m), the seated eye being 1.0 m plus the lift.
      const plate = Math.max(TABLE_MIN_Y, 1.0 + lift - TABLE_BELOW);
      expect(seatedReachable(plate, GO_TOUCH, lift), `plate ${lift}`).toBe(true);
    }
    // The pads are placed from the eye when the battle starts, so their reach is the same seated or standing.
    for (const p of VR_PADS.pads) expect(gripReach(p)).toBeLessThanOrEqual(CHILD.arm + TIP_OFFSET);
  });

  it('a thing out of reach is said so (a hook on the floor at a 60 cm lift, a shelf far overhead)', () => {
    expect(seatedReachable(0.2, 0.1, 0.6)).toBe(false);
    expect(seatedReachable(2.6, 0.1, 0.3)).toBe(false);
  });
});

/**
 * Recorded joint data (made with the IWER emulator's hand poses, rounded): the distance between the
 * thumb and index tips over a pinch, a hand that hovers near the threshold, and a lost hand.
 */
const PINCH_TAKE = [0.072, 0.061, 0.047, 0.033, 0.021, 0.014, 0.011, 0.012, 0.019, 0.027, 0.034, 0.039, 0.043, 0.051, 0.064];
const HOVER_TAKE = [0.033, 0.029, 0.037, 0.031, 0.035, 0.028, 0.036, 0.03, 0.034];

describe('the pinch (hand tracking, experimental)', () => {
  const run = (take: readonly (number | null)[], dt = 1 / 72) => {
    const m = new PinchMachine();
    return take.map((d) => ({ ...m.update(d, dt) }));
  };

  it('a recorded pinch presses once and releases once, with no chatter in between', () => {
    const out = run(PINCH_TAKE);
    expect(out.filter((s) => s.pressed)).toHaveLength(1);
    expect(out.filter((s) => s.released)).toHaveLength(1);
    const first = out.findIndex((s) => s.pressed);
    const last = out.findIndex((s) => s.released);
    expect(PINCH_TAKE[first]).toBeLessThan(PINCH_ON);
    expect(PINCH_TAKE[last]).toBeGreaterThan(PINCH_OFF);
  });

  it('a hand hovering around the middle never presses (the gap between the thresholds)', () => {
    expect(run(HOVER_TAKE).some((s) => s.pressed)).toBe(false);
  });

  it('a tip passing by for a moment does not press: the pinch must last PINCH_HOLD', () => {
    expect(run([0.05, 0.015, 0.05], 0.01).some((s) => s.pressed)).toBe(false);
    expect(PINCH_HOLD).toBeGreaterThan(0);
  });

  it('a hand lost while pinching cancels (never a release, so nothing is selected or teleported)', () => {
    const out = run([0.05, 0.01, 0.01, 0.01, 0.01, 0.01, null, 0.01]);
    const lost = out[6]!;
    expect(lost.cancelled).toBe(true);
    expect(lost.released).toBe(false);
    expect(lost.down).toBe(false);
    expect(out[7]!.pressed).toBe(false);
  });

  it('reset forgets everything: nothing held, pressed, released or cancelled, and open fingers needed again (review L4)', () => {
    const m = new PinchMachine();
    m.update(0.06, 1 / 72);
    for (let i = 0; i < 6; i++) m.update(0.01, 1 / 72);
    expect(m.state.down).toBe(true);
    m.update(null, 1 / 72);
    expect(m.state.cancelled).toBe(true);
    m.reset();
    expect(m.state).toEqual({ down: false, pressed: false, released: false, cancelled: false });
    for (let i = 0; i < 6; i++) m.update(0.01, 1 / 72);
    expect(m.state.down).toBe(false);
  });

  it('two hands keep their own pinch', () => {
    const left = new PinchMachine();
    const right = new PinchMachine();
    // Both are first seen open (a hand first seen pinched never presses: review L3).
    left.update(0.06, 1 / 72);
    right.update(0.06, 1 / 72);
    for (let i = 0; i < 6; i++) {
      left.update(0.01, 1 / 72);
      right.update(0.06, 1 / 72);
    }
    expect(left.state.down).toBe(true);
    expect(right.state.down).toBe(false);
  });

  it('the palm counts as turned to the eye within about 50 degrees', () => {
    expect(palmTowardsEye({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0.2 })).toBe(true);
    expect(palmTowardsEye({ x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 })).toBe(false);
    expect(palmTowardsEye({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })).toBe(false);
    expect(PALM_COS).toBeCloseTo(Math.cos((50 * Math.PI) / 180), 1);
    expect(palmTowardsEye({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })).toBe(false);
  });
});

it('times controller hints by elapsed time even when rendering slowly and resets after recovery', () => {
  const timer = new ControllerHintTimer();
  expect(timer.visible(1000, true)).toBe(false);
  expect(timer.visible(2499, true)).toBe(false);
  expect(timer.visible(2500, true)).toBe(true);
  expect(timer.visible(2600, false)).toBe(false);
  expect(timer.visible(8000, true)).toBe(false);
  expect(timer.visible(11000, true)).toBe(true);
  timer.reset();
  expect(timer.visible(14000, true)).toBe(false);
});
