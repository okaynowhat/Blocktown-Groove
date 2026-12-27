// Checks the three check digits of a full code and the key stamp in net.js against an independent Node crypto computation.
// The check digits are the same as before. The stamp vectors changed once, before release, when the stamp became six slow numbers.
const N=require(process.env.BTG_NET?require('path').resolve(process.env.BTG_NET):'../net.js');const crypto=require('crypto');
let bad=0;const fail=m=>{bad++;console.log('FAIL',m);};
const sha=s=>crypto.createHash('sha256').update(s,'utf8').digest();
const refCheck=(kind,code,pk)=>{const h=sha('btg1-chk:'+kind+':'+code+':'+pk);return String(((h[0]<<16)|(h[1]<<8)|h[2])%1000).padStart(3,'0');};
// The stamp is slow on purpose: 2048 more rounds of SHA-256 over the 32 bytes, then the low six bits of the first six bytes.
const refStamp=pk=>{let h=sha('btg1-stamp2:'+pk);for(let i=0;i<2048;i++)h=crypto.createHash('sha256').update(h).digest();return[0,1,2,3,4,5].map(i=>h[i]&63);};
// Fixed vectors, worked out once with Node crypto alone. They pin the derivation: a change here would break every code already read out.
const V=[
 ['b','12345','0000000000000000000000000000000000000000000000000000000000000001'],
 ['c','00000','79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'],
 ['b','98765','f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9'],
];
const FIX=[["524",[19,18,34,8,2,10]],["277",[49,12,7,14,19,50]],["652",[37,32,34,29,44,11]]];
V.forEach((v,i)=>{
  const a=N.codeCheck(v[0],v[1],v[2]),st=N.keyStamp(v[2]);
  if(!/^[0-9]{3}$/.test(a))fail('not three digits: '+a);
  if(a!==refCheck(v[0],v[1],v[2]))fail('check digits differ from the reference for vector '+i);
  if(a!==FIX[i][0])fail('check digits changed for vector '+i+': '+a);
  if(JSON.stringify(st)!==JSON.stringify(refStamp(v[2])))fail('stamp differs from the reference for vector '+i);
  if(JSON.stringify(st)!==JSON.stringify(FIX[i][1]))fail('stamp changed for vector '+i+': '+JSON.stringify(st));
});
// The result depends on kind, code and key.
{const pk=V[2][2];let same=0;
 for(let i=0;i<200;i++){const c=String(10000+i*37).slice(-5);
  if(N.codeCheck('b',c,pk)===N.codeCheck('c',c,pk))same++;
  if(N.codeCheck('b',c,pk)===N.codeCheck('b',String(+c+1).padStart(5,'0').slice(-5),pk))same++;
  if(N.codeCheck('b',c,pk)===N.codeCheck('b',c,crypto.randomBytes(32).toString('hex')))same++;}
 if(same>12)fail('check digits barely change with kind, code or key: '+same+' of 600 equal');}
// Spread over 5000 random keys: always 000 to 999, and no value far more common than the rest.
{const count=new Map();let stampBad=0;
 for(let i=0;i<5000;i++){const pk=crypto.randomBytes(32).toString('hex'),a=N.codeCheck('b','55555',pk),st=i<400?N.keyStamp(pk):null;   // the stamp is slow, so 400 keys are enough for it
  if(!/^[0-9]{3}$/.test(a)||a!==refCheck('b','55555',pk))fail('random key '+pk);
  count.set(a,(count.get(a)||0)+1);
  if(i<400&&(st.length!==6||st.some(x=>x!==Math.floor(x)||x<0||x>63)||JSON.stringify(st)!==JSON.stringify(refStamp(pk))))stampBad++;}
 const max=Math.max(...count.values());
 if(max>50)fail('one check value was used by '+max+' of 5000 keys (more than 1 percent)');
 if(count.size<950)fail('only '+count.size+' different check values seen');
 if(stampBad)fail(stampBad+' stamps were wrong');}
// The stamp must cost real work for every key (a key with a chosen stamp is found by trying keys), and a second look at the same key must be free.
{const pk=crypto.randomBytes(32).toString('hex');
 const t0=process.hrtime.bigint();N.keyStamp(pk);const first=Number(process.hrtime.bigint()-t0)/1e6;
 const t1=process.hrtime.bigint();for(let i=0;i<1000;i++)N.keyStamp(pk);const again=Number(process.hrtime.bigint()-t1)/1e6/1000;
 const t2=process.hrtime.bigint();for(let i=0;i<2000;i++)N.sha256([1,2,3]);const one=Number(process.hrtime.bigint()-t2)/1e6/2000;
 if(first<one*1000)fail('a stamp costs less than a thousand hashes ('+first.toFixed(2)+' ms, one hash '+one.toFixed(4)+' ms)');
 if(again>first/50)fail('a stamp that was worked out before is not remembered');
 if(N.keyStamp(pk)!==N.keyStamp(pk))fail('the remembered stamp is not the same list');}
console.log(bad?'CODE FAIL':'CODE OK');process.exitCode=bad?1:0;
