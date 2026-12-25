// Run with Playwright and a Chromium install. No public network access or real saves.
// Like the mixed-room test, only the temporary test copy exposes internal state.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const src=read('play.html'), at=src.lastIndexOf('})();');
const html=src.slice(0,at)+'window.runGame=function(s){return eval(s);};\n'+src.slice(at);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu']});
 try{
 const p=await browser.newPage({viewport:{width:960,height:540},hasTouch:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.route('**/*',r=>r.fulfill({contentType:r.request().url().endsWith('net.js')?'text/javascript':'text/html',body:r.request().url().endsWith('net.js')?read('net.js'):html}));
 await p.addInitScript(()=>{window.WebSocket=class{constructor(){this.readyState=0;}close(){this.readyState=3;}};});
 const run=s=>p.evaluate(s=>window.runGame(s),s);
 const eq=async(s,v)=>assert.deepEqual(await run(s),v,s);
 const settle=()=>p.waitForTimeout(140);
 const open=async()=>{await p.goto('http://localhost/play.html?lang=en');await settle()};
 const check=async()=>{await settle();await eq('errN',0);assert.deepEqual(errors,[])};
 const slot=i=>'menuT=0;pickProfile('+i+');if(state==="creator")cDone();closePage();true';
 const click=name=>p.locator('#sheet').getByRole('button',{name,exact:true}).click();
 const first=()=>p.locator('#sheet .primary').first().click();
 await open();await p.keyboard.press('q');
 await p.getByText('The Last Ferry',{exact:true}).waitFor();await click('Explore first');
 await eq('var trip=portable(save);trip.done=["r1"];trip.coins=20;var copy=readTrip(JSON.stringify(trip));[copy.items.cap,copy.coins]',[1,20]);
 await run('storyPage(9);true');
 await eq('sheet.querySelector("h1").textContent','The Last Ferry · 1');
 await first();await eq('save.pin.key','r1');
 await run("P.target=null;delete save.pin;TData().plan={venue:1,guest:0,step:0};loadShow();true");
 await eq('[DI,!!TData().plan]',[0,false]);
 await eq('cleanTown({wins:1,plan:{guest:0,step:1}}).plan.venue',0);
 for(let i=0;i<10;i++){
   await run("closePage();travel("+i+");storyPage(DI);true");
   await eq('sheet.textContent.indexOf(ferryChapters()[DI].arrival)>=0',true);
   await eq('nextStop(D)',await run('D.rids[0]'));
   await run("D.rids.forEach(function(id){save.done[id]=1;});storyPage(DI);true");
   await eq('nextStop(D)','event');
   await eq('sheet.textContent.indexOf(ferryChapters()[DI].turn)>=0',true);
   await run("save.items[D.eventItem]=1;storyPage(DI);true");
   await eq('nextStop(D)',await run('D.bossId'));
   // Feed successful note judgements to the real victory and award path.
   await run("closePage();startBattle(npcOf('boss'));battle.notes.forEach(function(n){n.hit=1;});battle.meter=1;battle.t0=clock()-battle.end-1;updateBattle();endBattle();menuT=0;press('action');true");
   await eq('[state,ferryMask(),sheet.textContent.indexOf(ferryChapters()[DI].promise)>=0]',['deck',(1<<(i+1))-1,true]);
   await run("closePage();true");
   for(let j=0;j<=i;j++){
     await run('travel('+j+');true');
     await eq(i===9?'!!objective().none':'objective().txt.indexOf(tr(DIST['+(i+1)+'].nameK))>=0',true);
   }
   await run('storyPage(DI);true');if(i<9){await first();await eq('DI',i+1);}
 }
 console.log('PASS 10 chapter handoffs, boss awards, returning districts, locked and legacy bookings');
 await p.reload();await run(slot(0));await eq('ferryMask()',1023);
 await run('storyPage(9);true');await click('Build the finale');
 for(const width of [320,375,390,540,960]){
   await p.setViewportSize({width,height:640});
   const counts=await p.locator('#sheet .cell').evaluateAll(cells=>{
     const rows={};for(const c of cells)rows[c.offsetTop]=(rows[c.offsetTop]||0)+1;
     return Object.values(rows);
   });
   assert.deepEqual(counts,[5,5,5,5,5]);
 }
 await click('Moonbeam');await click('Invite a rival');await eq('TData().layout===ferryMotif(9)',true);
 await click('Ten-crown encore');
 // Advance each local route via the game's own pathfinder and walk physics.
 const deliver="for(var step=0;step<2&&scene;step++){sceneAction();for(var n=0;n<3000&&scene&&scene.i===step;n++)update(1/45);}true";
 await run(deliver);await eq('[!!scene,TData().plan.step]',[false,2]);
 await click('Start show');
 await eq('DIST.every(function(d,i){return stageGuest(battle,battle.end*(i+0.5)/10).id===d.bossId;})',true);
 await run('battle.notes.forEach(function(n){n.hit=1;});battle.score=980;battle.t0=clock()-battle.end-1;updateBattle();true');
 await eq('[TData().encores,TData().posters[0].slice(3,5),TData().venues]',[1,[4,0],1]);
 await click('Continue');await p.getByText('The first ferry home',{exact:true}).waitFor();
 for(let i=1;i<10;i++){
   await run('closePage();TData().plan={guest:0,venue:'+i+',step:0,layout:TData().layout};loadShow();'+deliver);
   await eq('[DI,!!scene,TData().plan.step]',[i,false,2]);
 }
 console.log('PASS responsive 5 × 5 stage, ten bosses, ending, poster and all delivery routes');
 await run("delete TData().plan;closePage();travel(0);true");
 const coins=await run('save.coins');
 for(let k=0;k<3;k++){
   await run("fieldWalk("+k+");for(var n=0;n<3000&&scene;n++)update(1/45);true");
   await eq('[state,!!scene]',['deck',false]);
   await p.locator('#sheet button').first().click();await click('Retry');
   await p.locator('#sheet button').nth(k===2?2:1).click();
   await eq('TData().field',(1<<(k+1))-1);
   await run("closePage();true");
 }
 await eq('save.coins',coins);
 await run('TData().trails|=8;home();true');await click('Rooftop garden');
 const garden=await run('sheet.querySelector("canvas").toDataURL()');
 await run("workshop(false);true");await click('Scholar lights');await click('Save floor');await click('Rooftop garden');
 assert.notEqual(await run('sheet.querySelector("canvas").toDataURL()'),garden);
 await run("setLang('et');storyPage(9);true");await click('Loe lõpulugu');
 await p.getByText('Esimene praam koju',{exact:true}).waitFor();
 await p.reload();await run(slot(0));await eq('[TData().encores,TData().field,TData().layout===scholarLights]',[1,7,true]);
 await run('pauseAct(9);'+slot(1));await eq('[ferryMask(),TData().field,TData().encores]',[0,0,0]);
 await check();console.log('PASS field tasks, retries, unchanged balance, rooftop, Estonian ending, reload and isolation');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
