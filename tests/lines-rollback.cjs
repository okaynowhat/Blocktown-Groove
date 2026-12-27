// The Night Line network against two earlier builds, on disposable saves and one isolated origin.
// Uses the stored 3.0.0 release and the stored 3.2 route editor build, or two extracted play.html
// files given as arguments: the 3.0.0 build first, then the route editor build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
// Both earlier builds are stored as they were in tests/fixtures/rollback (never edit them), so this runs from any clone.
// With Git history at hand each stored file is also compared with the commit it came from.
// The stored files are pinned by SHA-256, so a changed copy fails even in a clone without history.
const PINS = {
  'play-3.0.0-8f97a58.html': '69744a2c4c1a9c7d84117d9243ce33fb16a9b6a362b2c67da0bccadb96919067',
  'play-route-editor-25401b0.html': 'fd8adb338b2a87a5d3b813397a800255445ded10e91138f5655d56158b2b9a0d'
};
const stored = (name, commit) => {
  const bytes = fs.readFileSync(path.join(__dirname, 'fixtures/rollback', name)), text = bytes.toString('utf8');
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'), PINS[name], 'tests/fixtures/rollback/' + name + ' is not the stored build (SHA-256 differs)');
  let old = null;
  try { old = execFileSync('git', ['show', commit + ':play.html'], {cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore']}); } catch (e) {}
  if (old !== null) assert.equal(text, old, name + ' differs from commit ' + commit);
  return text;
};
const radio = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : stored('play-3.0.0-8f97a58.html', '8f97a587230d388afe7f66efaae91e3d42c64b8b');
const editor = process.argv[3] ? fs.readFileSync(process.argv[3], 'utf8') : stored('play-route-editor-25401b0.html', '25401b0081b455468af2f9f7d64d4b4a3a4be47a');
const current = fs.readFileSync(path.join(root, 'play.html'), 'utf8');
assert.ok(!radio.includes('function nightOpen(') && editor.includes('function routeEditor(') && !editor.includes('function lineHub('));
assert.ok(current.includes('function lineHub('));
const network = fs.readFileSync(path.join(root, 'net.js'), 'utf8');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 320, height: 590}});
    const errors = [];
    let build = current;
    page.on('pageerror', e => errors.push(e.message));
    // The game catches errors inside its frame loop and prints them, so a printed error must fail the check too.
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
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
    await open(current);
    // A finished first line with a custom route, two later lines, shared turns and a finale in progress.
    const made = await run(`
      save.coins=37;save.done.r1=1;save.items.cap=1;
      save.night=cleanNight({phase:'morning',parts:7,order:[1,2,4],runs:2,last:3,choice:3,mask:26,song:1});
      save.lines=cleanLines(null);
      save.lines.n[0]=cleanLine({phase:'morning',pick:[3],runs:2,last:2,best:1,miss:1,mask:26},lineDefs()[0]);
      save.lines.n[2]=cleanLine({phase:'plan',pick:[1],runs:1,last:1,miss:1},lineDefs()[2]);
      save.lines.at=4;save.lines.shared=true;
      persist();[save.night,save.lines]
    `);
    assert.equal(made[1].n[0].best, 1);
    for (const [name, older] of [['3.0.0', radio], ['route editor', editor]]) {
      await open(older);
      assert.deepEqual(await run('[save.lines,save.items.cap]'), [made[1], 1], name + ' keeps the network record');
      const coins = await run('save.coins+=2;save.done.w1=1;persist();save.coins');
      await open(current);
      const back = await run('[save.coins,save.done.w1,save.lines,save.night.runs,save.night.last,save.night.mask]');
      assert.deepEqual(back, [coins, 1, made[1], 2, 3, 26], name + ' and back');
      console.log('PASS 4.0.0 → ' + name + ' → 4.0.0 keeps the lines, the first line and the newer balance');
    }
    // The route editor build may replay the first line. The network record must still be intact.
    await open(editor);
    await run("save.night=cleanNight({phase:'morning',parts:7,order:[1,2,4],runs:3,last:1,choice:1,mask:21});persist();true");
    await open(current);
    assert.deepEqual(await run('[save.lines,save.night.runs,save.night.mask]'), [made[1], 3, 21]);
    await run('nightOpen();true');
    assert.match(await page.locator('#sheet').innerText(), /Volcano Valley/);
    await run("setLang('et');save.set.big=1;true");
    for (const action of ['save.lines.at=1;nightOpen()','save.lines.at=2;nightOpen()','save.lines.at=4;nightOpen()',
      "save.lines.at=4;save.lines.hand=1;nightOpen()","save.lines.hand=0;save.lines.n[2].phase='editor';nightOpen()"]) {
      const [width, content] = await run(action+';[sheet.clientWidth,sheet.scrollWidth]');
      assert.ok(width > 0 && width === content, action);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS a first line replayed on the older build, and five Estonian large-text screens at 320 px');
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1;});
