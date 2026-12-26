// The Night Line network: lines N2 to N5, the line map, shared turns and First Light.
// Runs the unmodified game from disk with networking disabled. The route to each morning is
// played through the real controls. Only the lock matrix and the damaged record are seeded.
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
    const context = await browser.newContext({
      viewport:{width:960, height:540}, hasTouch:true, offline:true, acceptDownloads:true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    const watch = p => {
      p.on('pageerror', e => errors.push(String(e)));
      p.on('websocket', socket => errors.push(socket.url()));
      p.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
    };
    watch(page);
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
    const slot = async () => { const data = await store(); return data.slots[data.cur]; };
    const lines = async () => (await slot()).lines;
    const line = async k => (await lines()).n[k - 2];
    const expectLine = async (k, fields) => {
      const record = await line(k);
      for (const [f,v] of Object.entries(fields)) assert.deepEqual(record[f], v, 'N' + k + ' ' + f + ' ' + JSON.stringify(record));
      await check();
    };
    const enter = async () => { await page.keyboard.press('q'); await sheet.waitFor(); };
    const resume = async () => { await check(); await page.reload(); await enter(); };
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
    const png = async (id, name) => {
      const [download] = await Promise.all([page.waitForEvent('download'), click(id)]);
      assert.equal(download.suggestedFilename(), name);
      const bytes = await fs.readFile(await download.path());
      assert.equal(bytes.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
      assert.ok(bytes.readUInt32BE(16) >= 320 && bytes.readUInt32BE(20) >= 120, 'picture dimensions');
      return bytes;
    };
    const keyboard = async id => {
      await button(id).waitFor();
      const count = await sheet.locator('button:enabled').count();
      for (let i=0; i<=count; i++) {
        if (await button(id).evaluate(b => b === document.activeElement)) { await page.keyboard.press('Enter'); return; }
        await page.keyboard.press('Tab');
      }
      assert.fail('Tab could not reach ' + id);
    };
    const protectedFields = s => ({
      coins:s.coins, blocks:s.blocks, items:s.items, done:s.done, best:s.best ?? {}, tapBest:s.tapBest ?? {},
      air:s.air, radio:s.radio, online:s.online ?? false, town:s.town, mods:s.mods, d:s.d, night:s.night,
    });
    // First line through the real controls. Sam signals, and the ride is skipped to the morning.
    const firstLine = async (press, choice) => {
      await press('start');
      await press('preset');
      await press('plan');
      await press(choice);
      await press('dispatch');
      await press('sam');
      await press('ride');
      await press('arrive');
      await button('postcard').waitFor();
    };
    // One journey on a later line: choose, dispatch, let Sam signal and see the morning.
    const journey = async (press, picks) => {
      for (const [step, option] of picks.entries()) await press('pick' + (step + 1) + '-' + option);
      await press('dispatch');
      await press('sam');
      await press('arrive');
      await button('postcard').waitFor();
      return sheet.innerText();
    };

    await page.goto(game('en'));
    await enter();
    await button('start').waitFor();
    assert.equal(await button('lines').count(), 0, 'the line map waits for the first ride');
    await firstLine(click, 'early');
    const base = protectedFields(await slot());
    assert.equal((await slot()).lines, undefined, 'no network record before the map is opened');
    await click('lines');
    await button('line2').waitFor();
    assert.match(await sheet.innerText(), /Line map/);
    assert.match(await sheet.innerText(), /Next stop: N2/);
    for (const k of [1,2,3,4]) assert.ok(await button('line' + k).isEnabled(), 'N' + k + ' open');
    assert.ok(await button('line5').isDisabled(), 'N5 waits for the middle lines');
    assert.ok(await button('finale').isDisabled(), 'First Light waits for N5');
    assert.equal((await lines()).at, 1);
    await layout();
    await resume();
    await button('line2').waitFor();
    console.log('PASS line map opens after the first ride, shows the next stop and survives a reload');

    // N2: boundary of the transfer. Two and four minutes miss, five connects.
    await keyboard('line2');
    await button('starter').waitFor();
    assert.match(await sheet.innerText(), /Frosty Harbour ↔ Lightning Hills/);
    await resume();
    await button('starter').waitFor();
    await click('starter');
    assert.ok(await button('dispatch').isDisabled(), 'dispatch waits for a complete plan');
    assert.ok(await button('hint').isDisabled(), 'Sam waits for a missed ride');
    await click('pick1-1');
    assert.match(await sheet.locator('#night-plan').innerText(), /not enough/);
    await click('dispatch');
    await expectLine(2, {phase:'signal', runs:0, pick:[1]});
    await resume();
    await expectLine(2, {phase:'signal', runs:0});
    await click('sam');
    await expectLine(2, {phase:'ride'});
    await resume();
    await expectLine(2, {phase:'ride', runs:0});
    await click('arrive');
    await button('postcard').waitFor();
    await expectLine(2, {phase:'morning', runs:1, last:1, best:0, miss:1});
    assert.match(await sheet.innerText(), /missed the connection/);
    const missCard = await png('postcard', 'night-line-n2-1.png');
    await resume();
    await expectLine(2, {phase:'morning', runs:1, last:1});
    await click('replay');
    assert.match(await journey(click, [2]), /missed the connection/);
    await expectLine(2, {runs:2, last:1, best:0, miss:2});
    await click('replay');
    await click('hint');
    await expectLine(2, {pick:[3]});
    assert.match(await sheet.locator('#night-plan').innerText(), /just enough/);
    assert.match(await journey(click, []), /Everyone made it/);
    await expectLine(2, {runs:3, last:2, best:1, miss:2});
    assert.ok(!missCard.equals(await png('postcard', 'night-line-n2-2.png')), 'the postcard reflects the morning');
    console.log('PASS N2 rejects two and four minutes, accepts five, counts each arrival once and offers Sam after a miss');

    // N2 workshop: a broken draft cannot be applied, Sam repairs it, and a reload keeps the draft.
    await click('replay');
    await click('edit');
    await button('apply').waitFor();
    await click('clear');
    assert.ok(await button('apply').isDisabled(), 'a disconnected route cannot be used');
    await expectLine(2, {phase:'editor', draft:0, mask:21});
    await resume();
    await expectLine(2, {phase:'editor', draft:0, mask:21});
    await click('assist');
    const repaired = (await line(2)).draft;
    assert.ok(repaired > 0);
    await click('link6');
    await click('revert');
    await expectLine(2, {draft:repaired});
    await click('apply');
    await expectLine(2, {phase:'plan', mask:repaired, best:1});
    assert.match(await sheet.innerText(), /min/);
    await layout();
    console.log('PASS N2 workshop blocks a gap, repairs, undoes and resumes a draft');

    // A second tab changes the player. The stale tab must stop and offer a reload.
    const other = await context.newPage();
    watch(other);
    await other.goto(game('en'));
    await other.evaluate(k => {
      const data = JSON.parse(localStorage.getItem(k));
      data.slots[data.cur].coins += 7;
      localStorage.setItem(k, JSON.stringify(data));
    }, key);
    await other.close();
    await click('pick1-1');
    await button('reload').waitFor();
    assert.equal((await slot()).coins, base.coins + 7, 'the other tab keeps its change');
    await expectLine(2, {pick:[3]});
    await Promise.all([page.waitForEvent('load'), click('reload')]);
    await enter();
    await button('dispatch').waitFor();
    base.coins += 7;
    console.log('PASS a stale tab cannot overwrite another tab and reloads the latest save');

    // N3: each missing detail is named. Keyboard only.
    await click('lines');
    await keyboard('line3');
    await keyboard('starter');
    assert.match(await journey(keyboard, [1,2,2,2]), /could not read the sign/);
    await keyboard('replay');
    assert.match(await sheet.locator('#night-plan').innerText(), /different shapes/);
    await keyboard('pick2-1');
    await keyboard('pick3-1');
    assert.match(await sheet.locator('#night-plan').innerText(), /steady outline/);
    await keyboard('pick3-2');
    await keyboard('pick4-1');
    assert.match(await sheet.locator('#night-plan').innerText(), /destination caption/);
    assert.match(await journey(keyboard, [2,2,2,2]), /Everyone made it/);
    await expectLine(3, {runs:2, last:2, best:1});
    console.log('PASS N3 names a mismatched shape, a flashing light and a missing caption, keyboard only');

    // N4: both wrong loads leave the cargo safe at the depot.
    await click('lines');
    assert.ok(await button('line5').isDisabled(), 'N5 still waits for N4');
    await click('line4');
    await click('starter');
    assert.match(await journey(click, [1]), /waited at the depot/);
    await click('replay');
    assert.match(await sheet.locator('#night-plan').innerText(), /Both builders ride first/);
    assert.match(await journey(click, [2]), /waited at the depot/);
    await click('replay');
    assert.match(await sheet.locator('#night-plan').innerText(), /nobody to unload/);
    assert.match(await journey(click, [3]), /Everyone made it/);
    await expectLine(4, {runs:3, last:2, best:1, miss:2});
    await click('lines');
    assert.match(await sheet.innerText(), /Next stop: N5/);
    assert.ok(await button('line5').isEnabled(), 'N5 opens after N2, N3 and N4');
    assert.ok(await button('finale').isDisabled());
    console.log('PASS N4 rejects two builders and two crates, then N5 opens');

    // N5: repeated cards, a missing call and an early reply are each explained.
    await click('line5');
    await click('starter');
    for (const [picks, reason] of [[[1,1,1,1,3], /each card once/], [[2,2,2,1,3], /Start with the call/], [[3,1,1,3,2], /overlaps the call/]]) {
      for (const [step, option] of picks.entries()) await click('pick' + (step + 1) + '-' + option);
      assert.match(await sheet.locator('#night-plan').innerText(), reason);
    }
    assert.match(await journey(click, [3,2,1,3,2]), /could tell them apart/);
    await click('replay');
    assert.match(await journey(click, [3,2,1,2,3]), /Everyone made it/);
    await expectLine(5, {runs:2, last:2, best:1});
    console.log('PASS N5 explains repeated cards, a missing call and an early reply, in either calling direction');

    // First Light: both endings, an interrupted ride and two different tickets.
    await click('lines');
    await button('finale').waitFor();
    assert.match(await sheet.innerText(), /First Light is ready/);
    await click('finale');
    assert.ok(await button('depart').isDisabled(), 'choose a ride first');
    await click('parade');
    await click('depart');
    assert.equal((await lines()).fin.phase, 'ride');
    await resume();
    assert.deepEqual((await lines()).fin, {phase:'ride', venue:1, runs:0, last:0, song:0});
    await click('arrive');
    await button('ticket').waitFor();
    assert.match(await sheet.innerText(), /bunting/);
    assert.match(await sheet.innerText(), /still yours to replay/);
    const parade = await png('ticket', 'night-line-first-light-1.png');
    await resume();
    assert.deepEqual((await lines()).fin, {phase:'morning', venue:1, runs:1, last:1, song:0});
    await click('replay');
    await click('lantern');
    await click('depart');
    await click('lanes');
    assert.deepEqual(await page.evaluate(() => [window.__bg.battle.mode, window.__bg.battle.input]), ['tram', 1]);
    await page.keyboard.press('Escape');
    await sheet.getByRole('button',{name:'Leave dance',exact:true}).click();
    await click('arrive');
    await button('ticket').waitFor();
    assert.match(await sheet.innerText(), /lanterns/);
    assert.deepEqual((await lines()).fin, {phase:'morning', venue:2, runs:2, last:2, song:0});
    assert.ok(!parade.equals(await png('ticket', 'night-line-first-light-2.png')), 'the ticket reflects the ending');
    await layout();
    assert.deepEqual(protectedFields(await slot()), base, 'no coins, scores, Ferry, Radio or N1 changes');
    await check();
    console.log('PASS First Light plays both endings, resumes an interrupted ride and leaves earlier progress alone');

    // The city: each line leaves a stop sign beside the event host without errors.
    await click('lines');
    await click('town');
    await page.keyboard.press('Escape');
    for (const district of [2,3,4,5,6,7,8,9]) {
      const where = await page.evaluate(d => {
        const g = window.__bg;
        g.travel(d);
        const host = g.npcs.filter(n => n.type === 'event')[0];
        g.P.x = host.x + 40; g.P.y = host.y + 40;
        return [g.DI, !!host];
      }, district);
      assert.deepEqual(where, [district, true]);
      await page.waitForTimeout(120);
      await check();
    }
    await page.evaluate(() => window.__bg.travel(0));
    await page.waitForTimeout(120);
    await check();
    console.log('PASS eight district landmarks and callbacks draw without errors');

    await page.goto(game('en'));
    await enter();
    await button('line2').waitFor();
    // Lock matrix: N5 opens only when all three middle lines have carried everyone, in any order.
    const full = await store();
    for (let bits=0; bits<8; bits++) {
      await page.evaluate(([k, data, bits]) => {
        const copy = JSON.parse(JSON.stringify(data));
        const net = copy.slots[copy.cur].lines;
        net.at = 5;
        for (let i=0; i<3; i++) if (!(bits & (1 << i))) Object.assign(net.n[i], {best:0, last:1, phase:'intro'});
        Object.assign(net.n[3], {best:0, last:0, runs:0, phase:'intro'});
        net.fin = {phase:'ride', venue:1, runs:0, last:0, song:0};
        localStorage.setItem(k, JSON.stringify(copy));
      }, [key, full, bits]);
      await page.reload();
      await enter();
      if (bits === 7) await button('starter').waitFor();
      else {
        await button('line5').waitFor();
        assert.ok(await button('line5').isDisabled(), 'N5 locked for ' + bits);
        assert.ok(await button('finale').isDisabled(), 'finale locked for ' + bits);
      }
      await check();
    }
    // A damaged record falls back to safe values and the first line.
    await page.evaluate(([k, data]) => {
      const copy = JSON.parse(JSON.stringify(data));
      copy.slots[copy.cur].lines = {at:99, n:'x', shared:'yes', hand:9, fin:{phase:'ride', venue:7, runs:-3}};
      localStorage.setItem(k, JSON.stringify(copy));
    }, [key, full]);
    await page.reload();
    await enter();
    await button('postcard').waitFor();
    await click('lines');
    await button('line2').waitFor();
    const repairedNet = await lines();
    assert.equal(repairedNet.shared, false);
    assert.equal(repairedNet.hand, 0);
    assert.deepEqual(repairedNet.fin, {phase:'intro', venue:0, runs:0, last:0, song:0});
    assert.deepEqual(repairedNet.n.map(n => [n.mask, n.phase, n.runs]), [[21,'intro',0],[21,'intro',0],[21,'intro',0],[21,'intro',0]]);
    await check();
    console.log('PASS N5 stays locked for every incomplete set of middle lines and a damaged record is repaired');

    // Shared turns in Estonian at 320 px with touch, on a second player. A different line order.
    await page.setViewportSize({width:320, height:640});
    await page.goto(game('et'));
    await page.evaluate(k => {
      const data = JSON.parse(localStorage.getItem(k));
      data.cur = 1;
      data.slots[1] = {...data.slots[0], coins:42, done:{r1:1}, best:{r1:1550}};
      delete data.slots[1].night; delete data.slots[1].lines;
      localStorage.setItem(k, JSON.stringify(data));
    }, key);
    await page.reload();
    await enter();
    await button('start').waitFor();
    const host = (await store()).slots[0];
    const guestBase = protectedFields(await slot());
    await tap('turns');
    assert.equal((await lines()).shared, true);
    await tap('start');
    await button('turn-ready').waitFor();
    assert.match(await sheet.innerText(), /Planeerija/);
    assert.equal((await lines()).hand, 1);
    await layout();
    await resume();
    await button('turn-ready').waitFor();
    await tap('turn-ready');
    await tap('preset');
    await tap('plan');
    await tap('early');
    await tap('dispatch');
    await button('turn-ready').waitFor();
    assert.match(await sheet.innerText(), /Trammijuht/);
    await tap('turn-back');
    await button('dispatch').waitFor();
    assert.equal((await lines()).hand, 0);
    await tap('dispatch');
    await tap('turn-sam');
    await button('turn-ready').waitFor();
    assert.match(await sheet.innerText(), /Esineja/);
    assert.equal((await lines()).hand, 3);
    await resume();
    await button('turn-ready').waitFor();
    await tap('turn-sam');
    await button('postcard').waitFor();
    assert.equal((await slot()).night.runs, 1, 'Sam finishes the ride once');
    await tap('replay');
    await button('turn-ready').waitFor();
    await tap('turn-solo');
    assert.equal((await lines()).shared, false);
    await button('dispatch').waitFor();
    console.log('PASS shared turns hand over to planner, conductor and performer, survive reloads, and Sam or solo play can take any role');

    await tap('lines');
    await tap('turns');
    assert.equal((await lines()).shared, true);
    const team = async k => {
      await tap('line' + k);
      await tap('starter');
      await tap('turn-sam');
      await tap('dispatch');
      await tap('turn-sam');
      await button('turn-ready').waitFor();
      await layout();
      await tap('turn-sam');
      await button('postcard').waitFor();
      assert.match(await sheet.innerText(), /Kõik jõudsid kohale/);
      await layout();
      await expectLine(k, {runs:1, last:2, best:1});
      await tap('lines');
    };
    for (const k of [4,2,3]) await team(k);
    assert.match(await sheet.innerText(), /Järgmine peatus: N5/);
    await team(5);
    await layout();
    await tap('finale');
    await layout();
    await tap('lantern');
    await tap('depart');
    await button('turn-ready').waitFor();
    await tap('turn-ready');
    await layout();
    await tap('arrive');
    await button('ticket').waitFor();
    await layout();
    assert.match(await sheet.innerText(), /Esimene hommik/);
    const after = await store();
    assert.deepEqual(after.slots[0], host, 'the other player is untouched');
    const guest = after.slots[1];
    assert.deepEqual({...protectedFields(guest), night:undefined}, {...guestBase, night:undefined}, 'no coins, scores or campaign changes');
    assert.equal(after.slots[2], null);
    await check();
    console.log('PASS Estonian shared play at 320 px finishes N4, N2, N3, N5 and First Light with Sam covering roles');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
