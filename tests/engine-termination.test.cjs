'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{download}=require('../research/engine-termination.js');
const defer=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject};};
const turns=async(n=50)=>{for(let i=0;i<n;i++)await Promise.resolve();};
const sink=(patch={})=>{const s={writes:0,closed:false,aborted:false,async write(b){s.writes+=b.length;},async close(){s.closed=true;},async abort(){s.aborted=true;}};return Object.assign(s,patch);};
function response(status,headers={},bytes=[],opts={}){
 let i=0;const r={async read(){if(opts.read)return opts.read();return i++?{done:true}:{done:false,value:Uint8Array.from(bytes)};},async cancel(){if(opts.cancel)return opts.cancel();}};
 return {status,headers:{get:k=>headers[k]??null},body:{getReader:()=>r,cancel:()=>r.cancel()}};
}
const range=(a,b,total=80,opts={})=>{const end=Math.min(b,total-1);return response(206,{'Content-Range':'bytes '+a+'-'+end+'/'+total,ETag:'"v"'},Array(end-a+1).fill(7),opts);};
const parse=o=>o.headers.Range.slice(6).split('-').map(Number);
const run=(s,fetcher,extra={})=>{let tick=0;return download({url:'https://chatgpt.com/backend-api/estuary/content',name:'a.bin',chunk:4,timeout:10000,now:()=>++tick,sink:s,fetcher,...extra});};
const failure=async p=>{try{await p;throw Error('expected failure');}catch(e){if(!e.receipt)throw e;return e;}};
test('single-stream success, no duplicated request, exact receipt',async()=>{const s=sink();let n=0;const r=await run(s,async()=>{n++;return response(200,{'Content-Length':'4'},[1,2,3,4]);});a.equal(n,1);a.equal(s.writes,4);a.equal(r.receipt.sink,'closed-confirmed');a.equal(r.receipt.applicationQuiescent,true);a.equal(r.receipt.started,r.receipt.settled);});
test('range success retains exact counts and order',async()=>{const s=sink(),ranges=[];const r=await run(s,async(_,o)=>{const [x,y]=parse(o);ranges.push([x,Math.min(y,79)]);return range(x,y);});a.equal(r.done,80);a.equal(r.network,80);a.equal(s.writes,80);ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)a.equal(ranges[i][0],ranges[i-1][1]+1);a.equal(r.receipt.applicationQuiescent,true);});
test('ordinary network failure confirms successful sink abort',async()=>{const s=sink();const e=await failure(run(s,async()=>{throw Error('network');}));a.equal(e.receipt.sink,'aborted-confirmed');a.equal(e.receipt.applicationQuiescent,true);a.equal(s.closed,false);});
test('sink abort rejection is not successful cleanup',async()=>{const s=sink({abort:async()=>{throw Error('disk');}});const e=await failure(run(s,async()=>{throw Error('network');}));a.equal(e.receipt.sink,'abort-outcome-unknown');});
test('response cancellation rejection blocks application quiescence',async()=>{const s=sink();const e=await failure(run(s,async()=>response(403,{},[],{cancel:async()=>{throw Error('cancel');}})));a.equal(e.status,403);a.equal(e.receipt.cleanupUnknown,1);a.equal(e.receipt.applicationQuiescent,false);});
test('ambiguous sink close remains unknown even if abort resolves',async()=>{const s=sink({close:async()=>{throw Error('lost close ack');}});const e=await failure(run(s,async()=>response(200,{'Content-Length':'1'},[1])));a.equal(e.receipt.sink,'close-outcome-unknown');a.equal(s.aborted,true);});
test('observer exception cannot turn committed file into false failure',async()=>{const s=sink();const r=await run(s,async()=>response(200,{'Content-Length':'1'},[1]),{report:()=>{throw Error('UI');}});a.equal(r.receipt.sink,'closed-confirmed');a(r.receipt.observerErrors>0);});
test('pre-aborted signal makes zero fetch calls and aborts sink',async()=>{const c=new AbortController();c.abort();let n=0;const s=sink(),e=await failure(run(s,async()=>{n++;throw Error('unexpected');},{signal:c.signal}));a.equal(n,0);a.equal(e.receipt.sink,'aborted-confirmed');});
test('invalid config also aborts owned sink',async()=>{const s=sink(),e=await failure(run(s,async()=>{throw Error('unexpected');},{chunk:0}));a.equal(e.receipt.started,0);a.equal(e.receipt.sink,'aborted-confirmed');});
test('failed write aborts file, never closes',async()=>{const s=sink({write:async()=>{throw Error('disk full');}});const e=await failure(run(s,async()=>response(200,{'Content-Length':'1'},[1])));a.equal(e.receipt.sink,'aborted-confirmed');a.equal(s.closed,false);});
test('parallel failure drains delayed sibling and preserves late 429',async()=>{
 const gate=defer(),entered=defer();const s=sink();let n=0,done=false,siblingSignal;
 const p=failure(run(s,async(_,o)=>{const [x,y]=parse(o);n++;if(n===3)return response(500,{},[]);if(n===4){siblingSignal=o.signal;entered.resolve();await gate.promise;return response(429,{},[]);}return range(x,y);}));
 p.then(()=>{done=true;});
 await entered.promise;await turns();a.equal(siblingSignal.aborted,true);a.equal(done,false);a.equal(s.aborted,false);
 gate.resolve();const e=await p;a.equal(e.status,429);a.equal(e.receipt.serverDenied,429);a.equal(e.receipt.started,e.receipt.settled);a.equal(e.receipt.applicationQuiescent,true);a.equal(e.receipt.sink,'aborted-confirmed');a.equal(n,4);
});
test('delayed response body cancellation must settle before failure return',async()=>{
 const gate=defer(),entered=defer();let done=false;const s=sink();
 const p=failure(run(s,async()=>response(503,{},[],{cancel:async()=>{entered.resolve();await gate.promise;}})));
 p.then(()=>{done=true;});await entered.promise;await turns();a.equal(done,false);a.equal(s.aborted,false);gate.resolve();const e=await p;a.equal(e.status,503);a.equal(e.receipt.applicationQuiescent,true);
});
test('delayed sink abort must settle before returning failure',async()=>{
 const gate=defer(),entered=defer();let done=false;const s=sink({abort:async()=>{entered.resolve();await gate.promise;}});
 const p=failure(run(s,async()=>{throw Error('network');}));p.then(()=>{done=true;});await entered.promise;await turns();a.equal(done,false);gate.resolve();a.equal((await p).receipt.sink,'aborted-confirmed');
});
