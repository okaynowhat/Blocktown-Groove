// Real-relay check: for each relay, publish game-shaped events and confirm acceptance, read-back, live delivery and replacement.
const N=require('../net.js');const WebSocket=require('ws');const {HttpsProxyAgent}=require('https-proxy-agent');
const agent=process.env.HTTPS_PROXY?new HttpsProxyAgent(process.env.HTTPS_PROXY):undefined;
const relays=['wss://relay.primal.net','wss://relay.ditto.pub','wss://relay.coinos.io'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function conn(url){return new Promise((res,rej)=>{const ws=new WebSocket(url,{agent});const st={ws,msgs:[],ok:{},ev:{},eose:{},closed:{},notice:[]};
  ws.on('open',()=>res(st));ws.on('error',e=>rej(e));
  ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch(e){return}if(m[0]==='OK')st.ok[m[1]]=[m[2],m[3]];else if(m[0]==='EVENT')(st.ev[m[1]]=st.ev[m[1]]||[]).push(m[2]);else if(m[0]==='EOSE')st.eose[m[1]]=Date.now();else if(m[0]==='CLOSED')st.closed[m[1]]=m[2];else if(m[0]==='NOTICE')st.notice.push(m[1]);});
  setTimeout(()=>{if(ws.readyState===WebSocket.CONNECTING){ws.terminate();rej(new Error('connect timeout'));}},15000).unref();});}
const base={v:1,n:3,l:[0,1,0,0,0],p:0};
(async()=>{
const out=[];
for(const url of relays){
  // Relays can mirror one another. Isolate each probe so an earlier relay's
  // events cannot end the wait for this relay's live subscription.
  const run='t'+Date.now().toString(36)+'-'+relays.indexOf(url);
  const r={relay:url.replace('wss://','')};
  try{
    const t0=Date.now();const a=await conn(url),b=await conn(url);r.connectMs=Date.now()-t0;
    const skA=N.randomKeyHex(),skB=N.randomKeyHex();const tagT='btgtest-'+run;
    // B subscribes live first
    b.ws.send(JSON.stringify(['REQ','live',{kinds:[30078],'#t':[tagT],since:Math.floor(Date.now()/1000)-30}]));
    for(let i=0;i<50&&!b.eose.live&&!b.closed.live;i++)await sleep(100);
    if(b.closed.live)throw new Error('Subscription closed: '+b.closed.live);
    // A publishes a score-shaped addressable event
    const e1=N.makeEvent(skA,30078,[['d','btgtest:s:'+run],['t',tagT]],JSON.stringify(Object.assign({s:1000},base)));
    const t1=Date.now();a.ws.send(JSON.stringify(['EVENT',e1]));
    for(let i=0;i<40&&!a.ok[e1.id];i++)await sleep(100);
    r.accepted=a.ok[e1.id]?a.ok[e1.id][0]:'no reply';r.okMsg=a.ok[e1.id]?a.ok[e1.id][1]:'';r.okMs=a.ok[e1.id]?Date.now()-t1:null;
    for(let i=0;i<30&&!(b.ev.live||[]).some(e=>e.id===e1.id);i++)await sleep(100);
    r.liveDelivered=!!(b.ev.live&&b.ev.live.some(e=>e.id===e1.id));r.liveMs=r.liveDelivered?Date.now()-t1:null;
    // replacement: newer event with same d should replace
    await sleep(1100);const e2=N.makeEvent(skA,30078,[['d','btgtest:s:'+run],['t',tagT]],JSON.stringify(Object.assign({s:2000},base)));
    a.ws.send(JSON.stringify(['EVENT',e2]));for(let i=0;i<40&&!a.ok[e2.id];i++)await sleep(100);
    // two tags + second author (gallery-style), then stored read-back from a fresh connection
    const e3=N.makeEvent(skB,30078,[['d','btgtest:b:'+run],['t',tagT],['t','btgtest-gallery-'+run]],JSON.stringify(Object.assign({d:0,m:[[100,4],[101,13]],k:'12345'},base)));
    b.ws.send(JSON.stringify(['EVENT',e3]));for(let i=0;i<40&&!b.ok[e3.id];i++)await sleep(100);r.secondAccepted=b.ok[e3.id]?b.ok[e3.id][0]:'no reply';
    await sleep(700);const c=await conn(url);
    c.ws.send(JSON.stringify(['REQ','q1',{kinds:[30078],'#t':[tagT],limit:50}]));c.ws.send(JSON.stringify(['REQ','q2',{kinds:[30078],'#t':['btgtest-gallery-'+run],limit:50}]));
    for(let i=0;i<50&&!(c.eose.q1&&c.eose.q2)&&!c.closed.q1;i++)await sleep(100);
    const got=(c.ev.q1||[]);r.readBack=got.length;r.buildReadBack=got.some(e=>e.id===e3.id);r.replaced=got.filter(e=>e.pubkey===e1.pubkey).length===1&&got.some(e=>e.id===e2.id);
    r.secondTagQuery=(c.ev.q2||[]).filter(e=>e.id===e3.id).length;r.closed=c.closed.q1||'';r.notices=a.notice.concat(b.notice,c.notice).slice(0,2);
    // pace test: 6 more events 3 s apart from one key (room-like), count accepted
    let acc=0,rej='';for(let i=0;i<6;i++){const e=N.makeEvent(skA,30078,[['d','btgtest:r:'+run],['t',tagT]],JSON.stringify(Object.assign({h:1,g:i,st:'lobby',c:0,s:i},base)));a.ws.send(JSON.stringify(['EVENT',e]));
      for(let j=0;j<30&&!a.ok[e.id];j++)await sleep(100);if(a.ok[e.id]&&a.ok[e.id][0])acc++;else rej=a.ok[e.id]?a.ok[e.id][1]:'no reply';await sleep(2700);}
    r.pacedAccepted=acc;
    r.paced='6 sent 3s apart: '+acc+' accepted'+(rej?' ('+rej+')':'');
    a.ws.close();b.ws.close();c.ws.close();
  }catch(e){r.error=e.message;}
  out.push(r);console.log(JSON.stringify(r));
}

const allPassed=out.every(r=>r.accepted===true && r.secondAccepted===true && r.liveDelivered &&
  r.replaced && r.buildReadBack && r.secondTagQuery===1 && r.pacedAccepted===6 && !r.closed && !r.error);
process.exit(allPassed?0:1);
})();
