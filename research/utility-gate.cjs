'use strict';
// Offline research. No network, download control, persistence, or runtime authorization.
// All bounds are assumptions supplied by a trusted future evidence process, not inferred from one speed sample.
function finite(x){return typeof x==='number'&&Number.isFinite(x);}
function interval(x){return !!x&&finite(x.lo)&&finite(x.hi)&&x.lo>=0&&x.hi>=x.lo;}
function positive(x){return interval(x)&&x.lo>0;}
function validCount(x){return Number.isSafeInteger(x)&&x>=1;}
function estimate(bytes,rate,overhead){
 if(!Number.isSafeInteger(bytes)||bytes<=0||!positive(rate)||!interval(overhead))return null;
 const lo=1000*bytes/rate.hi+overhead.lo,hi=1000*bytes/rate.lo+overhead.hi;
 return finite(lo)&&finite(hi)?{lo,hi}:null;
}
function evaluate(x){
 const stay=(reason,extra={})=>({choice:'native-first',reason,...extra});
 if(!x||x.stage!=='before-start')return stay('no-midstream-switch');
 if(x.userOptIn!==true)return stay('no-explicit-choice');
 if(x.noConcurrentNative!==true||x.authorized!==true||x.policyAllows!==true||x.integrityGate!==true||x.failureGate!==true)return stay('safety-gate');
 if(x.serverDenied===true)return stay('server-denial-no-retry');
 if(x.evidence?.kind!=='independently-validated-bounds'||x.evidence.scopeMatched!==true||x.evidence.fresh!==true)return stay('insufficient-evidence');
 if(!validCount(x.baseline?.requests)||!validCount(x.alternative?.requests)||!validCount(x.requestBudget)||x.alternative.requests>x.requestBudget)return stay('request-budget');
 if(!finite(x.minimumSavingMs)||x.minimumSavingMs<0||!finite(x.minimumSavingFraction)||x.minimumSavingFraction<0||x.minimumSavingFraction>=1)return stay('invalid-margin');
 const baseline=estimate(x.bytes,x.baseline.rate,x.baseline.overhead),alternative=estimate(x.bytes,x.alternative.rate,x.alternative.overhead);
 if(!baseline||!alternative)return stay('invalid-bounds');
 const worstSavingMs=baseline.lo-alternative.hi;
 const worstSavingFraction=worstSavingMs/baseline.lo;
 const detail={baseline,alternative,worstSavingMs,worstSavingFraction};
 if(!(worstSavingMs>0&&worstSavingMs>=x.minimumSavingMs&&worstSavingFraction>=x.minimumSavingFraction))return stay('benefit-not-established',detail);
 return {choice:'alternative-candidate-only',reason:'conditional-positive-margin',...detail};
}
// Descriptive historical data, not predictive bounds, no authorizations.
function median(values){const a=values.slice().sort((x,y)=>x-y);return a.length%2?a[a.length>>1]:(a[a.length/2-1]+a[a.length/2])/2;}
function describe(rows){
 if(!Array.isArray(rows)||!rows.length||rows.some(r=>!finite(r.single)||!finite(r.adaptive)||r.single<=0||r.adaptive<=0))throw Error('invalid paired timings');
 const savings=rows.map(r=>r.single-r.adaptive);
 return {n:rows.length,wins:savings.filter(v=>v>0).length,minimumSavingMs:Math.min(...savings),medianSavingMs:median(savings),medianSavingFraction:median(rows.map(r=>(r.single-r.adaptive)/r.single)),maximumSavingMs:Math.max(...savings)};
}
module.exports={estimate,evaluate,describe};
