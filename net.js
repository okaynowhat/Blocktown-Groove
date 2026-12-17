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
function Client(urls,WS){
  this.urls=urls;this.WS=WS||root.WebSocket;this.socks=[];this.subs={};this.queue=[];this.closed=false;this.onstatus=null;this.sent=0;this.recv=0;this.accepted=0;this.refusedAt=0;this.slowAt=0;this.startedAt=new Date().getTime();
}
Client.prototype.connect=function(){var i;this.closed=false;for(i=0;i<this.urls.length;i++)this._open(i,0);};
Client.prototype._open=function(i,tries){
  var self=this,s={ok:false,ws:null,url:this.urls[i],winT:0,winN:0},ws;
  this.socks[i]=s;
  if(this.closed)return;
  function retry(){
    if(self.closed||s.dead)return;s.dead=true;s.ok=false;self._status();
    if(tries>=6){s.gone=true;return;} /* give up on a relay that keeps failing */
    setTimeout(function(){if(!self.closed)self._open(i,tries+1);},Math.min(30000,1500*(tries+1)));
  }
  try{ws=new this.WS(s.url);}catch(e){retry();return;}
  s.ws=ws;
  ws.onopen=function(){
    var k,q;s.ok=true;tries=0;
    for(k in self.subs)if(self.subs.hasOwnProperty(k))self._send(s,['REQ',k,self.subs[k].filter]);
    q=self.queue;self.queue=[];for(k=0;k<q.length;k++)self._send(s,['EVENT',q[k]]);
    self._status();
  };
  ws.onmessage=function(m){
    var d,sub,now=new Date().getTime();
    if(typeof m.data!=='string'||m.data.length>200000)return;
    try{d=JSON.parse(m.data);}catch(e){return;}
    if(!isArr(d)||!d.length)return;
    if(d[0]==='EVENT'){
      sub=(typeof d[1]==='string'&&Object.prototype.hasOwnProperty.call(self.subs,d[1]))?self.subs[d[1]]:null;
      /* at most 300 events a second from one relay, and a bounded memory of what was already seen */
      if(now-s.winT>1000){s.winT=now;s.winN=0;}
      if(++s.winN>300)return;
      if(sub&&validShape(d[2])&&!Object.prototype.hasOwnProperty.call(sub.seen,d[2].id)){
        if(sub.seenN>=4000){sub.seen={};sub.seenN=0;}
        sub.seen[d[2].id]=1;sub.seenN++;self.recv++;try{sub.on(d[2]);}catch(e2){}
      }
    }else if(d[0]==='OK'){
      if(d[2]===false){
        s.rej=(s.rej||0)+1;self.refusedAt=new Date().getTime();
        if(typeof d[3]==='string'&&d[3].indexOf('rate-limited')===0){s.mute=new Date().getTime()+30000;self.slowAt=new Date().getTime();}
        if(s.rej>=5)s.off=true; /* stop writing to a relay that refuses everything */
      }else{s.rej=0;self.accepted++;}
    }else if(d[0]==='EOSE'){
      sub=(typeof d[1]==='string'&&Object.prototype.hasOwnProperty.call(self.subs,d[1]))?self.subs[d[1]]:null;if(sub&&sub.eose&&!sub.eosed){sub.eosed=true;try{sub.eose();}catch(e3){}}
    }
  };
  ws.onclose=retry;ws.onerror=retry;
};
Client.prototype._send=function(s,arr){try{if(s.ok&&s.ws.readyState===1){s.ws.send(JSON.stringify(arr));return true;}}catch(e){}return false;};
Client.prototype._status=function(){if(this.onstatus)try{this.onstatus(this.openCount());}catch(e){}};
Client.prototype.openCount=function(){var n=0,i;for(i=0;i<this.socks.length;i++)if(this.socks[i]&&this.socks[i].ok)n++;return n;};
Client.prototype.sub=function(id,filter,on,eose){
  var i;this.subs[id]={filter:filter,on:on,eose:eose,seen:{},seenN:0,eosed:false};
  for(i=0;i<this.socks.length;i++)this._send(this.socks[i],['REQ',id,filter]);
};
Client.prototype.unsub=function(id){
  var i;if(!this.subs[id])return;delete this.subs[id];
  for(i=0;i<this.socks.length;i++)this._send(this.socks[i],['CLOSE',id]);
};
Client.prototype.publish=function(ev){
  var i,n=0,s,now=new Date().getTime();
  for(i=0;i<this.socks.length;i++){s=this.socks[i];if(s&&!s.off&&!(s.mute&&now<s.mute)&&this._send(s,['EVENT',ev]))n++;}
  if(!n){this.queue.push(ev);if(this.queue.length>20)this.queue.shift();}
  this.sent++;return n;
};
Client.prototype.close=function(){
  var i;this.closed=true;this.subs={};this.queue=[];
  for(i=0;i<this.socks.length;i++){try{this.socks[i].ok=false;this.socks[i].ws.close();}catch(e){}}
  this._status();
};

var api={sha256:sha256,utf8:utf8,toHex:toHex,fromHex:fromHex,pubKey:pubKey,schnorrSign:schnorrSign,schnorrVerify:schnorrVerify,verifyEvent:verifyEvent,validShape:validShape,randomKeyHex:randomKeyHex,addEntropy:addEntropy,isWeakRandom:function(){return weakRandom;},makeEvent:makeEvent,Client:Client};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BTGNet=api;
})(typeof window!=='undefined'?window:this);
