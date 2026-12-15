'use strict';
// Offline receipt grading. No networking, no browser control, no automatic authorization.
const okNum=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const hash=x=>typeof x==='string'&&/^[a-fA-F0-9]{64}$/.test(x);
function assess(pair){
 const deny=reason=>({status:'blocked',reason});
 if(!pair||pair.explicitAuthorization!==true||pair.policyAllows!==true)return deny('authorization-or-policy');
 if(pair.serverDenied===true||pair.native?.denied===true||pair.adaptive?.denied===true)return deny('denial-stop-no-retry');
 const a=pair.native,b=pair.adaptive;
 if(!a||!b||pair.sequentialConfirmed!==true||pair.sameAttachmentConfirmed!==true||pair.distinctDestinations!==true||pair.noOtherDownloads!==true)return deny('unmatched-or-overlap');
 if(a.attempts!==1||b.attempts!==1)return deny('repeat-or-missing-attempt');
 if(a.complete!==true||b.complete!==true)return deny('delivery-failed');
 if(!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes!==b.bytes||!hash(a.sha256)||!hash(b.sha256)||a.sha256.toLowerCase()!==b.sha256.toLowerCase())return deny('integrity-not-established');
 if(!okNum(a.totalMs)||a.totalMs===0||!okNum(b.totalMs)||b.totalMs===0||!okNum(a.uncertaintyMs)||!okNum(b.uncertaintyMs)||a.uncertaintyMs>=a.totalMs||b.uncertaintyMs>=b.totalMs)return deny('timing-missing');
 const saving=a.totalMs-b.totalMs,lower=saving-a.uncertaintyMs-b.uncertaintyMs;
 const details={savingMs:saving,lowerSavingMs:lower,observedSavingFraction:saving/a.totalMs};
 if(pair.route!=='direct-before-native'||pair.preflightProved!==true||pair.setupIncluded!==true)return {status:'conditional-comparison-only',reason:'capture-or-setup-cost-not-comparable',...details};
 return {status:'single-pair-observation',reason:lower>0?'positive-within-timing-bounds':'no-robust-positive-saving',...details};
}
module.exports={assess};
