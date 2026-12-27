/* Blocktown Groove online module.
   SHA-256, secp256k1 BIP-340 (Schnorr) signing and a tiny Nostr client.
   Plain ES5 with no BigInt, so it also runs in old console browsers. */
(function(root){
'use strict';

/* ---------- SHA-256 ---------- */
var K256=[],H256=[];
(function(){
  var n=2,c=0,i,p,f;
  function frac(x){return Math.floor((x-Math.floor(x))*4294967296);}
  while(c<64){p=true;for(i=2;i*i<=n;i++)if(n%i===0){p=false;break;}
    if(p){if(c<8)H256[c]=frac(Math.pow(n,0.5));K256[c]=frac(Math.pow(n,1/3));c++;}n++;}
})();
function sha256(msg){
  var h=H256.slice(0),w=[],i,j,l=msg.length,m=msg.slice(0),a,b,c,d,e,f,g,hh,t1,t2,s0,s1,bits=l*8;
  m.push(128);while(m.length%64!==56)m.push(0);
  m.push(0,0,0,Math.floor(bits/4294967296)&255,(bits>>>24)&255,(bits>>>16)&255,(bits>>>8)&255,bits&255);
  for(i=0;i<m.length;i+=64){
    for(j=0;j<16;j++)w[j]=(m[i+j*4]<<24)|(m[i+j*4+1]<<16)|(m[i+j*4+2]<<8)|m[i+j*4+3];
    for(j=16;j<64;j++){
      s0=((w[j-15]>>>7)|(w[j-15]<<25))^((w[j-15]>>>18)|(w[j-15]<<14))^(w[j-15]>>>3);
      s1=((w[j-2]>>>17)|(w[j-2]<<15))^((w[j-2]>>>19)|(w[j-2]<<13))^(w[j-2]>>>10);
      w[j]=(w[j-16]+s0+w[j-7]+s1)|0;
    }
    a=h[0];b=h[1];c=h[2];d=h[3];e=h[4];f=h[5];g=h[6];hh=h[7];
    for(j=0;j<64;j++){
      s1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));
      t1=(hh+s1+((e&f)^(~e&g))+K256[j]+w[j])|0;
      s0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));
      t2=(s0+((a&b)^(a&c)^(b&c)))|0;
      hh=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
    }
    h[0]=(h[0]+a)|0;h[1]=(h[1]+b)|0;h[2]=(h[2]+c)|0;h[3]=(h[3]+d)|0;h[4]=(h[4]+e)|0;h[5]=(h[5]+f)|0;h[6]=(h[6]+g)|0;h[7]=(h[7]+hh)|0;
  }
  var out=[];for(i=0;i<8;i++)out.push((h[i]>>>24)&255,(h[i]>>>16)&255,(h[i]>>>8)&255,h[i]&255);
  return out;
}
function utf8(s){
  var o=[],i,c;
  for(i=0;i<s.length;i++){
    c=s.charCodeAt(i);
    if(c>=0xd800&&c<0xdc00&&i+1<s.length){c=0x10000+((c-0xd800)<<10)+(s.charCodeAt(++i)-0xdc00);}
    if(c<128)o.push(c);
    else if(c<2048)o.push(192|(c>>6),128|(c&63));
    else if(c<65536)o.push(224|(c>>12),128|((c>>6)&63),128|(c&63));
    else o.push(240|(c>>18),128|((c>>12)&63),128|((c>>6)&63),128|(c&63));
  }
  return o;
}
var HEX='0123456789abcdef';
function toHex(b){var s='',i;for(i=0;i<b.length;i++)s+=HEX.charAt(b[i]>>4)+HEX.charAt(b[i]&15);return s;}
function fromHex(h){var b=[],i;for(i=0;i<h.length;i+=2)b.push(parseInt(h.substr(i,2),16));return b;}

/* ---------- 256-bit numbers: 16 limbs of 16 bits, little endian ---------- */
function num(h){var a=[],i;for(i=0;i<16;i++)a[i]=parseInt(h.substr(60-i*4,4),16);return a;}
function n2b(a){var b=[],i;for(i=15;i>=0;i--)b.push(a[i]>>8,a[i]&255);return b;}
function b2n(b){var a=[],i;for(i=0;i<16;i++)a[i]=(b[30-i*2]<<8)|b[31-i*2];return a;}
function cmp(a,b){var i;for(i=15;i>=0;i--)if(a[i]!==b[i])return a[i]>b[i]?1:-1;return 0;}
function isZero(a){var i;for(i=0;i<16;i++)if(a[i])return false;return true;}
function add(a,b){var r=[],c=0,i,t;for(i=0;i<16;i++){t=a[i]+b[i]+c;r[i]=t&65535;c=t>>>16;}r.c=c;return r;}
function sub(a,b){var r=[],c=0,i,t;for(i=0;i<16;i++){t=a[i]-b[i]-c;if(t<0){t+=65536;c=1;}else c=0;r[i]=t;}r.c=c;return r;}
var P=num('fffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f');
var N=num('fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141');
var GX=num('79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798');
var GY=num('483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8');
var ONE=num('0000000000000000000000000000000000000000000000000000000000000001');

