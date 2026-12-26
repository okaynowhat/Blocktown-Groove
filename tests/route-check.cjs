// Run with Playwright and CHROMIUM. Exercise the real offline build, including a second tab.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const file = path.resolve(process.argv[2] || path.join(__dirname, '../play.html'));
const key = 'blocktown-groove-v2';

// Independent oracle: these are all simple A-to-E paths in the six-link graph.
// Extra branches or cycles cannot connect A and E without one of these paths.
const paths = [1|4|16, 2|8|16, 1|32|8|16, 2|32|4|16];
const routes = mask => paths.filter(trace => (mask & trace) === trace);
const bits = n => n.toString(2).split('1').length - 1;
function checkSolver() {
  const match = fs.readFileSync(file, 'utf8').match(/^function routeSolve\([^)]*\)\s*\{[\s\S]*?^\}/m);
  assert.ok(match, 'missing routeSolve function');
  const solve = vm.runInNewContext('(' + match[0] + ')');
  for (let mask=0; mask<64; mask++) {
    // Sorted by travel time. Break ties in the number of missing links by time.
    const best = paths.reduce((a,b) => bits(b & ~mask) < bits(a & ~mask) ? b : a);
    const connected = (best & mask) === best;
    const result = solve(mask);
    assert.equal(result.ok, connected, 'connectivity of mask ' + mask);
    assert.equal(result.trace, connected ? best : 0, 'fastest trace for mask ' + mask);
    assert.equal(result.repair, best & ~mask, 'minimum repair for mask ' + mask);
    assert.equal(result.minutes, [12,15,16,17][paths.indexOf(best)], 'duration for mask ' + mask);
  }
  console.log('PASS all 64 layouts, fastest traces, durations and minimum repairs');
}

(async () => {
  checkSolver();
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const context = await browser.newContext({offline:true, hasTouch:true, viewport:{width:960,height:540}});
    const errors = [];
    context.on('page', p => p.on('pageerror', e => errors.push(String(e))));
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const url = lang => pathToFileURL(file).href + '?lang=' + lang + '&night=1';
    const sheet = page.locator('#sheet');
    const button = id => sheet.locator('button[data-night="' + id + '"]');
    const click = id => button(id).click();
    const tap = id => button(id).tap();
    const player = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).slots[0], key);
    const state = async fields => {
      const {night} = await player();
      for (const [k,v] of Object.entries(fields)) assert.equal(night[k], v, JSON.stringify(night));
      assert.equal(await page.evaluate(() => window.__bg.errN), 0);
      assert.deepEqual(errors, []);
      return night;
    };
    const load = async (lang, id) => {
      if (lang) await page.goto(url(lang));
      else await page.reload();
      await page.keyboard.press('q');
      await button(id).waitFor();
    };
    const keyboard = async (id, move='Tab') => {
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
    await load('en','start');
    for (const id of ['start','preset','plan']) await click(id);
    await state({phase:'plan',mask:21});
    await keyboard('edit');
    await state({phase:'editor',mask:21,draft:21});
    const title = await sheet.locator('h1').innerText();
    await keyboard('clear','ArrowRight');
    await state({mask:21,draft:0});
    assert.ok(await button('apply').isDisabled());
    await keyboard('link2');
    assert.equal(await button('link2').getAttribute('aria-pressed'),'true');
    assert.ok(await button('link2').evaluate(b => b === document.activeElement));
    await click('link4');
    // Hit the centre of map handle 6 in the rendered (scaled) canvas.
    const map = sheet.locator('canvas');
    const box = await map.boundingBox();
    await map.click({position:{x:348*box.width/960,y:168*box.height/340}});
    assert.ok(await button('link6').evaluate(b => b === document.activeElement));
    assert.equal(await button('link6').getAttribute('aria-pressed'),'true');
    await state({mask:21,draft:42});
    await click('revert');
    await state({mask:21,draft:10});
    await load(null,'link2');
    await state({phase:'editor',mask:21,draft:10});
    await click('redo');
    await state({mask:21,draft:42});
    await click('revert');
    assert.ok(await button('apply').isDisabled(), 'no route to E');
    await click('link5');
    await state({mask:21,draft:26});
    await click('apply');
    await button('edit').waitFor();
    await state({phase:'plan',mask:26});
    await click('edit');
    await click('clear');
    await click('discard');
    await state({phase:'plan',mask:26,draft:26});
    console.log('PASS keyboard, map focus, undo/redo across reload, alternate route and cancel');

    // Keep an unrelated change to this exact player in another tab.
    await click('edit');
    await click('restore');
    await state({phase:'editor',mask:26,draft:21});
    const other = await context.newPage();
    await other.goto(url('en'));
    const newer = await other.evaluate(k => {
      const s = JSON.parse(localStorage.getItem(k));
      s.slots[0].coins += 17;
      localStorage.setItem(k,JSON.stringify(s));
      return s.slots[0];
    },key);
    await page.bringToFront();
    if (!await button('reload').isVisible()) await click('apply');
    await button('reload').waitFor();
    assert.deepEqual(await player(), newer, 'stale editor overwrote another tab');
    await other.close();
    await Promise.all([page.waitForEvent('load'),click('reload')]);
    await page.keyboard.press('q');
    await button('apply').waitFor();
    assert.equal((await player()).coins, newer.coins);
    await state({phase:'editor',mask:26,draft:21});
    console.log('PASS stale apply rejected without overwriting another tab');

    // A malformed draft must recover the committed path, even if it is not the preset.
    const corrupt = async values => page.evaluate(([k,values]) => {
      const s = JSON.parse(localStorage.getItem(k));
      Object.assign(s.slots[0].night,values);
      localStorage.setItem(k,JSON.stringify(s));
    },[key,values]);
    await corrupt({draft:64});
    await load(null,'apply');
    await state({phase:'editor',mask:26,draft:26});
    await corrupt({mask:-1,draft:'link99'});
    await page.setViewportSize({width:320,height:640});
    await load('et','apply');
    await state({phase:'editor',mask:21,draft:21});
    assert.notEqual(await sheet.locator('h1').innerText(), title);
    assert.equal(await page.locator('html').getAttribute('lang'), 'et');
    assert.ok(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    for (let i=1; i<=6; i++) {
      const link = button('link'+i);
      const box = await link.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44, 'small link ' + i);
      assert.ok(await link.evaluate(b => b.getAttribute('aria-label') || b.textContent.trim()));
    }
    await tap('link1');
    await tap('link3');
    await state({mask:21,draft:16});
    await tap('clear');
    await tap('assist');
    const assisted = await state({phase:'editor',mask:21});
    assert.ok(routes(assisted.draft).length, 'assisted route must reach E');
    await tap('apply');
    await state({phase:'plan',mask:assisted.draft});
    assert.equal((await player()).coins, newer.coins);
    console.log('PASS invalid route recovery, 320px Estonian touch controls and assisted layout');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
