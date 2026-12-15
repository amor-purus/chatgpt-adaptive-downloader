'use strict';
// RESEARCH ONLY. Pure transition function. No browser or filesystem side effects.
// An INTENT is not proof an effect was issued or completed.
const TERMINAL=new Set(['ABANDONED','DELIVERED','NATIVE_RUNNING','NATIVE_COMPLETE']);
const BLOCKED_HTTP=new Set([401,403,429,503]);
function same(a,b){return !!a&&!!b&&a.id===b.id&&a.start===b.start&&a.fp===b.fp;}
function identityOK(x){return !!x&&Number.isSafeInteger(x.id)&&x.id>=0&&Number.isFinite(x.start)&&typeof x.fp==='string'&&/^[a-f0-9]{64}$/.test(x.fp);}
function make(tx,identity){
 if(typeof tx!=='string'||!tx||!identityOK(identity))throw Error('invalid identity');
 return {tx,rev:0,phase:'NEW',identity:{id:identity.id,start:identity.start,fp:identity.fp},reason:null,blocked:false,verified:false};
}
function live(s,e,paused){return same(s.identity,e.native)&&e.native.safe===true&&e.native.state==='in_progress'&&e.native.paused===paused;}
function verified(e){return e.sinkClosed===true&&e.quiescent===true&&e.reopened===true&&e.destinationBound===true&&Number.isSafeInteger(e.expectedBytes)&&e.expectedBytes>=0&&e.actualBytes===e.expectedBytes&&e.representationBound===true&&e.integrityEvidence===true;}
function clean(e){return e.quiescent===true&&(e.sink==='aborted-confirmed'||e.sink==='never-opened');}
function step(s,e){
 if(!s||!e||e.tx!==s.tx||e.rev!==s.rev||TERMINAL.has(s.phase)||s.phase==='MANUAL'||s.phase==='RATE_LIMITED')return {accepted:false,state:s,command:null};
 const next=(phase,patch={},command=null)=>({accepted:true,state:{...s,...patch,phase,rev:s.rev+1},command});
 const manual=reason=>next('MANUAL',{reason});
 const reject=()=>({accepted:false,state:s,command:null});
 // Recovery never replays an external action. Durable intent may precede OR follow actual effect.
 if(e.type==='RESTART'){
  if(['NEW','PREPARED'].includes(s.phase))return next('ABANDONED',{reason:'no-control-issued'});
  return manual('restart-reconcile-no-replay');
 }
 switch(s.phase){
 case 'NEW':
  if(e.type==='CANCEL')return next('ABANDONED');
  if(e.type==='PREPARE'&&e.userConfirmed===true&&e.uniqueEvidence===true&&e.destinationAuthorized===true&&e.destinationDistinct===true&&e.destinationNew===true&&live(s,e,false))return next('PREPARED');
  return reject();
 case 'PREPARED':
  if(e.type==='CANCEL')return next('ABANDONED');
  if(e.type==='PLAN_PAUSE'&&live(s,e,false)&&e.fresh===true&&e.userConfirmed===true)return next('PAUSE_INTENT',{},'PAUSE');
  return reject();
 case 'PAUSE_INTENT':
  if(e.type==='PAUSE_RESULT'&&e.ack===true&&live(s,e,true)&&e.native.canResume===true)return next('PAUSED');
  if(e.type==='PAUSE_RESULT'||e.type==='FAULT'||e.type==='CANCEL')return manual('pause-outcome-uncertain');
  return reject();
 case 'PAUSED':
  if(e.type==='PLAN_TRANSFER'&&live(s,e,true)&&e.native.canResume===true&&e.destinationStillSafe===true&&e.fresh===true)return next('TRANSFER_INTENT',{},'TRANSFER');
  if(e.type==='CANCEL'||e.type==='FAULT')return BLOCKED_HTTP.has(e.status)?next('RATE_LIMITED',{blocked:true,reason:'server-denial'}):next('ROLLBACK_READY',{reason:'before-transfer'});
  return reject();
 case 'TRANSFER_INTENT':
  if(e.type==='TRANSFER_RESULT'&&verified(e))return next('VERIFIED',{verified:true});
  if(['TRANSFER_RESULT','FAULT','CANCEL','PAGE_GONE'].includes(e.type))return next('STOP_REQUIRED',{blocked:BLOCKED_HTTP.has(e.status),reason:'transfer-outcome-not-verified'});
  return reject();
 case 'STOP_REQUIRED':
  if(e.type==='FAULT'&&BLOCKED_HTTP.has(e.status))return next('STOP_REQUIRED',{blocked:true,reason:'server-denial'});
  if(e.type==='CLEANUP_RESULT'&&clean(e))return s.blocked||BLOCKED_HTTP.has(e.status)?next('RATE_LIMITED',{blocked:true,reason:'no-automatic-retry'}):next('ROLLBACK_READY');
  if(e.type==='CLEANUP_RESULT')return manual('cleanup-not-confirmed');
  return reject();
 case 'ROLLBACK_READY':
  if(e.type==='NATIVE_READBACK'&&same(s.identity,e.native)&&e.native.state==='complete'&&e.native.safe===true)return next('NATIVE_COMPLETE');
  if(e.type==='NATIVE_READBACK'&&live(s,e,false))return next('NATIVE_RUNNING');
  if(e.type==='PLAN_RESUME'&&live(s,e,true)&&e.native.canResume===true&&e.fresh===true&&!s.blocked)return next('RESUME_INTENT',{},'RESUME');
  if(e.type==='FAULT'&&BLOCKED_HTTP.has(e.status))return next('RATE_LIMITED',{blocked:true,reason:'server-denial'});
  if(e.type==='NATIVE_READBACK'||e.type==='PLAN_RESUME')return manual('native-not-safe-to-resume');
  return reject();
 case 'RESUME_INTENT':
  if(e.type==='RESUME_RESULT'&&e.ack===true&&same(s.identity,e.native)&&e.native.safe===true){
   if(e.native.state==='complete')return next('NATIVE_COMPLETE');
   if(live(s,e,false))return next('NATIVE_RUNNING');
  }
  if(e.type==='RESUME_RESULT'||e.type==='FAULT')return manual('resume-not-confirmed');
  return reject();
 case 'VERIFIED':
  if(e.type==='PLAN_CANCEL'&&s.verified&&e.userConfirmed===true&&e.destinationReverified===true&&e.fresh===true&&live(s,e,true))return next('CANCEL_INTENT',{},'CANCEL_NATIVE');
  if(e.type==='NATIVE_READBACK'&&same(s.identity,e.native)&&e.native.state==='complete'&&e.native.safe===true)return next('DELIVERED',{reason:'native-also-complete'});
  if(e.type==='FAULT'||e.type==='CANCEL')return manual('keep-both-no-destructive-action');
  return reject();
 case 'CANCEL_INTENT':
  if(e.type==='CANCEL_RESULT'&&e.ack===true&&same(s.identity,e.native)&&e.native.state==='interrupted'&&e.native.cancelConfirmed===true&&e.destinationReverified===true)return next('DELIVERED');
  if(e.type==='CANCEL_RESULT'||e.type==='FAULT')return manual('cancel-outcome-uncertain');
  return reject();
 default:return reject();
 }
}
module.exports={make,step};
