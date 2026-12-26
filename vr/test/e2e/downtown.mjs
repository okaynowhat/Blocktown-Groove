// End-to-end checks for 0.2.0 "Downtown complete": the whole story, the event, deliveries, the
// wardrobe, players, the 0.1.0 save migration, every new page in both languages, and the same
// activities in emulated VR. Run from run.mjs, which passes its helpers in.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Where each character stands (2D tiles) and a free pavement tile two to the east to talk from. */
const AT = {
  r1: [16, 15], r2: [46, 6], r3: [6, 33], boss: [30, 18],
  event: [26, 15], job: [36, 24], shop: [26, 24], ferry: [46, 24], tag: [36, 15], acad: [16, 6], race: [16, 24],
};
const ZONE = { x: 60, z: 37 };
const PAT_PX = { px: 1168, py: 784 };
const FEES = [[0, 1], [2, 1.3], [5, 1.6]];

/** The 2D delivery time (play.html line 2405) with the fee multiplier, doubled for VR walking. */
function expectedSeconds(dest, fee) {
  const d = Math.abs(dest.x * 16 - 32 - PAT_PX.px) + Math.abs(dest.z * 16 - PAT_PX.py);
  return Math.round(Math.max(25, Math.round(d / 45)) * FEES[fee][1]) * 2;
}

