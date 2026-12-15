'use strict';
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {download}=require('../research/engine-terminal-evidence.js');
const data=Buffer.from(Array.from({length:8192},(_,i)=>(i*17+31)%251));
const old=Buffer.from([9,8,7]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const counts=new Map();
const server=http.createServer(async(req,res)=>{
 const mode=req.url;counts.set(mode,(counts.get(mode)||0)+1);
 if(mode==='/headers')await sleep(500);
 if(res.destroyed)return;
 let status=200,body=data,h={};
 if(mode==='/range'){const [a,b]=req.headers.range.slice(6).split('-').map(Number);const end=Math.min(b,data.length-1);status=206;body=data.subarray(a,end+1);h={'Content-Range':`bytes ${a}-${end}/${data.length}`,ETag:'"fixture-v1"'};}
 if(mode==='/denied'){status=429;body=Buffer.from('denied');}
 res.writeHead(status,{'Content-Length':body.length,...h});
 if(mode==='/stall'||mode==='/cancel'||mode==='/short'){res.write(body.subarray(0,64));if(mode==='/short'){res.end();return;}await sleep(500);if(!res.destroyed)res.end(body.subarray(64));}else res.end(body);
});
const listening=new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
after(()=>{server.closeAllConnections();server.close();});
async function fixture(mode,opts={}){
 await listening;const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cgad-node-'));const dest=path.join(dir,'dest.bin'),tmp=path.join(dir,'scratch.bin');await fs.writeFile(dest,old);const fd=await fs.open(tmp,'wx');let open=true;
 const sink={async write(b){await fd.writeFile(b);if(opts.writeError)throw Error('injected disk write failure');},async close(){await fd.close();open=false;await fs.rename(tmp,dest);},async abort(){if(open){await fd.close();open=false;}await fs.unlink(tmp);}};
 const controller=new AbortController();let timer;if(mode==='/cancel')timer=setTimeout(()=>controller.abort(),70);
 try{let result;try{const r=await download({url:`http://127.0.0.1:${server.address().port}${mode}`,name:'probe.bin',sink,chunk:256,timeout:150,signal:controller.signal});result={ok:true,done:r.done,network:r.network,receipt:r.receipt};}catch(e){result={ok:false,code:e.code,status:e.status,receipt:e.receipt};}const actual=await fs.readFile(dest);const tmpExists=await fs.stat(tmp).then(()=>true,()=>false);return {...result,sha:sha(actual),size:actual.length,tmpExists};}finally{clearTimeout(timer);if(open)await fd.close().catch(()=>{});await fs.rm(dir,{recursive:true,force:true});}
}
for(const mode of ['/single','/range'])test('real HTTP stream and disk commit '+mode,async t=>{const r=await fixture(mode);t.diagnostic(JSON.stringify(r));assert.equal(r.ok,true);assert.equal(r.sha,sha(data));assert.equal(r.done,data.length);assert.equal(r.network,data.length);assert.equal(r.receipt.sink,'closed-confirmed');assert.equal(r.receipt.applicationQuiescent,true);assert.equal(r.tmpExists,false);if(mode==='/single')assert.equal(counts.get(mode),1);});
for(const [mode,code,status] of [['/denied','服务器拒绝或暂不可用',429],['/headers','响应头超时',0],['/stall','正文超时',0],['/short',null,0],['/cancel','已取消',0]])test('real HTTP fault and original file preservation '+mode,async t=>{const r=await fixture(mode);t.diagnostic(JSON.stringify(r));assert.equal(r.ok,false);if(code)assert.equal(r.code,code);assert.equal(r.status,status);assert.equal(r.sha,sha(old));assert.equal(r.receipt.sink,'aborted-confirmed');assert.equal(r.tmpExists,false);assert.equal(r.receipt.started,r.receipt.settled);assert.equal(counts.get(mode),1);if(status===429)assert.equal(r.receipt.serverDenied,429);});
test('real scratch write followed by injected writer error preserves original',async t=>{const r=await fixture('/writefault',{writeError:true});t.diagnostic(JSON.stringify(r));assert.equal(r.ok,false);assert.equal(r.sha,sha(old));assert.equal(r.receipt.sink,'aborted-confirmed');assert.equal(r.tmpExists,false);});
