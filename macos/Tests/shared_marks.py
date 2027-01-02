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
camp_data = (s.root/'camp-data.js').read_text()
sites = json.JSONDecoder().raw_decode(camp_data.split('\nsites:',1)[1])[0]
extra = json.JSONDecoder().raw_decode(camp_data.split('\nquestSites:',1)[1])[0]
camps = {str(site[0]) for site in sites}
extra_ids = {str(site[0]) for site in extra}
assert len(camps)==len(sites)==668
assert len(extra_ids)==len(extra)==221 and extra_ids.isdisjoint(camps)
assert extra_ids==set(map(str,range(19700668,19700889)))
shared = json.loads((s.root/'shared-ids.json').read_text())
assert {k for k in shared if k.isdigit()}==constructs | camps
quest_shared = json.loads((s.root/'shared-ids-quest.json').read_text())
removals = {k for k in quest_shared if k.startswith('remove:')}
patrols = set(map(str,range(19800000,19800051)))
forts = {'fort:19900003','fort:19900004','fort:19900005'}
assert forts=={k for k in quest_shared if k.startswith('fort:')}
equipment = set(quest_shared) - set(shared) - removals - extra_ids - patrols - forts
assert set(shared) | extra_ids | patrols <= set(quest_shared) and len(equipment)==42
assert equipment.isdisjoint({'3936','8001','19100528'})  # Loose gear and ghosts
assert len(removals)==1029 and {'remove:'+k for k in equipment|camps|extra_ids} <= removals
assert not removals.intersection(shared)

def post(scope='original',token=s.sharing,status=200,**body):
    conn = http.client.HTTPConnection(*phone.server_address,timeout=3)
    conn.request('POST','/shared-marks',json.dumps(dict(scope=scope,**body)),{'Cookie':'mapkey='+token})
    r = conn.getresponse()
    assert r.status == status, r.status
    return json.loads(r.read())

