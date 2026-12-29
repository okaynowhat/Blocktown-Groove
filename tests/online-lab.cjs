// Shared helpers for the online browser checks. Everything stays on this machine: pages are served from the checkout
// through Playwright routing, sockets go only to relays started here on localhost, and any other address fails the test.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),http=require('node:http');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const N=require(path.join(root,'net.js'));
const WS=require(path.join(__dirname,'node_modules','ws'));
// BTG_PLAY and BTG_NET may name the files of another build, to show that a check fails there.
const src=(env,f)=>process.env[env]?fs.readFileSync(path.resolve(process.env[env]),'utf8'):read(f);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const {freePorts}=require('./ports.js');
// A temporary copy of the game with one hook that can read and call its inner state. The shipped file has no such hook.
function hooked(src){const at=src.lastIndexOf('})();');return src.slice(0,at)+'window.runGame=function(s){return eval(s);};\n'+src.slice(at);}
// An earlier release, read from Git history without changing anything. Returns null in a shallow clone.
function old(rev,file){try{return cp.execFileSync('git',['show',rev+':'+file],{cwd:root,encoding:'utf8',maxBuffer:1<<26,stdio:['ignore','pipe','ignore']});}catch(e){return null;}}
function startRelay(port){
  return new Promise((res,rej)=>{
    const child=cp.spawn(process.execPath,[path.join(__dirname,'relay.js'),String(port)],{stdio:['ignore','pipe','inherit']});
    child.once('error',rej);child.stdout.once('data',()=>res({port,url:'ws://localhost:'+port,stop:()=>new Promise(r=>{child.once('exit',r);child.kill();})}));
  });
}
async function launch(){return chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});}
// One player in a browser context of their own (separate storage).
// opt: {query, html, net, origin, stubWs, lang}. With stubWs no socket is ever opened; the addresses are only recorded.
async function player(browser,opt){
  opt=opt||{};
  const ctx=await browser.newContext({viewport:opt.viewport||{width:960,height:540},hasTouch:!!opt.touch});
  const p=await ctx.newPage();p.setDefaultTimeout(15000);
  const errors=[],outside=[];
  p.on('pageerror',e=>errors.push(String(e)));
  let html=opt.html||hooked(src('BTG_PLAY','play.html')),net=opt.net||src('BTG_NET','net.js');
  // Pages that open real sockets come from a small server on this machine, so the browser sees a local page talking to a local relay.
  // A page on a made-up outside address (opt.origin) is answered by routing instead and never gets a real socket.
  let server=null,origin=opt.origin;
  if(!origin){
    server=http.createServer((q,r)=>{
      if(/^\/net\.js(\?|$)/.test(q.url)){r.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});r.end(net);}
      else if(/^\/play\.html(\?|$)/.test(q.url)){r.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});r.end(html);}
      else{r.writeHead(404);r.end();}
    });
    await new Promise(res=>server.listen(0,'127.0.0.1',res));origin='http://127.0.0.1:'+server.address().port;
  }
  await ctx.route('**/*',r=>{
    const u=r.request().url();
    if(u.indexOf(origin+'/')!==0){outside.push(u);return r.abort();}
    if(server)return r.continue();
    if(/\/net\.js(\?|$)/.test(u))return r.fulfill({contentType:'text/javascript',body:net});
    if(/\/play\.html(\?|$)/.test(u))return r.fulfill({contentType:'text/html',body:html});
    return r.fulfill({status:404,body:''});
  });
  await p.addInitScript(stub=>{
    const Real=window.WebSocket;window.__ws=[];window.__socks=[];window.__blocked=[]; /* outside addresses are refused before any connection is made */
    window.WebSocket=function(url){
      if(!stub&&!/^ws:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?(\/|$)/.test(String(url))){window.__blocked.push(String(url));throw new Error('socket outside this machine: '+url);}
      window.__ws.push(String(url));
      if(stub){const s={url:String(url),readyState:0,send:function(){},close:function(){s.readyState=3;}};window.__socks.push(s);return s;}
      const s=new Real(url);window.__socks.push(s);return s;
    };
  },!!opt.stubWs);
  const run=s=>p.evaluate(s=>window.runGame(s),s);
  const eq=async(s,v,msg)=>assert.deepEqual(await run(s),v,msg||s);
  const until=(s,ms)=>p.waitForFunction(s=>{try{return !!window.runGame(s);}catch(e){return false;}},s,{timeout:ms||15000});
  const open=async q=>{await p.goto(origin+'/play.html'+(q!==undefined?q:(opt.query||'?lang=en')));await p.waitForFunction(()=>typeof window.runGame==='function');};
  const check=async()=>{assert.deepEqual(await run('[errN,lastErr]'),[0,''],'no game error');assert.deepEqual(errors,[],'no page error');assert.deepEqual(outside,[],'nothing outside this machine was requested');
    if(!opt.blockedOk)assert.deepEqual(await p.evaluate(()=>window.__blocked),[],'no socket outside this machine was even tried');};
  // Pick the player in a slot (making one if the slot is empty) and close the first-visit page.
  const enter=async i=>{await run('menuT=0;pickProfile('+(i||0)+');if(state==="creator")cDone();if(state==="deck")closePage();true');};
  // Switch online play on the way a local copy allows, without the grown-up page (that page has its own checks).
  const online=async()=>{await run('save.online=true;save.oc=1;persist();netStart();true');await until('netN>0');};
  // Type a code and search. digits: 5 or 8 characters, "-" for an empty check box.
  // A first visit by full code stops at a page with the name and the stamp. Check that page and press the action button.
  // A build from before the eight-digit codes has no such page and goes straight in.
  const visitYes=async()=>{
    if(await run('typeof codeStep==="undefined"'))return;
    assert.deepEqual(await run('[state,!!info&&!info.wait&&!info.careful&&!!info.act,!!info&&NAMES.some(function(n){return info.title===tr("visitAskT",n);}),!!info&&isArr(info.stamp)&&info.stamp.length===6&&!!info.look]'),
      ['info',true,true,true],'a first visit by full code shows a page with the name, the look and the stamp');
    await run('menuT=0;press("action");true');
  };
  const search=async(what,digits,opt)=>{
    const a=digits.split('').map(c=>c==='-'?-1:+c);while(what!=='join'&&a.length<8)a.push(-1);
    // A build from before the eight-digit codes has five boxes only.
    await run('codeOpen("'+what+'");code=(typeof codeStep==="undefined")?'+JSON.stringify(a.slice(0,5))+':'+JSON.stringify(a)+';codeOk();true');
    if(what!=='join')await until('!(state==="info"&&info&&info.wait)',20000);
    if(opt&&opt.yes)await visitYes();
  };
  return {p,ctx,run,eq,until,open,check,enter,online,search,visitYes,errors,origin,use:(h,n)=>{html=h;net=n;},close:async()=>{await ctx.close();if(server)server.close();}};
}
// A stranger's key, used from Node: signs with the game's own net.js and talks to the local relay directly.
function stranger(url,sk){
  sk=sk||N.randomKeyHex();const pk=N.pubKey(sk);
  const ws=new WS(url);const ready=new Promise((res,rej)=>{ws.once('open',res);ws.once('error',rej);});
  const acks=new Map();ws.on('message',raw=>{let m;try{m=JSON.parse(raw);}catch(e){return;}if(m[0]==='OK'&&acks.has(m[1])){acks.get(m[1])(m[2]);acks.delete(m[1]);}});
  const send=async ev=>{await ready;const ok=new Promise(r=>acks.set(ev.id,r));ws.send(JSON.stringify(['EVENT',ev]));assert.equal(await ok,true,'the local relay took the event');return ev;};
  const body=o=>JSON.stringify(Object.assign({v:1,n:0,l:[0,1,0,0,0],p:0},o));
  return {sk,pk,send,body,
    pub:(d,ts,o,at)=>send(N.makeEvent(sk,30078,[['d',d]].concat(ts.map(t=>['t',t])),body(o),at)),
    close:()=>ws.close()};
}
// Everything the local relay holds or receives from now on, for looking at what really went over the wire.
function tap(url){
  const ws=new WS(url),events=[];
  const ready=new Promise(res=>ws.once('open',()=>{ws.send(JSON.stringify(['REQ','tap',{kinds:[30078,5]}]));res();}));
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m[0]==='EVENT')events.push(m[2]);});
  return {events,ready,close:()=>ws.close()};
}
// Run the named parts one after another; a failing part is reported and the rest still run.
function parts(){
  const failed=[];
  return {failed,part:async(name,fn)=>{try{await fn();console.log('PASS',name);}catch(e){failed.push(name);console.log('FAIL',name,'\n     ',String(e&&e.message||e).split('\n').slice(0,16).join('\n      '));}}};
}
module.exports={src,freePorts,parts,assert,read,root,N,WS,sleep,hooked,old,startRelay,launch,player,stranger,tap};
