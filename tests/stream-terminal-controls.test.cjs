'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const {download}=require('../research/engine-terminal-evidence.js');
const sink=()=>({async write(){},async close(){},async abort(){}});
async function fault(stream){try{await download({url:'https://example.invalid/test',sink:sink(),fetcher:async()=>new Response(stream,{status:429})});}catch(e){a.equal(e.status,429);return e.receipt;}throw Error('expected failure');}
test('native errored stream: same stored error, gate still closed',async()=>{const err=new Error('fixture error');const stream=new ReadableStream({start(c){c.error(err);}});const r=await fault(stream);a.equal(r.streamEvidence.errored,1);a.equal(r.streamEvidence.cancelRejectedSameError,1);a.equal(r.cleanupUnknown,1);a.equal(r.applicationQuiescent,false);});
test('native cancellation hook rejects: closed promise alone is insufficient',async()=>{const stream=new ReadableStream({cancel(){throw Error('source cleanup failed');}});const r=await fault(stream);a.equal(r.streamEvidence.closed,1);a.equal(r.streamEvidence.cancelRejectedUnclassified,1);a.equal(r.streamEvidence.cancelRejectedSameError,0);a.equal(r.applicationQuiescent,false);});
test('native cancellation succeeds: acknowledgement distinct from error',async()=>{let cancels=0;const stream=new ReadableStream({cancel(){cancels++;}});const r=await fault(stream);a.equal(cancels,1);a.equal(r.streamEvidence.cancelAcknowledged,1);a.equal(r.cleanupUnknown,0);a.equal(r.serverDenied,429);});
