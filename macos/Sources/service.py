"""Local map, private game telemetry and explicitly paired mobile companions."""
import http.server, ipaddress, json, math, mimetypes, os, secrets, socket, subprocess, sys, threading, time
from pathlib import Path
from typing import NamedTuple
from urllib.parse import urlsplit, unquote, parse_qs

root = Path(__file__).resolve().parent / "Map"
support = Path.home() / "Library/Application Support/TOTKMapMac"
profiles = Path.home() / "Library/Application Support/MacNativeGames"
edition = 2
saveRoot = profiles / "TOTK2/profile/save"
endpoint = support / "player.sock"
secret = secrets.token_hex(24)
last, goal, sharing, sync = None, None, None, False
lan = None
phoneAudioUntil = 0.0
progress = None
targetLock = threading.Lock()
targetRev = 0

def player(data):
    x, y, z = map(float, data.split())
    if not all(math.isfinite(a) and abs(a) < 100000 for a in (x,y,z)):
        raise ValueError()
    # Both editions construct Player at (0, -0.15, 0) before loading the saved position.
    if x == z == 0 and abs(y)<1:
        raise ValueError("waiting for player spawn")
    return dict(ok=True, gx=x, gy=-z, gz=round(y-105, 3), mx=z, my=x,
                source="MNG Second Quest" if edition==3 else f"MNG NS{edition}", verified=True)

dragon_sample = None
dragon_ids = (('farosh','费罗龙'),('dinraal','奥尔龙'),('naydra','聂尔龙'),('light','白龙'))

def parse_dragons(data):
    values = list(map(float, data.split()))
    if len(values) != 12: raise ValueError()
    result = []
    for i,(key,name) in enumerate(dragon_ids):
        x,h,z = values[3*i:3*i+3]
        if not (abs(x)<=6000 and abs(z)<=6000 and -1000<=h<=3000 and any((x,h,z))):
            raise ValueError()
        zone = 'sky' if key=='light' else ('depths' if h < -80 else 'surface')
        result.append(dict(id=key,name=name,x=x,y=z,z=h,zone=zone))
    return result

def dragons():
    now = time.monotonic()
    pos, sample = last, dragon_sample
    if pos and now-pos[0]<2:
        try: endpoint.with_suffix('.sock.dragons').touch()
        except OSError: pass
        if sample and now-sample[0]<3:
            return dict(ok=True,dragons=sample[1])
    return dict(ok=False,dragons=[])

def receive(sock):
    global last, dragon_sample
    while True:
        data = sock.recv(256)
        try:
            if data.startswith(b'D '):
                dragon_sample = time.monotonic(), parse_dragons(data[2:])
            else:
                last = time.monotonic(), player(data)
        except (ValueError, OverflowError):
            continue

# Only the Mac editor can obtain a ticket. The ordinary /save endpoint remains read-only.
editLock = threading.RLock()
editTicket = None
pendingWrite = None

def editSnapshot():
    if not sync:
        raise ValueError('请先开启地图的存档同步。')
    candidates = [(p.stat().st_mtime_ns,p) for p in saveRoot.glob('*/slot_*/progress.sav')]
    if not candidates:
        raise ValueError('当前版本没有可编辑的存档。')
    stamp, path = max(candidates)
    if (time.time_ns()-stamp < 10**9 or path.resolve()!=path or not path.is_file()
            or not 2307552 <= path.stat().st_size < 16*1024**2
            or sum(t==stamp for t,_ in candidates)!=1):
        raise ValueError('最新存档尚未稳定或无法确定唯一槽位，请退出游戏后重新读取。')
    data = path.read_bytes()
    if path.stat().st_mtime_ns!=stamp or data[:4]!=b'\x04\x03\x02\x01':
        raise ValueError('存档正在变化或格式不正确。')
    return (edition,stamp,path,data)

def checkEdit(ticket, data):
    if not ticket or not editTicket or ticket!=editTicket[0] or editSnapshot()!=editTicket[1]:
        raise ValueError('版本或存档已改变，请重新读取后编辑。')
    _,_,path,old = editTicket[1]
    if len(data)!=len(old) or data[:40]!=old[:40] or data==old:
        raise ValueError('存档长度、文件头异常或没有修改。')
    for i in range(40,len(old)-7,8):
        if old[i:i+4]!=data[i:i+4]:
            raise ValueError('存档字段不匹配。')
        if old[i:i+4]==b'\x14\x71\xdb\xa3':
            if old[i:i+8]!=data[i:i+8]: break
            return path,old
    raise ValueError('存档结构异常。')

