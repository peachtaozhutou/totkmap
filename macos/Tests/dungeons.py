"""Drive the same MNG position stream through three isolated WebKit sessions."""
import json, secrets, subprocess, sys, tempfile, time
from pathlib import Path
sys.path.insert(0, 'Sources')
import service as s

s.root = Path(sys.argv[1] if len(sys.argv)>1 else '../王国地图.app/Contents/Resources/Map').resolve()
temp = tempfile.TemporaryDirectory()
s.support = Path(temp.name)
s.sharing = secrets.token_hex(16)
reports = {}
class Probe(s.Handler):
    def do_POST(self):
        if self.path=='/floor-test' and self.auth():
            report=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            reports[report['role']]=report
            return self.reply({})
        return super().do_POST()

    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if code==302 and self.local:
            headers['Location']='/?follow=1'+('&hud=1' if '?' in self.path else '')
        if self.path=='/desktop.js' and code==200:
            body+=b"""
setInterval(()=>{
  if (!window.LIVENAV || !window.TOTK?.map) return;
  const api=TOTK_DUNGEON_LAYER, p=LIVENAV.pos(), role=location.search.includes('hud')?'hud':
    location.search.includes('mobileTest')?'phone':'main';
  fetch('/floor-test',{method:'POST',body:JSON.stringify({
    role,y:p.gz,layer:TOTK.state.layer,z:TOTK.map.getZoom(),band:api.getPlayerBand()?.floor,
    d:api.getActiveDungeon()?.key,f:api.getActiveFloor(),badge:document.getElementById('macInfo')?.textContent
  })});
},200);
"""
        return super().reply(body,code,mime,headers,cache)

class Phone(Probe):
    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if code==302: headers['Location']+='&mobileTest=1'
        return super().reply(body,code,mime,headers,cache)

s.localServer=s.host('127.0.0.1',0)
s.localServer.RequestHandlerClass=Probe
phone=s.host('127.0.0.1',0)
phone.RequestHandlerClass=Phone
# Give the HUD its own non-persistent view and the same local credentials.
clients=[]
try:
    for role in ('main','hud','phone'):
        server,key=(phone,s.sharing) if role=='phone' else (s.localServer,s.secret)
        proc=subprocess.Popen(['out/webtest',role],stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,text=True)
        clients.append(proc)
        proc.stdin.write(f'http://127.0.0.1:{server.server_port}/pair/{key}'+('?hud=1' if role=='hud' else '')+'\n')
        proc.stdin.close()
    for coords,d,f in [
        ('10 130 10',None,None),
        ('-2859 1626 -3006','wind','1F'),('-2859 1590 -3006','wind','B1F'),
        ('1348 -690 -2822','fire','1F'),('1348 -585 -2822','fire','5F'),
        ('3382 1850 -732','water','1F'),('3382 1820 -732','water','B1F'),
        ('-4525 120 3600','thunder','1F'),('-4525 251 3600','thunder','7F'),
        ('-287.83 395 -887.98','castle','1F'),
        # This box overlaps 1F and B1F. Keep the current floor until the next unambiguous hit.
        ('-302.19 405 -986.72','castle','1F'),('-373.35 384 -902.84','castle','B1F'),
        ('-302.19 405 -986.72','castle','B1F'),
        ('-374.67 381 -1044.05','castle','B2F'),('-189.11 350 -1177.5','castle','B3F'),
        ('-189.11 150 -1177.5',None,None)]:
        player=s.player(coords)
        end=time.monotonic()+11
        while time.monotonic()<end:
            assert all(c.poll() is None for c in clients), [c.poll() for c in clients]
            s.last=time.monotonic(),player
            time.sleep(.12)
            if len(reports)==3 and all(r.get('y')==player['gz'] and r.get('d')==d and
                r.get('band')==f and (r['z']==6 if not d else r.get('f')==f and r['z']>=6.5)
                for r in reports.values()) and (not f or f in reports['hud'].get('badge','')):
                break
        else: raise AssertionError((coords,d,f,reports))
        print('PASS main, HUD, phone',d,f,flush=True)
finally:
    for proc in clients:
        if proc.poll() is None: proc.terminate()
        proc.wait()
