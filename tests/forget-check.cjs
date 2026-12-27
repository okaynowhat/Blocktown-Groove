// Deleting a player who ever went online: every relay is asked, the answers are shown honestly, and nothing connects
// before someone agrees. Three small relays in this process plus tests/relay.js, all on localhost.
const L=require('./online-lab.cjs');const {assert,sleep,N,WS}=L;
const PORTS=L.freePorts(4),REAL=PORTS.pop(),URLS=PORTS.map(p=>'ws://localhost:'+p),KEY='blocktown-groove-v2';
const Q='?lang=en&ns=tst1&relay='+URLS.join(',');
const got=[[],[],[]],mode=['ok','ok','ok'];
PORTS.forEach((port,i)=>{const wss=new WS.WebSocketServer({port});wss.on('connection',ws=>ws.on('message',raw=>{
  let m;try{m=JSON.parse(raw);}catch(e){return;}
  if(m[0]==='REQ'){ws.send(JSON.stringify(['EOSE',m[1]]));return;}
  if(m[0]!=='EVENT')return;got[i].push(m[1]);
  if(m[1].kind!==5||mode[i]==='ok')ws.send(JSON.stringify(['OK',m[1].id,true,'']));
  else if(mode[i]==='no')ws.send(JSON.stringify(['OK',m[1].id,false,'blocked: no']));
}));});
const {schnorr}=require(require('node:path').join(__dirname,'node_modules','@noble/curves/secp256k1.js'));
const signed=e=>{try{const id=require('node:crypto').createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]),'utf8').digest('hex');
  return id===e.id&&schnorr.verify(Buffer.from(e.sig,'hex'),Buffer.from(e.id,'hex'),Buffer.from(e.pubkey,'hex'));}catch(x){return false;}};