def writeCopy(path, data):
    with path.open('xb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    if path.read_bytes()!=data:
        raise OSError('copy verification failed')

def pruneSaveBackups(newest):
    """Keep three successful originals across rotating slots per edition and user."""
    import re
    account = newest.parents[2]
    if account.resolve()!=account:
        return
    candidates=[]
    for path in account.glob('slot_*/*/progress.sav'):
        if (path==newest or path.resolve()!=path or not path.is_file()
                or not re.fullmatch(r'\d{8}-\d{6}-[0-9a-f]{8}',path.parent.name)):
            continue
        candidates.append((path.stat().st_mtime_ns,path))
    for _,path in sorted(candidates,reverse=True)[2:]:
        if path.resolve()==path and list(path.parent.iterdir())==[path]:
            path.unlink()
            path.parent.rmdir()

def writeEdit(ticket, data):
    global pendingWrite, editTicket
    with editLock:
        path,_ = checkEdit(ticket,data)
        if pendingWrite:
            raise ValueError('已有写回请求等待确认。')
        request = secrets.token_hex(16)
        event = threading.Event()
        pendingWrite = [request,event,False]
        selected=str(edition)
    try:
        notify(writeRequest=request,edition=selected,slot=path.parent.name)
        event.wait(90)
        with editLock:
            if not pendingWrite[2]:
                raise ValueError('未确认写回，或游戏正在运行。')
            path,old = checkEdit(ticket,data)
            backup = support/'SaveBackups'/str(edition)/path.relative_to(saveRoot).parent/(time.strftime('%Y%m%d-%H%M%S')+'-'+request[:8])/'progress.sav'
            backup.parent.mkdir(parents=True,exist_ok=False)
            writeCopy(backup,old)
            tmp = path.with_name('.progress-'+request+'.tmp')
            try:
                writeCopy(tmp,data)
                checkEdit(ticket,data)
                os.replace(tmp,path)
                editTicket = None
            finally:
                tmp.unlink(missing_ok=True)
            try:
                pruneSaveBackups(backup)
            except OSError as error:
                print('未清理旧存档备份',error,file=sys.stderr)
            return dict(ok=True,targets=[path.parent.name],backup=str(backup),message='已写回 '+path.parent.name+'，继续编辑请重新读取。')
    finally:
        with editLock:
            pendingWrite = None

def answerWrite(command):
    with editLock:
        if pendingWrite and command in ('approve '+pendingWrite[0], 'cancel '+pendingWrite[0]):
            pendingWrite[2] = command.startswith('approve ')
            pendingWrite[1].set()


# A single worker owns automatic parsing, independent of WKWebView visibility.
# editLock guards the active profile/epoch and publication, never the helper process.
syncEpoch = 0
saveChanged = threading.Event()

def setSync(enabled):
    global sync, syncEpoch, progress
    with editLock:
        if sync != enabled:
            syncEpoch += 1
            progress = None
            sync = enabled
    saveChanged.set()

class SaveFile(NamedTuple):
    stamp: int
    path: Path
    size: int
    inode: int
    changed: int

def newest(folder):
    # Select first, then wait for the newest slot to settle. Never fall back to
    # an older slot just because the latest autosave is still being written.
    files = []
    for path in folder.resolve().glob('*/slot_*/progress.sav'):
        try:
            if path.resolve() != path or not path.is_file():
                continue
            st = path.stat()
            files.append(SaveFile(st.st_mtime_ns, path, st.st_size, st.st_ino, st.st_ctime_ns))
        except OSError:
            continue
    return max(files, default=None)

def stable(item):
    return item is not None and 0 < item.size < 16*1024**2 and time.time_ns()-item.stamp >= 10**9

def latest():
    item = newest(saveRoot) if sync else None
    return (item.stamp, item.path) if stable(item) else None

def parseSave(data):
    helper = root.parent.parent/'MacOS/SaveSummary'
    result = subprocess.run([helper] + (["--quest"] if edition == 3 else []),input=data,stdout=subprocess.PIPE,timeout=12,check=True)
    return json.loads(result.stdout)

def readSummary(folder, item):
    with item.path.open('rb') as f:
        data = f.read(item.size+1)
    if len(data) == item.size and newest(folder) == item:
        return parseSave(data)

def watchSaves():
    global progress
    published = failed = None
    retry = 0
    while True:
        saveChanged.clear()
        with editLock:
            active, epoch, folder = sync, syncEpoch, saveRoot
        if not active:
            saveChanged.wait()
            continue
        key = (epoch, None)
        try:
            item = newest(folder)
            key = (epoch, item)
            if item is None and published is not None:
                with editLock:
                    if syncEpoch == epoch:
                        progress = published = None
            if (stable(item) and item.size >= 1048576 and key != published and
                    (key != failed or time.monotonic() >= retry)):
                summary = readSummary(folder,item)
                if summary is not None:
                    # Never publish an obsolete slot or a result from a previous profile.
                    with editLock:
                        if sync and syncEpoch == epoch and saveRoot == folder and newest(folder) == item:
                            progress = (secrets.token_hex(12), summary, item.path.parent.name)
                            published, failed = key, None
        except (OSError, subprocess.SubprocessError, ValueError) as error:
            if failed != key:
                print('后台存档同步失败，将重试',error,file=sys.stderr)
            failed, retry = key, time.monotonic()+5
        saveChanged.wait(.4)

def startSaveWorker():
    threading.Thread(target=watchSaves,name='save-sync',daemon=True).start()


# A false entry is an explicit undo. Never revive it from an old browser snapshot.
markLock = threading.Lock()
markStores = {}
displayPrefs = {}
markIDs = {}

def markScope():
    return 'quest' if edition == 3 else 'original'

def markState(scope):
    if scope not in markStores:
        path = support / ('shared-marks-' + scope + '.json')
        data = json.loads(path.read_text()) if path.exists() else {'rev':0,'values':{}}
        # Ignore marks saved by releases with a wider sync scope.
        data['values'] = {k:v for k,v in data['values'].items() if k in markIDs[scope]}
        markStores[scope] = data
    return markStores[scope]

def mergeMarks(scope, body):
    if scope not in markIDs:
        filename = 'shared-ids-quest.json' if scope == 'quest' else 'shared-ids.json'
        markIDs[scope] = set(json.loads((root/filename).read_text()))
    allowed = markIDs[scope]
    seed, changes = body.get('seed', []), body.get('changes', {})
    if (not isinstance(seed,list) or not isinstance(changes,dict)
            or any(k not in allowed for k in seed)
            or any(k not in allowed or type(v) is not bool for k,v in changes.items())):
        raise ValueError()
    previous = markState(scope)
    values = dict(previous['values'])
    for k in seed:
        values.setdefault(k, True)
    values.update(changes)
    if values != previous['values']:
        state = {'rev':previous['rev']+1,'values':values}
        path = support / ('shared-marks-' + scope + '.json')
        temp = path.with_suffix('.tmp')
        temp.write_text(json.dumps(state))
        temp.replace(path)
        markStores[scope] = state
    return markStores[scope]

def snapshot(local):
    sample = last
    status = dict(sample[1]) if sample and time.monotonic()-sample[0] < 2 else dict(ok=False)
    with targetLock:
        status.update(target=goal, targetRev=targetRev)
    with markLock:
        scope = markScope()
        status['uiPrefsGen'] = displayPrefs.get(scope, {}).get('updatedAt', 0)
        status['marksRev'] = markStores.get(scope, {}).get('rev', 0)
    shared = progress
    if sync and shared and (local or sharing):
        status['sharedGen'] = shared[0]
    if local:
        status['phoneAudio'] = bool(sharing and time.monotonic() < phoneAudioUntil)
    return status

class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self,*args): pass
    def setup(self):
        super().setup()
        self.connection.settimeout(12)
    def reply(self, body, code=200, mime="application/json", headers=None, cache=False):
        if not isinstance(body, bytes): body = json.dumps(body,allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Cache-Control","private, max-age=86400" if cache else "no-store")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; frame-ancestors 'none'; object-src 'none'")
        for k,v in (headers or {}).items(): self.send_header(k,v)
        self.end_headers()
        self.wfile.write(body)
    def auth(self):
        self.local = self.server is localServer
        addr, port = self.server.server_address
        host = f"{addr}:{port}"
        token = secret if self.local else sharing
        if not token or self.headers.get('Host') != host or self.headers.get('Origin', 'http://'+host) != 'http://'+host:
            return False
        return ('mapkey='+token) in self.headers.get('Cookie','').split('; ')
    def do_POST(self):
        global goal, targetRev
        path = urlsplit(self.path).path
        try:
            size = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            size = 0
        if path=='/save/write':
            if (not self.auth() or not self.local or not 2307552 <= size < 16*1024**2
                    or self.headers.get('Content-Type')!='application/octet-stream'):
                self.close_connection=True
                return self.reply({},403)
            try:
                result=writeEdit(self.headers.get('X-Edit-Ticket'),self.rfile.read(size))
            except ValueError as error:
                return self.reply(dict(error=str(error)),409)
            except OSError:
                return self.reply(dict(error='读取、备份或写入失败，请检查磁盘空间和权限。'),500)
            return self.reply(result)
        if (not self.auth() or path not in ('/target', '/shared-marks', '/ui-prefs')
                or not 0 < size <= (8192 if path == '/target' else 96*1024 if path == '/shared-marks' else 2**21)):
            self.close_connection = True
            return self.reply({}, 403)
        try:
            d = json.loads(self.rfile.read(size))
            if not isinstance(d, dict): raise ValueError()
            json.dumps(d, allow_nan=False)
            if path == '/ui-prefs':
                prefs = d.get('data')
                allowed = {'selectedByLayer','taskSel','matTab','matSelected','layer','showNames',
                           'showTaskNames','areaOn','doneMode','hideDoneTypes','adv'}
                if not isinstance(prefs,dict) or not prefs.keys() <= allowed: raise ValueError()
                with markLock:
                    if not self.auth(): return self.reply({},403)
                    scope = markScope()
                    rev = displayPrefs.get(scope, {}).get('updatedAt',0) + 1
                    displayPrefs[scope] = dict(ok=True, updatedAt=rev, data=prefs)
                return self.reply(dict(ok=True, updatedAt=rev))
            if path == '/shared-marks':
                with markLock:
                    if not self.auth() or d.get('scope') != markScope():
                        return self.reply({},403)
                    try:
                        result = mergeMarks(d['scope'], d)
                    except OSError:
                        return self.reply({},503)
                return self.reply(result)
            value = None
            if d.get('clear') is not True:
                for k in ('x','y','z'):
                    if k == 'z' and d.get(k) is None: continue
                    if type(d[k]) not in (float,int) or abs(d[k]) > 100000: raise ValueError()
                if d.get('layer') not in (None,18,19,20): raise ValueError()
                for k in ('name','type','id'):
                    v = d.get(k)
                    if v is not None and (type(v) not in (str,int) or len(str(v))>256
                            or any(c in str(v) for c in '<>')): raise ValueError()
                value = {k:d.get(k) for k in ('x','y','z','name','layer','id','type')}
            with targetLock:
                if not self.auth(): return self.reply({},403)
                goal = value
                targetRev += 1
            self.reply({'ok':True})
        except (ValueError, KeyError, TypeError, OverflowError, RecursionError):
            self.reply({},400)
    def do_GET(self):
        path=unquote(urlsplit(self.path).path)
        valid=self.auth()
        token=secret if self.local else sharing
        if token and path == '/pair/'+token:
            return self.reply(b'',302,headers={'Location':'/' if self.local else '/?follow=1',
                'Set-Cookie':'mapkey='+token+'; HttpOnly; SameSite=Lax; Path=/'})
        if not valid: return self.reply({},403)
        if path=='/completion':
            with editLock:
                if not self.auth(): return self.reply({},403)
                shared = progress if sync else None
            if not shared: return self.reply({},404)
            result = dict(shared[1],gen=shared[0])
            if self.local: result['save'] = shared[2]
            return self.reply(result)
        if path=='/dragons': return self.reply(dragons())
        if path=='/pos':
            global phoneAudioUntil
            if not self.local and parse_qs(urlsplit(self.path).query).get('phoneAudio') == ['1']:
                phoneAudioUntil = time.monotonic() + 3
            return self.reply(snapshot(self.local))
        if path=='/save/edit' and self.local:
            global editTicket
            try:
                with editLock:
                    loaded=editSnapshot()
                    ticket=secrets.token_hex(24)
                    editTicket=(ticket,loaded)
                return self.reply(loaded[3],mime='application/octet-stream',headers={'X-Edit-Ticket':ticket})
            except (OSError,ValueError):
                return self.reply({},409)
        if path=='/save' and self.local:
            f=latest()
            if f:
                try: return self.reply(f[1].read_bytes(),mime='application/octet-stream',headers={'X-Save-Slot':f[1].parent.name})
                except OSError: pass
            return self.reply({},404)
        if path=='/ui-prefs':
            with markLock:
                if not self.auth(): return self.reply({},403)
                prefs = displayPrefs.get(markScope(), {})
            return self.reply(prefs)
        if path in ('/manual-marks','/progress','/hud/config'): return self.reply({})
        if path=='/': path='/index.html'
        try:
            file=(root / path.lstrip('/')).resolve()
            if not file.is_relative_to(root) or not file.is_file() or file.name.startswith('.') or file.name=='sw.js':
                return self.reply({},404)
            mime=mimetypes.guess_type(file)[0] or 'application/octet-stream'
            if file.suffix=='.js': mime='application/javascript'
            data = file.read_bytes()
            if file == root/'index.html':
                with markLock:
                    if not self.auth(): return self.reply({},403)
                    data = data.replace(b'__MARK_SCOPE__', markScope().encode())
                    if edition == 3:
                        scripts = ('quest-data', 'quest-markers', 'quest-guide-data', 'quest-guide',
                                   'quest-patrols', 'quest-forts', 'gear-removal')
                        data = data.replace(b'<!--QUEST_POINTS-->', ''.join(
                            f'<script src="{name}.js"></script>' for name in scripts).encode())
            return self.reply(data, mime=mime,cache=path.startswith(('/tiles_obj/','/assets/')))
        except (OSError, ValueError): return self.reply({},404)

