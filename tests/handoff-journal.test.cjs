'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{coordinator,record,decode}=require('../research/handoff-journal.cjs'),{make}=require('../research/handoff-model.cjs');
const A='a'.repeat(32),B='b'.repeat(32),T='c'.repeat(32),id={id:7,start:1000,fp:'d'.repeat(64)};
const native=paused=>({...id,safe:true,state:'in_progress',paused,canResume:true});
const prep={type:'PREPARE',userConfirmed:true,uniqueEvidence:true,destinationAuthorized:true,destinationDistinct:true,destinationNew:true,native:native(false)};
const pause={type:'PLAN_PAUSE',native:native(false),fresh:true,userConfirmed:true};
const ack={type:'PAUSE_RESULT',ack:true,native:native(true)};
function fixture(){
 let r=null,tail=Promise.resolve(),fail='';const clone=x=>JSON.parse(JSON.stringify(x));
 const journal={read:async()=>clone(r),cas:async(expected,next)=>{if(fail==='before'){fail='';throw Error('write failed');}if(JSON.stringify(r)!==JSON.stringify(expected))return false;r=clone(next);if(fail==='after'){fail='';throw Error('ack lost');}return true;}};
 const locks={request:(n,o,fn)=>{const p=tail.then(fn,fn);tail=p.catch(()=>{});return p;}};
 const c=owner=>coordinator({journal,locks,owner});
 return {journal,c,fail:x=>{fail=x;}};
}
const ev=(s,e)=>({...e,tx:s.tx,rev:s.rev});
async function prepared(f){const c=f.c(A),s=await c.begin(T,id);return {c,s:(await c.advance(ev(s,prep))).state};}
const rejects=async fn=>{let failed=false;try{await fn();}catch{failed=true;}a(failed);};
test('intent persisted before dispatch and acknowledgement committed',async()=>{const f=fixture(),{c,s}=await prepared(f);let calls=0;const r=await c.advance(ev(s,pause),async cmd=>{calls++;a.equal(cmd,'PAUSE');a.equal((await f.journal.read()).state.phase,'PAUSE_INTENT');return ack;});a.equal(calls,1);a.equal(r.state.phase,'PAUSED');});
test('failed intent write never dispatches',async()=>{const f=fixture(),{c,s}=await prepared(f);f.fail('before');let calls=0;await rejects(()=>c.advance(ev(s,pause),async()=>{calls++;return ack;}));a.equal(calls,0);a.equal((await f.journal.read()).state.phase,'PREPARED');});
test('lost write acknowledgement never dispatches and recovery never replays',async()=>{const f=fixture(),{c,s}=await prepared(f);f.fail('after');let calls=0;await rejects(()=>c.advance(ev(s,pause),async()=>{calls++;return ack;}));a.equal(calls,0);a.equal((await f.c(B).recover()).phase,'MANUAL');});
test('effect throws after intent, no replay or new transaction',async()=>{const f=fixture(),{c,s}=await prepared(f);let calls=0;await rejects(()=>c.advance(ev(s,pause),async()=>{calls++;throw Error('lost reply');}));a.equal((await f.c(B).recover()).phase,'MANUAL');await rejects(()=>f.c(B).begin('e'.repeat(32),id));a.equal(calls,1);});
test('result journal write failure leaves intent and never retries',async()=>{const f=fixture(),{c,s}=await prepared(f);let calls=0;await rejects(()=>c.advance(ev(s,pause),async()=>{calls++;f.fail('before');return ack;}));a.equal((await f.journal.read()).state.phase,'PAUSE_INTENT');a.equal((await f.c(B).recover()).phase,'MANUAL');a.equal(calls,1);});
test('result write acknowledgement lost is not replayed',async()=>{const f=fixture(),{c,s}=await prepared(f);await rejects(()=>c.advance(ev(s,pause),async()=>{f.fail('after');return ack;}));a.equal((await f.journal.read()).state.phase,'PAUSED');a.equal((await f.c(B).recover()).phase,'MANUAL');});
test('duplicate request under shared lock dispatches only once',async()=>{const f=fixture(),{c,s}=await prepared(f);let calls=0;const go=()=>c.advance(ev(s,pause),async()=>{calls++;return ack;});const r=await Promise.all([go(),go()]);a.equal(calls,1);a.equal(r.filter(x=>x.accepted).length,1);});
test('foreign owner cannot issue control',async()=>{const f=fixture(),{s}=await prepared(f);await rejects(()=>f.c(B).advance(ev(s,pause),async()=>{throw Error('unexpected dispatch');}));a.equal((await f.journal.read()).state.phase,'PREPARED');});
test('recovery waits behind held effect lock, not a timeout takeover',async()=>{const f=fixture(),{c,s}=await prepared(f);let release,entered;const gate=new Promise(r=>{release=r;}),start=new Promise(r=>{entered=r;});let recovered=false;const p=c.advance(ev(s,pause),async()=>{entered();await gate;return ack;});await start;const q=f.c(B).recover().then(x=>{recovered=true;return x;});await Promise.resolve();await Promise.resolve();a.equal(recovered,false);release();await p;a.equal((await q).phase,'MANUAL');});
test('invalid result event never advances intent',async()=>{const f=fixture(),{c,s}=await prepared(f);await rejects(()=>c.advance(ev(s,pause),async()=>({type:'RESTART'})));a.equal((await f.journal.read()).state.phase,'PAUSE_INTENT');});
test('pre-effect recovery abandons without dispatch',async()=>{const f=fixture();await prepared(f);a.equal((await f.c(B).recover()).phase,'ABANDONED');});
test('only completed/abandoned transaction permits replacement',async()=>{const f=fixture(),{c,s}=await prepared(f);await rejects(()=>f.c(B).begin('e'.repeat(32),id));await c.advance(ev(s,{type:'CANCEL'}));a.equal((await f.c(B).begin('e'.repeat(32),id)).phase,'NEW');});
test('canonical journal never stores raw event fields, rejects extra stored data',()=>{const r=record(A,{...make(T,id),url:'secret',identity:{...id,path:'secret'}});a(!JSON.stringify(r).includes('secret'));let rejected=false;try{decode({...r,secret:'x'});}catch{rejected=true;}a(rejected);});
test('unknown schema and invalid owner rejected',()=>{const r=record(A,make(T,id));for(const x of [{...r,schema:2},{...r,owner:'wrong'}]){let rejected=false;try{decode(x);}catch{rejected=true;}a(rejected);}});
