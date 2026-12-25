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
 const slot=i=>'menuT=0;pickProfile('+i+');if(state==="creator")cDone();state="play";true';
 await open();
 await run('initAudio();'+slot(0));
 await settle();
 await p.touchscreen.tap(32,78);
 await p.waitForFunction(()=>window.__bg.P.target===null,null,{timeout:16000});
 await eq('nearNpc()&&nearNpc().id','r1');
 await run("doAction();battle.notes.forEach(function(n){n.hit=1;});battle.score=1400;battle.t0=clock()-battle.end-1;updateBattle();true");
 await eq('[battle.over.win,save.items.cap,save.done.r1,save.coins]',[true,1,1,20]);
 await check();await p.reload();await run(slot(0));
 await eq('[save.items.cap,save.done.r1,save.best.r1,save.coins]',[1,1,1400,20]);
 await run("save.done.r2=save.done.r3=save.done.boss=save.done.sboss=save.items.shoes=1;true");
 await eq("objective().txt.indexOf('Frosty Harbour')>=0",true);
 await run("onlineAct(0);true");await eq('!!net&&save.online',true);
 await run("pauseAct(9);"+slot(1));await eq('[!!net,!!save.online]',[false,false]);
 await run("pauseAct(9);"+slot(0));await eq('!!net&&save.online',true);
 await run("onlineAct(0);true");await check();
 console.log('PASS route, reward reload, crown guidance and profile isolation');
 // MORE
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
