import sys,subprocess as sp,tempfile,os,json,socket,http.client,time
from pathlib import Path
sys.path.insert(0,'Sources')
import service as s
s.root=Path('../王国地图.app/Contents/Resources/Map').resolve()
for s.edition in (1,2):
    try:
        s.player("0 -0.15 0")
    except ValueError: pass
    else: raise AssertionError("load placeholder published")
    assert s.player("369.118 2321.242 1563.505")["source"]==f"MNG NS{s.edition}"
s.localServer=s.host('127.0.0.1',0)
s.sharing='test'
lan=s.host('127.0.0.1',0)
def req(url,code=200,server=s.localServer,body=None,key=None):
    h=http.client.HTTPConnection(*server.server_address)
    h.request('POST' if body else 'GET',url,body,{'Cookie':'mapkey='+(key if key!=None else s.secret if server==s.localServer else s.sharing)})
    r=h.getresponse()
    assert r.status==code,(url,r.status)
    return r.read()
req('/',403,key='')
req('/pair/'+s.secret,302,key='')
req('/ui-prefs',403,lan,'{}',key='')
req('/ui-prefs',400,lan,'{"data":{"doneIds":[]}}')
for src,dst,on in [(s.localServer,lan,True),(lan,s.localServer,False)]:
    rev=json.loads(req('/ui-prefs',server=src,body=json.dumps({'data':{'areaOn':on}})))['updatedAt']
    assert json.loads(req('/pos',server=dst))['uiPrefsGen']==rev
    assert json.loads(req('/ui-prefs',server=dst))['data']=={'areaOn':on}
s.edition=3
assert json.loads(req('/ui-prefs'))=={}
s.edition=2
req('/')
req('/save',404)
with tempfile.TemporaryDirectory(dir='/tmp') as d:
    p=Path(d)/'Library/Application Support/TOTKMapMac/player.sock'
    p.parent.mkdir(parents=True)
    a=socket.socket(socket.AF_UNIX,socket.SOCK_DGRAM)
    a.bind(str(p));a.settimeout(3)
    sp.run(['clang','Tests/sample.c','-o',d+'/sample'],check=True)
    sp.run([d+'/sample'],env=dict(os.environ,HOME=d),check=True)
    s.last=time.monotonic(),s.player(a.recv(256))
    v=json.loads(req('/pos'))
    assert [v[k] for k in ['gx','gy','gz','mx','my']]==[42,350,100,-350,42]
    req('/target',body='{"x":1,"y":2}')
    assert json.loads(req('/pos',server=lan))['target']['x']==1
    req('/target',403,lan,'{"clear":true}',key='')
    req('/target',400,lan,'{"x":1,"y":2,"layer":99}')
    req('/target',200,lan,'{"x":1,"y":2,"name":"phone","layer":20}')
    assert json.loads(req('/pos'))['target']['name']=='phone'
    req('/target',200,lan,'{"clear":true}')
    assert json.loads(req('/pos'))['target'] is None
    req('/completion',403,lan,'{}')
    req('/completion',404,lan)
    s.last=(time.monotonic()-10,s.last[1])
    assert not json.loads(req('/pos'))['ok']
s.sync=True
req('/save',404,lan)
assert 'progressGen' not in json.loads(req('/pos',server=lan))
if "--save" in sys.argv and s.latest():
    assert req('/save')==s.latest()[1].read_bytes()
    sp.run(['node','Tests/save.js',s.latest()[1]],check=True)
print('PASS')
