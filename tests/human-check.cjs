// A test dancer that misses like a person: every press is a little early or late, some more than others, and the
// screen may delay all of them. It plays whole songs through the real judging code on a frozen clock, so a run takes
// seconds and gives the same numbers every time. The spreads are assumptions, not measurements of real children.
// It also shows what the Tune-up Bench is worth, and prints how far plain mashing gets in Tap mode (finding L18).
const L=require('./online-lab.cjs');const {assert}=L;
(async()=>{
 const browser=await L.launch();
 const x=await L.player(browser,{stubWs:true});await x.open();await x.enter(0);
 await x.run(`initAudio();save.set.music=0;save.set.effects=0;window.tick=1000;clock=function(){return window.tick;};sfx=function(){};
  window.seed=1;window.rnd=function(){seed=(seed*16807)%2147483647;return seed/2147483647;};
  window.gauss=function(){return Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.283185307*rnd());};
  // sd and delay in ms. Returns the share of arrows hit and the share of the best score.
  window.dance=function(n,o){
   save.set.dance=o.tap?2:1;save.set.offset=(o.shift||0)+3;startBattle(n,'free');var b=battle,ev=[],end=b.notes[b.notes.length-1].t+1,t;
   if(o.mash)for(t=0;t<end;t+=o.mash/1000)ev.push([t,-1]);
   else b.notes.forEach(function(a,i){if(o.tap&&i&&b.notes[i-1].t===a.t)return;if(rnd()<(o.skip||0))return;ev.push([a.t+(o.delay+o.sd*gauss())/1000,o.tap?-1:a.lane]);});
   ev.sort(function(p,q){return p[0]-q[0];});
   ev.forEach(function(e){window.tick=b.t0+e[0];updateBattle();if(battle&&!b.over)lanePress(e[1]);});
   var hit=b.notes.filter(function(a){return a.hit===1;}).length;battle=null;state='play';return [hit/b.notes.length,b.score/maxScore(n)];
  };
  // Ten songs, one from each district, played three times.
  window.many=function(o){seed=77;var h=0,s=0,i,j,r;for(j=0;j<3;j++)for(i=0;i<40;i+=4){r=dance(CHARTS[i],o);h+=r[0];s+=r[1];}return [Math.round(h/0.3),Math.round(s/0.3)];};
  // What the bench would choose after eight taps by the same dancer. -9 means that it offers nothing.
  window.tuneFor=function(o){var a=[],i,f;for(i=0;i<8;i++)a.push(Math.round(o.delay+o.sd*gauss()));f=benchFit(a);return f.ok?f.shift:-9;};true`);
 const many=o=>x.run('many('+JSON.stringify(o)+')');
 const row=(name,r)=>console.log('     '+name.padEnd(52)+' arrows hit '+String(r[0]).padStart(3)+' %   score '+String(r[1]).padStart(3)+' %');

 const steady=await many({sd:30,delay:0}),child=await many({sd:65,delay:0,skip:.05}),wild=await many({sd:120,delay:0,skip:.15});
 row('steady grown-up, spread 30 ms',steady);row('child, spread 65 ms, forgets 1 in 20',child);row('beginner, spread 120 ms, forgets 1 in 7',wild);
 assert.ok(steady[0]>=97&&child[0]>=85&&wild[0]>=60,'ordinary human error must not empty the bar');
 assert.ok(steady[1]>child[1]&&child[1]>wild[1],'better timing must score more');
 console.log('PASS ordinary human timing is judged kindly and in the right order');

 const slow={sd:65,delay:140,skip:.05},before=await many(slow),after=await many(Object.assign({shift:3},slow));
 row('the same child on a screen 140 ms late',before);row('  with the timing the bench offers',after);
 const offers=await x.run('seed=5;(function(){var a={},i,k;for(i=0;i<400;i++){k=tuneFor({sd:65,delay:140});a[k]=(a[k]||0)+1;}return a;})()');
 console.log('     offers on that screen, 400 tries: '+JSON.stringify(offers));
 assert.ok(after[0]>=before[0]+15,'timing must help on a late screen');
 assert.ok((offers[3]||0)+(offers[2]||0)+(offers[-9]||0)>=392,'on a late screen the bench offers +80 or +120, or nothing');
 console.log('PASS on a late screen the bench offers a later timing and it brings the arrows back');

 // The risk named in the plan: a bad calibration makes songs worse. On a good screen no likely offer may do real harm.
 const good=await x.run('seed=9;(function(){var a={},i,k;for(i=0;i<1000;i++){k=tuneFor({sd:65,delay:0});a[k]=(a[k]||0)+1;}return a;})()');
 console.log('     offers on a screen without delay, 1000 tries: '+JSON.stringify(good));
 assert.ok(1000-(good[0]||0)-(good[-9]||0)<=100,'at most one good screen in ten may get an offer');
 let worst=100;for(const k of Object.keys(good))if(+k!==-9&&good[k]>=10){const r=await many({sd:65,delay:0,skip:.05,shift:+k});row('  same child, wrongly given '+(k*40)+' ms',r);worst=Math.min(worst,r[0]);}
 assert.ok(!good[3]&&!good[-3],'never the largest step on a good screen');
 assert.ok(worst>=child[0]-5,'a likely wrong offer may cost at most 5 in 100 arrows');
 console.log('PASS on a good screen an unlucky offer costs little');

 const tap=await many({sd:65,delay:0,skip:.05,tap:1});row('child in Tap mode',tap);
 let top=0;for(const ms of [90,120,150,200,300]){const r=await many({mash:ms,tap:1});row('mashing in Tap mode, a press every '+ms+' ms',r);top=Math.max(top,r[1]);}
 const lanes=await many({mash:120});row('mashing outside the pads in Lanes mode',lanes);
 assert.equal(lanes[0],0,'mashing earns nothing in Lanes');
 console.log('PASS mashing gets nothing in Lanes; the best masher in Tap reaches '+top+' % of the best score');
 await x.check();await x.close();await browser.close();
})().catch(e=>{console.error('HUMAN FAIL',e);process.exit(1);});
