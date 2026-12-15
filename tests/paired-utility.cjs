'use strict';
// Local fixtures only. Node single-GET proxy baseline, NOT Chrome downloads.
const http=require('node:http'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {download}=require('../research/engine-terminal-evidence.js');
const SIZE=1048576,CHUNK=32768,BLOCK=4096,TICK=3,PAIRS=4;
const data=Buffer.from(Array.from({length:SIZE},(_,i)=>(i*17+31)%251));
const hash=b=>createHash('sha256').update(b).digest('hex'),expected=hash(data);
const configs=[{name:'per-response',shared:false,delay:0},{name:'shared',shared:true,delay:0},{name:'request-cost',shared:false,delay:65},{name:'denied',shared:false,delay:0,deny:true}];
async function run(config,mode){
 const rows=[],active=new Set();let cursor=0,peak=0,submitted=0;
 const server=http.createServer((req,res)=>{
  const m=/^bytes=(\d+)-(\d+)$/.exec(req.headers.range||'');const start=m?Number(m[1]):0,end=m?Math.min(Number(m[2]),SIZE-1):SIZE-1;
  const row={start,end,pos:start,ready:false,res};rows.push(row);active.add(row);peak=Math.max(peak,active.size);
  res.on('close',()=>active.delete(row));
  const ready=()=>{if(res.destroyed)return;if(config.deny){res.writeHead(429,{'Content-Length':0});res.end();active.delete(row);return;}res.writeHead(m?206:200,{'Content-Length':end-start+1,ETag:'"fixture-v1"',...(m?{'Content-Range':`bytes ${start}-${end}/${SIZE}`}:{})});row.ready=true;};
  if(config.delay)setTimeout(ready,config.delay);else ready();
 });
 const pump=row=>{if(!row.ready||row.res.destroyed||row.res.writableEnded||row.res.writableNeedDrain)return;const n=Math.min(BLOCK,row.end-row.pos+1);if(n<=0)return;row.res.write(data.subarray(row.pos,row.pos+n));row.pos+=n;submitted+=n;if(row.pos>row.end){row.res.end();active.delete(row);}};
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const timer=setInterval(()=>{const ready=[...active].filter(x=>x.ready);if(config.shared){if(ready.length)pump(ready[cursor++%ready.length]);}else for(const row of ready)pump(row);},TICK);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cgad-pair-')),tmp=path.join(dir,'partial'),dest=path.join(dir,'verified');let fd,received=0,status=0,selected=[],err=null,ok=false,digest=null;
 const t=performance.now();
 try{
  fd=await fs.open(tmp,'wx');const sink={async write(b){await fd.writeFile(b);received+=b.byteLength;},async close(){await fd.close();fd=null;await fs.rename(tmp,dest);},async abort(){if(fd){await fd.close();fd=null;}await fs.unlink(tmp);}};
  const url=`http://127.0.0.1:${server.address().port}/file`;
  if(mode==='single'){
   const response=await fetch(url,{signal:AbortSignal.timeout(10000),cache:'no-store',redirect:'error'});status=response.status;
   if(status!==200){await response.body?.cancel();throw Error('HTTP '+status);}
   for await(const b of response.body)await sink.write(b);
   if(received!==SIZE)throw Error('length mismatch');await sink.close();
  }else{
   await download({url,sink,name:'fixture.bin',chunk:CHUNK,timeout:10000,report:e=>{if(e.type==='sample')selected.push(e.n);}});status=206;
  }
  digest=hash(await fs.readFile(dest));ok=digest===expected&&received===SIZE;
  if(!ok)throw Error('integrity mismatch');
 }catch(e){err=e.code||e.message;status=e.status||status;ok=false;}
 const ms=performance.now()-t;
 try{if(fd)await fd.close();await fs.rm(dir,{recursive:true,force:true});}finally{clearInterval(timer);server.closeAllConnections();await new Promise(r=>server.close(r));}
 return {mode,ms:Math.round(ms*10)/10,ok,status,received,submitted,requests:rows.length,peak,samples:selected,digest,err};
}
(async()=>{
 console.log(JSON.stringify({kind:'config',node:process.version,size:SIZE,chunk:CHUNK,block:BLOCK,tick:TICK,pairs:PAIRS,sha256:expected}));
 for(const cfg of configs){for(let i=0;i<(cfg.deny?1:PAIRS);i++){
  const order=i%2?['adaptive','single']:['single','adaptive'];const results={};for(const mode of order)results[mode]=await run(cfg,mode);
  console.log(JSON.stringify({kind:'pair',profile:cfg.name,pair:i+1,order,...results}));
  if(cfg.deny){if(Object.values(results).some(r=>r.ok||r.status!==429||r.requests!==1))process.exitCode=1;}
  else if(Object.values(results).some(r=>!r.ok||r.received!==SIZE||r.submitted!==SIZE))process.exitCode=1;
 }}
})().catch(e=>{console.error(e);process.exitCode=1;});
