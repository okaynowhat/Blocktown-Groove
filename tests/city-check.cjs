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
 await run("onlineAct(0);true");await eq('!!net',false);
 await p.getByText('Stay offline',{exact:true}).click();await eq('!!net',false);
 await run("onlineAct(0);true");await p.getByText('A grown-up said yes',{exact:true}).click();
 await eq('!!net&&save.online',true);
 await run("pauseAct(9);"+slot(1));await eq('[!!net,!!save.online]',[false,false]);
 await run("pauseAct(9);"+slot(0));await eq('!!net&&save.online',true);
 await run("onlineAct(0);true");await check();
 console.log('PASS route, reward reload, crown guidance and profile isolation');
 p.setDefaultTimeout(5000);
 const click=async name=>{await p.getByRole('button',{name,exact:typeof name==='string'}).first().click();await settle();};
 const end=async(win=true)=>{await run("battle.notes.forEach(function(n){n.hit="+(win?1:2)+"});battle.score="+(win?1200:0)+";battle.meter="+(win?1:0)+";battle.t0=clock()-battle.end-1;updateBattle();true");await check()};
 await run('localStorage.clear()');await open();
 await p.keyboard.press('q');await settle();await eq('state','deck');await click('Try 8 beats');
 await eq('battle.notes.length',8);await p.keyboard.press('Escape');await click('Resume');await eq('battle.resumeAt>clock()',true);
 await run('battle.resumeAt=0');await end();await eq('[save.coins,!!save.done.r1,save.sea.p[save.sea.act]]',[0,false,0]);
 await click('Explore');await p.keyboard.press('m');await click('Comfort & sound');await click(/Calm battles/);await eq('save.set.calm',1);
 await click(/Back/);await click('City map');await check();
 await run("closePage();save.done.r1=1;save.items.cap=1;persist();town();true");
 await click('Block Party');await click('Build the stage');await click('Plan 1');await click('Undo');await click('Plan 2');
 await click('Invite a rival');await click('Sideways Sam');
 await eq('scene.kind','show');
 await p.waitForFunction(()=>window.runGame('scene&&scene.i===1'),null,{timeout:15000});
 await p.reload();await run(slot(0));await run('town();true');await click('Block Party');await click(/Continue with/);
 await eq('scene.i',1);
 await p.waitForFunction(()=>window.runGame("state==='deck'"),null,{timeout:15000});
 await click('Start show');await eq('battle.mode','festival');await end(false);await eq('TData().wins',0);
 await click('Continue');await click('Start show');await end();
 await eq('[TData().wins,TData().posters.length,!!TData().plan,save.coins]',[1,1,false,0]);
 await click('Album');await check();
 const [photo]=await Promise.all([p.waitForEvent('download'),click(/Save city view/)]);
 assert.equal(photo.suggestedFilename(),'blocktown-1.png');await check();
 await run("closePage();startBattle(CHARTS[0],'story');lanePress(-1);true");await end();
 await eq('[save.tapBest.r1,!!save.best.r1,save.coins]',[1200,false,0]);
 await run('closePage();pauseAct(9);'+slot(1));await run('town();true');await click('Family relay');
 await p.locator('#sheet .primary').click();await click('Ready');await end();await click('Ready');await end();
 await eq('TData().posters[0][1]',2400);
 await eq('TData().posters[0][5]',[1200,1200]);
 await run('DIST.forEach(function(d){save.done[d.bossId]=1;});championship();true');
 for(let i=0;i<10;i++){await p.locator('#sheet .primary').click();await settle();await end();if(i<9)await click('Continue');}
 await eq('[TData().round,TData().cup]',[0,1]);
 console.log('PASS practice, pause, show delivery and reload, loss/retry, family relay and ten championship rounds');
 await run('lessons();true');
 for(let i=0;i<6;i++){await run('question('+i+');true');await p.locator('#sheet button').nth(await run('trips()['+i+'][3]')).click();await eq("sheet.querySelector('h1').textContent",'Correct');}
 await eq('TData().lessons',63);
 await run('budget(2,1,1);true');await eq("sheet.textContent.indexOf('Ready!')>=0",true);
 await p.setViewportSize({width:390,height:844});await run("setLang('et');closePage();true");await settle();
 await p.locator('#dock .primary').tap();
 for(const f of ['town','passport','cityMap','licence','trails','album','home','comfort','lessons','studio(0)','workshop(false)','guide']){
   await run(f.includes('(')?f+';true':f+'();true');await check();await eq('deck.scrollWidth<=deck.clientWidth',true);
 }
 await run('closePage();true');await check();console.log('PASS lessons, budget and Estonian portrait layout');
 await run("setLang('en');save.pet=3;save.pets[3]=1;scene={label:'Sprout',i:0,kind:'trail',stops:[{x:P.x,y:P.y}],t:1};sceneTick(0);true");
 for(let i=1;i<=9;i+=2)await click('Tile '+i);
 await eq('!!(TData().trails&8)',true);await click('My home');await check();
 await run("closePage();save.set.calm=0;practice(CHARTS[0]);battle.samples=[82,80,74,90,116];true");
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await eq('state','deck');await click('Restart');
 await run('battle.samples=[82,80,74,90,116];true');await end();
 await click('Apply timing · +80 ms');await eq('save.set.offset',5);await click('Reset timing');await eq('save.set.offset',3);
 await run('town();true');
 await p.evaluate(()=>{
   const gp={axes:[0,0],buttons:Array(16).fill(0)};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[gp]});
   for(const i of [13,13,0]){gp.buttons[i]=1;window.runGame('pollPad()');gp.buttons[i]=0;window.runGame('pollPad()');}
 });
 await eq("sheet.querySelector('h1').textContent",'District passport');
 await run("closePage();openAcad();les={step:5,c:1,i:1};menuT=0;lesNext();true");
 await click('Try in town');await eq("sheet.querySelector('h1').textContent",'Fees');
 // Another tab changed another player. A save from this tab writes its own player and keeps the other tab's change.
 await run("closePage();persist();true");
 const two=await p.evaluate(k=>{
   const d=JSON.parse(localStorage.getItem(k)),j=(d.cur+1)%3;
   d.slots[j]=JSON.parse(JSON.stringify(d.slots[d.cur]));d.slots[j].coins=4242;d.slots[j].name='Other tab';
   localStorage.setItem(k,JSON.stringify(d));return [d.cur,j];
 },await run('STORE_KEY'));
 await eq("save.coins=77;persist()",true);
 const kept=JSON.parse(await p.evaluate(k=>localStorage.getItem(k),await run('STORE_KEY')));
 assert.equal(kept.slots[two[0]].coins,77,'this tab saved its own player');
 assert.equal(kept.slots[two[1]]&&kept.slots[two[1]].coins,4242,'a save from this tab must keep the change another tab made to another player');
 await eq("store.slots["+two[1]+"].coins",4242);
 console.log('PASS a save keeps what another tab changed for another player');
 await run("closePage();Storage.prototype.setItem=function(){throw Error('blocked')};persist();town();true");
 await eq("!!saveFail&&!!sheet.querySelector('[role=alert]')",true);await check();
 console.log('PASS trail puzzle, blur, restart, calibration, controller, lesson link and storage warning');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
