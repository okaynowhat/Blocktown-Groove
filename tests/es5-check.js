// Fails if any shipped script uses syntax newer than ES5 (old console browsers cannot parse it).
const acorn=require('acorn'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');let bad=0;
function check(name,src){try{acorn.parse(src,{ecmaVersion:5});console.log(name,'ES5 OK');}catch(e){bad++;console.log(name,'FAIL',e.message);}}
for(const f of ['play.html','index.html','parents.html']){const html=fs.readFileSync(path.join(root,f),'utf8');const re=/<script>([\s\S]*?)<\/script>/g;let m,n=0;while((m=re.exec(html)))check(f+' script '+(++n),m[1]);}
check('net.js',fs.readFileSync(path.join(root,'net.js'),'utf8'));
process.exit(bad?1:0);