/* field arithmetic mod P (P = 2^256 - 2^32 - 977) */
function fred(t){
  var n=t.length,i,c,v,u,hi,r;
  for(;;){
    c=0;for(i=0;i<n;i++){v=t[i]+c;c=Math.floor(v/65536);t[i]=v-c*65536;}
    while(c){v=c;c=Math.floor(v/65536);t[n++]=v-c*65536;}
    hi=false;for(i=16;i<n;i++)if(t[i]){hi=true;break;}
    if(!hi)break;
    u=[];for(i=0;i<16;i++)u[i]=t[i];for(i=16;i<n-13;i++)u[i]=0;
    for(i=16;i<n;i++){if(t[i]){u[i-16]+=t[i]*977;u[i-14]+=t[i];}}
    t=u;n=t.length;
  }
  r=t.slice(0,16);while(cmp(r,P)>=0)r=sub(r,P);r.c=0;return r;
}
function fmul(a,b){
  var t=[],i,j,ai;for(i=0;i<32;i++)t[i]=0;
  for(i=0;i<16;i++){ai=a[i];if(ai)for(j=0;j<16;j++)t[i+j]+=ai*b[j];}
  return fred(t);
}
function fadd(a,b){var r=add(a,b);if(r.c||cmp(r,P)>=0)r=sub(r,P);return r;}
function fsub(a,b){var r=sub(a,b);if(r.c)r=add(r,P);return r;}
function finv(a){
  var e=sub(P,num('0000000000000000000000000000000000000000000000000000000000000002')),r=ONE,i,j,started=false;
  for(i=15;i>=0;i--)for(j=15;j>=0;j--){
    if(started)r=fmul(r,r);
    if((e[i]>>j)&1){r=started?fmul(r,a):a;started=true;}
  }
  return r;
}
/* Jacobian points [X,Y,Z]; null is the point at infinity */
function pdbl(p){
  if(!p)return null;
  var X=p[0],Y=p[1],Z=p[2],A=fmul(X,X),B=fmul(Y,Y),C=fmul(B,B),t=fadd(X,B),D=fsub(fsub(fmul(t,t),A),C);D=fadd(D,D);
  var E=fadd(fadd(A,A),A),F=fmul(E,E),X3=fsub(F,fadd(D,D)),C8=fadd(C,C);C8=fadd(C8,C8);C8=fadd(C8,C8);
  var Y3=fsub(fmul(E,fsub(D,X3)),C8),Z3=fmul(Y,Z);Z3=fadd(Z3,Z3);
  return[X3,Y3,Z3];
}
function paddG(p){ /* p + G, with G affine */
  if(!p)return[GX,GY,ONE];
  var X1=p[0],Y1=p[1],Z1=p[2],ZZ=fmul(Z1,Z1),U2=fmul(GX,ZZ),S2=fmul(GY,fmul(Z1,ZZ)),Hh=fsub(U2,X1),R=fsub(S2,Y1);
  if(isZero(Hh))return isZero(R)?pdbl(p):null;
  var HH=fmul(Hh,Hh),HHH=fmul(Hh,HH),V=fmul(X1,HH),X3=fsub(fsub(fmul(R,R),HHH),fadd(V,V));
  return[X3,fsub(fmul(R,fsub(V,X3)),fmul(Y1,HHH)),fmul(Z1,Hh)];
}
function paddA(p,ax,ay){ /* p + (ax,ay), the second point affine */
  if(!p)return[ax,ay,ONE];
  var X1=p[0],Y1=p[1],Z1=p[2],ZZ=fmul(Z1,Z1),U2=fmul(ax,ZZ),S2=fmul(ay,fmul(Z1,ZZ)),Hh=fsub(U2,X1),R=fsub(S2,Y1);
  if(isZero(Hh))return isZero(R)?pdbl(p):null;
  var HH=fmul(Hh,Hh),HHH=fmul(Hh,HH),V=fmul(X1,HH),X3=fsub(fsub(fmul(R,R),HHH),fadd(V,V));
  return[X3,fsub(fmul(R,fsub(V,X3)),fmul(Y1,HHH)),fmul(Z1,Hh)];
}
function toAff(q){
  if(!q||isZero(q[2]))return null;
  var zi=finv(q[2]),zi2=fmul(zi,zi);
  return{x:fmul(q[0],zi2),y:fmul(q[1],fmul(zi2,zi))};
}
function mulGJ(k){
  var q=null,i,j;
  for(i=15;i>=0;i--)for(j=15;j>=0;j--){q=pdbl(q);if((k[i]>>j)&1)q=paddG(q);}
  return q;
}
function mulG(k){return toAff(mulGJ(k));}
function mulA(k,ax,ay){
  var q=null,i,j;
  for(i=15;i>=0;i--)for(j=15;j>=0;j--){q=pdbl(q);if((k[i]>>j)&1)q=paddA(q,ax,ay);}
  return q;
}
var SEVEN=num('0000000000000000000000000000000000000000000000000000000000000007');
var SQRT_E=num('3fffffffffffffffffffffffffffffffffffffffffffffffffffffffbfffff0c');
function fpow(a,e){
  var r=ONE,i,j,started=false;
  for(i=15;i>=0;i--)for(j=15;j>=0;j--){
    if(started)r=fmul(r,r);
    if((e[i]>>j)&1){r=started?fmul(r,a):a;started=true;}
  }
  return r;
}
function liftX(x){
  var c,y;
  if(cmp(x,P)>=0)return null;
  c=fadd(fmul(fmul(x,x),x),SEVEN);y=fpow(c,SQRT_E);
  if(cmp(fmul(y,y),c)!==0)return null;
  if(y[0]&1)y=sub(P,y);
  y.c=0;return{x:x,y:y};
}
/* BIP-340 verification. msg: 32 bytes, pubHex: 64 hex characters, sig: 64 bytes. */
function schnorrVerify(msg,pubHex,sig){
  var pk,pb,r,s,e,A,B,Bf,R;
  try{
    if(msg.length!==32||sig.length!==64||!/^[0-9a-f]{64}$/.test(pubHex))return false;
    pb=fromHex(pubHex);pk=liftX(b2n(pb));if(!pk)return false;
    r=b2n(sig.slice(0,32));s=b2n(sig.slice(32,64));
    if(cmp(r,P)>=0||cmp(s,N)>=0)return false;
    e=nmod(b2n(tagged('BIP0340/challenge',sig.slice(0,32).concat(pb,msg))));
    A=mulGJ(s);
    if(isZero(e))R=A;
    else{B=mulA(sub(N,e),pk.x,pk.y);Bf=toAff(B);R=Bf?paddA(A,Bf.x,Bf.y):A;}
    R=toAff(R);
    if(!R||(R.y[0]&1))return false;
    return cmp(R.x,r)===0;
  }catch(err){return false;}
}
/* scalar arithmetic mod N */
function nmod(a){var r=a;while(cmp(r,N)>=0)r=sub(r,N);return r;}
function nadd(a,b){var r=add(a,b);if(r.c||cmp(r,N)>=0)r=sub(r,N);r.c=0;return r;}
function nmul(a,b){
  var t=[],i,j,c,v,r=num('0000000000000000000000000000000000000000000000000000000000000000'),bit,top;
  for(i=0;i<32;i++)t[i]=0;
  for(i=0;i<16;i++)for(j=0;j<16;j++)t[i+j]+=a[i]*b[j];
  c=0;for(i=0;i<32;i++){v=t[i]+c;c=Math.floor(v/65536);t[i]=v-c*65536;}
  for(i=31;i>=0;i--)for(j=15;j>=0;j--){
    bit=(t[i]>>j)&1;top=r[15]>>15;
    for(c=15;c>0;c--)r[c]=((r[c]<<1)&65535)|(r[c-1]>>15);
    r[0]=((r[0]<<1)&65535)|bit;
    if(top||cmp(r,N)>=0)r=sub(r,N);
  }
  r.c=0;return r;
}
function tagged(tag,bytes){var t=sha256(utf8(tag));return sha256(t.concat(t,bytes));}
var keyCache={};
function keyInfo(skHex){
  var k=keyCache[skHex],d0,pt;
  if(k)return k;
  d0=b2n(fromHex(skHex));
  if(isZero(d0)||cmp(d0,N)>=0)throw new Error('bad key');
  pt=mulG(d0);
  k={d:(pt.y[0]&1)?sub(N,d0):d0,px:n2b(pt.x)};k.pub=toHex(k.px);
  keyCache[skHex]=k;return k;
}
function pubKey(skHex){return keyInfo(skHex).pub;}
/* BIP-340 signature of a 32 byte message. Returns 64 bytes. */
function schnorrSign(msg,skHex,aux){
  var k=keyInfo(skHex),db=n2b(k.d),ah=tagged('BIP0340/aux',aux||randomBytes(32)),t=[],i,k0,R,kk,rx,e,s;
  for(i=0;i<32;i++)t[i]=db[i]^ah[i];
  k0=nmod(b2n(tagged('BIP0340/nonce',t.concat(k.px,msg))));
  if(isZero(k0))throw new Error('bad nonce');
  R=mulG(k0);kk=(R.y[0]&1)?sub(N,k0):k0;rx=n2b(R.x);
  e=nmod(b2n(tagged('BIP0340/challenge',rx.concat(k.px,msg))));
  s=nadd(kk,nmul(e,k.d));
  return rx.concat(n2b(s));
}
var pool=[],poolN=0,weakRandom=false;
/* The game feeds in the timing and position of every key press and click, for browsers with no secure random source. */
function addEntropy(arr){
  try{pool=sha256(pool.concat(arr,[poolN&255,(poolN>>8)&255]));poolN++;}catch(e){}
}
function jitter(){
  var out=[],i,j,t,x=0,pn=(typeof performance!=='undefined'&&performance.now)?function(){return performance.now();}:function(){return new Date().getTime();};
  for(i=0;i<64;i++){t=pn();for(j=0;j<200+(i*37)%300;j++)x=(x*31+j)|0;t=(pn()-t)*1000000;out.push(Math.floor(t)&255,Math.floor(t/256)&255,x&255);}
  return out;
}
function randomBytes(n){
  var b=[],i,a,c=(typeof crypto!=='undefined'&&crypto)||root.crypto||root.msCrypto,seed,out=[],ctr=0;
  try{if(c&&c.getRandomValues&&typeof Uint8Array!=='undefined'){a=new Uint8Array(n);c.getRandomValues(a);for(i=0;i<n;i++)b[i]=a[i];return b;}}catch(e){}
  weakRandom=true;
  for(i=0;i<64;i++)b.push(Math.floor(Math.random()*256));
  seed=sha256(pool.concat(b,jitter(),utf8(String(new Date().getTime())+'|'+poolN+'|'+((root.navigator&&root.navigator.userAgent)||'')+'|'+((root.screen&&(root.screen.width+'x'+root.screen.height))||''))));
  addEntropy(seed);
  while(out.length<n){out=out.concat(sha256(seed.concat([ctr&255,(ctr>>8)&255],pool)));ctr++;}
  return out.slice(0,n);
}
function randomKeyHex(){
  var b,d;
  do{b=randomBytes(32);d=b2n(b);}while(isZero(d)||cmp(d,N)>=0);
  return toHex(b);
}

