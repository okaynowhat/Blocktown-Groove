import { clickPanel, nextFrame } from './interactions.mjs';
// End-to-end checks for 0.4.0 "Block Academy": a whole course on desktop (with a wrong answer on
// every question), course 2 opening after course 1, the reward paid once, locked courses and
// lessons, leaving and resuming a lesson, the board blocking battles and deliveries and the other
// way round, profile switch, other tab, headset off and leaving VR in the middle of a lesson, two
// mini-game lessons in emulated VR (GO pressed by hand and by the ray), the draw call budgets with
// the board open, and a screenshot of representative pages and every mini-game in both languages.

/** Professor Block's 2D corner tile, and a tile beside it to stand on. */
const BLOCK = [16, 6];
const STAND = [18, 6];
/** The lessons with a mini-game: [course, lesson, kind]. */
const MINIS = [[0, 3, 'mine'], [1, 1, 'fee'], [1, 5, 'ln'], [2, 1, 'diff'], [3, 0, 'hash'], [4, 1, 'dice'], [5, 0, 'halv'], [5, 4, 'scam']];

/** A format 4 save: one player with the story done (so no goal pages pop up) and the given academy progress. */
function saveWith(acad, lang = 'en', over = {}) {
  const flags = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
  const p = {
    ni: 3, look: { skin: 2, hair: 1, hairc: 1, shirt: 2, pants: 1 },
    settings: { posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right' },
    coins: 0, blocks: 10, placed: [], items: flags(['cap', 'shades', 'jacket', 'shoes', 'crown'], true),
    owned: {}, wear: {}, done: flags(['r1', 'r2', 'r3', 'boss'], true),
    best: {}, node: { height: 0, pending: 0, rejected: 0 }, crownSeen: true, acad, ...over,
  };
  return JSON.stringify({ fmt: 4, lang, cur: 0, slots: [p, null, null], chest: null });
}

export async function academyTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, press, vrDoneCreator, base, BUDGET } = h;

  const load = async (page, text) => {
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, text);
    await page.goto(base);
    await page.waitForSelector('.slots');
  };
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[0]);
  const lesson = async (page) => (await snap(page)).academy?.lesson ?? null;
  const goToBlock = async (page) => {
    await page.evaluate(([a, b, c, d]) => window.__btg.warp(a, b, c, d), [...STAND, ...BLOCK]);
    await waitFor(page, () => window.__btg.snapshot().talk === 'acad');
    await sleep(200);
  };
  const openBoard = async (page) => {
    await goToBlock(page);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().academy !== null);
    await sleep(200);
    // The board stands beside Professor Block, not where the view points: turn to it, as a player would.
    if (!(await snap(page)).xr) await faceBoard(page);
    await sleep(200);
  };
  const faceBoard = (page) => page.evaluate(() => {
    const s = window.__btg.snapshot();
    const b = s.academy.board;
    window.__btg.look(Math.atan2(-(b.x - s.head.x), -(b.z - s.head.z)), Math.atan2(b.y - s.head.y, Math.hypot(b.x - s.head.x, b.z - s.head.z)));
  });

  // GO's 300 ms guard counts simulated time, which is capped per frame.
  const ready = (page) => waitFor(page, () => window.__btg.snapshot().academy?.goReady);
  const clicker = (page) => async (id) => {
    if (id === 'acad:go') await ready(page);
    await clickPanel(page, 'board', id);
  };
  /** VR: points the right controller at a board button and pulls the trigger. */
  const rayer = (page) => async (id) => {
    if (id === 'acad:go') await ready(page);
    if (!(await aim(page, 'right', 'board', id))) throw new Error(`could not point at ${id}`);
    await sleep(200);
  };
  const boardPose = async (page) => (await snap(page)).academy?.board ?? null;
  const samePose = (a, b) => !!a && !!b && ['x', 'y', 'z', 'yaw'].every((k) => Math.abs(a[k] - b[k]) < 1e-6);
  /** VR: puts the right hand on the GO button on the table, then lifts it away. */
  const handGo = (page) => async () => {
    await ready(page);
    await waitFor(page, () => window.__btg.snapshot().academy?.armed.right);
    const at = await page.evaluate(() => window.__btg.goInRig());
    await page.evaluate((g) => { const c = window.__iwer.controllers.right; c.quaternion.set(0, 0, 0, 1); c.position.set(g.x, g.y + 0.02, g.z + 0.06); }, at);
    await waitFor(page, () => window.__btg.snapshot().academy?.armed.right === false);
    await page.evaluate((g) => window.__iwer.controllers.right.position.set(g.x + 0.1, g.y + 0.35, g.z + 0.25), at);
    await nextFrame(page);
  };

  /**
   * Plays the open lesson to its end: GO through the story, the mini-game (with a wrong try first
   * where the 2D game has one), the question (a wrong answer first when asked), and Next.
   * `go` presses GO or Next; `button` presses any other board button. Calls `atMini` once on the
   * mini-game page after its first move, for a screenshot.
   */
  async function playLesson(page, { go, button, wrongFirst = false, atMini = null, atQuestion = null, atDone = null }) {
    let shotMini = false;
    let triedWrong = false;
    let wrongSeen = false;
    for (let guard = 0; guard < 300; guard++) {
      const l = await lesson(page);
      if (!l) return { wrongSeen };
      if (l.step < 3) await go();
      else if (l.step === 3) {
        const m = l.m;
        if (l.mini === 'fee' && !m.fee.shown) await button(`acad:fee:${triedWrong ? 2 : 0}`);
        else if (l.mini === 'scam' && !m.scam.shown) {
          const right = [1, 1, 0, 1][m.scam.i] ? 0 : 1;
          await button(`acad:scam:${m.scam.i === 0 && !triedWrong ? 1 - right : right}`);
        } else if (l.mini === 'diff' && !m.diff.shown) await button(`acad:diff:${m.diff.round}`);
        if (l.mini === 'fee' || l.mini === 'scam') triedWrong = true;
        await go();
        if (!shotMini && atMini) {
          shotMini = true;
          await atMini(l.mini);
        }
      } else if (l.step === 4) {
        if (atQuestion) await atQuestion();
        if (wrongFirst && !l.wrong && !wrongSeen) {
          await button(`acad:opt:${(l.r + 1) % 3}`);
          const after = await lesson(page);
          wrongSeen = after.wrong && after.step === 4;
        } else await button(`acad:opt:${l.r}`);
      } else {
        if (atDone) await atDone();
        await go();
      }
    }
    throw new Error('the lesson did not end');
  }

  // ---------- desktop: a whole course, unlocks, reward once, locks, leaving and resuming ----------
  async function courseTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true, uploads: true });
    await load(page, saveWith([0, 0, 0, 0, 0, 0]));
    await play(page);
    const click = clicker(page);
    await openBoard(page);
    await shot(page, 'a-en-list-new');

    // The board stays where it was put: looking around and small steps do not move it (finding 2).
    const p0 = await boardPose(page);
    const yaw0 = (await snap(page)).yaw;
    await page.evaluate((y) => window.__btg.look(y + 1.2, 0.3), yaw0);
    await nextFrame(page);
    const head0 = (await snap(page)).head;
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x + 0.3, z + 0.2), head0);
    await nextFrame(page);
    const p1 = await boardPose(page);
    await faceBoard(page);
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), head0);
    await nextFrame(page);
    check('the board does not move when the player looks around or takes a small step', samePose(p0, p1) && samePose(p0, await boardPose(page)), JSON.stringify([p0, p1]));
    const seen = await page.evaluate(() => window.__btg.boardSeen());
    check('the board is in plain view, 1.6 to 2.0 m from the eye', seen.seen && seen.dist >= 1.6 && seen.dist <= 2.0, `${seen.dist.toFixed(2)} m`);
    const placed0 = (await snap(page)).placed;
    await page.mouse.click(120, 650);
    await nextFrame(page);
    await page.mouse.click(120, 650, { button: 'right' });
    await nextFrame(page);
    check('nothing is built while the board is open', (await snap(page)).placed === placed0 && (await snap(page)).blocks === 10);
    const s0 = await snap(page);
    check('Professor Block opens the board: a lesson activity with course 1 shown', s0.activity === 'lesson' && s0.academy.course === 0 && s0.talk === null);

    // Locks: course 2 before course 1, lesson 2 before lesson 1.
    await click('acad:tab:1');
    await click('acad:lesson:0');
    check('a later course is locked, with the 2D reason', (await snap(page)).academy.msg === 'course2Locked' && (await lesson(page)) === null);
    await shot(page, 'a-en-list-locked');
    await click('acad:tab:0');
    await click('acad:lesson:1');
    check('a later lesson is locked until the one before is passed', (await snap(page)).academy.msg === 'acadLocked');

    // Leaving in the middle: Back, walking away and reloading all lose nothing and pay nothing.
    await click('acad:lesson:0');
    await click('acad:go');
    await click('acad:go');
    check('GO turns the story pages', (await lesson(page)).step === 2);
    await click('acad:back');
    check('Back leaves the lesson for the course list, nothing stored', (await lesson(page)) === null && (await snap(page)).academy !== null && (await stored(page)).acad[0] === 0);
    await click('acad:lesson:0');
    check('the lesson starts again at its first page', (await lesson(page)).step === 0);
    await click('acad:go');
    await page.evaluate(() => window.__btg.warpTo(60, 12));
    await waitFor(page, () => !window.__btg.snapshot().academy);
    check('walking away closes the board and ends the activity', (await snap(page)).academy === null && (await snap(page)).activity === 'none');
    await openBoard(page);
    await click('acad:lesson:0');
    for (let i = 0; i < 3; i++) await click('acad:go');
    const q = await lesson(page);
    await page.reload();
    await play(page);
    const r = await snap(page);
    check('reloading on the question page stores nothing and pays nothing', q.step === 4 && r.coins === 0 && (await stored(page)).acad[0] === 0 && r.academy === null);

    // The whole of course 1 by mouse, a wrong answer first on every question.
    await openBoard(page);
    let coins = 0;
    let wrongAll = true;
    let kept = true;
    for (let i = 0; i < 7; i++) {
      await click(`acad:lesson:${i}`);
      const res = await playLesson(page, {
        go: () => click('acad:go'), button: click, wrongFirst: true,
        atMini: i === 3 ? () => shot(page, 'a-en-mini-mine') : null,
        atQuestion: i === 0 ? () => shot(page, 'a-en-question') : null,
        atDone: i === 0 || i === 6 ? () => shot(page, i === 0 ? 'a-en-done' : 'a-en-course-done') : null,
      });
      wrongAll &&= res.wrongSeen;
      const s = await snap(page);
      kept &&= s.coins === coins + 15 && s.acad[0] === (1 << (i + 1)) - 1;
      coins = s.coins;
    }
    check('a wrong answer says try again and stays on the question (every lesson)', wrongAll);
    check('each lesson of course 1 pays 15 coins once and is stored', kept && coins === 105, `coins ${coins}`);
    const st = await stored(page);
    check('finishing course 1 gives the Hoodie, owned and worn, and stores 7 of 7', st.owned.hoodie === true && st.wear.hoodie === true && st.acad[0] === 127 && st.coins === 105);
    await click('acad:tab:1');
    await click('acad:lesson:0');
    check('course 2 opens after course 1', (await lesson(page))?.c === 1);
    await click('acad:back');
    await shot(page, 'a-en-list-course2');

    // Replaying a passed lesson pays nothing.
    await click('acad:tab:0');
    await click('acad:lesson:2');
    await playLesson(page, { go: () => click('acad:go'), button: click });
    check('replaying a passed lesson pays nothing', (await snap(page)).coins === 105);

    // E presses GO on desktop too. Dispatch both taps in the same task so
    // renderer stalls cannot accidentally separate them by the full cooldown.
    await click('acad:lesson:0');
    await ready(page);
    await page.keyboard.press('KeyE');
    await nextFrame(page);
    check('E turns a page like GO', (await lesson(page)).step === 1);
    await ready(page);
    await page.evaluate(() => {
      for (let i = 0; i < 2; i++) {
        for (const type of ['keydown', 'keyup']) {
          window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE', key: 'e' }));
        }
      }
    });
    await nextFrame(page);
    check('two GO presses within 300 ms turn one page', (await lesson(page)).step === 2);
    await click('acad:prev');
    check('the page before goes back one story page', (await lesson(page)).step === 1);
    await shot(page, 'a-en-story-prev');
    await click('acad:go');
    await click('acad:go');
    await click(`acad:opt:${((await lesson(page)).r + 1) % 3}`);
    await shot(page, 'a-en-question-wrong');
    await click('acad:reread');
    const rr = await lesson(page);
    check('Read again goes back to the first story page, wrong answer cleared, nothing stored or paid', rr.step === 0 && !rr.wrong && (await snap(page)).coins === 105 && (await stored(page)).acad[0] === 127);
    await click('acad:back');

    // Bytes uploaded per GO press: at most one board upload (finding 8).
    await click('acad:tab:1');
    await click('acad:lesson:0');
    const u0 = (await snap(page)).academy.uploads;
    await page.evaluate(() => { window.__up.n = 0; window.__up.bytes = 0; });
    for (let k = 0; k < 2; k++) await click('acad:go');
    const up = await page.evaluate(() => window.__up);
    const u1 = (await snap(page)).academy.uploads;
    check(`a GO press uploads at most ${BUDGET.academyUploadBytesPerPress / 1e6} MB (one board repaint)`, up.bytes / 2 <= BUDGET.academyUploadBytesPerPress && u1 - u0 === 2,
      `${(up.bytes / 1e6).toFixed(2)} MB in ${up.n} uploads for 2 presses; ${u1 - u0} board repaints`);
    await click('acad:back');

    // The Goals page and the goal line count lessons.
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click('[data-id="menu:goals"]');
    await sleep(250);
    const goals = await page.textContent('.dialog-box');
    check('the Goals page shows the academy line', goals.includes('Block Academy: 7 of 42 lessons'), goals.slice(0, 200));
    await shot(page, 'a-en-goals');
    for (let i = 0; i < 3 && (await snap(page)).overlay; i++) {
      await page.keyboard.press('Escape');
      await sleep(300);
    }
    check('the board is still open after the menu', (await snap(page)).academy !== null);
    check('no console errors (academy course)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- desktop: the board and other activities block each other; interruptions ----------
  async function blockTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith([3, 0, 0, 0, 0, 0]));
    await play(page);
    const click = clicker(page);
    await openBoard(page);
    await click('acad:lesson:2');
    await click('acad:go');
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click('[data-id="menu:freeplay"]');
    await sleep(250);
    const disabled = await page.evaluate(() => [...document.querySelectorAll('[data-id^="battle:free:"]')].every((x) => x.disabled));
    check('no battle starts while the board is open', disabled);
    for (let i = 0; i < 3 && (await snap(page)).overlay; i++) {
      await page.keyboard.press('Escape');
      await sleep(300);
    }
    check('the lesson is where it was after the menu', (await lesson(page))?.step === 1);

    // Another tab: the game pauses, and the lesson waits on its page.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await sleep(300);
    const away = await snap(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    for (let i = 0; i < 3 && (await snap(page)).overlay; i++) {
      await page.keyboard.press('Escape');
      await sleep(300);
    }
    check('another tab pauses the game and the lesson stays on its page', away.overlay !== null && (await lesson(page))?.step === 1, `overlay ${away.overlay}`);

    // Switching player in the middle of a lesson closes the board; each player keeps their own progress.
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click('[data-id="menu:profiles"]');
    await page.click('[data-id="profile:new:1"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'creator');
    await page.click('[data-id="look:done"]');
    await sleep(300);
    const other = await snap(page);
    check('switching player closes the board; the new player starts with no lessons', other.academy === null && other.activity === 'none' && other.acad.every((x) => x === 0));
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click('[data-id="menu:profiles"]');
    await page.click('[data-id="profile:play:0"]');
    await sleep(500);
    check('the first player still has their lessons', (await snap(page)).acad[0] === 3);

    // A delivery blocks the board; Professor Block offers nothing until it ends.
    // The destination is random: one that happens to be at Professor Block is delivered and another taken.
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => window.__btg.warp(38, 24, 36, 24));
      await waitFor(page, () => window.__btg.snapshot().talk === 'job');
      await page.keyboard.press('KeyE');
      await page.click('[data-id="fee:0"]');
      await waitFor(page, () => window.__btg.snapshot().delivery);
      const dest = (await snap(page)).delivery.dest;
      if (Math.hypot(dest.x - (STAND[0] * 2 + 1), dest.z - (STAND[1] * 2 + 1)) > 8) break;
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), dest);
      await waitFor(page, () => !window.__btg.snapshot().delivery);
    }
    await goToBlock(page);
    await page.keyboard.press('KeyE');
    await sleep(400);
    check('the board does not open during a delivery', (await snap(page)).academy === null && (await snap(page)).activity === 'delivery');
    await shot(page, 'a-en-blocked-delivery');
    check('no console errors (academy blocking)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- desktop screenshots: every mini-game and the representative pages, both languages ----------
  async function pagesTest(lang) {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    // Everything open: course 6 has lessons 1 to 4 passed, so the scam lesson (5) is next.
    await load(page, saveWith([127, 127, 127, 127, 127, 15], lang));
    await play(page);
    const click = clicker(page);
    await openBoard(page);
    await shot(page, `a-${lang}-list-all`);
    let shots = 0;
    for (const [c, i, kind] of MINIS) {
      await click(`acad:tab:${c}`);
      await click(`acad:lesson:${i}`);
      const done = [];
      await playLesson(page, {
        go: () => click('acad:go'), button: click,
        atMini: async (k) => {
          await shot(page, `a-${lang}-mini-${kind}`);
          done.push(k);
          shots++;
        },
        atDone: c === 1 && i === 1 ? async () => {
          await click('acad:note');
          await shot(page, `a-${lang}-grown-note`);
          await click('acad:noteBack');
        } : null,
      });
      if (done[0] !== kind) check(`the ${kind} lesson shows its mini-game`, false, `${done[0]}`);
    }
    check(`every mini-game played and photographed on desktop (${lang})`, shots === MINIS.length);
    check(`passing the scam lesson stores it (${lang})`, (await snap(page)).acad[5] === 31);
    await click('acad:tab:3');
    await click('acad:lesson:2');
    await shot(page, `a-${lang}-story`);
    await click('acad:back');
    // The heaviest academy scene on desktop: the board open with Downtown behind it.
    await sleep(400);
    const stats = await page.evaluate(() => window.__btg.stats());
    check(`the board open (desktop) stays within ${BUDGET.desktopDrawCalls} draw calls and ${BUDGET.desktopTriangles} triangles`,
      stats.calls <= BUDGET.desktopDrawCalls && stats.triangles <= BUDGET.desktopTriangles, `${stats.calls} calls, ${stats.triangles} triangles`);
    check(`no console errors (academy pages, ${lang})`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- emulated VR: two mini-game lessons, GO by hand and by the ray; headset off; leaving VR ----------
  async function vrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle(), { uploads: true });
    await load(page, saveWith([127, 0, 0, 0, 0, 0]));
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(800);
    await vrDoneCreator(page);
    const ray = rayer(page);
    const hand = handGo(page);
    await goToBlock(page);
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().academy !== null);
    await sleep(400);
    const view = await page.evaluate(() => window.__btg.inView('board'));
    check('VR: the board opens in plain view at reading distance', view.visible && view.dist >= 0.9 && view.dist <= 2.0, `${view.dist.toFixed(2)} m, ${view.off.toFixed(0)} degrees off`);
    await shot(page, 'a-vr-list');

    // The board stays put while the head moves and turns (finding 2).
    const b0 = await boardPose(page);
    await page.evaluate(() => {
      window.__iwer.position.set(window.__iwer.position.x + 0.25, window.__iwer.position.y - 0.1, window.__iwer.position.z + 0.2);
      window.__iwer.quaternion.set(0, Math.sin(0.5), 0, Math.cos(0.5));
    });
    await sleep(500);
    const b1 = await boardPose(page);
    await page.evaluate(() => {
      window.__iwer.position.set(window.__iwer.position.x - 0.25, window.__iwer.position.y + 0.1, window.__iwer.position.z - 0.2);
      window.__iwer.quaternion.set(0, 0, 0, 1);
    });
    await sleep(400);
    check('VR: the board stays where it is while the head moves and turns', samePose(b0, b1) && samePose(b0, await boardPose(page)), JSON.stringify([b0, b1]));

    // A lesson started the way a child does it: the main hand pointing at the board from chest
    // height, about where the table goes. The plate must not press itself (finding 1).
    const pointAt = await page.evaluate(() => {
      const s = window.__btg.snapshot();
      const head = window.__btg.toRig(s.head.x, s.head.y, s.head.z);
      const b = s.academy.board;
      const to = window.__btg.toRig(b.x, b.y, b.z);
      const d = Math.hypot(to.x - head.x, to.z - head.z);
      const fx = (to.x - head.x) / d;
      const fz = (to.z - head.z) / d;
      // Forward 0.32 m, right 0.12 m, 0.25 m below the eye.
      return { x: head.x + fx * 0.32 - fz * 0.12, y: head.y - 0.25, z: head.z + fz * 0.32 + fx * 0.12 };
    });
    await ray('acad:tab:1');
    const started = await aim(page, 'right', 'board', 'acad:lesson:0', true, pointAt);
    await sleep(1000);
    const st0 = await snap(page);
    const plate = await page.evaluate(() => window.__btg.goInRig());
    const gap = Math.hypot(plate.x - pointAt.x, plate.y + 0.02 - pointAt.y, plate.z - pointAt.z);
    check('VR: starting a lesson with the hand where the table goes does not press GO; the plate is put clear of the hand',
      started && st0.academy.lesson?.step === 0 && st0.academy.table && gap >= 0.2, `step ${st0.academy.lesson?.step}, plate ${gap.toFixed(2)} m from the hand`);
    await shot(page, 'a-vr-pointing-start');
    // The other hand resting near the plate does not stop the main hand pressing it (finding 6).
    await page.evaluate((g) => {
      window.__iwer.controllers.left.position.set(g.x - 0.15, g.y + 0.05, g.z + 0.12);
      window.__iwer.controllers.right.position.set(0.3, 0.9, -0.1);
    }, plate);
    await sleep(400);
    await hand();
    await hand();
    check('VR: with the other hand resting by the plate, the main hand still presses GO each time', (await lesson(page))?.step === 2);
    await page.evaluate(() => window.__iwer.controllers.left.position.set(-0.3, 0.9, -0.1));
    await playLesson(page, { go: hand, button: ray });
    await ray('acad:lesson:1');
    const t0 = await snap(page);
    check('VR: a lesson puts the GO table within reach', t0.academy.table === true);
    let byHand = 0;
    const handCount = async () => { byHand++; await hand(); };
    await playLesson(page, {
      go: handCount, button: ray,
      atMini: async () => {
        await shot(page, 'a-vr-mini-fee');
        const stats = await page.evaluate(() => window.__btg.stats());
        check(`VR: a lesson with the table stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
          stats.calls <= BUDGET.vrDrawCalls && stats.triangles <= BUDGET.vrTriangles, `${stats.calls} calls, ${stats.triangles} triangles`);
      },
    });
    check('VR: the fee lesson is played with the hand on GO', (await snap(page)).acad[1] === 3 && byHand >= 5, `${byHand} presses`);

    // Course 2, lessons 3 to 5 by the ray only, then lesson 6 (Lightning) by the ray.
    for (const i of [2, 3, 4, 5]) {
      await ray(`acad:lesson:${i}`);
      await playLesson(page, { go: () => ray('acad:go'), button: ray, atMini: i === 5 ? () => shot(page, 'a-vr-mini-ln') : null });
    }
    check('VR: the Lightning lesson is played with the ray on GO', (await snap(page)).acad[1] === 63);

    // Headset off in the middle of a lesson: paused, the page is kept.
    await ray('acad:lesson:6');
    await handGo(page)();
    await page.evaluate(() => window.__iwer.updateVisibilityState('hidden'));
    await sleep(300);
    const off = await snap(page);
    await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
    await sleep(300);
    await press(page, 'right', 'b-button');
    await sleep(500);
    check('VR: headset off pauses, and the lesson is still on its page after', off.overlay === 'paused' && (await lesson(page))?.step === 1 && (await snap(page)).overlay === null);
    await shot(page, 'a-vr-story');

    // Leaving VR in the middle of a lesson closes the board; nothing is lost.
    await page.evaluate(() => window.__iwer.activeSession.end());
    await sleep(800);
    const out = await snap(page);
    check('VR: leaving VR mid-lesson closes the board and keeps the progress', !out.xr && out.academy === null && out.activity === 'none' && (await stored(page)).acad[1] === 63);
    check('no console errors (academy, VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- a real 0.3.0 save becomes the current format (6) without loss ----------
  async function migrateTest() {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const old = readFileSync(join(h.root, 'test/fixtures/save-0.3.0.json'), 'utf8').trim();
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, old);
    await sleep(500);
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')));
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('-backup-')));
    const o = JSON.parse(old);
    check('a real 0.3.0 save becomes format 7, every player kept, and the original is backed up once',
      st.fmt === 7 && st.slots[0].coins === o.slots[0].coins && JSON.stringify(st.slots[0].fun) === JSON.stringify(o.slots[0].fun)
      && st.slots[0].acad.every((x) => x === 0) && keys.length === 1 && (await page.evaluate((k) => localStorage.getItem(k), keys[0])) === old);
    await play(page);
    check('the migrated player plays on', (await snap(page)).coins === o.slots[0].coins && errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  await migrateTest();
  await courseTest();
  await blockTest();
  await pagesTest('en');
  await pagesTest('et');
  await vrTest();
}
