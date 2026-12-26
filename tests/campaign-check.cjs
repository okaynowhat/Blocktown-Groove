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
 const click=name=>p.locator('#sheet').getByRole('button',{name,exact:true}).click();
 const first=()=>p.locator('#sheet .primary').first().click();
 // Start with no fixture profile. Advance walking and local activities in 45 Hz
 // steps. In real-time mode the songs use keyboard input on the normal clock.
 const live=process.env.BTG_REALTIME==='1';
 await open();await p.keyboard.press('q');await click('Explore first');
 const dance=async(show=false)=>{
   const id=await run('battle.n.id');
   if(live){
     const deadline=Date.now()+65000;
     while(await run('!!battle&&!battle.over')&&Date.now()<deadline){
       await p.keyboard.press('Space');await p.waitForTimeout(110);
     }
   }else{
     // Drive the normal Tap judgements on a virtual chart clock.
     await run(`
       var origClock=clock, start=battle.t0, end=battle.end, t=0;
       try{
         clock=function(){return start+t;};
         for(t=0;t<end+0.25&&battle&&!battle.over;t+=0.1){
           press('any');updateBattle();
         }
       }finally{clock=origClock;}
       true
     `);
   }
   if(show){await eq('TData().encores',1);return;}
   await eq('!!battle.over.win',true);
   await eq('!!save.done[battle.n.id]&&!!save.items[battle.n.item]&&!!save.tapBest[battle.n.id]&&!save.best[battle.n.id]',true);
   console.log('PASS',id,live?'keyboard':'virtual clock',await run('battle.score'));
   if(live){await p.waitForTimeout(1000);await p.keyboard.press('Space');}
   else await run('endBattle();true');
 };
 const visit=async()=>{
   await run(`
     if(state==='deck')closePage();
     choosePin(DI,nextStop(D));
     for(var j=0;j<2500&&P.target;j++)update(1/45);
     doAction();true
   `);
 };
 for(let i=0;i<10;i++){
   await eq('DI',i);
   for(let j=0;j<3;j++){
     await visit();await eq('state','battle');await dance();
   }
   // Reach each event on foot. Fee pickups favour the highest values first.
   // Random layouts may require another attempt, as in play.
   for(let attempt=0;attempt<8;attempt++){
     await visit();await eq('!!(zone||hunt)',true);
     await run(`
       if(zone)walkTo(zone.cx,zone.cy);
       for(var f=0;f<4500&&(zone||hunt);f++){
         if(hunt&&!P.target){
           var target=objective();
           if(hunt.fee)target=hunt.shells.reduce(function(a,b){return a.k>b.k?a:b;});
           walkTo(target.x,target.y);
         }
         update(1/45);
       }
       P.target=null;true
     `);
     if(await run('!!save.items[D.eventItem]'))break;
   }
   await eq('has4()',true);
   await visit();await eq('battle.n.type','boss');await dance();
   if(live){await p.waitForTimeout(950);await p.keyboard.press('Space');}
   else await run("menuT=0;press('action');true");
   await eq('ferryMask()', (1<<(i+1))-1);
   console.log('PASS chapter',i+1,await run('crowns()'),'crowns');
   if(i===4){
     await p.reload();await p.keyboard.press('q');
     await eq('crowns()',5);await run('storyPage(DI);true');
   }
   if(i<9)await first();
 }
 await click('Build the finale');await click('Moonbeam');
 await click('Invite a rival');await click('Ten-crown encore');
 await run('for(var j=0;j<2&&scene;j++){sceneAction();for(var n=0;n<3000&&scene&&scene.i===j;n++)update(1/45);}true');
 await click('Start show');await dance(true);await click('Continue');
 await p.getByText('The first ferry home',{exact:true}).waitFor({timeout:5000});
 await p.reload();await p.keyboard.press('q');
 await eq('[crowns(),ferryMask(),TData().encores,Object.keys(save.tapBest).length,!!save.online]',[10,1023,1,40,false]);
 await check();console.log('PASS fresh save to encore, ending and reload');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