post(token='invalid',status=403)
post(changes=dict.fromkeys(flux,True),status=400)
post(changes={'19700668':True},status=400)
post(changes={'19800000':True},status=400)
post(changes={'19800049':True,'19800050':True},status=400)
post(changes={'fort:19900003':True},status=400)
post(changes={'remove:19700023':True},status=400)
post(changes={'remove:19700668':True},status=400)
post(seed=sorted(equipment),status=400)
post(changes={'remove:2054':True},status=400)
(s.support/'shared-marks-original.json').write_text(json.dumps({'rev':1,'values':{'3013':True,'8771':True,'2054':True}}))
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
class CardProbe(s.Handler):
    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if self.path == '/shared-marks.js' and not self.local:
            body=body.replace(b"location.hostname !== '127.0.0.1'",b'true')
        if self.path.startswith('/js/app.js') and pin_id in ('2113','19800049','19800050'):
            # Both views must start on the target layer. A late initial Surface preference
            # from the other view would close the open card during the test.
            layer = 20 if pin_id=='2113' else 19
            body=f"localStorage.setItem('totkmap_layer_v1','{layer}');\n".encode()+body
        if self.path == '/desktop.js':
            body+="""
window.addEventListener('load', async () => {
  try {
    const first=FIRST, removal=REMOVAL, pin=TOTK_MARKERS.find(m=>m.id===PIN_ID), id=pin.id;
    const allowed=new Set(window.mapSharedMarkerIDs);
    if (mapScope==='quest') {
      // Compare the packaged list to the actual post-overlay categories and bindings.
      const cats=TOTK_CATALOGS.filter(c=>c.groupCn==='装备' && ['武器','弓与箭','盾牌'].includes(c.name));
      const linked=new Set(Object.values(TOTK_CHEST_TO_EQUIP).flat().map(String));
      const save=TOTK_EXPLORE_SAVE_MAP;
      const manual=TOTK_MARKERS.filter(m=>cats.some(c=>c.id===m.cat) &&
        !save.weapons[m.id] && !save.questRewards[m.id] && !linked.has(String(m.id)));
      const actual=manual.map(m=>String(m.id)).sort();
      const looseCats=TOTK_CATALOGS.filter(c=>c.name==='散落装备').map(c=>c.id);
      const loose=TOTK_MARKERS.filter(m=>looseCats.includes(m.cat));
      const camps=TOTK_MARKERS.filter(m=>m.camp);
      const flags=manual.concat(loose,camps).map(m=>'remove:'+m.id).sort();
      if (loose.length!==98 || JSON.stringify(flags)!==JSON.stringify([...mapRemovalKeys].sort()) ||
          loose.some(m=>allowed.has(String(m.id)))) throw Error('unexpected removal set');
      if (JSON.stringify(actual)!==JSON.stringify(EQUIPMENT_IDS) ||
          actual.some(k=>!allowed.has(k)) || [...linked].some(k=>allowed.has(k)))
        throw Error('unexpected manual equipment set: '+actual);
    } else if (window.gearRemoval || window.mapRemovalKeys || EQUIPMENT_IDS.some(k=>allowed.has(k)))
      throw Error('equipment leaked into original');
    const fort=pin.fortIndex!=null;
    if (fort) {
      // Both views receive a rescue-only save. A shared clearance then completes the pin.
      const forts=Array.from({length:6},(_,i)=>({rescue:i===pin.fortIndex}));
      TOTK_APP.applySaveSummary({counts:{},version:'test',forts,doneIds:[],questDone:{},visitedLocations:[],dungeonDone:{}});
    }
    const button=()=>fort?document.querySelector('button.fort-row'):document.getElementById(removal?'ecRemove':'ecDone');
    const marked=()=>removal?gearRemoval.has(id):!!TOTK.state.done[id];
    const wait=async fn=>{
      for(let i=0;i<120;i++){
        if(fn()) return;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      throw Error('timed out waiting for marker '+id);
    };
    TOTK.switchLayer(pin.layer);
    TOTK.openDetail(pin,null);
    const removable=mapScope==='quest' && pin.icon!=='quest-patrol.png' && !fort;
    if (!!document.getElementById('ecRemove')!==removable)
      throw Error('incorrect removal button visibility');
    const verify=done=>{
      const stored=JSON.parse(localStorage.getItem(mapStorageKey('totkmap_manual_profiles_v1')));
      const count=document.querySelector('[data-cat="'+pin.cat+'"] .cat-count').textContent;
      const total=TOTK_MARKERS.filter(m=>m.cat===pin.cat).length;
      if (fort) {
        if (marked()!==done || button().getAttribute('aria-pressed')!==String(done) ||
            document.getElementById('ecDone').classList.contains('done')!==done ||
            stored.profiles[stored.active].done[id] || (done && count!=='1/6'))
          throw Error('inconsistent paired fort objective '+id);
        return;
      }
      if (pin.camp && (!!pin.camp.chest!==!!document.querySelector('.camp-reward') ||
          (pin.camp.chest && TOTK.state.done[pin.camp.chest.id]))) throw Error('camp affected chest');
      if (removal) {
        if (marked()!==done || button().getAttribute('aria-pressed')!==String(done) ||
            TOTK.state.canvasLayer.options.getLabel(pin).startsWith('× ')!==done ||
            button().previousElementSibling.id!=='ecName' || TOTK.state.done[id] ||
            stored?.profiles[stored.active].done[id] || (done ? count!=='1/'+total : count!==String(total)))
          throw Error('incorrect removal mark or count: '+id+' '+count);
        return;
      }
      if (!!TOTK.state.done[id]!==done || button().classList.contains('done')!==done ||
          !!stored.profiles[stored.active].done[id]!==done || (done && count!=='1/'+total)) {
        throw Error('inconsistent marker, card, profile or chest: '+id+' '+count);
      }
      if (done && removable) {
        // Replay a peer's flag over a checked item. Removing the flag should
        // reveal the prior check without adding or subtracting a second pin.
        for (const flag of [true,false]) {
          gearRemoval.apply({['remove:'+id]:flag});
          const label=TOTK.state.canvasLayer.options.getLabel(pin);
          const after=document.querySelector('[data-cat="'+pin.cat+'"] .cat-count').textContent;
          if (!label.startsWith(flag?'× ':'✓ ') || after!==count || !TOTK.state.done[id])
            throw Error('check and removal counted twice or lost: '+id);
        }
      }
    };
    if(first) button().click();
    else await wait(marked);
    verify(true);
    if(!first) button().click();
    await wait(()=>!marked() &&
      !Object.keys(JSON.parse(localStorage.getItem('map.'+mapScope+'.pending')||'{}')).length);
    verify(false);
    webkit.messageHandlers.mapStatus.postMessage({error:'PASS card '+(fort?'fort:':removal?'remove:':'')+id});
  } catch(e) { webkit.messageHandlers.mapStatus.postMessage({error:'FAILED '+String(e)}); }
  webkit.messageHandlers.mapStatus.postMessage({editorVerified:true});
});
""".encode().replace(b'FIRST',b'true' if self.local==mac_first else b'false').replace(
                b'PIN_ID',pin_id.split(':')[-1].encode()).replace(
                b'REMOVAL',b'true' if pin_id.startswith('remove:') else b'false').replace(
                b'EQUIPMENT_IDS',json.dumps(sorted(equipment)).encode())
        return super().reply(body,code,mime,headers,cache)

