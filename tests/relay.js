// Minimal NIP-01 test relay: verifies ids and signatures, stores addressable events, serves kinds/#t/since/limit filters, honours deletion requests.
const {WebSocketServer}=require('ws');const crypto=require('crypto');const {schnorr}=require('@noble/curves/secp256k1.js');
const port=+process.argv[2]||7777;const wss=new WebSocketServer({port});const store=new Map();const stats={ok:0,bad:0,perKey:{}};
function match(f,e){if(f.kinds&&!f.kinds.includes(e.kind))return false;if(f.since&&e.created_at<f.since)return false;
  for(const k of Object.keys(f))if(k[0]==='#'){const vals=e.tags.filter(t=>t[0]===k[1]).map(t=>t[1]);if(!f[k].some(v=>vals.includes(v)))return false;}return true;}
wss.on('connection',ws=>{ws.subs={};ws.on('message',raw=>{let m;try{m=JSON.parse(raw);}catch(e){return;}
  if(m[0]==='EVENT'){const e=m[1];let good=false;
    try{const id=crypto.createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]),'utf8').digest('hex');
      good=id===e.id&&schnorr.verify(Buffer.from(e.sig,'hex'),Buffer.from(e.id,'hex'),Buffer.from(e.pubkey,'hex'))&&Math.abs(e.created_at-Date.now()/1000)<900;}catch(x){}
    if(!good){stats.bad++;ws.send(JSON.stringify(['OK',e&&e.id,false,'invalid: bad event']));return;}
    stats.ok++;stats.perKey[e.pubkey]=(stats.perKey[e.pubkey]||0)+1;
    // Deletion request (kind 5): remove the stored events named by 'a' tags, only the sender's own and none newer than the request. The request is not stored.
    if(e.kind===5){for(const t of e.tags)if(t[0]==='a'&&typeof t[1]==='string'&&t[1].startsWith('30078:'+e.pubkey+':')){const old=store.get(t[1]);if(old&&old.pubkey===e.pubkey&&old.created_at<=e.created_at)store.delete(t[1]);}
      ws.send(JSON.stringify(['OK',e.id,true,'']));return;}
    const d=(e.tags.find(t=>t[0]==='d')||[])[1];store.set(e.kind+':'+e.pubkey+':'+d,e);
    ws.send(JSON.stringify(['OK',e.id,true,'']));
    for(const c of wss.clients)for(const sid of Object.keys(c.subs||{}))if(match(c.subs[sid],e))c.send(JSON.stringify(['EVENT',sid,e]));
  }else if(m[0]==='REQ'){const f=m[2];ws.subs[m[1]]=f;let evs=[...store.values()].filter(e=>match(f,e)).sort((a,b)=>b.created_at-a.created_at);
    if(f.limit)evs=evs.slice(0,f.limit);for(const e of evs)ws.send(JSON.stringify(['EVENT',m[1],e]));ws.send(JSON.stringify(['EOSE',m[1]]));
  }else if(m[0]==='CLOSE'){delete ws.subs[m[1]];}});});
process.on('SIGTERM',()=>{console.log(JSON.stringify({ok:stats.ok,bad:stats.bad,keys:Object.keys(stats.perKey).length,maxPerKey:Math.max(0,...Object.values(stats.perKey))}));process.exit(0);});
console.log('relay up',port);
