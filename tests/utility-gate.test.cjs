'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{estimate,evaluate,describe}=require('../research/utility-gate.cjs');
function fixture(){return {stage:'before-start',userOptIn:true,noConcurrentNative:true,authorized:true,policyAllows:true,integrityGate:true,failureGate:true,serverDenied:false,evidence:{kind:'independently-validated-bounds',scopeMatched:true,fresh:true},bytes:10000000,baseline:{rate:{lo:900000,hi:1100000},overhead:{lo:0,hi:100},requests:1},alternative:{rate:{lo:1900000,hi:2100000},overhead:{lo:100,hi:300},requests:4},requestBudget:4,minimumSavingMs:1000,minimumSavingFraction:0.15};}
test('same single rate is compatible with different alternative outcomes',()=>{const x=fixture(),y=fixture();y.alternative.rate={lo:900000,hi:1100000};a.equal(evaluate(x).choice,'alternative-candidate-only');a.equal(evaluate(y).choice,'native-first');});
test('unknown marginal rate is not inferred from baseline',()=>{const x=fixture();x.alternative.rate=null;a.equal(evaluate(x).reason,'invalid-bounds');});
test('one sample or historical CSV cannot authorize alternative',()=>{for(const kind of ['single-sample','historical-pairs']){const x=fixture();x.evidence.kind=kind;a.equal(evaluate(x).reason,'insufficient-evidence');}});
test('matched scope and freshness required',()=>{for(const key of ['scopeMatched','fresh']){const x=fixture();x.evidence[key]=false;a.equal(evaluate(x).reason,'insufficient-evidence');}});
test('positive gain after conservative bounds and costs',()=>{const r=evaluate(fixture());a.equal(r.choice,'alternative-candidate-only');a(r.worstSavingMs>1000);a(r.worstSavingFraction>0.15);});
test('extra costs remove gain',()=>{const x=fixture();x.alternative.overhead.hi=7000;a.equal(evaluate(x).reason,'benefit-not-established');});
test('small file cannot amortize overhead',()=>{const x=fixture();x.bytes=10000;a.equal(evaluate(x).reason,'benefit-not-established');});
test('no midstream cancellation or restart',()=>{const x=fixture();x.stage='in-progress';a.equal(evaluate(x).reason,'no-midstream-switch');});
test('explicit choice and all safety flags required',()=>{for(const key of ['userOptIn','noConcurrentNative','authorized','policyAllows','integrityGate','failureGate']){const x=fixture();x[key]=false;a.equal(evaluate(x).choice,'native-first');}});
test('denial never authorizes alternative',()=>{const x=fixture();x.serverDenied=true;a.equal(evaluate(x).reason,'server-denial-no-retry');});
test('request count budget enforced',()=>{const x=fixture();x.requestBudget=3;a.equal(evaluate(x).reason,'request-budget');});
test('malformed rates and costs fail closed',()=>{for(const r of [{lo:0,hi:1},{lo:2,hi:1},{lo:1,hi:Infinity}])a.equal(estimate(10,r,{lo:0,hi:1}),null);a.equal(estimate(10,{lo:1,hi:2},{lo:-1,hi:0}),null);});
test('no zero-margin authorization',()=>{const x=fixture();x.alternative=x.baseline;x.minimumSavingMs=0;x.minimumSavingFraction=0;a.equal(evaluate(x).choice,'native-first');});
test('paired data summary uses paired differences rather than marginal medians',()=>{const r=describe([{single:10,adaptive:9},{single:100,adaptive:80},{single:20,adaptive:22}]);a.equal(r.n,3);a.equal(r.wins,2);a.equal(r.minimumSavingMs,-2);a.equal(r.medianSavingMs,1);a.equal(r.maximumSavingMs,20);});
