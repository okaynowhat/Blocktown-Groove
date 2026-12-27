// Checks BTGNet.deliver, used for the deletion request: every relay gets the event over its own connection,
// each answer is reported honestly, and done is called exactly once. Three socket servers in this process, localhost only.
const path=require('path'),fs=require('fs');
const N=require(process.env.BTG_NET?path.resolve(process.env.BTG_NET):'../net.js');
const {WebSocketServer,WebSocket}=require('ws');const crypto=require('crypto');const {schnorr}=require('@noble/curves/secp256k1.js');
const PORTS=require('./ports.js').freePorts(4),SLOW=PORTS.pop(),URLS=PORTS.map(p=>'ws://localhost:'+p);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let bad=0;const expect=(c,m)=>{if(c)console.log('ok  ',m);else{bad++;console.log('FAIL',m);}};
const got=[[],[],[]],mode=['ok','ok','ok'],live=[new Set(),new Set(),new Set()];
function serve(i){
  const wss=new WebSocketServer({port:PORTS[i]});
  wss.on('connection',ws=>{live[i].add(ws);ws.on('close',()=>live[i].delete(ws));ws.on('message',raw=>{
    let m;try{m=JSON.parse(raw);}catch(e){return;}if(m[0]!=='EVENT')return;got[i].push(m[1]);const id=m[1].id;
    if(mode[i]==='ok')ws.send(JSON.stringify(['OK',id,true,'']));
    else if(mode[i]==='no')ws.send(JSON.stringify(['OK',id,false,'blocked: no']));
    else if(mode[i]==='hostile'){
      ws.send(JSON.stringify(['OK','f'.repeat(64),true,'']));      // an answer for another event
      ws.send(JSON.stringify(['OK',id,'true','']));                // not a real yes
      ws.send('x'.repeat(300000));                                 // far too long
      ws.send('{not json');
      ws.send(JSON.stringify(['OK',id,false,'first']));            // the first real answer counts
      ws.send(JSON.stringify(['OK',id,true,'']));
    }/* 'silent': no answer */
  });});
  return wss;
}
const run=(urls,ev,ms,WS)=>new Promise(res=>{let calls=0;const t0=Date.now();if(!N.deliver){res({list:null,calls:0,took:0});return;}
  N.deliver(urls,ev,ms,list=>{calls++;const took=Date.now()-t0;setTimeout(()=>res({list,calls,took}),250);},WS||WebSocket);});
const states=r=>r.list?r.list.map(x=>x.st):null;
const reset=()=>{for(const g of got)g.length=0;};
(async()=>{
  serve(0);serve(1);const third=serve(2);
  const sk=N.randomKeyHex(),pk=N.pubKey(sk),tags=[];
  for(let i=0;i<250;i++)tags.push(['a','30078:'+pk+':btg1:b:'+String(10000+i)]);tags.push(['k','30078']);
  const ev=N.makeEvent(sk,5,tags,'');
  try{
    // D1. Three relays that accept: each gets the event once.
    let r=await run(URLS,ev,3000);
    expect(JSON.stringify(states(r))==='["ok","ok","ok"]'&&r.calls===1&&got.every(g=>g.length===1&&g[0].id===ev.id),'D1: all three relays receive the deletion request once and done is called once ('+got.map(g=>g.length)+')');
    expect(r.took<1500,'D1: it ends as soon as every relay has answered ('+r.took+' ms)');
    // D6. What arrives is the same signed event, checked with another library.
    {const e=got[0][0]||{};let good=false;
     try{const id=crypto.createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]),'utf8').digest('hex');
       good=id===e.id&&schnorr.verify(Buffer.from(e.sig,'hex'),Buffer.from(e.id,'hex'),Buffer.from(e.pubkey,'hex'))&&e.kind===5&&e.content===''&&e.tags.filter(t=>t[0]==='a').every(t=>t[1].indexOf('30078:'+pk+':')===0);}catch(x){}
     expect(good,'D6: the delivered request is a valid kind 5 event with empty content that names only its own sender');}
    // D2. The old way, kept for comparison: publish right after connect reaches one relay only. The game must not use it any more.
    reset();
    {const c=new N.Client(URLS,WebSocket);c.connect();const sent=c.publish(ev);await sleep(800);c.close();
     const n=got.map(g=>g.length),src=fs.readFileSync(path.join(__dirname,'..','play.html'),'utf8');
     expect(sent===0&&n.reduce((a,b)=>a+b,0)===1,'D2: the old sequence (connect, then publish at once) still reaches only one relay of three ('+n+')');
     expect(src.indexOf('function forget(')<0&&src.indexOf('removal.publish')<0&&src.indexOf('BTGNet.deliver(')>0,'D2: play.html no longer uses the old sequence for the deletion request');}
    // D3. Silent, refusing and unreachable relays are told apart.
    reset();mode[0]='silent';mode[1]='no';await new Promise(res=>third.close(res));for(const w of live[2])w.terminate();
    r=await run(URLS,ev,600);
    expect(JSON.stringify(states(r))==='["sent","no","none"]'&&r.calls===1,'D3: no answer, a refusal and a closed port are reported as sent, no and none ('+JSON.stringify(states(r))+')');
    expect(r.took>=540&&r.took<=1500,'D3: it waits for the time given and no longer ('+r.took+' ms)');
    expect(live[0].size===0&&live[1].size===0,'D3: every connection is closed afterwards');
    // D4. A hostile relay cannot fake or flip the answer.
    reset();mode[0]='hostile';mode[1]='ok';
    r=await run(URLS.slice(0,2),ev,1500);
    expect(JSON.stringify(states(r))==='["no","ok"]'&&r.calls===1,'D4: answers for another event, a text "true", an oversized frame and broken JSON are ignored; the first real answer counts ('+JSON.stringify(states(r))+')');
    // D5. A relay that opens late, an empty list and a socket that cannot be made.
    reset();mode[0]='ok';
    {const slow=new WebSocketServer({port:SLOW,verifyClient:(info,cb)=>setTimeout(()=>cb(true),400)});let n=0;
     slow.on('connection',ws=>ws.on('message',raw=>{const m=JSON.parse(raw);n++;ws.send(JSON.stringify(['OK',m[1].id,true,'']));}));
     r=await run([URLS[0],'ws://localhost:'+SLOW],ev,3000);slow.close();
     expect(JSON.stringify(states(r))==='["ok","ok"]'&&n===1&&r.took>=380,'D5: a relay that opens only after 400 ms still gets the request ('+JSON.stringify(states(r))+', '+r.took+' ms)');}
    r=await run([],ev,500);
    expect(r.list&&r.list.length===0&&r.calls===1,'D5: an empty list ends at once with an empty report');
    r=await run([URLS[0]],ev,500,function(){throw new Error('no sockets here');});
    expect(JSON.stringify(states(r))==='["none"]'&&r.calls===1,'D5: a socket that cannot be made is reported as none');
  }catch(e){bad++;console.log('FAIL crashed',e&&e.stack||e);}
  console.log(bad?'DELIVER FAIL':'DELIVER OK');process.exit(bad?1:0);
})();
