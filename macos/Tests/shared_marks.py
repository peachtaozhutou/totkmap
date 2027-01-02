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
sites = json.JSONDecoder().raw_decode((s.root/'camp-data.js').read_text().split('\nsites:',1)[1])[0]
camps = {str(site[0]) for site in sites}
assert len(camps)==len(sites)==668
shared = json.loads((s.root/'shared-ids.json').read_text())
assert {k for k in shared if k.isdigit()}==constructs | camps

def post(scope='original',token=s.sharing,status=200,**body):
    conn = http.client.HTTPConnection(*phone.server_address,timeout=3)
    conn.request('POST','/shared-marks',json.dumps(dict(scope=scope,**body)),{'Cookie':'mapkey='+token})
    r = conn.getresponse()
    assert r.status == status, r.status
    return json.loads(r.read())

post(token='invalid',status=403)
post(changes=dict.fromkeys(flux,True),status=400)
post(changes={'19700668':True},status=400)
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

# Exercise the actual card button on both sides, with save sync disabled.
# Completion must refresh a card that is already open and survive re-pairing.
class CampProbe(s.Handler):
    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if self.path == '/shared-marks.js' and not self.local:
            body=body.replace(b"location.hostname !== '127.0.0.1'",b'true')
        if self.path == '/desktop.js':
            body+=b"""
window.addEventListener('load', async () => {
  try {
    const first=FIRST, pin=TOTK_MARKERS.find(m=>m.id===19700023), id=pin.id;
    const button=()=>document.getElementById('ecDone');
    const wait=async fn=>{
      for(let i=0;i<120;i++){
        if(fn()) return;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      throw Error('timed out waiting for camp change');
    };
    TOTK.switchLayer(pin.layer);
    TOTK.openDetail(pin,null);
    const verify=done=>{
      const stored=JSON.parse(localStorage.getItem(mapStorageKey('totkmap_manual_profiles_v1')));
      const count=document.querySelector('[data-cat="23018"] .cat-count').textContent;
      if (!!TOTK.state.done[id]!==done || button().classList.contains('done')!==done ||
          !!stored.profiles[stored.active].done[id]!==done || TOTK.state.done[pin.camp.chest.id] ||
          !document.querySelector('.camp-reward') || (done && count!=='1/232')) {
        throw Error('inconsistent camp, card, profile or chest: '+count);
      }
    };
    if(first) button().click();
    else await wait(()=>TOTK.state.done[id]);
    verify(true);
    if(!first) button().click();
    await wait(()=>!TOTK.state.done[id] &&
      !Object.keys(JSON.parse(localStorage.getItem('map.'+mapScope+'.pending')||'{}')).length);
    verify(false);
    webkit.messageHandlers.mapStatus.postMessage({error:'PASS camp card'});
  } catch(e) { webkit.messageHandlers.mapStatus.postMessage({error:'FAILED '+String(e)}); }
  webkit.messageHandlers.mapStatus.postMessage({editorVerified:true});
});
""".replace(b'FIRST',b'true' if self.local==mac_first else b'false')
        return super().reply(body,code,mime,headers,cache)

for s.edition,mac_first in [(2,True),(1,False),(3,True),(3,False)]:
    s.markStores.clear()
    s.displayPrefs.clear()
    s.support=Path(tmp.name)/('camp'+str(s.edition)+str(mac_first))
    s.support.mkdir()
    clients=[]
    try:
        for server,token,role in [(s.localServer,s.secret,'main'),(phone,s.sharing,'phone')]:
            server.RequestHandlerClass=CampProbe
            p=subprocess.Popen(['out/webtest',role],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
            clients.append(p)
            p.stdin.write(f'http://127.0.0.1:{server.server_port}/pair/{token}\n')
            p.stdin.close()
        for p in clients:
            p.wait(timeout=20)
            output=p.stdout.read()
            assert p.returncode==0 and 'PASS camp card' in output,output
    finally:
        for p in clients:
            if p.poll() is None: p.terminate()
            p.wait()
    s.markStores.clear()
    assert post(s.markScope(),seed=['19700023'])=={'rev':2,'values':{'19700023':False}}
    print('PASS paired camp card',s.edition,'Mac first' if mac_first else 'phone first',flush=True)

assert post('quest',seed=sorted(camps))['values']=={**dict.fromkeys(camps,True),'19700023':False}
assert post('quest',seed=shared,changes=dict.fromkeys(shared,False))['values']==dict.fromkeys(shared,False)
s.edition=2
assert post()['values']=={}
print('PASS full camp import, explicit undo, request size and edition isolation')
