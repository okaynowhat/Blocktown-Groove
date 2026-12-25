// Build vr/dist first. Serve only this checkout and exercise both real file pickers.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']});
  try {
    const context = await browser.newContext();
    const p = await context.newPage();
    const errors = [];
    p.on('pageerror', err => errors.push(err.message));
    p.setDefaultTimeout(60000);
    await p.route('**/*', r => {
      const url = new URL(r.request().url());
      if (url.hostname !== 'localhost') return r.abort();
      return r.fulfill({ path: path.join(__dirname, '..', url.pathname) });
    });
    const click = name => p.getByRole('button', {name, exact:true}).click();
    const download = async button => {
      const [file] = await Promise.all([p.waitForEvent('download'), button.click()]);
      return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
    };
    const file = value => ({name:'copy.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(value))});
    const save = key => p.evaluate(key => JSON.parse(localStorage.getItem('blocktown-groove-'+key)).slots, key);
    await p.goto('http://localhost/play.html?lang=en');
    await p.keyboard.press('q');
    await click('Explore first');
    await p.evaluate(() => {
      const s=window.__bg.save;
      s.look.hairc=7; s.done.r1=1; s.items.cap=1; s.coins=21; s.sk='fixture-identity'; s.best={r1:999};
    });
    await p.keyboard.press('m');
    await click('Move progress');
    const trip = await download(p.getByText('Export travel file'));
    assert.equal(trip.coins,21);
    for(const key of ['sk','online','best','tapBest']) assert.ok(!(key in trip));
    await p.goto('http://localhost/vr/dist/index.html?lang=en');
    await p.locator('summary').first().click();
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-act=import]')]);
    await chooser.setFiles(file({...trip,online:true,sk:'secret'}));
    await p.click('#preview button');
    await p.reload();
    const slots=await save('vr-v1');
    const i=slots.findIndex(s=>s && s.coins===21);
    assert.ok(i>=0 && slots[i].done.r1 && slots[i].items.cap && !slots[i].online && !slots[i].sk);
    await p.click('[data-slot-act=choose][data-slot="'+i+'"]');
    await p.locator('summary').first().click();
    const back=await download(p.locator('[data-act=export]'));
    assert.equal(back.coins,21); assert.equal(back.look.hairc,7);
    await p.goto('http://localhost/play.html?lang=en');
    await p.keyboard.press('q');
    await p.waitForFunction(()=>window.__bg.state==='play');
    await p.keyboard.press('m');
    await click('Move progress');

    await p.locator('#sheet input').setInputFiles(file({...back,items:['unknown']}));
    await p.getByText('Cannot read this travel file.').waitFor();
    await p.locator('#sheet input').setInputFiles(file({...back,online:true,sk:'secret',best:{r1:999}}));
    // A second tab takes the previewed destination before confirmation.
    const other=await p.context().newPage();
    await other.route('**/*', r=>r.fulfill({contentType:'text/html',body:'Offline test'}));
    await other.goto('http://localhost/other');
    const changed=await other.evaluate(()=>{
      const key='blocktown-groove-v2', data=JSON.parse(localStorage.getItem(key));
      data.slots[1]={...data.slots[0],coins:73};
      data.slots[0].coins=91;
      localStorage.setItem(key,JSON.stringify(data));
      return data.slots;
    });
    await click('Import copy');
    await p.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
    assert.deepEqual(await save('v2'),changed);
    await other.close();
    const choose = value => p.locator('#sheet input').setInputFiles(file(value));
    for (const invalid of [{...back,done:['r1','r1']},{...back,coins:-1},{...back,look:{...back.look,hairc:99}},
        {...back,courses:[128,0,0,0,0,0]},{...back,padding:'x'.repeat(65536)}]) {
      await choose(invalid);
      await p.getByText('Cannot read this travel file.').waitFor();
      assert.deepEqual(await save('v2'),changed);
    }
    await choose(back);
    await p.getByText(/New offline player in slot 3/).waitFor();
    await p.evaluate(()=>{window.originalWrite=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full')};});
    await click('Import copy');
    await p.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
    await p.evaluate(()=>{Storage.prototype.setItem=window.originalWrite});
    assert.deepEqual(await save('v2'),changed);
    await choose({...back,online:true,sk:'secret',best:{r1:999}});
    await click('Import copy');
    const copies=await save('v2'), copy=copies[2];
    assert.ok(copy && copy.done.r1 && copy.items.cap && !copy.online && !copy.sk && !copy.best?.r1);
    assert.deepEqual(copies.slice(0,2),changed.slice(0,2));
    assert.equal(copy.coins,21); assert.equal(copy.look.hairc,7);
    console.log('PASS stale destination, two live tabs, full storage, invalid fields, oversized file and retry in last slot');
    assert.deepEqual(errors,[]);
    console.log('PASS 2D → VR → 2D file transfer, preview, offline copy, invalid item and existing slot protection');
  } finally { await browser.close(); }
})();
