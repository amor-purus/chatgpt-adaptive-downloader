'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{routeProbe}=require('../research/route-probe/probe.js');
function setup(){
 const g={};let fn,timer,options;
 const doc={baseURI:'https://chatgpt.com/',addEventListener:(name,f,o)=>{a.equal(name,'contextmenu');fn=f;options=o;},removeEventListener:(name,f)=>{if(fn===f)fn=null;}};
 const win={};win.top=win;
 const invoke=new Function('globalThis','location','window','document','setTimeout','clearTimeout','URL','mode','return ('+routeProbe.toString()+')(mode)');
 const run=mode=>invoke(g,{origin:'https://chatgpt.com'},win,doc,f=>{timer=f;return 1;},()=>{},URL,mode);
 return {run,fire:(path,trusted=true)=>fn?.({isTrusted:trusted,composedPath:()=>path}),expire:()=>timer(),options:()=>options,active:()=>!!fn};
}
const el=(name,attrs={})=>({nodeType:1,localName:name,hasAttribute:k=>Object.hasOwn(attrs,k),getAttribute:k=>attrs[k]??null});
test('no anchor is reported without claiming generation mechanism',()=>{const f=setup();f.run('arm');f.fire([el('span'),el('div',{role:'menuitem'})]);a.deepEqual(f.run('read'),{status:'observed',control:'menuitem',link:'none'});a.equal(f.active(),false);});
test('observer uses passive capture and ignores synthetic events',()=>{const f=setup();f.run('arm');a.deepEqual(f.options(),{capture:true,passive:true});f.fire([el('button')],false);a.equal(f.run('read').status,'armed');f.fire([el('button')]);a.equal(f.run('read').control,'button');});
test('attachment-shaped anchor only reports category',()=>{const f=setup();f.run('arm');f.fire([el('span'),el('a',{href:'/backend-api/estuary/content?id=fixture&sig=not-real&ts=1&cd=attachment'})]);const r=f.run('read');a.deepEqual(r,{status:'observed',control:'anchor',link:'attachment-shaped'});a.equal(JSON.stringify(r).includes('not-real'),false);});
test('external and unrelated links not classified as attachment',()=>{for(const href of ['https://example.invalid/backend-api/estuary/content?id=x&sig=x&ts=1&cd=attachment','/other']){const f=setup();f.run('arm');f.fire([el('a',{href})]);a.equal(f.run('read').link,'other');}});
test('expiry removes listener and returns no evidence',()=>{const f=setup();f.run('arm');f.expire();a.equal(f.active(),false);a.equal(f.run('read').status,'expired');});
test('rearming replaces previous observation',()=>{const f=setup();f.run('arm');f.run('arm');f.fire([el('button')]);a.equal(f.run('read').status,'observed');});
