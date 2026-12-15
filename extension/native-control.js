/* User-confirmed short pause/resume experiment; no cancellation or second download. */
'use strict';
const CTRL='native-control-v1',PREVIEW='native-control-preview-v1';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function ctrlGet(){return (await chrome.storage.session.get(CTRL))[CTRL];}
async function ctrlSet(j){await chrome.storage.session.set({[CTRL]:j});}
async function ctrlPending(){return (await ctrlGet())?.pending===true;}
function safeDanger(item){return item.danger==='safe';}
async function ctrlSnapshot(identity,salt){
 const items=await chrome.downloads.search({id:identity.id});if(items.length!==1)return null;
 const i=items[0],raw=safeCandidate(i.finalUrl);
 return {id:i.id,at:Date.parse(i.startTime),fp:raw?await obsFingerprint(raw,salt):null,state:i.state,paused:i.paused,canResume:i.canResume,bytes:i.bytesReceived,safe:safeDanger(i)&&!i.incognito&&!i.byExtensionId,label:typeof i.filename==='string'?i.filename.split(/[\\/]/).pop().slice(0,180):'',total:Number.isFinite(i.totalBytes)?i.totalBytes:null};
}
async function ctrlScope(s){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(tab?.id!==s.scope.tabId)return false;try{const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:()=>true});return r[0]?.documentId===s.scope.docId;}catch{return false;}}
async function ctrlCandidate(){
 const s=await obsGet();if(!s||Date.now()>s.until||observerErrors!==0||!await ctrlScope(s)||!await chrome.permissions.contains({permissions:['downloads']})||!ensureDownloadListener())return null;
 const upper=Math.min(Date.now(),s.until);
 const items=await chrome.downloads.search({startedAfter:new Date(s.start).toISOString(),startedBefore:new Date(upper).toISOString(),limit:20});
 const shadow=CGNativeObservation.begin(s.start,s.scope);shadow.network=s.network.slice();shadow.overflow=items.length>=20||s.overflow;
 for(const i of items)await recordCreated(shadow,i,upper);
 const identity=CGNativeControl.select(s,shadow,Date.now());if(!identity)return null;
 const item=await ctrlSnapshot(identity,s.scope.salt);if(!CGNativeControl.ready(item,identity))return null;
 return {identity,salt:s.scope.salt,item,until:s.until};
}
async function prepareControl(){
 if(await ctrlPending())return {ok:false,text:'存在尚未确认恢复的任务，请先检查恢复状态。'};
 await chrome.storage.session.remove(PREVIEW);
 const c=await ctrlCandidate();if(!c)return {ok:false,text:'未取得唯一、在运行且安全的候选任务；本次不执行控制。'};
 const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
 await chrome.storage.session.set({[PREVIEW]:{token,identity:c.identity,salt:c.salt,expires:Math.min(c.until,Date.now()+15000)}});
 return {ok:true,preview:{token,label:c.item.label,total:c.item.total,bytes:c.item.bytes}};
}
async function recoverControl(j){
 let item;try{item=await ctrlSnapshot(j.identity,j.salt);}catch{return 'manual';}
 let decision=CGNativeControl.recovery(item,j.identity);
 if(decision==='resume'){
  try{await chrome.downloads.resume(j.identity.id);item=await ctrlSnapshot(j.identity,j.salt);decision=CGNativeControl.recovery(item,j.identity);}catch{return 'manual';}
 }
 return decision==='running'||decision==='complete'?decision:'manual';
}
function report(j){return {ok:!j.pending,text:'诊断 control · pause='+j.pause+' · pausedDelta='+ (j.pausedDelta??'unknown')+' · recovery='+j.recovery+' · resumeDelta='+(j.resumeDelta??'unknown')+' · pending='+j.pending};}
async function runControl(token){
 if(await ctrlPending())return {ok:false,text:'请先处理上次未确认的恢复。'};
 const p=(await chrome.storage.session.get(PREVIEW))[PREVIEW];await chrome.storage.session.remove(PREVIEW);
 if(!p||typeof token!=='string'||token!==p.token||Date.now()>p.expires)return {ok:false,text:'确认已过期；请重新核对候选任务。'};
 const c=await ctrlCandidate();if(!c||c.salt!==p.salt||!CGNativeControl.same(c.item,p.identity)||Date.now()>p.expires)return {ok:false,text:'任务或证据已变化；未执行暂停。'};
 const j={identity:p.identity,salt:p.salt,pending:true,pause:'unknown',pausedDelta:null,recovery:'unknown',resumeDelta:null};
 // Write recovery journal BEFORE issuing pause. Remains in session if worker is interrupted.
 await ctrlSet(j);
 let before=null;
 try{before=await ctrlSnapshot(j.identity,j.salt);}catch{}
 if(!CGNativeControl.ready(before,j.identity)||Date.now()>p.expires){j.pending=false;j.pause='not-issued';j.recovery='not-needed';await ctrlSet(j);return report(j);}
 let pauseAcknowledged=false;
 try{
  await chrome.downloads.pause(j.identity.id);pauseAcknowledged=true;
  const a=await ctrlSnapshot(j.identity,j.salt);
  if(CGNativeControl.same(a,j.identity)&&a.state==='in_progress'&&a.paused===true){
   j.pause='confirmed';await ctrlSet(j);await sleep(2500);
   const b=await ctrlSnapshot(j.identity,j.salt);
   if(CGNativeControl.same(b,j.identity)&&b.state==='in_progress'&&b.paused===true)j.pausedDelta=CGNativeControl.sample(a.bytes,b.bytes);
  }else j.pause='unconfirmed';
 }catch{j.pause='error';}
 finally{
  j.recovery=pauseAcknowledged?await recoverControl(j):'manual';
  j.pending=!['running','complete'].includes(j.recovery);
  await ctrlSet(j);
 }
 if(!j.pending&&j.recovery==='running'){
  try{const a=await ctrlSnapshot(j.identity,j.salt);await sleep(1500);const b=await ctrlSnapshot(j.identity,j.salt);if(CGNativeControl.same(a,j.identity)&&CGNativeControl.same(b,j.identity)&&a.paused===false&&b.paused===false)j.resumeDelta=CGNativeControl.sample(a.bytes,b.bytes);}catch{}
  await ctrlSet(j);
 }
 return report(j);
}
async function controlStatus(){const j=await ctrlGet();return j?report(j):{ok:true,text:'尚无暂停实验结果。'};}
async function retryRecovery(){const j=await ctrlGet();if(!j?.pending)return controlStatus();j.recovery=await recoverControl(j);j.pending=!['running','complete'].includes(j.recovery);await ctrlSet(j);return report(j);}
