const N=require('../net.js');const fs=require('fs');
const {schnorr}=require('@noble/curves/secp256k1.js');const crypto=require('crypto');
// sha256
let ok=true;
for(const s of ['','abc','õäöü 🎵',"x".repeat(1000)]){const a=N.toHex(N.sha256(N.utf8(s))),b=crypto.createHash('sha256').update(s,'utf8').digest('hex');if(a!==b){ok=false;console.log('SHA MISMATCH',s.slice(0,10));}}
console.log('sha256',ok?'OK':'FAIL');
// BIP340 vectors (signing ones have a secret key)
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').slice(1).map(l=>l.split(','));let n=0,pass=0;
for(const r of rows){const [idx,sk,pk,aux,msg,sig]=r;if(!sk||msg.length!==64)continue;n++;
  const p=N.pubKey(sk.toLowerCase()).toUpperCase(),s=N.toHex(N.schnorrSign(N.fromHex(msg),sk.toLowerCase(),N.fromHex(aux))).toUpperCase();
  if(p===pk&&s===sig)pass++;else console.log('vector',idx,'FAIL',p===pk,s===sig);}
console.log('BIP340 signing vectors',pass+'/'+n);
// random cross-check with noble
let good=0;const t0=Date.now();
for(let i=0;i<40;i++){const sk=N.randomKeyHex();const ev=N.makeEvent(sk,30078,[['d','x'+i],['t','test']],JSON.stringify({v:1,s:i,q:'a"b\\c\n'}));
  const id=crypto.createHash('sha256').update(JSON.stringify([0,ev.pubkey,ev.created_at,ev.kind,ev.tags,ev.content]),'utf8').digest('hex');
  if(id===ev.id&&Buffer.from(schnorr.getPublicKey(Buffer.from(sk,'hex'))).toString('hex')===ev.pubkey&&schnorr.verify(Buffer.from(ev.sig,'hex'),Buffer.from(ev.id,'hex'),Buffer.from(ev.pubkey,'hex')))good++;}
console.log('noble verify',good+'/40','avg ms per event',((Date.now()-t0)/40).toFixed(1));

// a message that arrives claiming it was already checked must still be checked
{const sk=N.randomKeyHex();const ev=N.makeEvent(sk,30078,[['d','x'],['t','test']],JSON.stringify({v:1,s:10}));
 const wire=JSON.parse(JSON.stringify({id:ev.id,pubkey:ev.pubkey,created_at:ev.created_at,kind:ev.kind,tags:ev.tags,content:ev.content,sig:ev.sig}));
 const forged=JSON.parse(JSON.stringify(wire));forged.content=forged.content.replace('"s":10','"s":99');forged._ok=true;forged._vt={};
 const okReal=N.verifyEvent(wire)===true&&N.verifyEvent(wire)===true,okForged=N.verifyEvent(forged)===false&&N.verifyEvent(forged)===false;
 console.log('forged _ok field',okReal&&okForged?'REJECTED OK':'FAIL');if(!(okReal&&okForged))process.exitCode=1;}
