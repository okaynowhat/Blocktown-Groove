// End-to-end checks for 0.6.0: driving (experimental). Off unless switched on; the warning; getting
// in, driving a block, meeting something (an eased stop), turning in steps; every stop the player did
// not ease into happens in the dark (the menu, the way out, the break, standing up, another player or
// another tab); nothing else while driving; budgets in every district.
// Run with the rest by run.mjs, or alone: E2E_ONLY=vehicles (E2E_PART=off|desktop|et|players|budgets|vrLock|vr|vrRandom|vrBudgets).
//
// 0.6.0 ships driving for a computer screen only: inside a headset it is locked (VR_DRIVING in
// src/game/drive.ts). The checks that drive in VR stay here and run again once it is set true; while
// it is false they are skipped with a printed line, and vrLock checks the lock itself.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const IDS = ['down', 'shore', 'frost', 'hills', 'neon', 'cloud', 'desert', 'volcano', 'coral', 'star'];
/** An angle brought into -pi to pi. */
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const flags = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
const ALL_WON = {
  items: flags(['cap', 'shades', 'jacket', 'shoes', 'crown', 'straw', 'lei', 'palm', 'sandals', 'shell', 'beanie', 'scarf', 'parka', 'skates', 'icecrown'], true),
  done: flags(['r', 's', 'f', 'h', 'e', 'k', 'd', 'w', 'u', 'x'].flatMap((p) => [`${p}1`, `${p}2`, `${p}3`, p === 'r' ? 'boss' : `${p}boss`]), true),
};
/** The cells under Downtown's first 2D car (tile 28,22): a 0.5.0 block there keeps that car away. */
const BLOCK_ON_CAR0 = [57, 0, 45];

/** A player who has won Downtown, with driving switched on or off. */
function player({ drive = false, d = 0, posture = 'standing', ni = 4, ...over } = {}) {
  return {
    ni, look: { skin: 1, hair: 2, hairc: 3, shirt: 1, pants: 2 },
    settings: { posture, move: 'teleport', turn: 30, vignette: true, hand: 'right', drive },
    coins: 60, blocks: 10, d,
    items: flags(['cap', 'shades', 'jacket', 'shoes', 'crown'], true), owned: {}, wear: {},
    done: flags(['r1', 'r2', 'r3', 'boss'], true), best: {},
    crownSeen: flags(IDS, true), ...over,
  };
}
/** A format 5 save with these players (the first one playing). */
function saveWith(over = {}, lang = 'en', more = [null, null]) {
  return JSON.stringify({ fmt: 5, lang, cur: 0, slots: [player(over), ...more], chest: null });
}

