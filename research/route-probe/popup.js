'use strict';
const out=document.getElementById('out');
async function run(mode){
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!Number.isInteger(tab?.id)){out.textContent='未找到活动标签页';return;}
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:routeProbe,args:[mode]});
  const q=r[0]?.result;
  if(!q){out.textContent='结果未知';return;}
  out.textContent=q.status==='armed'?'已开始。关闭弹窗，右键点击目标下载文字，再打开弹窗读取结果。':'诊断 route · status='+q.status+(q.status==='observed'?' · control='+q.control+' · link='+q.link:'');
 }catch{out.textContent='无法观察当前页面；未执行下载。';}
}
document.getElementById('arm').addEventListener('click',()=>run('arm'));
document.getElementById('read').addEventListener('click',()=>run('read'));
