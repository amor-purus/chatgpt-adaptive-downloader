'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{assess}=require('../research/benchmark-receipt.cjs');
function fixture(){const x={attempts:1,complete:true,bytes:100,sha256:'a'.repeat(64),totalMs:10000,uncertaintyMs:500};return {explicitAuthorization:true,policyAllows:true,sequentialConfirmed:true,sameAttachmentConfirmed:true,distinctDestinations:true,noOtherDownloads:true,route:'direct-before-native',preflightProved:true,setupIncluded:true,native:{...x},adaptive:{...x,totalMs:7000}};}
test('standalone pair remains descriptive, not an approval',()=>{const r=assess(fixture());a.equal(r.status,'single-pair-observation');a.equal(r.lowerSavingMs,2000);});
test('passive capture after baseline cannot prove standalone gain',()=>{const p=fixture();p.route='passive-after-native';a.equal(assess(p).status,'conditional-comparison-only');});
test('held route or unproven preflight is not standalone evidence',()=>{for(const p of [{route:'held'},{preflightProved:false},{setupIncluded:false}])a.equal(assess({...fixture(),...p}).status,'conditional-comparison-only');});
test('overlap or unmatched target blocks comparison',()=>{for(const k of ['sequentialConfirmed','sameAttachmentConfirmed','distinctDestinations','noOtherDownloads'])a.equal(assess({...fixture(),[k]:false}).status,'blocked');});
test('different bytes or hash blocks comparison',()=>{for(const p of [{bytes:99},{sha256:'b'.repeat(64)},{sha256:null}]){const x=fixture();Object.assign(x.adaptive,p);a.equal(assess(x).reason,'integrity-not-established');}});
test('denial blocks even if another receipt says complete',()=>{const x=fixture();x.adaptive.denied=true;a.equal(assess(x).reason,'denial-stop-no-retry');});
test('repeat or failed delivery not silently excluded',()=>{const x=fixture();x.adaptive.attempts=2;a.equal(assess(x).reason,'repeat-or-missing-attempt');x.adaptive.attempts=1;x.adaptive.complete=false;a.equal(assess(x).reason,'delivery-failed');});
test('timing uncertainty can erase observed gain',()=>{const x=fixture();x.adaptive.totalMs=9700;a.equal(assess(x).reason,'no-robust-positive-saving');});
test('invalid timing and missing authorization fail closed',()=>{const x=fixture();x.adaptive.totalMs=NaN;a.equal(assess(x).reason,'timing-missing');a.equal(assess({...fixture(),explicitAuthorization:false}).status,'blocked');});
