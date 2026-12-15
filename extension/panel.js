(()=>{'use strict';
 if(globalThis.CGAdaptivePanel)return;
 let current=null;
 const fmt=b=>b===null?'未知':(b/1048576).toFixed(2)+' MiB';
 function mount(channel){
  if(current){if(current.busy||current.state==='choosing')return {ok:false,text:'已有下载进行中。'};current.dispose('native');}
  if(location.origin!=='https://chatgpt.com'||window.top!==window)return {ok:false,text:'只支持 ChatGPT 主页面。'};
  if(typeof showSaveFilePicker!=='function')return {ok:false,text:'当前浏览器不支持直接写入文件。'};
  const host=document.createElement('div');host.style.cssText='all:initial!important;position:fixed!important;right:18px!important;bottom:18px!important;z-index:2147483647!important;';const shadow=host.attachShadow({mode:'closed'});
  shadow.innerHTML=`<style>:host{color-scheme:light dark}*{box-sizing:border-box}section{font:14px/1.5 system-ui,sans-serif;background:#17212b;color:#f0f4f8;border:1px solid #536273;border-radius:12px;box-shadow:0 10px 40px #0007;padding:16px;width:min(390px,calc(100vw - 36px))}h3{font-size:16px;margin:0 0 8px}p{margin:8px 0;overflow-wrap:anywhere}button{font:inherit;border:1px solid #64748b;background:#273545;color:#fff;border-radius:7px;padding:8px 11px;cursor:pointer}button.primary{background:#137a68;border-color:#137a68}button:disabled{opacity:.45;cursor:default}.actions{display:flex;gap:6px;flex-wrap:wrap}progress{width:100%;accent-color:#5ed0b3}pre{font:11px/1.5 monospace;white-space:pre-wrap;max-height:145px;overflow:auto;color:#bccadb;background:#111922;padding:8px;border-radius:6px;margin:10px 0 0}.sub{font-size:12px;color:#bccadb}</style><section><h3>ChatGPT 自适应下载器</h3><p id="status" role="status">已准备，60 秒内点击一个 ChatGPT 附件。</p><p id="file" class="sub"></p><progress id="bar" value="0" max="1"></progress><p id="speed" class="sub">等待下载</p><div class="actions"><button id="save" class="primary" disabled>选择位置并下载</button><button id="native">关闭 / 使用原生下载</button><button id="cancel" hidden>取消</button></div><pre id="log"></pre></section>`;
  document.documentElement.append(host);const $=id=>shadow.getElementById(id),state={channel,host,state:'armed',busy:false,mode:null,c:null,controller:null,disposed:false};current=state;
  const logs=[];const log=t=>{logs.push(new Date().toLocaleTimeString('zh-CN',{hour12:false})+' '+t);$('log').textContent=logs.slice(-24).join('\n');$('log').scrollTop=$('log').scrollHeight;};
  const tell=mode=>document.dispatchEvent(new CustomEvent(channel+'-decision',{detail:JSON.stringify({mode})}));
  let expiry=setTimeout(()=>{if(state.state==='armed')state.dispose('native');},61000);
  function release(mode){if(state.mode==='held'||state.state==='armed')tell(mode);}
  state.dispose=mode=>{if(state.disposed)return;state.disposed=true;clearTimeout(expiry);release(mode);state.controller?.abort();document.removeEventListener(channel+'-capture',capture);host.remove();if(current===state)current=null;};
  function ready(raw,mode){if(state.disposed||state.state!=='armed')return false;const c=CGGopeed.candidate(raw);if(!c||new URL(c.url).searchParams.get('cd')!=='attachment'){if(mode==='held')tell('native');return false;}clearTimeout(expiry);state.c=c;state.mode=mode;state.state='ready';if(mode==='passive')tell('native');expiry=setTimeout(()=>{if(state.state==='ready')state.dispose('native');},110000);$('file').textContent=c.name;$('save').disabled=false;$('status').textContent=mode==='held'?'已暂缓原始请求；选择保存位置即可开始。':'未能提前接管。请先确认 Chrome 原下载已停止，再使用本面板。';log(mode==='held'?'原始请求在发送前暂缓；无双重传输。':'仅观察到请求；没有取消原生下载。若原下载正在进行，请先停止它，避免重复传输。');return true;}
  function capture(e){try{const d=JSON.parse(e.detail);if(d.mode==='held'){if(state.state==='armed')ready(d.url,'held');else if(state.mode!=='held')tell('native');}}catch{}}
  document.addEventListener(channel+'-capture',capture);
  state.passive=raw=>ready(raw,'passive');
  $('native').addEventListener('click',e=>{if(!e.isTrusted)return;if(state.busy){state.fallback=true;state.controller?.abort();$('status').textContent='正在结束专用下载…';}else state.dispose('native');});
  $('cancel').addEventListener('click',e=>{if(!e.isTrusted)return;state.fallback=false;state.controller?.abort();});
  $('save').addEventListener('click',async e=>{if(!e.isTrusted||state.state!=='ready')return;state.state='choosing';$('save').disabled=true;$('native').disabled=true;clearTimeout(expiry);if(state.mode==='held')tell('working');let handle,sink;
   try{handle=await showSaveFilePicker({suggestedName:state.c.name});if(state.disposed)return;sink=await handle.createWritable({keepExistingData:false});}
   catch{log('未获得保存权限或已取消文件选择。');state.dispose('native');return;}
   if(state.disposed){try{await sink.abort();}catch{}return;}
   state.busy=true;state.state='working';state.fallback=true;state.controller=new AbortController();$('native').disabled=false;$('cancel').hidden=false;$('native').textContent='回退原生下载';$('status').textContent='正在下载；请勿刷新或关闭页面。';
   try{const result=await CGAdaptive.download({url:state.c.url,name:state.c.name,sink,signal:state.controller.signal,report:r=>{if(state.disposed)return;if(r.type==='stage'||r.type==='strategy')log(r.text);if(r.type==='meta')log('文件大小 '+fmt(r.total)+'；'+(r.validator?'强 ETag 校验可用':'无强 ETag，校验分段边界、总长度和正文长度。'));if(r.type==='sample')log(`${r.n} 路 · ${fmt(r.rate)}/s · 本批有效数据 ${fmt(r.bytes)}`);if(r.type==='progress'||r.type==='sample'){$('bar').max=r.total||1;$('bar').value=r.total?r.done:0;$('speed').textContent=`${fmt(r.done)} / ${fmt(r.total)} · ${fmt(r.rate)}/s · 平均 ${fmt(r.done*1000/Math.max(1,r.elapsed))}/s`;}}});
    state.busy=false;state.state='done';release('saved');state.c=null;$('bar').max=1;$('bar').value=1;$('status').textContent=result.sizeVerified?'已写入磁盘，长度校验通过。':'已写入磁盘；响应无独立总长度。';$('speed').textContent=`${fmt(result.done)} · 平均 ${fmt(result.done*1000/Math.max(1,result.elapsed))}/s · 用时 ${(result.elapsed/1000).toFixed(1)} 秒`;log('下载完成；'+(result.validator?'强 ETag 一致。':'无服务器校验和，未验证逐字节真实性。'));if(state.mode==='held')log('已取消暂缓的原生请求；网页可能显示原任务取消。');$('native').textContent='关闭';$('cancel').hidden=true;
   }catch(err){state.busy=false;state.state='done';const status=Number.isInteger(err.status)?err.status:0;const code=err instanceof CGAdaptive.Fault?err.code:'未知错误';log('下载未完成：'+code+(status?'；HTTP '+status:''));const fallback=state.fallback&&![429,503].includes(status);release(fallback?'native':'cancel');state.c=null;$('status').textContent=state.mode==='held'?(fallback?'已尝试恢复原生下载；如网页已取消，请重新点击附件。':'已停止，未自动重试。'):'专用下载失败；原生请求未被本扩展取消。';$('native').textContent='关闭';$('cancel').hidden=true;$('speed').textContent='未提交不完整文件。';}
  });
  log('单次授权；不读取或导出 Cookie / Authorization。');return {ok:true,text:'已在网页右下角打开下载面板。'};
 }
 globalThis.CGAdaptivePanel=Object.freeze({mount,passive:(channel,url)=>current?.channel===channel?current.passive(url):false});
})();
