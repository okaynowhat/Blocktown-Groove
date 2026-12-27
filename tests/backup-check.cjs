// An unreadable save is set aside once: reloading must not fill the three backup places
// with identical copies. Different unreadable saves are each kept, newest three only.
// Seeds its own storage in a fresh browser profile. Nothing leaves this machine.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const file = path.resolve(process.argv[2] || path.join(__dirname, '../play.html'));
const html = fs.readFileSync(file, 'utf8');
const netJs = fs.readFileSync(path.join(__dirname, '../net.js'), 'utf8');
const KEY = 'blocktown-groove-v2';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('websocket', s => errors.push(s.url()));
    page.on('request', r => { if (!/^http:\/\/localhost\//.test(r.url())) errors.push(r.url()); });
    await page.route('**/*', r => {
      const net = r.request().url().endsWith('net.js');
      return r.fulfill({ contentType: net ? 'text/javascript' : 'text/html', body: net ? netJs : html });
    });
    const backups = () => page.evaluate(key => {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.indexOf(key + '-backup-') === 0) out.push([k, localStorage.getItem(k)]);
      }
      return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    }, KEY);
    const seed = raw => page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [KEY, raw]);
    const reload = async () => { await page.reload(); await page.locator('canvas').first().waitFor(); await page.waitForTimeout(150); };

    await page.goto('http://localhost/play.html?lang=en');
    await seed('{"slots":[broken one');
    for (let i = 0; i < 3; i++) await reload();
    let list = await backups();
    assert.equal(list.length, 1, 'three reloads of one unreadable save must leave one backup, found ' + list.length);
    assert.equal(list[0][1], '{"slots":[broken one');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), '{"slots":[broken one', 'the unreadable save itself must not be overwritten by a reload');
    console.log('PASS one unreadable save, three reloads: one backup copy, the save itself untouched');

    for (const raw of ['{"slots":[broken two', '{"slots":[broken three']) { await seed(raw); await reload(); await reload(); }
    list = await backups();
    assert.deepEqual(list.map(e => e[1]), ['{"slots":[broken one', '{"slots":[broken two', '{"slots":[broken three']);
    await seed('{"slots":[broken four'); await reload(); await reload();
    list = await backups();
    assert.deepEqual(list.map(e => e[1]), ['{"slots":[broken two', '{"slots":[broken three', '{"slots":[broken four'], 'the newest three different saves are kept');
    console.log('PASS different unreadable saves are each kept once, the oldest leaves when there are more than three');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
