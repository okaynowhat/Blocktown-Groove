// End-to-end checks for 0.9.0 "hand tracking, accessibility and performance": the paged settings
// (from the menu on a screen and from the wrist in emulated VR), calm battles and a calm world,
// captions (beside the score board in a battle, never over the arrows), text sizes (panels grow and
// the pointer still finds their buttons), high-contrast arrows, the volume, lower detail and its
// hint (never in a battle), What's new; in VR one-handed play, the left hand, the lift when sitting,
// and the experimental hand tracking with the emulator's tracked hands (pinch to press, the palm
// turned up for the wrist panel, the other hand's pinch to teleport, the index fingertip on the
// pads, a pause when the hands are lost, and no use of the hands while the setting is off).
// Also the frame loop's garbage: the JavaScript heap a frame leaves behind, in play and in a battle.
// Run alone with E2E_ONLY=access; E2E_PART=desktop|vr|hands|alloc|academy picks a part
// (the academy part also runs with vr).

import { createRequire } from 'node:module';

const IDS = ['down', 'shore', 'frost', 'hills', 'neon', 'cloud', 'desert', 'volcano', 'coral', 'star'];
const PIECES = [
  ['cap', 'shades', 'jacket', 'shoes', 'crown'], ['straw', 'lei', 'palm', 'sandals', 'shell'], ['beanie', 'scarf', 'parka', 'skates', 'icecrown'],
  ['miner', 'keyneck', 'vest', 'boots', 'blockcrown'], ['glowcap', 'specs', 'lightj', 'glowkicks', 'neoncrown'], ['aviator', 'goggles', 'flightj', 'windboots', 'skycrown'],
  ['rhelmet', 'dscarf', 'racesuit', 'dshoes', 'suncrown'], ['lavahat', 'heatgog', 'ashcoat', 'lavaboots', 'firecrown'],
];
const RIVALS = ['r', 's', 'f', 'h', 'e', 'k', 'd', 'w'].map((p) => [`${p}1`, `${p}2`, `${p}3`, p === 'r' ? 'boss' : `${p}boss`]);
const DESERT = 6;
const VOLCANO = 7;

