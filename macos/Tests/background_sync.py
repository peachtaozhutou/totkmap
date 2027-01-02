"""Phone-only progress from real save copies, without any desktop or HUD client."""
import argparse, http.client, json, os, secrets, subprocess, sys, tempfile, threading, time
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument('app',nargs='?',type=Path,default=Path('../王国地图.app'))
parser.add_argument('--webkit',action='store_true')
args=parser.parse_args()
app=args.app.resolve()
sys.path.insert(0,str(app/'Contents/Resources'))
import service as s

s.localServer = s.host('127.0.0.1',0)
phone = s.host('127.0.0.1',0)
s.sharing = secrets.token_hex(16)

# Optional non-persistent WebKit at phone dimensions. Never create a desktop web view.
class Phone(s.Handler):
    def reply(self,body,code=200,mime="application/json",headers=None,cache=False):
        if self.path=='/desktop.js' and code==200:
            body+=b"""
const apply = TOTK_APP.applySaveSummary;
TOTK_APP.applySaveSummary = function(data) {
  apply(data);
  fetch('/rendered', {method:'POST',body:JSON.stringify({
    gen:data.gen, ids:Object.keys(TOTK.state.saveDone), locations:TOTK.state.visitedLocations
  })});
};
"""
        super().reply(body,code,mime,headers,cache)

    def do_POST(self):
        if self.path=='/rendered' and self.auth():
            report=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            rendered[report['gen']]=(time.monotonic(),report)
            return self.reply({})
        super().do_POST()

rendered={}
phone.RequestHandlerClass=Phone

def assertRendered(gen,summary):
    deadline=time.monotonic()+12
    while gen not in rendered and time.monotonic()<deadline:
        time.sleep(.03)
    at,row=rendered[gen]
    assert set(row['ids'])==set(summary['doneIds'])
    assert row['locations']==summary['visitedLocations']
    return at


def get(path, status=200, method='GET'):
    client = http.client.HTTPConnection(*phone.server_address,timeout=4)
    try:
        client.request(method,path,headers={'Cookie':'mapkey='+s.sharing})
        response = client.getresponse()
        assert response.status == status,(path,response.status)
        return json.loads(response.read())
    finally:
        client.close()

def waitNew(previous):
    start=time.monotonic()
    while time.monotonic()-start<8:
        pos=get('/pos')
        assert 'progressGen' not in pos and 'publishProgress' not in pos
        if pos.get('sharedGen') not in (None,previous):
            result=get('/completion')
            assert result.pop('gen')==pos['sharedGen']
            fields={'counts','doneIds','questDone','visitedLocations','dungeonDone','worldXP','version'}
            if s.edition==3:
                fields.add('forts')
                assert len(result['forts'])==6
            assert set(result)==fields
            return pos['sharedGen'],result,time.monotonic()-start
        time.sleep(.08)
    raise AssertionError('no new snapshot')

def write(slot,data):
    file=s.saveRoot/'test'/slot/'progress.sav'
    file.parent.mkdir(parents=True,exist_ok=True)
    tmp=file.with_suffix('.tmp')
    tmp.write_bytes(data)
    tmp.replace(file)
    return file

with tempfile.TemporaryDirectory() as tmp:
    s.support=Path(tmp).resolve()
    s.startSaveWorker()
    get('/save',404)
    get('/completion',403,'POST')
    for edition,folder in enumerate(('TOTK','TOTK2','TOTK2/SecondQuest'),1):
        files=sorted((s.profiles/folder/'profile/save').glob('*/slot_*/progress.sav'),
                     key=lambda p:p.stat().st_mtime_ns)
        assert files, 'Requires a local save for '+folder
        first,second=files[0].read_bytes(),files[-1].read_bytes()
        s.edition=edition
        s.saveRoot=Path(tmp).resolve()/folder
        original=write('slot_00',first)
        os.utime(original,(time.time()-5,)*2)
        s.setSync(True)
        gen,summary,initial=waitNew(None)
        assert summary==s.parseSave(first)
        client=None
        try:
            if args.webkit:
                client=subprocess.Popen(['out/webtest','phone'],stdin=subprocess.PIPE,text=True)
                client.stdin.write(f'http://127.0.0.1:{phone.server_port}/pair/{s.sharing}\n')
                client.stdin.close()
                assertRendered(gen,summary)
            # Partially written file must not displace the last successful publication.
            write('slot_01',second[:128])
            time.sleep(1.5)
            assert get('/completion')['gen']==gen
            start=time.monotonic()
            write('slot_01',second)
            gen2,updated,latency=waitNew(gen)
            assert updated==s.parseSave(second)
            assert get('/pos')['sharedGen']==gen2
            if args.webkit:
                elapsed=assertRendered(gen2,updated)-start
                print('Phone WebKit',folder,'%.2fs'%elapsed,flush=True)
                assert elapsed<3
            assert 1 <= latency < 3,(folder,latency)
            print('PASS',folder,'no desktop, first %.2fs, updated %.2fs, markers %d -> %d' %
                  (initial,latency,len(summary['doneIds']),len(updated['doneIds'])),flush=True)
        finally:
            if client:
                client.terminate()
                client.wait(timeout=5)
        s.setSync(False)
        assert 'sharedGen' not in get('/pos')
        get('/completion',404)
    # Switch while an old parse is in flight.
    entered,release=threading.Event(),threading.Event()
    parse=s.parseSave
    def delayed(data):
        entered.set()
        assert release.wait(5)
        return parse(data)
    s.parseSave=delayed
    s.setSync(True)
    assert entered.wait(3)
    s.setSync(False)
    s.edition=2
    s.saveRoot=Path(tmp).resolve()/'fresh'
    s.setSync(True)
    release.set()
    time.sleep(1)
    get('/completion',404)
    assert 'sharedGen' not in get('/pos')
    s.setSync(False)
    print('PASS disabled sync, stale result discarded, private save endpoints')
