'use strict';
// Research-only advisory classification. No URL, browser API, storage or network.
const stop=new Set([401,403,429,503]);
function decide(x){
 const r=(route,reason)=>({route,reason,dispatch:false});
 if(!x||x.identityConfirmed!==true||x.userOwnAttachment!==true)return r('manual-review','identity-or-authorization-unknown');
 if(x.serverDenied===true||stop.has(x.httpStatus))return r('stop','server-denial-no-automatic-retry');
 if(x.securityWarning===true||x.securityKnownSafe!==true)return r('stop','security-state-not-cleared');
 if(x.state==='complete')return r('verify-existing','no-second-download');
 if(x.state==='in_progress')return r('leave-native','preserve-progress-no-takeover');
 if(x.state!=='interrupted')return r('manual-review','unknown-state');
 if(x.failure==='disk'||x.failure==='permission')return r('fix-local-condition','network-strategy-not-causal');
 if(x.failure==='expired-link'||x.failure==='authorization')return r('official-interface-review','do-not-reuse-address');
 if(x.failure!=='transient-network')return r('manual-review','cause-not-established');
 if(x.canResume===true)return r('native-resume-option','preserve-native-progress');
 if(x.canResume!==false||x.noActiveTransfer!==true)return r('manual-review','resume-or-transfer-state-unknown');
 return r('official-interface-review','native-unresumable-no-proven-alternative');
}
// Idealized successful completion time only. No prediction of reliability or service authorization.
// Rates in bytes/s; setup and request overhead in seconds, no double counting.
// Restart may save time only when full alternative time plus overhead < remaining native time.
function compare({total,received,nativeRate,alternativeRate,nativeOverhead,alternativeOverhead}={}){
 const nums=[total,received,nativeRate,alternativeRate,nativeOverhead,alternativeOverhead];
 if(nums.some(n=>typeof n!=='number'||!Number.isFinite(n))||!Number.isSafeInteger(total)||!Number.isSafeInteger(received)||total<=0||received<0||received>total||nativeRate<=0||alternativeRate<=0||nativeOverhead<0||alternativeOverhead<0)return null;
 const nativeSeconds=(total-received)/nativeRate+nativeOverhead;
 const restartSeconds=total/alternativeRate+alternativeOverhead;
 if(!Number.isFinite(nativeSeconds)||!Number.isFinite(restartSeconds))return null;
 return {nativeSeconds,restartSeconds,savingSeconds:nativeSeconds-restartSeconds,discardedProgressBytes:received,conditionalOnly:true};
}
module.exports={decide,compare};
