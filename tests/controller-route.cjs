// Run from disk with Playwright, using the game's own input loop and storage.
// Q enters Quick play. Every action after that uses the virtual controller.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const game = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '../play.html')));
const A = 0, B = 1, DOWN = 13;

async function session(browser, lang) {
  const page = await browser.newPage({offline:true, viewport:{width:960,height:540}});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('websocket', socket => errors.push(socket.url()));
  page.on('request', req => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  await page.addInitScript(() => {
    const pad = {index:0, mapping:'standard', axes:[0,0,0,0], buttons:[]};
    const input = window.testPad = {slot:0, key:null, queue:[]};
    Object.defineProperty(navigator, 'getGamepads', {value() {
      if (input.queue.length) Object.assign(input,input.queue.shift());
      const pads = [null,null];
      if (input.slot !== null) {
        pad.index = input.slot;
        pad.buttons = Array.from({length:17}, (_,i) => ({
          pressed:i === input.key, value:Number(i === input.key)
        }));
        pads[input.slot] = pad;
      }
      return pads;
    }});
  });
  // Wait for the game to sample both the press and the release, even at low FPS.
  async function sample(...changes) {
    await page.evaluate(changes => window.testPad.queue.push(...changes), changes);
    await page.waitForFunction(() => window.testPad.queue.length === 0);
  }
  async function press(key) {
    await sample({key}, {key:null});
  }
  const sheet = page.locator('#sheet');
  const button = id => sheet.locator('button[data-night="' + id + '"]');
  async function select(target) {
    await target.waitFor();
    assert.ok(await target.isEnabled(), 'Disabled ' + target);
    const count = await sheet.locator('button:enabled').count();
    for (let i=0; i<=count; i++) {
      if (await target.evaluate(b => b === document.activeElement)) {
        await press(A);
        return;
      }
      await press(DOWN);
    }
    assert.fail('D-pad could not reach ' + target);
  }
  async function play(...ids) {
    for (const id of ids) await select(button(id));
  }
  const player = () => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('blocktown-groove-v2'));
    return s.slots[s.cur];
  });
  const route = async () => (await player()).night;
  async function check() {
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => window.__bg.errN), 0);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    const {music,effects,calm} = (await player()).set;
    if (lang === 'et') assert.equal(calm,1);
    assert.deepEqual([music,effects], [0,0]);
  }
  await page.goto(game.href + '?night=1&lang=' + lang);
  await page.keyboard.press('q');
  await play('comfort');
  if (lang === 'et') await select(sheet.locator('button[data-option="calm"]'));
  for (const option of ['music','effects']) {
    await select(sheet.locator('button[data-option="' + option + '"]'));
  }
  await press(B);
  await select(sheet.getByRole('button',{name:lang === 'et' ? 'Ööliin' : 'The Night Line',exact:true}));
  await check();
  await play('start','preset','plan','edit','clear','link2');
  const draft = await route();
  assert.deepEqual([draft.phase,draft.mask,draft.draft],['editor',21,2]);
  assert.ok(await button('apply').isDisabled());
  const focus = await page.evaluateHandle(() => document.activeElement);
  // Swap to another pad with A already held. No changes until all keys lift.
  await sample({slot:null}, {slot:1,key:A}, {key:A}, {key:DOWN}, {key:null});
  assert.deepEqual(await route(),draft,'Controller loss changed the draft');
  assert.ok(await focus.evaluate(b => b === document.activeElement && b.isConnected),
    'Controller loss moved focus');
  await focus.dispose();
  await play('link4','link5','apply','early','dispatch','sam','ride','arrive');
  await button('replay').waitFor();
  const morning = await route();
  assert.equal(morning.mask,26,'The tram should use links 2, 4 and 5');
  assert.deepEqual([morning.phase,morning.last,morning.runs], ['morning',1,1]);
  await play('replay');
  await button('both').waitFor();
  const saved = await route();
  assert.deepEqual([saved.phase,saved.choice,saved.last,saved.runs], ['plan',0,1,1]);
  await check();
  await page.reload();
  await page.keyboard.press('q');
  await button('both').waitFor();
  assert.deepEqual(await route(),saved,'Reload changed the saved route');
  assert.equal(saved.mask,26);
  await play('edit');
  await button('clear').waitFor();
  for (let i=1;i<=6;i++) {
    assert.equal(await button('link'+i).getAttribute('aria-pressed'),String([2,4,5].includes(i)));
  }
  await check();
  await page.close();
  console.log('PASS ' + lang + ' · muted gamepad, draft reconnect, morning, replay and reload');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--mute-audio','--disable-gpu']});
  try {
    for (const lang of ['en','et']) await session(browser,lang);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
