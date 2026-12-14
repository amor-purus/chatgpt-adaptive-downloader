"""Local mock only. No connection to OpenAI or use of live credentials."""
import tempfile, subprocess, ssl, threading, json, hashlib, shutil
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]; EXT=ROOT/'extension'
URL='/backend-api/estuary/content?id=file_mock&fn=demo.bin&cd=attachment&ts=123&p=fs&cid=1&sig=MOCK_SIGNATURE&v=0'
DATA=bytes(range(251))*4200; EXPECT=hashlib.sha256(DATA).hexdigest(); seen=[]
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/backend-api/estuary/content'):
   ran=self.headers.get('Range');seen.append(ran)
   if ran:
    a,b=map(int,ran[6:].split('-'));b=min(b,len(DATA)-1);data=DATA[a:b+1];self.send_response(206);self.send_header('Content-Range',f'bytes {a}-{b}/{len(DATA)}');self.send_header('ETag','"mock-v1"')
   else: data=DATA;self.send_response(200)
   self.send_header('Content-Type','application/octet-stream');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
  else:
   data=b'<html><title>mock chat</title><body>Mock ChatGPT</body></html>';self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def log_message(self,*a):pass
with tempfile.TemporaryDirectory() as d:
 print('Starting local test',flush=True)
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
 origin='http://127.0.0.1:'+str(server.server_port);test_ext=Path(d)/'extension';shutil.copytree(EXT,test_ext)
 # Test-only origin substitution: production extension never accepts loopback URLs.
 for path in test_ext.glob('*.js'):
  path.write_text(path.read_text().replace('https://chatgpt.com',origin))
 manifest=test_ext/'manifest.json';manifest.write_text(manifest.read_text().replace('https://chatgpt.com/*','http://127.0.0.1/*'))
 print('Loopback mock server ready',flush=True)
 with sync_playwright() as p:
  ctx=p.chromium.launch_persistent_context(d+'/profile',executable_path='/usr/bin/chromium',headless=True,timeout=10000,ignore_default_args=['--disable-extensions'],ignore_https_errors=True,args=['--no-sandbox','--disable-extensions-except='+str(test_ext),'--load-extension='+str(test_ext),'--no-proxy-server','--ignore-certificate-errors'])
  print('Browser launched',flush=True)
  page=ctx.pages[0];page.goto(origin+'/c/mock',timeout=10000);assert page.title()=='mock chat'
  sw=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker',timeout=8000)
  print('Service worker:',sw.url,flush=True)
  r=sw.evaluate('async()=>await arm()');print('Arm:',r,flush=True);assert r['ok'] and '已准备' in r['text'],r
  a=sw.evaluate('async()=> (await chrome.storage.session.get("arm")).arm');tab=a['tabId'];ch=a['channel']
  # Actual page XHR is held before any server traffic.
  page.evaluate('''u=>{window.x=new XMLHttpRequest();x.open('GET',u);x.send();}''',URL);page.wait_for_timeout(300);assert seen==[],seen
  # Test same-origin transfer into actual browser FileSystemWritableFileStream (OPFS).
  # The OS save picker itself is intentionally not automated by this test.
  result=sw.evaluate('''async({tab,u})=>{const r=await chrome.scripting.executeScript({target:{tabId:tab},world:'ISOLATED',func:async u=>{const dir=await navigator.storage.getDirectory();const h=await dir.getFileHandle('mock-result.bin',{create:true});const sink=await h.createWritable();const result=await CGAdaptive.download({url:new URL(u,location.href).href,sink,chunk:65536});const bytes=await(await h.getFile()).arrayBuffer();const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');await dir.removeEntry('mock-result.bin');return {result,hash,picker:typeof showSaveFilePicker};},args:[u]});return r[0].result;}''',{'tab':tab,'u':URL})
  assert result['hash']==EXPECT,result;assert result['picker']=='function';assert all(seen),seen;print('Same-origin range -> OPFS SHA256 verified:',result,flush=True)
  page.evaluate('''c=>document.dispatchEvent(new CustomEvent(c+'-decision',{detail:JSON.stringify({mode:'saved'})}))''',ch);assert page.evaluate('x.readyState')==0
  # New arm, fetch fallback resumes original exactly once (XHR above exercised successful abort).
  r=sw.evaluate('async()=>await arm()');assert r['ok'];a=sw.evaluate('async()=> (await chrome.storage.session.get("arm")).arm');n=len(seen);page.evaluate('''u=>{window.testPromise=fetch(u).then(r=>r.arrayBuffer()).then(b=>b.byteLength);}''',URL);page.wait_for_timeout(150);assert len(seen)==n
  page.evaluate('''c=>document.dispatchEvent(new CustomEvent(c+'-decision',{detail:JSON.stringify({mode:'native'})}))''',a['channel']);assert page.evaluate('window.testPromise')==len(DATA);assert seen[n:]==[None];print('Fetch native fallback: exactly one ordinary GET',flush=True)
  ctx.close()
 server.shutdown()
print('PASS: real extension service worker, MAIN hook, ISOLATED range, OPFS integrity, native fallback.')
