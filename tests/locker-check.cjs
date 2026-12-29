// Sam's Locker: when copies are made, what they never hold, and every way back. Real clicks and keys on the pages.
// Nothing leaves this machine.
const L=require('./online-lab.cjs');const {assert}=L;
const KEY='blocktown-groove-v2',SK='ab'.repeat(32);
(async()=>{
 const browser=await L.launch();const failed=[];
 const part=async(name,fn)=>{const x=await L.player(browser,{stubWs:true});try{await x.open();await fn(x,s=>x.p.locator('[data-lock='+s+']'));await x.check();console.log('PASS '+name);}
  catch(e){failed.push(name);console.log('FAIL '+name+'\n  '+String(e&&e.message||e).split('\n').slice(0,8).join('\n  '));}await x.close();};
 const raw=(x,k)=>x.p.evaluate(k=>localStorage.getItem(k),KEY+(k||''));
 const list=x=>x.run('lockerRead().map(function(e){return [e.k,e.s.coins];})');
 // Move the clock of the page by whole days.
 const days=(x,n)=>x.run('window.realNow=window.realNow||Date.now;Date.now=function(){return window.realNow()+'+n+'*864e5;};true');
 // The copy of the day is made a moment after the player is opened.
 const again=async x=>{await x.run('pauseAct(9);true');await x.enter(0);await x.p.waitForTimeout(1700);};

 await part('one copy a day, newest three, and a smaller save never replaces a bigger one of the same day',async x=>{
  await x.enter(0);assert.deepEqual(await list(x),[],'a dancer with nothing yet needs no copy');
  await x.run('save.coins=10;save.items.cap=1;persist()');await again(x);assert.deepEqual(await list(x),[[0,10]]);
  await x.run('save.coins=12;persist()');await again(x);assert.deepEqual(await list(x),[[0,12]],'same day: replaced');
  await x.run('save.items={};save.coins=1;persist()');await again(x);assert.deepEqual(await list(x),[[0,1],[0,12]],'less than before: both stay');
  await x.run('save.items.cap=1;true');
  for(let d=1;d<4;d++){await days(x,d);await x.run('save.coins='+(100+d)+';persist()');await again(x);}
  assert.deepEqual(await list(x),[[0,103],[0,102],[0,101]]);
 });
 await part('copies hold no key and nothing else of online play, and a travel file has no trace of the dancer number',async x=>{
  await x.enter(0);await x.run('save.sk="'+SK+'";save.oc=1;save.online=true;save.pubd=["btg1:s:r1"];save.rl=["wss://relay.primal.net"];save.kc=[["b12345","'+SK+'"]];save.coins=5;lockerKeep(save,3)');
  const t=await raw(x,'-locker');assert.ok(t.length>50);assert.ok(t.indexOf(SK)<0);
  const s=JSON.parse(t).c[0].s;for(const k of ['sk','online','oc','pubd','rl','rlx','kc'])assert.equal(s[k],undefined,k);
  assert.equal(await x.run('JSON.stringify(portable(save)).indexOf(save.cid)'),-1);
 });
 await part('an unreadable save: the locker opens from the player screen by keyboard and the dancer comes back',async x=>{
  await x.enter(0);await x.run('save.coins=64;save.items.cap=1;save.done.r1=1;persist();lockerKeep(save,3)');
  await x.p.evaluate(k=>localStorage.setItem(k,'{"slots":[broken'),KEY);await x.open();
  await x.eq('[store.slots[0],saveNote]',[null,'saveBackup']);
  await x.p.keyboard.press('Enter');await x.p.waitForTimeout(350);await x.p.keyboard.press('ArrowDown');await x.p.keyboard.press('Enter');
  await x.p.getByRole('heading',{name:'Sam’s Locker'}).waitFor();
  await x.p.locator('[data-lock=back]').first().click();await x.p.locator('[data-lock=free]').click();
  await x.eq('[state,psel,store.slots[0].coins,store.slots[0].items.cap,saveNote]',['profiles',0,64,1,'']);
  assert.equal(JSON.parse(await raw(x)).slots[0].coins,64);
  await x.enter(0);await x.eq('[state,save.coins,save.done.r1]',['play',64,1]);
  assert.equal(await x.run('asideKeys().length'),1,'the broken text is still kept aside');
 });
 await part('a swap asks first with the safe answer chosen, keeps today’s dancer and the online identity',async(x,at)=>{
  await x.enter(0);await x.run('save.coins=20;save.items.cap=1;lockerKeep(save,3);save.coins=900;save.sk="'+SK+'";save.oc=1;persist();town()');
  await x.p.getByRole('button',{name:'Sam’s Locker'}).click();await at('back').first().click();await at('ask').click();
  assert.equal(await x.p.locator('#sheet button').nth(0).innerText(),'Leave it as it is');
  await x.run('press("action");true');await x.eq('save.coins',900,'the action button on the question changes nothing');
  await at('back').first().click();await at('ask').click();await at('swap').click();
  await x.eq('[state,store.slots[0].coins,store.slots[0].sk,store.slots[0].oc]',['profiles',20,SK,1]);
  assert.deepEqual(await x.run('lockerRead().filter(function(e){return e.k===2;}).map(function(e){return e.s.coins;})'),[900],'the replaced dancer can come back');
  // And back again.
  await x.run('var e=lockerRead().filter(function(e){return e.k===2;})[0];lockerBack(e,0,true)');await x.eq('store.slots[0].coins',900);
 });
 await part('a copy in an empty place is a dancer of its own, and a full house offers no place',async(x,at)=>{
  await x.enter(0);await x.run('save.coins=20;save.sk="'+SK+'";lockerKeep(save,3);persist();locker()');
  await at('back').first().click();await at('free').click();await x.enter(1);
  await x.eq('[store.slots[0].coins,save.coins,save.sk===undefined,save.online,store.slots[0].cid!==save.cid]',[20,20,true,false,true]);
  await x.run('pauseAct(9);true');await x.enter(2);await x.run('locker();true');await at('back').first().click();
  assert.equal(await at('free').count(),0);
 });
 await part('deleting a dancer removes its copies and its key from saves put aside, and leaves the others',async x=>{
  await x.enter(0);await x.run('save.coins=5;save.sk="'+SK+'";persist();lockerKeep(save,3);pauseAct(9);true');
  await x.enter(1);await x.run('save.coins=7;persist();lockerKeep(save,3);pauseAct(9);true');
  await x.p.evaluate(([k,sk])=>localStorage.setItem(k+'-backup-1','{"slots":[{"sk":"'+sk+'",broken'),[KEY,SK]);
  await x.run('eraseProfile(0);true');
  assert.deepEqual(await list(x),[[3,7]]);
  const all=await x.p.evaluate(()=>Object.keys(localStorage).map(k=>localStorage.getItem(k)).join('\n'));
  assert.ok(all.indexOf(SK)<0,'the key is nowhere in storage');assert.ok(all.indexOf('broken')>0,'the rest of the put aside save stays');
 });
 await part('a full store: the game is saved first and the copies give way, a blocked store loses no copy',async x=>{
  await x.enter(0);await x.run('save.coins=5;lockerKeep(save,3);window.big=new Array(400000).join("x");true');
  // Fill storage to the brim, then grow the player.
  const left=await x.p.evaluate(()=>{let n=0,s='y'.repeat(100000);try{for(;;n++)localStorage.setItem('fill'+n,s);}catch(e){}for(const z of [2000,100,10]){s='y'.repeat(z);try{for(let i=0;;i++)localStorage.setItem('f'+z+i,s);}catch(e){}}return n;});assert.ok(left>5);
  await x.run('save.coins=6;for(var i=0;i<15;i++)save.stat["pad"+i]=123456789;true');
  assert.equal(await x.run('persist()'),true);assert.equal(JSON.parse(await raw(x)).slots[0].coins,6);
  await x.p.evaluate(()=>{Object.keys(localStorage).filter(k=>/^f(ill)?\d+$/.test(k)).forEach(k=>localStorage.removeItem(k));});
  await x.run('lockerKeep(save,3)');const before=await raw(x,'-locker');assert.ok(before);
  await x.p.evaluate(k=>{window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(a,b){if(a===k)throw new Error('full');return window.realSet.call(this,a,b);};},KEY);
  assert.equal(await x.run('persist()'),false);assert.equal(await raw(x,'-locker'),before);
  await x.p.evaluate(()=>{Storage.prototype.setItem=window.realSet;});
 });
 await part('a damaged locker is ignored, one from a newer build is left alone, a save from a newer build gets no copies',async x=>{
  await x.enter(0);await x.run('save.coins=5;persist()');
  for(const bad of ['{broken','[]','{"v":1,"c":[1,{"t":"x"},{"t":5,"id":"abcdef","s":{"look":7,"coins":"many"}}]}']){
   await x.p.evaluate(([k,b])=>localStorage.setItem(k+'-locker',b),[KEY,bad]);await x.run('locker();true');await x.check();}
  await x.run('closePage();lockerKeep(save,3)');assert.equal((await list(x))[0][1],5);
  await x.p.evaluate(k=>localStorage.setItem(k+'-locker','{"v":2,"c":"new"}'),KEY);
  assert.equal(await x.run('lockerKeep(save,3)'),false);await x.run("pauseAct(9);eraseProfile(0);true");assert.equal(await raw(x,"-locker"),'{"v":2,"c":"new"}');
 });
 await part('Estonian, large type and a 320 px phone: nothing runs off the page',async x=>{
  await x.enter(0);await x.run('save.coins=5;save.set.big=1;lockerKeep(save,3);lockerKeep(save,2);lockerKeep(save,1);setLang("et");true');
  await x.p.setViewportSize({width:320,height:640});
  for(const page of ['locker()','lockerAsk(lockerRead()[0])','tabWhy="open";tabKept=true;routeWarning()','routeConflict=false;tabWhy="moved";routeWarning()']){
   await x.run(page+';true');assert.ok(await x.p.evaluate(()=>{const d=document.getElementById('deck');return d.scrollWidth<=d.clientWidth;}),page);}
  await x.run('routeConflict=false;closePage();true');
 });
 await browser.close();
 if(failed.length){console.log('LOCKER FAIL: '+failed.length);process.exit(1);}
})().catch(e=>{console.error(e);process.exit(1);});