export async function vehicleTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, press, base, BUDGET } = h;
  /**
   * VR_DRIVING as the page under test has it (its test hook), cross-checked against the source it
   * should have been built from: if they differ the bundle is stale, and the run stops.
   */
  let vrDrivingSeen = null;
  const vrDrivingNow = async () => {
    if (vrDrivingSeen !== null) return vrDrivingSeen;
    const { context, page } = await newPage();
    await load(page, saveWith());
    const inPage = await page.evaluate(() => window.__btg.snapshot().drive.vrDriving);
    await context.close();
    const inSource = /export const VR_DRIVING = true;/.test(readFileSync(join(h.root, 'src/game/drive.ts'), 'utf8'));
    if (typeof inPage !== 'boolean' || inPage !== inSource) throw new Error(`VR_DRIVING is ${inPage} in the page but ${inSource} in src/game/drive.ts: rebuild`);
    vrDrivingSeen = inPage;
    return inPage;
  };
  /** Runs a part that drives in VR, or says it is skipped (and how many checks it holds) while VR driving is locked. */
  const vrDrivingPart = (name, fn, checksPerRun = 1) => async () => {
    if (await vrDrivingNow()) return fn();
    const n = (fn.toString().match(/\bcheck\(/g) ?? []).length * checksPerRun;
    console.log(`skipped: VR driving locked (${name}, ${n} checks)`);
    skipped.push([name, n]);
  };
  const skipped = [];

  const load = async (page, text) => {
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, text);
    await page.goto(base);
    await page.waitForSelector('.slots');
  };
  const stored = (page, slot = 0) => page.evaluate((i) => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[i], slot);
  const drive = async (page) => (await snap(page)).drive;
  const menu = async (page, id) => {
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click(`[data-id="${id}"]`);
    await sleep(250);
  };
  const resume = async (page) => {
    for (let i = 0; i < 3 && (await snap(page)).overlay; i++) {
      await page.keyboard.press('Escape');
      await sleep(400);
    }
  };
  const peak = (page) => page.evaluate(() => window.__btg.darkPeak());
  const litJumps = (page) => page.evaluate(() => window.__btg.litJumps());
  /** The car's top speed and largest speed changes per second while the view was lit, from where it actually went. */
  const seen = (page) => page.evaluate(() => window.__btg.driveSeen());
  /** The cars standing now (each with its stable id, its 2D index). */
  /** Steps the game at 1/72 s a frame (as a Quest 2), so a slow software renderer does not draw a whole fade in one frame. */
  const headsetPace = (page, on) => page.evaluate((v) => window.__btg.fixedStep(v ? 1 / 72 : null), on);
  const cars = (page) => page.evaluate(() => window.__btg.cars().filter((c) => c.standing));
  /** Car `id` (standing or not). */
  const carById = async (page, id) => (await page.evaluate(() => window.__btg.cars())).find((c) => c.id === id);
  /** Stands beside parked car i (on its left, else its right, behind or in front), looking at it; the drive must be offered. */
  const besideCar = async (page, i = 0) => {
    const car = await carById(page, i);
    if (!car || !car.standing) throw new Error(`car ${i} is not parked: ${JSON.stringify(car)}`);
    const s = Math.sin(car.yaw);
    const k = Math.cos(car.yaw);
    for (const [a, l] of [[-2.2, 0], [2.2, 0], [0, 2.6], [0, -2.6]]) {
      const x = car.x + a * k + l * s;
      const z = car.z - a * s + l * k;
      if (await page.evaluate(([x, z]) => window.__btg.blockedAt(x, z), [x, z])) continue;
      const frame = await page.evaluate(([x, z, cx, cz]) => {
        window.__btg.warpTo(x, z);
        window.__btg.look(Math.atan2(-(cx - x), -(cz - z)), -0.25);
        return window.__btg.snapshot().frames;
      }, [x, z, car.x, car.z]);
      // A software renderer may still be showing the previous position after a fixed delay.
      await waitFor(page, f => window.__btg.snapshot().frames > f, frame);
      if ((await snap(page)).drive.offer) return car;
    }
    throw new Error(`no free spot beside car ${i} where the drive is offered: ${JSON.stringify(await snap(page).then((s) => ({ talk: s.talk, drive: s.drive, activity: s.activity })))}`);
  };
  /** Desktop: gets into car i, through the warning if it comes. */
  const getIn = async (page, i) => {
    await besideCar(page, i);
    await page.keyboard.press('KeyE');
    // A warning can appear a frame after the keydown, or the player may already have seen it.
    await waitFor(page, () => {
      const s = window.__btg.snapshot();
      return s.overlay === 'driveWarn' || s.drive.phase === 'driving';
    });
    const warned = (await snap(page)).overlay === 'driveWarn';
    if (warned) await page.click('[data-id="car:warnYes"]');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'driving');
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().drive.car.yaw, -0.15));
    await sleep(200);
    return warned;
  };
  /** Records the driven car and the view every 20 ms until `recorded`. */
  const record = (page) => page.evaluate(() => {
    window.__drv = [];
    const t0 = performance.now();
    window.__drvTimer = setInterval(() => {
      const s = window.__btg.snapshot();
      window.__drv.push({ t: performance.now() - t0, car: s.drive.car, phase: s.drive.phase, overlay: s.overlay, dark: s.darkness, yaw: s.yaw, vignette: s.vignette });
    }, 20);
  });
  const recorded = (page) => page.evaluate(() => {
    clearInterval(window.__drvTimer);
    return window.__drv;
  });

  // ---------- off by default: no cars, nothing mentions driving as a thing to do ----------
  async function offTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith());
    await play(page);
    const s0 = await snap(page);
    check('driving is off: no parked car is there, and no car is offered', s0.drive.on === false && s0.drive.parked === 0 && !s0.drive.offer && (await cars(page)).length === 0);
    await page.evaluate(() => {
      window.__btg.warpTo(57, 45);
      window.__btg.look(0, 0);
    });
    await sleep(300);
    const before = (await snap(page)).head;
    await page.keyboard.press('KeyE');
    await sleep(400);
    const after = await snap(page);
    check('with driving off, E where a car would stand does nothing (no car, no warning, no move)',
      after.overlay === null && after.activity === 'none' && after.drive.phase === 'none' && after.head.x === before.x && after.head.z === before.z);
    await menu(page, 'menu:news');
    // Every page of What's new, from the first (0.9.0 and 0.8.0 since 0.9.0) to the last.
    let news = await page.textContent('.dialog-box');
    for (let k = 0; k < 4 && !(await page.isDisabled('[data-id="news:page:1"]')); k++) {
      await page.click('[data-id="news:page:1"]');
      await sleep(200);
      news += ` | ${await page.textContent('.dialog-box')}`;
    }
    check('with driving off, no page of What\'s new presents driving: one neutral line that an experimental option is off (review 7; every page since 0.7.0)',
      !/driv|car\b|cars/i.test(news) && news.includes('off') && news.includes('Six more districts'), news.slice(0, 200));
    await resume(page);
    // Switching driving on while standing where a car would park: that car stays away, the view stays clear (review 4).
    await menu(page, 'menu:settings');
    await page.click('[data-id="menu:driving"]');
    await page.click('[data-id="set:drive:true"]');
    await sleep(200);
    await resume(page);
    await menu(page, 'menu:news');
    // Since 0.9.0 the first page is 0.9.0 and 0.8.0, the second 0.7.0's districts, the third the driving lines.
    await page.click('[data-id="news:page:1"]');
    await sleep(200);
    await page.click('[data-id="news:page:1"]');
    await sleep(200);
    const newsOn = await page.textContent('.dialog-box');
    check('with driving on, What\'s new lists the driving lines, marked experimental', newsOn.includes('experimental') && /driv/i.test(newsOn), newsOn.slice(0, 120));
    await resume(page);
    await sleep(300);
    const on = await snap(page);
    const list = await cars(page);
    check('switching driving on while standing on a car\'s place: that car stays away, the others park, nothing dims the view (review 4)',
      list.length === 5 && !list.some((c) => Math.hypot(c.x - 57, c.z - 45) < 0.1) && on.darkness < 0.05, `${list.length} cars, darkness ${on.darkness.toFixed(2)}`);
    // Once the player has stepped clear of it, that car is back (review 3, finding 3).
    await page.evaluate(() => window.__btg.warpTo(57, 52));
    await sleep(800);
    check('the car left out for standing on its place is back once the player is clear of it', (await cars(page)).length === 6);
    // DJ Zone's dancers never stand inside a parked car, from the start (review 12).
    if (!await page.evaluate(() => window.__btg.goNear('event'))) throw new Error('No free ground beside DJ Zone');
    // Moving the rig and finding the nearest character happen on separate frames.
    await waitFor(page, () => window.__btg.snapshot().talk === 'event');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().zone !== null, undefined, 4000);
    const standing = await cars(page);
    let inCar = 0;
    for (let k = 0; k < 15; k++) {
      const ds = await page.evaluate(() => window.__btg.dancers());
      for (const d of ds) {
        for (const c of standing) {
          const dx = d.x - c.x;
          const dz = d.z - c.z;
          if (Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < 0.75 && Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) < 1.3) inCar++;
        }
      }
      await sleep(200);
    }
    check('DJ Zone\'s dancers start and walk outside every parked car (review 12)', inCar === 0, `${inCar} dancer positions inside a car`);
    check('no console errors (driving off)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- desktop: the setting and its warning, in, a block, a stop, a turn, the menu, out ----------
  async function desktopTest(lang) {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith({}, lang));
    const startWarn = await page.textContent('.drive-warn');
    const sizes = await page.evaluate(() => [getComputedStyle(document.querySelector('.drive-warn')).fontSize, getComputedStyle(document.querySelector('.safety li')).fontSize]);
    check(`${lang}: the start screen has the driving switch, off, with the warning next to it, as large as the other text (review 19)`,
      (await page.getAttribute('[data-set="drive"][data-value="false"]', 'aria-pressed')) === 'true' && startWarn.length > 60 && sizes[0] === sizes[1], `${startWarn.slice(0, 60)} (${sizes.join(' vs ')})`);
    await play(page);
    await menu(page, 'menu:settings');
    await page.click('[data-id="menu:driving"]');
    await sleep(300);
    const page1 = await page.textContent('.dialog-box');
    await shot(page, `v-${lang}-setting`);
    check(`${lang}: the Driving (experimental) page warns in plain words next to the switch`,
      (await snap(page)).overlay === 'driving' && page1.includes(lang === 'en' ? 'still being tested' : 'alles katsetatakse'), page1.slice(0, 160));
    await page.click('[data-id="set:drive:true"]');
    // The setting is debounced, so wait for the storage write, even on a slow renderer.
    await waitFor(page, () => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[0].settings.drive === true);
    check(`${lang}: switching it on is saved for this player`, (await stored(page)).settings.drive === true);
    await resume(page);
    const list = await cars(page);
    check(`${lang}: with driving on, Downtown's six 2D cars are parked`, list.length === 6, JSON.stringify(list.map((c) => [c.x, c.z])));
    if (lang !== 'en') {
      await besideCar(page, 0);
      await shot(page, `v-${lang}-offer`);
      await page.keyboard.press('KeyE');
      await waitFor(page, () => window.__btg.snapshot().overlay === 'driveWarn');
      await shot(page, `v-${lang}-warning`);
      await page.click('[data-id="car:warnYes"]');
      await waitFor(page, () => window.__btg.snapshot().drive.phase === 'driving');
      await page.evaluate(() => window.__btg.look(window.__btg.snapshot().drive.car.yaw, -0.15));
      await sleep(300);
      await shot(page, `v-${lang}-cockpit`);
      await page.keyboard.press('KeyE');
      await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none', undefined, 8000);
      await sleep(400);
      await shot(page, `v-${lang}-exit`);
      check(`${lang}: no console errors (driving)`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await context.close();
      return;
    }
    const car0 = await besideCar(page, 0);
    const offerSeen = await page.evaluate(() => window.__btg.inView('carOffer'));
    check('beside a parked car a panel offers a drive, in plain view in front of the player, outside the car (review 8)',
      (await drive(page)).offer && offerSeen.visible && offerSeen.dist > 0.5 && offerSeen.dist < 1.7
      && !(await page.evaluate(() => { const v = window.__btg.panelAt('carOffer'); return window.__btg.blockedAt(v.x, v.z); })), JSON.stringify(offerSeen));
    await shot(page, 'v-en-offer');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'driveWarn');
    const warn = await page.textContent('.dialog-box');
    const primary = await page.getAttribute('.dialog-box button.primary', 'data-id');
    check('the first time this session, getting in shows the warning first, with "Not now" as the highlighted choice and in-car wording (review 19)',
      warn.includes('experimental') && warn.includes('tell a grown-up') && !warn.includes('before you switch it on') && primary === 'car:warnNo' && (await drive(page)).phase === 'none', `${warn.slice(0, 100)} (${primary})`);
    await shot(page, 'v-en-warning');
    await page.click('[data-id="car:warnNo"]');
    await sleep(300);
    check('"Not now" leaves the player on foot', (await snap(page)).activity === 'none' && (await drive(page)).phase === 'none');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'driveWarn');
    await page.click('[data-id="car:warnYes"]');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'driving');
    const in0 = await snap(page);
    check('"Drive" seats the player in the car: the drive activity, the cockpit, the car\'s place', in0.activity === 'drive' && in0.drive.cockpit
      && Math.hypot(in0.head.x - car0.x, in0.head.z - car0.z) < 0.01);
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().drive.car.yaw, -0.15));
    await sleep(300);
    await shot(page, 'v-en-cockpit');
    check('while driving no one offers a talk, and the goal line says it is driving', in0.talk === null && (await page.textContent('.goal')).includes('experimental'));

    // Nothing else while driving, whatever asks for it (review: feature paths).
    const coins = in0.coins;
    for (const id of ['fee:0', 'battle:story:r2', 'battle:free:r1', 'node:carry', 'guide:go:1', 'zone:start', 'hunt:start', 'acad:open', 'place:hut:roll']) {
      await page.evaluate((a) => window.__btg.act(a), id);
      await sleep(100);
    }
    await sleep(300);
    const x0 = await snap(page);
    check('while driving no battle, delivery, event, travel, node carrying or place starts, whatever asks for it',
      x0.activity === 'drive' && !x0.battle && !x0.delivery && !x0.nodeCarried && x0.district === 'down' && x0.coins === coins && x0.overlay === null && x0.drive.phase === 'driving',
      JSON.stringify({ activity: x0.activity, battle: x0.battle, delivery: x0.delivery, overlay: x0.overlay, node: x0.nodeCarried, district: x0.district, coins: [coins, x0.coins], phase: x0.drive.phase }));

    // A block forward: W for two seconds, then let go.
    await seen(page);
    await page.keyboard.down('KeyW');
    await sleep(2000);
    await page.keyboard.up('KeyW');
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed === 0, undefined, 6000);
    const r1 = await seen(page);
    const c1 = (await drive(page)).car;
    const moved = Math.hypot(c1.x - car0.x, c1.z - car0.z);
    const along = -(c1.x - car0.x) * Math.sin(car0.yaw) - (c1.z - car0.z) * Math.cos(car0.yaw);
    check('W drives the car forward along its facing, and letting go stops it', moved > 3 && Math.abs(along - moved) < 0.01 && c1.speed === 0 && c1.yaw === car0.yaw, `${moved.toFixed(2)} m`);
    check('the car keeps its limits, measured from where it went each frame: at most 3 m/s, speeding up and slowing at most 7.5 m/s²',
      r1.top <= 3 + 1e-6 && r1.top > 2.5 && r1.up <= 7.5 + 1e-3 && r1.down <= 7.5 + 1e-3,
      `top ${r1.top.toFixed(2)} m/s, up ${r1.up.toFixed(2)}, down ${r1.down.toFixed(2)} m/s²`);
    const placed = (await snap(page)).placed;
    await page.mouse.click(640, 500);
    await sleep(300);
    check('while driving nothing is built', (await snap(page)).placed === placed);

    // A turn at a stop; none at speed.
    await page.keyboard.press('KeyD');
    await waitFor(page, yaw => window.__btg.snapshot().drive.car.yaw !== yaw, car0.yaw, 2500).catch(() => undefined);
    const c2 = (await drive(page)).car;
    check('D turns the car one step of 30 degrees (at a stop)', Math.abs(c2.yaw - (car0.yaw - Math.PI / 6)) < 1e-6, `${c2.yaw.toFixed(3)}`);
    await page.keyboard.down('KeyW');
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 2.2, undefined, 6000).catch(() => undefined);
    const fast = (await drive(page)).car;
    await page.keyboard.press('KeyA');
    const tappedAt = (await snap(page)).frames;
    await waitFor(page, f => window.__btg.snapshot().frames > f, tappedAt);
    const c3 = (await drive(page)).car;
    const slow = await page.evaluate(() => document.querySelector('.hud-toast:not([hidden])')?.textContent);
    check('above walking pace the car does not turn, and the desktop HUD says to slow down',
      fast.speed > 2 && Math.abs(c3.yaw - c2.yaw) < 1e-9 && slow === 'Slow down to turn.', `${fast.speed.toFixed(2)} m/s, ${slow}`);
    // The menu while moving: black first, the car stops there, then the menu (review 1).
    await headsetPace(page, true);
    await seen(page);
    await peak(page);
    const moving = (await drive(page)).car.speed;
    await page.keyboard.press('Escape');
    await page.keyboard.up('KeyW');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu', undefined, 15000);
    const m = await drive(page);
    const mSeen = await seen(page);
    const mPeak = await peak(page);
    await headsetPace(page, false);
    check('the menu while moving: the view goes black at once, the car stops there, then the menu opens (no stop in a lit view)',
      moving > 1 && m.car.speed === 0 && m.phase === 'driving' && mPeak > 0.99 && mSeen.down <= 7.5 + 1e-3, `${moving.toFixed(2)} m/s before, peak ${mPeak.toFixed(2)}, lit slowing ${mSeen.down.toFixed(2)}`);
    await resume(page);

    // The break reminder waits while the car moves and opens once it has stopped (review 1).
    await page.keyboard.down('KeyW');
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 1, undefined, 4000).catch(() => undefined);
    await page.evaluate(() => window.__btg.breakDue());
    await sleep(500);
    const b0 = await snap(page);
    await page.keyboard.up('KeyW');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'break', undefined, 4000).catch(() => undefined);
    const b1 = await snap(page);
    check('the break reminder waits while the car moves (or until it stops), and is not lost', (b0.overlay === null || b0.drive.car.speed === 0) && b1.overlay === 'break' && b1.drive.car.speed === 0,
      `moving: ${b0.overlay}, stopped: ${b1.overlay}`);
    await page.click('[data-id="break:ok"]');
    await sleep(300);
    // Never deferred for ever: a minute overdue while the car keeps moving, it stops in the dark and opens (review 4).
    await page.keyboard.down('KeyW');
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 1, undefined, 4000).catch(() => undefined);
    await headsetPace(page, true);
    await seen(page);
    await peak(page);
    await page.evaluate(() => window.__btg.breakDue(61));
    await waitFor(page, () => window.__btg.snapshot().overlay === 'break', undefined, 15000).catch(() => undefined);
    const ob = await snap(page);
    const obSeen = await seen(page);
    await headsetPace(page, false);
    await page.keyboard.up('KeyW');
    check('a break reminder a minute overdue while the car keeps moving: black, the car stops, the reminder opens (still holding W)',
      ob.overlay === 'break' && ob.drive.car.speed === 0 && (await peak(page)) > 0.99 && obSeen.down <= 7.5 + 1e-3, `overlay ${ob.overlay}, lit slowing ${obSeen.down.toFixed(2)}`);
    await page.click('[data-id="break:ok"]');
    await sleep(300);

    // Meeting something: W held until the car stops by itself, eased, in a lit view (no emergency).
    await seen(page);
    await peak(page);
    await page.keyboard.down('KeyW');
    let stopped = null;
    for (let k = 0; k < 80 && !stopped; k++) {
      await sleep(250);
      const c = (await drive(page)).car;
      if (c.speed === 0 && k > 4) stopped = c;
    }
    await sleep(600);
    const still = (await drive(page)).car;
    await page.keyboard.up('KeyW');
    const r2 = await seen(page);
    const p2 = await peak(page);
    check('driving into something: the car eases to a stop short of it (never faster than 7.5 m/s², no bounce, no fade) and stays stopped while W is held',
      stopped !== null && still.speed === 0 && Math.hypot(still.x - stopped.x, still.z - stopped.z) < 1e-6 && r2.down <= 7.5 + 1e-3 && r2.top > 1 && p2 < 0.5,
      `stopped ${stopped ? `at ${stopped.x.toFixed(1)}, ${stopped.z.toFixed(1)}` : 'never'}, lit slowing at most ${r2.down.toFixed(2)} m/s², peak ${p2.toFixed(2)}`);
    await shot(page, 'v-en-stopped');

    // The way out: E. Black at once, out beside the car.
    await peak(page);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.01, undefined, 8000);
    const out = await snap(page);
    const parked = await cars(page);
    const inside = parked.some((c) => {
      const dx = out.head.x - c.x;
      const dz = out.head.z - c.z;
      const s = Math.sin(c.yaw);
      const k = Math.cos(c.yaw);
      return Math.abs(dx * k - dz * s) < 0.75 + 0.2 && Math.abs(dx * s + dz * k) < 1.3 + 0.2;
    });
    check('E gets out behind a fade: on foot beside the car, outside every car',
      (await peak(page)) > 0.99 && out.activity === 'none' && !out.drive.cockpit && !inside, `head ${out.head.x.toFixed(1)}, ${out.head.z.toFixed(1)}`);
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw, -0.3));
    await sleep(300);
    await shot(page, 'v-en-exit');
    const mine = await carById(page, 0);
    check('the car just left stays parked (shown, blocking), and no car is missing (review 2)',
      mine.standing && parked.length === 6 && await page.evaluate((c) => window.__btg.blockedAt(c.x, c.z), mine)
      && !(await page.evaluate((c) => window.__btg.canPlaceAt(Math.floor(c.x), 0, Math.floor(c.z)), mine)), JSON.stringify(mine));
    // And back into the very same car.
    await getIn(page, 0);
    const again = await drive(page);
    check('the player can get back into the car they just left (review 2)', again.phase === 'driving' && Math.hypot(again.car.x - mine.x, again.car.z - mine.z) < 1e-6);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none', undefined, 8000);

    // Put the cars back (review 18), then in again (no second warning), then driving switched off from the menu.
    await menu(page, 'menu:settings');
    await page.click('[data-id="menu:driving"]');
    await page.click('[data-id="cars:home"]');
    await sleep(200);
    await resume(page);
    const home = await cars(page);
    check('"Put the cars back" parks every car at its 2D place again', home.length === 6 && Math.hypot((await carById(page, 0)).x - car0.x, (await carById(page, 0)).z - car0.z) < 1e-9);
    // A car is never left walling someone in: stopped right beside a character, it goes back to its last proper place (review 18).
    await getIn(page, 1);
    const who = (await page.evaluate(() => window.__btg.people())).find((p) => p.key === 'r1') ?? (await page.evaluate(() => window.__btg.people()))[0];
    await page.evaluate((w) => window.__btg.placeCar(w.x + 1.6, w.z, Math.PI / 2), who);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none', undefined, 8000);
    const back = await carById(page, 1);
    const home1 = home.find((c) => c.id === 1);
    check('a car left right beside a character goes back to its last proper place (here its 2D place), in the dark',
      back.standing && Math.hypot(back.x - home1.x, back.z - home1.z) < 1e-6 && Math.hypot(back.x - who.x, back.z - who.z) > 3, `car at ${back.x.toFixed(1)}, ${back.z.toFixed(1)}; ${who.key} at ${who.x.toFixed(1)}, ${who.z.toFixed(1)}`);
    const warnedAgain = await getIn(page, 1);
    check('the warning shows once per session for this player', !warnedAgain && (await snap(page)).overlay === null && (await drive(page)).phase === 'driving');
    // In a car, the driving page says to get out to put the cars back, and has no button that would do nothing (finding 7).
    await menu(page, 'menu:settings');
    await page.click('[data-id="menu:driving"]');
    await sleep(200);
    const inCarPage = await page.textContent('.dialog-box');
    check('in a car the driving page has no "Put the cars back" button, and says to get out first', !(await page.$('[data-id="cars:home"]')) && inCarPage.includes('get out of the car first'), inCarPage.slice(-80));
    await resume(page);
    // Every frame's update failing (a bug) while getting out: the dark work still runs and the view comes back (S1).
    await page.evaluate(() => window.__btg.failSteps(true));
    await page.evaluate(() => window.__btg.act('car:exit'));
    await sleep(1200);
    const fs = await snap(page);
    await page.evaluate(() => window.__btg.failSteps(false));
    await sleep(300);
    check('with every feature update failing, getting out still happens in the dark and the view comes back (S1)', fs.drive.phase === 'none' && fs.darkness < 0.05, JSON.stringify({ phase: fs.drive.phase, dark: fs.darkness }));
    // (The failing frames reported one error on purpose.)
    for (let k = errors.length - 1; k >= 0; k--) if (errors[k].includes('frame update failed')) errors.splice(k, 1);
    await getIn(page, 1);
    await menu(page, 'menu:settings');
    await page.click('[data-id="menu:driving"]');
    await page.click('[data-id="set:drive:false"]');
    await sleep(200);
    await resume(page);
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none', undefined, 8000);
    const off = await snap(page);
    check('switching driving off in a car: the player gets out once the menu closes, and the cars are gone', off.activity === 'none' && off.drive.parked === 0
      && (await stored(page)).settings.drive === false);
    check('no console errors (driving)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- players: a block on a car's place, a player switch, a new player in an old slot ----------
  async function playersTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith({ drive: true, placed: { down: [BLOCK_ON_CAR0], shore: [], frost: [], hills: [] } }, 'en', [player({ drive: true, ni: 7 }), null]));
    await play(page);
    const a = await cars(page);
    check('a car whose 2D place holds a saved block is not parked there; the others are (review 3)', a.length === 5 && !a.some((c) => Math.hypot(c.x - 57, c.z - 45) < 0.1), `${a.length} cars`);
    // Warned and driving as this player, then switch to the second player from the menu while driving.
    await getIn(page, 1);
    await menu(page, 'menu:profiles');
    await page.click('[data-id="profile:play:1"]');
    await sleep(800);
    await resume(page);
    await sleep(300);
    const b = await snap(page);
    const bCars = await cars(page);
    check('a player switch while driving: on foot, the posture kept, and the new player\'s cars checked against the new player\'s blocks (review 3)',
      b.slot === 1 && b.drive.phase === 'none' && b.activity === 'none' && bCars.length === 6 && (await stored(page, 0)).settings.posture === 'standing', `${bCars.length} cars`);
    await besideCar(page, 0);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'driveWarn');
    check('the other player gets the warning the first time too', (await snap(page)).overlay === 'driveWarn');
    await page.click('[data-id="car:warnNo"]');
    await sleep(200);
    // Back to the start screen; the first player is deleted and a new one made in the same slot (review 9).
    await menu(page, 'menu:exit');
    await page.waitForSelector('.slots');
    await page.click('[data-slot-act="choose"][data-slot="0"]');
    await sleep(200);
    // The current player cannot delete themselves in the menu, but can on the start screen once another is chosen.
    await page.click('[data-slot-act="choose"][data-slot="1"]');
    await sleep(200);
    await page.click('[data-slot-act="delete"][data-slot="0"]');
    await page.click('[data-slot-act="confirm"][data-slot="0"]');
    await sleep(200);
    await page.click('[data-slot-act="new"][data-slot="0"]');
    await sleep(300);
    await page.click('details.comfort > summary');
    await page.click('[data-set="drive"][data-value="true"]');
    await play(page);
    await sleep(300);
    await besideCar(page, 1);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'driveWarn');
    check('a new player in a slot whose old player was warned is warned too (by player, not slot)', (await snap(page)).overlay === 'driveWarn' && (await snap(page)).slot === 0);
    check('no console errors (driving players)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- desktop budgets while driving, in every district ----------
  async function budgetsTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    // Every district, the six of 0.7.0 included: desktop driving works there too.
    for (const d of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      await load(page, saveWith({ drive: true, d, ...ALL_WON }));
      await play(page);
      await getIn(page, 0);
      await page.keyboard.down('KeyW');
      await sleep(1500);
      const st = await page.evaluate(() => window.__btg.stats());
      await page.keyboard.up('KeyW');
      check(`${IDS[d]}: driving stays within ${BUDGET.desktopDrawCalls} draw calls, ${BUDGET.desktopTriangles} triangles and ${BUDGET.cpuMsPerFrame} ms of our CPU time per frame (desktop)`,
        st.calls <= BUDGET.desktopDrawCalls && st.triangles <= BUDGET.desktopTriangles && st.cpuMs <= BUDGET.cpuMsPerFrame,
        `${st.calls} calls, ${st.triangles} triangles, cpu ${st.cpuMs.toFixed(2)} ms, frame ${st.frameMs.toFixed(1)} ms (software GL)`);
      if (d > 0) await shot(page, `v-en-${IDS[d]}-driving`);
    }
    check('no console errors (driving budgets)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- VR ----------
  const enterVr = async (page) => {
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(800);
  };
  const stickTo = (page, x, y) => page.evaluate(([x, y]) => window.__iwer.controllers.right.updateAxes('thumbstick', x, y), [x, y]);
  /** VR: beside car i, A, and Drive on the warning if it comes; waits until seated and lit. */
  /**
   * The emulated headset sits down (the eye 0.35 m lower) or stands up again. The game sees sitting
   * from the eye height, so a test sits after getting in and stands before getting into another car.
   */
  const sitting = new WeakMap();
  const sitDown = async (page) => {
    if (sitting.get(page)) return;
    sitting.set(page, true);
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y - 0.35, window.__iwer.position.z));
  };
  const standUp = async (page) => {
    if (!sitting.get(page)) return;
    sitting.set(page, false);
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y + 0.35, window.__iwer.position.z));
    // (The game smooths the eye height: a press counts once the eye is seen up again.)
    await sleep(600);
  };
  /** VR: standing beside car i, A, and Drive on the warning if it comes; then sits; waits until sitting is seen and the view is lit. */
  const vrGetIn = async (page, i, sit = true) => {
    // Already driving: nothing to do but sit, if asked.
    if ((await snap(page)).drive.phase === 'driving') {
      if (sit) await sitDown(page);
      return;
    }
    await standUp(page);
    await besideCar(page, i);
    await press(page, 'right', 'a-button');
    await sleep(300);
    if ((await snap(page)).overlay === 'driveWarn') {
      if (!(await aim(page, 'right', 'vrDialog', 'car:warnYes'))) throw new Error('could not point at Drive');
    }
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'driving' && window.__btg.snapshot().darkness < 0.01, undefined, 5000);
    await page.evaluate(() => window.__iwer.controllers.right.position.set(0.25, 0.9, -0.2));
    if (!sit) return;
    await sitDown(page);
    await waitFor(page, () => window.__btg.snapshot().drive.gate === 'seated' && window.__btg.snapshot().darkness < 0.01, undefined, 5000);
  };

  async function vrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle(), { uploads: true });
    await load(page, saveWith({ drive: true }, 'en', [player({ drive: true, ni: 7 }), null]));
    await enterVr(page);
    await besideCar(page, 0);
    check('VR: beside a parked car the drive is offered (seated only)', (await drive(page)).offer);
    await shot(page, 'v-vr-offer');
    // Pressing Drive while sitting (or crouching) is refused: "Stand up, then press Drive." (review 4, Medium 2).
    await sitDown(page);
    await sleep(800);
    await press(page, 'right', 'a-button');
    await sleep(300);
    const seatedPress = await snap(page);
    check('VR: Drive pressed while sitting: refused with a message (no warning, not in the car) (review 4, Medium 2)',
      seatedPress.drive.phase === 'none' && seatedPress.overlay === null && seatedPress.drive.toast, JSON.stringify({ phase: seatedPress.drive.phase, overlay: seatedPress.overlay, toast: seatedPress.drive.toast }));
    await standUp(page);
    // A teleport being aimed is called off by getting in (review 11).
    await stickTo(page, 0, -1);
    await sleep(300);
    const aimed = (await snap(page)).aiming;
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'driveWarn');
    await stickTo(page, 0, 0);
    await sleep(300);
    await shot(page, 'v-vr-warning');
    await peak(page);
    await litJumps(page);
    if (!(await aim(page, 'right', 'vrDialog', 'car:warnYes'))) throw new Error('could not point at Drive');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'driving', undefined, 5000);
    await waitFor(page, () => window.__btg.snapshot().darkness < 0.01, undefined, 3000);
    const in0 = await snap(page);
    const car0 = in0.drive.car;
    const [pk0, j0] = [await peak(page), await litJumps(page)];
    check('VR: getting in fades to black, seats the player (the seated height for the drive only, nothing saved) facing the car\'s front, and fades back in; no jump in a lit view',
      pk0 > 0.99 && in0.drive.cockpit && in0.drive.posture === 'standing' && (await stored(page)).settings.posture === 'standing' && Math.abs(angle(in0.yaw - car0.yaw)) < 0.05 && j0 === 0,
      `yaw ${in0.yaw.toFixed(2)} for a car facing ${car0.yaw.toFixed(2)}; peak ${pk0.toFixed(2)}, lit jumps ${j0}, posture ${in0.drive.posture}`);
    check('VR: a teleport aimed when getting in is called off (review 11)', aimed !== null && in0.aiming === null && !in0.teleporting, `aimed ${aimed}`);
    await page.evaluate(() => window.__iwer.controllers.right.position.set(0.25, 0.9, -0.2));
    await shot(page, 'v-vr-cockpit');
    const st0 = await page.evaluate(() => window.__btg.stats());
    check(`VR: in the car, within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`, st0.calls <= BUDGET.vrDrawCalls && st0.triangles <= BUDGET.vrTriangles,
      `${st0.calls} calls, ${st0.triangles} triangles`);

    // Drive pressed standing (as the panel says): the car will not move until sitting is seen (the eye
    // down 0.25 m for half a second), and the dashboard says to sit down now; then it drives.
    await stickTo(page, 0, -1);
    await sleep(1200);
    await stickTo(page, 0, 0);
    const notSat = await drive(page);
    check('VR: Drive pressed standing, not sat down yet: the car does not move, and the dashboard says "Now sit down on a chair." (reviews 3 and 4)',
      notSat.gate === 'waiting' && Math.hypot(notSat.car.x - car0.x, notSat.car.z - car0.z) < 1e-9 && notSat.line === 'Now sit down on a chair.', JSON.stringify({ gate: notSat.gate, line: notSat.line }));
    await peak(page);
    await litJumps(page);
    await sitDown(page);
    await waitFor(page, () => window.__btg.snapshot().drive.gate === 'seated' && window.__btg.snapshot().darkness < 0.01, undefined, 5000).catch(() => undefined);
    const sat = await drive(page);
    check('VR: once sitting is seen the line goes and the cockpit moves to the seated eye in the dark; no lit jump',
      sat.gate === 'seated' && sat.line === null && (await peak(page)) > 0.99 && (await litJumps(page)) === 0, JSON.stringify({ gate: sat.gate, line: sat.line }));

    // The stick drives; the vignette shows while moving (review 13).
    await seen(page);
    await record(page);
    await stickTo(page, 0, -1);
    await sleep(1500);
    const st1 = await page.evaluate(() => window.__btg.stats());
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed === 0, undefined, 6000);
    await sleep(500);
    const run = await recorded(page);
    const r = await seen(page);
    const c1 = (await drive(page)).car;
    const yaws = run.filter((s) => s.car).map((s) => s.yaw);
    const vig = run.filter((s) => s.car && s.car.speed > 2).map((s) => s.vignette);
    check('VR: the stick drives the car forward, the view goes with it with no turn, within the limits',
      Math.hypot(c1.x - car0.x, c1.z - car0.z) > 2 && Math.max(...yaws) - Math.min(...yaws) < 0.01 && r.top <= 3 + 1e-6 && r.up <= 7.5 + 1e-3 && r.down <= 7.5 + 1e-3,
      `${Math.hypot(c1.x - car0.x, c1.z - car0.z).toFixed(2)} m, top ${r.top.toFixed(2)} m/s, up ${r.up.toFixed(2)}, down ${r.down.toFixed(2)}`);
    check('VR: driving stays within the budget (both eyes)', st1.calls <= BUDGET.vrDrawCalls && st1.triangles <= BUDGET.vrTriangles, `${st1.calls} calls, ${st1.triangles} triangles`);
    check('VR: the vignette is strong while the car moves (at least as strong as walking\'s) and gone once it has stopped',
      vig.length > 3 && Math.min(...vig.slice(3)) > 0.6 && (await snap(page)).vignette < 0.05, `while moving ${vig.slice(3).map((v) => v.toFixed(2)).join(' ')}`);
    // A sideways flick: one step.
    const y0 = (await snap(page)).yaw;
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      c.updateAxes('thumbstick', 1, 0);
      await new Promise((r) => setTimeout(r, 200));
      c.updateAxes('thumbstick', 0, 0);
    });
    await sleep(300);
    const s2 = await snap(page);
    check('VR: a sideways flick turns the car and the view one step of 30 degrees, at once (no smooth turn)',
      Math.abs(s2.drive.car.yaw - (c1.yaw - Math.PI / 6)) < 1e-6 && Math.abs(angle(s2.yaw - y0) + Math.PI / 6) < 0.05, `view ${y0.toFixed(2)} to ${s2.yaw.toFixed(2)}`);
    // A message while driving goes on the dashboard, not into the street (review 5).
    await stickTo(page, 0, -1);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 2.2, undefined, 3000).catch(() => undefined);
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      c.updateAxes('thumbstick', 1, -1);
      await new Promise((r) => setTimeout(r, 200));
      c.updateAxes('thumbstick', 0, -1);
    });
    const t1 = await drive(page);
    check('VR: a message while driving ("Slow down to turn") shows on the dashboard, and no world toast shows', (t1.line ?? '').includes('Slow') && !t1.toast, JSON.stringify({ line: t1.line, toast: t1.toast }));
    // Headset off while moving: paused at once (allowed), the car stopped.
    await sleep(300);
    await page.evaluate(() => window.__iwer.updateVisibilityState('hidden'));
    await sleep(400);
    const off = await snap(page);
    await stickTo(page, 0, 0);
    check('VR: taking the headset off pauses the game and stops the car', off.overlay === 'paused' && off.drive.car.speed === 0 && off.vignette < 0.5, JSON.stringify(off.drive.car));
    await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
    await sleep(300);
    await press(page, 'right', 'b-button');
    await sleep(300);
    // The menu (B) while moving: black first, stop, menu (review 1).
    await stickTo(page, 0, -1);
    await sleep(800);
    const moving = (await drive(page)).car.speed;
    await headsetPace(page, true);
    await seen(page);
    await peak(page);
    await press(page, 'right', 'b-button');
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu', undefined, 15000);
    const m = await snap(page);
    const mSeen = await seen(page);
    await headsetPace(page, false);
    check('VR: the menu while moving goes black at once, the car stops in the dark, then the menu fades in',
      moving > 0.5 && m.overlay === 'menu' && m.drive.car.speed === 0 && (await peak(page)) > 0.99 && mSeen.down <= 7.5 + 1e-3, `${moving.toFixed(2)} m/s before`);
    await press(page, 'right', 'b-button');
    await sleep(300);
    // High 1 of review 2: A (get out) and then B (menu) within the fade, the car at rest. Both happen,
    // in that order, in the dark; nothing is left waiting, and the player can act afterwards.
    await litJumps(page);
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      c.updateButtonValue('a-button', 1);
      await wait(40);
      c.updateButtonValue('a-button', 0);
      await wait(10);
      c.updateButtonValue('b-button', 1);
      await wait(40);
      c.updateButtonValue('b-button', 0);
    });
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu' && window.__btg.snapshot().darkness < 0.05, undefined, 4000).catch(() => undefined);
    const ab = await snap(page);
    check('VR: A then B within the fade (at rest): out of the car and the menu open, the view lit, nothing waiting, no lit jump (review 2, High 1)',
      ab.overlay === 'menu' && ab.drive.phase === 'none' && ab.darkness < 0.05 && (await litJumps(page)) === 0, JSON.stringify({ overlay: ab.overlay, phase: ab.drive.phase, dark: ab.darkness }));
    await press(page, 'right', 'b-button');
    await vrGetIn(page, 0);
    // B then A while moving: the menu opens in the dark, then the player is moved out beside the car
    // in the same dark pass: the menu comes along, in front of them (review 4, Low 5).
    await stickTo(page, 0, -1);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 1, undefined, 3000).catch(() => undefined);
    // (Headset pace, so the fade takes frames as on a headset and A lands while the view is still darkening.)
    await headsetPace(page, true);
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      c.updateButtonValue('b-button', 1);
      await wait(40);
      c.updateButtonValue('b-button', 0);
      await wait(10);
      c.updateButtonValue('a-button', 1);
      await wait(40);
      c.updateButtonValue('a-button', 0);
    });
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu' && window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.05, undefined, 5000).catch(() => undefined);
    const ba = await snap(page);
    const baView = await page.evaluate(() => window.__btg.inView('vrDialog'));
    await headsetPace(page, false);
    check('VR: B then A while moving: the menu opened in the dark, then out of the car; the menu is in front of the player where they now stand (review 4, Low 5)',
      ba.overlay === 'menu' && ba.drive.phase === 'none' && baView.visible && Math.abs(baView.dist - 1.6) < 0.25 && baView.off < 10,
      JSON.stringify({ overlay: ba.overlay, phase: ba.drive.phase, dist: baView.dist.toFixed(2), off: baView.off.toFixed(0) }));
    await press(page, 'right', 'b-button');
    await sleep(300);
    await vrGetIn(page, 0);
    // The headset off during the exit fade: the exit still happens (in the dark, under the pause).
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      c.updateButtonValue('a-button', 1);
      await new Promise((r) => setTimeout(r, 40));
      c.updateButtonValue('a-button', 0);
      window.__iwer.updateVisibilityState('hidden');
    });
    await sleep(500);
    await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
    await sleep(200);
    await press(page, 'right', 'b-button');
    await waitFor(page, () => window.__btg.snapshot().overlay === null && window.__btg.snapshot().darkness < 0.05, undefined, 4000).catch(() => undefined);
    const hx = await snap(page);
    check('VR: the headset off during the exit fade: the player still gets out, and the view comes back after resuming',
      hx.drive.phase === 'none' && hx.overlay === null && hx.darkness < 0.05, JSON.stringify({ phase: hx.drive.phase, overlay: hx.overlay, dark: hx.darkness }));
    await vrGetIn(page, 0);
    // The driving break suggestion after 8 minutes, when the car next stops.
    await page.evaluate(() => window.__btg.driveFor(481));
    await stickTo(page, 0, -1);
    await sleep(600);
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed === 0, undefined, 3000);
    await sleep(200);
    const br = await drive(page);
    check('VR: after 8 minutes of driving, the next stop suggests getting out for a while, on the dashboard (not forced)',
      (br.line ?? '').includes('a while') && br.phase === 'driving', br.line);
    // Something appearing right in front (a block from another tab): the car cannot ease off in time,
    // so it stops in the dark instead of stopping dead in a lit view (review 10).
    await stickTo(page, 0, -1);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 2.9, undefined, 3000).catch(() => undefined);
    await headsetPace(page, true);
    await seen(page);
    await peak(page);
    const fast = (await drive(page)).car.speed;
    await page.evaluate(() => window.__btg.blockAhead(2.6));
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed === 0 && window.__btg.snapshot().darkness < 0.05, undefined, 15000).catch(() => undefined);
    const em = await drive(page);
    const emSeen = await seen(page);
    const emPeak = await peak(page);
    await headsetPace(page, false);
    await stickTo(page, 0, 0);
    check('VR: a sudden obstacle right in front stops the car in the dark (never dead in a lit view), still driving',
      fast > 2.5 && em.car.speed === 0 && emPeak > 0.99 && emSeen.down <= 7.5 + 1e-3 && em.phase === 'driving', `${fast.toFixed(2)} m/s, peak ${emPeak.toFixed(2)}, lit slowing ${emSeen.down.toFixed(2)}`);
    // Not stopping for 2 minutes after it was due: the car stops in the dark to show it (review 4).
    // (Back on the open street at car 0's 2D place first, so it keeps moving meanwhile.)
    await page.evaluate(() => window.__btg.placeCar(57, 45, -Math.PI / 2));
    await stickTo(page, 0, -1);
    await sleep(400);
    await page.evaluate(() => window.__btg.driveFor(481));
    await sleep(300);
    await peak(page);
    await page.evaluate(() => window.__btg.driveFor(481 + 125));
    await sleep(600);
    const gr = await drive(page);
    await stickTo(page, 0, 0);
    const grPeak = await peak(page);
    check('VR: the break suggestion two minutes overdue while still driving: the car stops in the dark and shows it',
      (gr.line ?? '').includes('a while') && grPeak > 0.99, `${gr.line} (peak ${grPeak.toFixed(2)})`);
    // Driving time is kept for the session, per player: it does not start again on getting back in.
    await page.evaluate(() => window.__btg.driveFor(479));
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.05, undefined, 4000);
    await vrGetIn(page, 0);
    await stickTo(page, 0, -1);
    await sleep(1800);
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed === 0, undefined, 3000);
    await sleep(200);
    check('VR: driving time is kept across getting out and back in (the suggestion still comes)', ((await drive(page)).line ?? '').includes('a while'));
    // Sitting up straight (8 cm) is not standing up; nothing happens.
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y + 0.08, window.__iwer.position.z));
    await sleep(800);
    check('VR: sitting up straight (the eye 8 cm higher) does not count as standing up', (await drive(page)).phase === 'driving');
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y - 0.08, window.__iwer.position.z));
    await sleep(200);
    // Standing up: stopped and out in the dark, "Sit down to drive" (review: standing up).
    await litJumps(page);
    await peak(page);
    await stickTo(page, 0, -1);
    await sleep(500);
    // A child rising from a chair: the eye 0.2 m higher (the check is relative to the seated eye: 0.15 m held 0.3 s).
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y + 0.2, window.__iwer.position.z));
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.01, undefined, 4000);
    await stickTo(page, 0, 0);
    const up = await snap(page);
    const [pk1, j1] = [await peak(page), await litJumps(page)];
    check('VR: standing up while driving stops the car and gets out in the dark, then says to sit down; nothing jumps in a lit view',
      pk1 > 0.99 && up.activity === 'none' && j1 === 0 && up.drive.posture === 'standing', JSON.stringify({ posture: up.drive.posture, pk1, j1 }));
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y - 0.2, window.__iwer.position.z));
    await sleep(300);
    check('VR: getting out gives back the posture from before (standing, saved) (review 6)', (await stored(page)).settings.posture === 'standing');
    // Recentring (the head far from the seat): seated again in the dark, still driving.
    await vrGetIn(page, 1);
    await litJumps(page);
    await peak(page);
    await page.evaluate(() => window.__iwer.position.set(window.__iwer.position.x + 0.8, window.__iwer.position.y, window.__iwer.position.z));
    await sleep(800);
    const rc = await snap(page);
    const [pk2, j2] = [await peak(page), await litJumps(page)];
    check('VR: the view recentred (the head 0.8 m from the seat): seated again in the dark, still driving, no lit jump',
      rc.drive.phase === 'driving' && pk2 > 0.99 && j2 === 0 && rc.darkness < 0.05 && Math.hypot(rc.head.x - rc.drive.car.x, rc.head.z - rc.drive.car.z) < 0.2,
      JSON.stringify({ phase: rc.drive.phase, pk2, j2, dark: rc.darkness, off: rc.drive.car && Math.hypot(rc.head.x - rc.drive.car.x, rc.head.z - rc.drive.car.z) }));
    // The system's own recentre (the reference space's reset event): seated again in the dark (review 3,
    // finding 2). The headset first goes back to where a recentre puts it (the middle, facing ahead)
    // and is seated there, so the recentre moves nothing: only the reset listener can explain the reseat (review 4).
    await page.evaluate(() => {
      window.__iwer.position.set(0, window.__iwer.position.y, 0);
      window.__iwer.quaternion.set(0, 0, 0, 1);
    });
    await waitFor(page, () => window.__btg.snapshot().darkness < 0.01, undefined, 3000).catch(() => undefined);
    await sleep(1000);
    const before = await snap(page);
    await litJumps(page);
    await peak(page);
    await page.evaluate(() => window.__iwer.recenter());
    await sleep(800);
    const sr = await snap(page);
    const [pkR, jR] = [await peak(page), await litJumps(page)];
    const offSeat = Math.hypot(before.head.x - before.drive.car.x, before.head.z - before.drive.car.z);
    check('VR: a system recentre while driving (the head already over the seat, so nothing drifted): seated again in the dark, still driving, no lit jump',
      before.drive.phase === 'driving' && offSeat < 0.2 && sr.drive.phase === 'driving' && pkR > 0.99 && jR === 0 && sr.darkness < 0.05,
      JSON.stringify({ phase: sr.drive.phase, pkR, jR, offSeat }));
    // Another tab's progress while driving and moving: out in the dark, no lit jump (review 2).
    // (First the posture saved on getting in is written, so this tab has nothing unsaved and takes the progress.)
    await sleep(1500);
    await stickTo(page, 0, -1);
    await sleep(500);
    await litJumps(page);
    await peak(page);
    const other = await context.newPage();
    await other.goto(`${base}blank`);
    await other.evaluate(() => {
      const st = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
      st.slots[0].coins += 1;
      localStorage.setItem('blocktown-groove-vr-v1', JSON.stringify(st));
    });
    await other.close();
    await page.bringToFront();
    await record(page);
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.05, undefined, 4000).catch(() => undefined);
    await recorded(page);
    // (The stick is still pushed: on foot that aims a teleport, so it is let go only after the check, and the arc is put away.)
    const ad = await snap(page);
    const [pk3, j3] = [await peak(page), await litJumps(page)];
    check('VR: another tab\'s progress while driving: the car stops and the player gets out in the dark; no jump in a lit view (review 2)',
      ad.drive.phase === 'none' && ad.coins === 61 && pk3 > 0.99 && j3 === 0 && ad.darkness < 0.05, JSON.stringify({ phase: ad.drive.phase, coins: ad.coins, pk3, j3, dark: ad.darkness }));
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().darkness < 0.01 && !window.__btg.snapshot().teleporting, undefined, 3000);
    // A player switch while driving: the menu stops the car in the dark; the switch moves the player only in the dark.
    await vrGetIn(page, 1);
    await stickTo(page, 0, -1);
    await sleep(500);
    await litJumps(page);
    await press(page, 'right', 'b-button');
    await stickTo(page, 0, 0);
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu', undefined, 3000);
    if (!(await aim(page, 'right', 'vrDialog', 'menu:profiles'))) throw new Error('could not point at Switch player');
    await sleep(300);
    if (!(await aim(page, 'right', 'vrDialog', 'profile:play:1'))) throw new Error('could not point at the second player');
    await waitFor(page, () => window.__btg.snapshot().slot === 1 && window.__btg.snapshot().darkness < 0.01, undefined, 5000);
    const sw = await snap(page);
    const j4 = await litJumps(page);
    const pos4 = (await stored(page)).settings.posture;
    check('VR: a player switch while driving: the old player out of the car, the new one placed in the dark; no jump in a lit view (review 2)',
      sw.drive.phase === 'none' && j4 === 0 && pos4 === 'standing', JSON.stringify({ phase: sw.drive.phase, j4, pos4 }));
    // Asking to get out while the view is still fading to get in: not seated after all (review 14).
    await standUp(page);
    await besideCar(page, 1);
    await page.evaluate(() => {
      window.__btg.act('car:enter');
      window.__btg.act('car:exit');
    });
    await sleep(600);
    const ce = await snap(page);
    check('VR: getting out while still getting in calls it off: on foot, nothing started, the view lit', ce.drive.phase === 'none' && ce.activity === 'none' && ce.darkness < 0.05 && !ce.drive.cockpit,
      JSON.stringify({ phase: ce.drive.phase, activity: ce.activity, dark: ce.darkness }));
    // The way out (A): black at once, out beside the car, posture back.
    await vrGetIn(page, 1);
    await peak(page);
    await litJumps(page);
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.01, undefined, 8000);
    const out = await snap(page);
    const parked = await cars(page);
    const [pk5, j5] = [await peak(page), await litJumps(page)];
    check('VR: A gets out: black at once, the player beside the car on foot, no lit jump',
      pk5 > 0.99 && out.activity === 'none' && !out.drive.cockpit && j5 === 0
      && parked.every((c) => Math.hypot(out.head.x - c.x, out.head.z - c.z) > 0.9), `head ${out.head.x.toFixed(1)}, ${out.head.z.toFixed(1)}; peak ${pk5.toFixed(2)}, lit jumps ${j5}`);
    const left1 = await carById(page, 1);
    check('VR: the car just left is still standing (by its id), not hidden for having been round the player (review 3, finding 3)', left1.standing, JSON.stringify(left1));
    await shot(page, 'v-vr-exit');
    // A system menu over the app (visible-blurred) while moving: black first, then the pause (S2).
    await vrGetIn(page, 1);
    await stickTo(page, 0, -1);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 2, undefined, 3000).catch(() => undefined);
    await headsetPace(page, true);
    await seen(page);
    await peak(page);
    await page.evaluate(() => window.__iwer.updateVisibilityState('visible-blurred'));
    await waitFor(page, () => window.__btg.snapshot().overlay === 'paused', undefined, 15000).catch(() => undefined);
    const vb = await snap(page);
    const vbSeen = await seen(page);
    await headsetPace(page, false);
    await stickTo(page, 0, 0);
    check('VR: a system menu over the app while moving: black, the car stops in the dark, then the pause (S2)',
      vb.overlay === 'paused' && vb.drive.car.speed === 0 && (await peak(page)) > 0.99 && vbSeen.down <= 7.5 + 1e-3, `overlay ${vb.overlay}, lit slowing ${vbSeen.down.toFixed(2)}`);
    await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
    await sleep(200);
    await press(page, 'right', 'b-button');
    await sleep(300);
    // The pause page wins over a menu still waiting for the dark (finding 5).
    await stickTo(page, 0, -1);
    await waitFor(page, () => window.__btg.snapshot().drive.car.speed > 1, undefined, 3000).catch(() => undefined);
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      c.updateButtonValue('b-button', 1);
      await new Promise((r) => setTimeout(r, 30));
      c.updateButtonValue('b-button', 0);
      window.__iwer.updateVisibilityState('hidden');
    });
    await sleep(600);
    await stickTo(page, 0, 0);
    const pw = await snap(page);
    check('VR: the headset off while a menu waits for the dark: the pause page stays (it is not replaced by the menu)', pw.overlay === 'paused', `overlay ${pw.overlay}`);
    await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
    await sleep(200);
    await press(page, 'right', 'b-button');
    await sleep(300);
    check('VR: after resuming, play goes on and the menu can be opened again', (await snap(page)).overlay === null);
    // The main-hand controller lost: the other one drives, and the dashboard says so (finding 8).
    await page.evaluate(() => { window.__iwer.controllers.right.connected = false; });
    await sleep(400);
    const lf0 = await drive(page);
    await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
    await sleep(800);
    await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
    const lf1 = await drive(page);
    check('VR: with the main controller lost, the other stick drives and the dashboard names that hand',
      lf0.dashFor === 'left' && Math.hypot(lf1.car.x - lf0.car.x, lf1.car.z - lf0.car.z) > 0.3, JSON.stringify({ dash: lf0.dashFor }));
    await page.evaluate(() => { window.__iwer.controllers.right.connected = true; });
    await sleep(400);
    check('VR: the main controller back: the dashboard names it again (repainted on a change of hand)', (await drive(page)).dashFor === 'right');
    // The main hand changed in Settings while driving: the dashboard is repainted for it (finding 8).
    await press(page, 'right', 'b-button');
    if (!(await aim(page, 'right', 'vrDialog', 'menu:settings'))) throw new Error('could not point at Settings');
    await sleep(200);
    if (!(await aim(page, 'right', 'vrDialog', 'set:hand:left'))) throw new Error('could not point at the left hand');
    await sleep(300);
    const hl = (await drive(page)).dashFor;
    if (!(await aim(page, 'left', 'vrDialog', 'set:hand:right'))) throw new Error('could not point at the right hand');
    await sleep(300);
    const hr = (await drive(page)).dashFor;
    await press(page, 'right', 'b-button');
    await sleep(300);
    check('VR: the main hand changed in Settings while driving: the dashboard follows it', hl === 'left' && hr === 'right', `${hl} then ${hr}`);
    // Leaving VR while driving: on foot.
    await vrGetIn(page, 1);
    await page.evaluate(() => window.__iwer.activeSession.end());
    await sleep(800);
    const left = await snap(page);
    check('VR: leaving VR while driving puts the player on foot, the car parked, the posture back',
      !left.xr && left.activity === 'none' && left.drive.phase === 'none' && !left.drive.cockpit && (await stored(page, 1)).settings.posture === 'standing');
    check('no console errors (driving, VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- VR: driving is locked in the headset (0.6.0, round six) ----------
  async function vrLockTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page, saveWith({ drive: true }));
    await enterVr(page);
    await sleep(1000);
    const car = await besideCar(page, 0);
    const at = await snap(page);
    check('VR (driving locked): with driving on, the parked cars stand as scenery and beside one the note shows (no button)',
      at.drive.note && (await cars(page)).length > 0 && (await page.evaluate(() => window.__btg.buttonInRig('carOffer', 'car:enter'))) === null,
      JSON.stringify({ note: at.drive.note, offer: at.drive.offer }));
    // Turn the headset to the note for the picture.
    await page.evaluate(() => {
      const p = window.__btg.panelAt('carOffer');
      const r = window.__btg.toRig(p.x, p.y, p.z);
      const e = window.__iwer.position;
      const yaw = Math.atan2(-(r.x - e.x), -(r.z - e.z));
      window.__iwer.quaternion.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    });
    await sleep(500);
    await shot(page, 'v-vr-locked-note');
    // (Any toast from arriving, such as "welcome back", gone first.)
    await waitFor(page, () => !window.__btg.snapshot().drive.toast, undefined, 6000);
    await peak(page);
    // Every route to Drive: A and X beside the car, the panel's button (there is none), the hook's actions.
    await press(page, 'right', 'a-button');
    await sleep(300);
    const afterA = await snap(page);
    // X counts only on the pointing hand: with the right controller gone, the left one points.
    await page.evaluate(() => { window.__iwer.controllers.right.connected = false; });
    await sleep(300);
    const leftPoints = (await snap(page)).pointerHand === 'left';
    await press(page, 'left', 'x-button');
    await sleep(300);
    const afterX = await snap(page);
    await page.evaluate(() => { window.__iwer.controllers.right.connected = true; });
    await sleep(300);
    // Straight after each press: no toast and no warning page, so no other refusal can pass as the lock.
    check('VR (driving locked): A (right hand) and X (left hand, pointing) beside the car: no warning, no message, not in the car',
      leftPoints && [afterA, afterX].every((x) => x.overlay === null && !x.drive.toast && x.drive.phase === 'none'),
      JSON.stringify([afterA, afterX].map((x) => ({ overlay: x.overlay, toast: x.drive.toast, phase: x.drive.phase })).concat([{ leftPoints }])));
    await page.evaluate(() => {
      window.__btg.act('car:enter');
      window.__btg.act('car:warnYes');
    });
    await sleep(3000);
    const after = await snap(page);
    const c1 = await carById(page, 0);
    const pk = await peak(page);
    check('VR (driving locked): A, X and the Drive actions do nothing: not seated, no warning, no fade, the car where it was',
      after.drive.phase === 'none' && after.activity === 'none' && !after.drive.cockpit && after.drive.gate === null && after.overlay === null && pk < 0.01
      && c1.x === car.x && c1.z === car.z && c1.yaw === car.yaw && c1.standing,
      JSON.stringify({ phase: after.drive.phase, activity: after.activity, overlay: after.overlay, peak: pk, car: [c1.x - car.x, c1.z - car.z, c1.yaw - car.yaw] }));
    // The stick pushed (on foot it aims a teleport): still no car moves.
    await stickTo(page, 0, -1);
    await sleep(3000);
    const c2 = await carById(page, 0);
    const st = await snap(page);
    await stickTo(page, 0, 0);
    await sleep(800);
    check('VR (driving locked): the stick held for 3 s moves no car and seats nobody',
      st.drive.phase === 'none' && c2.x === car.x && c2.z === car.z && c2.yaw === car.yaw, JSON.stringify({ phase: st.drive.phase }));
    check('no console errors (driving locked, VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- VR budgets with driving on (cars shown, the note open), Downtown and the heaviest district ----------
  async function vrLockBudgetsTest() {
    // Downtown, Frosty Harbour (the heaviest of 0.5.0) and Desert Circuit (the most parked cars, seven, of 0.7.0).
    for (const d of [0, 2, 6]) {
      const { context, page, errors } = await newPage(h.iwerBundle());
      await load(page, saveWith({ drive: true, d, ...ALL_WON }));
      await enterVr(page);
      await besideCar(page, 0);
      await sleep(800);
      const s = await snap(page);
      const st = await page.evaluate(() => window.__btg.stats());
      check(`VR ${IDS[d]} (driving on, locked): beside a car with the note open, within ${BUDGET.vrDrawCalls} draw calls, ${BUDGET.vrTriangles} triangles and ${BUDGET.cpuMsPerFrame} ms of our CPU time per frame`,
        s.drive.note && st.calls <= BUDGET.vrDrawCalls && st.triangles <= BUDGET.vrTriangles && st.cpuMs <= BUDGET.cpuMsPerFrame,
        `${st.calls} calls, ${st.triangles} triangles, cpu ${st.cpuMs.toFixed(2)} ms, frame ${st.frameMs.toFixed(1)} ms (software GL)`);
      check(`no console errors (driving locked, VR ${IDS[d]})`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await context.close();
    }
  }

  // ---------- desktop driving, then the headset: out of the car before anything shows ----------
  async function desktopThenVrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle(), { noPointerLock: true });
    await load(page, saveWith({ drive: true }));
    await play(page);
    await getIn(page, 0);
    const d = await snap(page);
    await menu(page, 'menu:exit');
    await page.waitForSelector('.slots');
    await enterVr(page);
    await sleep(800);
    const v = await snap(page);
    check('driving on a computer, then Exit and Enter VR: on foot in the headset, no cockpit, nothing started',
      d.drive.phase === 'driving' && v.xr && v.drive.phase === 'none' && !v.drive.cockpit && v.activity === 'none' && v.darkness < 0.05,
      JSON.stringify({ before: d.drive.phase, xr: v.xr, phase: v.drive.phase, activity: v.activity }));
    check('no console errors (desktop driving, then VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  /** The headset session starts this long after it is asked for (as a slow headset would), on this page. */
  const slowSession = (page, ms) => page.evaluate((ms) => {
    const xr = navigator.xr;
    const ask = xr.requestSession.bind(xr);
    xr.requestSession = (...a) => new Promise((r) => setTimeout(r, ms)).then(() => ask(...a));
  }, ms);

  // ---------- the headset starting while play is on the screen (review 6, M2) ----------
  async function sessionDuringPlayTest() {
    // "Play on screen" pressed while Enter VR is still starting: refused, and the session then starts as usual.
    {
      const { context, page, errors } = await newPage(h.iwerBundle(), { noPointerLock: true });
      await load(page, saveWith({ drive: true }));
      await slowSession(page, 1500);
      await page.click('[data-act="vr"]');
      await sleep(100);
      await page.click('[data-act="screen"]');
      await sleep(300);
      const mid = await snap(page);
      await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
      await sleep(600);
      const v = await snap(page);
      check('"Play on screen" while the headset is still starting does nothing; the headset then starts as usual (review 6, M2)',
        mid.mode === 'start' && !mid.xr && v.xr && v.mode === 'play', JSON.stringify({ mid: mid.mode, xr: v.xr, mode: v.mode }));
      check('no console errors (play on screen while the headset starts)', errors.length === 0, errors.slice(0, 3).join(' | '));
      await context.close();
    }
    // The session starting with the player in a car, or getting in (the 'enter' job waiting for the dark):
    // the second guard, xrStarted(), puts them on foot before the headset shows anything.
    for (const when of ['driving', 'entering']) {
      const { context, page, errors } = await newPage(h.iwerBundle(), { noPointerLock: true });
      await load(page, saveWith({ drive: true }));
      await play(page);
      if (when === 'driving') await getIn(page, 0);
      else {
        // Warned once, then E again with the fade slowed right down, so the session starts mid-way.
        await getIn(page, 0);
        await page.keyboard.press('KeyE');
        await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.01, undefined, 5000);
        await besideCar(page, 0);
        await page.evaluate(() => window.__btg.fixedStep(0.001));
        await page.keyboard.press('KeyE');
        await sleep(100);
      }
      const before = await snap(page);
      await peak(page);
      await page.evaluate(() => window.__btg.enterVr());
      await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
      const first = await snap(page);
      const firstPeak = await peak(page);
      await page.evaluate(() => window.__btg.fixedStep(null));
      await litJumps(page);
      await sleep(1500);
      const later = await snap(page);
      check(`the headset session starts while ${when === 'driving' ? 'driving' : 'getting in'} on the screen: on foot at once, no cockpit, no fade, no lit jump (review 6, M2)`,
        before.drive.phase === when && first.drive.phase === 'none' && !first.drive.cockpit && firstPeak < 0.5
        && later.drive.phase === 'none' && later.activity === 'none' && !later.drive.cockpit && (await litJumps(page)) === 0,
        JSON.stringify({ before: before.drive.phase, first: first.drive.phase, cockpit: first.drive.cockpit, peak: firstPeak, later: later.drive.phase }));
      check(`no console errors (session start while ${when})`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await context.close();
    }
  }

  // ---------- VR: placing the player at a new spawn fails (review 4, LOW 7) ----------
  async function vrSpawnFailTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page, saveWith({ drive: true }));
    await enterVr(page);
    await page.evaluate(() => window.__btg.failSpawn(true));
    await page.evaluate(() => {
      window.__btg.act('guide:open');
      window.__btg.act('guide:go:1');
    });
    await waitFor(page, () => window.__btg.snapshot().darkness > 0.99, undefined, 3000);
    // The trip holds the black 1.4 s, then the move fails: the view must come back at once, not after the 6 s watchdog.
    await sleep(2600);
    const st = await snap(page);
    await page.evaluate(() => window.__btg.failSpawn(false));
    check('VR: placing the player at a new spawn fails: the respawn still gives the fade back and the view comes back (review 4, LOW 7)',
      st.darkness < 0.05, `darkness ${st.darkness.toFixed(2)}`);
    // (The failing move reported one error on purpose.)
    const left = errors.filter((e) => !e.includes('frame update failed'));
    check('no console errors (spawn failing, VR)', left.length === 0, left.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- VR: a long random sequence through the real game (reviews 3 and 4, tests) ----------
  async function vrRandomTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page, saveWith({ drive: true }));
    await enterVr(page);
    await vrGetIn(page, 0);
    // (The test's own warps beside a car are not the game moving the player: counted from here.)
    await litJumps(page);
    let seed = 20261216;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const problems = [];
    const seen = { waiting: 0, waitingPushed: 0, refused: 0, sat: 0 };
    let blackSince = null;
    let waitCar = null;
    let pushed = false;
    const look = async (what) => {
      const s = await snap(page);
      const jumps = await litJumps(page);
      if (jumps > 0) problems.push(`${what}: ${jumps} lit jump(s)`);
      // (After standing up, gate 'stood', the car only rolls on into the dark stop that is already queued.)
      if (s.drive.phase === 'driving' && s.drive.gate === 'waiting' && s.drive.car.speed !== 0) problems.push(`${what}: moving while not seen sitting`);
      // Not seen sitting yet: the car stays exactly where it was got into, whatever the stick does.
      if (s.drive.phase === 'driving' && s.drive.gate === 'waiting') {
        seen.waiting++;
        if (pushed) seen.waitingPushed++;
        waitCar ??= { x: s.drive.car.x, z: s.drive.car.z };
        if (Math.hypot(s.drive.car.x - waitCar.x, s.drive.car.z - waitCar.z) > 1e-9) problems.push(`${what}: the car moved while waiting for sitting`);
      } else waitCar = null;
      if (s.darkness > 0.99) {
        blackSince ??= Date.now();
        if (Date.now() - blackSince > 4000) problems.push(`${what}: black for over 4 s (real time)`);
      } else blackSince = null;
      const all = await page.evaluate(() => window.__btg.cars());
      const clear = all.every((c) => Math.hypot(c.x - s.head.x, c.z - s.head.z) > 3.5);
      const standing = all.filter((c) => c.standing).length + (s.drive.phase !== 'none' ? 1 : 0);
      if (clear && standing !== 6) problems.push(`${what}: ${standing} cars where 6 should stand`);
      return s;
    };
    const eyeBy = (dy) => page.evaluate((dy) => window.__iwer.position.set(window.__iwer.position.x, window.__iwer.position.y + dy, window.__iwer.position.z), dy);
    const nearestCar = async (s) => (await cars(page)).sort((a, b) => Math.hypot(a.x - s.head.x, a.z - s.head.z) - Math.hypot(b.x - s.head.x, b.z - s.head.z))[0];
    /** On foot: Drive pressed while sitting or crouching must be refused (nothing starts). */
    const pressLow = async (s, how) => {
      const car = await nearestCar(s);
      await standUp(page);
      await besideCar(page, car.id);
      if (how === 'sit') await sitDown(page);
      else await eyeBy(-0.2);
      await sleep(700);
      await press(page, 'right', 'a-button');
      await sleep(300);
      const after = await snap(page);
      if (after.drive.phase !== 'none' || after.overlay === 'driveWarn') problems.push(`Drive pressed ${how === 'sit' ? 'sitting' : 'crouching'} was not refused`);
      else seen.refused++;
      if (how === 'sit') await standUp(page);
      else await eyeBy(0.2);
      await litJumps(page);
    };
    // On foot: get in and sit, get in and do not sit (yet), or press Drive sitting or crouching.
    const onFoot = ['in', 'in', 'inNoSit', 'inNoSit', 'pressSitting', 'pressCrouching'];
    // In the car: drive, stop, turn, get out, menus, the headset off, recentre, stand, a break, sit (late), crouch.
    const inCar = ['go', 'go', 'stop', 'flick', 'exit', 'menu', 'off', 'recentre', 'stand', 'break', 'sit', 'crouch'];
    for (let k = 0; k < 80; k++) {
      let s = await snap(page);
      if (s.overlay) {
        await press(page, 'right', 'b-button');
        await sleep(300);
        s = await snap(page);
      }
      if (s.drive.phase === 'none' && !s.overlay) {
        const e = pick(onFoot);
        if (e === 'pressSitting' || e === 'pressCrouching') await pressLow(s, e === 'pressSitting' ? 'sit' : 'crouch');
        else {
          await vrGetIn(page, (await nearestCar(s)).id, e === 'in').catch((err) => problems.push(`getting in: ${err.message}`));
          await litJumps(page);
        }
        for (let w = 0; w < 2; w++) {
          await sleep(200);
          await look(`step ${k} (${e})`);
        }
        continue;
      }
      const e = pick(inCar);
      if (e === 'go') {
        await stickTo(page, 0, -1);
        pushed = true;
      } else if (e === 'stop') {
        await stickTo(page, 0, 0);
        pushed = false;
      } else if (e === 'flick') await page.evaluate(async () => {
        const c = window.__iwer.controllers.right;
        c.updateAxes('thumbstick', 1, 0);
        await new Promise((r) => setTimeout(r, 120));
        c.updateAxes('thumbstick', 0, 0);
      });
      else if (e === 'exit') await press(page, 'right', 'a-button');
      else if (e === 'menu') await press(page, 'right', 'b-button');
      else if (e === 'off') {
        await page.evaluate(() => window.__iwer.updateVisibilityState('hidden'));
        await sleep(200);
        await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
      } else if (e === 'recentre') await page.evaluate(() => window.__iwer.recenter());
      else if (e === 'stand') {
        await standUp(page);
        await sleep(100);
        // Standing in a car means out of it (in the dark); the next round gets in again.
      } else if (e === 'break') await page.evaluate(() => window.__btg.breakDue(61));
      else if (e === 'sit') {
        await sitDown(page);
        seen.sat++;
      } else if (e === 'crouch') {
        // Not deep enough to count as sitting (0.2 m): still waiting if it was, and back up after.
        await eyeBy(-0.2);
        for (let w = 0; w < 3; w++) {
          await sleep(200);
          await look(`step ${k} (crouched)`);
        }
        await eyeBy(0.2);
      }
      for (let w = 0; w < 3; w++) {
        await sleep(200);
        await look(`step ${k} (${e})`);
      }
    }
    await stickTo(page, 0, 0);
    // The exit button always works, within a bound, whatever happened before.
    let s = await snap(page);
    if (s.overlay) {
      await press(page, 'right', 'b-button');
      await sleep(300);
    }
    s = await snap(page);
    if (s.drive.phase === 'none') await vrGetIn(page, (await cars(page))[0].id).catch(() => undefined);
    const t0 = Date.now();
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().drive.phase === 'none' && window.__btg.snapshot().darkness < 0.05, undefined, 5000).catch(() => undefined);
    const end = await look('the end');
    check('VR random sequence (80 events through the real game, Drive pressed without sitting, the stick pushed while waiting, sitting late, crouching, pressing while sitting): never moving unseated, no lit jump, never black for long, every car standing or rightly left out, and the exit works at the end',
      problems.length === 0 && end.drive.phase === 'none' && seen.waiting >= 10 && seen.waitingPushed >= 3 && seen.refused >= 2 && seen.sat >= 1,
      `${problems.slice(0, 4).join('; ')} (seen ${JSON.stringify(seen)}; exit took ${Date.now() - t0} ms)`);
    check('no console errors (driving, VR random)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- VR budgets while driving, in the other districts ----------
  async function vrBudgetsTest() {
    for (const d of [1, 2, 3]) {
      const { context, page, errors } = await newPage(h.iwerBundle());
      await load(page, saveWith({ drive: true, d, ...ALL_WON, posture: 'seated' }));
      await enterVr(page);
      // This player plays seated: seen sitting first, then standing up beside the car, pressing Drive,
      // and sitting down again (the one rule for everyone, review 4, High 1).
      await sitDown(page);
      await sleep(1000);
      await vrGetIn(page, 0);
      await stickTo(page, 0, -1);
      await sleep(1200);
      const st = await page.evaluate(() => window.__btg.stats());
      await stickTo(page, 0, 0);
      check(`VR ${IDS[d]}: driving stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
        st.calls <= BUDGET.vrDrawCalls && st.triangles <= BUDGET.vrTriangles, `${st.calls} calls, ${st.triangles} triangles`);
      await shot(page, `v-vr-${IDS[d]}-driving`);
      check(`no console errors (driving, VR ${IDS[d]})`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await context.close();
    }
  }

  const parts = {
    off: [offTest], desktop: [() => desktopTest('en')], et: [() => desktopTest('et')], players: [playersTest], budgets: [budgetsTest],
    vrLock: [vrLockTest, vrLockBudgetsTest, desktopThenVrTest, sessionDuringPlayTest, vrSpawnFailTest],
    vr: [vrDrivingPart('vr', vrTest)], vrRandom: [vrDrivingPart('vrRandom', vrRandomTest)], vrBudgets: [vrDrivingPart('vrBudgets', vrBudgetsTest, 3)],
  };
  const part = process.env.E2E_PART;
  for (const [name, tests] of Object.entries(parts)) {
    if (part && part !== name) continue;
    for (const t of tests) await t();
  }
  if (skipped.length > 0) console.log(`skipped: VR driving locked, ${skipped.length} parts, ${skipped.reduce((n, [, k]) => n + k, 0)} checks in all (${skipped.map(([p]) => p).join(', ')})`);
}
