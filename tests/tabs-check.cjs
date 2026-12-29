// Two real tabs of one browser: they share storage and get each other's storage events.
// Closes findings M4 (a tab left open overwrites or wipes a player changed elsewhere) and M5 (a second tab stops
// saving and blames full storage). BTG_PLAY may name another build by hand, to see these fail on 4.1.0.
// Nothing leaves this machine.
const L=require('./online-lab.cjs');const {assert}=L;
const KEY='blocktown-groove-v2';
(async()=>{
 const browser=await L.launch();
 const html=L.hooked(L.src('BTG_PLAY','play.html')),net=L.read('net.js');
 const mk=async init=>{
  const ctx=await browser.newContext({viewport:{width:960,height:540}});const errors=[];
  await ctx.route('**/*',r=>{const n=r.request().url().endsWith('net.js');return r.fulfill({contentType:n?'text/javascript':'text/html',body:n?net:html});});
  await ctx.addInitScript(()=>{window.WebSocket=class{constructor(){this.readyState=0;}close(){this.readyState=3;}};});
  if(init)await ctx.addInitScript(init);
  const tab=async()=>{
   const p=await ctx.newPage();p.setDefaultTimeout(8000);
   p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   const t={p,run:s=>p.evaluate(s=>window.runGame(s),s)};
   t.open=async()=>{await p.goto('http://localhost/play.html?lang=en');await p.waitForFunction(()=>typeof window.runGame==='function');};
   t.enter=i=>t.run('menuT=0;pickProfile('+i+');if(state==="creator")cDone();if(state==="deck")closePage();true');
   t.stopped=()=>p.locator('[data-night=reload]').waitFor();
   t.text=()=>p.locator('#sheet').innerText();
   await t.open();return t;
  };
  const slots=async t=>JSON.parse(await t.p.evaluate(k=>localStorage.getItem(k),KEY)).slots;
  return {ctx,tab,slots,errors,done:async()=>{assert.deepEqual(errors,[]);await ctx.close();}};
 };
 const failed=[];
 const part=async(name,fn)=>{try{await fn();console.log('PASS '+name);}catch(e){failed.push(name);console.log('FAIL '+name+'\n  '+String(e&&e.message||e).split('\n').slice(0,6).join('\n  '));}};

 await part('the older tab is stopped at once when the same dancer is opened in a second tab, and the new tab saves',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);
  const b=await c.tab();await b.enter(0);
  await a.stopped();
  assert.match(await a.text(),/Playing in another tab/);assert.doesNotMatch(await a.text(),/full or blocked/);
  assert.equal(await b.run('[state,routeConflict].join()'),'play,false');
  assert.equal(await b.run('save.coins=41;persist()'),true);
  assert.equal(await a.run('save.coins=5;persist()'),false);assert.equal((await c.slots(b))[0].coins,41);
  // Reloading the first tab takes the dancer back, with the progress of the second.
  await Promise.all([a.p.waitForEvent('load'),a.p.locator('[data-night=reload]').click()]);
  await a.p.waitForFunction(()=>typeof window.runGame==='function');await a.enter(0);
  assert.equal(await a.run('save.coins'),41);await b.stopped();assert.equal(await a.run('save.coins=42;persist()'),true);
  await c.done();
 });
 await part('without storage events a stale tab still cannot write over newer progress (M4)',async()=>{
  // The browser delivers no storage event here, as for a page kept in the back and forward cache.
  const c=await mk(()=>{const real=window.addEventListener;window.addEventListener=function(t){if(t!=='storage')return real.apply(this,arguments);};});
  const a=await c.tab();await a.enter(0);await a.run('save.coins=10;persist()');
  const b=await c.tab();await b.enter(0);await b.run('save.coins=300;save.items.cap=1;save.done.r1=1;persist()');
  await a.run('save.coins=11;persist()');
  const s=(await c.slots(a))[0];assert.equal(s.coins,300);assert.equal(s.items.cap,1);
  await a.stopped();assert.match(await a.text(),/Another tab changed this player/);
  await c.done();
 });
 await part('a tab left on the player screen opens what the other tab saved, not its own old copy (M4)',async()=>{
  const c=await mk(()=>{const real=window.addEventListener;window.addEventListener=function(t){if(t!=='storage')return real.apply(this,arguments);};});
  const a=await c.tab();await a.enter(0);await a.run('pauseAct(9);true');
  const b=await c.tab();await b.enter(0);await b.run('save.coins=77;persist()');
  await a.enter(0);
  assert.equal(await a.run('save.coins'),77);assert.equal((await c.slots(a))[0].coins,77);
  await c.done();
 });
 await part('a player made in one tab is not wiped by a new player started in the same place in another',async()=>{
  const c=await mk(),a=await c.tab(),b=await c.tab();
  await a.run('state="profiles";menuT=0;pickProfile(1);true');
  await b.enter(1);await b.run('save.coins=9;persist()');
  await a.run('cDone();true');await a.stopped();assert.equal((await c.slots(a))[1].coins,9);
  await c.done();
 });
 await part('a deleted player stays deleted: the tab that had it open says so and keeps nothing',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);await a.run('save.coins=9;persist()');
  const b=await c.tab();await b.run('state="profiles";askDel(0);eraseProfile(0);true');
  await a.stopped();assert.match(await a.text(),/deleted in another tab/);
  await a.run('persist()');assert.equal((await c.slots(a))[0],null);assert.equal(await a.run('lockerRead().length'),0);
  await c.done();
 });
 await part('two tabs with different players both keep saving, buried coins included',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);
  const b=await c.tab();await b.enter(1);
  await a.run('save.coins=21;store.chest={w:[1,2,3,4],c:20};persist()');
  // A browser needs a few ms to pass storage from tab to tab. People take longer than that to switch.
  await b.p.waitForTimeout(300);assert.equal(await b.run('save.coins=8;persist()'),true);
  await a.p.waitForTimeout(300);assert.equal(await a.run('save.coins=22;persist()'),true);
  assert.deepEqual((await c.slots(a)).map(s=>s&&s.coins),[22,8,null]);
  assert.equal(await a.p.evaluate(k=>JSON.parse(localStorage.getItem(k)).chest.c,KEY),20,'the other tab did not wipe the chest');
  assert.deepEqual([await a.run('routeConflict'),await b.run('routeConflict')],[false,false]);
  await c.done();
 });
 await part('an echo of this tab’s own earlier save is written over, not taken for somebody else',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);await a.run('save.coins=1;persist()');
  const old=await a.p.evaluate(k=>localStorage.getItem(k),KEY);await a.run('save.coins=2;persist()');
  await a.p.evaluate(([k,v])=>localStorage.setItem(k,v),[KEY,old]);
  assert.equal(await a.run('save.coins=3;persist()'),true);assert.equal((await c.slots(a))[0].coins,3);await c.done();
 });
 await part('after The Night Line was opened a second tab gets the true reason, never "storage is full" (M5)',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);await a.run('nightOpen();true');
  const b=await c.tab();await b.enter(0);await b.run('nightOpen();save.coins=6;persist()');
  await a.stopped();await a.run('persist()');
  assert.equal(await a.run('saveFail'),0);assert.doesNotMatch(await a.text(),/full or blocked/);
  assert.equal(await b.run('persist()'),true);await c.done();
 });
 await part('storage cleared in the middle of a game is written again, also after The Night Line (L08)',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);await a.run('nightOpen();save.coins=33;persist()');
  await a.p.evaluate(()=>localStorage.clear());
  assert.equal(await a.run('persist()'),true);assert.equal((await c.slots(a))[0].coins,33);await c.done();
 });
 await part('unsaved gains of a stopped tab go to the locker, and a stop without any adds nothing',async()=>{
  const c=await mk(),a=await c.tab();await a.enter(0);await a.run('save.coins=10;persist()');
  await a.run('save.coins=500;true');
  const b=await c.tab();await b.enter(0);await a.stopped();
  assert.match(await a.text(),/in Sam’s Locker/);
  await a.p.waitForTimeout(2000);
  assert.deepEqual(await b.run('lockerRead().filter(function(e){return e.k===1;}).map(function(e){return e.s.coins;})'),[500]);
  // Defaults that the game fills in while it draws are not progress, whatever order they come in.
  assert.equal(await b.run('(function(){var p=clone(save),q=clone(save),r;delete p.town;delete p.fun;delete p.best;q.town=cleanTown(null);q.fun={};r=clone(q);r.town.wins=1;return gains(p)===gains(q)&&gains(q)!==gains(r);})()'),true);
  const d=await c.tab();await d.enter(0);await b.stopped();assert.doesNotMatch(await b.text(),/in Sam’s Locker/);
  await c.done();
 });
 await part('what the game fills in by itself while drawing is never called unsaved progress',async()=>{
  // The first tab saves before it has drawn a frame, so the second tab meets a save without those fields.
  const c=await mk(),a=await c.tab();await a.run('menuT=0;pickProfile(0);cDone();save.coins=10;persist();true');
  assert.equal((await c.slots(a))[0].node,undefined,'the save must still lack the node, or this checks nothing');
  const b=await c.tab();await b.enter(0);await b.p.waitForFunction(()=>window.runGame('!!save.node'));
  const d=await c.tab();await d.enter(0);await b.stopped();assert.doesNotMatch(await b.text(),/in Sam’s Locker/);
  await c.done();
 });
 await browser.close();
 if(failed.length){console.log('TABS FAIL: '+failed.length);process.exit(1);}
})().catch(e=>{console.error(e);process.exit(1);});