/** A save in which the whole Downtown story is done (for the tour of every page). */
function fullSave(lang) {
  const flags = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
  const items = ['cap', 'shades', 'jacket', 'shoes', 'crown'];
  const owned = ['phones', 'cape', 'pack', 'party', 'visor'];
  const profile = {
    ni: 7, look: { skin: 3, hair: 2, hairc: 6, shirt: 4, pants: 3 },
    settings: { posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right' },
    coins: 500, blocks: 40, placed: [], items: flags(items, true), owned: { ...flags(owned, false), cape: true },
    wear: flags([...items, ...owned], true), done: flags(['r1', 'r2', 'r3', 'boss'], true),
    best: { r1: 2400, r2: 2600, r3: 2000, boss: 3100 }, node: { height: 21, pending: 2, rejected: 3 },
  };
  return JSON.stringify({ fmt: 4, lang, cur: 0, slots: [profile, null, null] });
}

export async function downtownTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, press, vrDoneCreator, base, BUDGET, root } = h;

  const warpTalk = async (page, key) => {
    const [tx, ty] = AT[key];
    // The boss stands on a tile corner (960 px), so one tile east is close enough.
    const dx = key === 'boss' ? 1 : 2;
    await page.evaluate(([a, b, c, d]) => window.__btg.warp(a, b, c, d), [tx + dx, ty, tx, ty]);
    await waitFor(page, (k) => window.__btg.snapshot().talk === k, key);
    await sleep(250);
  };
  const lookAt = (page, x, z, pitch = -0.1) => page.evaluate(([x, z, pitch]) => {
    const s = window.__btg.snapshot();
    window.__btg.look(Math.atan2(-(x - s.head.x), -(z - s.head.z)), pitch);
  }, [x, z, pitch]);
  const clickPanel = async (page, panel, id) => {
    const p = await page.evaluate(([panel, id]) => window.__btg.buttonOnScreen(panel, id), [panel, id]);
    if (!p) return false;
    await page.mouse.click(p.x, p.y);
    await sleep(350);
    return true;
  };
  const menu = async (page, id) => {
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click(`[data-id="${id}"]`);
    await sleep(250);
  };
  /** Closes whatever menu page is open (Esc closes the menu from any page). */
  const resume = async (page) => {
    for (let i = 0; i < 3 && (await snap(page)).overlay; i++) {
      await page.keyboard.press('Escape');
      await sleep(400);
    }
  };
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')));

  /** Desktop: plays a battle with the arrow keys from the notes the test hook reads out. */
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

  /** VR: plays a battle by touching the pads with the right controller. */
  const autoPads = (page) => page.evaluate(() => {
    const pads = window.__btg.padsInRig();
    const ctrl = window.__iwer.controllers.right;
    const rest = () => ctrl.position.set(0.3, 0.7, 0.05);
    rest();
    // Hold each contact for a rendered sample. On a slow emulator the
    // old wall-clock reset could happen before the game saw the controller.
    let lastFrame = -1;
    let touching = false;
    const tick = () => {
      const s = window.__btg.snapshot();
      if (!s.battle || s.battleResult) return;
      if (s.frames !== lastFrame) {
        lastFrame = s.frames;
        if (touching) {
          rest();
          touching = false;
        } else {
          const { time, notes } = window.__btg.battleNotes();
          const next = notes.find(n => n.state === 0 && n.t - time <= 0.09 && time - n.t < 0.18);
          if (next) {
            const p = pads[next.lane];
            ctrl.position.set(p.x, p.y, p.z + 0.05);
            touching = true;
          }
        }
      }
      setTimeout(tick, 10);
    };
    tick();
  });

  /** Desktop: talks to a rival, plays and wins, and continues. Returns the snapshot after. */
  const desktopBattle = async (page, id, shotName) => {
    await warpTalk(page, id);
    if (shotName) await shot(page, `${shotName}-talk`);
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await autoKeys(page);
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await sleep(400);
    if (shotName) await shot(page, `${shotName}-result`);
    const s = await snap(page);
    await page.keyboard.press('Enter');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');
    await sleep(300);
    return s;
  };

  // ---------- the whole Downtown story, from a fresh player to the crown (desktop) ----------
  async function storyTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await page.goto(base);
    await play(page);
    const s0 = await snap(page);
    check('a fresh player starts with 10 blocks and no pieces (2D newSlot)', s0.blocks === 10 && s0.coins === 0 && Object.values(s0.items).every((v) => !v));

    const r1 = await desktopBattle(page, 'r1', 'd1-sam');
    check('story: Sideways Sam beaten, the cap won and worn', r1.done.r1 && r1.items.cap && r1.wear.cap && r1.coins === 20);
    await warpTalk(page, 'r1');
    await page.keyboard.press('KeyE');
    await sleep(400);
    check('a beaten rival does not battle again in the story', !(await snap(page)).battle);
    await shot(page, 'd1-sam-already');

    await warpTalk(page, 'boss');
    await page.keyboard.press('KeyE');
    await sleep(400);
    check('The Groovemaster waits for the four pieces', !(await snap(page)).battle);
    await shot(page, 'd2-boss-needs-pieces');

    const r2 = await desktopBattle(page, 'r2', 'd3-tina');
    check('story: Twirl Tina beaten, the shades won', r2.done.r2 && r2.items.shades && r2.rival === 'r2');
    const r3 = await desktopBattle(page, 'r3', 'd4-tony');
    check('story: Tiptoe Tony beaten, the jacket won', r3.done.r3 && r3.items.jacket && r3.coins === 60);

    // DJ Zone's Shrinking Dance Floor, won by standing in the middle.
    await warpTalk(page, 'event');
    await shot(page, 'd5-dj-talk');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().activity === 'zone');
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x + 3, z + 6), ZONE);
    await lookAt(page, ZONE.x, ZONE.z, -0.25);
    await sleep(1500);
    const z1 = await snap(page);
    const zStats = await page.evaluate(() => window.__btg.stats());
    check('the event runs: the circle shrinks and the board counts down', z1.zone && z1.zone.radius < 26.9 && z1.zone.seconds <= 45 && !z1.zone.outside, JSON.stringify(z1.zone));
    check(`the event stays within ${BUDGET.desktopDrawCalls} draw calls and ${BUDGET.desktopTriangles} triangles (desktop)`,
      zStats.calls <= BUDGET.desktopDrawCalls && zStats.triangles <= BUDGET.desktopTriangles, `${zStats.calls} calls, ${zStats.triangles} triangles`);
    await shot(page, 'd6-zone-running');
    await waitFor(page, () => window.__btg.snapshot().activity === 'none', undefined, 70000);
    const z2 = await snap(page);
    check('staying inside to the end wins the gold shoes and 15 coins', z2.items.shoes && z2.wear.shoes && z2.coins === 75, `coins ${z2.coins}`);
    await shot(page, 'd7-zone-won');

    const boss = await desktopBattle(page, 'boss', 'd8-boss');
    check('story: The Groovemaster beaten, the crown won', boss.done.boss && boss.items.crown);
    const crown = await snap(page);
    check('the crown page says Downtown is complete, with confetti in the world', crown.overlay === 'crown' && crown.confetti);
    await sleep(1500);
    await shot(page, 'd9-crown');
    await page.click('[data-id="menu:resume"]');
    await lookAt(page, 60, 37, 0.1);
    await sleep(600);
    await shot(page, 'd9b-confetti');

    // Freeplay: a beaten song again, for the best score only.
    await menu(page, 'menu:freeplay');
    await shot(page, 'd10-freeplay');
    const coinsBefore = (await snap(page)).coins;
    await page.click('[data-id="battle:free:r1"]');
    await waitFor(page, () => window.__btg.snapshot().battle);
    await autoKeys(page);
    await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await sleep(300);
    const fp = await snap(page);
    check('freeplay pays no coins, and a grade B or better sends the node a block', fp.coins === coinsBefore && fp.node.pending === crown.node.pending + 1, `pending ${crown.node.pending} -> ${fp.node.pending}`);
    await shot(page, 'd11-freeplay-result');
    await page.keyboard.press('Enter');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');

    await menu(page, 'menu:goals');
    await shot(page, 'd12-goals-done');
    await resume(page);

    // The event lost: step far out of the circle.
    await warpTalk(page, 'event');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().activity === 'zone');
    const coinsZ = (await snap(page)).coins;
    await page.evaluate(() => window.__btg.warp(8, 33, 6, 33));
    await sleep(1200);
    const out = await snap(page);
    check('outside the circle the board says to step back in; the view is not darkened', out.zone?.outside === true && out.darkness === 0);
    await shot(page, 'd13-zone-outside');
    await waitFor(page, () => window.__btg.snapshot().activity === 'none', undefined, 10000);
    const lost = await snap(page);
    check('staying out longer than the grace time loses the event, with no reward', lost.coins === coinsZ && lost.zone === null);
    await shot(page, 'd14-zone-lost');

    // Deliveries with each fee.
    for (const fee of [0, 1, 2]) {
      await warpTalk(page, 'job');
      if (fee === 0) await shot(page, 'd15-pat-talk');
      await page.keyboard.press('KeyE');
      await waitFor(page, () => window.__btg.snapshot().overlay === 'fee');
      if (fee === 0) await shot(page, 'd16-fee-page');
      const b = await snap(page);
      await page.click(`[data-id="fee:${fee}"]`);
      await waitFor(page, () => window.__btg.snapshot().delivery);
      await sleep(300);
      const d = await snap(page);
      const want = expectedSeconds(d.delivery.dest, fee);
      check(`delivery with fee ${fee}: the fee is paid and the time is the 2D time x ${FEES[fee][1]} x 2`,
        d.coins === b.coins - FEES[fee][0] && d.delivery.seconds <= want && d.delivery.seconds >= want - 1 && /\d/.test(d.carry ?? ''),
        `${d.delivery.seconds} s (expected ${want}), carry "${d.carry}"`);
      if (fee === 1) {
        const dStats = await page.evaluate(() => window.__btg.stats());
        check(`a delivery stays within ${BUDGET.desktopDrawCalls} draw calls and ${BUDGET.desktopTriangles} triangles (desktop)`,
          dStats.calls <= BUDGET.desktopDrawCalls && dStats.triangles <= BUDGET.desktopTriangles, `${dStats.calls} calls, ${dStats.triangles} triangles`);
        await page.evaluate(({ x, z }) => window.__btg.warpTo(x + 6, z), d.delivery.dest);
        await lookAt(page, d.delivery.dest.x, d.delivery.dest.z, -0.2);
        await sleep(400);
        await shot(page, 'd17-delivery-marker');
      }
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), d.delivery.dest);
      await waitFor(page, () => !window.__btg.snapshot().delivery);
      const a = await snap(page);
      check(`delivery with fee ${fee} on time pays 10 coins, 5 blocks and a node block`,
        a.coins === d.coins + 10 && a.blocks === d.blocks + 5 && a.node.pending === Math.min(12, d.node.pending + 1));
    }

    // The wardrobe: buy and wear an item, take it off.
    await warpTalk(page, 'shop');
    await shot(page, 'd18-sky-talk');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().shopOpen);
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw, -0.12));
    await sleep(300);
    await shot(page, 'd19-wardrobe-outfit');
    // (Four tabs a page since 0.7.0: the shop's tab is on the third page.)
    await clickPanel(page, 'shop', 'shop:tabs:next');
    await clickPanel(page, 'shop', 'shop:tabs:next');
    await clickPanel(page, 'shop', 'shop:tab:shop');
    const w0 = await snap(page);
    const bought = await clickPanel(page, 'shop', 'shop:item:phones');
    const w1 = await snap(page);
    check('buying headphones costs 30 coins; they are worn at once, also by the mirror', bought && w1.owned.phones && w1.wear.phones && w1.coins === w0.coins - 30 && w1.mirror.includes('phones'));
    await shot(page, 'd20-wardrobe-shop-bought');
    await clickPanel(page, 'shop', 'shop:item:phones');
    const w2 = await snap(page);
    check('pressing a piece again takes it off, for free', !w2.wear.phones && w2.owned.phones && w2.coins === w1.coins && !w2.mirror.includes('phones'));
    await clickPanel(page, 'shop', 'shop:close');
    check('Close shuts the wardrobe', !(await snap(page)).shopOpen);

    const saved = await stored(page);
    check('the story, pieces and best scores are saved', saved.slots[0].done.boss && saved.slots[0].items.crown && saved.slots[0].owned.phones && saved.slots[0].best.boss > 0);
    check('no console errors (story)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- players: create, switch, delete (desktop) ----------
  async function profilesTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await page.goto(base);
    await page.waitForSelector('[data-act="screen"]');
    await page.click('[data-act="screen"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'creator');
    await shot(page, 'e1-creator-en');
    const n0 = (await snap(page)).name;
    await page.click('[data-id="look:name:1"]');
    await page.click('[data-id="look:shirt:1"]');
    await page.click('[data-id="look:hair:-1"]');
    const l = await snap(page);
    check('the creator changes the name and look (preset choices only)', l.name !== n0 && l.look.hair === 0);
    await page.click('[data-id="look:done"]');
    await sleep(300);

    // A player with no coins cannot pay a delivery fee.
    await warpTalk(page, 'job');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'fee');
    await page.click('[data-id="fee:2"]');
    await sleep(300);
    check('a fee the player cannot pay starts nothing', (await snap(page)).delivery === null && (await snap(page)).coins === 0);
    await resume(page);

    await page.evaluate(() => { window.__btg.warp(30, 21, 30, 25); window.__btg.look(Math.PI, -0.75); });
    await sleep(300);
    await page.mouse.click(640, 360);
    await sleep(400);
    const first = await snap(page);

    await menu(page, 'menu:profiles');
    await shot(page, 'e2-players-one');
    await page.click('[data-id="profile:new:1"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'creator');
    await page.click('[data-id="look:done"]');
    await sleep(300);
    const second = await snap(page);
    check('a second player starts fresh in slot 2, with their own blocks', second.slot === 1 && second.placed === 0 && second.blocks === 10 && second.coins === 0,
      JSON.stringify({ slot: second.slot, placed: second.placed, blocks: second.blocks, coins: second.coins }));

    await menu(page, 'menu:profiles');
    await shot(page, 'e3-players-two');
    await page.click('[data-id="profile:play:0"]');
    await sleep(500);
    const back = await snap(page);
    check('switching back brings the first player\'s progress and blocks', back.slot === 0 && back.name === first.name && back.placed === 1 && back.blocks === 9);

    await menu(page, 'menu:profiles');
    await page.click('[data-id="profile:delete:1"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'confirmDelete');
    await shot(page, 'e4-confirm-delete');
    await page.click('[data-id="profile:cancel"]');
    await sleep(200);
    check('Cancel keeps the player', (await stored(page)).slots[1] !== null);
    await page.click('[data-id="profile:delete:1"]');
    await page.click('[data-id="profile:confirm"]');
    await sleep(400);
    check('deleting after the confirm step removes only that player', (await stored(page)).slots[1] === null && (await stored(page)).slots[0] !== null && (await snap(page)).slot === 0);
    await resume(page);

    await page.reload();
    await page.waitForSelector('.slots');
    await shot(page, 'e5-start-players');
    await page.click('[data-slot-act="new"][data-slot="2"]');
    // Saving is debounced. Wait for the write instead of racing it with a fixed delay.
    await waitFor(page, () => !window.__btg.snapshot().dirty);
    await page.reload();
    await page.waitForSelector('.slots');
    const s2 = await stored(page);
    check('the start screen creates a player in an empty slot', s2.slots[2] !== null && s2.cur === 2);
    await page.click('[data-slot-act="delete"][data-slot="2"]');
    await shot(page, 'e6-start-delete-confirm');
    await page.click('[data-slot-act="confirm"][data-slot="2"]');
    await waitFor(page, () => !window.__btg.snapshot().dirty);
    await page.reload();
    await page.waitForSelector('.slots');
    const s3 = await stored(page);
    check('the start screen deletes a player after the confirm step', s3.slots[2] === null && s3.slots[0] !== null && s3.cur === 0);
    check('no console errors (players)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- a real 0.1.0 save is migrated without loss ----------
  async function migrationTest() {
    const old = readFileSync(join(root, 'test/fixtures/save-0.1.0.json'), 'utf8').trim();
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, old);
    await page.goto(base);
    await page.waitForSelector('.slots');
    await shot(page, 'f1-migrated-start-et');
    const h1 = await page.textContent('h1');
    await play(page);
    const s = await snap(page);
    const o = JSON.parse(old);
    check('a 0.1.0 save becomes player 1 with everything kept', s.slot === 0 && s.lang === 'et' && s.coins === o.coins && s.blocks === o.blocks
      && s.placed === o.placed.length && s.items.cap && s.done.r1 && s.best.r1 === o.best.r1 && s.node.pending === o.node.pending, JSON.stringify({ coins: s.coins, blocks: s.blocks, placed: s.placed }));
    const st = await stored(page);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    const backup = keys.find((k) => k.startsWith('blocktown-groove-vr-v1-backup-'));
    check('the migrated save is format 7 with the 0.1.0 settings, and the original is kept as a backup',
      st.fmt === 7 && st.slots[0].settings.move === 'smooth' && st.slots[0].settings.hand === 'left' && !!backup
      && (await page.evaluate((k) => localStorage.getItem(k), backup)) === old && !!h1,
      JSON.stringify({ fmt: st.fmt, settings: st.slots[0].settings, keys }));
    await shot(page, 'f2-migrated-play');
    await page.reload();
    await page.waitForSelector('.slots');
    const backups = (await page.evaluate(() => Object.keys(localStorage))).filter((k) => k.startsWith('blocktown-groove-vr-v1-backup-'));
    check('the conversion happens once: a reload makes no second backup', backups.length === 1 && (await stored(page)).fmt === 7, `${backups.length} backups`);
    check('no console errors (migration)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- every new page and panel, in English and Estonian ----------
  async function tourTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    for (const lang of ['en', 'et']) {
      await page.goto(`${base}blank`);
      await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, fullSave(lang));
      await page.goto(base);
      await page.waitForSelector('.slots');
      await shot(page, `g-${lang}-01-start`);
      await play(page);
      for (const o of ['goals', 'freeplay', 'news', 'profiles', 'creator', 'fee', 'crown']) {
        await page.evaluate((x) => window.__btg.open(x), o);
        await sleep(250);
        await shot(page, `g-${lang}-02-page-${o}`);
        await resume(page);
      }
      for (const k of ['r2', 'r3', 'boss', 'event', 'job', 'shop', 'ferry', 'tag', 'acad', 'race']) {
        await warpTalk(page, k);
        await lookAt(page, AT[k][0] * 2 + 1, AT[k][1] * 2 + 1, -0.15);
        await sleep(200);
        await shot(page, `g-${lang}-03-talk-${k}`);
      }
      await warpTalk(page, 'shop');
      await page.keyboard.press('KeyE');
      await waitFor(page, () => window.__btg.snapshot().shopOpen);
      await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw, -0.12));
      await sleep(300);
      await shot(page, `g-${lang}-04-wardrobe-outfit`);
      await clickPanel(page, 'shop', 'shop:tabs:next');
      await clickPanel(page, 'shop', 'shop:tabs:next');
      await clickPanel(page, 'shop', 'shop:tab:shop');
      await shot(page, `g-${lang}-05-wardrobe-shop`);
      await clickPanel(page, 'shop', 'shop:close');
      await warpTalk(page, 'event');
      await page.keyboard.press('KeyE');
      await waitFor(page, () => window.__btg.snapshot().activity === 'zone');
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x + 3, z + 6), ZONE);
      await lookAt(page, ZONE.x, ZONE.z, -0.25);
      await sleep(800);
      await shot(page, `g-${lang}-06-zone-board`);
      await page.evaluate(() => window.__btg.warp(8, 33, 6, 33));
      await waitFor(page, () => window.__btg.snapshot().activity === 'none', undefined, 10000);
      await warpTalk(page, 'job');
      await page.keyboard.press('KeyE');
      await page.click('[data-id="fee:0"]');
      await waitFor(page, () => window.__btg.snapshot().delivery);
      await shot(page, `g-${lang}-07-delivery-hud`);
    }
    check('every new page and panel was shown in both languages without errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  /** Loads the game with this save text and plays (desktop, mouse not captured). */
  const loadWith = async (page, text) => {
    await page.goto(`${base}blank`);
    await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('blocktown-groove-vr-v1', t); }, text);
    await page.goto(base);
    await page.waitForSelector('.slots');
  };
  const saveWith = (over) => {
    const s = JSON.parse(fullSave('en'));
    Object.assign(s.slots[0], over);
    return JSON.stringify(s);
  };

  // ---------- fixes from the 0.2.0 review ----------
  async function reviewTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });

    // 1. A floating block is refunded once, however often the player is chosen or the page loads.
    await loadWith(page, saveWith({ blocks: 10, placed: [[60, 1, 42]] }));
    await sleep(600);
    const st1 = await stored(page);
    for (let i = 0; i < 3; i++) {
      await page.click('[data-slot-act="choose"][data-slot="0"]');
      await sleep(200);
    }
    await page.reload();
    await page.waitForSelector('.slots');
    await play(page);
    const r1 = await snap(page);
    check('a dropped block is refunded once and the cleaned list is saved (review 1)', st1.slots[0].placed.down.length === 0 && st1.slots[0].blocks === 11 && r1.blocks === 11 && r1.placed === 0,
      `stored ${st1.slots[0].blocks}, now ${r1.blocks}`);

    // 8. A crown page that was earned but not seen shows the next time the player plays.
    await loadWith(page, saveWith({ crownSeen: false }));
    await page.click('[data-act="screen"]');
    await waitFor(page, () => window.__btg.snapshot().mode === 'play');
    await sleep(300);
    check('a missed crown page shows on the next play, once (review 8)', (await snap(page)).overlay === 'crown');
    await page.click('[data-id="menu:resume"]');
    await sleep(400);
    await page.reload();
    await play(page);
    check('it is not shown again', (await snap(page)).overlay === null && (await stored(page)).slots[0].crownSeen.down === true);

    // 3 and 7. During a delivery: no battle from a talk panel or Freeplay; no fee taken for nothing.
    // (The drop-off is random: one beside Twirl Tina would be delivered by walking up to her, so
    // such a delivery is finished and another one taken.)
    for (let k = 0; k < 6; k++) {
      await warpTalk(page, 'job');
      await page.keyboard.press('KeyE');
      await page.click('[data-id="fee:0"]');
      await waitFor(page, () => window.__btg.snapshot().delivery);
      const near = await page.evaluate(() => {
        const d = window.__btg.snapshot().delivery.dest;
        const tina = window.__btg.people().find((p) => p.key === 'r2');
        return Math.hypot(d.x - tina.x, d.z - tina.z) < 8;
      });
      if (!near) break;
      await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), (await snap(page)).delivery.dest);
      await waitFor(page, () => !window.__btg.snapshot().delivery);
    }
    await warpTalk(page, 'r2');
    await page.keyboard.press('KeyE');
    await sleep(400);
    check('no story battle starts during a delivery (review 3)', !(await snap(page)).battle);
    await shot(page, 'r1-no-battle-in-delivery');
    await menu(page, 'menu:freeplay');
    await shot(page, 'r2-freeplay-busy');
    const disabled = await page.evaluate(() => [...document.querySelectorAll('[data-id^="battle:free:"]')].every((b) => b.disabled));
    check('Freeplay songs cannot start during a delivery, and the page says why', disabled && (await page.textContent('.dialog-box')).includes('Finish the job'));
    await resume(page);
    const c0 = (await snap(page)).coins;
    await page.evaluate(() => window.__btg.open('fee'));
    await sleep(300);
    await page.click('[data-id="fee:2"]');
    await sleep(300);
    check('a fee is not taken when no delivery can start (review 7)', (await snap(page)).coins === c0);
    await resume(page);

    // 14. A late pizza pays nothing (the hook shortens the time).
    const late0 = await snap(page);
    await page.evaluate(() => window.__btg.deliverySeconds(1));
    await waitFor(page, () => !window.__btg.snapshot().delivery, undefined, 5000);
    const late = await snap(page);
    check('a late delivery pays nothing and gives no blocks (review 14)', late.coins === late0.coins && late.blocks === late0.blocks && late.node.pending === late0.node.pending);
    await shot(page, 'r3-delivery-late');

    // 13. With the wardrobe open, only the mirror has a name label.
    await warpTalk(page, 'shop');
    await page.keyboard.press('KeyE');
    await waitFor(page, () => window.__btg.snapshot().shopOpen);
    await page.evaluate(() => window.__btg.look(window.__btg.snapshot().yaw, -0.12));
    await sleep(300);
    await shot(page, 'r4-wardrobe-labels');
    check('no console errors (review)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ---------- 4. another tab deletes this player or breaks the save ----------
  async function twoTabTest() {
    const { context, page: a, errors } = await newPage(undefined, { noPointerLock: true });
    await loadWith(a, fullSave('en'));
    await play(a);
    const b = await context.newPage();
    await b.goto(`${base}blank`);
    const f0 = (await snap(a)).frames;
    await b.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
      s.slots[1] = s.slots[0];
      s.slots[0] = null;
      s.cur = 1;
      localStorage.setItem('blocktown-groove-vr-v1', JSON.stringify(s));
    });
    await a.bringToFront();
    await sleep(800);
    const s1 = await snap(a);
    check('when another tab deletes this player, this tab keeps playing and stops saving (review 4)', s1.saveBlocked === 'otherTab' && s1.mode === 'play' && s1.frames > f0 && s1.coins === 500);
    await b.evaluate(() => localStorage.setItem('blocktown-groove-vr-v1', '{oops'));
    await sleep(800);
    const f1 = (await snap(a)).frames;
    await sleep(500);
    check('an unreadable save from another tab does not freeze this one', (await snap(a)).frames > f1 && errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // ---------- the new activities in emulated VR ----------
  async function vrTest() {
    const { context, page, errors } = await newPage(h.iwerBundle(), { uploads: true });
    await page.goto(base);
    await page.waitForSelector('[data-act="vr"]');
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr && window.__btg.snapshot().overlay === 'creator', undefined, 15000);
    await sleep(800);
    const view0 = await page.evaluate(() => window.__btg.inView('vrDialog'));
    check('VR: the first look creator is in front of the player at the spawn (review 2)', view0.visible && view0.dist < 2.2 && view0.off < 30,
      `${view0.dist.toFixed(2)} m, ${view0.off.toFixed(0)} degrees off`);
    const ok = await vrDoneCreator(page);
    check('VR (0.2.0): a new player closes the creator with the controller', ok);

    const vrBattle = async (id, shotName) => {
      await warpTalk(page, id);
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().battle);
      await autoPads(page);
      await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 60000);
      await sleep(300);
      await shot(page, shotName);
      const s = await snap(page);
      await press(page, 'right', 'a-button');
      await waitFor(page, () => window.__btg.snapshot().mode === 'play');
      return s;
    };
    const sam = await vrBattle('r1', 'h1-vr-sam-result');
    const tina = await vrBattle('r2', 'h2-vr-tina-result');
    check('VR: battles against two different rivals are won with the pads', sam.done.r1 && tina.done.r2 && tina.rival === 'r2' && tina.coins === 40,
      JSON.stringify({ sam: sam.done.r1, tina: tina.done.r2, coins: tina.coins }));

    // The wardrobe, bought with the controller ray.
    await warpTalk(page, 'shop');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().shopOpen);
    await sleep(300);
    await aim(page, 'right', 'shop', 'shop:tabs:next');
    await aim(page, 'right', 'shop', 'shop:tabs:next');
    const tab = await aim(page, 'right', 'shop', 'shop:tab:shop');
    const buy = await aim(page, 'right', 'shop', 'shop:item:phones');
    await sleep(200);
    const w = await snap(page);
    check('VR: the shop is used with the pointer (tab, then buy)', tab && buy && w.owned.phones && w.wear.phones && w.coins === 10);
    await shot(page, 'h3-vr-wardrobe');
    await aim(page, 'right', 'shop', 'shop:close');
    await page.evaluate(() => window.__iwer.controllers.right.quaternion.set(0, 0, 0, 1));

    // A delivery, with the box in the off hand.
    await warpTalk(page, 'job');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'fee');
    await sleep(300);
    await shot(page, 'h4-vr-fee');
    const fee = await aim(page, 'right', 'vrDialog', 'fee:0');
    await waitFor(page, () => window.__btg.snapshot().delivery);
    await page.evaluate(() => {
      const left = window.__iwer.controllers.left;
      left.position.set(-0.1, 1.25, -0.4);
      left.quaternion.set(0, 0, 0, 1);
    });
    await sleep(800);
    const d = await snap(page);
    const dStats = await page.evaluate(() => window.__btg.stats());
    check('VR: the pizza box rides in the off hand, with the seconds on its lid', fee && d.delivery.inHand && d.delivery.seconds > 0);
    check(`VR: a delivery stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
      dStats.calls <= BUDGET.vrDrawCalls && dStats.triangles <= BUDGET.vrTriangles, `${dStats.calls} calls, ${dStats.triangles} triangles`);
    await shot(page, 'h5-vr-pizza-in-hand');
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z), d.delivery.dest);
    await waitFor(page, () => !window.__btg.snapshot().delivery);
    check('VR: walking to the marker delivers the pizza', (await snap(page)).coins === 20);
    await page.evaluate(() => window.__iwer.controllers.left.position.set(-0.3, 0.9, -0.1));

    // DJ Zone's event, kept up with by teleporting.
    await warpTalk(page, 'event');
    await press(page, 'right', 'a-button');
    await waitFor(page, () => window.__btg.snapshot().activity === 'zone');
    await page.evaluate(() => window.__btg.warp(26, 17, 30, 18));
    await sleep(400);
    const dist = async () => { const s = await snap(page); return Math.hypot(s.head.x - ZONE.x, s.head.z - ZONE.z); };
    const d0 = await dist();
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, -1));
      await sleep(500);
      if (i === 0) await shot(page, 'h6-vr-zone-teleport-arc');
      await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
      await sleep(1200);
    }
    const d1 = await dist();
    const zs = await snap(page);
    const zStats = await page.evaluate(() => window.__btg.stats());
    check('VR: teleporting moves the player towards the ring centre while the ring shrinks', d1 < d0 - 2 && zs.zone && !zs.zone.outside, `${d0.toFixed(1)} m -> ${d1.toFixed(1)} m`);
    check(`VR: the event stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
      zStats.calls <= BUDGET.vrDrawCalls && zStats.triangles <= BUDGET.vrTriangles, `${zStats.calls} calls, ${zStats.triangles} triangles`);
    await shot(page, 'h7-vr-zone');
    await page.evaluate(({ x, z }) => window.__btg.warpTo(x, z + 1), ZONE);
    await waitFor(page, () => window.__btg.snapshot().activity === 'none', undefined, 70000);
    check('VR: the event is won, the shoes go on', (await snap(page)).items.shoes);
    await shot(page, 'h8-vr-zone-won');
    // A new player made from the menu in VR: the move to the spawn happens behind a fade, and
    // the creator then stands in front of them (review 2).
    await page.evaluate(() => window.__btg.warp(46, 24, 44, 24));
    await sleep(300);
    await press(page, 'right', 'b-button');
    await aim(page, 'right', 'vrDialog', 'menu:profiles');
    // The app records the darkest the fade gets, so a slow machine cannot miss the peak between samples.
    await page.evaluate(() => { window.__btg.darkPeak(); });
    await aim(page, 'right', 'vrDialog', 'profile:new:1');
    await sleep(1500);
    const darkest = await page.evaluate(() => window.__btg.darkPeak());
    await waitFor(page, () => window.__btg.snapshot().darkness < 0.02, undefined, 5000);
    await sleep(300);
    const sw = await snap(page);
    const view1 = await page.evaluate(() => window.__btg.inView('vrDialog'));
    check('VR: a new player is moved to the spawn behind a fade, and the creator is in front of them',
      darkest > 0.9 && sw.slot === 1 && sw.overlay === 'creator' && Math.hypot(sw.head.x - 61, sw.head.z - 43) < 0.1 && view1.dist < 2.2 && view1.off < 30,
      `darkest ${darkest.toFixed(2)}, head ${sw.head.x.toFixed(1)}, ${sw.head.z.toFixed(1)}, panel ${view1.dist.toFixed(2)} m ${view1.off.toFixed(0)} degrees off`);
    await shot(page, 'h9-vr-new-player-creator');
    check('VR: the new player closes their creator', await vrDoneCreator(page));
    check('no console errors (VR 0.2.0)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  if (process.env.E2E_GROUP === 'downtown' && process.env.E2E_PART === 'vr') return vrTest();
  if (!process.env.E2E_SKIP_STORY) await storyTest();
  await reviewTest();
  await twoTabTest();
  await profilesTest();
  await migrationTest();
  await tourTest();
  await vrTest();
}
