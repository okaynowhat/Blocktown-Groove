// Checks the client backs off when a relay answers rate-limited, and stops writing after repeated refusals.
const N=require('../net.js');const {WebSocketServer,WebSocket}=require('ws');
const wss=new WebSocketServer({port:7781});let got=0;const mode={v:'rate'};
wss.on('connection',ws=>ws.on('message',raw=>{const m=JSON.parse(raw);if(m[0]==='EVENT'){got++;ws.send(JSON.stringify(['OK',m[1].id,false,mode.v==='rate'?'rate-limited: slow down':'blocked: no']));}}));
(async()=>{
  const sk=N.randomKeyHex();const c=new N.Client(['ws://localhost:7781'],WebSocket);c.connect();await new Promise(r=>setTimeout(r,400));
  c.publish(N.makeEvent(sk,30078,[['d','a']],'{}'));await new Promise(r=>setTimeout(r,200));
  const sent1=c.publish(N.makeEvent(sk,30078,[['d','b']],'{}'));
  console.log('rate-limited: relay got',got,'next publish sent to',sent1,'relays; slowAt set',c.slowAt>0);
  const ok1=got===1&&sent1===0;
  c.close();await new Promise(r=>setTimeout(r,100));
  mode.v='blocked';got=0;const c2=new N.Client(['ws://localhost:7781'],WebSocket);c2.connect();await new Promise(r=>setTimeout(r,400));
  for(let i=0;i<8;i++){c2.publish(N.makeEvent(sk,30078,[['d','x'+i]],'{}'));await new Promise(r=>setTimeout(r,80));}
  console.log('refusing relay: got',got,'of 8 (expect 5, then the client stops)');
  console.log(ok1&&got===5?'BACKOFF OK':'BACKOFF FAIL');c2.close();wss.close();process.exit(0);
})();