/* ---------- Nostr ---------- */
function makeEvent(skHex,kind,tags,content,createdAt){
  var ev={pubkey:pubKey(skHex),created_at:createdAt||Math.floor(new Date().getTime()/1000),kind:kind,tags:tags,content:content};
  var idb=sha256(utf8(JSON.stringify([0,ev.pubkey,ev.created_at,ev.kind,ev.tags,ev.content])));
  ev.id=toHex(idb);ev.sig=toHex(schnorrSign(idb,skHex));
  return ev;
}
function isArr(x){return Object.prototype.toString.call(x)==='[object Array]';}
function validShape(ev){
  var i,j,now=new Date().getTime()/1000;
  if(!ev||typeof ev!=='object'||typeof ev.id!=='string'||!/^[0-9a-f]{64}$/.test(ev.id)||typeof ev.pubkey!=='string'||!/^[0-9a-f]{64}$/.test(ev.pubkey))return false;
  if(typeof ev.sig!=='string'||!/^[0-9a-f]{128}$/.test(ev.sig)||typeof ev.content!=='string'||ev.content.length>60000)return false;
  if(typeof ev.kind!=='number'||typeof ev.created_at!=='number'||!isFinite(ev.created_at)||ev.created_at<0||ev.created_at>now+900||Math.floor(ev.created_at)!==ev.created_at)return false;
  if(!isArr(ev.tags)||ev.tags.length>40)return false;
  for(i=0;i<ev.tags.length;i++){if(!isArr(ev.tags[i])||ev.tags[i].length>6)return false;for(j=0;j<ev.tags[i].length;j++)if(typeof ev.tags[i][j]!=='string'||ev.tags[i][j].length>200)return false;}
  return true;
}
/* True only if the id matches the content and the signature matches the id. The result is cached on the event,
   marked with a private object that no message from a relay can carry, so an "_ok" field that arrives
   in a message is never trusted. */
