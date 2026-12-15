/* MAIN world dispatcher: installed early, inactive until a one-shot arm. */
function installHook(channel,ttl,mode){
 'use strict';
 if(location.origin!=='https://chatgpt.com')return false;
 if(channel!==undefined&&(typeof channel!=='string'||!/^cgad-[a-f0-9]{32}$/.test(channel)))return false;
 const key=Symbol.for('cgad.dispatcher.v1');
 if(mode==='inspect')return window[key]?.inspect?.(channel)||{state:'missing'};
 if(!window[key]){
  const root=document,fx=window.fetch,proto=XMLHttpRequest.prototype,open=proto.open,send=proto.send,abort=proto.abort;
  let active=null;
  const installed=channel===undefined?'early':'late';
  function inspect(ch){const s=active;return {installed,fetchCurrent:window.fetch===wrappedFetch,xhrOpenCurrent:proto.open===wrappedOpen,xhrSendCurrent:proto.send===wrappedSend,state:!s?'idle':s.channel!==ch?'other':s.state,fetchMatches:s?.channel===ch?s.fetchMatches:0,xhrMatches:s?.channel===ch?s.xhrMatches:0,xhrWithoutOpen:s?.channel===ch?s.xhrWithoutOpen:0};}
  function candidate(raw){try{const u=new URL(raw,location.href),p=u.searchParams;return u.origin===location.origin&&u.pathname==='/backend-api/estuary/content'&&!u.username&&!u.password&&!u.hash&&p.get('cd')==='attachment'&&p.get('id')&&p.get('sig')&&p.get('ts')&&p.get('fn')?u.href:null;}catch{return null;}}
  function hold(s,url,cb){if(active!==s||s.state!=='armed')return false;s.state='held';s.release=cb;clearTimeout(s.timer);s.meta=new WeakMap();s.waiting=setTimeout(()=>s.finish('native'),120000);root.dispatchEvent(new CustomEvent(s.channel+'-capture',{detail:JSON.stringify({url,mode:'held'})}));return true;}
  function wrappedFetch(input,init){const s=active;if(!s||s.state!=='armed')return Reflect.apply(fx,this,arguments);let u=null,method='GET',signal;try{method=(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();u=method==='GET'?candidate(input instanceof Request?input.url:input):null;signal=init?.signal||(input instanceof Request?input.signal:null);}catch{}if(!u||signal?.aborted)return Reflect.apply(fx,this,arguments);s.fetchMatches=Math.min(999,s.fetchMatches+1);
   const self=this,args=arguments;return new Promise((resolve,reject)=>{if(!hold(s,u,mode=>{if(mode==='native')try{resolve(Reflect.apply(fx,self,args));}catch(e){reject(e);}else reject(new DOMException('专用下载器已处理或取消请求','AbortError'));}))resolve(Reflect.apply(fx,self,args));});}
  function wrappedOpen(method,url,async=true){const s=active;if(s?.state==='armed'){s.meta.delete(this);try{const u=String(method).toUpperCase()==='GET'&&async!==false?candidate(url):null;if(u){s.meta.set(this,u);s.xhrMatches=Math.min(999,s.xhrMatches+1);}}catch{}}return Reflect.apply(open,this,arguments);}
  function wrappedSend(){const s=active,u=s?.state==='armed'?s.meta.get(this):null;if(!u){if(s?.state==='armed')s.xhrWithoutOpen=Math.min(999,s.xhrWithoutOpen+1);return Reflect.apply(send,this,arguments);}s.meta.delete(this);const self=this,args=arguments;if(!hold(s,u,mode=>{try{if(mode==='native'&&self.readyState===1)Reflect.apply(send,self,args);else if(self.readyState===1)Reflect.apply(abort,self,[]);}catch{try{Reflect.apply(abort,self,[]);}catch{}}}))return Reflect.apply(send,this,args);}
  function arm(ch,ms){if(active)return false;const s={channel:ch,state:'armed',meta:new WeakMap(),release:null,timer:null,waiting:null,fetchMatches:0,xhrMatches:0,xhrWithoutOpen:0};active=s;
   s.finish=mode=>{if(active!==s)return;active=null;s.state='done';clearTimeout(s.timer);clearTimeout(s.waiting);root.removeEventListener(ch+'-decision',decision);s.meta=new WeakMap();const cb=s.release;s.release=null;if(cb)cb(mode);};
   function decision(e){let d;try{d=JSON.parse(e.detail);}catch{return;}if(d.mode==='working'&&s.state==='held'){clearTimeout(s.waiting);s.waiting=setTimeout(()=>s.finish('native'),60*60000);}else if(['native','saved','cancel'].includes(d.mode))s.finish(d.mode);}
   root.addEventListener(ch+'-decision',decision);s.timer=setTimeout(()=>s.finish('native'),Number.isFinite(ms)?ms:60000);return true;}
  try{window.fetch=wrappedFetch;proto.open=wrappedOpen;proto.send=wrappedSend;Object.defineProperty(window,key,{value:Object.freeze({arm,inspect}),configurable:true});}catch{if(window.fetch===wrappedFetch)window.fetch=fx;if(proto.open===wrappedOpen)proto.open=open;if(proto.send===wrappedSend)proto.send=send;return false;}
 }
 if(channel===undefined)return true;
 const ok=window[key].arm(channel,ttl);return mode==='arm-report'?{ok,...window[key].inspect(channel)}:ok;
}
if(typeof module!=='undefined')module.exports=installHook;else{globalThis.installHook=installHook;if(typeof window!=='undefined'&&typeof document!=='undefined')installHook();}
