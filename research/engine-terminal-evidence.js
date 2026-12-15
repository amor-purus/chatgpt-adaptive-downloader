/* v1.0.11 diagnostic fork. Terminal evidence is advisory; rollback gate unchanged. */
(()=>{'use strict';
const M=1048576, clock=()=>performance.now();
class Fault extends Error{constructor(code,status=0){super(code);this.code=code;this.status=status;}}
function parseRange(s){const m=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(s||'');if(!m)return null;const [a,b,n]=m.slice(1).map(Number);return [a,b,n].every(Number.isSafeInteger)&&a>=0&&a<=b&&b<n?{a,b,n}:null;}
function integer(s){return /^\d+$/.test(s||'')&&Number.isSafeInteger(Number(s))?Number(s):null;}
function strongTag(r){const t=r.headers.get('ETag');return t&&/^"[^\r\n]*"$/.test(t)?t:null;}
function policy(best,trial,rate){if(!best)return {best:{n:trial,rate},next:trial===1?2:trial};if(rate>best.rate*1.15)return {best:{n:trial,rate},next:Math.min(4,trial*2)};return {best,next:best.n};}
async function download({url,name='',sink,signal,report=()=>{},fetcher=fetch,now=clock,chunk=2*M,timeout=25000}){
 let total=null,done=0,etag=null,network=0,closed=false,sizeVerified=false,controller=new AbortController();
 let active=0,started=0,settled=0,cleanupUnknown=0,closeAttempted=false,sinkState='open',observerErrors=0,denial=0;
 const streamEvidence={eof:0,closed:0,errored:0,cancelAcknowledged:0,cancelRejectedSameError:0,cancelRejectedUnclassified:0,noBody:0};
 const blocked=new Set([401,403,429,503]);
 const note=e=>{if(blocked.has(e?.status)&&!denial)denial=e.status;};
 const receipt=()=>Object.freeze({applicationQuiescent:active===0&&started===settled&&cleanupUnknown===0,started,settled,active,cleanupUnknown,sink:sinkState,serverDenied:denial||null,observerErrors,streamEvidence:Object.freeze({...streamEvidence})});
 const checkConfig=()=>{if(!Number.isSafeInteger(chunk)||chunk<=0||chunk>8*M)throw new Fault('配置错误');};
 const abort=()=>controller.abort();if(signal?.aborted)abort();signal?.addEventListener('abort',abort,{once:true});
 const start=now();let last=start,old=0;
 const emit=(type,extra={})=>{try{report({type,done,total,network,elapsed:Math.max(0,now()-start),...extra});}catch{observerErrors++;}};
 const progress=(force=false)=>{const t=now();if(force||t-last>=750){emit('progress',{rate:(done-old)*1000/Math.max(1,t-last)});last=t;old=done;}};
 async function request(a,b,handle){
  if(controller.signal.aborted)throw new Fault('已取消');
  started++;active++;
  const c=new AbortController(),stop=()=>c.abort();if(controller.signal.aborted)stop();controller.signal.addEventListener('abort',stop,{once:true});let timer,r,reader,timed=false,eof=false,stage='响应头',terminal='pending',terminalError;
  const observe=()=>{reader=r.body.getReader();const p=reader.closed;if(p&&typeof p.then==='function')p.then(()=>{terminal='closed';},e=>{terminal='errored';terminalError=e;});};
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>{timed=true;stop();},timeout);};reset();
  try{const headers={Range:`bytes=${a}-${b}`};if(etag)headers['If-Range']=etag;
   r=await fetcher(url,{method:'GET',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',headers,signal:c.signal});stage='正文';reset();
   if(r.body)observe();
   if(blocked.has(r.status)){note({status:r.status});throw new Fault('服务器拒绝或暂不可用',r.status);}
   if(!reader)throw new Fault('无响应正文',r.status);
   const read=async()=>{const p=await reader.read();reset();if(p.done)eof=true;if(!p.done){if(!p.value||!p.value.byteLength)throw new Fault('无效正文');network+=p.value.byteLength;}return p;};
   return await handle(r,read);
  }catch(e){
   const fault=e instanceof Fault?e:timed?new Fault(stage+'超时'):controller.signal.aborted?new Fault('已取消'):new Fault('网络或页面错误');
   note(fault);abort();throw fault;
  }finally{
   clearTimeout(timer);stop();controller.signal.removeEventListener('abort',stop);
   try{
    if(eof)streamEvidence.eof++;
    else if(reader){
     try{await reader.cancel();streamEvidence.cancelAcknowledged++;}
     catch(e){cleanupUnknown++;await Promise.resolve();
      if(terminal==='errored'&&r.body.locked===true&&terminalError!==undefined&&Object.is(e,terminalError))streamEvidence.cancelRejectedSameError++;
      else streamEvidence.cancelRejectedUnclassified++;
     }
    }else if(r?.body){try{await r.body.cancel();streamEvidence.cancelAcknowledged++;}catch{cleanupUnknown++;streamEvidence.cancelRejectedUnclassified++;}}
    else streamEvidence.noBody++;
    if(terminal==='closed')streamEvidence.closed++;else if(terminal==='errored'&&r?.body?.locked===true)streamEvidence.errored++;
   }finally{active--;settled++;}
  }
 }
 async function exact(r,read,a,b,n){const q=parseRange(r.headers.get('Content-Range'));if(r.status!==206||!q||q.a!==a||q.b!==b||n!==null&&q.n!==n)throw new Fault('分段响应不一致',r.status);
  const tag=strongTag(r);if(etag&&tag!==etag)throw new Fault('文件版本变化');
  const out=new Uint8Array(b-a+1);let pos=0;for(;;){const p=await read();if(p.done)break;if(pos+p.value.byteLength>out.length)throw new Fault('分段正文过长');out.set(p.value,pos);pos+=p.value.byteLength;}if(pos!==out.length)throw new Fault('分段正文长度不符');return {out,n:q.n,tag};}
 async function write(b){if(controller.signal.aborted)throw new Fault('已取消');try{await sink.write(b);}catch{throw new Fault('本地写入失败');}done+=b.byteLength;progress();}
 try{
  checkConfig();
  emit('stage',{text:'正在读取首段数据；如果服务器忽略 Range，则直接使用同一响应流。'});
  const first=await request(0,chunk-1,async(r,read)=>{
   if(r.status===200){const type=(r.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();if((type==='text/html'&&!/\.html?$/i.test(name))||(type==='application/json'&&!/\.json$/i.test(name)))throw new Fault('普通响应可能是错误页面',200);total=integer(r.headers.get('Content-Length'));if(r.headers.get('Content-Encoding')&&!/^identity$/i.test(r.headers.get('Content-Encoding')))total=null;sizeVerified=total!==null;emit('strategy',{n:1,text:'服务器返回 200，直接单路流式写入，不再重复请求。'});for(;;){const p=await read();if(p.done)break;await write(p.value);}if(total!==null&&done!==total)throw new Fault('单路正文长度不符');if(total===null)total=done;return null;}
   if(r.status===416&&r.headers.get('Content-Range')==='bytes */0'){total=0;sizeVerified=true;return null;}
   const info=parseRange(r.headers.get('Content-Range'));if(!info)throw new Fault('分段响应不一致',r.status);return exact(r,read,0,Math.min(chunk-1,info.n-1),null);
  });
  if(cleanupUnknown)throw new Fault('请求清理未确认');
  if(first){total=first.n;sizeVerified=true;etag=first.tag;emit('meta',{validator:!!etag});await write(first.out);
   // Compare equal byte budgets (8 MiB default) rather than equal numbers of chunks.
   // Small tails never influence selection. Keep at most 4 segment buffers per wave.
   const budget=4*chunk;let best=null,n=1,testing=total-done>=budget*3;
   emit('strategy',{n:1,text:testing?'开始同任务吞吐量试验：1 / 2 / 最多 4 路，测试数据直接写入文件。':'文件较小或剩余不足，使用单路分段，避免测试开销。'});
   while(done<total){
    const remaining=total-done,limit=Math.min(remaining,budget);const end=done+limit;const began=now(),origin=done;
    while(done<end){const ranges=[],width=Math.ceil((end-done)/n);for(let a=done;a<end;a+=width)ranges.push([a,Math.min(end-1,a+width-1)]);
     const results=await Promise.allSettled(ranges.map(([a,b])=>request(a,b,(r,read)=>exact(r,read,a,b,total))));
     const failed=results.find(x=>x.status==='rejected');
     if(failed)throw failed.reason;
     if(cleanupUnknown)throw new Fault('请求清理未确认');
     for(const x of results)await write(x.value.out);
    }
    const rate=(done-origin)*1000/Math.max(1,now()-began);emit('sample',{n,rate,bytes:done-origin,trial:testing});
    if(testing){const p=policy(best,n,rate);best=p.best;const next=p.next;if(next===n||next<n||total-done<budget){testing=false;n=best.n;emit('strategy',{n,text:`已选 ${n} 路（按同文件实测吞吐量；不是对 Chrome 的实测加速倍数）。`});}else{n=next;emit('strategy',{n,text:`测试 ${n} 路并发。`});}}
   }
  }
  if(controller.signal.aborted)throw new Fault('已取消');if(total!==done)throw new Fault('最终字节数不符');
  if(!receipt().applicationQuiescent)throw new Fault('请求清理未确认');
  closeAttempted=true;await sink.close();closed=true;sinkState='closed-confirmed';
  progress(true);emit('complete',{validator:!!etag});return {done,total,network,elapsed:now()-start,validator:!!etag,sizeVerified,receipt:receipt()};
 }catch(e){
  abort();const fault=denial?new Fault('服务器拒绝或暂不可用',denial):e instanceof Fault?e:new Fault('本地写入或未知错误');
  if(!closed){try{await sink.abort();sinkState=closeAttempted?'close-outcome-unknown':'aborted-confirmed';}catch{sinkState=closeAttempted?'close-outcome-unknown':'abort-outcome-unknown';}}
  fault.receipt=receipt();throw fault;
 }finally{signal?.removeEventListener('abort',abort);}
}
const api={download,parseRange,policy,Fault,M};if(typeof module!=='undefined')module.exports=api;else globalThis.CGAdaptive=Object.freeze(api);
})();
