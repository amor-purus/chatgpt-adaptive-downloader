/* Injected function, MAIN world. One shot, no header inspection. */
function installHook(channel,ttl){
 'use strict';
 ttl=Number.isFinite(ttl)?ttl:60000;
 if(location.origin!=='https://chatgpt.com'||typeof channel!=='string'||!/^cgad-[a-f0-9]{32}$/.test(channel))return false;
 const root=document,evt=(suffix,obj)=>root.dispatchEvent(new CustomEvent(channel+suffix,{detail:JSON.stringify(obj)}));
 const fx=window.fetch,proto=XMLHttpRequest.prototype,open=proto.open,send=proto.send,abort=proto.abort,meta=new WeakMap();
 let state='armed',release=null,timer,waiting;
 function candidate(raw){try{const u=new URL(raw,location.href),p=u.searchParams;return u.origin===location.origin&&u.pathname==='/backend-api/estuary/content'&&!u.username&&!u.password&&!u.hash&&p.get('cd')==='attachment'&&p.get('id')&&p.get('sig')&&p.get('ts')&&p.get('fn')?u.href:null;}catch{return null;}}
 function restore(){clearTimeout(timer);if(window.fetch===wrappedFetch)window.fetch=fx;if(proto.open===wrappedOpen)proto.open=open;if(proto.send===wrappedSend)proto.send=send;}
 function finish(mode){if(state==='done')return;const cb=release;state='done';restore();clearTimeout(waiting);root.removeEventListener(channel+'-decision',decision);if(cb)cb(mode);}
 function decision(e){let d;try{d=JSON.parse(e.detail);}catch{return;}if(d.mode==='working'&&state==='held'){clearTimeout(waiting);waiting=setTimeout(()=>finish('native'),60*60000);}else if(['native','saved','cancel'].includes(d.mode))finish(d.mode);}
 function hold(url,cb){if(state!=='armed')return false;state='held';release=cb;restore();waiting=setTimeout(()=>finish('native'),120000);evt('-capture',{url,mode:'held'});return true;}
 function wrappedFetch(input,init){let u=null,method='GET',signal;try{method=(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();u=method==='GET'?candidate(input instanceof Request?input.url:input):null;signal=init?.signal||(input instanceof Request?input.signal:null);}catch{}if(!u||state!=='armed'||signal?.aborted)return Reflect.apply(fx,this,arguments);
  const self=this,args=arguments;return new Promise((resolve,reject)=>{if(!hold(u,mode=>{if(mode==='native')try{resolve(Reflect.apply(fx,self,args));}catch(e){reject(e);}else reject(new DOMException('专用下载器已处理或取消请求','AbortError'));}))resolve(Reflect.apply(fx,self,args));});}
 function wrappedOpen(method,url,async=true){try{meta.set(this,{url:String(method).toUpperCase()==='GET'&&async!==false?candidate(url):null});}catch{}return Reflect.apply(open,this,arguments);}
 function wrappedSend(){const u=meta.get(this)?.url;if(!u||state!=='armed')return Reflect.apply(send,this,arguments);const self=this,args=arguments;if(!hold(u,mode=>{try{if(mode==='native'&&self.readyState===1)Reflect.apply(send,self,args);else if(self.readyState===1)Reflect.apply(abort,self,[]);}catch{try{Reflect.apply(abort,self,[]);}catch{}}}))return Reflect.apply(send,this,args);}
 root.addEventListener(channel+'-decision',decision);try{window.fetch=wrappedFetch;proto.open=wrappedOpen;proto.send=wrappedSend;}catch{finish('native');return false;}timer=setTimeout(()=>finish('native'),ttl);return true;
}
if(typeof module!=='undefined')module.exports=installHook;else globalThis.installHook=installHook;
