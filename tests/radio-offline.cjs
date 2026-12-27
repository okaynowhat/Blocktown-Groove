// Play an extracted review build from disk, with no hooks, fixtures or clock overrides.
// Run separately from check.sh because all three charts run in real time.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const file = path.resolve(process.argv[2] || path.join(__dirname, '../play.html'));
  await fs.access(file);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({ viewport: { width: 980, height: 660 }, offline: true, acceptDownloads: true });
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(String(e)));
    // The game catches errors inside its frame loop and prints them, so a printed error must fail the check too.
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('websocket', socket => external.push(socket.url()));
    page.on('request', request => {
      if (/^https?:/.test(request.url())) external.push(request.url());
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const click = name => button(name).click({ timeout: 5000 });
    const openRadio = async () => {
      await page.keyboard.press('m');
      await click('Blocktown Radio');
    };

    await page.goto(pathToFileURL(file).href + '?lang=en');
    await page.keyboard.press('q');
    await click('Explore first');
    await openRadio();
    await click('Tap');
    for (let song = 1; song <= 3; song++) {
      await click('Play · ' + song + ' / 3');
      const done = button('Coach ' + song);
      // Exercise keyboard input. This measures completion and persistence, not player skill.
      const deadline = Date.now() + 45000;
      while (!(await done.isVisible()) && Date.now() < deadline) {
        await page.keyboard.press('Space');
        await page.waitForTimeout(140);
      }
      await done.waitFor({ timeout: 3000 });
      const row = page.locator('.radioRow').nth(song - 1);
      const result = await row.innerText();
      assert.match(result, /Tap · Hits [1-9][0-9]* \/ [0-9]+/);
      if (song === 1) {
        await page.reload();
        await page.keyboard.press('q');
        await openRadio();
        await done.waitFor({ timeout: 3000 });
        assert.equal(await row.innerText(), result);
      }
    }
    const [download] = await Promise.all([
      page.waitForEvent('download'), click('Save programme · PNG')
    ]);
    const png = await fs.readFile(await download.path());
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    console.log('PASS three offline songs, keyboard, first result after reload, PNG and no external requests');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
