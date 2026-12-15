/* Pure control gates. No browser API access. */
(()=>{'use strict';
function select(s,shadow,now){if(!s||!shadow||now>s.until||now<s.start||s.overflow||shadow.overflow||s.network.length!==1||shadow.network.length!==1||s.downloads.length!==1||shadow.downloads.length!==1||s.createdStats.raw!==1||shadow.createdStats.raw!==1)return null;
 const n=s.network[0],m=shadow.network[0],a=s.downloads[0],b=shadow.downloads[0];
 if(n.document!=='yes'||m.document!=='yes'||n.fp!==m.fp||n.id!==m.id||!Number.isInteger(a.id)||a.id<0||a.id!==b.id||a.at!==b.at||Math.abs(n.at-a.at)>15000)return null;
 // This experiment specifically requires exact final URL equality in both views.
 if(!n.fp||n.fp!==a.finalFp||n.fp!==b.finalFp)return null;
 return {id:a.id,at:a.at,fp:n.fp};
}
function same(item,identity){return !!item&&item.id===identity.id&&item.at===identity.at&&item.fp===identity.fp;}
function ready(item,identity){return same(item,identity)&&item.state==='in_progress'&&item.paused===false&&item.safe===true&&Number.isFinite(item.bytes)&&item.bytes>=0;}
function recovery(item,identity){if(!same(item,identity))return 'identity-mismatch';if(item.state==='complete')return 'complete';if(item.state==='in_progress'&&item.paused===false)return 'running';if(item.state==='in_progress'&&item.paused===true&&item.canResume===true&&item.safe===true)return 'resume';return 'manual';}
function sample(a,b){return Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0?b-a:null;}
const api={select,same,ready,recovery,sample};if(typeof module!=='undefined')module.exports=api;else globalThis.CGNativeControl=Object.freeze(api);
})();
