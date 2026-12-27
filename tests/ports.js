// Helper: free localhost ports for the checks, so two gate runs on one machine do not collide.
// freePorts(n) asks the system for n different ports that nothing listens on right now and returns them.
// It runs in a short child process because the checks need the numbers before their first await.
const cp=require('child_process');
const PICK='const net=require("net");let n=+process.argv[1];const a=[];(function next(){if(!n--){console.log(a.map(s=>s.address().port).join(" "));a.forEach(s=>s.close());return;}const s=net.createServer();a.push(s);s.listen(0,next);})();';
function freePorts(n){
  const out=cp.execFileSync(process.execPath,['-e',PICK,String(n)],{encoding:'utf8'}).trim().split(' ').map(Number);
  if(out.length!==n||out.some(p=>!(p>1023&&p<65536)))throw new Error('could not pick '+n+' free ports: '+out);
  return out;
}
module.exports={freePorts};
