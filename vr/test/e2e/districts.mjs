import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// End-to-end checks for 0.5.0 "districts two to four": a real 0.4.0 save converted, each district's
// whole story to its crown on desktop (three rivals, the event lost and won, a delivery, the boss),
// travel with Captain Coral's guide, a tour of a locked district, carrying the node to another
// district, Freeplay songs from another district, the GPU memory after ten round trips, and in
// emulated VR the trip there and back (the fade with its panel, and what interrupts it), a battle,
// the event and a delivery in each district, a tour, and the budgets in every district; with a
// screenshot of each district from its spawn and of each new panel in both languages.

const IDS = ['down', 'shore', 'frost', 'hills'];

/** A format 5 save: one player who has won Downtown (so Sunset Shore is open), and anything else given. */
function saveWith(over = {}, lang = 'en') {
  const flags = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
  const p = {
    ni: 4, look: { skin: 1, hair: 2, hairc: 3, shirt: 1, pants: 2 },
    settings: { posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right' },
    coins: 60, blocks: 10, d: 0,
    items: flags(['cap', 'shades', 'jacket', 'shoes', 'crown'], true), owned: {}, wear: {},
    done: flags(['r1', 'r2', 'r3', 'boss'], true), best: {},
    crownSeen: { down: true, shore: false, frost: false, hills: false }, ...over,
  };
  return JSON.stringify({ fmt: 5, lang, cur: 0, slots: [p, null, null], chest: null });
}

/** Everything won in a district (to open the next one for a test that does not play it). */
const wonDistrict = (i) => {
  const items = [['cap', 'shades', 'jacket', 'shoes', 'crown'], ['straw', 'lei', 'palm', 'sandals', 'shell'], ['beanie', 'scarf', 'parka', 'skates', 'icecrown'], ['miner', 'keyneck', 'vest', 'boots', 'blockcrown'],
    ['glowcap', 'specs', 'lightj', 'glowkicks', 'neoncrown'], ['aviator', 'goggles', 'flightj', 'windboots', 'skycrown'], ['rhelmet', 'dscarf', 'racesuit', 'dshoes', 'suncrown'],
    ['lavahat', 'heatgog', 'ashcoat', 'lavaboots', 'firecrown'], ['divecap', 'divemask', 'wetsuit', 'fins', 'pearlcrown'], ['spacehelm', 'starvisor', 'spacesuit', 'moonboots', 'starcrown']][i];
  const p = ['r', 's', 'f', 'h', 'e', 'k', 'd', 'w', 'u', 'x'][i];
  const ids = [`${p}1`, `${p}2`, `${p}3`, p === 'r' ? 'boss' : `${p}boss`];
  return { items: Object.fromEntries(items.map((k) => [k, true])), done: Object.fromEntries(ids.map((k) => [k, true])) };
};
const merge = (...parts) => ({
  items: Object.assign({}, ...parts.map((p) => p.items)),
  done: Object.assign({}, ...parts.map((p) => p.done)),
});

export async function districtTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, press, vrDoneCreator, base, BUDGET, root } = h;

  const load = async (page, text) => {
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, text);
    await page.goto(base);
    await page.waitForSelector('.slots');
  };
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[0]);
  const goNear = async (page, key) => {
    const ok = await page.evaluate((k) => window.__btg.goNear(k), key);
    if (!ok) throw new Error(`nobody called ${key} here (${(await snap(page)).district})`);
    await waitFor(page, (k) => window.__btg.snapshot().talk === k, key);
    await sleep(250);
  };
  const clickPanel = async (page, panel, id) => {
    const p = await page.evaluate(([panel, id]) => window.__btg.buttonOnScreen(panel, id), [panel, id]);
    if (!p || p.x < 0 || p.y < 0 || p.x > 1280 || p.y > 720) throw new Error(`no button ${id} on ${panel}`);
    // Give the guide highlight its first render during warm-up, before the memory baseline.
    await page.mouse.move(p.x, p.y);
    await waitFor(page, (button) => window.__btg.snapshot().hover === button, id);
    await page.mouse.click(p.x, p.y);
    await sleep(350);
  };
  /** Desktop: turns to a world panel so its buttons are on the screen (a player turns the mouse). */
  const face = (page, panel) => page.evaluate(async (name) => {
    const v = window.__btg.panelAt(name);
    const s = window.__btg.snapshot();
    window.__btg.look(Math.atan2(-(v.x - s.head.x), -(v.z - s.head.z)), Math.atan2(v.y - s.head.y, Math.hypot(v.x - s.head.x, v.z - s.head.z)));
    // Project the button only after the new camera pose has rendered.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, panel);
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

  /** Desktop: opens Coral's guide and picks a district (travel or tour). */
  const guideTo = async (page, i) => {
    await goNear(page, 'ferry');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().guide);
    await face(page, 'guide');
    await clickPanel(page, 'guide', `guide:go:${i}`);
    await waitFor(page, (id) => window.__btg.snapshot().district === id && window.__btg.snapshot().activity === 'none', IDS[i]);
    await sleep(300);
  };

  /** Desktop: plays a battle with the arrow keys from the notes the test hook reads out (double arrows too). */
  const autoKeys = (page) => page.evaluate(() => {
    const codes = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
    const done = new Set();
    const tick = () => {
      const s = window.__btg.snapshot();
      if (!s.battle || s.battleResult) return;
      const { time, notes } = window.__btg.battleNotes();
      notes.forEach((n, i) => {
        if (n.state !== 0 || done.has(i) || n.t - time > 0.25) return;
        done.add(i);
        setTimeout(() => {
          const code = codes[n.lane];
          window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
        }, Math.max(0, (n.t - window.__btg.battleNotes().time) * 1000));
      });
      setTimeout(tick, 15);
    };
    tick();
  });

  /** VR: plays a battle with both controllers (double arrows need two hands at once). */
  const autoPads = (page) => page.evaluate(() => {
    const pads = window.__btg.padsInRig();
    const hands = [window.__iwer.controllers.right, window.__iwer.controllers.left];
    const rest = [() => hands[0].position.set(0.35, 0.7, 0.05), () => hands[1].position.set(-0.35, 0.7, 0.05)];
    rest[0]();
    rest[1]();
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
        hands[hand].position.set(p.x, p.y, p.z + 0.05);
        setTimeout(rest[hand], 110);
      });
      setTimeout(tick, 10);
    };
    tick();
  });

  /** Desktop: talks to a rival, wins, continues. */
  const desktopBattle = async (page, id, shotName) => {
    await goNear(page, id);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().battle);
    if (shotName) {
      await sleep(400);
      await shot(page, shotName);
    }
    await autoKeys(page);
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 90000);
    await sleep(300);
    const s = await snap(page);
    await page.keyboard.press('Enter');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');
    await sleep(300);
    return s;
  };

  /** Starts the district's event at its host, and walks (warps) past each pickup in the event. */
  const runHunt = async (page, collect) => {
    await goNear(page, 'event');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().activity === 'hunt');
    await sleep(200);
    if (!collect) return;
    const spots = (await snap(page)).hunt.spots;
    for (const [index, spot] of spots.entries()) {
      // Keep the player at the pickup until the simulation processes it.
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x + 0.6, z + 0.6), spot);
      await waitFor(page, i => {
        const hunt = window.__btg.snapshot().hunt;
        return !hunt || hunt.spots[i].got;
      }, index);
      if (!(await snap(page)).hunt) break;
    }
    await waitFor(page, () => window.__btg.snapshot().activity === 'none');
  };

  /** Takes the district's delivery job with no fee and walks (warps) to the drop-off. */
  const runDelivery = async (page) => {
    await goNear(page, 'job');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'fee');
    await page.click('[data-id="fee:0"]');
    await waitFor(page, () => window.__btg.snapshot().delivery);
    const dest = (await snap(page)).delivery.dest;
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), dest);
    await waitFor(page, () => !window.__btg.snapshot().delivery);
  };

  // ---------- a real 0.4.0 save becomes the current format (6) without loss ----------
  async function migrateTest() {
    const old = readFileSync(join(root, 'test/fixtures/save-0.4.0.json'), 'utf8').trim();
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, old);
    await sleep(500);
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')));
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('-backup-')));
    const o = JSON.parse(old);
    check('a real 0.4.0 save becomes format 7: its blocks are Downtown\'s, it plays in Downtown, and the original is backed up once',
      st.fmt === 7 && st.slots[0].d === 0 && JSON.stringify(st.slots[0].placed.down) === JSON.stringify(o.slots[0].placed)
      && st.slots[0].coins === o.slots[0].coins && JSON.stringify(st.slots[0].acad) === JSON.stringify(o.slots[0].acad)
      && keys.length === 1 && (await page.evaluate((k) => localStorage.getItem(k), keys[0])) === old);
    await play(page);
    const s = await snap(page);
    check('the converted player plays on in Downtown with their block', s.district === 'down' && s.placed === o.slots[0].placed.length && errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();

    // A 0.4.0 block on what is now the ferry's landing (tile 47,24) is given back, and the player is told.
    const landed = JSON.parse(old);
    landed.slots[0].placed = [...o.slots[0].placed, [94, 0, 48]];
    const b = await newPage(undefined, { noPointerLock: true });
    await load(b.page, JSON.stringify(landed));
    await b.page.waitForSelector('.start-box .warn');
    const warn = await b.page.textContent('.start-box .warn');
    const st2 = await b.page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')));
    check('a 0.4.0 block on the ferry landing is given back once, and the start screen says the save was fixed (review 6)',
      JSON.stringify(st2.slots[0].placed.down) === JSON.stringify(o.slots[0].placed) && st2.slots[0].blocks === o.slots[0].blocks + 1 && /reset|lähtestati/.test(warn),
      `warning "${warn.trim()}", blocks ${o.slots[0].blocks} then ${st2.slots[0].blocks}`);
    await b.context.close();
  }

  // ---------- desktop: each district's story to its crown, its event lost and won, a delivery ----------
  async function storyTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith());
    await play(page);
    const s0 = await snap(page);
    check('a player who has won Downtown is told to take the ferry to Sunset Shore', s0.district === 'down');
    await guideTo(page, 1);
    const RIVALS = [null, ['s1', 's2', 's3', 'sboss'], ['f1', 'f2', 'f3', 'fboss'], ['h1', 'h2', 'h3', 'hboss']];
    for (const i of [1, 2, 3]) {
      const id = IDS[i];
      const arrived = await snap(page);
      const st = await stored(page);
      check(`${id}: travel arrives at the ferry landing, saves the district, and Coral is there`, arrived.district === id && !arrived.tour && st.d === i);
      await shot(page, `e-en-${id}-arrival`);
      const stats = await page.evaluate(() => window.__btg.stats());
      check(`${id}: the arrival view stays within ${BUDGET.desktopDrawCalls} draw calls and ${BUDGET.desktopTriangles} triangles`,
        stats.calls <= BUDGET.desktopDrawCalls && stats.triangles <= BUDGET.desktopTriangles, `${stats.calls} calls, ${stats.triangles} triangles`);
      // The boss waits for the four pieces.
      await goNear(page, RIVALS[i][3]);
      await page.keyboard.press('KeyE');
      await sleep(300);
      check(`${id}: the boss will not dance without the district's four pieces`, !(await snap(page)).battle);
      for (const [k, r] of RIVALS[i].slice(0, 3).entries()) {
        const res = await desktopBattle(page, r, k === 0 ? `e-en-${id}-battle` : null);
        check(`${id}: ${r} is beaten in the story`, res.done[r] === true, `score ${res.best[r]}`);
      }
      // The event: lost once (the time runs out, nothing is paid), then won.
      const before = await snap(page);
      await runHunt(page, false);
      await shot(page, `e-en-${id}-event`);
      const ev = await page.evaluate(() => window.__btg.stats());
      check(`${id}: the event stays within ${BUDGET.desktopDrawCalls} draw calls and ${BUDGET.desktopTriangles} triangles`,
        ev.calls <= BUDGET.desktopDrawCalls && ev.triangles <= BUDGET.desktopTriangles, `${ev.calls} calls, ${ev.triangles} triangles`);
      await page.evaluate(() => window.__btg.huntSeconds(0.2));
      await waitFor(page, () => window.__btg.snapshot().activity === 'none');
      const lost = await snap(page);
      check(`${id}: an event out of time pays nothing and ends calmly`, lost.coins === before.coins && lost.hunt === null);
      await runHunt(page, true);
      const won = await snap(page);
      const item = ['', 'sandals', 'skates', 'boots'][i];
      check(`${id}: winning the event gives its piece, worn, and 15 coins`, won.items[item] && won.wear[item] && won.coins === lost.coins + 15);
      await runDelivery(page);
      const del = await snap(page);
      check(`${id}: a delivery on time pays 10 coins and 5 blocks`, del.coins === won.coins + 10 && del.blocks === won.blocks + 5);
      const boss = await desktopBattle(page, RIVALS[i][3]);
      check(`${id}: the boss is beaten and gives the crown`, boss.done[RIVALS[i][3]] && boss.items[['', 'shell', 'icecrown', 'blockcrown'][i]]);
      await waitFor(page, () => window.__btg.snapshot().overlay === 'crown');
      await shot(page, `e-en-${id}-crown`);
      await resume(page);
      check(`${id}: the crown page is shown once and remembered`, (await stored(page)).crownSeen[id] === true);
      if (i < 3) await guideTo(page, i + 1);
    }
    // Freeplay: a Downtown song in the Hills (the rival comes along for the song).
    const before = await snap(page);
    await menu(page, 'menu:freeplay');
    await shot(page, 'e-en-freeplay-hills');
    // Back three districts, Hills to Downtown (ten districts since 0.7.0).
    for (let k = 0; k < 3; k++) await page.click('[data-id="free:tab:-1"]');
    await sleep(200);
    await shot(page, 'e-en-freeplay-down');
    await page.click('[data-id="battle:free:r2"]');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await autoKeys(page);
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 90000);
    const fp = await snap(page);
    check('Freeplay plays a Downtown song in the Hills, with no coins', fp.rival === 'r2' && fp.coins === before.coins);
    await page.keyboard.press('Enter');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');
    await menu(page, 'menu:goals');
    const goals = await page.textContent('.dialog-box');
    check('the Goals page names the district and counts four crowns of ten', goals.includes('Lightning Hills') && goals.includes('4 of 10'), goals.slice(0, 160));
    await shot(page, 'e-en-goals-hills');
    await resume(page);
    check('no console errors (district stories)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- desktop: a tour, travel blocked by activities, the node carried away, the memory ----------
  async function travelTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith({ items: {}, done: {} }));
    await play(page);
    // A tour of a locked district: look only.
    await guideTo(page, 2);
    const t = await snap(page);
    check('a locked district can be toured: it is shown, but it is not saved as the player\'s district', t.district === 'frost' && t.tour && (await stored(page)).d === 0);
    await shot(page, 'e-en-frost-tour');
    await goNear(page, 'f1');
    check('on a tour the rivals only say it is a tour (no battle)', (await page.evaluate(() => window.__btg.talkText())).includes('tour'));
    await page.keyboard.press('KeyE');
    await sleep(300);
    check('on a tour no battle starts', !(await snap(page)).battle);
    const placed = (await snap(page)).placed;
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw, -0.9));
    await page.mouse.click(640, 360);
    await sleep(300);
    check('on a tour nothing is built', (await snap(page)).placed === placed);
    // A delivery cannot start on a tour, and its fee is not taken (review 11).
    const coins0 = (await snap(page)).coins;
    await page.evaluate(() => window.__btg.open('fee'));
    await page.click('[data-id="fee:1"]');
    await sleep(300);
    const f = await snap(page);
    check('on a tour no delivery starts and no fee is taken (review 11)', f.coins === coins0 && !f.delivery && f.activity === 'none' && f.overlay === null,
      JSON.stringify({ coins: [coins0, f.coins], activity: f.activity, overlay: f.overlay }));
    await guideTo(page, 0);
    check('the guide brings the touring player home', (await snap(page)).district === 'down' && !(await snap(page)).tour);

    // Travel is blocked while something runs: no guide during a delivery.
    await load(page, saveWith());
    await play(page);
    await goNear(page, 'job');
    await page.keyboard.press('KeyE');
    await page.click('[data-id="fee:0"]');
    await waitFor(page, () => window.__btg.snapshot().delivery);
    await goNear(page, 'ferry');
    await page.keyboard.press('KeyE');
    await sleep(300);
    check('Captain Coral offers no travel during a delivery', !(await snap(page)).guide && (await page.evaluate(() => window.__btg.talkText())).includes('Finish'));
    await shot(page, 'e-en-coral-busy');
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), (await snap(page)).delivery.dest);
    await waitFor(page, () => !window.__btg.snapshot().delivery);

    // The node carried to Sunset Shore and put down there.
    await page.evaluate(() => window.__btg.warp(31, 21, 32, 21));
    await waitFor(page, () => window.__btg.snapshot().nodePanel);
    await face(page, 'node');
    await clickPanel(page, 'node', 'node:carry');
    await waitFor(page, () => window.__btg.snapshot().nodeCarried && !window.__btg.snapshot().dirty);
    const c0 = await snap(page);
    check('the node can be picked up from its panel', c0.nodeCarried && !c0.nodeHere && (await stored(page)).node.carry === true);
    // On a tour it cannot be put down, and the player is told why (review S3).
    await guideTo(page, 2);
    // Walk away from Captain Coral first, so the key is not a talk.
    await page.keyboard.down('KeyW');
    await sleep(1500);
    await page.keyboard.up('KeyW');
    const talking = (await snap(page)).talk;
    await page.keyboard.press('KeyE');
    await sleep(200);
    const tourToast = await page.textContent('.hud-toast');
    check('on a tour the carried node is not put down, and a short line says why (review S3)', (await snap(page)).nodeCarried && tourToast.includes('tour'), `${tourToast} (near: ${talking})`);
    await guideTo(page, 0);
    await guideTo(page, 1);
    await page.evaluate(() => window.__btg.warp(12, 21, 14, 21));
    await sleep(200);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().nodeHere && !window.__btg.snapshot().dirty);
    const c1 = await snap(page);
    const st = await stored(page);
    check('the carried node is put down in Sunset Shore, on the tile ahead', !c1.nodeCarried && c1.nodeHere && st.node.d === 1 && !st.node.carry, JSON.stringify(st.node));
    await sleep(400);
    await shot(page, 'e-en-node-at-shore');
    await guideTo(page, 0);
    const c2 = await snap(page);
    check('back in Downtown the node is not there, and its key cannot be taken for the vault', !c2.nodeHere && (await page.evaluate(() => window.__btg.keyOffer())) === null);
    await menu(page, 'menu:goals');
    check('the Goals page says where the node stands', (await page.textContent('.dialog-box')).includes('Sunset Shore'));
    await resume(page);

    // The goal line (review 2 and 10): the node's district when it waits elsewhere, the first unwon
    // district for the ferry, and where Professor Block teaches when he is not here.
    const goalOf = async (over) => {
      await load(page, saveWith(over));
      await play(page);
      await sleep(300);
      return page.textContent('.goal');
    };
    const away = await goalOf({ node: { ...st.node, pending: 1, height: 0, rejected: 0 } });
    check('a block waiting at the node in another district names that district (review 10)', away.includes('Sunset Shore') && away.includes('node'), away);
    const ferry = await goalOf({ ...merge(wonDistrict(0), wonDistrict(1)), acad: [] });
    check('with Downtown and Sunset Shore won, the goal is the ferry to Frosty Harbour (review 2)', ferry.includes('Frosty Harbour'), ferry);
    // With every district won (all ten since 0.7.0), the academy is what is left.
    const all = merge(...Array.from({ length: 10 }, (_, k) => wonDistrict(k)));
    const acad = await goalOf({ ...all, d: 1 });
    check('in Sunset Shore, which has no Professor Block, the academy goal says he is in Downtown (review 2)', acad.includes('Professor Block') && acad.includes('Downtown'), acad);
    await load(page, saveWith({ d: 0 }));
    await play(page);

    // Ten round trips: what the renderer holds does not grow. Two trips first, so everything that is
    // drawn once (a talk panel, a toast) has been drawn before the count is taken.
    for (let k = 0; k < 2; k++) {
      await guideTo(page, 1);
      await guideTo(page, 0);
    }
    const m0 = await page.evaluate(() => window.__btg.memory());
    const swaps = [];
    for (let k = 0; k < 10; k++) {
      await guideTo(page, 1);
      swaps.push((await page.evaluate(() => window.__btg.memory())).swapMs);
      await guideTo(page, 0);
    }
    const m1 = await page.evaluate(() => window.__btg.memory());
    check('ten round trips leave no geometries or textures behind', m1.geometries <= m0.geometries && m1.textures <= m0.textures,
      `before ${m0.geometries} geometries, ${m0.textures} textures; after ${m1.geometries}, ${m1.textures}; swap ${Math.min(...swaps).toFixed(0)} to ${Math.max(...swaps).toFixed(0)} ms`);
    check('no console errors (travel, tour, node)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- screenshots: each district from its spawn, and the new panels in both languages ----------
  async function panelsTest(lang) {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    const all = merge(wonDistrict(0), wonDistrict(1), wonDistrict(2));
    for (const [i, id] of IDS.entries()) {
      await load(page, saveWith({ ...all, d: i, crownSeen: { down: true, shore: true, frost: true, hills: false } }, lang));
      await play(page);
      await sleep(400);
      if (lang === 'en') await shot(page, `e-spawn-${id}`);
      const stats = await page.evaluate(() => window.__btg.stats());
      check(`${id} (${lang}): the spawn view is within the desktop budget`, stats.calls <= BUDGET.desktopDrawCalls && stats.triangles <= BUDGET.desktopTriangles, `${stats.calls} calls, ${stats.triangles} triangles`);
      if (i > 0) {
        await goNear(page, 'event');
        await shot(page, `e-${lang}-${id}-event-talk`);
        await goNear(page, 'job');
        await shot(page, `e-${lang}-${id}-job-talk`);
        await goNear(page, ['', 's1', 'f1', 'h1'][i]);
        await shot(page, `e-${lang}-${id}-rival-talk`);
      }
    }
    await goNear(page, 'ferry');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().guide);
    await face(page, 'guide');
    await sleep(300);
    await shot(page, `e-${lang}-guide`);
    await clickPanel(page, 'guide', 'guide:close');
    await goNear(page, 'shop');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().shopOpen);
    await face(page, 'shop');
    await sleep(300);
    await shot(page, `e-${lang}-wardrobe-hills`);
    await clickPanel(page, 'shop', 'shop:tab:shore');
    await shot(page, `e-${lang}-wardrobe-shore`);
    await clickPanel(page, 'shop', 'shop:close');
    await goNear(page, 'h3');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await sleep(900);
    await shot(page, `e-${lang}-battle-hint-hills`);
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click('[data-id="menu:exit"]');
    await sleep(500);
    check(`no console errors (district panels, ${lang})`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- emulated VR: travel there and back, a battle, the event and a delivery in each district ----------
  async function vrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle(), { uploads: true });
    // Every district open (the bosses are beaten), but their rivals still to meet.
    const open = merge(wonDistrict(0), { items: {}, done: { sboss: true, fboss: true } });
    await load(page, saveWith({ ...open, crownSeen: { down: true, shore: true, frost: true, hills: false } }));
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(800);
    await vrDoneCreator(page);
    const ray = async (panel, id) => {
      if (!(await aim(page, 'right', panel, id))) throw new Error(`could not point at ${id}`);
      await sleep(200);
    };
    /** Opens the guide at Coral (A button) and points the ray at a district's card, without pulling the trigger yet. */
    const vrPoint = async (i) => {
      await goNear(page, 'ferry');
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().guide);
      await sleep(300);
      if (!(await aim(page, 'right', 'guide', `guide:go:${i}`, false))) throw new Error(`could not point at district ${i}`);
    };
    const pull = () => page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      c.updateButtonValue('trigger', 1);
      await new Promise((r) => setTimeout(r, 120));
      c.updateButtonValue('trigger', 0);
    });
    /** Travels with the guide; `interrupt` runs right after the trigger is pulled. Returns what the trip looked like. */
    const vrGuide = async (i, interrupt = null) => {
      await vrPoint(i);
      const before = (await snap(page)).sailings;
      await page.evaluate(() => window.__btg.darkPeak());
      await pull();
      if (interrupt) await interrupt();
      for (let k = 0; k < 80; k++) {
        const s = await snap(page);
        if (s.district === IDS[i] && s.activity === 'none' && s.darkness < 0.01) break;
        await sleep(100);
      }
      return { sailing: (await snap(page)).sailings > before, peak: await page.evaluate(() => window.__btg.darkPeak()) };
    };
    /**
     * Run during the first trip (review 3 and 4): records the panel and the darkness every 20 ms,
     * turns the head 40 degrees, and tries a teleport while it is dark.
     */
    const tripProbe = async () => {
      await page.evaluate(() => {
        window.__trip = [];
        const t0 = performance.now();
        window.__tripTimer = setInterval(() => {
          const s = window.__btg.snapshot();
          window.__trip.push({ t: performance.now() - t0, at: s.sailingAt, dark: s.darkness, district: s.district, aiming: s.aiming, teleporting: s.teleporting, up: window.__up.n });
        }, 20);
      });
      await sleep(300);
      await page.evaluate(() => window.__iwer.quaternion.set(0, Math.sin(0.35), 0, Math.cos(0.35)));
      await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, -1));
      await sleep(300);
      await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
    };
    for (const i of [1, 2, 3]) {
      const id = IDS[i];
      const trip = await vrGuide(i, i === 1 ? tripProbe : null);
      if (i === 1) {
        const rec = await page.evaluate(() => {
          clearInterval(window.__tripTimer);
          window.__iwer.quaternion.set(0, 0, 0, 1);
          return window.__trip;
        });
        // The panel shows from the trigger pull (just before the first sample) until the swap; the
        // samples can be sparse, so the time on view is taken as the time to the swap.
        const darkAt = rec.findIndex((r) => r.dark >= 0.99);
        const swapAt = rec.findIndex((r) => r.district === id);
        const before = rec.slice(0, swapAt < 0 ? rec.length : swapAt);
        const shown = before.filter((r) => r.at);
        const span = swapAt > 0 ? rec[swapAt].t : 0;
        const moved = Math.max(0, ...shown.map((r) => Math.hypot(r.at[0] - shown[0].at[0], r.at[1] - shown[0].at[1], r.at[2] - shown[0].at[2])));
        check('VR: the "Sailing" panel is placed once and stays put while the head turns, on view about 1.5 s (review 3)',
          shown.length === before.length && span >= 1300 && moved < 0.001,
          `on view ${span.toFixed(0)} ms (${shown.length} of ${before.length} samples), moved ${moved.toFixed(4)} m`);
        const lit = rec.slice(darkAt, swapAt < 0 ? rec.length : swapAt).some((r) => r.dark < 0.99);
        check('VR: during a trip no teleport is aimed or made, and the view stays dark until the swap (review 4)', darkAt >= 0 && swapAt > darkAt && !lit && !rec.some((r) => r.aiming || r.teleporting),
          `dark from ${rec[darkAt]?.t.toFixed(0)} ms, swap at ${rec[swapAt]?.t.toFixed(0)} ms`);
        // Textures are sent to the GPU while it is dark (S1): few or none upload once the view comes back.
        const litAt = rec.findIndex((r, k) => k > swapAt && r.dark < 0.99);
        const lateUploads = litAt > 0 ? rec[rec.length - 1].up - rec[litAt - 1].up : -1;
        const mem = await page.evaluate(() => window.__btg.memory());
        check('VR: the new district\'s textures are uploaded in the dark, not as the view comes back (review S1)', lateUploads >= 0 && lateUploads <= 3,
          `${lateUploads} uploads after the view began to come back; ${rec[swapAt]?.up - rec[Math.max(0, swapAt - 1)]?.up} around the swap; uploading took ${mem.uploadMs.toFixed(1)} ms, the swap ${mem.swapMs.toFixed(1)} ms`);
        const h = (await snap(page)).head;
        const landing = { x: 9 * 2 + 1, z: 26 * 2 + 1 };
        check('VR: the player arrives at the ferry landing, not where a teleport aimed before the swap would put them (review 4)', Math.hypot(h.x - landing.x, h.z - landing.z) < 2.5,
          `head at ${h.x.toFixed(1)}, ${h.z.toFixed(1)}; landing ${landing.x}, ${landing.z}`);
      }
      const s = await snap(page);
      check(`VR ${id}: the trip fades to black with the "Sailing" panel, and fades in at the landing`, s.district === id && trip.sailing && trip.peak > 0.99 && s.darkness < 0.01,
        JSON.stringify(trip));
      await shot(page, `e-vr-${id}-arrival`);
      const st = await page.evaluate(() => window.__btg.stats());
      check(`VR ${id}: within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
        st.calls <= BUDGET.vrDrawCalls && st.triangles <= BUDGET.vrTriangles, `${st.calls} calls, ${st.triangles} triangles`);
      // A battle, touching the pads with both controllers (double arrows need both hands).
      const rival = ['', 's2', 'f2', 'h2'][i];
      await goNear(page, rival);
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().battle).catch(async (e) => {
        throw new Error(`${e.message}: ${JSON.stringify(await page.evaluate(() => ({ s: window.__btg.snapshot(), text: window.__btg.talkText() })), (k, v) => (['fun', 'placeInfo', 'best', 'items', 'owned', 'wear'].includes(k) ? undefined : v))}`);
      });
      await autoPads(page);
      await sleep(4000);
      const bs = await page.evaluate(() => window.__btg.stats());
      const mem = await page.evaluate(() => window.__btg.memory());
      check(`VR ${id}: a battle stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles`,
        bs.calls <= BUDGET.vrDrawCalls && bs.triangles <= BUDGET.vrTriangles,
        `${bs.calls} calls, ${bs.triangles} triangles; ${mem.geometries} geometries, ${mem.textures} textures, ${(mem.textureBytes / 1e6).toFixed(1)} MB of canvas textures in the scene`);
      await shot(page, `e-vr-${id}-battle`);
      await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 90000);
      check(`VR ${id}: the battle is won by touching the pads`, (await snap(page)).done[rival] === true);
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().mode === 'play');
      // The event, collected by walking (teleport-sized hops) past everything.
      await goNear(page, 'event');
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().activity === 'hunt');
      const spots = (await snap(page)).hunt.spots;
      const est = await page.evaluate(() => window.__btg.stats());
      check(`VR ${id}: the event stays within the VR budget`, est.calls <= BUDGET.vrDrawCalls && est.triangles <= BUDGET.vrTriangles, `${est.calls} calls, ${est.triangles} triangles`);
      for (const p of spots) {
        await page.evaluate(({ x, z }) => window.__btg.warpTo(x + 0.6, z + 0.6), p);
        await sleep(150);
      }
      await waitFor(page, () => window.__btg.snapshot().activity === 'none');
      check(`VR ${id}: the event is won on foot`, (await snap(page)).items[['', 'sandals', 'skates', 'boots'][i]] === true);
      // A delivery: the box rides in the off hand.
      await goNear(page, 'job');
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().overlay === 'fee');
      await ray('vrDialog', 'fee:0');
      await waitFor(page, () => window.__btg.snapshot().delivery);
      await sleep(300);
      const inHand = (await snap(page)).delivery.inHand;
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), (await snap(page)).delivery.dest);
      await waitFor(page, () => !window.__btg.snapshot().delivery);
      check(`VR ${id}: a delivery is carried in the off hand and delivered`, inHand);
    }
    // And back to Downtown; the headset coming off during the trip makes it wait, in the light.
    const back = await vrGuide(0, async () => {
      await page.evaluate(() => window.__iwer.updateVisibilityState('hidden'));
      await sleep(600);
      const w = await snap(page);
      check('VR: the headset off during a trip pauses it in the light, before anything changes', w.overlay === 'paused' && w.district === 'hills' && w.darkness < 0.5,
        `overlay ${w.overlay}, ${w.district}, darkness ${w.darkness.toFixed(2)}`);
      await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
      await sleep(300);
      await press(page, 'right', 'b-button');
    });
    check('VR: after resuming, the trip goes on and arrives in Downtown', (await snap(page)).district === 'down', JSON.stringify(back));
    // Another tab's progress arriving during a trip calls it off (review 5): here that tab has
    // Downtown's crown not won, so Sunset Shore is not open to this player any more.
    // Prepare the second tab before pulling. Opening a tab during the fade can
    // delay the storage change until after the trip on a busy machine.
    const other = await context.newPage();
    await other.goto(`${base}blank`);
    const otherTab = edit => other.evaluate(e => {
      const st = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
      st.slots[0].done.boss = e;
      localStorage.setItem('blocktown-groove-vr-v1', JSON.stringify(st));
    }, edit);
    await page.bringToFront();
    await vrPoint(1);
    await pull();
    await waitFor(page, () => window.__btg.snapshot().activity === 'travel');
    await otherTab(false);
    // Adoption initiates its own respawn fade. Observe both phases.
    await waitFor(page, () => window.__btg.snapshot().done.boss === false);
    await waitFor(page, () => {
      const s = window.__btg.snapshot();
      return s.activity === 'none' && !s.sailing && s.darkness < 0.01;
    });
    const cut = await snap(page);
    check('VR: another tab\'s progress during a trip calls it off; the player stays in their own district, in the light (review 5)',
      cut.district === 'down' && !cut.tour && cut.activity === 'none' && cut.darkness < 0.01 && !cut.sailing && (await stored(page)).d === 0 && cut.done.boss === false,
      JSON.stringify({ district: cut.district, tour: cut.tour, activity: cut.activity, darkness: cut.darkness, boss: cut.done.boss }));
    await otherTab(true);
    await waitFor(page, () => window.__btg.snapshot().done.boss === true);
    await other.close();
    // Leaving VR during a trip: it is called off, and the player is still where they were.
    await vrPoint(1);
    await pull();
    await page.evaluate(() => window.__iwer.activeSession.end());
    await sleep(800);
    const out = await snap(page);
    check('VR: leaving VR during a trip calls it off; nothing changed', !out.xr && out.district === 'down' && out.activity === 'none' && (await stored(page)).d === 0);
    check('no console errors (districts, VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- emulated VR: a tour, and a player switch during a trip ----------
  async function vrTourTest() {
    const { context, page, errors } = await newPage(h.iwerBundle());
    await load(page, saveWith({ items: {}, done: {} }));
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(800);
    await vrDoneCreator(page);
    await page.evaluate(() => window.__btg.goNear('ferry'));
    await waitFor(page, () => window.__btg.snapshot().talk === 'ferry');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().guide);
    await sleep(300);
    await shot(page, 'e-vr-guide');
    await aim(page, 'right', 'guide', 'guide:go:3');
    await waitFor(page, () => window.__btg.snapshot().district === 'hills' && window.__btg.snapshot().activity === 'none', undefined, 15000);
    await sleep(600);
    const s = await snap(page);
    check('VR: a locked district is toured, not saved', s.tour && (await stored(page)).d === 0);
    await shot(page, 'e-vr-hills-tour');
    // A player switch during a trip: the trip is called off and the new player starts at home.
    await page.evaluate(() => window.__btg.goNear('ferry'));
    await waitFor(page, () => window.__btg.snapshot().talk === 'ferry');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().guide);
    await sleep(300);
    await aim(page, 'right', 'guide', 'guide:go:0', false);
    await page.evaluate(async () => {
      const c = window.__iwer.controllers.right;
      c.updateButtonValue('trigger', 1);
      await new Promise((r) => setTimeout(r, 120));
      c.updateButtonValue('trigger', 0);
      // B at once, while the view is still fading: the menu comes up and the trip waits.
      c.updateButtonValue('b-button', 1);
      await new Promise((r) => setTimeout(r, 150));
      c.updateButtonValue('b-button', 0);
    });
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await aim(page, 'right', 'vrDialog', 'menu:profiles');
    await aim(page, 'right', 'vrDialog', 'profile:new:1');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'creator');
    await vrDoneCreator(page);
    await waitFor(page, () => window.__btg.snapshot().darkness < 0.01 && window.__btg.snapshot().activity === 'none', undefined, 10000);
    const n = await snap(page);
    check('VR: a player switch during a trip starts the new player in their own district (Downtown), not on the tour', n.slot === 1 && n.district === 'down' && !n.tour);
    check('no console errors (VR tour)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // E2E_PART=<name> runs one part (for debugging): migrate, travel, story, panels, vr, vrTour.
  const parts = { migrate: [migrateTest], travel: [travelTest], story: [storyTest], panels: [() => panelsTest('en'), () => panelsTest('et')], vr: [vrTest], vrTour: [vrTourTest] };
  const part = process.env.E2E_PART;
  for (const [name, fns] of Object.entries(parts)) {
    if (part && part !== name) continue;
    for (const f of fns) await f();
  }
}
