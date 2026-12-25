// Isolated local game. No public relays, persistent user data or production test hooks.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const src=read('play.html'), i=src.lastIndexOf('})();');
const html=src.slice(0,i)+'window.townTest=function(s){return eval(s);};\n'+src.slice(i);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu']});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.addInitScript(()=>{window.WebSocket=class{constructor(){throw Error('Network disabled for tests')}}});
  await page.route('**/*',r=>r.fulfill(r.request().url().endsWith('net.js')
    ?{contentType:'text/javascript',body:read('net.js')}:{contentType:'text/html',body:html}));
  const run=expr=>page.evaluate(expr=>window.townTest(expr),expr);
  const eq=async(expr,want)=>assert.deepEqual(await run(expr),want,expr);
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  const key=k=>page.keyboard.press(k);
  const dimensions=async(selector)=>{
   await page.locator(selector+' button').first().waitFor();
   const details=await page.locator(selector).evaluate(node=>{
     const buttons=Array.from(node.querySelectorAll('button'),b=>[b.innerText,b.offsetWidth,b.offsetHeight]);
     return {small:buttons.filter(b=>b[1]<44||b[2]<44),wide:node.scrollWidth>node.clientWidth};
   });
   assert.deepEqual(details,{small:[],wide:false},selector);
  };
  await page.goto('http://localhost/play.html?lang=en');
  await dimensions('#dock');await key('Tab');
  await eq('[state,document.activeElement===dock.querySelector("button")]', ['title',true]);
  await key('Enter');await click('Explore first');await dimensions('#dock');
  // Select opens Town. The D-pad and face buttons can enter and leave the passport.
  await run('window.pad={buttons:[],axes:[0,0]};Object.defineProperty(navigator,"getGamepads",{value:function(){return [window.pad]}});true');
  const pad=async n=>run('window.pad.buttons['+n+']=1;pollPad();window.pad.buttons['+n+']=0;pollPad();true');
  await pad(8);await eq('state','deck');await pad(13);await pad(13);await pad(0);
  await eq('!!sheet.querySelector(".record")',true);await pad(1);await pad(1);await eq('state','play');
  console.log('PASS title keyboard access and controller shortcut, navigation and back');
  await click('Town');await click('Passport');await dimensions('#sheet');
  await eq('sheet.textContent.indexOf("Pin · Wavy Wes")',-1);
  await click('Pin · Sideways Sam');
  await eq('[save.pin.d,save.pin.key,objective().pinned]',[0,'r1',true]);
  // Step simulation for the route only, keeping input, collision and persistence real.
  await run('for(var i=0;i<700&&P.target;i++)update(1/45);true');
  await eq('[P.target===null,nearNpc().id,!!(save.cityTips&1)]',[true,'r1',true]);
  await page.reload();await key('q');
  await eq('objective().txt','Pinned · Sideways Sam');
  await key('m');await click('Clear pin');await eq('!!save.pin',false);
  await click('City map');await click('Pin a stop');await click(/Pizza Pat/);
  await eq('save.pin.key','job');
  await run('P.target=null;P.x=npcOf("job").x;P.y=npcOf("job").y;doAction();true');
  await eq('[!!save.pin,state]',[false,'feepick']);
  await run('resume();save.done.boss=1;town();true');
  await click('Passport');await click('Pin · Wavy Wes');
  await eq('objective().txt.indexOf("Sunset Shore")>=0',true);
  await run('P.target=null;P.x=npcOf("ferry").x;P.y=npcOf("ferry").y;doAction();true');
  await eq('[state,gsel]',['guide',1]);
  await run('guideAct(gsel);true');
  await eq('[DI,objective().txt,!!P.target]',[1,'Pinned · Wavy Wes',true]);
  await run('for(var i=0;i<700&&P.target;i++)update(1/45);true');
  await eq('nearNpc().id','s1');
  console.log('PASS pin, persistence, walking route, automatic removal, ferry selection and next district');
  // Trap a target behind solid tiles. Route must stop, leave the pin and offer recovery.
  await run('var f=npcOf("event");for(var k=0;k<tiles.length;k++)if(Math.abs(k%MW*T+16-f.x)<90&&Math.abs(Math.floor(k/MW)*T+16-f.y)<90)tiles[k]=2;choosePin(DI,"event");true');
  await eq('[P.target===null,save.pin.key,toastMsg.indexOf("blocked")>=0]',[true,'event',true]);
  await key('m');await click('Clear pin');await eq('!!save.pin',false);
  await run('closePage();travel(0);P.x=cars[0].x;P.y=cars[0].y;toastT=0;nearbyTip();true');
  await eq('toastMsg.indexOf("GO enters")>=0',true);
  await run('doAction();true');
  await eq('[!!P.car,!!(save.cityTips&8)]',[true,true]);
  await run('exitCar();P.x=T*18+16;P.y=T*26+16;toastT=0;nearbyTip();true');
  await eq('[!!(save.cityTips&4),toastMsg.indexOf("BUILD")>=0]',[true,true]);
  await eq('!!migrateSlot({pin:{d:10,key:"r1"}}).pin',false);
  await eq('!!migrateSlot({pin:{d:0,key:"unknown"}}).pin',false);
  console.log('PASS blocked pin, invalid save recovery and contextual tips');
  for(const lang of ['en','et']){
    await run('setLang("'+lang+'");save.set.big=1;true');
    for(const [width,height] of [[390,844],[844,390],[568,320]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>window.townTest('dock.clientWidth>0&&(!railWidth()||cv.getBoundingClientRect().right<=dock.getBoundingClientRect().left+1)'));
      await dimensions('#dock');
      await page.locator('#dock button').first().tap();
      await dimensions('#sheet');
      await key('Shift+Tab');
      await eq('document.activeElement===sheet.lastChild',true);
      await key('Tab');
      await eq('document.activeElement===sheet.querySelector("button")',true);
      await key('Enter');await dimensions('#sheet');await key('Escape');await key('Escape');
      await eq("state",'play');
    }
  }
  await eq('errN',0);assert.deepEqual(errors,[]);
  console.log('PASS keyboard dialog focus, English and Estonian touch access in portrait and landscape');
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
