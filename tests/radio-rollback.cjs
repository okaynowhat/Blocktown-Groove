// Exercise both directions with disposable saves on one isolated local origin.
// Run from a clone with PR #10 available, or supply an extracted v2 play.html.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const previous = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') :
  execFileSync('git', ['show', '8da24a9aaae09d367b44bbe45a705e7950c64e68:play.html'], {cwd: root, encoding: 'utf8'});
const current = fs.readFileSync(path.join(root, 'play.html'), 'utf8');
assert.ok(!previous.includes('function radioStarter(') && current.includes('function radioStarter('));
const network = fs.readFileSync(path.join(root, 'net.js'), 'utf8');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 320, height: 590}});
    const errors = [];
    let build = previous;
    page.on('pageerror', e => errors.push(e.message));
    page.on('websocket', () => errors.push('Unexpected WebSocket'));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') {
        errors.push('Unexpected external request');
        return route.abort();
      }
      if (url.pathname === '/net.js') return route.fulfill({contentType:'text/javascript',body:network});
      const index = build.lastIndexOf('})();');
      assert.ok(index > 0);
      // Only the test page can seed the disposable profile or trigger a save.
      const hook = 'window.reviewRun=function(s){return eval(s);};\n';
      return route.fulfill({contentType:'text/html',body:build.slice(0,index)+hook+build.slice(index)});
    });
    const run = text => page.evaluate(s => window.reviewRun(s), text);
    const open = async source => {
      build = source;
      await page.goto('http://localhost/play.html?lang=en');
      await page.keyboard.press('q');
      await page.waitForFunction(() => window.reviewRun('!!save'));
      await run('closePage();true');
    };
    await open(previous);
    assert.ok(await run('save.coins=37;save.done.r1=1;save.items.cap=1;persist()'));
    await open(current);
    assert.deepEqual(await run('[save.coins,save.items.cap,!!save.radio]'),[37,1,false]);
    for (const count of [1,3]) {
      const show = await run(`
        save.air=1023;save.radio=radioStarter();save.radio.venue=2;
        save.radio.cues[1]=2;save.radio.hosts[1]=4;
        save.radio.turns=[{hits:11,mode:2},{hits:13,mode:1},{hits:10,mode:2}].slice(0,${count});
        persist();save.radio
      `);
      await open(previous);
      assert.deepEqual(await run('[save.radio,save.air,save.items.cap]'),[show,1023,1]);
      const coins = await run('save.coins+=2;persist();save.coins');
      await open(current);
      assert.deepEqual(await run('[save.coins,save.radio,save.air,save.items.cap,!!save.online]'),[coins,show,1023,1,false]);
      console.log('PASS v2 → Radio → v2 → Radio with',count,'saved turns, 10 replies, ferry, guest and updated balance');
    }
    await run("setLang('et');save.set.big=1;save.radio.turns=[];true");
    for (const action of ['radio()','lightDesk(0)','radioBoard()','radioCards()','directShow()','studioJobs()','radioHandoff(1)']) {
      const [width, content] = await run(action+';[sheet.clientWidth,sheet.scrollWidth]');
      assert.ok(width > 0 && width === content, action);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS seven Estonian large-text screens at 320 px');
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1;});