const fives=()=>got.map(g=>g.filter(e=>e.kind===5));
const reset=()=>{got.forEach(g=>g.length=0);mode[0]=mode[1]=mode[2]='ok';};
(async()=>{
 const T=L.parts(),part=T.part;const browser=await L.launch();const relay=await L.startRelay(REAL);
 try{
  const ws=x=>x.p.evaluate(()=>window.__ws.slice());
  const lines=x=>x.p.evaluate(()=>Array.from(document.querySelectorAll('#sheet p'),e=>e.textContent));
  const buttons=x=>x.p.evaluate(()=>Array.from(document.querySelectorAll('#sheet button'),b=>b.textContent));
  const head=x=>x.p.evaluate(()=>(document.querySelector('#sheet h1')||{}).textContent||'');
  const click=(x,name)=>x.p.getByRole('button',{name,exact:true}).click();
  const stored=async x=>JSON.parse(await x.p.evaluate(k=>localStorage.getItem(k),KEY));
  const slot=o=>Object.assign({name:'Dash',ni:0,look:{skin:0,hair:1,hairc:0,shirt:0,pants:0},coins:0,blocks:10,items:{},done:{},owned:{},wear:{},seenHelp:1},o);
  const seed=(x,slots,extra)=>x.p.evaluate(a=>localStorage.setItem(a[0],a[1]),[KEY,JSON.stringify(Object.assign({fmt:1,cur:0,online:false,slots},extra||{}))]);
  // Go to the player screen and delete through the game's own confirmation, with the keys a player would use.
  const del=async(x,i)=>{await x.run('if(save){pauseAct(9);}state="profiles";menuT=0;pdel=-1;psel='+(i||0)+';askDel('+(i||0)+');true');
    await x.eq('pdel',i||0);await x.run('press("down");press("action");true');};
  // A player who went online, got a best score and shared a build.
  const played=async x=>{
    await x.open();await x.enter(0);await x.online();
    await x.run('save.done[CHARTS[0].id]=1;save.best=save.best||{};startBattle(CHARTS[0],"free");battle.notes.forEach(function(n){n.hit=1;});battle.score=1400;battle.t0=clock()-battle.end-1;updateBattle();battle=null;state="play";true');
    await x.run('save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;state="online";shareBuild();true');
    const o={pk:await x.run('BTGNet.pubKey(save.sk)'),c5:(await x.run('info.code+(info.chk||"")')).slice(0,5),song:await x.run('CHARTS[0].id')};
    await x.run('state="play";persist();true');await sleep(300);return o;
  };
  const tagsOf=e=>e.tags.filter(t=>t[0]==='a').map(t=>t[1]);

  const A=await L.player(browser,{query:Q});
  await part('F1: all three relays get the request, and only then is the player erased',async()=>{
    reset();const me=await played(A);const charts=await A.run('CHARTS.map(function(c){return c.id;})');assert.ok(charts.length>=10&&charts.every(c=>typeof c==='string'&&c.length>0));
    await A.eq('JSON.stringify(save.rl)',JSON.stringify(URLS),'the relays the player used are remembered');
    const before=(await ws(A)).length;await del(A,0);
    await A.eq('state','deck');assert.equal(await head(A),'Ask the servers to delete too?');
    assert.deepEqual(await buttons(A),['Keep the player','Ask the servers, then delete','Delete on this device only']);
    assert.ok((await lines(A)).some(t=>t==='Servers: localhost:'+PORTS[0]+', localhost:'+PORTS[1]+', localhost:'+PORTS[2]+''),'the servers are named before anything connects');
    assert.equal((await ws(A)).length,before,'no connection before a yes');assert.ok((await stored(A)).slots[0],'the player is still there');
    await click(A,'Ask the servers, then delete');await A.p.getByText('Player deleted',{exact:true}).waitFor();
    const f=fives();assert.deepEqual(f.map(g=>g.length),[1,1,1],'one request per relay');
    for(const g of f){const e=g[0];assert.equal(e.pubkey,me.pk);assert.equal(e.content,'');assert.ok(signed(e),'signed by the player\'s key');
      const a=tagsOf(e);assert.ok(a.indexOf('30078:'+me.pk+':tst1:s:'+me.song)>=0&&a.indexOf('30078:'+me.pk+':tst1:b:'+me.c5)>=0&&a.indexOf('30078:'+me.pk+':tst1:v:d3')>=0,'names the score, the build code and the oldest vote');
      for(let d=3;d<=10;d++)assert.ok(a.indexOf('30078:'+me.pk+':tst1:v:d'+d)>=0,'the request names the vote of district '+d);
      for(const c of charts)assert.ok(a.indexOf('30078:'+me.pk+':tst1:s:'+c)>=0,'the request names the score of song '+c);
      assert.ok(a.every(t=>t.indexOf('30078:'+me.pk+':')===0));assert.deepEqual(e.tags.filter(t=>t[0]==='k'),[['k','30078']]);}
    assert.deepEqual((await lines(A)).filter(t=>/: took the request$/.test(t)).length,3);
    await A.eq('store.slots[0]',null);assert.equal((await stored(A)).slots[0],null);
    await click(A,'OK');await A.eq('[state,pdel]',['profiles',-1]);await A.check();
  });
  await part('F2: a player whose online switch is off is still covered, after a yes',async()=>{
    reset();await played(A);await A.run('openOnline();menuT=0;onlineAct(0);true');await A.eq('[save.online,!!net]',[false,false]);
    const before=(await ws(A)).length;await del(A,0);
    await A.eq('state','deck');await sleep(300);assert.equal((await ws(A)).length,before,'nothing connects until the button is pressed');assert.deepEqual(fives().map(g=>g.length),[0,0,0]);
    await click(A,'Ask the servers, then delete');await A.p.getByText('Player deleted',{exact:true}).waitFor();
    assert.deepEqual(fives().map(g=>g.length),[1,1,1]);assert.equal((await ws(A)).length,before+3);await click(A,'OK');
  });
  await part('F4: silent and refusing relays are reported, the player is kept, and a retry asks only the ones still open',async()=>{
    reset();await played(A);const sk=await A.run('save.sk');mode[1]='silent';mode[2]='no';
    await del(A,0);await click(A,'Ask the servers, then delete');
    assert.equal(await head(A),'Asking the servers...');assert.deepEqual(await buttons(A),[]);
    // While waiting, Back, Escape and the pad do nothing, and a second request cannot start.
    await A.p.keyboard.press('Escape');await A.p.keyboard.press('x');await A.run('press("break");press("action");press("pause");forgetRun(0);true');
    await A.eq('[state,!!fgJob]',['deck',true]);assert.equal(await head(A),'Asking the servers...');
    await A.p.getByText('Not every server said yes',{exact:true}).waitFor({timeout:12000});
    const l=await lines(A);assert.deepEqual(l.slice(0,3),['localhost:'+PORTS[0]+': took the request','localhost:'+PORTS[1]+': no answer','localhost:'+PORTS[2]+': said no']);
    assert.deepEqual(await buttons(A),['Try again','Delete anyway','Keep the player']);
    const st=await stored(A);assert.equal(st.slots[0].sk,sk,'the player and the key are still on the device');
    assert.deepEqual(fives().map(g=>g.length),[1,1,1]);const id=fives()[0][0].id;
    mode[1]='ok';await click(A,'Try again');await A.p.getByText('Not every server said yes',{exact:true}).waitFor();
    assert.deepEqual(fives().map(g=>g.length),[1,2,2],'the relay that already took it is not asked again');
    assert.ok(fives().every(g=>g.every(e=>e.id===id)),'the same request is sent again');
    assert.deepEqual((await lines(A)).slice(0,3),['localhost:'+PORTS[0]+': took the request','localhost:'+PORTS[1]+': took the request','localhost:'+PORTS[2]+': said no']);
    await click(A,'Keep the player');await A.eq('[state,!!store.slots[0]]',['profiles',true]);assert.equal((await stored(A)).slots[0].sk,sk);
    await del(A,0);await click(A,'Ask the servers, then delete');await A.p.getByText('Not every server said yes',{exact:true}).waitFor();
    await click(A,'Delete anyway');assert.equal(await head(A),'Player deleted');
    assert.ok((await lines(A)).indexOf('The player is gone from this device. The servers that did not say yes may still have the data.')>=0);
    assert.equal((await stored(A)).slots[0],null);await click(A,'OK');await A.check();
  });
  await part('F5 and F9: device only opens no socket; two fast clicks send one request',async()=>{
    reset();await played(A);let before=(await ws(A)).length;await del(A,0);
    await click(A,'Delete on this device only');assert.equal(await head(A),'Player deleted');
    assert.equal((await ws(A)).length,before);assert.deepEqual(fives().map(g=>g.length),[0,0,0]);assert.equal((await stored(A)).slots[0],null);
    assert.deepEqual((await lines(A)).filter(t=>/localhost/.test(t)),[],'no relay is listed as asked');await click(A,'OK');
    await played(A);await del(A,0);
    await A.p.evaluate(()=>{const b=Array.from(document.querySelectorAll('#sheet button')).filter(x=>/^Ask the servers/.test(x.textContent))[0];b.click();b.click();});
    await A.run('forgetRun(0);true');await A.p.getByText('Player deleted',{exact:true}).waitFor();
    assert.deepEqual(fives().map(g=>g.length),[1,1,1]);await click(A,'OK');
  });
  await part('F6: a player who never went online is deleted at once, as before',async()=>{
    reset();await A.open();await A.enter(0);await A.eq('save.sk',undefined);const before=(await ws(A)).length;
    await del(A,0);await A.eq('[state,store.slots[0],pdel]',['profiles',null,-1]);
    assert.equal((await ws(A)).length,before);assert.equal((await stored(A)).slots[0],null);await A.check();
  });
  await part('F3: a save from before per-player online switches (key and codes, no switch) still gets the page',async()=>{
    reset();const sk=N.randomKeyHex(),pk=N.pubKey(sk);
    const B=await L.player(browser,{query:Q,blockedOk:true});await B.open();
    await seed(B,[slot({sk,pubd:['tst1:b:13579','tst1:r:24680']}),null,null],{online:true});await B.open();
    await B.eq('[state==="deck",store.slots[0].online,store.online,D===null]',[false,false,false,true],'the old device-wide yes is not carried over');
    await del(B,0);await B.eq('state','deck');assert.deepEqual(await ws(B),[]);
    assert.ok((await lines(B)).some(t=>t==='Servers: relay.primal.net, relay.ditto.pub, relay.coinos.io, localhost:'+PORTS[0]+', localhost:'+PORTS[1]+', localhost:'+PORTS[2]+''),'with no list in the save the usual relays are named, plus the relays of this local test link');
    await click(B,'Ask the servers, then delete');await B.p.getByText('Not every server said yes',{exact:true}).waitFor();
    assert.deepEqual(fives().map(g=>g.length),[1,1,1]);assert.ok(tagsOf(fives()[0][0]).indexOf('30078:'+pk+':tst1:b:13579')>=0);
    assert.deepEqual(await B.p.evaluate(()=>window.__blocked),['wss://relay.primal.net','wss://relay.ditto.pub','wss://relay.coinos.io'],'this test refuses the public addresses before any connection; the game reports them as not reached');
    assert.deepEqual((await lines(B)).slice(0,3).map(t=>/could not connect/.test(t)),[true,true,true]);
    await click(B,'Keep the player');await B.eq('!!store.slots[0]',true);await B.check();await B.close();
  });
  await part('F7: a browser without sockets offers device-only deletion and says why',async()=>{
    const C=await L.player(browser,{query:Q});await C.p.addInitScript(()=>{window.WebSocket=undefined;});await C.open();
    await seed(C,[slot({sk:N.randomKeyHex()}),null,null]);await C.open();await del(C,0);
    await C.eq('state','deck');assert.deepEqual(await buttons(C),['Keep the player','Delete on this device only']);
    assert.ok((await lines(C)).indexOf('The game cannot ask the servers from this browser.')>=0);
    await click(C,'Delete on this device only');await click(C,'OK');await C.eq('[state,store.slots[0]]',['profiles',null]);await C.check();await C.close();
  });
  await part('F8: the list of relays is repaired, filtered and capped',async()=>{
    const C=await L.player(browser,{query:'?lang=en'});await C.open();
    const many=[];for(let i=0;i<20;i++)many.push('wss://r'+i+'.example');
    await seed(C,[slot({sk:'11'.repeat(32),rl:'x'}),slot({sk:'22'.repeat(32),rl:['javascript:alert(1)','ws://example.org','wss://ok.example',5,null,'wss://ok.example']}),slot({sk:'33'.repeat(32),rl:many})]);await C.open();
    await C.eq('[store.slots[0].rl===undefined,JSON.stringify(forgetRelays(store.slots[1])),forgetRelays(store.slots[2]).length]',[true,'["wss://ok.example"]',8]);
    await del(C,0);assert.ok((await lines(C)).indexOf('Servers: relay.primal.net, relay.ditto.pub, relay.coinos.io')>=0,'no list and no link: the three usual relays are named');
    await click(C,'Delete on this device only');assert.deepEqual(await ws(C),[]);await click(C,'OK');await C.check();await C.close();
  });
  await part('F12: a save from 4.0.0 whose first publish here goes through another relay still asks the usual relays',async()=>{
    const D=['wss://relay.primal.net','wss://relay.ditto.pub','wss://relay.coinos.io'];
    const C=await L.player(browser,{query:Q});await C.open();
    await seed(C,[slot({online:true,oc:1,sk:N.randomKeyHex(),pubd:['tst1:b:13579']}),null,null]);await C.open();await C.enter(0);await C.until('netN>0');
    await C.eq('[save.rl===undefined,JSON.stringify(forgetRelays(save))]',[true,JSON.stringify(D.concat(URLS))],'before anything is published: the usual relays and this link');
    await C.run('save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;state="online";shareBuild();state="play";true');
    await C.eq('[JSON.stringify(save.rl),JSON.stringify(forgetRelays(save))]',[JSON.stringify(D.concat(URLS)),JSON.stringify(D.concat(URLS))],'after a publish through the link the usual relays are still in the list, first');
    await del(C,0);assert.ok((await lines(C)).some(t=>t==='Servers: relay.primal.net, relay.ditto.pub, relay.coinos.io, localhost:'+PORTS[0]+', localhost:'+PORTS[1]+', localhost:'+PORTS[2]+''));
    assert.ok((await lines(C)).indexOf('Some servers used before are not in this list.')<0);
    await click(C,'Keep the player');
    // A list that was full once: the page says that it is not complete.
    await C.run('store.slots[0].rlx=1;true');await del(C,0);assert.ok((await lines(C)).indexOf('Some servers used before are not in this list.')>=0);
    await click(C,'Keep the player');await C.check();await C.close();
  });
  await part('F9 and F10: the pages fit a phone and a television, and exist in Estonian',async()=>{
    for(const vp of [{width:390,height:844},{width:960,height:540}]){
      const C=await L.player(browser,{query:Q.replace('lang=en','lang=et'),viewport:vp});await C.open();
      await seed(C,[slot({sk:N.randomKeyHex(),rl:URLS}),null,null]);await C.open();
      const dims=async name=>{const d=await C.p.evaluate(()=>{const s=document.getElementById('sheet'),k=document.getElementById('deck');return{small:Array.from(s.querySelectorAll('button'),b=>[b.textContent,b.offsetWidth,b.offsetHeight]).filter(b=>b[1]<44||b[2]<44),wide:k.scrollWidth>k.clientWidth};});assert.deepEqual(d,{small:[],wide:false},name+' at '+vp.width);};
      mode[0]='ok';mode[1]='no';mode[2]='ok';await del(C,0);
      assert.equal(await head(C),'Kas paluda ka serveritel kustutada?');assert.deepEqual(await buttons(C),['Jäta mängija alles','Palu serveritel kustutada, siis kustuta','Kustuta ainult sellest seadmest']);await dims('ask page');
      await click(C,'Palu serveritel kustutada, siis kustuta');await C.p.getByText('Mõni server ei öelnud jah',{exact:true}).waitFor();await dims('result page');
      assert.deepEqual(await buttons(C),['Proovi uuesti','Kustuta ikkagi','Jäta mängija alles']);
      await C.eq('JSON.stringify(Object.keys(L.en).filter(function(k){return /^fg[A-Z]/.test(k)&&(!L.et[k]||L.et[k]===L.en[k]);}).concat(Object.keys(L.en).filter(function(k){return /^fg[A-Z]/.test(k);}).length===21?[]:["count"]).concat(Object.keys(L.en).filter(function(k){return /[\\u2013\\u2014]/.test(L.en[k]+(L.et[k]||""));})))','[]','all twenty-one texts in both languages, no dashes');
      await C.check();await C.close();
    }
    reset();
  });
  await part('F11: a relay that honours the request really forgets the score',async()=>{
    const QR='?lang=en&ns=tst1&relay=ws://localhost:'+REAL;const C=await L.player(browser,{query:QR});await C.open();await C.enter(0);await C.online();
    await C.run('save.done[CHARTS[0].id]=1;save.best=save.best||{};startBattle(CHARTS[0],"free");battle.notes.forEach(function(n){n.hit=1;});battle.score=1400;battle.t0=clock()-battle.end-1;updateBattle();battle=null;state="play";true');
    const pk=await C.run('BTGNet.pubKey(save.sk)'),song=await C.run('CHARTS[0].id');await sleep(300);
    const ask=()=>new Promise(res=>{const w=new WS('ws://localhost:'+REAL),ev=[];w.on('open',()=>w.send(JSON.stringify(['REQ','x',{kinds:[30078],'#t':['tst1-s-'+song],limit:200}])));
      w.on('message',raw=>{const m=JSON.parse(raw);if(m[0]==='EVENT')ev.push(m[2]);else if(m[0]==='EOSE'){w.close();res(ev);}});});
    assert.equal((await ask()).filter(e=>e.pubkey===pk).length,1,'the score is on the relay first');
    await sleep(1100);  // the request must not be older than what it removes
    await del(C,0);await click(C,'Ask the servers, then delete');await C.p.getByText('Player deleted',{exact:true}).waitFor();
    assert.equal((await ask()).filter(e=>e.pubkey===pk).length,0,'and gone after the request');await C.check();await C.close();
  });
  await A.close();
 }catch(e){T.failed.push('crashed');console.log('FAIL crashed',e&&e.stack||e);}
 await browser.close();await relay.stop();
 console.log(T.failed.length?'FORGET FAIL: '+T.failed.join('; '):'FORGET OK');process.exit(T.failed.length?1:0);
})();
