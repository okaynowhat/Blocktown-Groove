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
 await eq("window.published=[];pub=function(d,t,o){window.published.push(o)};save.online=true;save.oc=1;net={};"+finish+";net=null;save.online=false;[window.published,save.tapBest.r1,!!save.best.r1]",[[],166,false]);
 await run("endBattle();startBattle(CHARTS[0]);pauseDance();true");
 await click('Lanes');
 await eq("[state,battle.input,battle.assisted]",['battle',1,false]);
 await run(pair);await p.keyboard.press('Space');
 await eq("[battle.assisted,battle.score]",[false,0]);
 await run(`var r=cv.getBoundingClientRect();
   var fingers=[360,440].map(function(x,i){return new Touch({identifier:i,target:cv,clientX:r.left+x*r.width/W,clientY:r.top+500*r.height/H})});
   cv.dispatchEvent(new TouchEvent('touchstart',{touches:fingers,changedTouches:fingers,cancelable:true}));true`);
 await eq("[battle.combo,battle.assisted]",[2,false]);
 await eq("save.online=true;save.oc=1;net={};"+finish+";net=null;save.online=false;[window.published.length,save.best.r1,save.tapBest.r1]",[1,206,166]);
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
 // Radio shares the dance engine, but never its campaign and public scoring path.
 await open();await run(slot(1));await p.keyboard.press('m');await click('Blocktown Radio');
 await eq("save.radio.ids",await run("[CHARTS[0].id,CHARTS[4].id,CHARTS[8].id]"));
 await click('Change song 3');
 await eq("sheet.querySelectorAll('.wide').length",3);
 await click(await run("CHARTS[0].name+' · '+tr(DIST[0].nameK)"));
 await click('Tap');
 const rewards='JSON.stringify([save.done,save.coins,save.items,save.best||{},save.tapBest||{},save.q,save.sea])';
 const before=await run(rewards);
 await click('Play · 1 / 3');
 await run("window.tick=clock();clock=function(){return window.tick};battle.t0=clock()-battle.notes[0].t;true");
 await p.keyboard.press('Space');
 await eq("battle.combo",1);
 await eq("window.published=[];pub=function(){window.published.push(1)};save.online=true;save.oc=1;net={};"+finish+";net=null;save.online=false;[state,save.radio.turns.map(function(a){return {hits:a.hits,mode:a.mode}}),window.published]",['deck',[{hits:1,mode:2}],[]]);
 await eq(rewards,before);
 await eq("JSON.stringify(portable(save)).indexOf('radio')",-1);
 await click('Lanes');await click('Play · 2 / 3');await p.keyboard.press('Escape');
 await click('Restart');await p.keyboard.press('Escape');await click('Leave dance');
 await eq("save.radio.turns.length",1);
 await open();await run(slot(0));await eq("!!save.radio",false);
 await run(slot(1));await run("town();true");await click('Blocktown Radio');
 await eq("[save.radio.ids[2]===CHARTS[0].id,save.radio.turns.map(function(a){return {hits:a.hits,mode:a.mode}}),danceMode()]",[true,[{hits:1,mode:2}],1]);
 await click('Play · 2 / 3');
 await eq("battle.track===DIST[1]",true);
 await run(finish);
 await eq("[save.radio.turns[1].hits,save.radio.turns[1].mode]",[0,1]);
 await run("setLang('et');radio();true");
 await p.getByRole('button',{name:'Mängi · 3 / 3'}).tap();await run(finish);
 await eq("sheet.querySelector('h2').textContent.split(' / ')[0]",'Tabamusi kokku · 1');
 await eq(rewards,before);
 await click('Korda kava');await click('Säilita tulemused');
 await eq("save.radio.turns.length",3);
 await click('Korda kava');await click('Kustuta tulemused');
 await eq("[save.radio.turns.length,save.radio.ids[2]===CHARTS[0].id]",[0,true]);
 await click('Taasta algne kava');await eq("save.radio",await run("radioStarter()"));
 await eq(`var a=radioStarter(),b=radioStarter(),c=radioStarter();
   a.ids[1]='unknown';b.ids[1]=CHARTS[3].id;c.turns=[{hits:9999,mode:1}];
   [a,b,c,{},null].every(function(r){var s=migrateSlot({radio:r,coins:42});return s.coins===42&&!s.radio;})`,true);
 await run("save.done[CHARTS[3].id]=1;radioPick(0);true");
 await eq("sheet.querySelectorAll('.wide').length",4);
 await check();
 console.log('PASS Radio set editing, unlocks, two profiles, pause, reload, Tap/Lanes, local recap, replay, ET touch and invalid saves');
 // Start with no crowns, then revisit as a returning player. A tour may not earn a stamp.
 await run("setLang('en');delete save.done[CHARTS[3].id];radioBoard();true");
 await eq("sheet.querySelectorAll('button:disabled').length",9);
 await eq("tour=true;reply(0);tour=false;requestCount()",0);
 await run("DIST.forEach(function(d){save.done[d.bossId]=1;save.items[CHARTS[DIST.indexOf(d)*4+3].item]=1;});persist();true");
 for(let i=0;i<10;i++){
   await run("closePage();travel("+i+");radioCall(DI);true");
   await click('Pin caller');
   await eq('save.pin.key===CHARTS[DI*4].id',true);
   await run('P.target=null;radioCall(DI);true');
   if(i%3===0){
     await click('Answer with a dance');
     if(!i){await run(finish);await eq("requestCount()",0);await click('Answer with a dance');}
     await run("battle.notes.slice(0,4).forEach(function(n){n.hit=1});"+finish);
   }else if(i%3===1){
     await click('Build the signal');await click('Send signal');await eq("requestCount()",i);
     await run("Array.prototype.forEach.call(sheet.querySelectorAll('.grid button'),function(b){if(b.textContent==='★')b.click()});true");
     await click('Send signal');
   }else{
     await run("var n=pinStop();P.x=n.x;P.y=n.y;radioCall(DI);true");
     await click('Deliver report');
   }
   await eq('[requestCount(),sheet.textContent.indexOf(radioCalls()[DI][1])>=0]',[i+1,true]);
 }
 await open();await run(slot(1));await eq("requestCount()",10);
 await run("radio();true");
 const layout=await run('TData().layout');
 await click('Lights 1');await click('Gold spotlight');await click('Reset');await click('Undo');
 await click('Second half');await click('Use scene');
 await eq('[save.radio.scenes[0],save.radio.cues[0],TData().layout]',[1,1,layout]);
 await click('1 · Add host');await click('Guest');
 await click('2 · Add host');await click('1 · '+await run("store.slots[0].name"));
 const host=await run(rewards);
 await click('Citywide show');await click('Rooftop live');await click('Play · 1 / 3');
 await click('One-button lights');await eq("drawBattle();[battle.input,battle.floor===ferryMotif(0)]",[2,true]);
 await eq(`window.pad={buttons:[],axes:[0,0]};Object.defineProperty(navigator,'getGamepads',{value:function(){return [window.pad]}});
   battle.t0=clock()-battle.notes[0].t;window.pad.buttons[0]=1;pollPad();window.pad.buttons[0]=0;pollPad();drawBattle();battle.bestLight`,0);
 await run(finish);
 await click('Coach 1');await click('Rehearse 8 beats');
 await eq("[battle.mode,battle.notes.length>0,battle.notes.every(function(n){return n.t<13*BEAT})]",['drill',true,true]);
 await run(finish);
 // The page that opens after a song ignores presses for a moment (the 4.1 press lock).
 await p.waitForFunction(()=>!document.getElementById('sheet').hasAttribute('data-wait'));
 await p.keyboard.press('Escape');
 await eq('save.radio.turns.length',1);
 // The other profile can be updated by a save refresh, so set the live controls at the handoff.
 await run('store.slots[0].set.calm=1;store.slots[0].set.music=0;store.slots[0].online=true;true');
 await click('Play · 2 / 3');await click('Dance');
 await eq("drawBattle();[battle.guest===store.slots[0],soundLevel('music'),danceSettings().calm,save.online,!!net]",[true,0,1,false,false]);
 await run(finish);
 await open();await run(slot(1));await run("radio();true");await eq('[save.radio.venue,save.radio.turns.length]',[1,2]);
 await click('Play · 3 / 3');await run(finish);
 await p.getByText('Every roof answers',{exact:true}).waitFor();
 const png=await Promise.all([p.waitForEvent('download'),click('Save programme · PNG')]);
 assert.equal(fs.readFileSync(await png[0].path()).toString('ascii',1,4),'PNG');
 await click('Citywide show');await click('Ferry live');
 await click('Play · 1 / 3');await click('Skip turn');
 await run("store.slots[0]=null;radio();true");
 await click('Play · 2 / 3');await click('Dance');await run('drawBattle();'+finish);
 await click('Play · 3 / 3');await run(finish);
 await p.getByText('The ferry comes home',{exact:true}).waitFor();
 await click('Retry last song');await click('Retry');await eq('save.radio.turns.length',2);
 await click('Play · 3 / 3');await run(finish);
 await eq('save.radio.turns[0].skip',true);await eq(rewards,host);
 await eq("Object.keys(portable(save)).indexOf('air')",-1);
 for(const [job,answer] of [['Equipment','Add a 2-token cable'],['Signal route','Studio → roof → ferry'],['Mystery caller','Hang up and tell a trusted adult']]){
   await run('studioJobs();true');await click(job);await click(answer);
   await p.getByText('Correct',{exact:true}).waitFor();
 }
 await eq(rewards,host);
 await eq("CHARTS.every(function(n){return readCard(JSON.stringify({format:'btg-set-1',ids:[n.id,n.id,n.id]}))[0]===n.id})",true);
 await eq("radioTip({notes:[{t:5*BEAT,hit:2},{t:5*BEAT,hit:2},{t:6*BEAT,hit:1,timing:-1},{t:7*BEAT,hit:1,timing:1}]})",{early:1,late:1,miss:1,phrase:0});
 await run("setLang('et');radio();true");
 await eq("sheet.scrollWidth<=sheet.clientWidth",true);
 await p.getByText('Praam jõuab koju',{exact:true}).waitFor();
 await check();
 console.log('PASS 10 requests, light desk, guest and profile controls, coaching, jobs, both venues, retry and programme');
 // ---- Judging, with the frozen clock: how far off a press may be, the timing setting, a challenge and calm mode.
 await run("setLang('en');if(state==='deck')closePage();battle=null;state='play';save.set.calm=0;save.set.offset=3;true");
 // One arrow at t=1 in lane 0; the press comes `off` seconds late (negative: early).
 const judge=(input,lane,off,setting)=>run("save.set.offset="+setting+";startBattle(CHARTS[0]);battle.input="+input+";battle.guest=null;battle.resumeAt=0;"+
   "battle.notes=[{t:1,lane:0,hit:0}];battle.t0=clock()-1-("+off+");lanePress("+lane+");var h=battle.notes[0].hit;battle=null;state='play';h");
 for(const [input,lane,off,setting,hit,what] of [
   [1,0,0.17,3,1,'Lanes: 0.17 s late is a hit'],[1,0,0.19,3,0,'Lanes: 0.19 s late is a miss'],[1,0,-0.17,3,1,'Lanes: 0.17 s early is a hit'],
   [1,0,-0.19,3,0,'Lanes: 0.19 s early is a miss'],[1,0,0.3,3,0,'Lanes: 0.3 s late is a miss'],[1,1,0,3,0,'Lanes: the wrong arrow on time is a miss'],
   [2,-1,0.23,3,1,'Tap: 0.23 s late is a hit'],[2,-1,0.25,3,0,'Tap: 0.25 s late is a miss'],[2,-1,-0.3,3,0,'Tap: 0.3 s early is a miss'],
   // The timing setting moves the judged moment by 0.04 s a step, 3 is the middle.
   [1,0,0.25,5,1,'setting 5: 0.25 s late is judged as 0.17 s late'],[1,0,0.25,3,0,'setting 3: 0.25 s late is a miss'],
   [1,0,-0.25,1,1,'setting 1: 0.25 s early is judged as 0.17 s early'],[1,0,0.17,1,0,'setting 1: 0.17 s late is judged as 0.25 s late'],
   [1,0,0.29,6,1,'setting 6: 0.29 s late is judged as 0.17 s late'],[1,0,-0.29,0,1,'setting 0: 0.29 s early is judged as 0.17 s early']]){
   assert.equal(await judge(input,lane,off,setting),hit,what);
 }
 await run("save.set.offset=3;true");
 console.log('PASS judging: hit window of 0.18 s for an arrow and 0.24 s for a tap, the timing setting moves the judged moment by 0.04 s a step');
 // A challenge is won only with MORE points than the challenger.
 const chal=score=>run("startBattle(CHARTS[0],'chal',{s:1300,name:'Test'});battle.resumeAt=0;battle.notes.forEach(function(n){n.hit=1;});battle.score="+score+";"+
   "battle.t0=clock()-battle.end-1;updateBattle();var w=battle.over&&battle.over.win;battle=null;state='play';w");
 assert.equal(await chal(900),false,'a challenge with fewer points is lost');
 assert.equal(await chal(1299),false,'a challenge one point short is lost');
 assert.equal(await chal(1300),false,'a challenge with the same points is lost');
 assert.equal(await chal(1301),true,'a challenge with one point more is won');
 console.log('PASS challenge: fewer or equal points lose, one point more wins');
 // Calm mode: a won song throws no confetti. Without calm mode it does.
 const party=calm=>run("save.set.calm="+calm+";conf=[];startBattle(CHARTS[0]);battle.resumeAt=0;battle.notes.forEach(function(n){n.hit=1;});battle.meter=1;"+
   "battle.t0=clock()-battle.end-1;updateBattle();var r=[!!(battle.over&&battle.over.win),conf.length];battle=null;state='play';r");
 assert.deepEqual(await party(1),[true,0],'calm mode: a won song must not start confetti');
 assert.deepEqual(await party(0),[true,70],'without calm mode a won song starts confetti');
 await run("save.set.calm=0;conf=[];true");
 await check();
 console.log('PASS calm mode: a won song has no confetti, without calm mode it has');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
