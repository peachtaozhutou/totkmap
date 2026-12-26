"""Exercise edition transitions with a temporary home, profiles and port."""
from pathlib import Path
import http.client,json,os,subprocess,sys,tempfile,time
from urllib.parse import urlsplit

with tempfile.TemporaryDirectory(dir='/tmp') as d:
    base=Path(d)
    service=base/'service.py'
    service.write_text(Path('Sources/service.py').read_text().replace(
        "host('127.0.0.1',18766)","host('127.0.0.1',0)").replace(
        "18766/pair/","%d/pair/'%localServer.server_port+'"))
    profiles=base/'Library/Application Support/MacNativeGames'
    def save(folder):
        f=profiles/folder/'profile/save/test/slot_01/progress.sav'
        f.parent.mkdir(parents=True)
        f.write_text(folder)
        os.utime(f,(time.time()-30,)*2)
    save('TOTK2')
    proc=subprocess.Popen([sys.executable,service],env=dict(os.environ,HOME=d),
                          text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    def command(cmd):
        print(cmd,file=proc.stdin,flush=True)
        return json.loads(proc.stdout.readline())
    try:
        port=urlsplit(json.loads(proc.stdout.readline())['url']).port
        def request(token,status):
            c=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
            c.request('GET','/save',headers={'Cookie':'mapkey='+token})
            r=c.getresponse()
            assert r.status==status,r.status
            return r.read()
        def switch(n):
            return command('edition '+str(n))['pair'].split('/')[-1]
        vanilla=switch(2)
        assert command('sync')['slot']=='slot_01'
        assert request(vanilla,200)==b'TOTK2'
        quest=switch(3)
        request(vanilla,403)
        assert not command('sync')['slot']
        request(quest,404)
        save('TOTK2/SecondQuest')
        assert request(quest,200)==b'TOTK2/SecondQuest'
        vanilla=switch(2)
        request(quest,403)
        request(vanilla,404)
        assert command('sync')['slot']=='slot_01'
        assert request(vanilla,200)==b'TOTK2'
        print('PASS separate quest profile, no fallback, reset and token revocation')
    finally:
        proc.stdin.close()
        proc.wait(timeout=5)
