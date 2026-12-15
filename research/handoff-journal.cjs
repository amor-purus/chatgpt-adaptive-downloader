'use strict';
// Research only. One transaction slot; no external control API access.
const {make,step}=require('./handoff-model.cjs');
const phases=new Set(['NEW','PREPARED','PAUSE_INTENT','PAUSED','TRANSFER_INTENT','STOP_REQUIRED','ROLLBACK_READY','RESUME_INTENT','VERIFIED','CANCEL_INTENT','MANUAL','RATE_LIMITED','ABANDONED','DELIVERED','NATIVE_RUNNING','NATIVE_COMPLETE']);
const reasons=new Set([null,'no-control-issued','restart-reconcile-no-replay','pause-outcome-uncertain','server-denial','before-transfer','transfer-outcome-not-verified','no-automatic-retry','cleanup-not-confirmed','native-not-safe-to-resume','resume-not-confirmed','native-also-complete','keep-both-no-destructive-action','cancel-outcome-uncertain']);
const closed=new Set(['ABANDONED','DELIVERED','NATIVE_RUNNING','NATIVE_COMPLETE']);
const token=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
function canonical(s){
 if(!s||!token(s.tx)||!Number.isSafeInteger(s.rev)||s.rev<0||!phases.has(s.phase)||!reasons.has(s.reason)||typeof s.blocked!=='boolean'||typeof s.verified!=='boolean')throw Error('invalid journal state');
 const x=make(s.tx,s.identity);
 return {...x,rev:s.rev,phase:s.phase,reason:s.reason,blocked:s.blocked,verified:s.verified};
}
function record(owner,state){
 if(!token(owner))throw Error('invalid owner');
 return {schema:1,owner,state:canonical(state)};
}
function decode(r){if(!r||r.schema!==1)throw Error('unknown journal schema');const c=record(r.owner,r.state);if(JSON.stringify(c)!==JSON.stringify(r))throw Error('noncanonical journal');return c;}
function equal(a,b){return JSON.stringify(a)===JSON.stringify(b);}
async function openJournal(indexedDB,name='cgad-handoff-research-v1'){
 const db=await new Promise((resolve,reject)=>{const q=indexedDB.open(name,1);q.onupgradeneeded=()=>q.result.createObjectStore('journal');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(Error('journal open failed'));q.onblocked=()=>reject(Error('journal upgrade blocked'));});
 db.onversionchange=()=>db.close();
 function operate(mode,transform){
  return new Promise((resolve,reject)=>{
   let t;try{t=db.transaction('journal',mode,mode==='readwrite'?{durability:'strict'}:undefined);}catch(e){reject(e);return;}
   let result,failed=false;
   const fail=()=>{failed=true;try{t.abort();}catch{};};
   t.onabort=()=>reject(Error('journal transaction aborted'));
   t.onerror=()=>{failed=true;};
   t.oncomplete=()=>failed?reject(Error('journal transaction failed')):resolve(result);
   const store=t.objectStore('journal'),q=store.get('active');
   q.onsuccess=()=>{try{
    const current=q.result===undefined?null:decode(q.result);
    const op=transform(current);result=op.result;
    if(op.write){if(mode!=='readwrite')throw Error('readonly');store.put(decode(op.write),'active');}
   }catch{fail();}};
  });
 }
 return {
  read:()=>operate('readonly',r=>({result:r})),
  cas:(expected,next)=>operate('readwrite',r=>equal(r,expected)?{write:next,result:true}:{result:false}),
  close:()=>db.close()
 };
}
// The supplied lock must be exclusive, non-stealable, and shared by every participant.
// No effect callback is accepted from a page message. Only a trusted adapter may supply it.
// Each command is dispatched at most once by THIS coordinator under its held lock.
function coordinator({journal,locks,owner,lockName='cgad-handoff-research-v1'}){
 if(!token(owner))throw Error('invalid owner');
 const locked=fn=>locks.request(lockName,{mode:'exclusive'},fn);
 const commit=async(before,after)=>{if(!await journal.cas(before,after))throw Error('journal conflict');};
 async function begin(tx,identity){return locked(async()=>{
  const old=await journal.read();if(old&&!closed.has(old.state.phase))throw Error('unresolved transaction');
  const next=record(owner,make(tx,identity));await commit(old,next);return next.state;
 });}
 async function recover(){return locked(async()=>{
  const old=await journal.read();if(!old)return null;
  if(closed.has(old.state.phase)||['MANUAL','RATE_LIMITED'].includes(old.state.phase))return old.state;
  const result=step(old.state,{type:'RESTART',tx:old.state.tx,rev:old.state.rev});
  if(!result.accepted||result.command)throw Error('unsafe recovery');
  const next=record(owner,result.state);await commit(old,next);return next.state;
 });}
 async function advance(event,dispatch){return locked(async()=>{
  const old=await journal.read();if(!old||old.owner!==owner)throw Error('owner mismatch');
  const r=step(old.state,event);if(!r.accepted)return {accepted:false,state:old.state};
  if(r.command&&typeof dispatch!=='function')throw Error('missing trusted dispatcher');
  const next=record(owner,r.state);await commit(old,next);
  if(!r.command)return {accepted:true,state:next.state};
  // No retry if callback throws or acknowledgement cannot be persisted.
  const ack=await dispatch(r.command,next.state);
  if(!ack||typeof ack!=='object')throw Error('missing acknowledgement');
  const allowed={PAUSE:'PAUSE_RESULT',TRANSFER:'TRANSFER_RESULT',RESUME:'RESUME_RESULT',CANCEL_NATIVE:'CANCEL_RESULT'};
  if(ack.type!==allowed[r.command]&&ack.type!=='FAULT')throw Error('wrong acknowledgement');
  const finish=step(next.state,{...ack,tx:next.state.tx,rev:next.state.rev});
  if(!finish.accepted||finish.command)throw Error('invalid acknowledgement');
  const final=record(owner,finish.state);await commit(next,final);
  return {accepted:true,state:final.state};
 });}
 return {begin,recover,advance};
}
module.exports={openJournal,coordinator,record,decode};
