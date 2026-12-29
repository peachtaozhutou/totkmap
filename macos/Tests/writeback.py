"""Run from macos/ after building. Only edit temporary copies of the three MNG saves."""
import http.client, json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path
sys.path.insert(0,'Sources')
import service as s

s.root=Path('../王国地图.app/Contents/Resources/Map').resolve()
tmp=tempfile.TemporaryDirectory()
base=Path(tmp.name).resolve()
s.support=base/'support'
s.localServer=s.host('127.0.0.1',0)
phone=s.host('127.0.0.1',0)
s.sharing='phone'

def request(status, body=None, ticket='', mobile=False):
    server=phone if mobile else s.localServer
    c=http.client.HTTPConnection(*server.server_address,timeout=8)
    headers={'Cookie':'mapkey='+(s.sharing if mobile else s.secret),
             'Content-Type':'application/octet-stream','X-Edit-Ticket':ticket}
    try:
        if body is None:
            c.request('GET','/save/edit',headers=headers)
        else:
            c.request('POST','/save/write',body,headers)
        r=c.getresponse()
        payload=r.read()
        assert r.status==status,(r.status,payload[:160])
        return payload,r.getheader('X-Edit-Ticket')
    finally:
        c.close()

editor="""
const fs=require('fs'), vm=require('vm'), ctx=vm.createContext({ArrayBuffer,Uint8Array,DataView,TextDecoder,TextEncoder});
ctx.window=ctx;
vm.runInContext(fs.readFileSync(process.argv[1],'utf8'),ctx);
const open=b=>ctx.SaveWriter.open(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
const input=open(fs.readFileSync(0));
const amount=input.readScalars().values.rupee===12345?12346:12345;
const changed=input.apply({rupee:amount});
if(!changed.ok || !changed.changed || open(changed.bytes).readScalars().values.rupee!==amount) throw Error('writer');
process.stdout.write(changed.bytes);
"""
for s.edition,folder in enumerate(['TOTK','TOTK2','TOTK2/SecondQuest'],1):
    root=s.profiles/folder/'profile/save'
    src=max(root.glob('*/slot_*/progress.sav'),key=lambda p:p.stat().st_mtime_ns)
    original=src.read_bytes()
    s.saveRoot=base/folder/'profile/save'
    dest=s.saveRoot/'test/slot_01/progress.sav'
    dest.parent.mkdir(parents=True)
    shutil.copy2(src,dest)
    s.sync=False
    request(409)
    s.sync=True
    request(404,mobile=True)
    data,key=request(200)
    assert data==original and key
    edited=subprocess.check_output(['node','-e',editor,s.root/'js/save-writer.js'],input=data)
    request(409,edited,'bad')
    request(409,b'bad!'+edited[4:],key)
    s.notify=lambda **d:s.answerWrite('cancel '+d['writeRequest'])
    request(409,edited,key)
    assert dest.read_bytes()==original
    os.utime(dest,None)
    request(409,edited,key)
    os.utime(dest,(time.time()-5,)*2)
    data,key=request(200)
    def changed_during_confirmation(**d):
        os.utime(dest,None)
        s.answerWrite('approve '+d['writeRequest'])
    s.notify=changed_during_confirmation
    request(409,edited,key)
    assert dest.read_bytes()==original
    os.utime(dest,(time.time()-5,)*2)
    data,key=request(200)
    s.notify=lambda **d:s.answerWrite('approve '+d['writeRequest'])
    response,_=request(200,edited,key)
    assert Path(json.loads(response)['backup']).read_bytes()==original
    assert dest.read_bytes()==edited and src.read_bytes()==original
    request(409,edited,key)
    os.utime(dest,(time.time()-5,)*2)
    assert request(200)[0]==edited
    print('PASS',folder,'read, cancel, stale, write, backup, replay, reload')

# Optional WKWebView round trip against the isolated Second Quest copy.
if '--webkit' in sys.argv:
    class Editor(s.Handler):
        def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
            if code==302:
                headers['Location']='/save-edit/editor.html?from=navi'
            if self.path.startswith('/save-edit/save-edit.js') and code==200:
                body+=b"""
let stage=0;
const el=id=>document.getElementById(id);
const report=msg=>window.webkit.messageHandlers.mapStatus.postMessage(msg);
window.addEventListener('error',e=>report({error:e.message}));
setInterval(async ()=>{
  if(stage===0 && !el('btnApply').disabled){
    stage=1;
    el('inRupee').value='23456';
    el('inRupee').dispatchEvent(new Event('input',{bubbles:true}));
    el('btnApply').click();
    if (el('btnWriteBack').hidden) throw Error('missing write button');
    el('btnWriteBack').click();
  }
  if(stage===1 && el('loadMsg').querySelector('.ok')){
    stage=2;
    await new Promise(resolve=>setTimeout(resolve,1300));
    const b=await (await fetch('/save/edit')).arrayBuffer();
    if(SaveWriter.open(b).readScalars().values.rupee!==23456) throw Error('reload failed');
    report({editorVerified:true});
  }
},200);
"""
            return super().reply(body,code,mime,headers,cache)
    s.localServer.RequestHandlerClass=Editor
    url=f'http://127.0.0.1:{s.localServer.server_port}/pair/{s.secret}'
    subprocess.run(['out/webtest'],input=url+'\n',text=True,check=True,timeout=24)
    assert dest.read_bytes()!=edited and src.read_bytes()==original
    print('PASS WebKit editor controls, preview, write and reload')
