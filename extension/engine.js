/* Only ordinary same-origin file GET/Range requests; no account credential access. */
(()=>{'use strict';
const M=1048576, clock=()=>performance.now();
class Fault extends Error{constructor(code,status=0){super(code);this.code=code;this.status=status;}}
function parseRange(s){const m=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(s||'');if(!m)return null;const [a,b,n]=m.slice(1).map(Number);return [a,b,n].every(Number.isSafeInteger)&&a>=0&&a<=b&&b<n?{a,b,n}:null;}
function integer(s){return /^\d+$/.test(s||'')&&Number.isSafeInteger(Number(s))?Number(s):null;}
function strongTag(r){const t=r.headers.get('ETag');return t&&/^"[^\r\n]*"$/.test(t)?t:null;}
function policy(best,trial,rate){if(!best)return {best:{n:trial,rate},next:trial===1?2:trial};if(rate>best.rate*1.15)return {best:{n:trial,rate},next:Math.min(4,trial*2)};return {best,next:best.n};}
async function download({url,name='',sink,signal,report=()=>{},fetcher=fetch,now=clock,chunk=2*M,timeout=25000}){
 if(!Number.isSafeInteger(chunk)||chunk<=0||chunk>8*M)throw new Fault('配置错误');
 let total=null,done=0,etag=null,network=0,closed=false,sizeVerified=false,controller=new AbortController();
 const abort=()=>controller.abort();if(signal?.aborted)abort();signal?.addEventListener('abort',abort,{once:true});
 const start=now();let last=start,old=0;
 const emit=(type,extra={})=>report({type,done,total,network,elapsed:Math.max(0,now()-start),...extra});
 const progress=(force=false)=>{const t=now();if(force||t-last>=750){emit('progress',{rate:(done-old)*1000/Math.max(1,t-last)});last=t;old=done;}};
 async function request(a,b,handle){
  const c=new AbortController(),stop=()=>c.abort();if(controller.signal.aborted)stop();controller.signal.addEventListener('abort',stop,{once:true});let timer,r,reader,timed=false,stage='响应头';
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>{timed=true;stop();},timeout);};reset();
  try{const headers={Range:`bytes=${a}-${b}`};if(etag)headers['If-Range']=etag;
   r=await fetcher(url,{method:'GET',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',headers,signal:c.signal});stage='正文';reset();
   if([401,403,429,503].includes(r.status))throw new Fault('服务器拒绝或暂不可用',r.status);
   if(!r.body)throw new Fault('无响应正文',r.status);reader=r.body.getReader();
   const read=async()=>{const p=await reader.read();reset();if(!p.done){if(!p.value||!p.value.byteLength)throw new Fault('无效正文');network+=p.value.byteLength;}return p;};
   return await handle(r,read);
  }catch(e){if(e instanceof Fault)throw e;if(controller.signal.aborted)throw new Fault('已取消');if(timed)throw new Fault(stage+'超时');throw new Fault('网络或页面错误');}
  finally{clearTimeout(timer);stop();controller.signal.removeEventListener('abort',stop);try{if(reader)await reader.cancel();else if(r?.body)await r.body.cancel();}catch{}}
 }
 async function exact(r,read,a,b,n){const q=parseRange(r.headers.get('Content-Range'));if(r.status!==206||!q||q.a!==a||q.b!==b||n!==null&&q.n!==n)throw new Fault('分段响应不一致',r.status);
  const tag=strongTag(r);if(etag&&tag!==etag)throw new Fault('文件版本变化');
  const out=new Uint8Array(b-a+1);let pos=0;for(;;){const p=await read();if(p.done)break;if(pos+p.value.byteLength>out.length)throw new Fault('分段正文过长');out.set(p.value,pos);pos+=p.value.byteLength;}if(pos!==out.length)throw new Fault('分段正文长度不符');return {out,n:q.n,tag};}
 async function write(b){if(controller.signal.aborted)throw new Fault('已取消');await sink.write(b);done+=b.byteLength;progress();}
 try{
  emit('stage',{text:'正在读取首段数据；如果服务器忽略 Range，则直接使用同一响应流。'});
  const first=await request(0,chunk-1,async(r,read)=>{
   if(r.status===200){const type=(r.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();if((type==='text/html'&&!/\.html?$/i.test(name))||(type==='application/json'&&!/\.json$/i.test(name)))throw new Fault('普通响应可能是错误页面',200);total=integer(r.headers.get('Content-Length'));if(r.headers.get('Content-Encoding')&&!/^identity$/i.test(r.headers.get('Content-Encoding')))total=null;sizeVerified=total!==null;emit('strategy',{n:1,text:'服务器返回 200，直接单路流式写入，不再重复请求。'});for(;;){const p=await read();if(p.done)break;await write(p.value);}if(total!==null&&done!==total)throw new Fault('单路正文长度不符');if(total===null)total=done;return null;}
   if(r.status===416&&r.headers.get('Content-Range')==='bytes */0'){total=0;sizeVerified=true;return null;}
   const info=parseRange(r.headers.get('Content-Range'));if(!info)throw new Fault('分段响应不一致',r.status);return exact(r,read,0,Math.min(chunk-1,info.n-1),null);
  });
  if(first){total=first.n;sizeVerified=true;etag=first.tag;emit('meta',{validator:!!etag});await write(first.out);
   // Compare equal byte budgets (8 MiB default) rather than equal numbers of chunks.
   // Small tails never influence selection. Keep at most 4 segment buffers per wave.
   const budget=4*chunk;let best=null,n=1,testing=total-done>=budget*3;
   emit('strategy',{n:1,text:testing?'开始同任务吞吐量试验：1 / 2 / 最多 4 路，测试数据直接写入文件。':'文件较小或剩余不足，使用单路分段，避免测试开销。'});
   while(done<total){
    const remaining=total-done,limit=Math.min(remaining,budget);const end=done+limit;const began=now(),origin=done;
    while(done<end){const ranges=[],width=Math.ceil((end-done)/n);for(let a=done;a<end;a+=width)ranges.push([a,Math.min(end-1,a+width-1)]);
     let results;try{results=await Promise.all(ranges.map(([a,b])=>request(a,b,(r,read)=>exact(r,read,a,b,total))));}catch(e){abort();throw e;}
     for(const x of results)await write(x.out);
    }
    const rate=(done-origin)*1000/Math.max(1,now()-began);emit('sample',{n,rate,bytes:done-origin,trial:testing});
    if(testing){const p=policy(best,n,rate);best=p.best;const next=p.next;if(next===n||next<n||total-done<budget){testing=false;n=best.n;emit('strategy',{n,text:`已选 ${n} 路（按同文件实测吞吐量；不是对 Chrome 的实测加速倍数）。`});}else{n=next;emit('strategy',{n,text:`测试 ${n} 路并发。`});}}
   }
  }
  if(controller.signal.aborted)throw new Fault('已取消');if(total!==done)throw new Fault('最终字节数不符');await sink.close();closed=true;progress(true);emit('complete',{validator:!!etag});return {done,total,network,elapsed:now()-start,validator:!!etag,sizeVerified};
 }catch(e){abort();throw e instanceof Fault?e:new Fault('本地写入或未知错误');}
 finally{signal?.removeEventListener('abort',abort);if(!closed)try{await sink.abort();}catch{}}
}
const api={download,parseRange,policy,Fault,M};if(typeof module!=='undefined')module.exports=api;else globalThis.CGAdaptive=Object.freeze(api);
})();
