import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// End-to-end checks for 0.3.0 "Downtown places": each of the six places finished on desktop
// (mouse on the place panel) and in emulated VR (controller ray, and hands on the die and the key),
// the chest dug up by a second player, Cody's yes and no, the daily limits across a day change,
// places and battles blocking each other, leaving in the middle, the panels in plain view from
// close range, and a screenshot of every place panel in both languages.

/** Each place's 2D corner tile (spotTile of corner(bx, by)). */
const AT = { hut: [6, 6], chest: [6, 15], vault: [46, 15], kiosk: [26, 33], board: [36, 33], cody: [46, 33] };
// Days ahead of the real clock: a day earlier than one already seen counts as that one (VR).
const DAY = Math.floor(Date.now() / 86400000) + 10;

/** A format 4 save: one player with coins to spend, the story done (so no goal pages pop up). */
function saveWith(over = {}, extra = {}) {
  const flags = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
  const p = {
    ni: 3, look: { skin: 2, hair: 1, hairc: 1, shirt: 2, pants: 1 },
    settings: { posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right' },
    coins: 100, blocks: 10, placed: [], items: flags(['cap', 'shades', 'jacket', 'shoes', 'crown'], true),
    owned: flags(['phones', 'cape', 'pack', 'party', 'visor'], false), wear: {}, done: flags(['r1', 'r2', 'r3', 'boss'], true),
    best: {}, node: { height: 0, pending: 0, rejected: 0 }, crownSeen: true, ...over,
  };
  return JSON.stringify({ fmt: 4, lang: 'en', cur: 0, slots: [p, null, null], chest: null, ...extra });
}

export async function placesTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, press, vrDoneCreator, base, BUDGET } = h;

  const load = async (page, text) => {
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, text);
    await page.goto(base);
    await page.waitForSelector('.slots');
  };
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')));
  const setDay = (page, d) => page.evaluate((x) => window.__btg.setDay(x), d);
  const goTo = async (page, id) => {
    const [tx, ty] = AT[id];
    await page.evaluate(([a, b, c, d]) => window.__btg.warp(a, b, c, d), [tx + 2, ty, tx, ty]);
    await waitFor(page, (k) => window.__btg.snapshot().talk === k, id);
    await sleep(200);
  };
  const openPlace = async (page, id) => {
    await goTo(page, id);
    await page.keyboard.press('KeyE');
    await waitFor(page, (k) => window.__btg.snapshot().place === k, id);
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw, -0.08));
    await sleep(300);
  };
  const click = async (page, id) => {
    const p = await page.evaluate((x) => window.__btg.buttonOnScreen('place', x), id);
    if (!p) throw new Error(`no button ${id} on the place panel`);
    await page.mouse.click(p.x, p.y);
    await sleep(300);
  };
  const closePlace = async (page) => {
    await click(page, 'place:close');
    await waitFor(page, () => window.__btg.snapshot().place === null);
  };
  const menuPage = async (page, id) => {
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
  const atNode = async (page) => {
    await page.evaluate(() => window.__btg.warp(31, 21, 32, 21));
    await waitFor(page, () => window.__btg.snapshot().nodePanel);
    await sleep(300);
  };

  // ---------- a real 0.2.0 save becomes the current format (6) without loss ----------
  async function migrateTest() {
    const old = readFileSync(join(h.root, 'test/fixtures/save-0.2.0.json'), 'utf8').trim();
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, old);
    await sleep(500);
    const st = await stored(page);
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('-backup-')));
    const o = JSON.parse(old);
    check('a real 0.2.0 save becomes format 7, every player kept, and the original is backed up once',
      st.fmt === 7 && st.chest === null && st.slots.length === 3 && st.slots[0].coins === o.slots[0].coins && st.slots[1].ni === o.slots[1].ni
      && keys.length === 1 && (await page.evaluate((k) => localStorage.getItem(k), keys[0])) === old);
    await play(page);
    check('the migrated player plays on', (await snap(page)).coins === o.slots[0].coins && errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // ---------- the hut and the chest on desktop ----------
  async function desktopTest(lang) {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith({}, { lang }));
    await play(page);
    await setDay(page, DAY);
    const L = lang;

    // Miner's hut: 12 rolls a day; a found block pays 8 and waits at the node.
    await openPlace(page, 'hut');
    await shot(page, `p-${L}-hut`);
    let found = 0;
    for (let i = 0; i < 12; i++) {
      const b = await snap(page);
      await click(page, 'place:hut:roll');
      await waitFor(page, () => !window.__btg.snapshot().dieTumbling, undefined, 3000);
      const a = await snap(page);
      if (a.placeMsg === 'hutFound') {
        found++;
        if (a.coins !== b.coins + 8 || a.node.pending !== b.node.pending + 1) check('a found block pays 8 coins and goes to the node', false, JSON.stringify([b.coins, a.coins]));
      }
    }
    await shot(page, `p-${L}-hut-rolled`);
    const hut = await snap(page);
    check(`hut (${L}): 12 rolls a day, then the die rests`, hut.fun.mine.left === 0 && hut.coins === 100 + found * 8, `found ${found}`);
    await click(page, 'place:hut:roll').catch(() => undefined);
    check('a 13th roll is refused the same day', (await snap(page)).fun.mine.left === 0);
    await closePlace(page);
    await setDay(page, DAY + 1);
    await openPlace(page, 'hut');
    await click(page, 'place:hut:roll');
    check('the next day brings 12 new rolls', (await snap(page)).fun.mine.left === 11 && (await snap(page)).fun.mine.day === DAY + 1);
    await closePlace(page);
    // Setting the clock back does not bring the rolls back.
    await setDay(page, DAY);
    check('a clock set back counts as the latest day seen (no daily limit is reset)', (await snap(page)).day === DAY + 1);

    // Buried chest: the words are shown once, then dug up with the right ones in order.
    await openPlace(page, 'chest');
    const c0 = (await snap(page)).coins;
    await click(page, 'place:chest:bury');
    await shot(page, `p-${L}-chest-words`);
    check('burying shows the words before taking any coins', (await snap(page)).coins === c0 && (await snap(page)).chest === null);
    await click(page, 'place:chest:noted');
    const words = await page.evaluate(() => window.__btg.chestWords());
    check(`chest (${L}): buried for 20 coins once the words are noted`, (await snap(page)).coins === c0 - 20 && words?.length === 4);
    const wrong = words.map((w, i) => (i === 3 ? (w + 1) % 8 : w));
    for (const w of wrong) await click(page, `place:chest:word:${w}`);
    await shot(page, `p-${L}-chest-dig`);
    await click(page, 'place:chest:dig');
    check('wrong words leave the chest shut', (await snap(page)).placeMsg === 'chestNo' && (await snap(page)).chest !== null);
    await click(page, 'place:chest:give');
    await shot(page, `p-${L}-chest-sure`);
    await click(page, 'place:chest:keep');
    await closePlace(page);
    check(`no console errors (places, ${L}, hut and chest)`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- the chest dug up by a second player, given up, and never buried over ----------
  async function chestTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith({}, { chest: { w: [2, 5, 0, 7], c: 20 } }));
    await play(page);
    await menuPage(page, 'menu:profiles');
    await page.click('[data-id="profile:new:1"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'creator');
    await page.click('[data-id="look:done"]');
    await sleep(300);
    await openPlace(page, 'chest');
    for (const w of [2, 5, 0, 7]) await click(page, `place:chest:word:${w}`);
    await click(page, 'place:chest:dig');
    const s = await snap(page);
    check('a second player who knows the words digs up the chest and gets its coins', s.slot === 1 && s.coins === 20 && s.chest === null && s.placeMsg === 'chestOk');
    await shot(page, 'p-en-chest-opened');
    await closePlace(page);
    // Give up, with the confirm step.
    await load(page, saveWith({}, { chest: { w: [1, 1, 1, 1], c: 20 } }));
    await play(page);
    await openPlace(page, 'chest');
    await click(page, 'place:chest:give');
    await click(page, 'place:chest:keep');
    check('Cancel keeps the chest', (await snap(page)).chest !== null);
    await click(page, 'place:chest:give');
    await click(page, 'place:chest:giveSure');
    check('giving up loses the chest for good', (await snap(page)).chest === null && (await snap(page)).placeMsg === 'chestGone');
    // Another tab buries a chest while this one shows new words: this one never buries over it.
    await sleep(600);
    await click(page, 'place:chest:bury');
    const coins = (await snap(page)).coins;
    const other = await context.newPage();
    await other.goto(`${base}blank`);
    await other.evaluate(() => {
      const st = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
      st.chest = { w: [4, 4, 4, 4], c: 20 };
      localStorage.setItem('blocktown-groove-vr-v1', JSON.stringify(st));
    });
    await other.close();
    await page.bringToFront();
    await sleep(600);
    await click(page, 'place:chest:noted');
    const t = await snap(page);
    const st = await stored(page);
    check('a chest buried meanwhile in another tab is never buried over, and no coins are taken', t.placeMsg === 'chestTaken' && t.coins === coins && st.chest.w.join() === '4,4,4,4',
      JSON.stringify({ msg: t.placeMsg, coins: [coins, t.coins], chest: st.chest }));
    await shot(page, 'p-en-chest-taken');
    check('no console errors (chest)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- the vault, the kiosk, the board, Cody; blocking; day changes ----------
  async function moreTest(lang) {
    const L = lang;
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true, uploads: true });
    await load(page, saveWith({}, { lang, chest: { w: [3, 3, 3, 3], c: 20 } }));
    await play(page);
    await setDay(page, DAY);

    // Vault: one key is not enough; the node key is fetched (and can be put back), and both keys open it once a day.
    await openPlace(page, 'vault');
    await click(page, 'place:vault:mine');
    await click(page, 'place:vault:open');
    check(`vault (${L}): one key alone never opens it`, (await snap(page)).placeMsg === 'vaultNeedVr');
    await shot(page, `p-${L}-vault-one-key`);
    await closePlace(page);
    await atNode(page);
    await shot(page, `p-${L}-node-key`);
    await page.keyboard.press('KeyE');
    await sleep(300);
    const k = await snap(page);
    const keyIcon = await page.evaluate(() => document.querySelector('.hud-carry')?.classList.contains('key'));
    check('the node key is taken at the node and carried (its own HUD icon, and a goal line)', k.carryingKey && k.activity === 'key' && keyIcon
      && (await page.textContent('#hud')).includes(lang === 'en' ? 'Bring your node key to the vault' : 'Too oma sõlme võti'));
    await shot(page, `p-${L}-node-key-carried`);
    await page.keyboard.press('KeyE');
    await sleep(300);
    check('E at the node puts the key back', !(await snap(page)).carryingKey && (await snap(page)).activity === 'none');
    await page.keyboard.press('KeyE');
    await sleep(300);
    await page.evaluate(() => window.__btg.warp(18, 15, 16, 15));
    await waitFor(page, () => window.__btg.snapshot().talk === 'r1');
    await sleep(300);
    await shot(page, `p-${L}-key-first`);
    await page.keyboard.press('KeyE');
    await sleep(400);
    check('while the key is carried a rival explains instead of starting a battle', !(await snap(page)).battle && (await snap(page)).carryingKey);
    await openPlace(page, 'vault');
    await click(page, 'place:vault:mine');
    await click(page, 'place:vault:node');
    await shot(page, `p-${L}-vault-two-keys`);
    const v0 = (await snap(page)).coins;
    await click(page, 'place:vault:open');
    const v1 = await snap(page);
    check('two keys open the vault: +5 coins, and the key goes back to the node', v1.placeMsg === 'vaultOk' && v1.coins === v0 + 5 && !v1.carryingKey);
    await shot(page, `p-${L}-vault-opened`);
    await click(page, 'place:vault:mine');
    await click(page, 'place:vault:open');
    check('the vault opens once a day', (await snap(page)).placeMsg === 'vaultDone' && (await snap(page)).coins === v0 + 5);
    await closePlace(page);
    await atNode(page);
    check('no node key is offered once the vault was opened today', (await page.evaluate(() => window.__btg.buttonOnScreen('node', 'node:key'))) === null);

    // Lightning kiosk: the normal way waits; a lane is instant; closing settles.
    await openPlace(page, 'kiosk');
    const k0 = await snap(page);
    await click(page, 'place:kiosk:buy');
    await waitFor(page, coins => window.__btg.snapshot().coins === coins - 4, k0.coins);
    await sleep(800);
    // Capture one balance while the order is pending. Taking a screenshot
    // first can outlast the remaining part of the three-second wait.
    const pending = await snap(page);
    check(`kiosk (${L}): the normal way takes 3 coins and a 1-coin fee, and the blocks come after a wait`,
      pending.coins === k0.coins - 4 && pending.blocks === k0.blocks,
      JSON.stringify({ charged: k0.coins - pending.coins, blocksAdded: pending.blocks - k0.blocks }));
    await shot(page, `p-${L}-kiosk-wait`);
    await waitFor(page, (b) => window.__btg.snapshot().blocks === b + 5, k0.blocks, 5000);
    await click(page, 'place:kiosk:lane');
    const k1 = await snap(page);
    check('a lane takes 12 coins and a 1-coin fee', k1.fun.lane === 12 && k1.coins === k0.coins - 4 - 13);
    await click(page, 'place:kiosk:buy');
    check('with a lane, blocks come at once, with no fee', (await snap(page)).blocks === k0.blocks + 10 && (await snap(page)).fun.lane === 9);
    await shot(page, `p-${L}-kiosk-lane`);
    await click(page, 'place:kiosk:lane');
    check('closing the lane gives back what is left, less a 1-coin fee', (await snap(page)).coins === k1.coins + 8 && (await snap(page)).fun.lane === -1);
    // A paid purchase is delivered even if the panel closes during the wait.
    await click(page, 'place:kiosk:buy');
    const k2 = await snap(page);
    await closePlace(page);
    check('closing during the wait still delivers what was paid for', (await snap(page)).blocks === k2.blocks + 5);

    // Notice board: the forged stamp pays 2 coins, three times a day; any pick brings a new board.
    await openPlace(page, 'board');
    await shot(page, `p-${L}-board`);
    const b0 = (await snap(page)).coins;
    const bad = (await snap(page)).placeInfo.boardBad;
    const seed0 = (await snap(page)).placeInfo.boardSeed;
    await click(page, `place:board:pick:${(bad + 1) % 3}`);
    const bw = await snap(page);
    check(`board (${L}): a real stamp is not the fake, and a new board comes (no second guess)`, bw.placeMsg === 'boardNo' && bw.placeInfo.boardSeed !== seed0,
      `message ${bw.placeMsg}, place ${bw.place}, board ${seed0} then ${bw.placeInfo.boardSeed}, picked ${(bad + 1) % 3}, fake was ${bad}`);
    for (let i = 0; i < 4; i++) await click(page, `place:board:pick:${(await snap(page)).placeInfo.boardBad}`);
    const b1 = await snap(page);
    check('the fake pays 2 coins three times a day, then only praise', b1.coins === b0 + 6 && b1.placeMsg === 'boardOk0');
    await shot(page, `p-${L}-board-picked`);
    await closePlace(page);
    await setDay(page, DAY + 1);
    await openPlace(page, 'board');
    await click(page, `place:board:pick:${(await snap(page)).placeInfo.boardBad}`);
    check('a new day pays again', (await snap(page)).coins === b0 + 8);

    // Places and battles block each other.
    await menuPage(page, 'menu:freeplay');
    const disabled = await page.evaluate(() => [...document.querySelectorAll('[data-id^="battle:free:"]')].every((x) => x.disabled));
    check('no battle starts while a place panel is open', disabled);
    await resume(page);
    await closePlace(page);
    // The destination is random: one that happens to be at the kiosk is delivered and another taken.
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => window.__btg.warp(38, 24, 36, 24));
      await waitFor(page, () => window.__btg.snapshot().talk === 'job');
      await page.keyboard.press('KeyE');
      await page.click('[data-id="fee:0"]');
      await waitFor(page, () => window.__btg.snapshot().delivery);
      const dest = (await snap(page)).delivery.dest;
      if (Math.hypot(dest.x - (AT.kiosk[0] * 2 + 5), dest.z - (AT.kiosk[1] * 2 + 1)) > 8) break;
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), dest);
      await waitFor(page, () => !window.__btg.snapshot().delivery);
    }
    await goTo(page, 'kiosk');
    await page.keyboard.press('KeyE');
    await sleep(400);
    check('no place opens during a delivery', (await snap(page)).place === null);
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), (await snap(page)).delivery.dest);
    await waitFor(page, () => !window.__btg.snapshot().delivery);

    // Copycat Cody: once a day; no three times is a badge; yes costs coins or the chest.
    await setDay(page, DAY + 2);
    await openPlace(page, 'cody');
    await shot(page, `p-${L}-cody`);
    await click(page, 'place:cody:no');
    check(`Cody (${L}): no sends him away for the day`, (await snap(page)).placeMsg === 'codyNoR');
    await closePlace(page);
    await sleep(300);
    check('Cody is gone until tomorrow', !(await snap(page)).codyHere);
    for (const d of [3, 4]) {
      await setDay(page, DAY + d);
      await openPlace(page, 'cody');
      await click(page, 'place:cody:no');
      await closePlace(page);
    }
    check('the third no makes a Scam Spotter', (await snap(page)).fun.nos === 3);
    await menuPage(page, 'menu:goals');
    await shot(page, `p-${L}-goals`);
    check('the Goals page shows the badge', (await page.textContent('.dialog-box')).includes(lang === 'en' ? 'Scam Spotter' : 'Pettuste märkaja'));
    await resume(page);
    let tookChest = false;
    let tookCoins = false;
    let prize = false;
    for (let d = 5; d < 60 && !(tookChest && tookCoins && prize); d++) {
      await setDay(page, DAY + d);
      await openPlace(page, 'cody');
      const offer = (await snap(page)).placeInfo.offer;
      const want = (offer === 1 && !tookChest) || (offer === 0 && !tookCoins) || (offer === 2 && !prize);
      if (want) {
        const before = await snap(page);
        await click(page, 'place:cody:yes');
        const after = await snap(page);
        if (offer === 1) {
          tookChest = before.chest !== null && after.chest === null && after.placeMsg === 'codyYesW';
          await shot(page, `p-${L}-cody-yes-words`);
        } else if (offer === 0) tookCoins = after.coins === before.coins - 10 && after.placeMsg === 'codyYesC';
        else {
          prize = after.coins === before.coins - 5 && after.placeMsg === 'codyYesP';
          await shot(page, `p-${L}-cody-yes-prize`);
        }
      } else await click(page, 'place:cody:no');
      await closePlace(page);
    }
    check('saying yes to the words trick loses the buried chest', tookChest);
    check('saying yes to the doubling trick costs 10 coins', tookCoins);
    check('saying yes to the prize trick costs 5 coins, with its own closing line', prize);

    // The heaviest new scene on desktop: a place panel open with signs, props and keepers in view.
    await openPlace(page, 'kiosk');
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw + 0.4, -0.05));
    await sleep(500);
    const st = await page.evaluate(() => window.__btg.stats());
    check(`a place panel (desktop) stays within ${BUDGET.desktopDrawCalls} draw calls and ${BUDGET.desktopTriangles} triangles`,
      st.calls <= BUDGET.desktopDrawCalls && st.triangles <= BUDGET.desktopTriangles, `${st.calls} calls, ${st.triangles} triangles`);
    check(`no console errors (places, ${L})`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- leaving in the middle loses nothing and duplicates nothing ----------
  async function interruptTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await load(page, saveWith());
    await play(page);
    await setDay(page, DAY);
    await openPlace(page, 'kiosk');
    await click(page, 'place:kiosk:buy');
    const a = await snap(page);
    await menuPage(page, 'menu:profiles');
    await page.click('[data-id="profile:new:1"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'creator');
    await page.click('[data-id="look:done"]');
    await sleep(300);
    const st = await stored(page);
    check('switching player during the kiosk wait delivers the blocks to the first player, once', st.slots[0].blocks === a.blocks + 5 && st.slots[0].coins === a.coins && (await snap(page)).blocks === 10);
    await menuPage(page, 'menu:profiles');
    await page.click('[data-id="profile:play:0"]');
    await sleep(500);
    // Reloading the page during the wait: the purchase was saved as paid, and is delivered on the next play.
    await openPlace(page, 'kiosk');
    await click(page, 'place:kiosk:buy');
    const b = await snap(page);
    await page.reload();
    await play(page);
    await sleep(300);
    const r = await snap(page);
    check('reloading during the kiosk wait delivers the blocks on the next play, once', r.blocks === b.blocks + 5 && r.coins === b.coins && r.fun.paid === 0,
      JSON.stringify({ blocks: [b.blocks, r.blocks], coins: [b.coins, r.coins], paid: r.fun.paid }));
    await page.reload();
    await play(page);
    check('and not again after another reload', (await snap(page)).blocks === b.blocks + 5);
    // The chest is buried only once the words were seen: leaving before that costs nothing.
    await openPlace(page, 'chest');
    const c0 = await snap(page);
    await click(page, 'place:chest:bury');
    await page.reload();
    await play(page);
    const c1 = await snap(page);
    check('leaving while the words show buries nothing and takes no coins', c1.coins === c0.coins && c1.chest === null);
    check('no console errors (interruptions)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- emulated VR: hands on the die and the key, the ray on the tiles, panels in plain view ----------
  async function vrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle(), { uploads: true });
    await load(page, saveWith({}, { chest: { w: [6, 2, 4, 1], c: 20 } }));
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(800);
    await vrDoneCreator(page);
    await setDay(page, DAY);
    const openVr = async (id) => {
      await goTo(page, id);
      await press(page, 'right', 'a-button');
      await waitFor(page, (k) => window.__btg.snapshot().place === k, id);
      await sleep(400);
    };
    const ray = async (id) => {
      const ok = await aim(page, 'right', 'place', id);
      if (!ok) throw new Error(`could not point at ${id}`);
    };

    // Each prop place opened from as close as one can stand: the panel is in plain view.
    for (const [id, x, z] of [['hut', 14.3, 13], ['hut', 13, 14.3], ['vault', 94.3, 31], ['board', 74.3, 67]]) {
      await page.evaluate(([a, b]) => window.__btg.warpTo(a, b), [x, z]);
      await sleep(400);
      await press(page, 'right', 'a-button');
      await waitFor(page, (k) => window.__btg.snapshot().place === k, id);
      await sleep(400);
      const seen = await page.evaluate(() => window.__btg.placePanelSeen());
      const v = await page.evaluate(() => window.__btg.inView('place'));
      check(`VR: the ${id} panel opened from close range (${x}, ${z}) is in plain view`, seen && v.dist >= 1.0 && v.dist <= 2.0,
        `${v.dist.toFixed(2)} m, ${v.off.toFixed(0)} degrees off`);
      await shot(page, `v-close-${id}-${x}`);
      await ray('place:close');
    }

    // Hut: the hand touches the big die, which tumbles in place.
    await openVr('hut');
    const die = await page.evaluate(() => window.__btg.dieInRig());
    await page.evaluate((d) => window.__iwer.controllers.right.position.set(d.x, d.y, d.z + 0.1), die);
    await sleep(500);
    const r1 = await snap(page);
    check('VR: touching the big die rolls it (it tumbles where it is)', r1.fun.mine.left === 11 && (r1.dieTumbling || r1.placeMsg !== null));
    await shot(page, 'v-hut-die');
    await page.evaluate(() => window.__iwer.controllers.right.position.set(0.3, 0.9, -0.1));
    await sleep(600);
    await ray('place:hut:roll');
    await sleep(1000);
    check('VR: the Roll button works too', (await snap(page)).fun.mine.left === 10);
    await ray('place:close');

    // Chest: the right words picked with the ray, in order.
    await openVr('chest');
    for (const w of [6, 2, 4, 1]) await ray(`place:chest:word:${w}`);
    await shot(page, 'v-chest-words');
    await ray('place:chest:dig');
    check('VR: the chest is dug up with the ray', (await snap(page)).placeMsg === 'chestOk' && (await snap(page)).chest === null);
    await ray('place:close');

    // Vault: the node key is taken from its hook by hand, rides in the other hand, and opens the vault.
    await page.evaluate(() => window.__btg.warp(31, 21, 32, 21));
    await sleep(600);
    const hook = await page.evaluate(() => window.__btg.keyHookInRig());
    await page.evaluate((k) => window.__iwer.controllers.left.position.set(k.x, k.y, k.z + 0.06), hook);
    await sleep(500);
    check('VR: a hand at the hook takes the node key', (await snap(page)).carryingKey);
    await page.evaluate(() => window.__iwer.controllers.left.position.set(-0.1, 1.25, -0.4));
    await sleep(500);
    check('VR: the node key is in the other hand', (await snap(page)).placeInfo.keyInHand);
    await shot(page, 'v-node-key-in-hand');
    await openVr('vault');
    await ray('place:vault:mine');
    await ray('place:vault:node');
    await ray('place:vault:open');
    check('VR: two keys open the vault', (await snap(page)).placeMsg === 'vaultOk');
    const vStats = await page.evaluate(() => window.__btg.stats());
    check(`VR: a place panel stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
      vStats.calls <= BUDGET.vrDrawCalls && vStats.triangles <= BUDGET.vrTriangles, `${vStats.calls} calls, ${vStats.triangles} triangles`);
    await shot(page, 'v-vault');
    await ray('place:close');
    await page.evaluate(() => window.__iwer.controllers.left.position.set(-0.3, 0.9, -0.1));

    // Kiosk, board and Cody with the ray.
    await openVr('kiosk');
    await ray('place:kiosk:lane');
    await ray('place:kiosk:buy');
    check('VR: a Lightning lane is opened and used with the ray', (await snap(page)).fun.lane === 9);
    await ray('place:close');
    await openVr('board');
    await ray(`place:board:pick:${(await snap(page)).placeInfo.boardBad}`);
    check('VR: the forged stamp is picked with the ray', (await snap(page)).placeMsg === 'boardOk');
    await shot(page, 'v-board');
    await ray('place:close');
    await openVr('cody');
    await shot(page, 'v-cody');
    await ray('place:cody:no');
    check('VR: Cody is told no with the ray', (await snap(page)).placeMsg === 'codyNoR');
    const head = (await snap(page)).head;
    const cody = { x: AT.cody[0] * 2 + 1, z: AT.cody[1] * 2 + 1 };
    check('VR: Cody stands well away from the head', Math.hypot(head.x - cody.x, head.z - cody.z) > 1.2);
    await ray('place:close');
    check('no console errors (places, VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  await migrateTest();
  await desktopTest('en');
  await desktopTest('et');
  await chestTest();
  await moreTest('en');
  await moreTest('et');
  await interruptTest();
  await vrTest();
}
