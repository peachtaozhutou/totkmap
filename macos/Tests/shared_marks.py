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
markers = json.JSONDecoder().raw_decode(
    (s.root/'data/markers.js').read_text().split('window.TOTK_MARKERS = ',1)[1])[0]
constructs = {str(m['id']) for m in markers if m['cat'] in (253,254,255)}
flux = {str(m['id']) for m in markers if m['cat'] in (198,212)}
save_map = json.JSONDecoder().raw_decode((s.root/'data/explore_save_map.js').read_text().split(' = ',1)[1])[0]
assert len(constructs)==58 and len(flux)==35 and flux.issubset(save_map['bosses'])
assert {k for k in json.loads((s.root/'shared-ids.json').read_text()) if k.isdigit()}==constructs

def post(scope='original',token=s.sharing,status=200,**body):
    conn = http.client.HTTPConnection(*phone.server_address,timeout=3)
    conn.request('POST','/shared-marks',json.dumps(dict(scope=scope,**body)),{'Cookie':'mapkey='+token})
    r = conn.getresponse()
    assert r.status == status, r.status
    return json.loads(r.read())

post(token='invalid',status=403)
post(changes=dict.fromkeys(flux,True),status=400)
(s.support/'shared-marks-original.json').write_text(json.dumps({'rev':1,'values':{'3013':True,'8771':True}}))
assert post()['values']=={'8771':True}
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
 const id='vm_rauru_001', h=CONSTRUCT_ID, heard=VoiceMemories.isDone(id), done=!!TOTK.state.done[h];
 if (mobile) {
   if (!stage) { stage++; VoiceMemories.setDone(id,true); }
   else if (stage===1 && done) { stage++; VoiceMemories.setDone(id,false); }
 } else {
   if (!stage && heard) { stage++; TOTK_APP.setMarkerDoneState(h,true); }
   else if (stage===1 && !heard) { stage++; TOTK_APP.setMarkerDoneState(h,false); }
 }
},150);
})();
""".replace(b'CONSTRUCT_ID',construct.encode()).replace(b'PHONE',b'false' if self.local != reverse else b'true')
        return super().reply(body,code,mime,headers,cache)

for construct,reverse in [('8771',False),('1998',True),('1998',False),('8771',True)]:
    received=threading.Event()
    s.markStores.clear()
    s.support=Path(tmp.name)/(construct+str(reverse))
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
        assert s.markStores['original']=={'rev':4,'values':{mem:False,construct:False}},s.markStores
    finally:
        for p in clients:
            p.terminate()
            p.wait()
s.markStores.clear()
s.edition=1
assert post(seed=[mem,construct])['values']=={mem:False,construct:False}
s.edition=3
assert post('quest')['values']=={}
assert post('quest',seed=[construct])['values']=={construct:True}
assert post('quest',seed=[mem])['values']=={construct:True,mem:True}
s.edition=2
assert post()['values']=={mem:False,construct:False}
print('PASS shared marks')

all_done = dict.fromkeys(constructs,True)
assert post(changes=all_done)['values']=={mem:False,**all_done}
assert not any(post(changes=dict.fromkeys(constructs,False))['values'].values())
print('PASS 58 ordinary constructs, 35 Flux Constructs excluded and mapped to saves')
