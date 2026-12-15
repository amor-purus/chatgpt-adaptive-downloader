'use strict';
// Executed only in the isolated world of the selected top-frame document.
function routeProbe(mode){
 const key='__cgadReadOnlyRouteProbeV1';
 if(location.origin!=='https://chatgpt.com'||window.top!==window)return {status:'wrong-document'};
 const old=globalThis[key];
 if(mode==='read')return old?.result||{status:'not-started'};
 if(mode!=='arm')return {status:'invalid-mode'};
 if(old?.cancel)old.cancel();
 const state={result:{status:'armed'},cancel:null};globalThis[key]=state;
 let timer;
 function end(result){clearTimeout(timer);document.removeEventListener('contextmenu',observe,true);state.cancel=null;state.result=Object.freeze(result);}
 function observe(e){
  if(e.isTrusted!==true)return;
  try{
   const p=e.composedPath().slice(0,32);
   const els=p.filter(n=>n?.nodeType===1);
   const link=els.find(n=>n.localName==='a'&&n.hasAttribute('href'));
   const control=els.find(n=>n.localName==='button'||['button','menuitem','link'].includes(n.getAttribute('role')));
   let linkKind='none';
   if(link){
    linkKind='other';
    try{
     const u=new URL(link.getAttribute('href'),document.baseURI);
     if(u.origin===location.origin&&u.pathname==='/backend-api/estuary/content'&&!u.username&&!u.password&&!u.hash){
      linkKind=u.searchParams.get('cd')==='attachment'&&['id','sig','ts'].every(k=>u.searchParams.has(k))?'attachment-shaped':'same-endpoint-other';
     }
    }catch{linkKind='invalid';}
   }
   const kind=control?control.localName==='button'?'button':control.getAttribute('role'):link?'anchor':'other';
   end({status:'observed',control:kind,link:linkKind});
  }catch{end({status:'unknown'});}
 }
 state.cancel=()=>end({status:'replaced'});
 document.addEventListener('contextmenu',observe,{capture:true,passive:true});
 timer=setTimeout(()=>end({status:'expired'}),30000);
 return state.result;
}
if(typeof module!=='undefined')module.exports={routeProbe};
