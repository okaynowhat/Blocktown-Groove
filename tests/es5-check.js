// Fails if any shipped script uses syntax or built-in objects and methods newer than ES5 (old console browsers lack them).
// Every inline script of the three pages is parsed, whatever attributes its tag carries. A tag with src is
// skipped (net.js is parsed as a file). A page that yields no inline script at all is a failure, not a pass.
const acorn=require('acorn'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');let bad=0;
// Syntax is not everything: an old browser also lacks newer built-in objects and methods, and the browser tests
// cannot notice because they run in a current Chromium. So the parsed code is also searched for the names below.
// A name inside "typeof Name" is allowed (that is how the code asks whether something exists), and so is
// "window.Name" or "root.Name" used as a plain test. Whether the PS4 browser has each one has not been tried
// on a console: the list is simply everything newer than ES5 that this code base does not need.
const GLOBALS=['Promise','Set','Map','WeakMap','WeakSet','Symbol','Proxy','Reflect','BigInt','fetch','globalThis','queueMicrotask','structuredClone','URLSearchParams','TextEncoder','TextDecoder','AbortController'];
const METHODS=['padStart','padEnd','startsWith','endsWith','includes','repeat','findIndex','findLast','codePointAt','fromCodePoint','trimStart','trimEnd','flat','flatMap','replaceAll','matchAll','at','copyWithin'];
const STATICS={Object:['assign','entries','values','fromEntries','is','setPrototypeOf','getOwnPropertySymbols'],Array:['from','of'],
  Number:['isInteger','isFinite','isNaN','isSafeInteger','parseFloat','parseInt','EPSILON','MAX_SAFE_INTEGER'],Math:['trunc','sign','log2','log10','hypot','cbrt','imul','fround','clz32','expm1','log1p'],String:['raw']};
function newer(ast,src){
  const found=[];
  const where=n=>{const l=acorn.getLineInfo(src,n.start);return 'line '+l.line+', column '+(l.column+1);};
  (function walk(n,parent,key){
    if(!n||typeof n.type!=='string')return;
    if(n.type==='Identifier'&&GLOBALS.indexOf(n.name)>=0){
      const isProp=parent&&((parent.type==='MemberExpression'&&key==='property'&&!parent.computed)||(parent.type==='Property'&&key==='key'));
      const isTest=parent&&parent.type==='UnaryExpression'&&parent.operator==='typeof';
      const isDecl=parent&&(((parent.type==='VariableDeclarator'||parent.type==='FunctionDeclaration'||parent.type==='FunctionExpression')&&key==='id')||key==='params');
      if(!isProp&&!isTest&&!isDecl)found.push(n.name+' ('+where(n)+')');
    }
    if(n.type==='MemberExpression'&&!n.computed&&n.property.type==='Identifier'){
      const m=n.property.name,o=n.object.type==='Identifier'?n.object.name:'';
      if(STATICS[o]&&STATICS[o].indexOf(m)>=0)found.push(o+'.'+m+' ('+where(n)+')');
      else if(METHODS.indexOf(m)>=0&&parent&&parent.type==='CallExpression'&&key==='callee')found.push('.'+m+'() ('+where(n)+')');
    }
    for(const k in n){
      if(k==='type'||k==='start'||k==='end')continue;
      const v=n[k];
      if(Array.isArray(v))v.forEach(c=>walk(c,n,k));else if(v&&typeof v.type==='string')walk(v,n,k);
    }
  })(ast,null,'');
  return found;
}
function check(name,src){
  let ast;
  try{ast=acorn.parse(src,{ecmaVersion:5});}catch(e){bad++;console.log(name,'FAIL',e.message);return;}
  const found=newer(ast,src);
  if(found.length){bad++;console.log(name,'FAIL uses built-ins newer than ES5: '+found.slice(0,12).join(', ')+(found.length>12?' and '+(found.length-12)+' more':''));}
  else console.log(name,'ES5 OK');
}
// The search itself is tried on a sample first, so a walker that finds nothing cannot pass for clean code.
{const sample="var a=new Set([1]);Promise.resolve(Object.assign({},{a:1}));var s=Array.from('ab').join('').padStart(5,'0');if(typeof Map!=='undefined'&&window.Promise){s=s.includes('a');}var o={Map:1};o.Set=2;",
   got=newer(acorn.parse(sample,{ecmaVersion:5}),sample).map(x=>x.replace(/ \(.*/,'')).sort().join(' ');
 if(got!=='.includes() .padStart() Array.from Object.assign Promise Set'){bad++;console.log('self test FAIL: the search for newer built-ins found "'+got+'"');}
 else console.log('self test OK: the search finds Set, Promise, Object.assign, Array.from, padStart and includes, and allows typeof and property names');}
for(const f of ['play.html','index.html','parents.html']){
  const html=fs.readFileSync(path.join(root,f),'utf8');const re=/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;let m,n=0;
  while((m=re.exec(html))){
    if(/\bsrc\s*=/i.test(m[1])){if(m[2].trim()){bad++;console.log(f,'FAIL a script tag with src also has inline code');}continue;}
    if(/\btype\s*=\s*["']?(?!text\/javascript|application\/javascript)[^"'\s>]+/i.test(m[1])){bad++;console.log(f,'FAIL script tag of a type this check cannot read:',m[1].trim());continue;}
    check(f+' script '+(++n),m[2]);
  }
  if(!n){bad++;console.log(f,'FAIL no inline script found, so nothing was checked');}
}
check('net.js',fs.readFileSync(path.join(root,'net.js'),'utf8'));
process.exit(bad?1:0);
