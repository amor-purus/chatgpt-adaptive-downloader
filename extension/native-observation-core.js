/* Read-only experiment. Reducer accepts salted URL fingerprints, not raw URLs. */
(()=>{'use strict';
const WINDOW=60000,MAX=12,DELTA=15000;
function begin(now,scope){return {start:now,until:now+WINDOW,scope,network:[],downloads:[],overflow:false};}
function add(s,e){if(!s||!Number.isFinite(e.at)||e.at<s.start||e.at>s.until||typeof e.fp!=='string'||!e.fp)return s;
 const list=e.kind==='network'?s.network:e.kind==='download'?s.downloads:null;if(!list)return s;
 if(list.some(x=>x.id===e.id))return s;
 if(list.length>=MAX){s.overflow=true;return s;}
 list.push({id:e.id,fp:e.fp,at:e.at,...(e.kind==='network'?{type:e.type,document:e.document}:{state:e.state})});return s;}
function summary(s,now){if(!s)return {status:'not-started'};
 const pairs=[];for(const n of s.network)for(const d of s.downloads)if(n.fp===d.fp&&Math.abs(n.at-d.at)<=DELTA&&n.document==='yes')pairs.push([n,d]);
 const unique=pairs.length===1&&s.network.length===1&&!s.overflow;
 return {status:now>s.until?'expired':'observing',network:s.network.length,downloads:s.downloads.length,pairs:pairs.length,association:s.overflow||pairs.length>1||s.network.length>1?'ambiguous':unique?'exact-url-candidate':'unresolved',type:s.network.length===1?s.network[0].type:'unknown',document:s.network.length===1?s.network[0].document:'unknown',downloadState:unique?pairs[0][1].state:'unknown',overflow:s.overflow};
}
const api={begin,add,summary,WINDOW};if(typeof module!=='undefined')module.exports=api;else globalThis.CGNativeObservation=Object.freeze(api);
})();