var VTOK={};
function verifyEvent(ev){
  var idb;
  if(!ev||typeof ev!=='object')return false;
  if(ev._vt===VTOK)return ev._ok===true;
  ev._vt=VTOK;ev._ok=false;
  try{
    if(!validShape(ev))return false;
    idb=sha256(utf8(JSON.stringify([0,ev.pubkey,ev.created_at,ev.kind,ev.tags,ev.content])));
    if(toHex(idb)!==ev.id)return false;
    ev._ok=schnorrVerify(idb,ev.pubkey,fromHex(ev.sig));
  }catch(e){ev._ok=false;}
  return ev._ok;
}
/* A build or challenge code carries three check digits worked out from the code and the sharer's key,
   which sorts out keys that merely use the same five digits. Three digits are quick to match by trying keys, so they are no proof:
   the stamp is what tells two players apart. The stamp is a small picture of a key: six numbers from 0 to 63.
   It is worked out slowly on purpose (2048 rounds of SHA-256), so that making a key with a chosen stamp costs
   real time for every try. The result is kept, so each key is worked out once. */
function codeCheck(kind,code5,pkHex){
  var h=sha256(utf8('btg1-chk:'+kind+':'+code5+':'+pkHex)),s=''+(((h[0]*65536)+(h[1]*256)+h[2])%1000);
  while(s.length<3)s='0'+s;
  return s;
}
var stampMemo={},stampMemoN=0;
function keyStamp(pkHex){
  var h,i,out;
  if(Object.prototype.hasOwnProperty.call(stampMemo,pkHex))return stampMemo[pkHex];
  h=sha256(utf8('btg1-stamp2:'+pkHex));
  for(i=0;i<2048;i++)h=sha256(h);
  out=[];for(i=0;i<6;i++)out.push(h[i]&63);
  if(stampMemoN>=200){stampMemo={};stampMemoN=0;}
  stampMemo[pkHex]=out;stampMemoN++;
  return out;
}
/* Does a message fit the filter it was asked for? 0 yes, 1 wrong kind or tag, 2 only older than "since". */
function matchFilter(f,ev){
  var k,i,j,hit;
  if(!f)return 0;
  if(isArr(f.kinds)){hit=false;for(i=0;i<f.kinds.length;i++)if(f.kinds[i]===ev.kind)hit=true;if(!hit)return 1;}
  for(k in f)if(Object.prototype.hasOwnProperty.call(f,k)&&k.charAt(0)==='#'&&k.length===2&&isArr(f[k])){
    hit=false;
    for(i=0;i<ev.tags.length&&!hit;i++)if(ev.tags[i][0]===k.charAt(1))for(j=0;j<f[k].length;j++)if(f[k][j]===ev.tags[i][1]){hit=true;break;}
    if(!hit)return 1;
  }
  if(typeof f.since==='number'&&ev.created_at<f.since)return 2;
  return 0;
}
function Client(urls,WS){
  this.urls=urls;this.WS=WS||root.WebSocket;this.socks=[];this.subs={};this.queue=[];this.closed=false;this.onstatus=null;this.sent=0;this.recv=0;this.accepted=0;this.refusedAt=0;this.slowAt=0;this.startedAt=new Date().getTime();
  /* signature checks wait here; the game decides when one may run (see check and pump) */
  this.wids={};this.subN=0;this.strk=[];this.out={};this.vq=[];this.vLast=0;this.vCost=12;this.vRR=-1;this.checks=0;this.dropped=0;this.droppedAt=0;this.ondrop=null;
}
Client.prototype.connect=function(){var i;this.closed=false;for(i=0;i<this.urls.length;i++)this._open(i,0);};
Client.prototype._open=function(i,tries){
  var self=this,s={ok:false,ws:null,url:this.urls[i],i:i,winT:0,winN:0,hot:0,cnt:{},cut:{}},ws;
  /* strikes belong to the relay, not to one connection, so reconnecting does not clear them */
  if(!this.strk[i])this.strk[i]={bad:0,junk:0,pend:0};
  s.k=this.strk[i];this.socks[i]=s;
  if(this.closed)return;
  if(this.out[i]){s.gone=true;s.dead=true;return;}
  function retry(){
    if(self.closed||s.dead)return;s.dead=true;s.ok=false;self._status();
    if(tries>=6){s.gone=true;return;} /* give up on a relay that keeps failing */
    setTimeout(function(){if(!self.closed)self._open(i,tries+1);},Math.min(30000,1500*(tries+1)));
  }
  try{ws=new this.WS(s.url);}catch(e){retry();return;}
  s.ws=ws;
  ws.onopen=function(){
    var k,q;s.ok=true;tries=0;
    for(k in self.subs)if(self.subs.hasOwnProperty(k))self._send(s,['REQ',self.subs[k].wid,self.subs[k].filter]);
    q=self.queue;self.queue=[];for(k=0;k<q.length;k++)self._send(s,['EVENT',q[k]]);
    self._status();
  };
  ws.onmessage=function(m){
    var d,sub,ev,key,n,why,now=new Date().getTime();
    if(s.gone)return;
    /* At most 300 frames a second from one relay, whatever they hold. Frames over that are not even read.
       A relay that keeps going over for five seconds in a row is dropped. */
    if(now-s.winT>1000){if(s.winN>300&&now-s.winT<2000)s.hot++;else s.hot=0;s.winT=now;s.winN=0;if(s.hot>=5){self._drop(s,'flood');return;}}
    if(++s.winN>300)return;
    if(typeof m.data!=='string'||m.data.length>200000)return;
    try{d=JSON.parse(m.data);}catch(e){return;}
    if(!isArr(d)||!d.length)return;
    if(d[0]==='EVENT'){
      /* Cheap tests first. Nothing is hashed here. A message for a search that was just closed is not a strike. */
      sub=(typeof d[1]==='string'&&Object.prototype.hasOwnProperty.call(self.wids,d[1]))?self.subs[self.wids[d[1]]]:null;
      ev=d[2];
      if(!sub||!validShape(ev))return;
      /* A message that is too long for this search is ignored. It is no strike: an honest relay passes on
         any signed message, so anyone could send long ones through it. */
      if(sub.max&&ev.content.length>sub.max)return;
      /* A wrong kind or a missing tag is something an honest relay never sends for this filter. Twenty in one minute is a strike out. */
      why=matchFilter(sub.filter,ev);
      if(why){
        if(why===1){if(now-(s.k.junkT||0)>60000){s.k.junkT=now;s.k.junk=0;}if(++s.k.junk>=20)self._drop(s,'junk');}
        return;
      }
      /* until its "end of stored" mark a relay may send no more than the filter asked for */
      if(typeof sub.filter.limit==='number'){
        n=s.cnt[sub.wid]||0;
        if(n>=0){if(n>=sub.filter.limit)return;s.cnt[sub.wid]=n+1;if(n+1>=sub.filter.limit)s.cut[sub.wid]=1;}
      }
      /* a bounded memory of what was already seen; the signature is part of the key, so a forged copy cannot hide the real message */
      key=ev.id+ev.sig;
      if(Object.prototype.hasOwnProperty.call(sub.seen,key))return;
      if(sub.seenN>=2000){sub.seen={};sub.seenN=0;}
      sub.seen[key]=1;sub.seenN++;self.recv++;try{sub.on(ev,s);}catch(e2){}
    }else if(d[0]==='OK'){
      if(d[2]===false){
        s.rej=(s.rej||0)+1;self.refusedAt=new Date().getTime();
        if(typeof d[3]==='string'&&d[3].indexOf('rate-limited')===0){s.mute=new Date().getTime()+30000;self.slowAt=new Date().getTime();}
        if(s.rej>=5)s.off=true; /* stop writing to a relay that refuses everything */
      }else{s.rej=0;self.accepted++;}
    }else if(d[0]==='EOSE'){
      sub=(typeof d[1]==='string'&&Object.prototype.hasOwnProperty.call(self.wids,d[1]))?self.subs[self.wids[d[1]]]:null;
      if(sub){s.cnt[sub.wid]=-1;if(sub.eose&&!sub.eosed){sub.eosed=true;try{sub.eose();}catch(e3){}}}
    }
  };
  ws.onclose=retry;ws.onerror=retry;
};
Client.prototype._send=function(s,arr){try{if(s.ok&&s.ws.readyState===1){s.ws.send(JSON.stringify(arr));return true;}}catch(e){}return false;};
Client.prototype._status=function(){if(this.onstatus)try{this.onstatus(this.openCount());}catch(e){}};
Client.prototype.openCount=function(){var n=0,i;for(i=0;i<this.socks.length;i++)if(this.socks[i]&&this.socks[i].ok)n++;return n;};
/* Every subscription gets its own id on the wire, so a late message for an older search with the same name is told apart. */
Client.prototype.sub=function(id,filter,on,eose,opts){
  var i,wid;
  if(this.subs[id])this.unsub(id);
  wid=id+'.'+(++this.subN);this.wids[wid]=id;
  this.subs[id]={wid:wid,filter:filter,on:on,eose:eose,seen:{},seenN:0,eosed:false,max:(opts&&opts.max)||0};
  for(i=0;i<this.socks.length;i++)this._send(this.socks[i],['REQ',wid,filter]);
};
Client.prototype.unsub=function(id){
  var i,wid;if(!this.subs[id])return;wid=this.subs[id].wid;delete this.subs[id];delete this.wids[wid];
  for(i=0;i<this.socks.length;i++){if(this.socks[i]&&this.socks[i].cnt){delete this.socks[i].cnt[wid];delete this.socks[i].cut[wid];}this._send(this.socks[i],['CLOSE',wid]);}
};
/* How many relays of the list have not sent their "end of stored" mark for this search. With open set, only
   relays that are connected right now are counted (the ones worth waiting for). Without it a relay that is
   down counts too: its answer is missing. A relay that was dropped for bad messages is no longer part of the list. */