/** A format 6 save (converted on load): one player who has won every district before `d` and stands in it. */
function saveIn(d) {
  const flags = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
  const won = Array.from({ length: d }, (_, i) => i);
  const p = {
    ni: 4, look: { skin: 1, hair: 2, hairc: 3, shirt: 1, pants: 2 },
    settings: { posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right' },
    coins: 60, blocks: 10, d,
    items: flags(won.flatMap((i) => PIECES[i]), true), owned: {}, wear: {},
    done: flags(won.flatMap((i) => RIVALS[i]), true), best: {},
    crownSeen: flags(IDS.slice(0, d), true),
  };
  return JSON.stringify({ fmt: 6, lang: 'en', cur: 0, slots: [p, null, null], chest: null });
}

export async function accessTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, press, base, BUDGET } = h;
  const part = process.env.E2E_PART;

  const load = async (page, d = DESERT) => {
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, saveIn(d));
    await page.goto(base);
    await page.waitForSelector('.slots');
  };
  const access = (page) => page.evaluate(() => window.__btg.access());
  /** The saved settings, once the save has caught up (it is written a moment after a change). */
  const stored = async (page) => {
    await sleep(1200);
    return page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[0].settings);
  };
  const goNear = async (page, key) => {
    const ok = await page.evaluate((k) => window.__btg.goNear(k), key);
    if (!ok) throw new Error(`nobody called ${key} here`);
    await waitFor(page, (k) => window.__btg.snapshot().talk === k, key);
    await sleep(250);
  };
  const steadyStats = async (page) => {
    const a = await page.evaluate(() => window.__btg.stats());
    await sleep(1000);
    const b = await page.evaluate(() => window.__btg.stats());
    return { ...(b.cpuMs < a.cpuMs ? b : a), calls: Math.max(a.calls, b.calls), triangles: Math.max(a.triangles, b.triangles) };
  };
  const box = (page) => page.textContent('.dialog-box');
  const click = async (page, id) => {
    await page.click(`[data-id="${id}"]`);
    await sleep(200);
  };
  const desktopMenu = async (page, id) => {
    if ((await snap(page)).overlay === null) {
      await page.keyboard.press('Escape');
      await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    }
    await click(page, id);
  };
  const resume = async (page) => {
    for (let i = 0; i < 4 && (await snap(page)).overlay; i++) {
      await page.keyboard.press('Escape');
      await sleep(300);
    }
  };
  /** Desktop: from the menu, opens the settings and turns to page `n` (0 to 3). */
  const settingsPage = async (page, n) => {
    if ((await snap(page)).overlay !== 'settings') await desktopMenu(page, 'menu:settings');
    for (let k = 0; k < 4 && (await access(page)).settingsPage !== n; k++) await click(page, 'set:page:next');
  };
  const desktopBattle = async (page, rival) => {
    await goNear(page, rival);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await sleep(600);
  };
  /** Leaves a battle (or anything) by going back to the start screen, then plays on again. */
  const restart = async (page) => {
    await desktopMenu(page, 'menu:exit');
    await waitFor(page, () => window.__btg.snapshot().mode === 'start');
    await play(page);
  };

  // ---------- on a screen ----------
  async function desktopTest() {
    const { context, page, errors, foreign } = await newPage(undefined, { noPointerLock: true });
    // Volcano Valley: embers drift there, and its rivals' twist is the quake.
    await load(page, VOLCANO);
    await play(page);
    await sleep(400);
    const a0 = await access(page);
    await desktopMenu(page, 'menu:settings');
    await sleep(200);
    const ids = await page.$$eval('[data-id]', (els) => els.map((e) => e.dataset.id));
    const before = ['set:move:teleport', 'set:move:smooth', 'set:turn:30', 'set:turn:45', 'set:vignette:true', 'set:vignette:false', 'set:hand:right', 'set:hand:left', 'menu:driving'];
    check('the first page keeps every setting from before 0.9.0 (move, turn, vignette, hand, driving)', before.every((id) => ids.includes(id)), ids.join(' '));
    const titles = [];
    const pages = [];
    for (let k = 0; k < 5; k++) {
      titles.push(await page.textContent('.dialog-box h2'));
      pages.push((await access(page)).settingsPage);
      await shot(page, `h-settings-page-${k}`);
      await click(page, 'set:page:next');
    }
    check('the settings have four pages, turned with More settings, back to the first after the last',
      pages.join() === '0,1,2,3,0' && titles[0] === 'Settings: Comfort' && titles[1] === 'Settings: Calm' && titles[2] === 'Settings: Seeing and hearing' && titles[3] === 'Settings: Body and hands',
      titles.join(' | '));
    await click(page, 'nav:back');
    await desktopMenu(page, 'menu:settings');
    check('the settings open on the first page again', (await access(page)).settingsPage === 0);

    // Calm mode: one press for all of its parts.
    await settingsPage(page, 1);
    await click(page, 'set:calm:true');
    const calm = await stored(page);
    const a1 = await access(page);
    check('calm mode switches calm battles, the calm world, teleport and the vignette on, and is saved',
      calm.calmBattles && calm.calmWorld && calm.move === 'teleport' && calm.vignette, JSON.stringify(calm));
    check('in the calm world the drifting specks are gone (they were there before)', a0.drift === true && a1.drift === false);
    await click(page, 'set:captions:true');
    await settingsPage(page, 2);
    await click(page, 'set:contrast:true');
    await click(page, 'set:volume:1');
    await click(page, 'set:textSize:2');
    const a2 = await access(page);
    check('text size 140 % grows the panels, and the volume is turned down to 50 %', a2.textScale === 1.4 && Math.abs(a2.volume - a0.volume / 2) < 1e-6,
      `${a2.textScale}, ${a0.volume} to ${a2.volume}`);
    await shot(page, 'h-settings-see');
    await click(page, 'set:textSize:0');
    await resume(page);

    // A calm battle in Volcano Valley: no quake; the arrows white; a caption for the start, at the side.
    await desktopBattle(page, 'w1');
    const b1 = await access(page);
    const side = await page.$eval('.hud-caption', (e) => e.classList.contains('side') && !e.hidden);
    check('a calm battle has no twist (Volcano Valley\'s quake)', b1.track.twist === null && !b1.track.sand && !b1.track.snow && !b1.track.bubbles, JSON.stringify(b1.track));
    check('high-contrast arrows are on in the battle', b1.track.contrast === true);
    check('the song\'s start has a caption, at the bottom right (away from the lanes)', b1.captionDesktop === 'Sound: it starts' && side, String(b1.captionDesktop));
    await shot(page, 'h-calm-battle-caption');
    await restart(page);
    await sleep(3000);
    check('a caption goes away by itself', (await access(page)).captionDesktop === null);

    // Calm battles off again: the same rival brings the storm back.
    await settingsPage(page, 1);
    await click(page, 'set:calm:false');
    const off = await stored(page);
    check('calm mode off switches only its calm parts off (teleport and the vignette stay)', !off.calmBattles && !off.calmWorld && off.move === 'teleport' && off.vignette);
    await resume(page);
    check('the drifting specks are back', (await access(page)).drift === true);
    await desktopBattle(page, 'w1');
    const b2 = await access(page);
    check('without calm battles the same rival has the quake', b2.track.twist === 'quake', JSON.stringify(b2.track));
    await restart(page);

    // Lower detail: a shorter view and fewer figures, no drifting specks; then back.
    const d0 = await access(page);
    await settingsPage(page, 2);
    await click(page, 'set:lowDetail:true');
    await resume(page);
    const d1 = await access(page);
    check('lower detail draws less far (fog), shows figures and labels nearer, and hides the drifting specks',
      d1.fogFar < d0.fogFar * 0.8 && d1.figureRange < d0.figureRange && d1.labelRange < d0.labelRange && d1.drift === false,
      `fog ${d0.fogFar} to ${d1.fogFar}, figures ${d0.figureRange} to ${d1.figureRange} m`);
    check('lower detail keeps the sky and its clouds: drawn inside the nearer far plane (a day district)',
      d1.sky.visible && d1.sky.clouds && d1.sky.r < d1.sky.far && d0.sky.r > d1.sky.r, JSON.stringify(d1.sky));
    await shot(page, 'h-lower-detail-day-sky');
    await settingsPage(page, 2);
    await click(page, 'set:lowDetail:false');
    await resume(page);
    const d2 = await access(page);
    check('lower detail off gives everything back', d2.fogFar === d0.fogFar && d2.figureRange === d0.figureRange && d2.drift === true);

    await desktopMenu(page, 'menu:news');
    const news = await box(page);
    check('What\'s new starts with 0.9.0 and 0.8.0', news.includes('Settings now have pages') && news.includes('Online play, if a grown-up says yes'), news.slice(0, 120));
    await shot(page, 'h-whats-new');
    await resume(page);
    // A night district in lower detail: the stars stay (inside the far plane).
    await load(page, 4);
    await play(page);
    await page.evaluate(() => window.__btg.act('set:lowDetail:true'));
    await sleep(500);
    const night = await access(page);
    check('lower detail keeps the night sky and its stars (Neon Night)', night.sky.visible && night.sky.stars && night.sky.r < night.sky.far, JSON.stringify(night.sky));
    await shot(page, 'h-lower-detail-night-sky');
    check('no console errors and no requests to other hosts (accessibility on a screen)', errors.length === 0 && foreign.length === 0, [...errors, ...foreign].slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- emulated VR with controllers ----------
  async function vrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page);
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(1200);
    const s0 = await steadyStats(page);

    // The settings from the wrist: the menu, then every page; at 140 % the pointer still finds the buttons.
    const wristMenu = await aim(page, 'right', 'wrist', 'wrist:menu');
    check('VR: the wrist menu button opens the menu', wristMenu && (await snap(page)).overlay === 'menu');
    const opened = await aim(page, 'right', 'vrDialog', 'menu:settings');
    const seen = [];
    for (let k = 0; k < 3; k++) {
      await aim(page, 'right', 'vrDialog', 'set:page:next');
      seen.push((await access(page)).settingsPage);
    }
    check('VR: the settings open from the wrist menu, and More settings turns all the pages', opened && seen.join() === '1,2,3', seen.join());
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    const big = (await aim(page, 'right', 'vrDialog', 'set:textSize:2')) && (await access(page)).textScale === 1.4;
    await shot(page, 'h-vr-settings-140');
    const next = await aim(page, 'right', 'vrDialog', 'set:page:next');
    check('VR: at text size 140 % the panel is larger and the pointer still presses its buttons', big && next && (await access(page)).settingsPage === 3);
    await shot(page, 'h-vr-settings-body-140');
    // Seated with a lift of 60 cm, then 30 cm (the posture is on the first page).
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    await aim(page, 'right', 'vrDialog', 'set:posture:seated');
    await sleep(1500);
    const lift60 = (await access(page)).rigY;
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    await aim(page, 'right', 'vrDialog', 'set:page:next');
    await aim(page, 'right', 'vrDialog', 'set:seatLift:60');
    await sleep(1500);
    const liftHi = (await access(page)).rigY;
    await aim(page, 'right', 'vrDialog', 'set:seatLift:30');
    await sleep(1500);
    const liftLo = (await access(page)).rigY;
    check('VR: sitting lifts the view by the chosen height (45, 60 and 30 cm)', Math.abs(lift60 - 0.45) < 1e-6 && Math.abs(liftHi - 0.6) < 1e-6 && Math.abs(liftLo - 0.3) < 1e-6,
      `${lift60}, ${liftHi}, ${liftLo}`);
    await page.evaluate(() => { window.__btg.act('set:textSize:0'); window.__btg.act('set:posture:standing'); });
    await sleep(1500);

    // One-handed: the wrist panel floats, called up and away with the main stick's press; the box is carried in the main hand.
    await aim(page, 'right', 'vrDialog', 'set:oneHand:true');
    await aim(page, 'right', 'vrDialog', 'nav:back');
    await aim(page, 'right', 'vrDialog', 'menu:resume');
    const o0 = await access(page);
    await press(page, 'right', 'thumbstick');
    const o1 = await access(page);
    await shot(page, 'h-vr-one-hand-wrist');
    await press(page, 'right', 'thumbstick');
    const o2 = await access(page);
    check('VR one-handed: the wrist panel is not on the other hand; the stick press calls it up in front and puts it away',
      o0.floatingWrist && !o0.wristVisible && o1.wristVisible && o1.wristOn === 'world' && !o2.wristVisible, JSON.stringify([o0.wristOn, o1.wristOn, o2.wristVisible]));
    check('VR one-handed: what is carried is carried in the main hand', o1.carry?.hand === 'right');
    // Never over an open menu: a shown floating panel goes when the menu opens, and cannot be called while it is open (N4).
    await press(page, 'right', 'thumbstick');
    const m0 = await access(page);
    await press(page, 'right', 'b-button');
    const m1 = await access(page);
    await press(page, 'right', 'thumbstick');
    const m2 = await access(page);
    check('VR one-handed: the floating panel goes away when a menu opens and cannot be called over it',
      m0.floatShown && (await snap(page)).overlay === 'menu' && !m1.floatShown && !m2.floatShown && !m2.wristVisible);
    await page.evaluate(() => window.__btg.act('menu:resume'));
    await sleep(300);
    // A shown floating panel goes away when a battle is laid out, and cannot be called in a battle (M1).
    await press(page, 'right', 'thumbstick');
    const f0 = await access(page);
    await goNear(page, 'd2');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await sleep(300);
    const f1 = await access(page);
    await press(page, 'right', 'thumbstick');
    const f2 = await access(page);
    check('VR one-handed: the floating panel goes away when a battle starts and cannot be called during it',
      f0.floatShown && f0.wristVisible && !f1.floatShown && !f1.wristVisible && !f2.floatShown && !f2.wristVisible);
    // One-handed battle: only the right controller dances; a double arrow counts with one touch (M4).
    await page.evaluate(() => {
      const pads = window.__btg.padsInRig();
      const hand = window.__iwer.controllers.right;
      window.__iwer.controllers.left.position.set(-0.35, 0.7, 0.05);
      const rest = () => hand.position.set(0.35, 0.7, 0.05);
      rest();
      const done = new Set();
      const tick = () => {
        const s = window.__btg.snapshot();
        if (!s.battle || s.battleResult) return;
        const { time, notes } = window.__btg.battleNotes();
        notes.forEach((n, i) => {
          if (n.state !== 0 || done.has(i) || n.t - time > 0.03) return;
          // Both halves of a double arrow are taken as done: one touch is all one hand can give.
          notes.forEach((m, j) => { if (Math.abs(m.t - n.t) < 1e-6) done.add(j); });
          const p = pads[n.lane];
          hand.position.set(p.x, p.y, p.z + 0.05);
          setTimeout(rest, 110);
        });
        setTimeout(tick, 10);
      };
      tick();
    });
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 120000);
    const one = await page.evaluate(() => window.__btg.battleNotes().notes);
    const pairs = [];
    one.forEach((n, i) => one.forEach((m, j) => { if (j > i && Math.abs(m.t - n.t) < 1e-6) pairs.push([n.state, m.state]); }));
    const hitOne = one.filter((n) => n.state === 1).length;
    check('VR one-handed: a battle danced with one controller, both halves of every touched double arrow counted',
      pairs.length > 0 && pairs.every(([a, b]) => a === b) && hitOne >= one.length * 0.8 && (await snap(page)).done.d2 === true,
      `${hitOne} of ${one.length} notes, ${pairs.filter(([a]) => a === 1).length} of ${pairs.length} doubles`);
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');
    await sleep(300);
    const y0 = await snap(page);
    await page.evaluate(() => window.__btg.act('set:move:smooth'));
    await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, -1));
    await sleep(800);
    await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
    await sleep(300);
    const y1 = await snap(page);
    check('VR one-handed with smooth walking: the main stick walks (and aims no teleport)', Math.hypot(y1.head.x - y0.head.x, y1.head.z - y0.head.z) > 0.3 && y1.aiming === null);
    await page.evaluate(() => { window.__btg.act('set:move:teleport'); window.__btg.act('set:oneHand:false'); });
    await sleep(300);

    // Left-handed: the wrist panel on the right hand, the left points and aims; one-handed then uses the left.
    await page.evaluate(() => window.__btg.act('set:hand:left'));
    await sleep(500);
    const l0 = await access(page);
    const lp = await snap(page);
    const leftWrist = await aim(page, 'left', 'wrist', 'wrist:menu');
    check('VR left-handed: the wrist panel moves to the right hand and the left hand points at it', l0.wristOn === 'right' && lp.pointerHand === 'left' && leftWrist && (await snap(page)).overlay === 'menu');
    await aim(page, 'left', 'vrDialog', 'menu:resume');
    await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
    await sleep(400);
    const la = (await snap(page)).aiming;
    await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
    await sleep(1200);
    await page.evaluate(() => window.__btg.act('set:oneHand:true'));
    await sleep(300);
    check('VR left-handed: the left stick aims a teleport, and one-handed play carries in the left hand', la === 'left' && (await access(page)).carry?.hand === 'left', String(la));
    await page.evaluate(() => { window.__btg.act('set:oneHand:false'); window.__btg.act('set:hand:right'); });
    await sleep(500);

    // A caption placed in VR never moves while shown: the same one again only stays longer, another replaces its words (L6).
    await page.evaluate(() => { window.__btg.act('set:captions:true'); window.__btg.caption('capCoin'); });
    await sleep(200);
    const c0 = await page.evaluate(() => window.__btg.panelAt('caption'));
    await page.evaluate(() => window.__btg.look(1.2, 0));
    await page.evaluate(() => { const s = window.__btg.snapshot(); window.__btg.warpTo(s.head.x + 0.8, s.head.z); });
    await sleep(300);
    await page.evaluate(() => window.__btg.caption('capCoin'));
    await sleep(200);
    const c1 = await page.evaluate(() => window.__btg.panelAt('caption'));
    await page.evaluate(() => window.__btg.caption('capBlock'));
    await sleep(200);
    const c2 = await page.evaluate(() => window.__btg.panelAt('caption'));
    const shownC = await access(page);
    const same = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6;
    check('VR: a shown caption never moves (repeated or replaced, after the player moved)', same(c0, c1) && same(c0, c2) && shownC.caption === 'capBlock');
    await sleep(2700);
    check('VR: and it goes away by itself', (await access(page)).caption === null);

    // A calm battle with captions at 140 percent: the caption beside the score board (clear of it as seen
    // from the eye), right of every lane; within budget.
    await page.evaluate(() => { window.__btg.act('set:calm:true'); window.__btg.act('set:captions:true'); window.__btg.act('set:textSize:2'); });
    await goNear(page, 'd1');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await sleep(500);
    const cap = await access(page);
    const where = await page.evaluate(() => {
      const v = window.__btg.panelAt('caption');
      return { cap: window.__btg.toRig(v.x, v.y, v.z), pads: window.__btg.padsInRig() };
    });
    const right = Math.max(...where.pads.map((p) => p.x));
    check('VR: the battle\'s start caption sits beside the score board, right of every lane (never over the arrows)',
      cap.caption === 'capStart' && cap.captionInBattle && where.cap.x > right + 0.3, `caption x ${where.cap.x.toFixed(2)}, lanes end at ${right.toFixed(2)}`);
    check('VR: a calm battle has no twist and no sand', cap.track.twist === null && !cap.track.sand);
    const sd = cap.sides;
    const gapDeg = (Math.atan2(sd.right, 2) - Math.atan2(sd.caption, Math.hypot(sd.right, 2)) - Math.atan2(sd.board, 2)) * 180 / Math.PI;
    check('VR: at 140 percent the caption stays clear of the larger score board (seen from the eye)', cap.textScale === 1.4 && gapDeg >= 1.9,
      `gap ${gapDeg.toFixed(1)} degrees, board half ${sd.board.toFixed(2)} m, caption at ${sd.right.toFixed(2)} m`);
    await shot(page, 'h-vr-calm-battle-caption');
    const bs = await steadyStats(page);
    check(`VR: a battle within ${BUDGET.vrDrawCalls} draw calls, ${BUDGET.vrTriangles} triangles and ${BUDGET.cpuMsPerFrame} ms`,
      bs.calls <= BUDGET.vrDrawCalls && bs.triangles <= BUDGET.vrTriangles && bs.cpuMs <= BUDGET.cpuMsPerFrame,
      `${bs.calls} calls, ${bs.triangles} triangles, cpu ${bs.cpuMs.toFixed(2)} ms`);
    // Lower detail is never suggested in a battle, even with slow frames (software rendering here is always slow).
    await page.evaluate(() => window.__btg.speedHint(true));
    await sleep(11500);
    check('VR: slow frames in a battle never suggest lower detail', (await access(page)).slowHinted === false && (await snap(page)).battle);
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 120000);
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');
    // In play, slow frames for ten seconds suggest it once; nothing switches by itself.
    await waitFor(page, () => window.__btg.access().slowHinted, undefined, 20000).catch(() => null);
    await sleep(300);
    check('VR: slow frames for ten seconds in play suggest lower detail once (a calm note), without switching it on',
      (await access(page)).slowHinted && (await snap(page)).drive.toast && !(await stored(page)).lowDetail);
    await shot(page, 'h-vr-lower-detail-hint');
    await page.evaluate(() => window.__btg.act('set:textSize:0'));
    await page.evaluate(() => window.__btg.act('menu:exit'));
    await waitFor(page, () => window.__btg.snapshot().mode === 'start', undefined, 15000);

    // Lower detail: chosen before the session, the next one starts with a smaller frame and draws less.
    await page.evaluate(() => window.__btg.act('set:lowDetail:true'));
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr && window.__btg.snapshot().mode === 'play', undefined, 15000);
    await sleep(1500);
    const low = await access(page);
    const s1 = await steadyStats(page);
    check('VR lower detail: a smaller frame (0.8), fewer draw calls and triangles than full detail in the same place',
      low.frameScale === 0.8 && s1.calls < s0.calls && s1.triangles <= s0.triangles, `${s0.calls} to ${s1.calls} calls, ${s0.triangles} to ${s1.triangles} triangles`);
    check('VR lower detail: the sky is drawn inside the far plane', low.sky.visible && low.sky.r < low.sky.far, JSON.stringify(low.sky));
    check('no console errors (accessibility in VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- the academy board refitted when the text size changes (Downtown has Professor Block) ----------
  async function academyRefitTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page, 0);
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(1200);
    // The academy board, open, refitted when the text size changes, for a short child's eye (1.10 m) (N3).
    await page.evaluate(() => { window.__btg.act('set:textSize:0'); const p = window.__iwer.position; p.set(p.x, 1.1, p.z); });
    await sleep(300);
    await goNear(page, 'acad');
    await page.evaluate(() => window.__btg.act('acad:open'));
    await waitFor(page, () => window.__btg.snapshot().academy !== null);
    await sleep(500);
    const a0 = (await access(page)).academyBoard;
    await page.evaluate(() => window.__btg.act('set:textSize:2'));
    await sleep(500);
    const a1 = (await access(page)).academyBoard;
    check('VR: an open academy board is placed again when the text size changes, its bottom at least 0.3 m above the floor (1.10 m eye)',
      a0 && a1 && a1.h > a0.h && a1.y - a1.h / 2 >= 0.3 - 1e-6, JSON.stringify([a0, a1]));
    await shot(page, 'h-vr-academy-140');
    check('no console errors (academy board refit)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- emulated VR with tracked hands (experimental) ----------
  /** Points a tracked hand's ray at a panel button (searching a little around it) and pinches to press it. */
  const handAim = (page, hand, panel, id, at = null) => page.evaluate(async ({ hand, panel, id, at }) => {
    const x = window.__iwer.hands[hand];
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const pinch = true;
    const from = at ?? { x: hand === 'left' ? -0.15 : 0.15, y: 1.35, z: -0.15 };
    x.setPin(null);
    x.position.set(from.x, from.y, from.z);
    const target = window.__btg.buttonInRig(panel, id);
    if (!target) return false;
    const yaw0 = Math.atan2(-(target.x - from.x), -(target.z - from.z));
    const pitch0 = Math.atan2(target.y - from.y, Math.hypot(target.x - from.x, target.z - from.z));
    const offsets = [[0, 0]];
    for (const r of [0.04, 0.08, 0.12]) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) offsets.push([a, b]);
    for (const [oy, op] of offsets) {
      const y = yaw0 + oy;
      const p = pitch0 + op;
      x.quaternion.set(Math.cos(y / 2) * Math.sin(p / 2), Math.sin(y / 2) * Math.cos(p / 2), -Math.sin(y / 2) * Math.sin(p / 2), Math.cos(y / 2) * Math.cos(p / 2));
      await wait(150);
      if (window.__btg.snapshot().hover === id) {
        if (pinch) {
          x.updatePinchValue(1);
          await wait(350);
          x.updatePinchValue(0);
          await wait(350);
        }
        return true;
      }
    }
    return false;
  }, { hand, panel, id, at });

  /** Turns the left hand's palm towards the eye (the wrist panel shows) or away. */
  const palm = (page, up) => page.evaluate((up) => {
    const x = window.__iwer.hands.left;
    x.setPin(null);
    x.position.set(-0.15, 1.15, -0.3);
    x.quaternion.set(0, 0, 0, 1);
    const a = x.handAxes().palm;
    const s = window.__btg.snapshot().head;
    const eye = window.__btg.toRig(s.x, s.y, s.z);
    let b = [eye.x + 0.15, eye.y - 1.15, eye.z + 0.3];
    if (!up) b = [0, -1, 0];
    const n = Math.hypot(...b);
    b = b.map((v) => v / n);
    const cx = a[1] * b[2] - a[2] * b[1];
    const cy = a[2] * b[0] - a[0] * b[2];
    const cz = a[0] * b[1] - a[1] * b[0];
    const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const l = Math.hypot(cx, cy, cz, w);
    x.quaternion.set(cx / l, cy / l, cz / l, w / l);
  }, up);

  async function handsTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page);
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(1200);
    // Hands with the setting off: never used; the calm request for the controllers (with where the setting is).
    await page.evaluate(() => { window.__iwer.primaryInputMode = 'hand'; });
    await sleep(2500);
    const off = await access(page);
    const offSnap = await snap(page);
    check('hands: with the setting off, tracked hands are seen but never used, and the game asks for the controllers',
      off.handsSeen && !off.usingHands && !offSnap.controllers.left && !offSnap.controllers.right && offSnap.controllerHint);
    await shot(page, 'h-hands-off-hint');
    await page.evaluate(() => window.__btg.act('set:hands:true'));
    await sleep(800);
    const on = await access(page);
    check('hands: with the setting on, both tracked hands are used', on.usingHands && on.left.isHand && on.right.isHand && !(await snap(page)).controllerHint);
    // A stick aim under way when the controller gives way to a tracked hand is called off, never made (N10).
    await page.evaluate(() => { window.__iwer.primaryInputMode = 'controller'; });
    await sleep(800);
    const n0 = await snap(page);
    await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, -1));
    await sleep(400);
    const nAim = (await snap(page)).aiming;
    await page.evaluate(() => { window.__iwer.primaryInputMode = 'hand'; });
    await sleep(2000);
    const n1 = await snap(page);
    check('hands: a stick aim is called off when its controller gives way to a tracked hand (no teleport)',
      nAim === 'right' && n1.aiming === null && Math.hypot(n1.head.x - n0.head.x, n1.head.z - n0.head.z) < 0.01 && !n1.teleporting);
    await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
    // The hands are drawn (a ball on the wrist and each fingertip, one draw), within the budget.
    const drawn = await page.evaluate(() => window.__btg.drawList());
    const hs = await steadyStats(page);
    check(`hands: both hands are drawn (one instanced draw) and the view stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles`,
      on.handDots && drawn['hand-dots'] === 1 && hs.calls <= BUDGET.vrDrawCalls && hs.triangles <= BUDGET.vrTriangles, `${hs.calls} calls, ${hs.triangles} triangles`);
    await shot(page, 'h-hands-drawn');

    // The wrist panel shows only with the palm turned towards the eye; a pinch presses its button.
    await palm(page, false);
    await sleep(400);
    const down = (await access(page)).wristVisible;
    await palm(page, true);
    await sleep(400);
    const up = await access(page);
    await shot(page, 'h-hands-palm-up-wrist');
    check('hands: the wrist panel shows with the left palm up, not with it down', !down && up.left.palmUp && up.wristVisible && up.wristOn === 'left');
    // It hangs on the tracked wrist (three.js moves no grip for a hand; the game's palm group follows the wrist joint).
    const near = await page.evaluate(() => {
      const b = window.__btg.buttonInRig('wrist', 'wrist:menu');
      const p = window.__iwer.hands.left.position;
      return Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
    });
    check('hands: the wrist panel is on the tracked hand (within 30 cm of it)', near < 0.3, `${near.toFixed(2)} m`);
    const pressed = await handAim(page, 'right', 'wrist', 'wrist:menu');
    check('hands: a pinch with the right hand presses the wrist panel\'s Menu', pressed && (await snap(page)).overlay === 'menu');
    const resumed = await handAim(page, 'right', 'vrDialog', 'menu:resume');
    check('hands: a pinch presses Resume on the menu panel', resumed && (await snap(page)).overlay === null);
    await palm(page, false);

    // Only the left (other) hand tracked: it points and presses, and its pinch never aims a teleport (M8).
    await page.evaluate(() => { window.__iwer.hands.right.connected = false; });
    await sleep(600);
    const lonely = await snap(page);
    await page.evaluate(() => window.__btg.open('menu'));
    await sleep(300);
    const pressedLeft = await handAim(page, 'left', 'vrDialog', 'menu:resume');
    const afterLeft = await snap(page);
    check('hands: with only the other hand tracked it points and presses, and its pinch aims no teleport',
      lonely.pointerHand === 'left' && pressedLeft && afterLeft.overlay === null && afterLeft.aiming === null && !afterLeft.teleporting);
    await page.evaluate(() => { window.__iwer.hands.right.connected = true; });
    await sleep(600);

    // One-handed with tracked hands: the panel stays on the other hand's palm, and its build switch is pressed by pinching (M5).
    const toasts0 = (await access(page)).toasts;
    await page.evaluate(() => window.__btg.act('set:oneHand:true'));
    await sleep(200);
    const tOn = await access(page);
    await page.evaluate(() => { window.__btg.act('set:volume:2'); window.__btg.act('set:volume:3'); });
    await sleep(200);
    const tLater = await access(page);
    check('hands: switching one-handed on shows the tracked-hand hint once (not again on other settings changes)',
      tOn.toasts === toasts0 + 1 && tLater.toasts === tOn.toasts && tOn.toastText.includes('palm'), tOn.toastText);
    await palm(page, true);
    await sleep(500);
    const oh = await access(page);
    const built = await handAim(page, 'right', 'wrist', 'wrist:build');
    const oh2 = await access(page);
    check('hands: one-handed with tracked hands, the wrist panel shows on the palm, and a pinch switches to breaking',
      !oh.floatingWrist && oh.wristVisible && oh.wristOn === 'left' && built && oh2.handBreak === true && oh.handBreak === false);
    // The break switch belongs to no player: switching player (a new one, then back) puts the pinch back to placing (L7).
    await page.evaluate(() => window.__btg.act('profile:new:1'));
    await sleep(800);
    if ((await snap(page)).overlay === 'creator') await page.evaluate(() => window.__btg.act('look:done'));
    await sleep(400);
    const other = await access(page);
    await page.evaluate(() => window.__btg.act('profile:play:0'));
    await sleep(800);
    await page.evaluate(() => window.__btg.open('menu'));
    await sleep(200);
    await page.evaluate(() => window.__btg.act('menu:resume'));
    await sleep(400);
    const back0 = await access(page);
    check('hands: switching player puts the pinch back to placing', (await snap(page)).slot === 0 && other.handBreak === false && back0.handBreak === false && back0.usingHands,
      JSON.stringify([other.handBreak, back0.handBreak, back0.usingHands]));
    await palm(page, false);
    // Only the main hand tracked: one-handed play floats the panel, and turning that palm up calls it in front.
    await page.evaluate(() => { window.__iwer.hands.left.connected = false; });
    await sleep(600);
    await page.evaluate(() => {
      const x = window.__iwer.hands.right;
      x.position.set(0.15, 1.15, -0.3);
      x.quaternion.set(0, 0, 0, 1);
      const a = x.handAxes().palm;
      const s = window.__btg.snapshot().head;
      const eye = window.__btg.toRig(s.x, s.y, s.z);
      let b = [eye.x - 0.15, eye.y - 1.15, eye.z + 0.3];
      const n = Math.hypot(...b);
      b = b.map((v) => v / n);
      const cx = a[1] * b[2] - a[2] * b[1];
      const cy = a[2] * b[0] - a[0] * b[2];
      const cz = a[0] * b[1] - a[1] * b[0];
      const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const l = Math.hypot(cx, cy, cz, w);
      x.quaternion.set(cx / l, cy / l, cz / l, w / l);
    });
    await sleep(600);
    const om = await access(page);
    check('hands: one-handed with only the main hand tracked, turning its palm up calls the panel in front', om.floatingWrist && om.floatShown && om.wristVisible && om.wristOn === 'world');
    await page.evaluate(() => { window.__iwer.hands.left.connected = true; window.__iwer.hands.right.quaternion.set(0, 0, 0, 1); window.__btg.act('set:oneHand:false'); });
    await sleep(600);

    // The other hand's pinch aims a teleport; letting go makes it (in the dark, as always).
    const t0 = await snap(page);
    await page.evaluate(() => {
      const x = window.__iwer.hands.left;
      x.position.set(-0.15, 1.2, -0.3);
      x.quaternion.set(Math.sin(-0.35), 0, 0, Math.cos(-0.35));
      x.updatePinchValue(1);
    });
    await sleep(600);
    const aiming = (await snap(page)).aiming;
    await page.evaluate(() => window.__iwer.hands.left.updatePinchValue(0));
    await sleep(2000);
    const t1 = await snap(page);
    check('hands: the left pinch aims a teleport and letting go teleports', aiming === 'left' && Math.hypot(t1.head.x - t0.head.x, t1.head.z - t0.head.z) > 0.5,
      `${aiming}, moved ${Math.hypot(t1.head.x - t0.head.x, t1.head.z - t0.head.z).toFixed(2)} m`);
    const jumps = await page.evaluate(() => window.__btg.litJumps());
    check('hands: the teleport happened in the dark (no lit jump)', jumps === 0, String(jumps));

    // A battle by pinching Start on the talk panel; the index fingertips touch the pads.
    await goNear(page, 'd1');
    const started = await handAim(page, 'right', 'talk', 'battle:story:d1');
    await waitFor(page, () => window.__btg.snapshot().battle).catch(() => null);
    check('hands: a pinch on the talk panel starts the battle', started && (await snap(page)).battle);
    await page.evaluate(() => {
      const pads = window.__btg.padsInRig();
      const hands = [window.__iwer.hands.right, window.__iwer.hands.left];
      const rest = [[0.35, 0.7, 0.05], [-0.35, 0.7, 0.05]];
      hands[0].setPin({ anchor: 'index-tip', target: rest[0] });
      hands[1].setPin({ anchor: 'index-tip', target: rest[1] });
      const done = new Set();
      const tick = () => {
        const s = window.__btg.snapshot();
        if (!s.battle || s.battleResult) return;
        const { time, notes } = window.__btg.battleNotes();
        let k = 0;
        notes.forEach((n, i) => {
          if (n.state !== 0 || done.has(i) || n.t - time > 0.03) return;
          done.add(i);
          const hand = k++ % 2;
          const p = pads[n.lane];
          hands[hand].setPin({ anchor: 'index-tip', target: [p.x, p.y, p.z + 0.03] });
          setTimeout(() => hands[hand].setPin({ anchor: 'index-tip', target: rest[hand] }), 110);
        });
        setTimeout(tick, 10);
      };
      tick();
    });
    await sleep(8000);
    const notes = await page.evaluate(() => window.__btg.battleNotes().notes);
    const hit = notes.filter((n) => n.state === 1).length;
    const judged = notes.filter((n) => n.state !== 0).length;
    check('hands: the index fingertips hit the pads', judged > 4 && hit >= judged * 0.6, `${hit} of ${judged} judged notes hit`);
    await shot(page, 'h-hands-battle');
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 120000);
    await page.evaluate(() => { window.__iwer.hands.right.setPin(null); window.__iwer.hands.left.setPin(null); });
    const back = await handAim(page, 'right', 'battle', 'battle:continue').catch(() => false);
    if (!back) await page.evaluate(() => window.__btg.act('battle:continue'));
    await waitFor(page, () => window.__btg.snapshot().mode === 'play', undefined, 10000).catch(() => null);
    await sleep(500);

    // A delivery: the box rides on the other hand's palm.
    await goNear(page, 'job');
    await page.evaluate(() => window.__btg.act('delivery:open'));
    await waitFor(page, () => window.__btg.snapshot().overlay === 'fee');
    await page.evaluate(() => window.__btg.act('fee:0'));
    await waitFor(page, () => !!window.__btg.snapshot().delivery);
    await palm(page, true);
    await sleep(500);
    const held = await access(page);
    check('hands: a carried box rides on the other hand\'s palm', held.carried?.on === 'palm' && held.wristVisible, JSON.stringify(held.carried));

    // Tracking lost: the wrist panel and the box are not left in the air; a calm pause after (not before) a second; nothing moves.
    const p0 = await snap(page);
    await page.evaluate(() => { window.__iwer.hands.left.connected = false; window.__iwer.hands.right.connected = false; });
    await sleep(600);
    const early = await snap(page);
    const gone = await access(page);
    await sleep(1400);
    const p1 = await snap(page);
    const lostAt = await access(page);
    const side = gone.carried ? Math.hypot(gone.carried.x - p0.head.x, gone.carried.z - p0.head.z) : -1;
    check('hands: lost hands leave no wrist panel behind, and the box rests at the player\'s side',
      !gone.wristVisible && gone.carried?.on === 'rest-left' && side > 0 && side < 0.6 && gone.carried.y < p0.head.y - 0.3 && !gone.handDots,
      JSON.stringify(gone.carried));
    check('hands: the game pauses after a second without hands (not before), and the player is not moved',
      early.overlay === null && p1.overlay === 'paused' && p1.head.x === p0.head.x && p1.head.z === p0.head.z && !lostAt.wristVisible, `${early.overlay} then ${p1.overlay}`);
    await shot(page, 'h-hands-lost-pause');
    // One-handed in a battle with only the main hand tracked: a palm held up to the face for a second opens the menu (M5).
    await page.evaluate(() => { window.__iwer.hands.right.connected = true; window.__btg.act('menu:resume'); window.__btg.act('set:oneHand:true'); });
    await sleep(800);
    // The delivery runs out first (a battle does not start during one).
    await page.evaluate(() => window.__btg.deliverySeconds(0.2));
    await waitFor(page, () => !window.__btg.snapshot().delivery, undefined, 10000);
    await sleep(500);
    await goNear(page, 'd2');
    await page.evaluate(() => window.__btg.act('battle:story:d2'));
    await waitFor(page, () => window.__btg.snapshot().battle);
    await sleep(800);
    const b0 = await snap(page);
    await page.evaluate(() => {
      const x = window.__iwer.hands.right;
      x.setPin(null);
      x.position.set(0.12, 1.45, -0.3);
      x.quaternion.set(0, 0, 0, 1);
      const a = x.handAxes().palm;
      const s = window.__btg.snapshot().head;
      const eye = window.__btg.toRig(s.x, s.y, s.z);
      let b = [eye.x - 0.12, eye.y - 1.45, eye.z + 0.3];
      const n = Math.hypot(...b);
      b = b.map((v) => v / n);
      const cx = a[1] * b[2] - a[2] * b[1];
      const cy = a[2] * b[0] - a[0] * b[2];
      const cz = a[0] * b[1] - a[1] * b[0];
      const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const l = Math.hypot(cx, cy, cz, w);
      x.quaternion.set(cx / l, cy / l, cz / l, w / l);
    });
    await sleep(500);
    const early2 = (await snap(page)).overlay;
    await sleep(1500);
    const b1 = await snap(page);
    check('hands: one-handed in a battle with only the main hand tracked, a palm held up to the face for a second opens the menu (not at once)',
      b0.battle && b0.overlay === null && early2 === null && b1.overlay === 'menu' && b1.battle, `${early2} then ${b1.overlay}`);
    await shot(page, 'h-hands-palm-menu-battle');
    check('no console errors (hand tracking)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- the frame loop makes little garbage ----------
  /**
   * In a browser of its own that can collect garbage on demand and report the heap exactly: after a
   * collection, the heap's growth over 1.5 seconds divided by the frames drawn, five times; the
   * middle reading counts, after ten seconds of warming up. On a screen only: in emulated VR the emulator's own objects (poses,
   * transforms) are most of what a frame leaves, which says nothing about the game.
   */
  async function allocTest() {
    const { chromium } = createRequire(import.meta.url)('playwright');
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const perFrame = () => page.evaluate(async () => {
      const samples = [];
      for (let k = 0; k < 5; k++) {
        window.gc();
        const h0 = performance.memory.usedJSHeapSize;
        const f0 = window.__btg.snapshot().frames;
        await new Promise((r) => setTimeout(r, 1500));
        const h1 = performance.memory.usedJSHeapSize;
        const f1 = window.__btg.snapshot().frames;
        samples.push(Math.max(0, h1 - h0) / Math.max(1, f1 - f0));
      }
      return samples.sort((a, b) => a - b)[2];
    });
    await load(page);
    await play(page);
    // Ten seconds first, so the browser has compiled the frame loop as it runs for a while (code that
    // runs only a few times keeps its numbers in small heap objects).
    await sleep(10000);
    const inPlay = await perFrame();
    await desktopBattle(page, 'd1');
    await sleep(3000);
    const inBattle = await perFrame();
    check(`the frame loop leaves at most ${BUDGET.allocBytesPerFrame / 1000} kB of garbage a frame, in play and in a battle (a screen)`,
      inPlay <= BUDGET.allocBytesPerFrame && inBattle <= BUDGET.allocBytesPerFrame && errors.length === 0,
      `${(inPlay / 1000).toFixed(1)} kB in play, ${(inBattle / 1000).toFixed(1)} kB in a battle`);
    await browser.close();
  }

  if (!part || part === 'desktop') await desktopTest();
  if (!part || part === 'vr') await vrTest();
  if (!part || part === 'vr' || part === 'academy') await academyRefitTest();
  if (!part || part === 'hands') await handsTest();
  if (!part || part === 'alloc') await allocTest();
}
