// Checks the hashing and signature code of net.js. Every part can fail, and any failure exits 1.
// The vectors are the official BIP-340 test vectors (bitcoin/bips, bip-0340/test-vectors.csv), stored here
// as tests/bip340-vectors.csv so that the check never depends on a download. The file is pinned by its hash.
// Usage: node tests/crypto-check.js [vectors.csv]   (the stored file is used when no path is given)
const N=require('../net.js');const fs=require('fs');const path=require('path');
const {schnorr}=require('@noble/curves/secp256k1.js');const crypto=require('crypto');
const VECTORS_SHA256='34c9d1d9c3a88d524bc80778540dc43f8306ec249a7485293063c376db851c2d';
let failed=0;
function report(name,ok,detail){console.log(name,ok?'OK':'FAIL',detail||'');if(!ok)failed++;}
const strip=ev=>({id:ev.id,pubkey:ev.pubkey,created_at:ev.created_at,kind:ev.kind,tags:ev.tags,content:ev.content,sig:ev.sig});
const copy=ev=>JSON.parse(JSON.stringify(strip(ev)));

// 1. SHA-256 against Node's own.
{let bad=0;
 for(const s of ['','abc','õäöü 🎵','x'.repeat(1000)]){const a=N.toHex(N.sha256(N.utf8(s))),b=crypto.createHash('sha256').update(s,'utf8').digest('hex');if(a!==b){bad++;console.log('  sha mismatch for',JSON.stringify(s.slice(0,10)));}}
 report('sha256',bad===0,'4 strings');}

// 2. The stored vectors file: present, unchanged, complete.
const file=process.argv[2]?path.resolve(process.argv[2]):path.join(__dirname,'bip340-vectors.csv');
let raw='';
try{raw=fs.readFileSync(file,'utf8');}catch(e){console.log('vectors file FAIL cannot read',file);process.exit(1);}
const fileHash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
report('vectors file',fileHash===VECTORS_SHA256,fileHash===VECTORS_SHA256?path.basename(file):'sha256 '+fileHash+' is not the stored BIP-340 file');
const rows=raw.trim().split('\n').slice(1).map(l=>l.split(','));
report('vectors rows',rows.length===19&&rows.every((r,i)=>r[0]===String(i)),rows.length+' rows, need 19 numbered 0 to 18');

// 3. Signing: vectors 0 to 3 are the ones with a secret key and a 32 byte message.
{let n=0,pass=0;
 for(const r of rows){const [idx,sk,pk,aux,msg,sig]=r;if(!sk||msg.length!==64)continue;n++;
  let p='',s='';try{p=N.pubKey(sk.toLowerCase()).toUpperCase();s=N.toHex(N.schnorrSign(N.fromHex(msg),sk.toLowerCase(),N.fromHex(aux))).toUpperCase();}catch(e){}
  if(p===pk&&s===sig)pass++;else console.log('  signing vector',idx,'key',p===pk,'signature',s===sig);}
 report('BIP340 signing vectors',n===4&&pass===4,pass+'/'+n+', need 4/4');}

// 4. Verifying: vectors 0 to 14, five that must be accepted and ten that must be refused.
// Vectors 15 to 18 sign messages of 0, 1, 17 and 100 bytes. net.js refuses every message that is not 32 bytes
// on purpose (a Nostr id is always 32 bytes), so they do not apply; the check below says that this stays so.
{let n=0,pass=0,yes=0,no=0;
 for(const r of rows){const [idx,,pk,,msg,sig,want]=r;if(+idx>14)continue;n++;
  const expect=want==='TRUE';if(expect)yes++;else no++;
  let got;try{got=N.schnorrVerify(N.fromHex(msg.toLowerCase()),pk.toLowerCase(),N.fromHex(sig.toLowerCase()));}catch(e){got='threw';}
  if(got===expect)pass++;else console.log('  verify vector',idx,'expected',expect,'got',got);}
 report('BIP340 verify vectors',n===15&&yes===5&&no===10&&pass===15,pass+'/'+n+' (5 accepted, 10 refused), need 15/15');
 let odd=0,oddN=0;
 for(const r of rows){if(+r[0]<=14)continue;oddN++;let got;try{got=N.schnorrVerify(N.fromHex(r[4].toLowerCase()),r[2].toLowerCase(),N.fromHex(r[5].toLowerCase()));}catch(e){got='threw';}if(got===false)odd++;}
 report('messages that are not 32 bytes',oddN===4&&odd===4,odd+'/'+oddN+' refused, need 4/4');}