Client.prototype.silent=function(id,open){
  var i,n=0,s,sub=this.subs[id];
  if(!sub)return 0;
  for(i=0;i<this.urls.length;i++){
    s=this.socks[i];
    if(this.out[i])continue;
    if(open){if(s&&s.ok&&s.cnt[sub.wid]!==-1)n++;}
    else if(!s||!s.cnt||s.cnt[sub.wid]!==-1)n++;
  }
  return n;
};
/* True when a relay still in use sent as many stored messages as the filter allowed, so its answer may have been cut short. */
Client.prototype.cut=function(id){
  var i,sub=this.subs[id];
  if(!sub)return false;
  for(i=0;i<this.socks.length;i++)if(this.socks[i]&&!this.out[i]&&this.socks[i].cut[sub.wid])return true;
  return false;
};
Client.prototype.publish=function(ev){
  var i,n=0,s,now=new Date().getTime();
  for(i=0;i<this.socks.length;i++){s=this.socks[i];if(s&&!s.off&&!(s.mute&&now<s.mute)&&this._send(s,['EVENT',ev]))n++;}
  if(!n){this.queue.push(ev);if(this.queue.length>20)this.queue.shift();}
  this.sent++;return n;
};
/* Ask for a signature check. It runs later, from pump. Returns false when the message was not taken.
   One key holds at most one place per relay and subscription (only its newest message matters),
   one relay at most 16 places, and all relays together at most 48. */
