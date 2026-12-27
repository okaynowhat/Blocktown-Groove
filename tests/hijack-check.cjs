// Can a stranger take over a build code or a challenge code? Eleven attacks and the regressions around them.
// Local test relay only (tests/relay.js on a spare port). No public relay is contacted.
const L=require('./online-lab.cjs');const {assert,N,sleep}=L;
const [PORT,PORT3,DEAD]=L.freePorts(3),Q='?lang=en&ns=tst1&relay=ws://localhost:'+PORT;
const now=()=>Math.floor(Date.now()/1000);
// A second small relay in this process. It answers a build search late (slow.delay) or never (slow.never), and holds only what the test gives it.
const slow={delay:0,never:false,events:[]};
const wss3=new L.WS.WebSocketServer({port:PORT3});
wss3.on('connection',ws=>ws.on('message',raw=>{let m;try{m=JSON.parse(raw);}catch(e){return;}
  if(m[0]==='EVENT'){ws.send(JSON.stringify(['OK',m[1].id,true,'']));return;}
  if(m[0]!=='REQ')return;const tag=((m[2]||{})['#t']||[])[0]||'',build=/-b-/.test(tag);
  if(build&&slow.never)return;
  setTimeout(()=>{if(ws.readyState!==1)return;for(const e of slow.events)if(e.tags.some(t=>t[0]==='t'&&t[1]===tag))ws.send(JSON.stringify(['EVENT',m[1],e]));ws.send(JSON.stringify(['EOSE',m[1]]));},build?slow.delay:0);
}));
(async()=>{
 const T=L.parts(),part=T.part;
 let relay=await L.startRelay(PORT);const browser=await L.launch();
 try{
  const F=await L.player(browser,{query:Q}),V=await L.player(browser,{query:Q});
  for(const x of [F,V]){await x.open();await x.enter(0);await x.online();}
  await V.run('window.__seen={};setInterval(function(){window.__seen[state]=1;if(state==="info"&&info)window.__seen["info:"+info.title]=1;},4);true');
  const fresh=()=>V.run('window.__seen={};if(visiting)leaveVisit();state="online";delete save.kc;persist();true');
  const me=JSON.parse(await F.run('JSON.stringify({pk:BTGNet.pubKey(ident()),name:NAMES[save.ni],n:save.ni,l:[save.look.skin,save.look.hair,save.look.hairc,save.look.shirt,save.look.pants],p:save.pet||0,d:DI,MW:MW})'));
  const tileA=me.MW*6+6,tileB=me.MW*6+7;
  // F builds two blocks and shares them. The code on F's screen has eight digits.
  const share=async()=>{await F.run('save.mods={};save.mods[DI]={};save.mods[DI]['+tileA+']=4;save.mods[DI]['+tileB+']=4;state="online";shareBuild();true');
    const c=await F.run('info.code+(info.chk||"")');await sleep(250);return c;};
  const twinBody=(c5,extra)=>Object.assign({n:me.n,l:me.l,p:me.p,d:me.d,m:[[tileA,8],[tileB,8]],k:c5,w:1,th:0},extra||{});   // same name, look, pet and block count as F
  const twin=(who,c5,at)=>who.pub('tst1:b:'+c5,['tst1-b-'+c5],twinBody(c5),at);
  const stampOf=pk=>N.keyStamp(pk).join(',');
  // A first visit by full code: the page with the friend's name and stamp, nothing entered yet, then one press.
  const full=async(c,pk)=>{await V.search('visit',c);
    await V.eq('[state,info&&info.title,JSON.stringify(info&&info.stamp),!!(info&&info.careful),!!visiting]',['info','Visit '+me.name+'?',JSON.stringify(N.keyStamp(pk||me.pk)),false,false],'full code, first visit: the name and the stamp are shown before anything is entered');
    await V.visitYes();};
  // A key ground until its three check digits match the code. It takes a few hundred tries, so a full code is no proof.
  const {schnorr}=require(require('node:path').join(__dirname,'node_modules','@noble/curves/secp256k1.js'));
  const grind=(kind,k5,chk)=>{let sk,tries=0;do{sk=require('node:crypto').randomBytes(32);tries++;}while(N.codeCheck(kind,k5,Buffer.from(schnorr.getPublicKey(sk)).toString('hex'))!==chk&&tries<200000);return{sk:sk.toString('hex'),tries};};
  let code=await share(),c5=code.slice(0,5);
  const A=L.stranger(relay.url);
  await part('SHARE: the code on the sharer\'s screen has eight digits and a stamp',async()=>{
    assert.match(code,/^[0-9]{8}$/);assert.equal(code.slice(5),N.codeCheck('b',c5,me.pk));
    await F.eq('JSON.stringify(info.stamp)',JSON.stringify(N.keyStamp(me.pk)));await F.eq('info.stamp.length',6);
    await F.eq('info.lines.indexOf(tr("codeOld"))>=0',true,'the share screen says that an older game or the VR game needs the first five numbers only');
  });

  await part('ATTACK 1: a backdated twin does not get in front of a full code',async()=>{
    await twin(A,c5,now()-600);await fresh();
    await full(code);
    await V.eq('[state,!!visiting,JSON.stringify(visiting&&visiting.m)]',['play',true,JSON.stringify([[tileA,4],[tileB,4]])]);
    await V.eq('!!window.__seen.pick',false,'the pick screen never opened');
  });
  await part('ATTACK 2: with the short code both are listed, told apart by stamp, in no fixed order, Back chosen',async()=>{
    const firsts=new Set();
    for(let i=0;i<12;i++){
      await fresh();await V.search('visit',c5);
      await V.eq('[state,pickList.length,pickSel]',['pick',2,2]);
      const pks=await V.run('pickList.map(function(o){return o.pk;})');
      assert.deepEqual(pks.slice().sort(),[me.pk,A.pk].sort());assert.notEqual(stampOf(pks[0]),stampOf(pks[1]),'the two rows carry different stamps');
      firsts.add(pks[0]);
    }
    assert.equal(firsts.size,2,'the stranger is not always first');
    await V.run('menuT=0;press("action");true');await V.eq('[state,!!visiting]',['online',false],'one press of the action button goes back, not in');
  });
  await part('ATTACK 3: six newer stranger keys cannot crowd the friend out',async()=>{
    code=await share();c5=code.slice(0,5);const crowd=[];
    for(let i=0;i<6;i++){const s=L.stranger(relay.url);crowd.push(s);await twin(s,c5,now()+1+i);}
    await fresh();await full(code);
    await V.eq('[state,JSON.stringify(visiting&&visiting.m)]',['play',JSON.stringify([[tileA,4],[tileB,4]])],'full code: only the friend is offered');
    await fresh();await V.search('visit',c5);
    await V.eq('[state,info&&info.title,!!window.__seen.pick,!!visiting]',['info','Too many answers',false,false],'short code: told that there are too many, strangers are not listed');
    crowd.forEach(s=>s.close());
  });
  await part('ATTACK 4: one key cannot flood the tag with other entries',async()=>{
    code=await share();c5=code.slice(0,5);const B=L.stranger(relay.url);
    for(let i=0;i<30;i++)await B.pub('tst1:b:9'+String(1000+i),['tst1-b-'+c5],twinBody(c5),now()+1+(i%10));
    await fresh();await full(code);
    await V.eq('[state,JSON.stringify(visiting&&visiting.m)]',['play',JSON.stringify([[tileA,4],[tileB,4]])],'30 entries under other names: none is a candidate, the friend is found');
    await fresh();await V.search('visit',c5);
    await V.eq('[state,info&&info.title,info&&info.careful]',['info','Short code',true],'short code: only the friend is a candidate');
    for(let i=30;i<45;i++)await B.pub('tst1:b:9'+String(1000+i),['tst1-b-'+c5],twinBody(c5),now()+20+(i%10));
    for(const digits of [code,c5]){await fresh();await V.search('visit',digits);
      await V.eq('[state,info&&info.title,!!visiting,!!window.__seen.pick]',['info','Too many answers',false,false],'45 entries push the friend out of the relay answer: the game says so, it never says nothing was found and never shows a stranger');}
    B.close();
  });
  await part('ATTACK 5: a key ground to give the same check digits is listed beside the friend, never entered silently',async()=>{
    code=await share();c5=code.slice(0,5);const g=grind('b',c5,code.slice(5));
    const G=L.stranger(relay.url,g.sk);assert.equal(N.codeCheck('b',c5,G.pk),code.slice(5),'ground a matching key in '+g.tries+' tries');
    await twin(G,c5,now()-300);await fresh();await V.search('visit',code);
    await V.eq('[state,pickList.length,pickSel,!!visiting]',['pick',2,2,false]);
    const pks=await V.run('pickList.map(function(o){return o.pk;})');assert.deepEqual(pks.slice().sort(),[me.pk,G.pk].sort());
    assert.notEqual(stampOf(me.pk),stampOf(G.pk));G.close();
  });
  await part('ATTACK 6: a code visited before remembers its player',async()=>{
    code=await share();c5=code.slice(0,5);await fresh();
    await V.search('visit',c5);
    await V.eq('[state,info.title,info.careful,info.sel,JSON.stringify(info.stamp)]',['info','Short code',true,0,JSON.stringify(N.keyStamp(me.pk))],'first visit by short code: a caution with the stamp, Back chosen');
    await V.run('menuT=0;press("right");press("action");true');
    await V.eq('[state,JSON.stringify(visiting&&visiting.m),JSON.stringify(save.kc)]',['play',JSON.stringify([[tileA,4],[tileB,4]]),JSON.stringify([['b'+c5,me.pk]])]);
    await V.run('leaveVisit();state="online";true');
    await twin(A,c5,now()-600);
    await V.search('visit',c5);
    await V.eq('[state,pickList.length,pickList[0].pk,pickKnown,pickSel]',['pick',2,me.pk,me.pk,0],'the friend is first, marked and chosen');
    await V.run('state="online";true');
    await V.search('visit',code);await V.eq('[state,!!visiting]',['play',true],'and the full code goes straight in');
    await V.run('leaveVisit();state="online";true');
    // A relay that holds only the stranger.
    await relay.stop();relay=await L.startRelay(PORT);const A2=L.stranger(relay.url,A.sk);await twin(A2,c5,now()-600);
    await V.until('netN>0',20000);
    await V.search('visit',c5);
    await V.eq('[state,info.title,info.careful,info.sel]',['info','Not the same player',true,0]);
    await V.run('menuT=0;press("break");true');
    await V.eq('[state,!!visiting,JSON.stringify(save.kc)]',['online',false,JSON.stringify([['b'+c5,me.pk]])],'one press of Back returns to the menu; nothing was visited and the memory is unchanged');
    await V.search('visit',c5);await V.run('menuT=0;press("action");true');await V.eq('[state,!!visiting]',['online',false],'the action button is on Back as well');
    A2.close();await F.until('netN>0',20000);
  });
  await part('ATTACK 7: challenge codes get the same protection',async()=>{
    await F.run('save.best=save.best||{};save.best[CHARTS[0].id]=777;lbI=0;lbOff=false;state="lb";lbAct(1);true');
    let cc=await F.run('info.code+(info.chk||"")');assert.match(cc,/^[0-9]{8}$/);await sleep(250);let k5=cc.slice(0,5);
    const chal=(who,k,at,s)=>who.pub('tst1:c:'+k,['tst1-c-'+k],{n:me.n,l:me.l,p:me.p,s:s||778,c:0},at);
    const A3=L.stranger(relay.url);await chal(A3,k5,now()-600);
    await fresh();await V.search('chal',cc);
    await V.eq('[state,info.title.indexOf("Challenge from")===0,info.lines[0].indexOf("777")>=0,JSON.stringify(info.stamp),!!window.__seen.pick]',['info',true,true,JSON.stringify(N.keyStamp(me.pk)),false],'full code: the friend\'s score and stamp, no pick screen');
    await V.eq('save.kc===undefined',true,'the challenge page is only shown: no key is remembered before a press');
    await V.run('menuT=0;press("break");true');await V.eq('[state,save.kc===undefined]',['online',true],'Back remembers nothing');
    await V.search('chal',cc);await V.run('menuT=0;press("action");true');
    await V.eq('[!!battle,JSON.stringify(save.kc)]',[true,JSON.stringify([['c'+k5,me.pk]])],'"Play now" starts the song and remembers the key');
    await V.run('battle=null;setGain(0.3);state="online";true');
    await V.search('chal',cc);await V.eq('[state,info.title.indexOf("Challenge from")===0,JSON.stringify(save.kc)]',['info',true,JSON.stringify([['c'+k5,me.pk]])],'a remembered challenge opens the same page again');
    const crowd=[];for(let i=0;i<6;i++){const s=L.stranger(relay.url);crowd.push(s);await chal(s,k5,now()+1+i);}
    await V.run('delete save.kc;state="online";true');await V.search('chal',cc);
    await V.eq('[state,info.lines[0].indexOf("777")>=0]',['info',true],'six newer keys do not crowd the friend out of a full challenge code');
    await fresh();await V.search('chal',k5);await V.eq('[state,info.title]',['info','Too many answers']);
    crowd.forEach(s=>s.close());
    // swap after a first use
    await F.run('state="lb";lbAct(1);true');cc=await F.run('info.code+(info.chk||"")');k5=cc.slice(0,5);await sleep(250);
    await fresh();await V.search('chal',k5);await V.eq('[state,info.title]',['info','Short code']);
    await V.run('menuT=0;press("right");press("action");true');await V.eq('[state,info.title.indexOf("Challenge from")===0]',['info',true]);
    await chal(A3,k5,now()-600);
    await V.run('state="online";true');await V.search('chal',k5);
    await V.eq('[state,pickList[0].pk,pickKnown,pickSel]',['pick',me.pk,me.pk,0]);
    await V.run('menuT=0;press("action");true');await V.eq('[state,info.lines[0].indexOf("777")>=0]',['info',true]);
    A3.close();
  });

  await part('ATTACK 8: the friend\'s entry is gone and a ground key answers the full code: nothing is entered or remembered without a press',async()=>{
    const FK=L.stranger(relay.url),k5='4'+String(Date.now()%10000).padStart(4,'0'),chk=N.codeCheck('b',k5,FK.pk),g=grind('b',k5,chk);
    const G=L.stranger(relay.url,g.sk);await twin(G,k5,now()-60);   // the friend's own entry is on no relay
    await fresh();await V.search('visit',k5+chk);
    await V.eq('[state,info.title,JSON.stringify(info.stamp),!!info.careful,!!visiting,save.kc===undefined]',['info','Visit '+me.name+'?',JSON.stringify(N.keyStamp(G.pk)),false,false,true],'the full code of the friend, answered by a stranger in '+g.tries+' tries: the game stops at a page with the stranger\'s stamp');
    assert.notEqual(stampOf(G.pk),stampOf(FK.pk),'which is not the stamp on the friend\'s share screen');
    await V.eq('Object.keys(window.__seen).filter(function(k){return k==="play";}).length',0,'the build was never entered');
    await V.run('menuT=0;press("break");true');await V.eq('[state,!!visiting,save.kc===undefined]',['online',false,true],'Back leaves, and no key was remembered');
    FK.close();G.close();
  });
  await part('ATTACK 8b: the same for a challenge code: a ground key that is only looked at is not "the one from last time"',async()=>{
    const FK=L.stranger(relay.url),k5='6'+String(Date.now()%10000).padStart(4,'0'),chk=N.codeCheck('c',k5,FK.pk),g=grind('c',k5,chk);
    const chal=(who,s,at)=>who.pub('tst1:c:'+k5,['tst1-c-'+k5],{n:me.n,l:me.l,p:me.p,s:s,c:0},at);
    const G=L.stranger(relay.url,g.sk);await chal(G,500,now()-60);   // the friend's own entry is on no relay
    await fresh();await V.search('chal',k5+chk);
    await V.eq('[state,info.title.indexOf("Challenge from")===0,JSON.stringify(info.stamp),!!battle,save.kc===undefined]',['info',true,JSON.stringify(N.keyStamp(G.pk)),false,true],'the stranger\'s challenge page is shown with the stranger\'s stamp, and nothing is remembered');
    assert.notEqual(stampOf(G.pk),stampOf(FK.pk));
    await V.run('menuT=0;press("break");true');await V.eq('[state,save.kc===undefined]',['online',true],'Back leaves, and no key was remembered');
    await chal(FK,400,now()-30);   // the friend's entry is back
    await V.search('chal',k5+chk);
    await V.eq('[state,pickList.length,pickKnown,pickSel,!!battle]',['pick',2,'',2,false],'both are listed, the stranger is not marked "Same one as last time", Back is chosen');
    assert.deepEqual((await V.run('pickList.map(function(o){return o.pk;})')).slice().sort(),[FK.pk,G.pk].sort());
    FK.close();G.close();
  });
  await part('ATTACK 9: the friend\'s entry is only on a relay that answers late or never',async()=>{
    const FK=L.stranger(relay.url),k5='5'+String(Date.now()%10000).padStart(4,'0'),chk=N.codeCheck('b',k5,FK.pk),g=grind('b',k5,chk);
    const G=L.stranger(relay.url,g.sk);await twin(G,k5,now()-60);                                  // the stranger's twin is on the fast relay
    slow.events.push(N.makeEvent(FK.sk,30078,[['d','tst1:b:'+k5],['t','tst1-b-'+k5]],FK.body(Object.assign(twinBody(k5),{m:[[tileA,4],[tileB,4]]}))));   // the friend's build is on the slow one only
    const V2=await L.player(browser,{query:Q+',ws://localhost:'+PORT3});await V2.open();await V2.enter(0);await V2.online();await V2.until('netN===2');
    for(const d of [700,2500]){
      slow.delay=d;await V2.run('delete save.kc;state="online";true');await V2.search('visit',k5+chk);
      await V2.eq('[state,pickList.length,pickSel,pickKnown,!!visiting]',['pick',2,2,'',false],'answer '+d+' ms late: the search waits for it, both are listed, Back is chosen');
      const pks=await V2.run('pickList.map(function(o){return o.pk;})');assert.deepEqual(pks.slice().sort(),[FK.pk,G.pk].sort());assert.notEqual(stampOf(FK.pk),stampOf(G.pk));
    }
    slow.never=true;await V2.run('state="online";true');const t0=Date.now();await V2.search('visit',k5+chk);
    assert.ok(Date.now()-t0>=7000,'the search waited for the silent relay up to its time limit ('+(Date.now()-t0)+' ms)');
    await V2.eq('[state,info.title,info.careful,info.sel,JSON.stringify(info.stamp),info.lines[0]]',['info','Not every server answered',true,0,JSON.stringify(N.keyStamp(G.pk)),'So the game cannot check who made this.'],'no answer from one relay: a caution with the stamp, Back chosen');
    await V2.run('menuT=0;press("action");true');await V2.eq('[state,!!visiting]',['online',false],'one press of the action button goes back, not in');
    await V2.search('visit',k5+chk);await V2.run('menuT=0;press("right");press("action");true');
    await V2.eq('[state,JSON.stringify(visiting&&visiting.m),save.kc===undefined]',['play',JSON.stringify([[tileA,8],[tileB,8]]),true],'going on anyway is possible, but a visit made while a relay was silent is not remembered');
    slow.never=false;slow.delay=0;await V2.run('leaveVisit();state="online";true');await V2.search('visit',k5+chk);
    await V2.eq('[state,pickList.length,pickKnown,pickSel]',['pick',2,'',2],'so when the friend\'s entry is back, the stranger is not marked as known and not chosen');
    await V2.check();await V2.close();FK.close();G.close();
  });
  await part('ATTACK 9b: one relay of the list is down: a first visit is cautioned every time and never remembered, a remembered friend goes straight in',async()=>{
    const FK=L.stranger(relay.url),k5='7'+String(Date.now()%10000).padStart(4,'0'),chk=N.codeCheck('b',k5,FK.pk);
    await twin(FK,k5,now()-60);
    const V3=await L.player(browser,{query:Q+',ws://localhost:'+DEAD});await V3.open();await V3.enter(0);await V3.online();   // nothing listens on that port
    for(let i=1;i<=2;i++){
      await V3.search('visit',k5+chk);
      await V3.eq('[state,info.title,info.careful,info.sel,JSON.stringify(info.stamp),!!visiting]',['info','Not every server answered',true,0,JSON.stringify(N.keyStamp(FK.pk)),false],'visit '+i+': the caution with the stamp, Back chosen');
      await V3.run('menuT=0;press("right");press("action");true');
      await V3.eq('[state,!!visiting,save.kc===undefined]',['play',true,true],'visit '+i+': going on is possible and is not remembered');
      await V3.run('leaveVisit();state="online";true');
    }
    await V3.run('rememberKey("b","'+k5+'","'+FK.pk+'");true');   // as after a visit made while every relay answered
    await V3.search('visit',k5+chk);
    await V3.eq('[state,!!visiting]',['play',true],'a friend this device remembers is entered without the caution, also with a relay down');
    await V3.check();await V3.close();FK.close();
  });
  await part('ATTACK 10: two answers with the same stamp are never offered as a choice',async()=>{
    code=await share();c5=code.slice(0,5);const A4=L.stranger(relay.url);await twin(A4,c5,now()-600);
    await fresh();await V.search('visit',c5);await V.eq('[state,pickList.length]',['pick',2],'with different stamps both are listed');
    // A key with a chosen stamp costs about 2 to the power 36 slow tries, too many for a test. So the stamp itself is made equal here.
    await V.run('window.__ks=BTGNet.keyStamp;BTGNet.keyStamp=function(){return [1,2,3,4,5,6];};window.__seen={};state="online";true');
    await V.search('visit',c5);
    await V.eq('[state,info&&info.title,!!window.__seen.pick,!!visiting]',['info','Too many answers',false,false],'rows that could not be told apart are not shown; the player is told to ask for a new code');
    await V.run('BTGNet.keyStamp=window.__ks;state="online";true');A4.close();
  });

  await part('REGRESSION wire format: a share sends exactly what 4.0.0 sent',async()=>{
    const tap=L.tap(relay.url);await tap.ready;await sleep(150);tap.events.length=0;
    await F.run('save.node=null;true');const c=await share();await sleep(300);
    const mine=tap.events.filter(e=>e.pubkey===me.pk);assert.equal(mine.length,1);const e=mine[0],o=JSON.parse(e.content);
    assert.equal(e.kind,30078);assert.deepEqual(e.tags,[['d','tst1:b:'+c.slice(0,5)],['t','tst1-b-'+c.slice(0,5)]]);
    assert.match(o.k,/^[0-9]{5}$/);assert.equal(o.k,c.slice(0,5));
    assert.deepEqual(Object.keys(o).sort(),['d','k','l','m','n','p','th','v','w']);
    assert.equal(c.slice(5),N.codeCheck('b',o.k,e.pubkey),'the three extra digits come from the code and the key; nothing new travels');
    tap.close();
  });
  await part('REGRESSION honest paths',async()=>{
    const c=await share();await fresh();
    await V.search('visit',c);await sleep(60);await V.eq('[state,!!visiting,Object.keys(window.__seen).filter(function(k){return k==="pick"||k.indexOf("info:")===0;}).sort().join()]',['info',false,'info:Searching...,info:Visit '+me.name+'?'],'one sharer, full code: one page with the name and the stamp, and no other screen');
    await V.eq('[JSON.stringify(info.stamp),info.lines.join("|")]',[JSON.stringify(N.keyStamp(me.pk)),'Ask your friend: is this their stamp?']);
    await V.visitYes();await V.eq('[state,!!visiting,JSON.stringify(save.kc)]',['play',true,JSON.stringify([['b'+c.slice(0,5),me.pk]])],'one press goes in, and the key is remembered');
    await V.run('leaveVisit();state="online";true');await V.search('visit',c);await V.eq('[state,!!visiting]',['play',true],'the second visit with the same code goes straight in');
    // Two honest players who happen to share one five-digit code.
    const H=await L.player(browser,{query:Q});await H.open();await H.enter(0);await H.online();
    await H.run('genCode=function(){return "'+c.slice(0,5)+'";};save.mods={};save.mods[DI]={};save.mods[DI]['+(tileA+3)+']=4;state="online";shareBuild();true');
    const ch=await H.run('info.code+(info.chk||"")');assert.equal(ch.slice(0,5),c.slice(0,5));await sleep(250);
    await fresh();await V.search('visit',c.slice(0,5));await V.eq('[state,pickList.length]',['pick',2],'short code: both are listed');
    await fresh();await V.search('visit',ch,{yes:true});await V.eq('[state,JSON.stringify(visiting.m)]',['play',JSON.stringify([[tileA+3,4]])],'full code: only the right one');
    await fresh();await V.search('visit',c,{yes:true});await V.eq('[state,JSON.stringify(visiting.m)]',['play',JSON.stringify([[tileA,4],[tileB,4]])]);
    await fresh();await V.search('visit','00001234');await V.eq('[state,info.title]',['info','Nothing found for that code.'],'a code nobody published');
    await fresh();await V.search('visit','00001');await V.eq('[state,info.title]',['info','Nothing found for that code.']);
    await fresh();await V.run('codeOpen("visit");code=[1,2,3,4,5,6,-1,-1];codeOk();true');
    await V.eq('[state,toastMsg]',['code','Fill in all 8 numbers, or only the first 5.'],'a half filled check part stays on the screen');
    await H.close();
  });
  await part('REGRESSION controller: codes are entered with the D-pad alone',async()=>{
    await V.run('window.pad={buttons:[],axes:[0,0]};Object.defineProperty(navigator,"getGamepads",{configurable:true,value:function(){return [window.pad]}});state="online";true');
    const pad=n=>V.run('window.pad.buttons['+n+']=1;pollPad();window.pad.buttons['+n+']=0;pollPad();true');
    const UP=12,DOWN=13,LEFT=14,RIGHT=15,GO=0,BACK=1;
    const dial=async(digits,emptyFrom)=>{for(let i=0;i<digits.length;i++){const d=+digits[i],n=i<5?d:d+1;for(let k=0;k<n;k++)await pad(UP);if(i<digits.length-1)await pad(RIGHT);}};
    const c=await share();await fresh();
    await V.run('codeOpen("visit");true');await V.eq('code.length',8);
    await dial(c);await V.eq('code.join("")',c);await sleep(300);await pad(GO);
    await V.until('state==="info"&&!info.wait');await V.eq('info.title','Visit '+me.name+'?');await sleep(450);await pad(GO);
    await V.until('state==="play"');await V.eq('JSON.stringify(visiting.m)',JSON.stringify([[tileA,4],[tileB,4]]),'eight digits by D-pad reach the friend');
    await fresh();await V.run('codeOpen("visit");true');await dial(c.slice(0,5));await V.eq('JSON.stringify(code.slice(5))','[-1,-1,-1]');await sleep(300);await pad(GO);
    await V.until('state==="info"&&!info.wait');await V.eq('info.title','Short code','five digits with three empty boxes is a short code');
    await pad(BACK);await V.eq('state','online');
    await V.run('codeOpen("visit");true');await pad(LEFT);await V.eq('codeI',7,'left from the first box wraps to the eighth');await pad(DOWN);await V.eq('code[7]',9);await pad(UP);await pad(UP);await V.eq('code[7]',0);await pad(DOWN);await V.eq('code[7]',-1);
    await pad(UP);await sleep(300);await pad(GO);await V.eq('[state,toastMsg]',['code','Fill in all 8 numbers, or only the first 5.']);
    await V.run('codeOpen("join");true');await V.eq('code.length',5,'a room code still has five boxes');await pad(LEFT);await V.eq('codeI',4);await pad(UP);await V.eq('code[4]',1);await pad(BACK);
    await V.run('codeOpen("chal");true');await V.p.keyboard.type('12345678');await V.eq('[code.join(""),codeI]',['12345678',7]);await V.p.keyboard.press('Backspace');await V.eq('[code[7],codeI]',[-1,6]);await V.run('state="online";true');
  });
  await part('REGRESSION saves: the memory of codes is optional, repaired and never leaves the device',async()=>{
    const S=await L.player(browser,{query:'?lang=en'});await S.open();
    const good=[];for(let i=0;i<31;i++)good.push(['b'+String(10000+i),'ab'.repeat(32)]);
    const slot=x=>Object.assign({name:'Dash',ni:0,look:{skin:0,hair:1,hairc:0,shirt:0,pants:0},coins:7,blocks:10,items:{},done:{},owned:{},wear:{},seenHelp:1},x);
    const put=slots=>S.run('localStorage.setItem("blocktown-groove-v2",'+JSON.stringify(JSON.stringify({fmt:1,cur:0,online:false,slots}))+');true');
    await put([slot({}),slot({kc:good.concat([['x12345','ab'.repeat(32)],['b1234','ab'.repeat(32)],['b12345','AB'.repeat(32)],['b12345','zz'],'b12345',[1,2],['c00001','cd'.repeat(32)]])}),slot({kc:'nonsense'})]);
    await S.open();
    await S.eq('[store.slots[0].kc===undefined,store.slots[0].coins,store.slots[1].kc.length,store.slots[1].kc[29][0],store.slots[1].kc[0][0],store.slots[2].kc===undefined]',[true,7,30,'c00001','b10002',true],'a save without the field loads; a damaged list is cut to 30 good pairs');
    await S.enter(1);await S.eq('typeof portable(save).kc+typeof portable(save).rl+JSON.stringify(portable(save)).indexOf("abab")','undefinedundefined-1','a travel file carries neither the code memory nor the relay list');
    await S.run('pauseAct(9);eraseProfile(1);true');await S.eq('JSON.parse(localStorage.getItem("blocktown-groove-v2")).slots[1]',null,'deleting the player removes it');
    await S.check();await S.close();
  });
  await part('REGRESSION layout and language: the new screens fit the canvas in English and Estonian',async()=>{
    const keys=['visitAskT','stampAsk','partT','partWarn','pickNoStamp','codeOld','pickWarn2','codeHint5','codePart','shortT','shortWarn','shortWarn2','visitGo','seenBefore','changedT','changedP','changedP2','goOn','tooManyT','tooMany','yourStamp','stampTell','stampOf'];
    await V.eq('JSON.stringify('+JSON.stringify(keys)+'.filter(function(k){return !L.en[k]||!L.et[k]||L.en[k]===L.et[k]||/[\\u2013\\u2014]/.test(L.en[k]+L.et[k]);}))','[]','every new text exists in both languages');
    // Record every text and box drawn in one frame, then look for anything outside the canvas or on top of something else.
    await V.run('window.__boxes=null;(function(){var ft=ctx.fillText;ctx.fillText=function(s,x,y){if(window.__boxes){var w=ctx.measureText(s).width,h=parseInt(/([0-9.]+)px/.exec(ctx.font)[1],10),a=ctx.textAlign;window.__boxes.push([String(s),a==="center"?x-w/2:(a==="right"?x-w:x),y-h*0.8,w,h]);}return ft.apply(ctx,arguments);};})();true');
    const frame=async(setup)=>{await V.run(setup+';true');await sleep(80);await V.run('window.__boxes=[];true');await sleep(120);const b=await V.run('var b=window.__boxes;window.__boxes=null;b');
      const seen=new Map();for(const x of b)seen.set(x[0]+'|'+Math.round(x[1])+'|'+Math.round(x[2]),x);return [...seen.values()];};
    const fits=(b,name)=>{
      assert.ok(b.length>2,name+': something was drawn');
      for(const x of b)assert.ok(x[1]>=4&&x[1]+x[3]<=956&&x[2]>=0&&x[2]+x[4]<=540,name+': "'+x[0]+'" is outside the canvas ('+x.slice(1).map(Math.round)+')');
      for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){const p=b[i],q=b[j];
        const ox=Math.min(p[1]+p[3],q[1]+q[3])-Math.max(p[1],q[1]),oy=Math.min(p[2]+p[4],q[2]+q[4])-Math.max(p[2],q[2]);
        assert.ok(p[0]===q[0]||!(ox>2&&oy>3),name+': "'+p[0]+'" overlaps "'+q[0]+'"');}
    };
    const o=(pk,n)=>'{n:'+n+',l:[0,1,0,0,0],p:1,pk:"'+pk+'",m:[[1,4],[2,4]],s:500,c:0}';
    const rows='['+[me.pk,'cd'.repeat(32),'ef'.repeat(32),'12'.repeat(32)].map((k,i)=>o(k,i*7)).join(',')+']';
    for(const lang of ['en','et']){
      await V.run('setLang("'+lang+'");toastT=0;true');
      fits(await frame('showInfo({title:tr("buildCode"),code:"12345",chk:"678",stamp:myStamp(),stampK:"yourStamp",lines:[tr("buildP",tr(D.nameK)),tr("stampTell"),tr("codeOld")],back:"online"})'),lang+' share screen');
      fits(await frame('showInfo({title:tr("chalMade"),code:"12345",chk:"678",stamp:myStamp(),stampK:"yourStamp",lines:[tr("chalMadeP",123456,CHARTS[3].name),tr("stampTell"),tr("codeOld")],back:"lb"})'),lang+' challenge code screen');
      const pb=await frame('pickList='+rows+';pickKnown="'+me.pk+'";pickSel=0;state="pick"');fits(pb,lang+' pick screen with four rows');
      const want=await V.run('tr("pickNoStamp")');assert.ok(pb.some(x=>x[0]===want),lang+': the pick screen says what to do when the friend has no stamp');
      fits(await frame('showInfo({title:tr("shortT"),look:lookArr([0,1,0,0,0]),stamp:myStamp(),lines:[tr("shortWarn"),tr("shortWarn2")],careful:true,sel:0,btn:tr("visitGo"),act:function(){},back:"online"})'),lang+' short code screen');
      fits(await frame('showInfo({title:tr("partT"),look:lookArr([0,1,0,0,0]),stamp:myStamp(),lines:[tr("partWarn"),tr("shortWarn2")],careful:true,sel:0,btn:tr("visitGo"),act:function(){},back:"online"})'),lang+' missing answer screen');
      for(const nm of await V.run('[NAMES[0],NAMES.slice().sort(function(a,b){return b.length-a.length;})[0]]'))fits(await frame('showInfo({title:tr("visitAskT",'+JSON.stringify(nm)+'),look:lookArr([0,1,0,0,0]),stamp:myStamp(),lines:[tr("stampAsk")],btn:tr("visitGo"),act:function(){},back:"online"})'),lang+' visit page for '+nm);
      fits(await frame('showInfo({title:tr("changedT"),lines:[tr("changedP"),tr("changedP2")],careful:true,sel:0,btn:tr("goOn"),act:function(){},back:"online"})'),lang+' changed screen');
      fits(await frame('showInfo({title:tr("tooManyT"),lines:[tr("tooMany")],back:"online"})'),lang+' too many screen');
      fits(await frame('chalShow('+o(me.pk,3)+')'),lang+' challenge screen');
      fits(await frame('codeOpen("visit");code=[1,2,3,4,5,6,-1,8]'),lang+' code entry with eight boxes');
      fits(await frame('codeOpen("join")'),lang+' room code entry');
    }
    await V.run('setLang("en");state="online";true');
  });
  await V.check();await F.check();
 }catch(e){T.failed.push('crashed');console.log('FAIL crashed',e&&e.stack||e);}
 await browser.close();await relay.stop();wss3.close();
 console.log(T.failed.length?'HIJACK FAIL: '+T.failed.join('; '):'HIJACK OK');process.exit(T.failed.length?1:0);
})();
