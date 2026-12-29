// The Tune-up Bench by keyboard, controller, mouse and touch, sound on and off, both languages.
// Taps are timed against the page's own clock. The controller is simulated. Nothing leaves this machine.
const L=require('./online-lab.cjs');const {assert}=L;
(async()=>{
 const browser=await L.launch();const failed=[];
 // The parts share nothing (own browser contexts), so three run at a time.
 const jobs=[];
 const part=(name,opt,fn)=>jobs.push(async()=>{const x=await L.player(browser,Object.assign({stubWs:true},opt));try{await x.open();await x.enter(0);await fn(x,s=>x.p.locator('[data-bench='+JSON.stringify(s)+']'));await x.check();console.log('PASS '+name);}
  catch(e){failed.push(name);console.log('FAIL '+name+'\n  '+String(e&&e.message||e).split('\n').slice(0,8).join('\n  '));}await x.close();});
 const at=(x,re)=>x.p.waitForFunction(r=>new RegExp(r).test(document.getElementById('sheet').textContent),re);
 // Tap with a fixed delay after each of the eight beats, from inside the page.
 const taps=(x,ms,how)=>x.run(`(function(){var t0=clock()+1,k=4,due=${JSON.stringify([].concat(ms))};(function go(){if(k>11)return;var d=due[(k-4)%due.length];if(clock()>=t0+k*0.6+d/1000){k++;${how||'press("action")'};}setTimeout(go,4);})();})();true`);

 part('buttons by keyboard: all nine answer, a wrong one is named and does not count',{},async(x,b)=>{
  await x.run('bench();true');await b('0').click();
  await x.p.keyboard.press('ArrowDown');await at(x,'That was Down');
  for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','b','x','l','p'])await x.p.keyboard.press(k);
  await at(x,'Every button works');await x.eq('[save.tune.b,save.tune.p,LANG,state]',[9,0,'en','deck']);
 });
 part('buttons by controller, Square and Triangle and Options included',{},async(x,b)=>{
  await x.run('window.gp={axes:[0,0],buttons:[]};for(var i=0;i<16;i++)gp.buttons.push({pressed:false,value:0});navigator.getGamepads=function(){return [window.gp];};true');
  await x.p.waitForTimeout(100);await x.run('bench();benchButtons();true');
  for(const n of [12,13,14,15,0,2,1,3,9]){await x.run('gp.buttons['+n+'].pressed=true;true');await x.p.waitForTimeout(70);await x.run('gp.buttons['+n+'].pressed=false;true');await x.p.waitForTimeout(70);}
  await at(x,'Every button works');await x.eq('[save.tune.b,save.tune.p,LANG]',[9,1,'en']);
 });
 part('buttons with nothing connected: Sam moves on by himself and says the pointer works',{},async x=>{
  await x.run('window.st=setTimeout;setTimeout=function(f,t){return window.st(f,t===9000?80:t);};benchButtons();true');
  await at(x,'No button answered');await x.eq('save.tune.b',0);await x.run('setTimeout=window.st;true');
 });
 part('late taps suggest a later timing, which changes only after a yes',{},async(x,b)=>{
  await x.run('benchBeat();true');await taps(x,95);await b('use').waitFor();
  assert.match(await b('use').innerText(),/\+80 ms|\+120 ms/);
  await x.eq('inti(save.set.offset,0,6,3)',3,'nothing changed yet');
  await b('use').click();assert.ok([5,6].includes(await x.run('save.set.offset')));
  await x.eq('codaUntil',0,'the music may play again');
 });
 part('taps on the beat, uneven taps and too few taps change nothing',{},async(x,b)=>{
  await x.run('benchBeat();true');await taps(x,0);await at(x,'Nothing to change');assert.equal(await b('use').count(),0);
  await x.run('benchBeat();true');await taps(x,[-200,190,-90,240]);await at(x,'too few or too far apart');assert.equal(await b('use').count(),0);
  await x.run('benchBeat();true');await at(x,'too few or too far apart');
  await x.eq('inti(save.set.offset,0,6,3)',3);
 });
 part('sound off: the dots light up instead, a finger is judged when it lands, once',{touch:true,viewport:{width:390,height:844}},async(x,b)=>{
  await x.run('save.set.music=0;save.set.effects=0;setLang("et");benchBeat();true');
  await at(x,'Heli on väljas');
  await taps(x,0,`var p=sheet.querySelector('.wide'),t=new Touch({identifier:k,target:p,clientX:50,clientY:300});
    p.dispatchEvent(new TouchEvent('touchstart',{touches:[t],changedTouches:[t],cancelable:true,bubbles:true}));p.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`);
  await at(x,'Midagi pole vaja muuta');await x.eq('save.tune.n',8);
 });
 part('leaving in the middle stops the clicks and gives the sound level back',{},async x=>{
  await x.run('setGain(0.3);benchBeat();true');await x.p.waitForTimeout(400);await x.eq('gainBase',0.5);
  await x.p.keyboard.press('p');await x.eq('[gainBase,codaUntil,benchKey]',[0.3,0,null]);
 });
 part('the lap: four rings, parked in the last, picture speed counted, no driving licence handed out',{},async(x,b)=>{
  await x.run('benchDrive();true');await x.p.getByRole('button',{name:'Start driving'}).click();
  await x.eq('[DI,!!P.car,scene.stops.length,!!scene.bench]',[0,true,4,true]);
  // Every ring must be on the street.
  await x.eq('scene.stops.every(function(s){return !boxHits(s.x,s.y,12);})',true);
  await x.p.waitForTimeout(400);
  await x.run('window.iv=setInterval(function(){if(!scene){clearInterval(window.iv);return;}var s=sceneGoal();P.car.x=P.x=s.x;P.car.y=P.y=s.y;P.car.vx=P.car.vy=0;},60);true');
  await at(x,'Parked');const t=await x.run('save.tune');assert.ok(t.l>=1&&t.f>0&&t.w>=0,JSON.stringify(t));
  await x.eq('!!TData().licence',false);
 });
 part('the picture is a real PNG without a name, the answer is asked for, and the full pass survives a reload',{},async(x,b)=>{
  await x.run('save.tune={b:9,p:1,m:-20,n:8,l:31,f:60,w:0};benchPicture();true');
  assert.equal(await b('yes').count(),0,'asked only after a try');
  const [f]=await Promise.all([x.p.waitForEvent('download'),b('save').click()]);
  assert.equal(f.suggestedFilename(),'blocktown-tune-up.png');
  assert.equal(require('node:fs').readFileSync(await f.path()).subarray(1,4).toString(),'PNG');
  await b('no').click();await at(x,'Good to know');await at(x,'All done');await at(x,'saving works');await x.eq('save.tune.i',2);
  await x.open();await x.enter(0);await x.run('bench();true');await at(x,'All done');
 });
 part('every step can be skipped, broken results are repaired, and it all fits a 320 px phone in large type',{viewport:{width:320,height:640}},async(x,b)=>{
  await x.run('save.set.big=1;setLang("et");bench();true');
  for(let i=0;i<4;i++){await b(String(i)).click();assert.ok(await x.p.evaluate(()=>{const d=document.getElementById('deck');return d.scrollWidth<=d.clientWidth;}),'step '+i);await b('skip').click();}
  await at(x,'Kõik tehtud');await x.eq('save.tune',{b:-1,n:-1,l:-1,i:-1});
  await x.eq('[migrateSlot({tune:"x"}).tune===undefined,migrateSlot({tune:{b:"9",m:4}}).tune]',[true,{m:4}]);
 });
 await Promise.all([0,1,2].map(async()=>{for(let j;(j=jobs.shift());)await j();}));
 await browser.close();
 if(failed.length){console.log('BENCH FAIL: '+failed.length);process.exit(1);}
})().catch(e=>{console.error(e);process.exit(1);});