Client.prototype.check=function(ev,s,id,cb){
  var i,e,sub=this.subs[id];
  if(ev&&ev._vt===VTOK){try{cb(ev._ok===true);}catch(e0){}return true;}
  if(this.closed||!ev||!s||!sub||this.out[s.i])return false;
  for(i=0;i<this.vq.length;i++){
    e=this.vq[i];
    if(e.s===s&&e.sub===sub&&e.ev.pubkey===ev.pubkey){if(ev.created_at>e.ev.created_at){e.ev=ev;e.cb=cb;}return true;}
  }
  if(s.k.pend>=16||this.vq.length>=48)return false;
  s.k.pend++;this.vq.push({ev:ev,s:s,sub:sub,id:id,cb:cb});
  return true;
};
/* Run at most one waiting check. "rest" is how many times the cost of one check must pass before the next,
   so checks take about one part in rest+1 of the time on any device. Call once a frame. Returns 1 if a check ran. */
Client.prototype.pump=function(rest){
  var q=this.vq,now,i,e,pick=-1,best=0,d,n=this.socks.length||1,t0,ok=false;
  if(!q.length||this.closed)return 0;
  now=new Date().getTime();
  if(now<this.vLast+Math.max(40,this.vCost*(rest>0?rest:5)))return 0;
  for(i=q.length-1;i>=0;i--){e=q[i];if(this.subs[e.id]!==e.sub||this.out[e.s.i]){if(e.s.k.pend>0)e.s.k.pend--;q.splice(i,1);}}
  /* take turns between relays, so a relay that floods cannot hold up the others */
  for(i=0;i<q.length;i++){d=(q[i].s.i-this.vRR-1+2*n)%n;if(pick<0||d<best){pick=i;best=d;}}
  if(pick<0)return 0;
  e=q[pick];q.splice(pick,1);if(e.s.k.pend>0)e.s.k.pend--;this.vRR=e.s.i;
  t0=new Date().getTime();
  ok=verifyEvent(e.ev);
  this.checks++;this.vLast=new Date().getTime();this.vCost=0.7*this.vCost+0.3*(this.vLast-t0);
  /* an honest relay checks signatures itself: three bad ones on one connection is no accident */
  if(!ok&&++e.s.k.bad>=3)this._drop(e.s,'badsig');
  try{e.cb(ok);}catch(e1){}
  return 1;
};
Client.prototype.pending=function(id){
  var i,n=0,sub=this.subs[id];
  if(!sub)return 0;
  for(i=0;i<this.vq.length;i++)if(this.vq[i].sub===sub)n++;
  return n;
};
/* The waiting checks of a dropped relay are answered "no" without being run. */
Client.prototype._unqueue=function(n){
  var i,gone=[];
  for(i=this.vq.length-1;i>=0;i--)if(this.vq[i].s.i===n){this.vq[i].s.k.pend=0;gone.push(this.vq[i]);this.vq.splice(i,1);}
  for(i=gone.length-1;i>=0;i--)if(this.subs[gone[i].id]===gone[i].sub){try{gone[i].cb(false);}catch(e){}}
};
/* Stop using a relay for the rest of this session. It is not connected again until online play is switched off and on. */
Client.prototype._drop=function(s,why){
  var n=s.i,cur=this.socks[n];
  if(this.out[n])return;
  this.out[n]=why||'bad';
  s.gone=true;s.dead=true;s.ok=false;
  if(cur){cur.gone=true;cur.dead=true;cur.ok=false;try{cur.ws.onopen=cur.ws.onmessage=cur.ws.onclose=cur.ws.onerror=null;cur.ws.close();}catch(e){}}
  this._unqueue(n);
  this.dropped++;this.droppedAt=new Date().getTime();
  if(this.ondrop)try{this.ondrop(s.url,why);}catch(e2){}
  this._status();
};
Client.prototype.close=function(){
  var i;this.closed=true;this.subs={};this.wids={};this.queue=[];this.vq=[];
  for(i=0;i<this.socks.length;i++){try{this.socks[i].ok=false;this.socks[i].ws.close();}catch(e){}}
  this._status();
};
/* Send one event to every relay in the list, each over its own fresh connection, and report what each one answered:
   'ok' (took it), 'no' (refused), 'sent' (no answer in time) or 'none' (could not connect).
   No shared queue and no reconnects. done(list) is called exactly once. */
