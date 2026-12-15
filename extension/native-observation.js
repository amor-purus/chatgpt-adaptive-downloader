/* Independent observation path; no downloads.search/pause/resume/cancel calls. */
'use strict';
const OBS='native-observation-v1';
let observationQueue=Promise.resolve();
function obsSerial(fn){const p=observationQueue.then(fn,fn);observationQueue=p.catch(()=>{});return p;}
async function obsGet(){return (await chrome.storage.session.get(OBS))[OBS];}
async function obsSet(s){await chrome.storage.session.set({[OBS]:s});}
function obsCandidate(raw){const c=CGGopeed.candidate(raw);return c&&new URL(c.url).searchParams.get('cd')==='attachment'?c.url:null;}
async function obsFingerprint(url,salt){const data=new TextEncoder().encode(salt+'\n'+url);const hash=await crypto.subtle.digest('SHA-256',data);return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');}
function observeCreated(item){const received=Date.now();void obsSerial(async()=>{const s=await obsGet();if(!s||received>s.until)return;const raw=obsCandidate(item.url);if(!raw||!Number.isInteger(item.id))return;const started=Date.parse(item.startTime);if(!Number.isFinite(started)||started<s.start||started>s.until)return;const fp=await obsFingerprint(raw,s.scope.salt);CGNativeObservation.add(s,{kind:'download',id:item.id,fp,at:started,state:['in_progress','interrupted','complete'].includes(item.state)?item.state:'unknown'});await obsSet(s);}).catch(()=>{});}
function observeNetwork(d){const received=Date.now();void obsSerial(async()=>{const s=await obsGet();if(!s||received>s.until||d.tabId!==s.scope.tabId||d.frameId!==0||d.method!=='GET'||d.initiator!=='https://chatgpt.com')return;const raw=obsCandidate(d.url);if(!raw)return;const at=Number.isFinite(d.timeStamp)?d.timeStamp:received;const fp=await obsFingerprint(raw,s.scope.salt);CGNativeObservation.add(s,{kind:'network',id:d.requestId,fp,at,type:d.type==='xmlhttprequest'?'xmlhttprequest':'other',document:s.scope.docId&&d.documentId?(s.scope.docId===d.documentId?'yes':'no'):'unknown'});await obsSet(s);}).catch(()=>{});}
function ensureDownloadListener(){const ev=chrome.downloads?.onCreated;if(!ev)return false;if(!ev.hasListener(observeCreated))ev.addListener(observeCreated);return ev.hasListener(observeCreated);}
try{ensureDownloadListener();}catch{}
chrome.permissions.onAdded.addListener(p=>{if(p.permissions?.includes('downloads'))try{ensureDownloadListener();}catch{}});
chrome.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes('downloads'))void obsSerial(()=>chrome.storage.session.remove(OBS));});
chrome.webRequest.onBeforeRequest.addListener(observeNetwork,{urls:['https://chatgpt.com/backend-api/estuary/content*'],types:['xmlhttprequest','other']});
async function startObservation(){if(!await chrome.permissions.contains({permissions:['downloads']})||!ensureDownloadListener())return {ok:false,text:'下载事件权限未就绪。'};
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(tab?.id)||!tab.url?.startsWith('https://chatgpt.com/'))return {ok:false,text:'请在 ChatGPT 页面开始实验。'};
 const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:()=>true});const docId=r[0]?.documentId;if(!docId)return {ok:false,text:'无法确认当前文档身份。'};
 const old=(await chrome.storage.session.get('arm')).arm;if(old&&Date.now()<=old.until)return {ok:false,text:'普通下载授权可能仍在有效期；请关闭面板并等待授权过期后再试。'};
 const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
 await obsSet(CGNativeObservation.begin(Date.now(),{tabId:tab.id,docId,salt}));return {ok:true,text:'只读观察已开始：关闭弹窗，60秒内点击一次附件，等待约10秒，再打开扩展查看结果。'};
}
async function observationResult(){const s=await obsGet();return {ok:true,summary:CGNativeObservation.summary(s,Date.now())};}
