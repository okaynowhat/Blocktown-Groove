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
 const click=async name=>{await p.getByRole('button',{name,exact:true}).first().click({timeout:3000});await settle()};
 const pair="battle.notes=[{t:0,lane:0,hit:0},{t:0,lane:1,hit:0}];battle.t0=clock();drawBattle();true";
 const finish="battle.t0=clock()-battle.end-1;updateBattle();true";
 await open();
 await run(slot(0));await run("comfort();true");
 await eq("danceMode()",0);
 await click('Tap');
 assert.equal(await p.getByRole('button',{name:'Tap',exact:true}).getAttribute('aria-pressed'),'true');
 await open();await run(slot(0));
 await eq("danceMode()",2);
 // Freeze the input clock so browser scheduling never changes the judgement.
 await run("initAudio();window.tick=clock();clock=function(){return window.tick};save.set.music=0;save.set.effects=0;startBattle(CHARTS[0]);"+pair);
 await eq("doubleCue(battle,0)",[0,1]);
 await p.keyboard.press('Space');
 await eq("[battle.assisted,battle.combo,doubleCue(battle,0)]",[true,2,null]);
 await eq("window.published=[];pub=function(d,t,o){window.published.push(o)};save.online=true;net={};"+finish+";net=null;save.online=false;[window.published,save.tapBest.r1,!!save.best.r1]",[[],166,false]);
 await run("endBattle();startBattle(CHARTS[0]);pauseDance();true");
 await click('Lanes');
 await eq("[state,battle.input,battle.assisted]",['battle',1,false]);
 await run(pair);await p.keyboard.press('Space');
 await eq("[battle.assisted,battle.score]",[false,0]);
 await run(`var r=cv.getBoundingClientRect();
   var fingers=[360,440].map(function(x,i){return new Touch({identifier:i,target:cv,clientX:r.left+x*r.width/W,clientY:r.top+500*r.height/H})});
   cv.dispatchEvent(new TouchEvent('touchstart',{touches:fingers,changedTouches:fingers,cancelable:true}));true`);
 await eq("[battle.combo,battle.assisted]",[2,false]);
 await eq("save.online=true;net={};"+finish+";net=null;save.online=false;[window.published.length,save.best.r1,save.tapBest.r1]",[1,206,166]);
 await run("endBattle();startBattle(CHARTS[1]);pauseDance();true");
 await click('Resume');
 await eq("battle.resumeAt-clock()>=3*BEAT",true);
 const phase=await run("battle.resumeAt-battle.t0");
 await run("window.tick+=0.1;pauseDance();true");await click('Resume');
 await eq("Math.abs(battle.resumeAt-battle.t0-("+phase+"))<0.00001",true);
 await run("window.tick=battle.resumeAt;"+finish+";endBattle();true");
 await click('Practice');await eq("[battle.mode,battle.retry]",['practice',true]);
 await run(finish);await click('Retry '+await run('CHARTS[1].name'));
 await eq("[battle.mode,battle.n.id]",['story',await run("CHARTS[1].id")]);
 await run("pauseDance();true");await click("Auto");await run(pair);await p.keyboard.press('Enter');
 await eq("[battle.assisted,battle.combo]",[true,2]);
 // Play every finale, confirm the muting, and render each calm version.
 const codas=await run(`var displays=[],audioCalls=0,original=tone;
   tone=function(){audioCalls++;original.apply(null,arguments)};
   save.set.calm=1;
   CHARTS.filter(function(n){return n.type==='boss'}).forEach(function(n){
     startBattle(n,'studio');battle.notes.forEach(function(a){a.hit=1});
     ${finish};drawBattle();displays.push(battle.finale.join(','));
   });
   var quiet=audioCalls;
   save.set.music=4;bossFinale(battle);tone=original;
   [displays,quiet,audioCalls]`);
 assert.equal(new Set(codas[0]).size,10);assert.equal(codas[1],0);assert.ok(codas[2]>0);
 await p.setViewportSize({width:390,height:844});
 await run("setLang('et');comfort();true");await click('Puude');
 await run("closePage();startBattle(CHARTS[0]);touchBar();true");
 await eq("Array.prototype.map.call(dock.querySelectorAll('button'),function(b){return b.textContent})",['Puuduta rütmis',await run("tr('btnMenu')")]);
 await run(pair);await p.getByRole('button',{name:'Puuduta rütmis'}).tap();await eq("battle.combo",2);
 await run("pauseDance();true");await click("Nooled");await run(pair);
 await run("touchBar();var pads=dock.querySelectorAll('button');for(var i=0;i<2;i++)pads[i].dispatchEvent(new TouchEvent('touchstart',{cancelable:true}));true");
 await eq("[battle.combo,battle.assisted]",[2,false]);
 await check();
 console.log('PASS saved dance modes, isolated scores, double touch, practice/retry, resume phase, 10 codas and ET phone controls');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
