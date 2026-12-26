// The Night Line network with a virtual controller only, after Q enters Quick play.
// Covers shared turns, a controller swap during a handoff, and one later line.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const game = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '../play.html')));
const A = 0, DOWN = 13;

async function session(browser, lang) {
  const page = await browser.newPage({offline:true, viewport:{width:960,height:540}});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('websocket', socket => errors.push(socket.url()));
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()); });
  await page.addInitScript(() => {
    const pad = {index:0, mapping:'standard', axes:[0,0,0,0], buttons:[]};
    const input = window.testPad = {slot:0, key:null, queue:[]};
    Object.defineProperty(navigator, 'getGamepads', {value() {
      if (input.queue.length) Object.assign(input,input.queue.shift());
      const pads = [null,null];
      if (input.slot !== null) {
        pad.index = input.slot;
        pad.buttons = Array.from({length:17}, (_,i) => ({pressed:i === input.key, value:Number(i === input.key)}));
        pads[input.slot] = pad;
      }
      return pads;
    }});
  });
  async function sample(...changes) {
    await page.evaluate(changes => window.testPad.queue.push(...changes), changes);
    await page.waitForFunction(() => window.testPad.queue.length === 0);
  }
  const press = key => sample({key}, {key:null});
  const sheet = page.locator('#sheet');
  const button = id => sheet.locator('button[data-night="' + id + '"]');
  async function select(target) {
    await target.waitFor();
    assert.ok(await target.isEnabled(), 'Disabled ' + target);
    const count = await sheet.locator('button:enabled').count();
    for (let i=0; i<=count; i++) {
      if (await target.evaluate(b => b === document.activeElement)) { await press(A); return; }
      await press(DOWN);
    }
    assert.fail('D-pad could not reach ' + target);
  }
  async function play(...ids) { for (const id of ids) await select(button(id)); }
  const player = () => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('blocktown-groove-v2'));
    return s.slots[s.cur];
  });
  async function check() {
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => window.__bg.errN), 0);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
  }
  await page.goto(game.href + '?night=1&lang=' + lang);
  await page.keyboard.press('q');
  await play('turns','start');
  await button('turn-ready').waitFor();
  const waiting = await player();
  assert.deepEqual([waiting.lines.shared, waiting.lines.hand, waiting.night.phase], [true, 1, 'build']);
  // The next player picks up a second pad with A already held. Nothing happens until it is released.
  await sample({slot:null}, {slot:1,key:A}, {key:A}, {key:DOWN}, {key:null});
  assert.deepEqual(await player(), waiting, 'A held button accepted the turn');
  await button('turn-ready').waitFor();
  await play('turn-ready','preset','plan','early','dispatch');
  await button('turn-sam').waitFor();
  assert.equal((await player()).lines.hand, 2);
  await play('turn-ready','sam');
  await button('turn-ready').waitFor();
  assert.equal((await player()).lines.hand, 3);
  await play('turn-ready','ride','arrive');
  await button('postcard').waitFor();
  const first = await player();
  assert.deepEqual([first.night.phase, first.night.runs, first.night.last, first.lines.hand], ['morning', 1, 1, 0]);
  await check();
  await play('lines','line4','starter');
  await button('turn-ready').waitFor();
  await play('turn-ready','pick1-3','dispatch','turn-ready','sam','turn-ready','arrive');
  await button('postcard').waitFor();
  const cargo = (await player()).lines;
  assert.deepEqual([cargo.at, cargo.n[2].phase, cargo.n[2].runs, cargo.n[2].last, cargo.n[2].best], [4, 'morning', 1, 2, 1]);
  await check();
  await page.reload();
  await page.keyboard.press('q');
  await button('postcard').waitFor();
  assert.deepEqual((await player()).lines, cargo, 'Reload changed the network');
  await check();
  await page.close();
  console.log('PASS ' + lang + ' · gamepad shared turns, held button on a swapped pad ignored, N1 and N4 finished and reloaded');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--mute-audio','--disable-gpu']});
  try {
    for (const lang of ['en','et']) await session(browser,lang);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
