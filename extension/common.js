/* Retained v0.6 file URL validation, narrowed to the diagnostic. */
(() => {
'use strict';
  function safeName(s) {
    if (typeof s !== 'string') return '';
    s=s.normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'_').trim().replace(/[. ]+$/g,'');
    if (!s || s.length>220 || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s)) return '';
    return s;
  }
  function inspectCandidate(raw, fallbackName) {
    try {
      const u=new URL(raw,'https://chatgpt.com/');
      const bad=reason=>({candidate:null,reason});
      if (u.origin!=='https://chatgpt.com' || u.username || u.password || u.pathname!=='/backend-api/estuary/content' || u.hash || u.href.length>8192) return bad('端点或 URL 格式不符');
      const p=u.searchParams;
      const known=['id','sig','ts','fn','p','cid','v','download','dl','cd'];
      if ([...p.keys()].some(k=>p.getAll(k).length!==1)) return bad('存在重复参数');
      if (p.has('cd') && p.get('cd')!=='attachment') return bad('cd 不是 attachment（非明确附件下载）');
      if (p.get('inline')==='true' || p.get('download_intent')==='false') return bad('请求明确标记为预览而非下载');
      // Only permit known file fields or unknown boolean/numeric flags, never arbitrary credential fields.
      const unknown=[...p.keys()].filter(k=>!known.includes(k));
      if (unknown.some(k=>!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(k)||/token|auth|cookie|session|secret|key|credential|password/i.test(k)||!/^(?:true|false|[0-9]{1,8})$/i.test(p.get(k)))) return bad('存在未支持的参数；数量 '+unknown.length);
      if (!p.get('id') || !p.get('sig') || !p.get('ts')) return bad('缺少必需字段：'+['id','sig','ts'].filter(k=>!p.get(k)).join(','));
      const name=safeName(p.get('fn')||fallbackName);
      if (!name) return bad('无有效文件名');
      return {candidate:{url:u.href,name},reason:''};
    } catch { return {candidate:null,reason:'URL 解析异常'}; }
  }
  function candidate(raw,fallbackName){return inspectCandidate(raw,fallbackName).candidate;}
const api={safeName,inspectCandidate,candidate};if(typeof module!=='undefined')module.exports=api;else globalThis.CGGopeed=Object.freeze(api);
})();
