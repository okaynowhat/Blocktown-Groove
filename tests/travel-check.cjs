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
    // The game catches errors inside its frame loop and prints them, so a printed error must fail the check too.
    p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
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
    // A set card travels separately from a dancer. Both catalogues must resolve every ID.
    await p.keyboard.press('m');
    await click('Blocktown Radio');await click('Set card');
    const card=await download(p.getByText('Save set card',{exact:true}));
    assert.deepEqual(card,{format:'btg-set-1',ids:['r1','s1','f1']});
    const badCards=[{...card,format:'btg-set-2'},{...card,ids:['r1','missing','s1']},{...card,ids:['r1']},
      {...card,other:true},{...card,pad:'x'.repeat(1024)}];
    const locked={...card,ids:['r1','boss','s1']};
    const pickCard=async value=>{
      const [input]=await Promise.all([p.waitForEvent('filechooser'),click('Open set card')]);
      await input.setFiles(file(value));
    };
    const rejectCards=async()=>{
      for(const value of badCards){
        await pickCard(value);
        await p.getByText('Cannot read this set card.',{exact:true}).waitFor();
      }
      await pickCard(locked);
      const replace=p.getByRole('button',{name:'Replace set'});
      await replace.waitFor();assert.equal(await replace.isDisabled(),true);
    };
    await rejectCards();
    await p.goto('http://localhost/vr/dist/index.html?lang=en');
    await p.locator('details.travel > summary').click();await p.locator('#set-card summary').click();
    // Load the 40 IDs compared by editions-check in a temporary WebXR preview.
    const rivals=await fs.readFile(path.join(__dirname,'../vr/src/game/rivals.ts'),'utf8');
    const catalog=new Map(Array.from(rivals.matchAll(/\bid:\s*'(\w+)',\s*kind:\s*'(?:rival|boss)',\s*name:\s*'([^']+)'/g),m=>[m[1],m[2]]));
    const allIds=[...catalog.keys()];
    assert.equal(allIds.length,40);
    for(let i=0;i<allIds.length;i+=3){
      const ids=[allIds[i],allIds[(i+1)%40],allIds[(i+2)%40]];
      await pickCard({...card,ids});
      await p.locator('#set-card p[aria-live] button').waitFor();
      const names=await p.locator('#set-card p[aria-live]').innerText();
      for(const id of ids)assert.ok(names.includes(catalog.get(id)),id);
    }
    await rejectCards();await pickCard(card);
    await click('Replace set');
    await p.locator('#set-card select').first().selectOption('f1');
    const returned=await download(p.getByText('Save set card',{exact:true}));
    assert.deepEqual(returned,{format:'btg-set-1',ids:['f1','s1','f1']});
    await p.goto('http://localhost/play.html?lang=en');await p.keyboard.press('q');
    await p.waitForFunction(()=>window.__bg.state==='play');
    await p.keyboard.press('m');await click('Blocktown Radio');await click('Set card');
    await pickCard(returned);
    assert.deepEqual(await p.evaluate(()=>window.__bg.save.radio.ids),card.ids);
    await click('Replace set');
    assert.deepEqual(await p.evaluate(()=>window.__bg.save.radio.ids),returned.ids);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>window.__bg.state==='play');
    console.log('PASS Radio card file pickers in both directions, locked songs, malformed cards and explicit replacement');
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
    const pickVR = async upload => {
      const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-act=import]')]);
      await chooser.setFiles(upload);
    };
    // Finish the older read last. A slow file must never replace a newer preview.
    await p.evaluate(() => {
      const read = File.prototype.text;
      File.prototype.text = async function () {
        if (this.name === 'slow.json') await new Promise(resolve => { window.finishRead = resolve; });
        const text = await read.call(this);
        if (this.name === 'slow.json') setTimeout(() => { window.oldReadDone = true; }, 0);
        return text;
      };
    });
    await pickVR({...file({...trip,coins:87}),name:'slow.json'});
    await p.waitForFunction(()=>!!window.finishRead);
    await pickVR(file({...trip,online:true,settings:{online:true},sk:'secret',best:{r1:999}}));
    await p.locator('#preview button').filter({hasText:'21 coins'}).waitFor();
    await p.evaluate(()=>window.finishRead());
    await p.waitForFunction(()=>window.oldReadDone);
    assert.match(await p.locator('#preview').innerText(),/21 coins/);
    console.log('PASS slow WebXR import cannot replace the newest selection');
    await p.click('#preview button');
    await p.reload();
    const slots=await save('vr-v1');
    const i=slots.findIndex(s=>s && s.coins===21);
    assert.ok(i>=0 && slots[i].done.r1 && slots[i].items.cap && slots[i].settings.online===false && !slots[i].sk && !slots[i].best.r1);
    await p.click('[data-slot-act=choose][data-slot="'+i+'"]');
    await p.locator('summary').first().click();
    const back=await download(p.locator('[data-act=export]'));
    assert.equal(back.coins,21); assert.equal(back.look.hairc,7);
    // Deterministic mutations of the same travel file in both production importers.
    const malformed = ['{', 'null', '[]', ' '.repeat(65537)];
    for (const key of ['format','ni','coins','blocks','d','look','done','items','courses']) {
      malformed.push(JSON.stringify({...back,[key]:undefined}));
    }
    for (const key of ['ni','coins','blocks','d', 'skin','hair','hairc','shirt','pants']) {
      for (const bad of [null, false, '0', -1, 0.5, 1e15, [], {}]) {
        const mutation = key in back.look ? {look:{...back.look,[key]:bad}} : {[key]:bad};
        malformed.push(JSON.stringify({...back,...mutation}));
      }
    }
    for (const change of [{format:'btg-trip-2'}, {items:['cap','cap']}, {done:['r1','r1']},
        {done:['unknown']}, {items:['unknown']}, {courses:[0]}, {courses:[0,0,0,0,0,128]}]) {
      malformed.push(JSON.stringify({...back,...change}));
    }
    const rejectTrips = async (vr) => {
      const storage = () => p.evaluate(key => localStorage.getItem('blocktown-groove-'+key),vr?'vr-v1':'v2');
      const original = await storage();
      const error = p.getByText('Cannot read this travel file.',{exact:true});
      const add = p.locator(vr?'#preview button':'#sheet button').filter({hasText:vr?/Add .* to slot/:/Import copy/});
      for (const [index, raw] of malformed.entries()) {
        const upload = {name:'invalid-'+index+'.json',mimeType:'application/json',buffer:Buffer.from(raw)};
        if (vr) await pickVR(upload);
        else await p.locator('#sheet input').setInputFiles(upload);
        await error.waitFor({timeout:3000}).catch(() => {throw Error('Accepted or unreported malformed copy '+index+' in '+(vr?'VR':'2D'));});
        assert.equal(await add.count(),0);
        assert.equal(await storage(),original);
      }
      console.log('PASS',vr?'WebXR':'2D',malformed.length,'malformed files rejected with unchanged storage');
    };
    // Allow the previous profile selection to finish saving before taking the baseline.
    await p.waitForFunction(slot=>JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).cur===slot,i);
    await rejectTrips(true);
    await p.goto('http://localhost/play.html?lang=en');
    await p.keyboard.press('q');
    await p.waitForFunction(()=>window.__bg.state==='play');
    await p.keyboard.press('m');
    await click('Move progress');

    await rejectTrips(false);
    await p.locator('#sheet input').setInputFiles(file({...back,online:true,sk:'secret',best:{r1:999}}));
    // A second tab takes the previewed destination before confirmation.
    const other=await p.context().newPage();
    await other.route('**/*', r=>r.fulfill({contentType:'text/html',body:'Offline test'}));
    await other.goto('http://localhost/other');
    const changed=await other.evaluate(()=>{
      const key='blocktown-groove-v2', data=JSON.parse(localStorage.getItem(key));
      // Only another player: a change to the one in use would stop this tab at once (tabs-check.cjs).
      data.slots[1]={...data.slots[0],coins:73};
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
