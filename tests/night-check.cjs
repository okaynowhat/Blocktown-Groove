// Run the unmodified game from disk. No network, injected gameplay or clock overrides.
// Only the second player is seeded, to cover an old profile and malformed route data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const file = path.resolve(process.argv[2] || path.join(__dirname, '../play.html'));
const key = 'blocktown-groove-v2';

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page = await browser.newPage({
      viewport: {width:960, height:540}, hasTouch:true, offline:true, acceptDownloads:true,
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('websocket', socket => errors.push(socket.url()));
    page.on('request', req => {
      if (/^https?:/.test(req.url())) errors.push(req.url());
    });
    const check = async () => {
      assert.deepEqual(errors, []);
      assert.equal(await page.evaluate(() => window.__bg.errN), 0);
    };
    const game = lang => pathToFileURL(file).href + '?lang=' + lang + '&night=1';
    const sheet = page.locator('#sheet');
    const button = id => sheet.locator('button[data-night="' + id + '"]');
    const click = id => button(id).click();
    const tap = id => button(id).tap();
    const store = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const state = async fields => {
      const data = await store();
      const route = data.slots[data.cur].night;
      for (const [k,v] of Object.entries(fields)) assert.equal(route[k], v, JSON.stringify(route));
      await check();
    };
    const enter = async () => {
      await page.keyboard.press('q');
      await sheet.waitFor();
    };
    const resume = async () => {
      await check();
      await page.reload();
      await enter();
    };
    const layout = async () => {
      const issues = await sheet.evaluate(el => {
        const bad = [];
        if (el.scrollWidth > el.clientWidth + 1) bad.push('horizontal overflow');
        for (const b of el.querySelectorAll('button')) {
          if (!b.getClientRects().length) continue;
          if (b.offsetWidth < 44 || b.offsetHeight < 44) bad.push('small target ' + b.textContent);
          if (!b.textContent.trim() && !b.getAttribute('aria-label')) bad.push('missing button label');
        }
        return bad;
      });
      assert.deepEqual(issues, []);
    };
    const proof = async last => {
      const [download] = await Promise.all([page.waitForEvent('download'), click('postcard')]);
      assert.equal(download.suggestedFilename(), 'night-line-' + last + '.png');
      const bytes = await fs.readFile(await download.path());
      assert.equal(bytes.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
      assert.ok(bytes.readUInt32BE(16) >= 320 && bytes.readUInt32BE(20) >= 120, 'postcard dimensions');
      return bytes;
    };
    // Fixtures never grant a route victory. Check the visible result and the stored result.
    const morning = async (last, runs) => {
      await button('postcard').waitFor();
      await state({phase:'morning', last, runs, parts:7});
      await layout();
      return sheet.innerText();
    };
    const keyboard = async (id, move='Tab') => {
      await button(id).waitFor();
      const count = await sheet.locator('button:enabled').count();
      for (let i=0; i<=count; i++) {
        if (await button(id).evaluate(b => b === document.activeElement)) {
          await page.keyboard.press('Enter');
          return;
        }
        await page.keyboard.press(move);
      }
      assert.fail(move + ' could not reach ' + id);
    };
    const protectedFields = s => ({
      coins:s.coins, blocks:s.blocks, items:s.items, done:s.done, best:s.best ?? {}, tapBest:s.tapBest ?? {},
      air:s.air, radio:s.radio, online:s.online ?? false, town:s.town, mods:s.mods, d:s.d,
    });
    const dance = async (id, input) => {
      const before = (await store()).slots[0];
      const start = async () => {
        await (id === 'dance' ? tap(id) : click(id));
        assert.deepEqual(await page.evaluate(() => {
          const b = window.__bg.battle;
          return [b.mode, b.input, b.score];
        }), ['tram', input, 0]);
      };
      await start();
      await page.keyboard.press('Escape');
      await sheet.getByRole('button',{name:'Leave dance',exact:true}).click();
      await button(id).waitFor();
      assert.deepEqual((await store()).slots[0], before, 'leaving the dance must retain the trip');
      await start();
      // Let the real clock run without hitting a note. Only the trip may progress.
      await button('postcard').waitFor({timeout:30000});
      const after = (await store()).slots[0];
      assert.deepEqual({...after, night:before.night}, before, 'no dance awards or campaign progress');
      console.log('PASS pause, leave and complete without hits · ' + id);
    };

    await page.goto(game('en'));
    await enter();
    await button('start').waitFor();
    assert.match(await sheet.innerText(), /The Night Line/i);
    const original = protectedFields((await store()).slots[0]);
    await keyboard('start');
    await click('platform');
    await keyboard('shelter','ArrowRight');
    await state({parts:3});
    await click('undo');
    await state({parts:1});
    await click('shelter');
    await click('sign');
    await state({parts:7});
    await click('plan');
    assert.equal(await sheet.locator('[data-night="both"]:enabled').count(),0);
    await click('early');
    await state({choice:1, phase:'plan'});
    await click('dispatch');
    await state({choice:1, phase:'signal', runs:0});
    await resume();
    await state({choice:1, phase:'signal', runs:0});
    await click('sam');
    await click('ride');
    await dance('dance',2);
    const early = await morning(1,1);
    const earlyImage = await proof(1);
    await resume();
    await morning(1,1);
    console.log('PASS offline start, keyboard, station build and undo, dispatch recovery and first morning');

    await click('replay');
    await state({phase:'plan', parts:7, last:1, runs:1});
    await click('late');
    await resume();
    await state({choice:2, phase:'plan', last:1, runs:1});
    await click('dispatch');
    const signal = id => sheet.locator('button[data-signal="' + id + '"]').click();
    await signal(2);
    assert.match(await sheet.locator('.nightSignalNote').innerText(), /try again/i);
    await state({phase:'signal', last:1, runs:1});
    for (const lamp of [0,1,1,2,0,2,0,1,2]) await signal(lamp);
    await click('ride');
    await dance('lanes',1);
    const late = await morning(2,2);
    assert.notEqual(early, late);
    assert.ok(!earlyImage.equals(await proof(2)), 'morning postcards must reflect the route');
    console.log('PASS late return, saved choice, wrong signal, manual signalling and different postcards');

    await page.setViewportSize({width:320,height:640});
    await tap('replay');
    await layout();
    await tap('both');
    await tap('dispatch');
    await layout();
    await tap('sam');
    await tap('ride');
    await resume();
    await state({phase:'ride', choice:3, last:2, runs:2});
    await tap('arrive');
    await morning(3,3);
    const owner = (await store()).slots[0];
    assert.deepEqual(protectedFields(owner), original);
    await tap('town');
    assert.match(await sheet.innerText(), /Around town/i);
    await check();
    console.log('PASS combined journey at 320px, touch controls and previous game progress protected');

    // Load another profile with pre-existing radio and campaign progress after a corrupt route.
    await page.goto(game('et'));
    const crown = ['30103','12121','11111','01110','02220'].join('');
    await page.evaluate(([k,layout]) => {
      const s = JSON.parse(localStorage.getItem(k));
      s.cur = 1;
      s.slots[1] = {
        ...s.slots[0], coins:42, done:{r1:1,boss:1}, items:{cap:1}, best:{r1:1550}, air:3,
        town:{...s.slots[0].town,layout,encores:1},
        radio:{ids:['s1','f1','r1'],scenes:[0,0,0],cues:[1,0,0],hosts:[0,0,0],turns:[],venue:0},
        night:{phase:'bad',last:99,runs:-1,choice:99,parts:99},
      };
      localStorage.setItem(k,JSON.stringify(s));
    },[key,crown]);
    await page.reload();
    await enter();
    await button('start').waitFor();
    assert.match(await sheet.innerText(),/Ööliin/i);
    const returning = (await store()).slots[1];
    assert.equal(returning.coins,42);
    assert.equal(returning.done.boss,1);
    assert.equal(returning.town.encores,1);
    assert.equal(returning.town.layout,crown);
    assert.deepEqual(returning.radio.ids,['s1','f1','r1']);
    await layout();
    await tap('start');
    await layout();
    await tap('preset');
    await tap('plan');
    await layout();
    await tap('late');
    await tap('dispatch');
    await layout();
    await tap('sam');
    await tap('ride');
    await tap('arrive');
    await morning(2,1);
    const after = await store();
    assert.deepEqual(after.slots[0].night, owner.night);
    assert.deepEqual(protectedFields(after.slots[1]),protectedFields(returning));
    assert.equal(after.slots[2], null);
    await check();
    console.log('PASS Estonian phone controls, preset, damaged route recovery, isolated profiles, Ferry and Radio');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