function deliver(urls,ev,ms,done,WS){
  var holder=new Client(urls,WS),list=[],socks=[],ended=false,timer=null,i;
  function end(){
    var k;
    if(ended)return;ended=true;
    if(timer)clearTimeout(timer);
    for(k=0;k<socks.length;k++){try{if(socks[k]){socks[k].onopen=socks[k].onmessage=socks[k].onclose=socks[k].onerror=null;socks[k].close();}}catch(e){}}
    setTimeout(function(){try{done(list);}catch(e2){}},0);
  }
  function settle(r){
    var k;
    if(ended||r.done)return;r.done=true;
    for(k=0;k<list.length;k++)if(!list[k].done)return;
    end();
  }
  function open(r,k){
    var ws;
    try{ws=new holder.WS(r.url);}catch(e){socks[k]=null;return false;}
    socks[k]=ws;
    ws.onopen=function(){if(ended||r.done)return;try{ws.send(JSON.stringify(['EVENT',ev]));r.st='sent';}catch(e){settle(r);}};
    ws.onmessage=function(m){
      var d;
      if(ended||r.done||typeof m.data!=='string'||m.data.length>20000)return;
      try{d=JSON.parse(m.data);}catch(e){return;}
      if(!isArr(d)||d[0]!=='OK'||d[1]!==ev.id||(d[2]!==true&&d[2]!==false))return;
      r.st=d[2]?'ok':'no';if(!d[2])r.why=String(d[3]).slice(0,80);
      settle(r);
    };
    ws.onclose=function(){settle(r);};ws.onerror=function(){settle(r);};
    return true;
  }
  for(i=0;i<urls.length;i++)list.push({url:urls[i],st:'none',done:false});
  timer=setTimeout(end,ms);
  if(!list.length){end();return{cancel:end};}
  for(i=0;i<list.length;i++)if(!open(list[i],i))list[i].done=true;
  for(i=0;i<list.length;i++)if(!list[i].done)break;
  if(i===list.length)end();
  return{cancel:end};
}

var api={sha256:sha256,utf8:utf8,toHex:toHex,fromHex:fromHex,pubKey:pubKey,schnorrSign:schnorrSign,schnorrVerify:schnorrVerify,verifyEvent:verifyEvent,validShape:validShape,randomKeyHex:randomKeyHex,addEntropy:addEntropy,isWeakRandom:function(){return weakRandom;},makeEvent:makeEvent,Client:Client,codeCheck:codeCheck,keyStamp:keyStamp,matchFilter:matchFilter,deliver:deliver};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BTGNet=api;
})(typeof window!=='undefined'?window:this);
