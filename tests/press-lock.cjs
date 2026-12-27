// The after-song press lock: a press meant for the last arrow must not answer the page that
// opens when a song or battle ends. Real keyboard, mouse, touch and a simulated controller.
// No clock overrides: a song is only moved close to its end and then ends by itself.
// Like the other checks, only the temporary test copy exposes internal state. Nothing leaves this machine.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const file = path.resolve(process.argv[2] || path.join(__dirname, '../play.html'));
const src = fs.readFileSync(file, 'utf8'), at = src.lastIndexOf('})();');
const html = src.slice(0, at) + 'window.runGame=function(s){return eval(s);};\n' + src.slice(at);
const netJs = fs.readFileSync(path.join(__dirname, '../net.js'), 'utf8');
const LOCK = 600, CAP = 2000;

async function session(browser, opts) {
  const context = await browser.newContext(Object.assign({ viewport: { width: 980, height: 660 }, }, opts || {}));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('websocket', s => errors.push(s.url()));
  page.on('request', r => { if (!/^http:\/\/localhost\//.test(r.url())) errors.push(r.url()); });
  await page.route('**/*', r => {
    const net = r.request().url().endsWith('net.js');
    return r.fulfill({ contentType: net ? 'text/javascript' : 'text/html', body: net ? netJs : html });
  });
  await page.addInitScript(() => {
    // A controller that is only present once a test switches it on.
    window.testPad = { on: false, down: {} };
    const pad = { index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
    Object.defineProperty(navigator, 'getGamepads', { value() {
      if (!window.testPad.on) return [];
      pad.buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: !!window.testPad.down[i], value: window.testPad.down[i] ? 1 : 0 }));
      return [pad];
    } });
    // Every real input is noted together with what the game showed at that moment.
    window.inputLog = [];
    const note = e => {
      const s = document.getElementById('sheet'), h = s && s.querySelector('h1'), t = e.changedTouches ? e.changedTouches[0] : e;
      window.inputLog.push({ type: e.type, wait: !!(s && s.hasAttribute('data-wait')), title: h ? h.textContent : '',
        x: t.clientX, y: t.clientY, tag: e.target && e.target.tagName });
    };
    ['keydown', 'mousedown', 'touchstart'].forEach(type => document.addEventListener(type, note, true));
    // When the lock was first seen and when it went away, in page time.
    window.lockSeen = 0; window.lockGone = 0;
    const watch = () => {
      const s = document.getElementById('sheet');
      if (s) {
        if (s.hasAttribute('data-wait') && s.offsetParent !== null) { if (!window.lockSeen) window.lockSeen = Date.now(); window.lockGone = 0; }
        else if (window.lockSeen && !window.lockGone) window.lockGone = Date.now();
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  const run = code => page.evaluate(c => window.runGame(c), code);
  const until = code => page.waitForFunction(c => window.runGame(c), code);
  const button = name => page.locator('#sheet').getByRole('button', { name, exact: true });
  const click = name => button(name).click({ timeout: 8000 });
  const view = () => run('({state:state,title:(sheet.querySelector("h1")||{}).textContent||"",wait:sheet.hasAttribute("data-wait"),dance:!!battle,errN:errN})');
  const reset = () => run('window.inputLog=[];window.lockSeen=0;window.lockGone=0;true');
  const unlocked = () => page.waitForFunction(() => window.lockGone > 0, null, { timeout: 6000 });
  const frames = n => run('new Promise(function(done){var k=' + n + ';(function f(){if(k--<=0)done(true);else requestAnimationFrame(f);})();})');
  const pad = async (key, hold) => {
    await run('window.testPad.down[' + key + ']=true;true'); await frames(3);
    if (!hold) { await run('window.testPad.down[' + key + ']=false;true'); await frames(3); }
  };
  await page.goto('http://localhost/play.html?lang=en');
  await page.keyboard.press('q');
  await click('Explore first');
  return { context, page, errors, run, until, button, click, view, reset, unlocked, frames, pad };
}

// Start Radio song number n in Tap mode and move it to `left` seconds before its natural end.
async function radioSong(s, n, left) {
  await s.click('Play · ' + n + ' / 3');
  await s.until('state==="battle"&&!!battle');
  await s.reset();
  await s.run('battle.resumeAt=0;battle.t0=clock()-battle.end+' + left + ';true');
}
const sleep = (page, ms) => page.waitForTimeout(ms);
// A Radio page with no song played yet, in Tap mode.
async function fresh(s) {
  await s.run('save.radio=null;radio();true');
  await s.click('Tap');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    // ---- Keyboard and mouse -------------------------------------------------------------
    let s = await session(browser);
    await s.page.keyboard.press('m');
    await s.click('Blocktown Radio');
    await s.click('Tap');
    const radioTitle = (await s.view()).title;
    assert.ok(radioTitle.length > 0);

    // 1. Space every 100 ms through the end of the song, as a child tapping on the beat does.
    await radioSong(s, 1, 0.7);
    const coach1 = s.button('Coach 1');
    let stop = 0;
    for (let i = 0; i < 80; i++) {
      await s.page.keyboard.press('Space');
      if (!stop && await coach1.isVisible()) stop = Date.now() + 300;
      if (stop && Date.now() >= stop) break;
      await sleep(s.page, 100);
    }
    assert.ok(stop, 'the results page never stayed up while pressing (without the lock the presses run on into the next page)');
    let log = await s.run('window.inputLog');
    let late = log.filter(e => e.type === 'keydown' && e.title === radioTitle);
    assert.ok(late.length >= 1, 'no press landed on the results page, the check proved nothing');
    assert.ok(late.every(e => e.wait), 'a press landed after the lock had ended: the machine stalled, run again');
    await sleep(s.page, 1000);
    let v = await s.view();
    assert.deepEqual([v.state, v.title, v.dance, v.wait], ['deck', radioTitle, false, false], 'the results page must still show 1 s later');
    assert.ok(await coach1.isVisible());
    let held = await s.run('[window.lockSeen,window.lockGone]');
    assert.ok(held[1] - held[0] >= LOCK - 60 && held[1] - held[0] < LOCK + 600, 'lock lasted ' + (held[1] - held[0]) + ' ms');
    console.log('PASS keyboard: ' + late.length + ' late Space presses after a Radio song changed nothing, results page still up 1 s later, lock lasted ' + (held[1] - held[0]) + ' ms');

    // 2. The lock does not outlast itself: the next press works at once.
    await s.page.keyboard.press('Space');
    await s.page.waitForFunction(t => document.querySelector('#sheet h1').textContent !== t, radioTitle);
    console.log('PASS after the lock one Space press opens the first button (' + (await s.view()).title + ')');
    await s.run('radio();true');

    // 3. One deliberate late press of each kind inside the lock: accept, back, pause and a mouse click.
    await radioSong(s, 2, 0.5);
    await s.page.waitForFunction(() => window.lockSeen > 0);
    await s.page.keyboard.press('Enter');
    await s.page.keyboard.press('Escape');
    await s.page.keyboard.press('x');
    await s.page.keyboard.press('p');
    const box = await s.button('Coach 1').boundingBox();
    await s.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    v = await s.view();
    log = await s.run('window.inputLog');
    late = log.filter(e => e.title === radioTitle);
    assert.ok(late.length >= 5 && late.every(e => e.wait), 'the deliberate presses did not all land inside the lock: the machine stalled, run again');
    assert.deepEqual([v.state, v.title], ['deck', radioTitle], 'accept, back, pause or a click got through the lock');
    await s.unlocked();
    await sleep(s.page, 300);
    v = await s.view();
    assert.deepEqual([v.state, v.title, v.wait], ['deck', radioTitle, false]);
    console.log('PASS deliberate late Enter, Escape, X, P and a mouse click on the first button did nothing');
    // Arrow keys were never locked and the page is usable straight after.
    await s.page.keyboard.press('ArrowDown');
    assert.equal(await s.run('document.activeElement.tagName'), 'BUTTON');
    await s.click('Coach 2');
    await s.page.waitForFunction(t => document.querySelector('#sheet h1').textContent !== t, radioTitle);
    await s.run('radio();true');
    console.log('PASS after the lock the arrow keys move focus and a mouse click works');

    // 4. A key held across the end keeps the lock until it is released.
    await radioSong(s, 3, 0.5);
    await s.page.keyboard.down('Space');
    await s.page.waitForFunction(() => window.lockSeen > 0);
    await sleep(s.page, LOCK + 400);
    v = await s.view();
    assert.deepEqual([v.state, v.title, v.wait], ['deck', radioTitle, true], 'a held key must keep the lock');
    await s.page.keyboard.up('Space');
    await s.unlocked();
    held = await s.run('[window.lockSeen,window.lockGone]');
    assert.ok(held[1] - held[0] >= LOCK + 300 && held[1] - held[0] < CAP, 'lock with a held key lasted ' + (held[1] - held[0]) + ' ms');
    v = await s.view();
    assert.deepEqual([v.state, v.title], ['deck', radioTitle]);
    console.log('PASS a held Space keeps the lock until release (' + (held[1] - held[0]) + ' ms), then nothing is pressed by the release');

    // 5. A key that never comes up cannot lock the page for good.
    await s.click('Retry last song'); await s.click('Retry');
    await radioSong(s, 3, 0.5);
    await s.page.keyboard.down('Space');
    await s.unlocked();
    held = await s.run('[window.lockSeen,window.lockGone]');
    assert.ok(held[1] - held[0] >= CAP - 60 && held[1] - held[0] < CAP + 700, 'capped lock lasted ' + (held[1] - held[0]) + ' ms');
    v = await s.view();
    assert.deepEqual([v.state, v.title], ['deck', radioTitle]);
    await s.page.keyboard.up('Space');
    console.log('PASS a key that stays down ends the lock after ' + (held[1] - held[0]) + ' ms, never longer than the limit');

    // 6. Controller: a lost story battle, then Cross and Circle inside the lock.
    await s.run('closePage();window.testPad.on=true;true');
    await s.frames(3);
    await s.run("startBattle(npcOf('boss'));battle.resumeAt=0;battle.notes.forEach(function(n){n.hit=2;});battle.meter=0;battle.t0=clock()-battle.end+0.3;true");
    await s.until('!!(battle&&battle.over&&clock()-battle.overT>0.9)');
    await s.reset();
    await s.pad(0);
    v = await s.view();
    const lostTitle = v.title;
    assert.deepEqual([v.state, v.wait, v.dance], ['deck', true, false], 'the lost battle page must open locked');
    await s.pad(0); await s.pad(1); await s.pad(9);
    v = await s.view();
    assert.deepEqual([v.state, v.title, v.wait], ['deck', lostTitle, true], 'Cross, Circle or Options got through the lock (or the machine stalled, run again)');
    await s.unlocked();
    await sleep(s.page, 200);
    v = await s.view();
    assert.deepEqual([v.state, v.title], ['deck', lostTitle]);
    await s.pad(0);
    await s.until('state==="battle"');
    console.log('PASS controller: Cross, Circle and Options inside the lock did nothing on the lost battle page, Cross afterwards starts Retry');
    await s.run('battle=null;state="play";window.testPad.on=false;true');
    v = await s.view();
    assert.equal(v.errN, 0);
    assert.deepEqual(s.errors, []);
    await s.context.close();

    // ---- Touch ---------------------------------------------------------------------------
    s = await session(browser, { hasTouch: true });
    await s.page.keyboard.press('m');
    await s.click('Blocktown Radio');
    await s.click('Tap');
    // 7. Tapping on the beat where the first button is about to appear.
    await radioSong(s, 1, 0.7);
    const size = s.page.viewportSize();
    stop = 0;
    let spot = { x: size.width / 2, y: size.height / 2 };
    for (let i = 0; i < 80; i++) {
      await s.page.touchscreen.tap(spot.x, spot.y);
      if (!stop && await s.button('Coach 1').isVisible()) {
        const b = await s.button('Coach 1').boundingBox();
        spot = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        stop = Date.now() + 300;
        continue;
      }
      if (stop && Date.now() >= stop) break;
      await sleep(s.page, 100);
    }
    assert.ok(stop, 'the results page never stayed up while pressing (without the lock the presses run on into the next page)');
    log = await s.run('window.inputLog');
    late = log.filter(e => e.type === 'touchstart' && e.title === radioTitle);
    assert.ok(late.length >= 1, 'no tap landed on the results page, the check proved nothing');
    assert.ok(late.every(e => e.wait), 'a tap landed after the lock had ended: the machine stalled, run again');
    assert.ok(late.some(e => Math.abs(e.x - spot.x) < 2 && Math.abs(e.y - spot.y) < 2), 'no tap landed on the first button');
    await sleep(s.page, 1000);
    v = await s.view();
    assert.deepEqual([v.state, v.title, v.wait], ['deck', radioTitle, false], 'the results page must still show 1 s after the taps');
    console.log('PASS touch: ' + late.length + ' late taps (on the first button) after a Radio song changed nothing');
    await s.button('Coach 1').tap();
    await s.page.waitForFunction(t => document.querySelector('#sheet h1').textContent !== t, radioTitle);
    console.log('PASS touch: after the lock a tap on the first button works');
    v = await s.view();
    assert.equal(v.errN, 0);
    assert.deepEqual(s.errors, []);
    await s.context.close();

    // ---- Phone layout: the dance pads under the picture ------------------------------------
    // 8. A finger is on a dance pad when the song ends and lifts just after. The pads are removed
    //    with the finger still on them, so its release is never seen by the page. That finger must
    //    not hold the lock: it ends on time and the first tap on the results page works.
    s = await session(browser, { hasTouch: true, viewport: { width: 390, height: 800 } });
    const cdp = await s.context.newCDPSession(s.page);
    const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await s.run('town();true');
    await s.click('Blocktown Radio');
    await s.click('Lanes');
    const phoneTitle = (await s.view()).title;
    await radioSong(s, 1, 1.0);
    await s.page.waitForSelector('#dock button');
    const padBox = await s.page.locator('#dock button').first().boundingBox();
    await sleep(s.page, 500);
    await finger('touchStart', padBox.x + padBox.width / 2, padBox.y + padBox.height / 2);
    await s.until('state==="deck"&&lockT>0');
    assert.equal(await s.run('ptrDown>=lockT'), false, 'a finger that was down before the page opened must not count as held');
    await sleep(s.page, 60);
    await finger('touchEnd');
    await s.unlocked();
    held = await s.run('[window.lockSeen,window.lockGone]');
    assert.ok(held[1] - held[0] >= LOCK - 60 && held[1] - held[0] < LOCK + 600, 'lock after a finger on a dance pad lasted ' + (held[1] - held[0]) + ' ms');
    v = await s.view();
    assert.deepEqual([v.state, v.title, v.wait], ['deck', phoneTitle, false], 'the release of the pad finger must not choose anything');
    const first = await s.button('Coach 1').boundingBox();
    await finger('touchStart', first.x + first.width / 2, first.y + first.height / 2);
    await sleep(s.page, 80);
    await finger('touchEnd');
    await s.page.waitForFunction(t => document.querySelector('#sheet h1').textContent !== t, phoneTitle);
    console.log('PASS phone layout: a finger on a dance pad across the song end does not hold the lock (' + (held[1] - held[0]) + ' ms), the first tap afterwards works');
    v = await s.view();
    assert.equal(v.errN, 0);
    assert.deepEqual(s.errors, []);
    await s.context.close();

    // ---- Lost releases and late arrows -----------------------------------------------------
    s = await session(browser);
    await s.page.keyboard.press('m');
    await s.click('Blocktown Radio');
    await s.click('Tap');
    // 9. A key that is not accept, back or pause went down and its release never came (Caps Lock on
    //    some machines), and a secondary mouse button went down and its release went to a menu.
    //    Neither may stretch the lock to its limit.
    await radioSong(s, 1, 0.5);
    await s.page.evaluate(() => {
      const e = new KeyboardEvent('keydown', { bubbles: true });
      Object.defineProperty(e, 'keyCode', { value: 20 });
      document.dispatchEvent(e);
      document.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }));
    });
    await s.unlocked();
    held = await s.run('[window.lockSeen,window.lockGone]');
    assert.ok(held[1] - held[0] >= LOCK - 60 && held[1] - held[0] < LOCK + 600, 'lock with a lost key release and a right mouse button lasted ' + (held[1] - held[0]) + ' ms');
    console.log('PASS a key and a right mouse button whose release is never seen do not stretch the lock (' + (held[1] - held[0]) + ' ms)');
    // 9b. An accept key that went down long before the song ended and never came up is forgotten too.
    await fresh(s);
    await radioSong(s, 1, 20);
    await s.page.evaluate(() => {
      const e = new KeyboardEvent('keydown', { bubbles: true });
      Object.defineProperty(e, 'keyCode', { value: 13 });
      Object.defineProperty(e, 'repeat', { value: true });
      document.dispatchEvent(e);
    });
    assert.equal(await s.run('state'), 'battle');
    await sleep(s.page, 3100);
    await s.run('battle.resumeAt=0;battle.t0=clock()-battle.end+0.3;true');
    await s.unlocked();
    held = await s.run('[window.lockSeen,window.lockGone]');
    assert.ok(held[1] - held[0] >= LOCK - 60 && held[1] - held[0] < LOCK + 600, 'lock with a key that went down more than 3 s earlier lasted ' + (held[1] - held[0]) + ' ms');
    console.log('PASS an Enter key that went down more than 3 s before the page opened is forgotten (' + (held[1] - held[0]) + ' ms)');

    // 10. Late arrow presses (the dance keys in Lanes mode) do not move the focus, so the first
    //     deliberate Enter still presses the first button.
    await fresh(s);
    await radioSong(s, 1, 0.5);
    await s.page.waitForFunction(() => window.lockSeen > 0);
    await s.page.keyboard.press('ArrowDown');
    await s.page.keyboard.press('ArrowDown');
    await s.page.keyboard.press('ArrowUp');
    await s.page.keyboard.press('ArrowUp');
    await s.page.keyboard.press('ArrowUp');
    v = await s.view();
    log = await s.run('window.inputLog');
    late = log.filter(e => e.type === 'keydown' && e.title === radioTitle);
    assert.ok(late.length >= 5 && late.every(e => e.wait), 'the late arrows did not all land inside the lock: the machine stalled, run again');
    assert.equal(await s.run('document.activeElement===sheet'), true, 'a late arrow moved the focus to "' + await s.run('document.activeElement.textContent') + '"');
    await s.unlocked();
    await s.page.keyboard.press('Enter');
    await s.page.waitForFunction(t => document.querySelector('#sheet h1').textContent !== t, radioTitle);
    v = await s.view();
    assert.equal(v.state, 'deck', 'Enter after late arrows must open the first button (Coach 1), not start a song');
    assert.equal(v.dance, false);
    console.log('PASS five late arrow presses do not move the focus, Enter afterwards opens the first button (' + v.title + ')');
    // The same with the D-pad of a controller.
    await fresh(s);
    await s.run('window.testPad.on=true;true');
    await radioSong(s, 1, 0.5);
    await s.page.waitForFunction(() => window.lockSeen > 0);
    await s.pad(13); await s.pad(13);
    assert.equal(await s.run('document.activeElement===sheet&&sheet.hasAttribute("data-wait")'), true, 'a late D-pad press moved the focus (or the machine stalled, run again)');
    await s.unlocked();
    await s.pad(13);
    assert.equal(await s.run('document.activeElement.tagName'), 'BUTTON', 'the D-pad must move the focus once the lock is over');
    console.log('PASS controller: two late D-pad presses do not move the focus, the D-pad works after the lock');
    v = await s.view();
    assert.equal(v.errN, 0);
    assert.deepEqual(s.errors, []);
    await s.context.close();
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
