// Checks that a relay sending fake messages cannot freeze the game: cheap rejection, a budgeted queue for signature checks,
// and dropping a relay that keeps sending rubbish. Everything runs on localhost: a hostile socket server in this process
// and tests/relay.js as the honest relay. BTG_NET may name another net.js (an older build) to compare against.
const path=require('path');
const N=require(process.env.BTG_NET?path.resolve(process.env.BTG_NET):'../net.js');
const {WebSocketServer,WebSocket}=require('ws');const {spawn}=require('child_process');const crypto=require('crypto');
const {schnorr}=require('@noble/curves/secp256k1.js');
const [HP,RP]=require('./ports.js').freePorts(2),HOST='ws://localhost:'+HP,HONEST='ws://localhost:'+RP;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const now=()=>Math.floor(Date.now()/1000);
let bad=0;const fail=m=>{bad++;console.log('FAIL',m);};const pass=m=>console.log('ok  ',m);
const expect=(c,m)=>{if(c)pass(m);else fail(m);};
const hex=n=>crypto.randomBytes(n).toString('hex');
const realPk=()=>Buffer.from(schnorr.getPublicKey(crypto.randomBytes(32))).toString('hex');
// A forged event: the id is right (one hash), the signature is rubbish. No signing key is needed to make one.
function forge(pk,tags,content,at,kind){
  const e={pubkey:pk||realPk(),created_at:at||now(),kind:kind||30078,tags,content};
  e.id=crypto.createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]),'utf8').digest('hex');
  e.sig=hex(64);return e;
}
const roomMsg=JSON.stringify({v:1,n:0,l:[0,1,0,0,0],p:0,h:0,g:0,st:'lobby',c:0,s:0});
const roomTags=c=>[['d','tst:r:'+c],['t','tst-r-'+c]];
// The hostile relay: what it does with a subscription is set per test.
let onReq=()=>{};
const wss=new WebSocketServer({port:HP});
wss.on('connection',ws=>ws.on('message',raw=>{let m;try{m=JSON.parse(raw);}catch(e){return;}if(m[0]==='REQ')onReq(ws,m[1],m[2]);}));
const send=(ws,sid,e)=>{if(ws.readyState===1)ws.send(JSON.stringify(['EVENT',sid,e]));};
// The game's side, in small: ask for a check from the subscription callback, pump once a frame.
// An older net.js has no queue; there the game checked at once, inside the socket handler.
function ask(c,ev,s,id,cb){if(c.check)return c.check(ev,s,id,cb);cb(N.verifyEvent(ev));return true;}
function frames(c,rest){
  const st={maxGap:0,last:Date.now(),timer:null};
  st.timer=setInterval(()=>{const t=Date.now();st.maxGap=Math.max(st.maxGap,t-st.last);st.last=t;if(c.pump)c.pump(rest||5);},16);
  return st;
}
function client(urls){const c=new N.Client(urls,WebSocket);c.drops=[];c.ondrop=(u,why)=>c.drops.push(why);c.connect();return c;}
const checksOf=c=>c.checks||0;
(async()=>{
  const relay=spawn(process.execPath,[path.join(__dirname,'relay.js'),String(RP)],{stdio:['ignore','pipe','inherit']});
  await new Promise(r=>relay.stdout.once('data',r));
  try{
    // The cost of one check on a forged event, measured here.
    let t0=Date.now();for(let i=0;i<5;i++)N.verifyEvent(forge(null,roomTags('00000'),roomMsg));
    const cost=Math.max(1,(Date.now()-t0)/5);
    console.log('one signature check costs about',cost.toFixed(1),'ms here');

    // A. Room flood: 2000 forged room messages from 2000 keys.
    {const pool=[];for(let i=0;i<2000;i++)pool.push(JSON.stringify(['EVENT','',forge(null,roomTags('11111'),roomMsg)]));
     onReq=(ws,sid)=>{for(const m of pool)ws.send(m.replace('["EVENT",""','["EVENT",'+JSON.stringify(sid)));};
     const c=client([HOST]);let res=[],runs=0;const real=N.verifyEvent;
     const f=frames(c);
     c.sub('room',{kinds:[30078],'#t':['tst-r-11111'],since:now()-45},(ev,s)=>{runs++;ask(c,ev,s,'room',ok=>res.push(ok));},null,{max:400});
     await sleep(2500);clearInterval(f.timer);
     expect(checksOf(c)<=3&&runs<=300,'A: a flood of 2000 forged room messages costs at most 3 signature checks (ran '+checksOf(c)+', callback saw '+runs+')');
     expect(c.checks!==undefined&&res.length<=16&&res.every(x=>x===false),'A: no forged message passed; what still waited when the relay was dropped was answered "no" without a check ('+res.length+' answers)');
     expect(c.dropped===1&&c.drops.length===1&&c.drops[0]==='badsig','A: the relay was dropped once, for bad signatures ('+JSON.stringify(c.drops)+')');
     expect(c.openCount()===0,'A: the dropped relay is closed');
     expect(f.maxGap<6*cost+250,'A: the longest pause between frames stayed short ('+f.maxGap+' ms, one check '+cost.toFixed(1)+' ms)');
     await sleep(2500);expect(c.openCount()===0,'A: the dropped relay is not connected again');
     c.close();}

    // B. An honest relay is not starved while the hostile one floods.
    {let flood=null;onReq=(ws,sid)=>{flood=setInterval(()=>{for(let i=0;i<100;i++)send(ws,sid,forge(null,roomTags('22222'),roomMsg));},100);ws.on('close',()=>clearInterval(flood));};
     const c=client([HOST,HONEST]);let got=null,t1=0;const f=frames(c);
     await sleep(300);
     c.sub('room',{kinds:[30078],'#t':['tst-r-22222'],since:now()-45},(ev,s)=>{ask(c,ev,s,'room',ok=>{if(ok&&!got){got=ev;t1=Date.now();}});},null,{max:400});
     await sleep(150);
     const c2=new N.Client([HONEST],WebSocket);c2.connect();await sleep(200);
     const sk=N.randomKeyHex(),ev=N.makeEvent(sk,30078,roomTags('22222'),roomMsg),tp=Date.now();c2.publish(ev);
     for(let i=0;i<40&&!got;i++)await sleep(50);
     expect(!!got&&got.id===ev.id&&t1-tp<2000,'B: a real room message through the honest relay arrives and passes within 2 s'+(got?' ('+(t1-tp)+' ms)':''));
     await sleep(600);
     expect(c.openCount()===1,'B: afterwards only the honest relay is in use ('+c.openCount()+' open)');
     clearInterval(f.timer);clearInterval(flood);c.close();c2.close();}

    // C. A forged copy with the real id must not hide the real message.
    {const sk=N.randomKeyHex(),ev=N.makeEvent(sk,30078,roomTags('33333'),roomMsg);
     const twin=JSON.parse(JSON.stringify({id:ev.id,pubkey:ev.pubkey,created_at:ev.created_at,kind:ev.kind,tags:ev.tags,content:ev.content,sig:hex(64)}));
     onReq=(ws,sid)=>send(ws,sid,twin);
     const c=client([HOST,HONEST]);let okd=0,badN=0;const f=frames(c);
     await sleep(300);
     c.sub('room',{kinds:[30078],'#t':['tst-r-33333'],since:now()-45},(e,s)=>{ask(c,e,s,'room',ok=>{if(ok)okd++;else badN++;});},null,{max:400});
     await sleep(300);
     const c2=new N.Client([HONEST],WebSocket);c2.connect();await sleep(200);c2.publish(ev);
     await sleep(900);clearInterval(f.timer);
     expect(okd===1,'C: the real message is still delivered and passes after a forged twin with the same id (passed '+okd+', failed '+badN+')');
     c.close();c2.close();}

    // D. Messages that do not fit the question cost no signature check at all.
    {const big=JSON.stringify({v:1,n:0,l:[0,1,0,0,0],x:'y'.repeat(5000)});const same=forge(null,roomTags('44444'),roomMsg);
     let stage=0,sock=null,sidNow='';
     onReq=(ws,sid,f)=>{sock=ws;sidNow=sid;
       if(f.limit){for(let i=0;i<50;i++)send(ws,sid,forge(null,[['d','tst:b:44444'],['t','tst-b-44444']],roomMsg));return;}
       for(let i=0;i<5;i++)send(ws,sid,forge(null,roomTags('44444'),roomMsg,0,1));             // another kind
       for(let i=0;i<5;i++)send(ws,sid,forge(null,roomTags('99999'),roomMsg));                 // another tag
       for(let i=0;i<5;i++)send(ws,sid,forge(null,roomTags('44444'),big));                     // far too long for a room message
       for(let i=0;i<5;i++)send(ws,sid,forge(null,roomTags('44444'),roomMsg,now()-3600));      // older than asked for: no strike
       for(let i=0;i<500;i++)send(ws,sid,same);};                                              // one message 500 times
     const c=client([HOST]);let calls=0;await sleep(300);
     c.sub('room',{kinds:[30078],'#t':['tst-r-44444'],since:now()-45},(e,s)=>{calls++;ask(c,e,s,'room',()=>{});},null,{max:400});
     await sleep(500);
     expect(calls===1&&checksOf(c)===0&&(c.pending?c.pending('room'):-1)===1,'D: wrong kind, wrong tag, oversize and old messages reach nothing; 500 copies of one message count once (callbacks '+calls+')');
     expect(c.dropped===0&&c.strk[0].junk===10,'D: ten misfits (wrong kind, wrong tag) are counted and are not yet enough to drop the relay; a message that is only too long is no strike ('+c.strk[0].junk+')');
     c.unsub('room');let n2=0;await sleep(1100);
     c.sub('q',{kinds:[30078],'#t':['tst-b-44444'],limit:12},(e,s)=>{n2++;ask(c,e,s,'q',()=>{});});
     await sleep(500);
     expect(n2===12&&(c.pending?c.pending('q'):-1)<=12&&(c.cut?c.cut('q'):false)===true,'D: a relay that sends 50 stored messages for a limit of 12 gets 12 through, and the search knows the answer was cut ('+n2+')');
     for(let i=0;i<9;i++)send(sock,sidNow,forge(null,roomTags('44444'),roomMsg,0,1));
     await sleep(400);
     expect(c.dropped===0,'D: nineteen misfits keep the relay');
     send(sock,sidNow,forge(null,roomTags('44444'),roomMsg,0,1));
     await sleep(400);
     expect(c.dropped===1&&c.drops[0]==='junk'&&checksOf(c)===0,'D: twenty misfits drop the relay, still without one signature check ('+JSON.stringify(c.drops)+')');
     c.close();}

    // E. One key holds one place per relay, and the newest message is the one kept.
    {const pk=realPk(),base=now()-30;
     onReq=(ws,sid)=>{const order=[];for(let i=0;i<200;i++)order.push(i);order.sort(()=>Math.random()-0.5);for(const i of order)send(ws,sid,forge(pk,roomTags('55555'),JSON.stringify({v:1,n:0,l:[0,1,0,0,0],g:i,st:'lobby',c:0,s:0}),base+(i%20)));};
     const c=client([HOST]);await sleep(300);
     c.sub('room',{kinds:[30078],'#t':['tst-r-55555'],since:now()-45},(e,s)=>{ask(c,e,s,'room',()=>{});},null,{max:400});
     await sleep(500);
     expect(!!c.pending&&c.pending('room')===1&&c.vq[0].ev.created_at===base+19,'E: 200 forged messages under one key take one place in the queue, holding the newest');
     c.close();}

    // F. A relay that stays over 300 messages a second is dropped; one big burst is not.
    {let t=null;onReq=(ws,sid,f)=>{
       if(f['#t'][0]==='tst-v-burst'){for(let i=0;i<500;i++)send(ws,sid,forge(null,[['d','tst:v:d10'],['t','tst-v-burst']],roomMsg));return;}
       t=setInterval(()=>{for(let i=0;i<40;i++)send(ws,sid,forge(null,roomTags('66666'),roomMsg));},100);ws.on('close',()=>clearInterval(t));};
     const c=client([HOST]);await sleep(300);let n=0;
     c.sub('vote',{kinds:[30078],'#t':['tst-v-burst']},()=>{n++;});
     await sleep(2500);
     expect(c.dropped===0&&n===300,'F: one burst of 500 messages is cut to 300 and the relay is kept ('+n+')');
     c.unsub('vote');
     c.sub('room',{kinds:[30078],'#t':['tst-r-66666'],since:now()-45},()=>{},null,{max:400});
     await sleep(7500);clearInterval(t);
     expect(c.dropped===1&&c.drops[0]==='flood','F: 400 messages a second for more than five seconds drops the relay ('+JSON.stringify(c.drops)+')');
     c.close();}

    // G. The budget: never two checks closer than max(40 ms, 5 x the cost of one), and an empty pump is free.
    {const evs=[];for(let i=0;i<10;i++)evs.push(N.makeEvent(N.randomKeyHex(),30078,roomTags('77777'),roomMsg));
     onReq=(ws,sid)=>{for(const e of evs)send(ws,sid,e);};
     const c=client([HOST]);await sleep(300);let okN=0,early=0,lastEnd=0,minGap=1e9;
     c.sub('room',{kinds:[30078],'#t':['tst-r-77777'],since:now()-45},(e,s)=>{ask(c,e,s,'room',ok=>{if(ok)okN++;});},null,{max:400});
     await sleep(300);
     if(c.pump){
       await new Promise(done=>{const t=setInterval(()=>{
         const need=Math.max(40,c.vCost*5),before=Date.now();
         if(c.pump(5)){if(lastEnd){minGap=Math.min(minGap,before-lastEnd);if(before-lastEnd<need-1)early++;}lastEnd=c.vLast;}
         if(okN>=10||Date.now()-lastEnd>4000&&lastEnd){clearInterval(t);done();}},5);});
       const t1=process.hrtime.bigint();for(let i=0;i<1000;i++)c.pump(5);const each=Number(process.hrtime.bigint()-t1)/1e6/1000;
       expect(okN===10&&early===0&&minGap>=40,'G: ten real messages pass, never two checks closer than the budget allows (smallest gap '+minGap+' ms)');
       expect(each<0.05,'G: pump with nothing waiting returns at once ('+each.toFixed(4)+' ms)');
     }else fail('G: this net.js has no budgeted queue');
     c.close();}

    // H. A closed subscription or a closed client runs no waiting check.
    {onReq=(ws,sid)=>{for(let i=0;i<10;i++)send(ws,sid,forge(null,roomTags('88888'),roomMsg));};
     for(const how of ['unsub','close']){
       const c=client([HOST]);await sleep(300);let cbs=0;
       c.sub('room',{kinds:[30078],'#t':['tst-r-88888'],since:now()-45},(e,s)=>{ask(c,e,s,'room',()=>{cbs++;});},null,{max:400});
       await sleep(300);
       const queued=c.pending?c.pending('room'):-1;
       if(how==='unsub')c.unsub('room');else c.close();
       for(let i=0;i<10;i++){if(c.pump)c.pump(5);await sleep(60);}
       expect(queued===10&&cbs===0&&checksOf(c)===0&&c.dropped===0,'H: after '+how+' the ten waiting checks never run');
       c.close();}}

    // I. Old call shapes still work, and a message that claims to be checked is still checked.
    {const c=client([HONEST]);await sleep(300);let got=[];
     c.sub('old',{kinds:[30078],'#t':['tst-r-99999']},function(ev){got.push(ev);},function(){got.push('eose');});
     const ev=N.makeEvent(N.randomKeyHex(),30078,roomTags('99999'),roomMsg);c.publish(ev);await sleep(400);
     expect(got[0]==='eose'&&got.length===2&&got[1].id===ev.id&&N.verifyEvent(got[1])===true,'I: sub() with four arguments and a one-argument callback still receives real messages');
     const f=forge(ev.pubkey,ev.tags,ev.content);f._ok=true;f._vt={};
     expect(N.verifyEvent(f)===false,'I: a message that arrives marked as checked is still rejected');
     c.close();}

    // J. A stranger sends long, correctly signed room messages through the honest relay. The relay did nothing wrong and must be kept.
    {const c=client([HONEST]);let calls=0,okN=0;const f=frames(c);await sleep(300);
     c.sub('room',{kinds:[30078],'#t':['tst-r-12121'],since:now()-45},(e,s)=>{calls++;ask(c,e,s,'room',ok=>{if(ok)okN++;});},null,{max:400});
     await sleep(150);
     const c2=new N.Client([HONEST],WebSocket);c2.connect();await sleep(200);
     const long=JSON.stringify({v:1,n:0,l:[0,1,0,0,0],p:0,h:0,g:0,st:'lobby',c:0,s:0,x:'y'.repeat(450)}),sk=N.randomKeyHex();
     for(let i=0;i<30;i++){c2.publish(N.makeEvent(sk,30078,[['d','tst:r:12121x'+i],['t','tst-r-12121']],long));await sleep(15);}
     await sleep(500);
     expect(c2.accepted===30,'J: the honest relay took all 30 long messages from the stranger ('+c2.accepted+')');
     expect(c.dropped===0&&c.openCount()===1&&c.strk[0].junk===0&&calls===0,'J: 30 signed messages that are too long for a room are ignored: no strike, the honest relay is kept (dropped '+c.dropped+', strikes '+c.strk[0].junk+', callbacks '+calls+')');
     c2.publish(N.makeEvent(N.randomKeyHex(),30078,roomTags('12121'),roomMsg));
     for(let i=0;i<40&&!okN;i++)await sleep(50);
     expect(okN===1&&c.dropped===0,'J: and a real room message still arrives afterwards');
     clearInterval(f.timer);c.close();c2.close();}

    // K. A flood of frames that are not events (empty lists, notices, text that is not JSON) is counted like any other,
    //    is not even parsed once over the limit, and gets the relay dropped.
    {for(const kind of ['[]','["NOTICE","hello"]','not json at all']){
       let t=null;onReq=(ws)=>{t=setInterval(()=>{for(let i=0;i<200;i++)if(ws.readyState===1)ws.send(kind);},100);ws.on('close',()=>clearInterval(t));};
       const c=client([HOST]);await sleep(300);
       const real=JSON.parse;let parses=0;JSON.parse=function(){parses++;return real.apply(JSON,arguments);};
       c.sub('room',{kinds:[30078],'#t':['tst-r-13131'],since:now()-45},()=>{},null,{max:400});
       await sleep(3000);const early=parses;await sleep(4500);JSON.parse=real;clearInterval(t);
       expect(early<=1300,'K: 2000 frames a second of '+JSON.stringify(kind)+': at most 300 a second are read ('+early+' in three seconds)');
       expect(c.dropped===1&&c.drops[0]==='flood','K: and the relay is dropped after five seconds ('+JSON.stringify(c.drops)+')');
       c.close();}}

    // L. A search can tell whether every relay has sent its "end of stored" mark.
    {let held=null;onReq=(ws,sid)=>{held=()=>ws.send(JSON.stringify(['EOSE',sid]));};
     const c=client([HOST,HONEST,'ws://localhost:1']);await sleep(400);
     c.sub('q',{kinds:[30078],'#t':['tst-b-14141'],limit:40},()=>{},()=>{});
     await sleep(400);
     expect(typeof c.silent==='function'&&c.silent('q',true)===1&&c.silent('q')===2,'L: one connected relay has not answered yet, and one relay is down ('+(c.silent?c.silent('q',true)+','+c.silent('q'):'no silent()')+')');
     held();await sleep(300);
     expect(!!c.silent&&c.silent('q',true)===0&&c.silent('q')===1,'L: after the late mark only the relay that is down is still missing');
     c.unsub('q');expect(!!c.silent&&c.silent('q')===0,'L: a closed search reports nothing');
     c.close();}
  }catch(e){fail('crashed: '+(e&&e.stack||e));}
  relay.kill();wss.close();
  console.log(bad?'FLOOD FAIL':'FLOOD OK');process.exit(bad?1:0);
})();
