// A relay that sends fake messages must not freeze the game. One hostile socket server in this process and
// tests/relay.js as the honest relay, both on localhost. Real sockets, no stub; any other address fails the test.
const L=require('./online-lab.cjs');const {assert,sleep,N,WS}=L;
const crypto=require('node:crypto');
const {schnorr}=require(require('node:path').join(__dirname,'node_modules','@noble/curves/secp256k1.js'));
const [HP,RP]=L.freePorts(2),Q='?lang=en&ns=tst1&relay=ws://localhost:'+HP+',ws://localhost:'+RP,QH='?lang=en&ns=tst1&relay=ws://localhost:'+RP;
const now=()=>Math.floor(Date.now()/1000);
const realPk=()=>Buffer.from(schnorr.getPublicKey(crypto.randomBytes(32))).toString('hex');
function forge(tags,content){
  const e={pubkey:realPk(),created_at:now(),kind:30078,tags,content};
  e.id=crypto.createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]),'utf8').digest('hex');
  e.sig=crypto.randomBytes(64).toString('hex');return e;
}
const roomMsg=JSON.stringify({v:1,n:0,l:[0,1,0,0,0],p:0,h:1,g:1,st:'play',c:0,s:0});
let TILE=0;const buildMsg=c=>JSON.stringify({v:1,n:0,l:[0,1,0,0,0],p:0,d:0,m:[[TILE,8]],k:c,w:1,th:0});
// The hostile relay floods any subscription whose tag is in "targets", 25 forged messages every 100 ms, and never stops by itself.
const targets=new Map(),subs=[];let sentN=0,conns=0;
// One message to everyone who asked the hostile relay for this tag.
const inject=(tag,e)=>{let n=0;for(const x of subs)if(x.tag===tag&&x.ws.readyState===1){x.ws.send(JSON.stringify(['EVENT',x.sid,e]));n++;}return n;};
function forgeAs(pk,tags,content,at){const e=forge(tags,content);e.pubkey=pk;e.created_at=at;e.id=crypto.createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]),'utf8').digest('hex');return e;}
const wss=new WS.WebSocketServer({port:HP});
wss.on('connection',ws=>{conns++;const timers=[];ws.on('close',()=>timers.forEach(clearInterval));ws.on('message',raw=>{
  let m;try{m=JSON.parse(raw);}catch(e){return;}if(m[0]!=='REQ')return;
  const tag=(m[2]['#t']||[])[0];subs.push({ws,sid:m[1],tag});ws.send(JSON.stringify(['EOSE',m[1]]));
  timers.push(setInterval(()=>{const make=targets.get(tag);if(!make||ws.readyState!==1)return;for(let i=0;i<25;i++){ws.send(JSON.stringify(['EVENT',m[1],make()]));sentN++;}},100));
});});
(async()=>{
 const T=L.parts(),part=T.part;const browser=await L.launch();const relay=await L.startRelay(RP);
 try{
  const mk=async q=>{const x=await L.player(browser,{query:q});await x.open();await x.enter(0);await x.run('save.online=true;save.oc=1;persist();netStart();true');await x.until('netN>='+(q===Q?2:1));return x;};
  const win='battle.notes.forEach(function(n){n.hit=1;});battle.score=900;battle.t0=clock()-battle.end-1;updateBattle();endBattle();true';

  await part('ROOM: a flood of forged room messages does not stop the frames, and a real host still gets through',async()=>{
    const G=await mk(Q),H=await mk(QH);const code='31313';
    const b0=await G.run('frame');await sleep(1500);const calm=(await G.run('frame')-b0)*2;   // frames in three calm seconds on this machine
    targets.set('tst1-r-'+code,()=>forge([['d','tst1:r:'+code],['t','tst1-r-'+code]],roomMsg));
    await G.run('roomEnter("'+code+'",false);true');await sleep(300);
    const f0=await G.run('frame'),s0=sentN;await sleep(3000);const f1=await G.run('frame');
    assert.ok(sentN-s0>100||await G.run('net.dropped')===1,'the flood ran ('+(sentN-s0)+' forged messages)');
    console.log('     frames in three seconds: '+calm+' calm, '+(f1-f0)+' under flood');
    assert.ok(f1-f0>=calm*0.7&&f1-f0>=45,'frames kept coming during the flood: '+(f1-f0)+' in three seconds, '+calm+' when calm');
    await G.eq('[room.mcount,net.dropped,net.checks<=3,netN]',[0,1,true,1],'no forged member, the relay was dropped after three bad signatures, the honest relay is still there');
    await G.eq('[toastMsg===tr("onDropped"),errN]',[true,0]);
    await H.run('roomEnter("'+code+'",true);true');
    await G.until('room.mcount===1&&!!room.hostPk',15000);
    await G.run('state="room";true');await H.run('menuT=0;roomAct(0);true');
    await G.until('state==="battle"&&battle.mode==="room"',15000);
    await G.check();await H.check();await G.close();await H.close();targets.clear();
  });
  await part('SEARCH: a flood of forged build messages does not hide a real build or hang the search',async()=>{
    const G=await mk(Q),F=await mk(QH);
    await F.run('save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;state="online";shareBuild();true');
    const code=await F.run('info.code+(info.chk||"")'),c5=code.slice(0,5);await sleep(300);TILE=await F.run('MW*6+6');
    const fake='0'+String((+c5.slice(1)+1)%10000).padStart(4,'0');
    for(const c of [c5,fake])targets.set('tst1-b-'+c,()=>forge([['d','tst1:b:'+c],['t','tst1-b-'+c]],buildMsg(c)));
    const f0=await G.run('frame'),t0=Date.now();
    await G.search('visit',fake);const took=Date.now()-t0,f1=await G.run('frame');
    assert.ok(took<9000,'the search ended in '+took+' ms');assert.ok(f1-f0>=took/1000*20,'frames kept coming: '+(f1-f0));
    await G.eq('[state,info.title,net.dropped]',['info','Nothing found for that code.',1]);
    await G.close();
    const G2=await mk(Q);await G2.search('visit',c5);
    await G2.eq('[state,info&&info.title,net.dropped]',['info','Short code',1],'the real build is the only candidate while the flood runs');
    await G2.run('state="online";true');await G2.search('visit',code,{yes:true});await G2.eq('[state,!!visiting]',['play',true]);
    await G2.check();await G2.close();await F.close();targets.clear();
  });
  await part('SONG: no signature check runs during a song; the waiting ones run afterwards',async()=>{
    const G=await mk(Q),H=await mk(QH);const code='42424';
    await H.run('roomEnter("'+code+'",true);true');await G.run('roomEnter("'+code+'",false);true');
    await G.until('room.mcount===1&&!!room.hostPk');await H.until('room.mcount===1');
    await H.run('menuT=0;roomAct(0);true');await G.until('state==="battle"&&battle.mode==="room"');
    const before=await G.run('net.checks');
    targets.set('tst1-r-'+code,()=>forge([['d','tst1:r:'+code],['t','tst1-r-'+code]],roomMsg));
    await H.run('battle.score=321;true');
    await sleep(3500);
    await G.eq('[net.checks,state,net.dropped]',[before,'battle',0],'nothing was checked during the song');
    assert.ok(await G.run('net.pending("room")')>0,'checks are waiting');
    await G.until('roomList().some(function(m){return !m.me&&m.s===321;})',12000);   // the host already in the list is still shown live
    await G.run(win);await G.until('state!=="battle"');
    await G.until('net.dropped===1',10000);await G.eq('[net.checks>'+before+',room.mcount]',[true,1],'afterwards the waiting checks ran and the forged members were refused');
    await G.check();await H.check();await G.close();await H.close();targets.clear();
  });
  await part('SCORES: forged top scores on the leaderboard go through the same queue, the relay is dropped and the real score is shown',async()=>{
    const G=await mk(Q),H=await mk(QH);
    await H.run('save.done[CHARTS[0].id]=1;save.best=save.best||{};startBattle(CHARTS[0],"free");battle.notes.forEach(function(n){n.hit=1;});battle.score=1234;battle.t0=clock()-battle.end-1;updateBattle();battle=null;state="play";true');
    const pk=await H.run('BTGNet.pubKey(save.sk)'),song=await H.run('CHARTS[0].id'),top=await H.run('maxScore(CHARTS[0])');await sleep(300);
    // 60 keys, each sent again and again with a newer date and the highest score the song allows.
    const keys=[];for(let i=0;i<60;i++)keys.push(realPk());let turn=0;
    targets.set('tst1-s-'+song,()=>{const k=keys[turn++%60];return forgeAs(k,[['d','tst1:s:'+song],['t','tst1-s-'+song]],JSON.stringify({v:1,n:1,l:[0,1,0,0,0],p:0,s:top}),now()-30+Math.floor(turn/60)%80);});
    // every signature check the page asks for directly, outside the queue of the client
    await G.run('window.__direct=0;(function(){var v=BTGNet.verifyEvent;BTGNet.verifyEvent=function(e){window.__direct++;return v(e);};})();true');
    const b0=await G.run('frame');await sleep(1500);const calm=(await G.run('frame')-b0)*2;
    const s0=sentN;await G.run('lbI=0;lbOff=false;lbOpen();true');const f0=await G.run('frame');await sleep(3000);const f1=await G.run('frame');
    assert.ok(sentN-s0>20,'the flood ran ('+(sentN-s0)+' forged scores)');
    console.log('     frames in three seconds: '+calm+' calm, '+(f1-f0)+' with forged scores');
    assert.ok(f1-f0>=calm*0.7&&f1-f0>=45,'frames kept coming: '+(f1-f0)+' in three seconds, '+calm+' when calm');
    await G.until('lbRows.length===1',10000);
    await G.eq('[lbRows[0].pk,lbRows[0].s,net.dropped,netN,window.__direct,net.checks<=5]',[pk,1234,1,1,0,true],'only the real score is listed; the relay was dropped after three bad signatures; no check ran outside the queue');
    await G.eq('JSON.stringify(net.out)','{"0":"badsig"}');
    // A score dated ahead of now, under the real player's key, cannot hide the real score either.
    await G.run('lbAct(2);true');const G3=await mk(Q);
    targets.clear();await G3.run('lbI=0;lbOff=false;lbOpen();true');await sleep(300);
    assert.ok(inject('tst1-s-'+song,forgeAs(pk,[['d','tst1:s:'+song],['t','tst1-s-'+song]],JSON.stringify({v:1,n:1,l:[0,1,0,0,0],p:0,s:top}),now()+800))>=1);
    await G3.until('lbRows.length===1',10000);await sleep(1200);
    await G3.eq('[lbRows.length,lbRows[0].pk,lbRows[0].s,net.dropped]',[1,pk,1234,0]);
    await G.check();await H.check();await G3.check();await G.close();await H.close();await G3.close();targets.clear();
  });
  await part('ROOM: an unchecked message under the host\'s key cannot stop a guest from following the host',async()=>{
    const G=await mk(Q),H=await mk(QH);const code='64646',tag='tst1-r-'+code;
    await H.run('roomEnter("'+code+'",true);true');await G.run('roomEnter("'+code+'",false);true');
    await G.until('room.mcount===1&&!!room.hostPk');const hostPk=await H.run('BTGNet.pubKey(save.sk)');
    const fake=(at,s)=>forgeAs(hostPk,[['d','tst1:r:'+code],['t',tag]],JSON.stringify({v:1,n:0,l:[0,1,0,0,0],p:0,h:0,g:0,st:'lobby',c:0,s}),at);
    assert.ok(inject(tag,fake(now()+840,0))>=1,'a forged message dated 14 minutes ahead, not marked as host, with a rubbish signature');
    assert.ok(inject(tag,fake(now()+50,0))>=1,'and one dated 50 seconds ahead');
    await sleep(400);
    await G.eq('[room.members["'+hostPk+'"].o.at<='+(now()+5)+',room.members["'+hostPk+'"].v.at>'+(now()+30)+',net.dropped]',[true,true,0],'the unchecked message may change what is drawn, never the last checked message');
    await G.run('state="room";true');await H.run('menuT=0;roomAct(0);true');
    await G.until('state==="battle"&&battle.mode==="room"',15000);
    await G.check();await H.check();await G.close();await H.close();
  });
  await part('HONEST: two players on the honest relay play a room, a challenge and a build; no relay is dropped',async()=>{
    const A=await mk(QH),B=await mk(QH);const code='53535';
    await A.run('roomEnter("'+code+'",true);true');await B.run('roomEnter("'+code+'",false);true');
    await A.until('room.mcount===1');await B.until('room.mcount===1&&!!room.hostPk');
    await A.run('menuT=0;roomAct(0);true');await B.until('state==="battle"&&battle.mode==="room"');
    await A.run(win.replace('900','910'));await B.run(win.replace('900','820'));
    for(const x of [A,B]){await x.until('!!room&&room.st==="done"&&roomList().length===2&&roomList().every(function(m){return m.st==="done";})',20000);
      assert.deepEqual((await x.run('roomList().map(function(m){return m.s;})')).sort(),[820,910],'both see both scores');}
    await A.run('battle=null;roomLeave();true');await B.run('battle=null;roomLeave();true');
    await A.run('save.best=save.best||{};save.best[CHARTS[0].id]=555;lbI=0;lbOff=false;state="lb";lbAct(1);true');const cc=await A.run('info.code+(info.chk||"")');await sleep(300);
    await B.search('chal',cc);await B.eq('[state,info.lines[0].indexOf("555")>=0]',['info',true]);
    await B.run('state="online";save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;shareBuild();true');const bc=await B.run('info.code+(info.chk||"")');await sleep(300);
    await A.run('state="online";true');await A.search('visit',bc,{yes:true});await A.eq('[state,!!visiting]',['play',true]);
    for(const x of [A,B]){await x.eq('[net.dropped,net.droppedAt,netN]',[0,0,1]);await x.check();}
    for(const lang of ['en','et']){await A.run('setLang("'+lang+'");true');assert.ok(await A.run('tw(tr("onDropped"),13)')<900,lang+': the status line fits');
      await A.eq('L.'+lang+'.onDropped.length>10&&L.en.onDropped!==L.et.onDropped',true);}
    await A.close();await B.close();
  });
 }catch(e){T.failed.push('crashed');console.log('FAIL crashed',e&&e.stack||e);}
 await browser.close();await relay.stop();wss.close();
 console.log(T.failed.length?'ROOM FLOOD FAIL: '+T.failed.join('; '):'ROOM FLOOD OK');process.exit(T.failed.length?1:0);
})();
