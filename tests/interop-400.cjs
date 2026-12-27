// Version 4.0.0 and this build side by side on the local test relay, and a save going to 4.0.0 and back.
// The 4.0.0 files are kept as they were released in tests/fixtures/4.0.0, so this runs in the browser job from any clone.
// Where Git history is at hand, the copies are compared with the release commit.
const L=require('./online-lab.cjs');const {assert,sleep}=L;
const REV='1d5cd38',PORT=L.freePorts(1)[0],Q='?lang=en&ns=tst1&relay=ws://localhost:'+PORT,KEY='blocktown-groove-v2';
const oldPlay=L.read('tests/fixtures/4.0.0/play.html'),oldNet=L.read('tests/fixtures/4.0.0/net.js');
// Pinned by SHA-256, so a changed copy fails even in a clone without history.
{const sha=f=>require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(require('node:path').join(L.root,f))).digest('hex');
 if(sha('tests/fixtures/4.0.0/play.html')!=='81463b8e27a27509f5114f24a4eed307c4ca7bbc1231b93b6f6754d8db9092cf'||sha('tests/fixtures/4.0.0/net.js')!=='79986dc636c01786663f441507f4faff90866ec0136d14605cf71d27689150ef'){
  console.log('INTEROP FAIL: the stored 4.0.0 copies are not the released files (SHA-256 differs)');process.exit(1);}}
if(oldPlay.indexOf("var VERSION='4.0.0'")<0){console.log('INTEROP FAIL: tests/fixtures/4.0.0/play.html is not the 4.0.0 release');process.exit(1);}
{const gp=L.old(REV,'play.html'),gn=L.old(REV,'net.js');
 if(gp===null||gn===null)console.log('     (no Git history here: the stored 4.0.0 copies are used as they are)');
 else if(gp!==oldPlay||gn!==oldNet){console.log('INTEROP FAIL: the stored 4.0.0 copies differ from the release commit '+REV);process.exit(1);}}