class Server(http.server.ThreadingHTTPServer):
    request_queue_size=80
    def handle_error(self,request,client_address):
        if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionResetError,TimeoutError)):
            super().handle_error(request,client_address)
def host(address, port):
    server = Server((address,port),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server
def notify(**args): print(json.dumps(args),flush=True)
def closeLAN():
    global lan,sharing,phoneAudioUntil
    phoneAudioUntil=0.0
    sharing=None
    if lan: lan.shutdown();lan.server_close();lan=None

if __name__=='__main__':
    os.umask(0o077)
    support.mkdir(parents=True,exist_ok=True,mode=0o700)
    localServer=host('127.0.0.1',18766)
    sock=socket.socket(socket.AF_UNIX,socket.SOCK_DGRAM)
    endpoint.unlink(missing_ok=True)
    sock.bind(str(endpoint))
    threading.Thread(target=receive,args=(sock,),daemon=True).start()
    startSaveWorker()
    notify(url='http://127.0.0.1:18766/pair/'+secret)
    try:
        for line in sys.stdin:
            cmd=line.strip()
            if cmd=='stop':break
            if cmd.startswith(('approve ','cancel ')):
                answerWrite(cmd)
            if cmd in ('edition 1','edition 2','edition 3'):
                if (edition==3) != (cmd=='edition 3'):
                    closeLAN()
                    secret = secrets.token_hex(24)
                    with targetLock:
                        goal=None
                        targetRev+=1
                with editLock, markLock:
                    setSync(False)
                    editTicket=None
                    edition = int(cmd[-1])
                    saveRoot = profiles / {1:'TOTK',2:'TOTK2',3:'TOTK2/SecondQuest'}[edition] / 'profile/save'
                last = dragon_sample = None
                notify(selected=str(edition),pair='http://127.0.0.1:18766/pair/'+secret)
            if cmd=='sync':
                setSync(True)
                f=newest(saveRoot)
                notify(slot=f.path.parent.name if f else '')
            if cmd=='nosync':
                with editLock:
                    setSync(False)
                    editTicket=None
            if cmd=='unshare':closeLAN()
            if cmd.startswith('share '):
                closeLAN()
                try:
                    ip=ipaddress.IPv4Address(cmd.split()[1])
                    if not ip.is_private or ip.is_loopback: raise ValueError()
                    lan=host(str(ip),0)
                    sharing=secrets.token_hex(16)
                    notify(link=f'http://{ip}:{lan.server_port}/pair/{sharing}')
                except (OSError,ValueError):notify(error='LAN')
    finally:
        closeLAN()
        endpoint.unlink(missing_ok=True)
