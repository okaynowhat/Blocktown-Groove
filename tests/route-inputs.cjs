// Standalone matrix: node tests/route-inputs.cjs [path/to/preview.html]
// Use independent offline profiles and only the selected input device in each playthrough.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const routes = {
  mouse: {links:[2,4], mask:26, minutes:15},
  keyboard: {links:[1,6,4], mask:57, minutes:16},
  touch: {links:[2,6,3], mask:54, minutes:17},
};

async function run(browser, url, lang, input) {
  const et = lang === 'et', touch = input === 'touch';
  const page = await browser.newPage({
    locale:et ? 'et-EE' : 'en-US', offline:true, hasTouch:touch,
    viewport:touch ? {width:320,height:640} : {width:960,height:540},
  });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  // The game catches errors inside its frame loop and prints them, so a printed error must fail the check too.
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('websocket', socket => errors.push(socket.url()));
  page.on('request', request => {
    if (request.url() !== url && !request.url().startsWith('data:')) errors.push(request.url());
  });
  const sheet = page.locator('#sheet');
  const button = id => sheet.locator('button[data-night="' + id + '"]');
  async function press(target) {
    await target.waitFor();
    assert.ok(await target.isEnabled(), 'disabled ' + target);
    if (touch) return target.tap();
    if (input === 'mouse') return target.click();
    // Never call focus() or click() in keyboard mode.
    const count = await sheet.locator('button:enabled').count();
    for (let i=0; i<=count; i++) {
      if (await target.evaluate(b => b === document.activeElement)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    assert.fail('Tab could not reach ' + target);
  }
  async function play(...ids) {
    for (const id of ids) await press(button(id));
  }
  async function check() {
    assert.deepEqual(errors, []);
    const data = await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('blocktown-night-preview-v1'));
      const {set,night} = save.slots[save.cur];
      return {night, music:set.music, effects:set.effects, errors:window.__bg.errN,
        campaign:localStorage.getItem('blocktown-groove-v2')};
    });
    assert.equal(data.campaign,null);
    assert.deepEqual([data.music,data.effects,data.errors],[0,0,0]);
    return data.night;
  }

  // Open the file as downloaded, using browser locale without title shortcuts or query flags.
  await page.goto(url);
  const title = et ? 'Ööliin' : 'The Night Line';
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  assert.equal(await sheet.locator('h1').innerText(),title);
  await play('comfort');
  for (const setting of ['music','effects']) {
    await press(sheet.locator('button[data-option="' + setting + '"]'));
  }
  await press(sheet.getByRole('button',{name:/^‹/}));
  await press(sheet.getByRole('button',{name:title,exact:true}));
  await check();

  await play('workshop');
  const {links,mask,minutes} = routes[input];
  assert.ok(await button('apply').isDisabled());
  const draft = await check();
  assert.equal(draft.draft,16);
  await play(...links.map(i => 'link' + i));
  assert.equal((await check()).draft,mask);
  await play('apply',et ? 'late' : 'early');
  const time = (et ? '22:' : '18:') + minutes;
  assert.ok((await sheet.locator('.routeStrip').innerText()).includes(time));
  await play('dispatch','sam','ride');
  assert.ok((await sheet.innerText()).includes(minutes + ' min'));
  await play('arrive');
  await button('postcard').waitFor();
  assert.equal(await sheet.locator('h1').innerText(),et ? 'Järgmisel hommikul' : 'The next morning');
  assert.ok((await sheet.innerText()).includes(time));
  const result = await check();
  assert.deepEqual([result.phase,result.mask,result.last,result.runs],['morning',mask,et ? 2 : 1,1]);
  await page.close();
  console.log('PASS ' + lang + ' · muted ' + input + ' · standalone launch to ' + time + ' arrival and morning');
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'blocktown-inputs-'));
  let browser;
  try {
    const file = process.argv[2] ? path.resolve(process.argv[2]) : path.join(dir,'preview.html');
    if (!process.argv[2]) execFileSync(process.execPath,[path.join(__dirname,'../scripts/night-preview.mjs'),file]);
    browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
    for (const input of Object.keys(routes)) {
      for (const lang of ['en','et']) {
        try { await run(browser,pathToFileURL(file).href,lang,input); }
        catch (err) { throw new Error(lang + ' / ' + input + ' playthrough failed',{cause:err}); }
      }
    }
  } finally {
    if (browser) await browser.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
