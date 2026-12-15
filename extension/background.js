'use strict';importScripts('common.js','hook.js');
const KEY='arm';
async function arm(){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(tab?.id)||!tab.url?.startsWith('https://chatgpt.com/'))return {ok:false,text:'请先打开 ChatGPT 网页。'};
 const target={tabId:tab.id,frameIds:[0]},channel='cgad-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 await chrome.scripting.executeScript({target,world:'ISOLATED',files:['common.js','engine.js','panel.js']});
 const r=await chrome.scripting.executeScript({target,world:'ISOLATED',func:c=>CGAdaptivePanel.mount(c),args:[channel]});if(!r[0]?.result?.ok)return r[0]?.result||{ok:false,text:'页面初始化失败。'};
 const docId=r[0].documentId;await chrome.storage.session.set({[KEY]:{tabId:tab.id,docId,channel,until:Date.now()+60000}});
 let hooked=false,diag={state:'missing'};try{const h=await chrome.scripting.executeScript({target:docId?{tabId:tab.id,documentIds:[docId]}:target,world:'MAIN',func:installHook,args:[channel,60000,'arm-report']});diag=h[0]?.result||diag;hooked=diag.ok===true;}catch{};
 await chrome.scripting.executeScript({target:docId?{tabId:tab.id,documentIds:[docId]}:target,world:'ISOLATED',func:(ch,diag)=>CGAdaptivePanel?.diagnostic(ch,'arm',diag),args:[channel,diag]}).catch(()=>{});
 return {ok:true,text:hooked?'已准备：关闭弹窗，点击附件后在网页面板选择保存位置。':'网页钩子未就绪，将仅监听原始网络请求。'};
}
chrome.webRequest.onBeforeRequest.addListener(d=>{void (async()=>{if(d.method!=='GET'||d.initiator!=='https://chatgpt.com'||d.frameId!==0)return;const a=(await chrome.storage.session.get(KEY))[KEY];if(!a||a.tabId!==d.tabId||Date.now()>a.until||a.docId&&d.documentId&&a.docId!==d.documentId)return;const c=CGGopeed.candidate(d.url);if(!c||new URL(c.url).searchParams.get('cd')!=='attachment')return;const target=a.docId?{tabId:a.tabId,documentIds:[a.docId]}:{tabId:a.tabId,frameIds:[0]};
 let diag={state:'missing'};try{const h=await chrome.scripting.executeScript({target,world:'MAIN',func:installHook,args:[a.channel,0,'inspect']});diag=h[0]?.result||diag;}catch{}
 const meta={type:d.type==='xmlhttprequest'?'xmlhttprequest':'other',documentMatch:!a.docId||!d.documentId?'unknown':a.docId===d.documentId?'yes':'no'};
 await chrome.scripting.executeScript({target,world:'ISOLATED',func:(channel,url,diag,meta)=>globalThis.CGAdaptivePanel?.passive(channel,url,diag,meta),args:[a.channel,c.url,diag,meta]});})().catch(()=>{});},{urls:['https://chatgpt.com/backend-api/estuary/content*'],types:['xmlhttprequest','other']});
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(s.id!==chrome.runtime.id||s.url!==chrome.runtime.getURL('popup.html')||m?.type!=='arm')return;arm().then(reply,()=>reply({ok:false,text:'初始化失败：请刷新 ChatGPT 页面后重试。'}));return true;});
