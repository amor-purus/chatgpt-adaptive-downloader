'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const http=require('node:http');
const {download}=require('../research/engine-terminal-evidence.js');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const bytes=Buffer.alloc(32768,42);
async function experiment(mode){
 const t0=performance.now(),stamp=()=>Math.round((performance.now()-t0)*1000)/1000;
 const rows=[],tasks=[];let clientAt,receipt,code,done=0,aborted=false,closed=false,peak=0,active=0;
 const server=http.createServer((req,res)=>{
  const [start,end]=req.headers.range.slice(6).split('-').map(Number);
  const row={start,end,at:stamp(),submitted:0,finish:null,close:null,producerEnd:null,workAfterClose:0};rows.push(row);active++;peak=Math.max(peak,active);
  res.on('finish',()=>{row.finish=stamp();});res.on('close',()=>{row.close=stamp();active--;});
  const submit=b=>{if(res.destroyed||res.writableEnded)return false;res.write(b);row.submitted+=b.length;return true;};
  tasks.push((async()=>{try{
   if(mode==='headers'){await delay(600);if(!res.destroyed){res.writeHead(200,{'Content-Length':bytes.length});submit(bytes);res.end();}return;}
   if(mode==='range-fault'){
    const n=Math.min(end,bytes.length-1)-start+1;
    if(start===5120){await delay(35);if(!res.destroyed){res.writeHead(500,{'Content-Length':1});submit(Buffer.alloc(1));res.end();}return;}
    res.writeHead(206,{'Content-Range':`bytes ${start}-${start+n-1}/${bytes.length}`,'Content-Length':n,ETag:'"fixture"'});
    if(start===7168){submit(bytes.subarray(0,16));for(let i=0;i<8;i++){await delay(20);if(row.close!==null)row.workAfterClose++;}if(!res.destroyed){submit(bytes.subarray(0,n-16));res.end();}return;}
    submit(bytes.subarray(0,n));res.end();return;
   }
   if(mode==='denied'){res.writeHead(429,{'Content-Length':bytes.length});submit(bytes.subarray(0,16));}
   else{res.writeHead(200,{'Content-Length':bytes.length});submit(bytes.subarray(0,16));}
   if(mode==='success'){submit(bytes.subarray(16));res.end();return;}
   // Deliberately noncooperative producer: local work survives socket close.
   for(let i=0;i<8;i++){await delay(20);if(row.close!==null)row.workAfterClose++;submit(bytes.subarray(0,256));}
   if(!res.destroyed)res.destroy();
  }finally{row.producerEnd=stamp();}})());
 });
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const ctrl=new AbortController();let timer;
 const sink={async write(b){done+=b.byteLength;if(mode==='writer')throw Error('injected');if(mode==='cancel'&&!timer)timer=setTimeout(()=>ctrl.abort(),15);},async close(){closed=true;},async abort(){aborted=true;}};
 try{
  try{const r=await download({url:`http://127.0.0.1:${server.address().port}/${mode}`,name:'probe.bin',sink,chunk:1024,timeout:mode==='headers'?250:1500,signal:ctrl.signal});receipt=r.receipt;code='success';}catch(e){receipt=e.receipt;code=e.code;}
  clientAt=stamp();const snapshot=rows.map(r=>({...r}));
  await Promise.all(tasks);await delay(30);
  return {mode,code,clientAt,receipt,done,aborted,closed,peak,atReceipt:snapshot,final:rows};
 }finally{clearTimeout(timer);server.closeAllConnections();await new Promise(r=>server.close(r));}
}
for(const mode of ['success','headers','denied','cancel','writer','range-fault'])test(mode,async t=>{
 const r=await experiment(mode);t.diagnostic(JSON.stringify(r));
 a(r.receipt);a.equal(r.receipt.started,r.receipt.settled);a.equal(r.receipt.active,0);
 if(mode==='success'){a.equal(r.code,'success');a.equal(r.done,bytes.length);a(r.closed);a.equal(r.final[0].submitted,bytes.length);a.notEqual(r.final[0].finish,null);}
 else{a.notEqual(r.code,'success');a(r.aborted);a(!r.closed);a(r.final.every(x=>x.close!==null));a(r.atReceipt.some(x=>x.producerEnd===null));}
 if(mode==='denied')a.equal(r.receipt.serverDenied,429);
 if(mode==='range-fault'){a(r.peak>=2);a(r.final.some(x=>x.start===7168));a(r.final.some(x=>x.start===5120));a.equal(r.final.length,4);}
});
