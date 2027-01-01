"""Test real completion sync and simulated navigation with isolated WebKit clients."""
import os, secrets, subprocess, sys, time, tempfile
from pathlib import Path
sys.path.insert(0, 'Sources')
import service as s

s.root = (Path(os.environ.get('MAP_TEST_APP','../王国地图.app'))/'Contents/Resources/Map').resolve()
tmp = tempfile.TemporaryDirectory()
s.support = Path(tmp.name)
s.edition = int(sys.argv[1]) if len(sys.argv)>1 else 2
s.saveRoot = s.profiles / {1:'TOTK',2:'TOTK2',3:'TOTK2/SecondQuest'}[s.edition] / 'profile/save'
s.setSync(True)
s.startSaveWorker()
assert s.latest(), 'Requires a local MNG save'
s.localServer = s.host('127.0.0.1', 0)
s.sharing = secrets.token_hex(16)
phone = s.host('127.0.0.1', 0)

class Phone(s.Handler):
    def do_POST(self):
        if self.path == '/test-locations' and self.auth():
            phone.report = s.json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            return self.reply({})
        return super().do_POST()

    def reply(self, body, code=200, mime='application/json', headers=None, cache=False):
        if self.path == '/desktop.js' and code == 200:
            body += """
let sent = false;
setInterval(() => {
  if (!sent && window.LIVENAV?.pos().located && window.macSlot === 'mobile' &&
      Object.keys(TOTK.state.save || {}).length) {
    if (!Array.isArray(TOTK.state.visitedLocations)) return;
    fetch('/test-locations',{method:'POST',body:JSON.stringify({
      locations:TOTK.state.visitedLocations,
      forgeFlags:TOTK_EXPLORE_SAVE_MAP.forgeConstructs,
      stewardIds:Object.keys(TOTK_EXPLORE_SAVE_MAP.stewardConstructs),
      otherIds:Object.keys(TOTK_EXPLORE_SAVE_MAP.otherConstructs),
      others:Object.keys(TOTK_EXPLORE_SAVE_MAP.otherConstructs).filter(id=>TOTK.state.done[id]),
      stewards:TOTK_MARKERS.filter(m=>m.full==='魔像-管家魔像' && TOTK.state.done[m.id]).map(m=>String(m.id)),
      refineries:Object.keys(TOTK_EXPLORE_SAVE_MAP.crystalRefineries).filter(id=>TOTK.state.done[id]),
      forges:Object.keys(TOTK_EXPLORE_SAVE_MAP.forgeConstructs).filter(id=>TOTK.state.done[id])
    })});
    sent = LIVENAV.navigate({x:300,y:300,layer:18,name:'from phone'});
  }
}, 250);
""".encode()
        return super().reply(body, code, mime, headers, cache)

phone.RequestHandlerClass = Phone
clients = []
for server, token in [(s.localServer, s.secret), (phone, s.sharing)]:
    client = subprocess.Popen(['out/webtest','--save'], stdin=subprocess.PIPE, text=True)
    clients.append(client)
    client.stdin.write(f'http://127.0.0.1:{server.server_port}/pair/{token}\n')
    client.stdin.close()
t = time.monotonic()
while any(client.poll() is None for client in clients):
    height = [225,2105,-600][int((time.monotonic()-t)/4)%3]
    s.last = time.monotonic(), s.player(f'42 {height} -350')
    time.sleep(.2)
assert s.progress and s.goal and s.goal['name'] == 'from phone'
assert s.displayPrefs[s.markScope()]['data']['selectedByLayer'] is not None
assert phone.report['locations'] == s.progress[1]['visitedLocations']
flags=phone.report['forgeFlags']
assert len(flags)==11
expected={key for key,flag in flags.items() if flag in phone.report['locations']}
assert expected==set(phone.report['forges'])==set(flags).intersection(s.progress[1]['doneIds'])
print('Forge Construct sync',s.edition,len(expected))
refineries={'2110','8742','8721','8791'}
assert set(phone.report['refineries'])==refineries.intersection(s.progress[1]['doneIds'])
print('Crystal Refinery sync',s.edition,phone.report['refineries'])
stewards=phone.report['stewardIds']
automatic=set(stewards) | {'8742','8791'}
assert len(automatic)==25
assert set(phone.report['stewards'])==automatic.intersection(s.progress[1]['doneIds'])
print('Steward sync',s.edition,len(phone.report['stewards']))
others=phone.report['otherIds']
assert len(others)==17
assert set(phone.report['others'])==set(others).intersection(s.progress[1]['doneIds'])
print('Other construct sync',s.edition,len(phone.report['others']))
assert all(client.returncode == 0 for client in clients)
print('PASS', {k:len(v) for k,v in s.progress[1].items() if v is not None})
