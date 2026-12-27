// A link with ?relay= must never switch online play on by itself. The page is opened at a made-up outside address,
// every request is answered from the checkout and the WebSocket is a stub that only records addresses,
// so no relay of any kind is contacted in the first half. The second half uses the local test relay.
const L=require('./online-lab.cjs');const {assert,sleep}=L;
const fs=require('node:fs'),path=require('node:path');
const ORIGIN='http://game.test',LINK='?lang=en&relay=wss://evil.example',KEY='blocktown-groove-v2',PORT=L.freePorts(1)[0];
const DEF=['wss://relay.primal.net','wss://relay.ditto.pub','wss://relay.coinos.io'];
(async()=>{
 const T=L.parts(),part=T.part;const browser=await L.launch();let relay=null;
 try{
  const mk=q=>L.player(browser,{origin:ORIGIN,stubWs:true,query:q||LINK});
  const ws=x=>x.p.evaluate(()=>window.__ws);
  const buttons=x=>x.p.evaluate(()=>Array.from(document.querySelectorAll('#sheet button'),b=>b.textContent));
  const text=x=>x.p.evaluate(()=>document.getElementById('sheet').textContent);
  const stored=async x=>JSON.parse(await x.p.evaluate(k=>localStorage.getItem(k),KEY));
  const click=(x,name)=>x.p.getByRole('button',{name,exact:true}).click();
  const slot=o=>Object.assign({name:'Dash',ni:0,look:{skin:0,hair:1,hairc:0,shirt:0,pants:0},coins:0,blocks:10,items:{},done:{},owned:{},wear:{},seenHelp:1},o);
  const seed=(x,slots)=>x.p.evaluate(a=>localStorage.setItem(a[0],a[1]),[KEY,JSON.stringify({fmt:1,cur:0,online:false,slots})]);
  const toggle=x=>x.run('openOnline();menuT=0;onlineAct(0);true');
  const addrs=x=>x.p.evaluate(()=>Array.from(document.querySelectorAll('#sheet p.addr'),e=>e.textContent));

  const A=await mk();await A.open();await A.enter(0);
  await part('ATTACK 1: the link gets the grown-up page, with the addresses, and connects to nothing',async()=>{
    await A.eq('[LOCAL,relayCustom,relayOk,JSON.stringify(RELAYS),!!save.online,!!net]',[false,true,false,'["wss://evil.example"]',false,false]);
    await toggle(A);
    await A.eq('state','deck');assert.deepEqual(await buttons(A),['Stay offline','A grown-up said yes']);
    const t=await text(A);assert.deepEqual(await addrs(A),['evil.example'],'the server is shown by host name');
    assert.ok(t.indexOf(await A.run('tr("relayNotice")'))>=0&&t.indexOf('to these servers')>=0&&t.indexOf('public Nostr relays')<0,'the notice says what is sent and that it goes to these servers, not to the public relays');
    assert.ok(t.indexOf('The game keeps these addresses on this device.')>=0,'and that the addresses are kept for a later deletion request');
    assert.ok(t.indexOf('This is only for this visit')>=0);assert.deepEqual(await ws(A),[]);
  });
  await part('ATTACK 2: one press of the action button stays offline',async()=>{
    await A.p.keyboard.press('Enter');await sleep(100);
    await A.eq('[!!net,relayOk,!!save.online,state]',[false,false,false,'online']);assert.deepEqual(await ws(A),[]);
  });
  await part('ATTACK 3: a yes connects to the link for this visit and saves nothing',async()=>{
    await toggle(A);await click(A,'A grown-up said yes');
    assert.deepEqual(await ws(A),['wss://evil.example']);await A.eq('[save.online===true,relayOk,!!net,onOn()]',[false,true,true,true]);
    assert.notEqual((await stored(A)).slots[0].online,true,'the saved player is not switched to online');
    assert.equal((await stored(A)).slots[0].rl,undefined,'connecting alone records nothing');
  });
  await part('ATTACK 9: switching off again closes the link and still saves nothing',async()=>{
    await A.run('menuT=0;onlineAct(0);true');
    await A.eq('[!!net,relayOk,onOn()]',[false,false,false]);assert.deepEqual(await A.p.evaluate(()=>window.__socks.map(s=>s.readyState)),[3]);
    assert.notEqual((await stored(A)).slots[0].online,true);
    await toggle(A);await click(A,'A grown-up said yes');assert.equal((await ws(A)).length,2);
  });
  await part('ATTACK 6: another player on the same visit starts offline and is asked again',async()=>{
    await A.run('pauseAct(9);true');await A.enter(1);
    await A.eq('[!!net,relayOk,!!save.online,onOn()]',[false,false,false,false]);
    assert.deepEqual(await A.p.evaluate(()=>window.__socks.map(s=>s.readyState)),[3,3]);assert.equal((await ws(A)).length,2,'no new socket');
    await A.run('pauseAct(9);true');await A.enter(0);await A.eq('[!!net,relayOk]',[false,false],'and the first player is asked again too');
  });
  await part('ATTACK 5: the same link asks again on the next visit',async()=>{
    await A.open();await A.enter(0);
    assert.deepEqual(await ws(A),[]);await A.eq('[relayOk,!!net,onOn()]',[false,false,false]);
    await toggle(A);await A.eq('state','deck');assert.deepEqual(await buttons(A),['Stay offline','A grown-up said yes']);await A.run('closePage();true');
  });
  await part('ATTACK 4: without the link the player is still offline and gets the normal page',async()=>{
    await A.open('?lang=en');await A.enter(0);
    await A.eq('[!!net,!!save.online,relayCustom]',[false,false,false]);assert.deepEqual(await ws(A),[]);
    await toggle(A);const t=await text(A);
    assert.ok(t.indexOf('Go online?')>=0&&t.indexOf('wss://')<0&&t.indexOf('This is only for this visit')<0);
    assert.deepEqual(await buttons(A),['Stay offline','A grown-up said yes']);await click(A,'Stay offline');assert.deepEqual(await ws(A),[]);
  });
  await part('ATTACK 11: with a link that was never agreed to, nothing goes out anywhere',async()=>{
    await A.open();await A.enter(0);
    await A.run('save.done[CHARTS[0].id]=1;save.best=save.best||{};startBattle(CHARTS[0],"free");battle.notes.forEach(function(n){n.hit=1;});battle.score=1400;battle.t0=clock()-battle.end-1;updateBattle();true');
    await A.eq('save.best[CHARTS[0].id]',1400);
    await A.run('battle=null;state="play";save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;openOnline();true');
    for(let i=1;i<=7;i++){await A.run('toastT=0;menuT=0;onlineAct('+i+');true');await A.eq('[state,toastMsg===tr("onFirst")]',['online',true],'menu item '+i);}
    await A.run('visiting={code:"12345",rx:0};react(1);visiting=null;true');
    assert.deepEqual(await ws(A),[]);await A.eq('[!!net,save.sk===undefined,save.pubd===undefined]',[false,true,true],'no key was made and nothing was published');
    await A.check();
  });
  const B=await mk();
  await part('ATTACK 7: a player who is allowed online is not moved to the link silently, and can use the usual servers',async()=>{
    await B.open('?lang=en');await seed(B,[slot({online:true,oc:1}),null,null]);await B.open();await B.enter(0);
    assert.deepEqual(await ws(B),[],'no socket at load');await B.eq('[onOn(),!!net,save.online]',[false,false,true]);
    await toggle(B);assert.deepEqual(await buttons(B),['Stay offline','Use the usual servers','Switch online play off','A grown-up said yes']);
    assert.ok((await text(B)).indexOf('Online play with the usual servers is still switched on for this player.')>=0,'the page says that the saved switch is still on');
    await click(B,'Use the usual servers');
    assert.deepEqual(await ws(B),DEF);await B.eq('[relayCustom,onOn(),JSON.stringify(RELAYS)]',[false,true,JSON.stringify(DEF)]);
    assert.equal((await stored(B)).slots[0].online,true);
  });
  await part('ATTACK 8: staying offline changes the save in neither direction',async()=>{
    await B.open();await B.enter(0);await toggle(B);await click(B,'Stay offline');
    assert.deepEqual(await ws(B),[]);assert.equal((await stored(B)).slots[0].online,true);
    await B.open('?lang=en');await B.enter(0);assert.deepEqual(await ws(B),DEF,'a plain visit afterwards uses the usual servers only');
  });
  await part('ATTACK 10: hostile link text is never run, never shown as a page element, and at most four addresses count',async()=>{
    const many='wss://a.example,wss://b.example,wss://c.example,wss://d.example,wss://e.example';
    await B.open('?lang=en&relay='+many);await seed(B,[slot({}),null,null]);await B.open('?lang=en&relay='+many);await B.enter(0);
    await B.eq('RELAYS.length',4);await toggle(B);
    assert.deepEqual(await addrs(B),['a.example','b.example','c.example','d.example']);
    for(const bad of ['ws://evil.example','javascript:alert(1)',encodeURIComponent('<img src=x onerror=window.__pwn=1>'),encodeURIComponent('wss://ok.example/<img src=x onerror=window.__pwn=1>'),'%E0%A4%A','wss://EVIL.example','wss://evil.example:99999999']){
      await B.open('?lang=en&relay='+bad);await B.enter(0);
      await B.eq('[relayCustom,JSON.stringify(RELAYS)]',[false,JSON.stringify(DEF)],bad);
      await toggle(B);assert.equal(await B.p.evaluate(()=>!!document.querySelector('#sheet img')||!!window.__pwn),false);
      assert.ok((await text(B)).indexOf('Go online?')>=0,'the normal page for '+bad);await B.run('closePage();true');
    }
    assert.deepEqual(await ws(B),[]);await B.check();
  });
  await part('BILINGUAL: the page is there in Estonian',async()=>{
    await B.open('?lang=et&relay=wss://evil.example');await seed(B,[slot({online:true,oc:1}),null,null]);await B.open('?lang=et&relay=wss://evil.example');await B.enter(0);await toggle(B);
    const t=await text(B);for(const want of ['Teised serverid','See kehtib ainult selle külastuse ajal. Järgmisel korral küsib mäng uuesti.','evil.example','nendesse serveritesse','Mäng jätab need aadressid selles seadmes meelde.','Selle mängija võrgumäng tavaliste serveritega on endiselt sisse lülitatud.'])assert.ok(t.indexOf(want)>=0,want);
    assert.deepEqual(await buttons(B),['Jään võrguühenduseta','Kasuta tavalisi servereid','Lülita võrgumäng välja','Täiskasvanu lubas']);
    await B.eq('JSON.stringify(["relayOnce","relayUsual","relayNotice","relayKeep","relaySavedOn","relayOff","fgMore"].filter(function(k){return !L.en[k]||!L.et[k]||L.en[k]===L.et[k];}))','[]');
  });
  await part('DELETION on a link visit: the link servers are never asked without a yes',async()=>{
    const sk='11'.repeat(32);
    await B.open(LINK);await seed(B,[slot({online:true,sk}),slot({online:false,sk:'22'.repeat(32)}),null]);await B.open(LINK);
    await B.run('state="profiles";delProfile(1);true');
    await B.eq('state','deck');assert.deepEqual(await ws(B),[],'nothing connects before someone agrees');
    const t=await text(B);assert.ok(t.indexOf('relay.primal.net')>=0&&t.indexOf('evil.example')<0,'the page names the usual servers, not the link');
    await click(B,'Ask the servers, then delete');await sleep(100);
    assert.deepEqual(await ws(B),DEF,'the request goes to the usual servers only');
    await B.check();
  });
  await part('LINK 12: with a link, a saved online switch can be switched off for good',async()=>{
    await B.open('?lang=en');await seed(B,[slot({online:true,oc:1}),null,null]);await B.open(LINK);await B.enter(0);
    await B.eq('[save.online,onOn(),tr(onOn()?"onToggleOn":"onToggleOff").indexOf("OFF")>=0]',[true,false,true],'the menu shows OFF for this visit while the saved switch is on');
    await toggle(B);await click(B,'Switch online play off');
    await B.eq('[state,save.online,!!net]',['online',false,false]);assert.equal((await stored(B)).slots[0].online,false);assert.deepEqual(await ws(B),[]);
    await toggle(B);assert.deepEqual(await buttons(B),['Stay offline','A grown-up said yes'],'afterwards the page offers the usual two buttons');await B.run('closePage();true');
    await B.open('?lang=en');await B.enter(0);await sleep(200);assert.deepEqual(await ws(B),[],'and the next plain visit connects to nothing');await B.check();
  });
  await part('LINK 13: a player switched on by the 4.0.0 one-button link is asked once more',async()=>{
    await B.open('?lang=en');await seed(B,[slot({online:true}),null,null]);await B.open('?lang=en');await B.enter(0);await sleep(200);
    assert.deepEqual(await ws(B),[],'a saved "on" without the consent mark of this version connects to nothing');
    await B.eq('[save.online,save.oc,onOn(),!!net]',[true,undefined,false,false]);
    await B.run('openOnline();true');for(let i=1;i<=5;i++){await B.run('toastT=0;menuT=0;onlineAct('+i+');true');await B.eq('[state,toastMsg===tr("onFirst")]',['online',true],'menu item '+i+' does nothing yet');}
    await toggle(B);assert.ok((await text(B)).indexOf('Go online?')>=0,'the switch opens the normal grown-up page');assert.deepEqual(await buttons(B),['Stay offline','A grown-up said yes']);
    await click(B,'Stay offline');assert.deepEqual(await ws(B),[]);
    await toggle(B);await click(B,'A grown-up said yes');assert.deepEqual(await ws(B),DEF);
    const s=(await stored(B)).slots[0];assert.deepEqual([s.online,s.oc],[true,1]);
    await B.open('?lang=en');await B.enter(0);assert.deepEqual(await ws(B),DEF,'after the yes on the real page the player connects by itself again');await B.check();
  });
  await part('CONSENT: the normal grown-up page says what is sent, in both languages',async()=>{
    const words={en:['Go online?','public Nostr relays','where anyone can read them','There is no chat and no account','Only use codes from people you know','Ask a grown-up first.'],
      et:['Kas lubada võrgumäng?','avalikesse Nostri releedesse','kus igaüks saab neid lugeda','Vestlust ega kontot ei ole','Kasuta ainult tuttavate inimeste koode','Küsi enne täiskasvanult luba.']};
    for(const lang of ['en','et']){
      const C=await L.player(browser,{origin:ORIGIN,stubWs:true,query:'?lang='+lang});await C.open();await C.enter(0);await toggle(C);
      await C.eq('state','deck');const t=await text(C);
      for(const w of words[lang])assert.ok(t.indexOf(w)>=0,lang+': the grown-up page must say "'+w+'"');
      const body=await C.p.evaluate(()=>{const e=document.querySelector('#sheet h1+p');return e?e.textContent:'';});
      assert.ok(body.length>200,lang+': the explanation is the first paragraph under the heading ('+body.length+' characters)');
      assert.equal((await buttons(C)).length,2);assert.deepEqual(await ws(C),[],'nothing connects while the page is only shown');
      await C.check();await C.close();
    }
  });
  await part('LINK 14: link text cannot put words on the grown-up page or push it out of shape',async()=>{
    const host=i=>'r'+i+'.'+'a'.repeat(20)+'.'+'b'.repeat(8)+'.example',link='?relay='+[1,2,3,4].map(i=>'wss://'+host(i)+':65535/Safe-official-Blocktown-server.Press-A-grown-up-said-yes').join(',');
    for(const lang of ['en','et'])for(const vp of [{width:960,height:540},{width:640,height:360}]){
      const C=await L.player(browser,{origin:ORIGIN,stubWs:true,query:'?lang='+lang+'&'+link.slice(1),viewport:vp});await C.open();await C.enter(0);
      await C.eq('RELAYS.length',4);await C.run('openOnline();menuT=0;onlineAct(0);true');
      assert.deepEqual(await addrs(C),[1,2,3,4].map(i=>host(i)+':65535'),'host and port only');
      const t=await text(C);assert.ok(t.indexOf('Safe-official')<0&&t.indexOf('Press-A-grown-up')<0&&t.indexOf('wss://')<0,'the words after the host are not printed');
      const d=await C.p.evaluate(()=>{const k=document.getElementById('deck'),s=document.getElementById('sheet'),r=s.getBoundingClientRect(),ps=Array.from(s.querySelectorAll('p')),warn=ps[1].getBoundingClientRect();
        return{wide:k.scrollWidth>k.clientWidth,out:Array.from(s.querySelectorAll('p,button,h1')).filter(e=>{const b=e.getBoundingClientRect();return b.left<r.left-1||b.right>r.right+1;}).length,warnText:ps[1].textContent,warnBottom:warn.bottom,h:window.innerHeight,small:Array.from(s.querySelectorAll('button')).filter(b=>b.offsetWidth<44||b.offsetHeight<44).length};});
      assert.deepEqual([d.wide,d.out,d.small],[false,0,0],lang+' '+vp.width+': nothing is wider than the card, no sideways scrolling');
      assert.equal(d.warnText,await C.run('tr("relayAsk2")'));assert.ok(d.warnBottom<=d.h,lang+' '+vp.width+': the line "only agree if a grown-up you trust set this up" comes before the addresses and is in view when the page opens ('+Math.round(d.warnBottom)+' of '+d.h+')');
      await C.p.getByRole('button',{name:await C.run('say2("Stay offline","Jään võrguühenduseta")'),exact:true}).click();await C.eq('[state,!!net]',['online',false]);
      await C.check();await C.close();
    }
  });
  await part('LINK 14b: a host name long enough to carry a sentence is left out of the link',async()=>{
    const open=async list=>{const C=await L.player(browser,{origin:ORIGIN,stubWs:true,query:'?lang=en&relay='+list.join(',')});await C.open();await C.enter(0);return C;};
    const words=i=>'wss://r'+i+'.safe-official-blocktown-server.press-a-grown-up-said-yes.example:65535';
    let C=await open([1,2,3,4].map(words));
    await C.eq('[relayCustom,relayAsk(),JSON.stringify(RELAYS)===JSON.stringify(RELAY_DEF)]',[false,false,true],'a link with only such names is not a relay link at all');
    await C.run('openOnline();menuT=0;onlineAct(0);true');
    let t=await text(C);assert.ok(t.indexOf('safe-official')<0&&t.indexOf('grown-up-said-yes')<0,'the normal page opens and the words of the link are nowhere on it');
    assert.deepEqual(await ws(C),[]);await C.check();await C.close();
    const ok20='wss://'+'a'.repeat(20)+'.example',bad21='wss://'+'a'.repeat(21)+'.example',ok40='wss://'+'a'.repeat(16)+'.'+'b'.repeat(15)+'.example',bad41='wss://'+'a'.repeat(16)+'.'+'b'.repeat(16)+'.example';
    assert.equal(ok40.length-6,40);assert.equal(bad41.length-6,41);
    C=await open([words(1),ok20,bad21,ok40,bad41,'wss://a..example','wss://relay.example:7447/path']);
    await C.eq('[relayCustom,JSON.stringify(RELAYS)]',[true,JSON.stringify([ok20,ok40,'wss://relay.example:7447/path'])],'at most 20 characters between dots and 40 in all; ordinary addresses still count');
    await C.run('openOnline();menuT=0;onlineAct(0);true');
    assert.deepEqual(await addrs(C),['a'.repeat(20)+'.example','a'.repeat(16)+'.'+'b'.repeat(15)+'.example','relay.example:7447'],'only those are printed');
    assert.deepEqual(await ws(C),[]);await C.check();await C.close();
  });
  await part('LINK 15: the usual relays are never pushed off the deletion list, whatever links were agreed to',async()=>{
    const C=await mk('?lang=en');const yes=async q=>{await C.open(q);await C.enter(0);await toggle(C);await click(C,'A grown-up said yes');await C.run('save.mods={};save.mods[DI]={};save.mods[DI][MW*6+6]=4;state="online";shareBuild();state="online";true');};
    const four=c=>[1,2,3,4].map(i=>'wss://'+c+i+'.example');
    await C.open('?lang=en');await seed(C,[slot({}),null,null]);
    await yes('?lang=en&relay='+four('a').join(','));
    let s=(await stored(C)).slots[0];assert.deepEqual([s.rl,s.online===true,s.oc],[four('a'),false,undefined],'after something was published through a link its addresses are kept for deletion, as the page said; the switch and the consent mark are untouched');
    await yes('?lang=en&relay='+four('b').join(','));
    assert.deepEqual((await stored(C)).slots[0].rl,four('a').concat(four('b')));
    await yes('?lang=en');   // the normal grown-up page, then a publish on the usual relays
    s=(await stored(C)).slots[0];assert.deepEqual(s.rl,four('a').concat(four('b'),DEF),'the usual relays are recorded although eight link relays are already in the list');
    await C.eq('JSON.stringify(forgetRelays(save))',JSON.stringify(DEF.concat(four('a'),four('b'))),'and they are asked first');
    await C.run('pauseAct(9);state="profiles";delProfile(0);true');
    assert.ok((await text(C)).indexOf('Servers: relay.primal.net, relay.ditto.pub, relay.coinos.io, a1.example')>=0);assert.ok((await text(C)).indexOf('Some servers used before are not in this list.')<0);
    await C.run('forgetClose();true');
    await yes('?lang=en&relay=wss://c1.example');s=(await stored(C)).slots[0];
    assert.deepEqual([s.rl.length,s.rl.indexOf('wss://c1.example'),s.rlx],[11,-1,1],'a ninth link relay does not fit; the save notes that the list is not complete');
    await C.run('pauseAct(9);state="profiles";delProfile(0);true');
    assert.ok((await text(C)).indexOf('Some servers used before are not in this list.')>=0,'and the deletion page says so');
    await C.run('forgetClose();true');
    // A save from 4.0.0 (key and codes, no list) whose first publish on this version goes through a link.
    await C.open('?lang=en');await seed(C,[slot({sk:'11'.repeat(32),pubd:['btg1:b:13579']}),null,null]);
    await yes('?lang=en&relay=wss://school.example');
    assert.deepEqual((await stored(C)).slots[0].rl,DEF.concat(['wss://school.example']),'the list starts with the usual relays, where the older data is');
    await C.open('?lang=en');await C.run('state="profiles";delProfile(0);true');
    assert.ok((await text(C)).indexOf('Servers: relay.primal.net, relay.ditto.pub, relay.coinos.io, school.example')>=0,'a later plain visit asks all four');
    await C.check();await C.close();
  });
  await B.close();await A.close();

  await part('STATIC guard: one place switches online play on, and it is not the link',async()=>{
    const src=fs.readFileSync(path.join(L.root,'play.html'),'utf8');
    assert.equal(src.split('save.online=true').length-1,1,'exactly one writer of save.online=true');
    assert.equal(src.indexOf('relayYes'),-1,'the one-button card is gone');
    assert.equal(src.split('save.online').length-1,3,'save.online is read in one helper and written in the two switches only');
    const page=src.slice(src.indexOf('function relayPage('),src.indexOf('/* dance rooms'));
    assert.ok(page.length>200&&page.indexOf('persist(')<0&&page.indexOf('save.online')<0&&page.indexOf('save.oc')<0,'the link page itself writes nothing; its one saving button calls the switch-off helper');
    assert.equal(src.split('save.oc=1').length-1,1,'exactly one writer of the consent mark, on the normal grown-up page');
    assert.ok(page.indexOf('relayHost(RELAYS[i])')>0&&page.indexOf("'p',RELAYS[i]")<0,'only the host of a link address is printed');
  });

  // Second half: a local copy with the local test relay behaves as before.
  relay=await L.startRelay(PORT);
  await part('REGRESSION local relay: the normal grown-up page, then a score travels between two players',async()=>{
    const Q='?lang=en&ns=tst2&relay=ws://localhost:'+PORT;
    const P1=await L.player(browser,{query:Q}),P2=await L.player(browser,{query:Q});
    for(const x of [P1,P2]){
      await x.open();await x.enter(0);
      await x.eq('[LOCAL,relayCustom,relayOk,relayAsk(),!!net]',[true,true,true,false,false]);
      await x.run('openOnline();menuT=0;onlineAct(0);true');
      const t=await text(x);assert.ok(t.indexOf('Go online?')>=0&&t.indexOf('ws://')<0,'a local copy gets the normal page');
      await click(x,'A grown-up said yes');await x.until('netN>0');await x.eq('save.online',true);
    }
    await P1.run('save.done[CHARTS[0].id]=1;save.best=save.best||{};startBattle(CHARTS[0],"free");battle.notes.forEach(function(n){n.hit=1;});battle.score=1400;battle.t0=clock()-battle.end-1;updateBattle();true');
    const pk=await P1.run('BTGNet.pubKey(save.sk)');
    await P2.run('lbI=0;lbOff=false;lbOpen();true');
    await P2.until('lbRows.length===1',10000);await P2.eq('[lbRows[0].pk,lbRows[0].s]',[pk,1400]);
    await P1.run('battle=null;state="play";menuT=0;openOnline();onlineAct(0);true');await P1.eq('[save.online,!!net]',[false,false],'and the switch still turns it off for good');
    await P1.check();await P2.check();await P1.close();await P2.close();
  });
 }catch(e){T.failed.push('crashed');console.log('FAIL crashed',e&&e.stack||e);}
 await browser.close();if(relay)await relay.stop();
 console.log(T.failed.length?'RELAY LINK FAIL: '+T.failed.join('; '):'RELAY LINK OK');process.exit(T.failed.length?1:0);
})();
