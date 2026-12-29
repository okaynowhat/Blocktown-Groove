// Real-time, offline smoke test. Scripted inputs cannot assess unaided discovery.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const game = pathToFileURL(resolve(process.argv[2] || join(__dirname, '../play.html'))).href;
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function firstVisit(touch) {
  const language = touch ? 'et' : 'en';
  const profile = await mkdtemp(join(tmpdir(), 'btg-visit-'));
  const errors = [];
  let context;
  const launch = async () => {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM || undefined,
      viewport: touch ? portrait : landscape, hasTouch: touch, offline: true,
    });
    context.setDefaultTimeout(8000);
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    // The game catches errors inside its frame loop and prints them, so a printed error must fail the check too.
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('websocket', () => errors.push('WebSocket attempted'));
    page.on('request', req => { if (/^https?:/.test(req.url())) errors.push('External request attempted'); });
    await page.goto(game + '?lang=' + language);
    return page;
  };
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = target => touch ? target.tap() : target.click();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-v2')).slots[0]);
  let page;
  try {
    page = await launch();
    const start = Date.now();
    await press(button(touch ? 'Kiirmäng' : 'Quick play'));
    await press(button(touch ? 'Näita teed' : 'Show the way'));
    const tap = button(touch ? 'Puuduta rütmis' : 'Tap the beat');
    await button('GO').waitFor();
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(1000);
      if (await tap.isVisible()) break;
      await press(button('GO'));
      if (await tap.isVisible()) break;
    }
    await tap.waitFor();
    const elapsed = (Date.now() - start) / 1000;
    assert.ok(elapsed < 90);
    // Rotate a touch device during the dance and let the next frame lay out the controls.
    if (touch) {
      const portraitButton = await tap.elementHandle();
      await page.setViewportSize(landscape);
      // The dock replaces its controls on the first frame after rotation.
      await page.waitForFunction(button => !button.isConnected, portraitButton);
      await tap.waitFor({state: 'visible'});
    }
    const deadline = Date.now() + 45000;
    await tap.scrollIntoViewIfNeeded();
    const box = await tap.boundingBox();
    assert.ok(box);
    // Repeated locator clicks can wait for a button that disappears at the last beat.
    const input = touch ? page.touchscreen.tap.bind(page.touchscreen) : page.mouse.click.bind(page.mouse);
    while (await tap.isVisible() && Date.now() < deadline) {
      await input(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(140);
    }
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('blocktown-groove-v2')).slots[0].done.r1);
    const win = await saved();
    // The day decides the quests: a first win can also finish one (15 coins each) or the weekly one (60).
    const coins = 20 + 15 * win.q.list.filter(q => q.d).length + (win.q.w.d ? 60 : 0);
    assert.ok(win.items.cap && win.coins === coins && win.tapBest.r1 > 0 && !win.best?.r1 && !win.online);
    await context.close();
    page = await launch();
    await press(button(touch ? /^Jätka · / : /^Continue · /));
    await button('GO').waitFor();
    const back = await saved();
    assert.ok(back.done.r1 && back.items.cap && back.coins === coins && back.tapBest.r1 === win.tapBest.r1);
    assert.deepEqual(errors, []);
    console.log('PASS', language, touch ? 'touch and rotation' : 'pointer', elapsed, 's to Sam, Tap win, browser restart, cap and', coins, 'coins');
  } finally {
    await context?.close();
    await rm(profile, {recursive: true, force: true});
  }
}

(async () => {
  await firstVisit(false);
  await firstVisit(true);
})().catch(err => { console.error(err); process.exitCode = 1; });