const OLD={html:L.hooked(oldPlay),net:oldNet},NEW={html:L.hooked(L.read('play.html')),net:L.read('net.js')};
let roomN=0;
(async()=>{
 const T=L.parts(),part=T.part;const browser=await L.launch();const relay=await L.startRelay(PORT);
 try{
  const mk=async b=>{const x=await L.player(browser,{query:Q,html:b.html,net:b.net});await x.open();await x.enter(0);await x.online();return x;};
  const shareOn=async x=>{await x.run('save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;state="online";shareBuild();true');const c=await x.run('info.code+(info.chk||"")');await sleep(300);return c;};
  const win='save.done[CHARTS[0].id]=1;save.best=save.best||{};startBattle(CHARTS[0],"free");battle.notes.forEach(function(n){n.hit=1;});battle.score=1300;battle.t0=clock()-battle.end-1;updateBattle();endBattle();true';
  for(const mix of [['4.0.0 files',OLD,'this build',NEW],['this play.html with the 4.0.0 net.js',{html:NEW.html,net:OLD.net},'the 4.0.0 play.html with this net.js',{html:OLD.html,net:NEW.net}]]){
    const O=await mk(mix[1]),X=await mk(mix[3]);const who=mix[0]+' and '+mix[2];
    await part('BUILDS both ways: '+who,async()=>{
      const co=await shareOn(O);
      await X.search('visit',co.slice(0,5));
      if(await X.run('state==="info"&&!!info.careful')){await X.eq('info.title','Short code');await X.run('menuT=0;press("right");press("action");true');}
      await X.eq('[state,!!visiting]',['play',true],'a code from the first is visited by the second');
      await X.run('react(2);true');await O.run('state="online";true');await O.search('visit',co.slice(0,5));
      if(await O.run('state==="info"&&!!info.careful'))await O.run('menuT=0;press("right");press("action");true');
      await O.eq('[state,!!visiting]',['play',true]);await O.until('rxCount===1',8000);await O.run('react(3);true');await X.until('rxCount===2',8000);
      await O.run('leaveVisit();true');await X.run('leaveVisit();true');
      const cx=await shareOn(X);await O.run('state="online";true');
      await O.search('visit',cx.slice(0,5));
      if(await O.run('state==="info"&&!!info.careful'))await O.run('menuT=0;press("right");press("action");true');
      await O.eq('[state,!!visiting]',['play',true],'a code from the second is visited by the first with its first five digits');
      await O.run('leaveVisit();true');
    });
    await part('SCORES and ROOMS both ways: '+who,async()=>{
      await O.run(win);await X.run(win.replace('1300','1250'));
      const pks=[await O.run('BTGNet.pubKey(save.sk)'),await X.run('BTGNet.pubKey(save.sk)')];
      for(const x of [O,X]){await x.run('lbI=0;lbOff=false;lbOpen();true');await x.until('lbRows.filter(function(r){return r.pk==="'+pks[0]+'"&&r.s===1300||r.pk==="'+pks[1]+'"&&r.s===1250;}).length===2',10000);await x.run('lbAct(2);true');}
      for(const pair of [[O,X],[X,O]]){const code=String(64640+(roomN++));const H=pair[0],G=pair[1];
        await H.run('roomEnter("'+code+'",true);true');await G.run('roomEnter("'+code+'",false);true');
        await H.until('room.mcount===1');await G.until('room.mcount===1&&!!room.hostPk');
        await H.run('menuT=0;roomAct(0);true');await G.until('state==="battle"&&battle.mode==="room"',12000);
        const end='battle.notes.forEach(function(n){n.hit=1;});battle.score=700;battle.t0=clock()-battle.end-1;updateBattle();endBattle();true';
        await H.run(end);await G.run(end.replace('700','650'));
        for(const x of pair){await x.until('roomList().length===2&&roomList().every(function(m){return m.st==="done";})',20000);assert.deepEqual(await x.run('roomList().map(function(m){return m.s;})'),[700,650]);}
        await H.run('roomLeave();true');await G.run('roomLeave();true');}
      await O.check();await X.check();
    });
    await O.close();await X.close();
  }
  await part('SAVE rollback: the new optional fields survive a visit to 4.0.0 and back',async()=>{
    const X=await mk(NEW);const F=await mk(NEW);const c=await shareOn(F);
    await X.search('visit',c,{yes:true});await X.eq('[state,!!visiting]',['play',true]);await X.run('save.rlx=1;leaveVisit();react;save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;state="online";shareBuild();state="play";persist();true');
    const before=JSON.parse(await X.p.evaluate(k=>localStorage.getItem(k),KEY)).slots[0];
    assert.equal(before.kc.length,1);assert.deepEqual(before.rl,['ws://localhost:'+PORT]);assert.equal(before.pubd.length,1);assert.deepEqual([before.oc,before.rlx,before.online],[1,1,true]);
    X.use(OLD.html,OLD.net);await X.open();await X.eq('VERSION','4.0.0');await X.enter(0);
    await X.eq('[state,save.coins>=0,JSON.stringify(save.kc),JSON.stringify(save.rl),save.oc,save.rlx,save.online]',['play',true,JSON.stringify(before.kc),JSON.stringify(before.rl),1,1,true],'4.0.0 opens the player and keeps the fields');
    await X.run('save.coins+=5;persist();true');
    const mid=JSON.parse(await X.p.evaluate(k=>localStorage.getItem(k),KEY)).slots[0];assert.deepEqual([mid.kc,mid.rl,mid.coins,mid.oc,mid.rlx],[before.kc,before.rl,before.coins+5,1,1],'4.0.0 writes them back untouched');
    X.use(NEW.html,NEW.net);await X.open();await X.enter(0);
    await X.eq('[JSON.stringify(save.kc),JSON.stringify(save.rl),save.coins,save.oc,save.rlx,onOn()]',[JSON.stringify(before.kc),JSON.stringify(before.rl),before.coins+5,1,1,true],'back in this build everything is still there, and the grown-up is not asked again');
    await X.eq('knownKey("b","'+c.slice(0,5)+'")',await F.run('BTGNet.pubKey(save.sk)'),'and this build still knows the code it visited');
    await X.check();await X.close();await F.close();
  });
 }catch(e){T.failed.push('crashed');console.log('FAIL crashed',e&&e.stack||e);}
 await browser.close();await relay.stop();
 console.log(T.failed.length?'INTEROP FAIL: '+T.failed.join('; '):'INTEROP OK');process.exit(T.failed.length?1:0);
})();