// 5. Random events: made by net.js, checked by an independent library and by net.js itself, and the other way round.
{let good=0,own=0,cross=0;const t0=Date.now();
 for(let i=0;i<40;i++){const sk=N.randomKeyHex();const ev=N.makeEvent(sk,30078,[['d','x'+i],['t','test']],JSON.stringify({v:1,s:i,q:'a"b\\c\n'}));
  const id=crypto.createHash('sha256').update(JSON.stringify([0,ev.pubkey,ev.created_at,ev.kind,ev.tags,ev.content]),'utf8').digest('hex');
  if(id===ev.id&&Buffer.from(schnorr.getPublicKey(Buffer.from(sk,'hex'))).toString('hex')===ev.pubkey&&schnorr.verify(Buffer.from(ev.sig,'hex'),Buffer.from(ev.id,'hex'),Buffer.from(ev.pubkey,'hex')))good++;
  if(N.verifyEvent(copy(ev))===true)own++;
  const msg=crypto.randomBytes(32),sig=schnorr.sign(msg,Buffer.from(sk,'hex'));
  if(N.schnorrVerify(Array.from(msg),ev.pubkey,Array.from(sig))===true)cross++;}
 report('events signed here, checked by the reference library',good===40,good+'/40, avg ms per event '+((Date.now()-t0)/40).toFixed(1));
 report('events signed here, checked here',own===40,own+'/40');
 report('signatures from the reference library, checked here',cross===40,cross+'/40');}

// 6. A message with a correct id and a wrong signature must be refused. The id check cannot catch these,
// so this is the part that fails when the signature check itself is broken.
{const sk=N.randomKeyHex(),other=N.randomKeyHex();
 const ev=N.makeEvent(sk,30078,[['d','x'],['t','test']],JSON.stringify({v:1,s:10}));
 const real=N.verifyEvent(copy(ev))===true;
 let flips=0;
 for(const bit of [0,7,255,256,300,511]){const b=N.fromHex(ev.sig);b[bit>>3]^=1<<(bit&7);const bad=copy(ev);bad.sig=N.toHex(b);if(N.verifyEvent(bad)===false)flips++;}
 const stranger=copy(ev);stranger.sig=N.toHex(N.schnorrSign(N.fromHex(ev.id),other,N.fromHex('00'.repeat(32))));
 const strangerOk=schnorr.verify(Buffer.from(stranger.sig,'hex'),Buffer.from(ev.id,'hex'),Buffer.from(N.pubKey(other),'hex'));
 const zero=copy(ev);zero.sig='00'.repeat(64);
 report('real message accepted',real);
 report('one flipped signature bit refused',flips===6,flips+'/6');
 report('signature by another key refused',strangerOk&&N.verifyEvent(stranger)===false,strangerOk?'':'(the test could not make the other signature)');
 report('all-zero signature refused',N.verifyEvent(zero)===false);}

// 7. A message that arrives claiming it was already checked must still be checked.
{const sk=N.randomKeyHex();const ev=N.makeEvent(sk,30078,[['d','x'],['t','test']],JSON.stringify({v:1,s:10}));
 const wire=copy(ev);
 const forged=copy(ev);forged.content=forged.content.replace('"s":10','"s":99');forged._ok=true;forged._vt={};
 const sameId=copy(ev);sameId.sig='11'.repeat(64);sameId._ok=true;sameId._vt={};
 const okReal=N.verifyEvent(wire)===true&&N.verifyEvent(wire)===true,okForged=N.verifyEvent(forged)===false&&N.verifyEvent(forged)===false,okSame=N.verifyEvent(sameId)===false;
 report('forged _ok field refused',okReal&&okForged&&okSame);}

// 8. Secret keys come from the system's random generator, never from Math.random.
{const wc=globalThis.crypto,realRandom=Math.random,realGet=wc&&wc.getRandomValues;let calls=0,bytes=0,keys=[];
 if(!realGet)report('system random generator present in this Node',false);
 else{
  wc.getRandomValues=function(a){calls++;bytes+=a.length;return realGet.call(wc,a);};Math.random=()=>0.5;
  try{for(let i=0;i<8;i++)keys.push(N.randomKeyHex());}finally{Math.random=realRandom;delete wc.getRandomValues;if(wc.getRandomValues!==realGet)wc.getRandomValues=realGet;}
  report('keys are drawn from the system generator',calls>=8&&bytes>=8*32&&N.isWeakRandom()===false,calls+' calls for 8 keys, '+bytes+' bytes');
  report('keys differ when Math.random is constant',new Set(keys).size===8&&keys.every(k=>/^[0-9a-f]{64}$/.test(k)),new Set(keys).size+'/8 different');}}

console.log(failed?'CRYPTO FAIL ('+failed+' part'+(failed>1?'s':'')+')':'CRYPTO OK');
process.exit(failed?1:0);
