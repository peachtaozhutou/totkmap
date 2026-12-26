"""Run after building the map and compiling Tests/Web.swift to out/webtest."""
import threading, http.client, json, secrets, subprocess, sys, tempfile, time
from pathlib import Path
sys.path.insert(0,'Sources')
import service as s

tmp = tempfile.TemporaryDirectory()
s.support = Path(tmp.name)
s.root = Path('../王国地图.app/Contents/Resources/Map').resolve()
s.localServer = s.host('127.0.0.1',0)
s.sharing = secrets.token_hex(16)
phone = s.host('127.0.0.1',0)
mem = 'vm_rauru_001'
hunter = '8771'

def post(scope='original',token=s.sharing,status=200,**body):
    conn = http.client.HTTPConnection(*phone.server_address,timeout=3)
    conn.request('POST','/shared-marks',json.dumps(dict(scope=scope,**body)),{'Cookie':'mapkey='+token})
    r = conn.getresponse()
    assert r.status == status, r.status
    return json.loads(r.read())

post(token='invalid',status=403)
post(changes={'69':True},status=400)
post(scope='quest',status=403)

class Probe(s.Handler):
    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if self.path == '/shared-marks':
            if code==200 and body['rev']==4 and self.local==reverse:
                received.set()
        if self.path == '/shared-marks.js' and not self.local:
            body=body.replace(b"location.hostname !== '127.0.0.1'",b'true')
        if self.path == '/desktop.js':
            body+=b"""
(() => {
let stage=0;
const mobile=PHONE;
setInterval(()=>{
 if (!window.VoiceMemories?.getById('vm_rauru_001') || !window.TOTK?.state) return;
 const id='vm_rauru_001', h=8771, heard=VoiceMemories.isDone(id), done=!!TOTK.state.done[h];
 if (mobile) {
   if (!stage) { stage++; VoiceMemories.setDone(id,true); }
   else if (stage===1 && done) { stage++; VoiceMemories.setDone(id,false); }
 } else {
   if (!stage && heard) { stage++; TOTK_APP.setMarkerDoneState(h,true); }
   else if (stage===1 && !heard) { stage++; TOTK_APP.setMarkerDoneState(h,false); }
 }
},150);
})();
""".replace(b'PHONE',b'false' if self.local != reverse else b'true')
        return super().reply(body,code,mime,headers,cache)

for reverse in (False,True):
    received=threading.Event()
    s.markStores.clear()
    s.support=Path(tmp.name)/str(reverse)
    s.support.mkdir()
    clients=[]
    try:
        for server,token in [(s.localServer,s.secret),(phone,s.sharing)]:
            server.RequestHandlerClass=Probe
            p=subprocess.Popen(['out/webtest'],stdin=subprocess.PIPE,text=True)
            clients.append(p)
            p.stdin.write(f'http://127.0.0.1:{server.server_port}/pair/{token}\n')
            p.stdin.close()
        assert received.wait(14),s.markStores
        assert s.markStores['original']=={'rev':4,'values':{mem:False,hunter:False}},s.markStores
    finally:
        for p in clients:
            p.terminate()
            p.wait()
s.markStores.clear()
s.edition=1
assert post(seed=[mem,hunter])['values']=={mem:False,hunter:False}
s.edition=3
assert post('quest')['values']=={}
assert post('quest',seed=[hunter])['values']=={hunter:True}
assert post('quest',seed=[mem])['values']=={hunter:True,mem:True}
s.edition=2
assert post()['values']=={mem:False,hunter:False}
print('PASS shared marks')