cases=[(version,first,'19700023') for version,first in [(2,True),(1,False),(3,True),(3,False)]]
cases.extend([(3,False,'19700668'),(3,True,'remove:19700023'),(3,False,'remove:19700668')])
cases.extend([(3,True,'19800000'),(3,False,'19800007')])
cases.extend([(3,True,'19800049'),(3,False,'19800050')])
cases.extend([(3,True,'fort:19900003'),(3,False,'fort:19900004'),(3,True,'fort:19900005')])
cases.extend([(3,True,'remove:2054'),(3,False,'remove:19100528')])
cases.extend([(3,True,'2054'),(3,False,'2113'),(3,True,'3952'),(3,False,'2486')])
for s.edition,mac_first,pin_id in cases:
    s.markStores.clear()
    s.displayPrefs.clear()
    s.support=Path(tmp.name)/(pin_id+str(s.edition)+str(mac_first))
    s.support.mkdir()
    clients=[]
    try:
        for server,token,role in [(s.localServer,s.secret,'main'),(phone,s.sharing,'phone')]:
            server.RequestHandlerClass=CardProbe
            p=subprocess.Popen(['out/webtest',role],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
            clients.append(p)
            p.stdin.write(f'http://127.0.0.1:{server.server_port}/pair/{token}\n')
            p.stdin.close()
        for p in clients:
            p.wait(timeout=20)
            output=p.stdout.read()
            assert p.returncode==0 and 'PASS card '+pin_id in output,output
    finally:
        for p in clients:
            if p.poll() is None: p.terminate()
            p.wait()
    s.markStores.clear()
    assert post(s.markScope(),seed=[pin_id])=={'rev':2,'values':{pin_id:False}}
    print('PASS paired card',pin_id,s.edition,'Mac first' if mac_first else 'phone first',flush=True)

manual = camps | extra_ids | equipment | patrols
assert post('quest',seed=sorted(manual))['values']=={**dict.fromkeys(manual,True),pin_id:False}
assert post('quest',changes=dict.fromkeys(equipment,True))['values']==dict.fromkeys(manual,True)
for excluded in ['3936','8001','19100528','c_621','remove:8001','remove:2480','remove:c_621','19700889','remove:19700889',
                 'fort:19900002','fort:19900001','19900003','19900002']:
    post('quest',changes={excluded:True},status=400)
assert len(json.dumps(dict(scope='quest',seed=[],changes=dict.fromkeys(quest_shared,False)),separators=(',',':'))) < 65536
assert post('quest',seed=quest_shared,changes=dict.fromkeys(quest_shared,False))['values']==dict.fromkeys(quest_shared,False)
s.edition=2
post(changes={'2054':True},status=400)
assert post()['values']=={}
print('PASS full camp and equipment import, explicit undo, request size and edition isolation')
