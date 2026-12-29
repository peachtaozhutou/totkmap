from pathlib import Path
import re, tempfile, plistlib, shutil, subprocess, sys, os
base=Path(__file__).resolve().parent
os.chdir(base)
app=base.parent/'王国地图.app'
out=base/'out'
out.mkdir(exist_ok=True)
subprocess.check_call([sys.executable, "icon.py"])
import rails
rails.generate()
stage=Path(tempfile.mkdtemp(dir=out))/'王国地图.app'
mac=stage/'Contents/MacOS'
res=stage/'Contents/Resources'
for d in (mac,res): d.mkdir(parents=True,exist_ok=True)
run=subprocess.check_call
run(['swiftc','-swift-version','5','-O','-module-cache-path','out/modules','Sources/main.swift','-o',mac/'KingdomMap'])
if not (res/'Map').exists():
    shutil.copytree('../app',res/'Map',ignore=shutil.ignore_patterns('.DS_Store','update','sw.js'))
for rel in ['index.html','js/live.js','js/app.js','js/hud-sync.js','js/dragon-layer.js']:
    s=Path('../app',rel).read_text()
    if rel=='index.html':
        s=s.replace("if ('serviceWorker' in navigator)",'if (false)').replace('</body>','<script src="audio-route.js"></script><script src="desktop.js"></script></body>')
    s=s.replace("'http://127.0.0.1:8766'","location.origin").replace("'http://127.0.0.1:8766/progress?", "'/progress?")
    if rel=='js/dragon-layer.js':
        # Drop expired markers even when freshness elapsed between two polls.
        old='if (wasLive && !isLiveFresh()) render();'
        assert s.count(old)==2
        s=s.replace(old,"if (liveData && !isLiveFresh()) { liveData=null; if (activeCard?.mode==='live') closeCard(); render(); }")
        s=s.replace('LIVE_STALE_MS = 8000','LIVE_STALE_MS = 3000')
        s=s.replace("龙的轨迹 · ' + esc", "' + (isLive ? '实时定位' : '静态轨迹') + ' · ' + esc")
    if rel=='js/hud-sync.js':
        s=s.replace('http://127.0.0.1:8766/hud/config','/hud/config')
    if rel=='js/live.js':
        s=s.replace("        lsSet(LS_FOLLOW, '1');","        if (!_sp.has('hud')) lsSet(LS_FOLLOW, '1');",1) if s.count("        lsSet(LS_FOLLOW, '1');")==1 else s.replace("follow = true;\n        lsSet(LS_FOLLOW, '1');","follow = true;\n        if (!_sp.has('hud')) lsSet(LS_FOLLOW, '1');")
    if rel == 'js/live.js':
        assert s.count("'/pos?t=' + Date.now()")==3
        s=s.replace("'/pos?t=' + Date.now()", "'/pos?t=' + Date.now() + window.mapAudioQuery()")
        s=s.replace("pos.online = reachable;", "window.routeMapAudio(p); pos.online = reachable;")
        # Plug into the existing position poll and save decoder, without a second timer.
        for old,new in [
            ("if (p && typeof p.progressGen", "window.syncCompletion?.(p);\n    if (p && typeof p.progressGen"),
            ("_app.applyAutoSave(parsed, window.TOTKSaveParser.collect(parsed), o.slot);",
             "const counts = window.TOTKSaveParser.collect(parsed);\n"
             "              _app.applyAutoSave(parsed, counts, o.slot);\n"
             "              window.cacheCompletion?.(p.progressGen, parsed, counts);"),
            ("var target = null;", "var target = null, remoteRev = -1;"),
            ("if (!target || Math.abs(target.x", "if (remoteRev !== p.targetRev || !target || Math.abs(target.x"),
            ("target = p.target;", "target = p.target; remoteRev = p.targetRev;"),
            ("body: JSON.stringify(body)\n    }).catch(function () {});",
             "body: JSON.stringify(body)\n    }).then(r => { if (!r.ok) throw Error(); }).catch(() => toast('目标同步失败，请检查共享连接'));"),
        ]:
            if s.count(old)!=1: raise RuntimeError('Unexpected live.js: '+old)
            s=s.replace(old,new)
    (res/'Map'/rel).write_text(s)
import json
memories=json.JSONDecoder().raw_decode((res/'Map/voice-memories/vm-data.js').read_text().split('window.TOTK_VM_DATA = ',1)[1])[0]
markers=json.JSONDecoder().raw_decode((res/'Map/data/markers.js').read_text().split('window.TOTK_MARKERS = ',1)[1])[0]
# Use the same flags as location discovery, without adding to the discovery total.
# Map x/y correspond to Leaflet lat/lng. Match by layer as well as coordinates.
locations=json.JSONDecoder().raw_decode((res/'Map/data/locations_index.js').read_text().split('window.TOTK_LOCATIONS_INDEX = ',1)[1])[0]
forge_flags={(loc['layer'],loc['lat'],loc['lng']):loc['h'] for loc in locations
             if loc['id'].endswith(' (Forge Construct)')}
forges={str(m['id']):forge_flags[m['layer'],m['x'],m['y']] for m in markers
        if m.get('full')=='魔像-制炼魔像'}
if len(forge_flags)!=11 or len(forges)!=11 or len(set(forges.values()))!=11:
    raise ValueError('Expected 11 unique Forge Construct markers and save flags')
# The attendant and refinery share a position but have separate GameData flags.
# HaveTalked.Npc_Zonau_Golem_Servant_{BaseCamp_01,FirstIsland_22}
attendants={'IsAccessed_BatteryExchangeObj_BaseCamp':'0x9447b5c9',
            'IsAccessed_BatteryExchangeObj_FirstSkyIsland':'0x84337991'}
refineries={}
for loc in locations:
    if not loc['id'].endswith(' (Crystal Refinery)'): continue
    talk=attendants[loc['id'].split()[0]]
    for kind,flag in [('特殊NPC-电池制造机',loc['h']),('魔像-管家魔像',talk)]:
        marker,=[m for m in markers if m.get('full')==kind and
                 (m['layer'],m['x'],m['y'])==(loc['layer'],loc['lat'],loc['lng'])]
        refineries[str(marker['id'])]=flag
if len(refineries)!=4 or len(set(refineries.values()))!=4:
    raise ValueError('Expected two Crystal Refineries and their two attendants')
# Additional HaveTalked.Npc_Zonau_Golem_Servant_* flags, matched by layer and position.
# Exclude MainField0001 (no dialogue flag) and the three shared FirstIsland_10 sites.
steward_flags={
    (19, 1956.28, -812.74): '0xd431985e',  # Minus0021
    (19, 2911.47, -3830.18): '0xe3f43f6d',  # Minus0002
    (19, -1864.33, -3471.46): '0x96f4c964',  # Minus0005
    (19, 1928.65, -808.44): '0x0306313e',  # Minus0001
    (18, 1908.7, 944.5): '0x8bbe3757',  # Shrine_00
    (18, 520.23, 2399.95): '0x0baaea9b',  # Shrine_01
    (19, -1884.26, -3480.97): '0xcba3e2eb',  # Minus0025
    (19, 2472.19, -3207.99): '0x035bbb75',  # Minus0003
    (19, 2945.48, -3848.86): '0xa3d83b51',  # Minus0022
    (19, -2395.51, 1639.75): '0xacab9d10',  # Minus0006
    (19, 1229.32, 1795.7): '0x44684120',  # Minus0008
    (19, 3339.68, 2945.76): '0x0ba4eb21',  # Minus0010
    (19, -1580.83, 3987.67): '0x00c8c7f8',  # Minus0007
    (19, -562.49, 3296.99): '0x117ff1a0',  # Minus0004
    (19, -594.22, 3256.12): '0x9f76622d',  # Minus0024
    (19, 2207.73, 3561.93): '0x7b9edc39',  # Minus0009
    (20, -2014.17, 231.18): '0xfcb06c47',  # SkyIsland0002
    (20, -780.38, -2335.06): '0xf46eba11',  # SkyIsland0001
    (20, 808.34, 4474.33): '0x495a96f9',  # SkyIsland0003
    (20, 1310.45, 449.86): '0x87b35ae2',  # FirstIsland_00
    (20, 1027.74, 441.31): '0x3aa371e4',  # FirstIsland_11
    (20, 1282.09, 508.46): '0x676a2fb8',  # FirstIsland_19
    (20, 800.44, 453.67): '0x74f20fe4',  # FirstIsland_20
}
stewards={str(m['id']):steward_flags[pos] for m in markers
          if m.get('full')=='魔像-管家魔像' and
          (pos:=(m['layer'],m['x'],m['y'])) in steward_flags}
if len(stewards)!=23 or len(set(stewards.values()) | set(refineries.values()))!=27:
    raise ValueError('Expected 23 additional independent Steward Construct flags')
# HaveTalked.Npc_Zonau_Golem_Servant_* for the six other construct roles.
# Mineru has no unique dialogue flag for the Spirit Temple marker.
other_flags={
    ('魔像-管理魔像', 19, 2122.85, 868): '0xb7ee00d0',  # ZonauChallenge_00
    ('魔像-锻造魔像', 19, 3375.75, 1356.91): '0x02153694',  # ZonauChallenge_01
    ('魔像-采矿魔像', 19, 3367.41, 1334): '0x9e26b7d5',  # ZonauChallenge_02
    ('魔像-猎人魔像', 20, 1088.35, 167.16): '0xb165bf49',  # FirstIsland_02
    ('魔像-料理魔像', 20, 1173.8, 115.97): '0xdc6b1be4',  # FirstIsland_03
    ('魔像-猎人魔像', 20, 1545.34, 421.7): '0x80b3d234',  # FirstIsland_04
    ('魔像-木匠魔像', 20, 1560.07, 291.61): '0x133bd068',  # FirstIsland_06
    ('魔像-木匠魔像', 20, 1682.22, 434.24): '0xc75bd335',  # FirstIsland_07
    ('魔像-采矿魔像', 20, 1646.29, 475.1): '0x3ee9fb8f',  # FirstIsland_08
    ('魔像-木匠魔像', 20, 1548.55, 296.02): '0xad0971b8',  # FirstIsland_12
    ('魔像-木匠魔像', 20, 1262.95, 767.71): '0xa39b596d',  # FirstIsland_13
    ('魔像-木匠魔像', 20, 1554.09, 296.72): '0xe579f70e',  # FirstIsland_14
    ('魔像-采矿魔像', 20, 1641.84, 430.55): '0xef4e64aa',  # FirstIsland_15
    ('魔像-采矿魔像', 20, 1665.27, 487.15): '0x1a52e0d2',  # FirstIsland_16
    ('魔像-猎人魔像', 20, 1624.73, 602.4): '0x2f61265f',  # FirstIsland_17
    ('魔像-木匠魔像', 20, 1364.99, 632.53): '0x8627adb0',  # FirstIsland_18
    ('魔像-木匠魔像', 20, 979.68, 158.26): '0x35030ff9',  # FirstIsland_23
}
others={str(m['id']):other_flags[key] for m in markers
        if (key:=(m.get('full'),m['layer'],m['x'],m['y'])) in other_flags}
if len(others)!=17 or len(set(others.values()))!=17:
    raise ValueError('Expected 17 additional independent construct dialogue flags')
with (res/'Map/data/explore_save_map.js').open('a') as mapping:
    mapping.write('\nwindow.TOTK_EXPLORE_SAVE_MAP.forgeConstructs = '+json.dumps(forges)+';\n')
    mapping.write('window.TOTK_EXPLORE_SAVE_MAP.crystalRefineries = '+json.dumps(refineries)+';\n')
    mapping.write('window.TOTK_EXPLORE_SAVE_MAP.stewardConstructs = '+json.dumps(stewards)+';\n')
    mapping.write('window.TOTK_EXPLORE_SAVE_MAP.otherConstructs = '+json.dumps(others)+';\n')
constructs=[str(m['id']) for m in markers if m.get('full','').startswith('魔像-')]
assert constructs and memories
(res/'Map/shared-ids.json').write_text(json.dumps(constructs+[m['id'] for m in memories]))
shutil.copyfile('Sources/shared-marks.js',res/'Map/shared-marks.js')
def patch_map(file,old,new,count=1):
    path=res/'Map'/file
    text=path.read_text()
    if text.count(old)!=count: raise RuntimeError('Unexpected '+file+': '+old)
    path.write_text(text.replace(old,new))
editor='save-edit/save-edit.js'
patch_map(editor,"var NAVI = 'http://127.0.0.1:8766';","var NAVI = location.origin;")
patch_map(editor,'function loadFromArrayBuffer(buf, source) {','function loadFromArrayBuffer(buf, source, ticket) {')
patch_map(editor,'state.source = source;',"""state.source = source;
    state.editTicket = ticket || '';
    state.pending = null;""")
patch_map(editor,"NAVI + '/save?t='","NAVI + '/save/edit?t='")
patch_map(editor,"return r.arrayBuffer(); })\n        .then(function (ab)", """var ticket = r.headers.get('X-Edit-Ticket');
          return r.arrayBuffer().then(function (ab) { return {ab:ab, ticket:ticket}; }); })
        .then(function (result)""")
patch_map(editor,"loadFromArrayBuffer(ab, 'navi');","loadFromArrayBuffer(result.ab, 'navi', result.ticket);")
patch_map(editor,"'Content-Type': 'application/octet-stream'","'Content-Type': 'application/octet-stream', 'X-Edit-Ticket': state.editTicket")
patch_map(editor,"state.source !== 'navi'","state.source !== 'navi' || !state.editTicket")
patch_map(editor,"var count = (res.body.targets","state.editTicket = '';\n            var count = (res.body.targets")
patch_map(editor,'自动备份 + 双目录同步','退出游戏后确认，自动备份')
patch_map(editor,'正在向 totknavi 要最新存档…','正在读取当前版本的最新存档…')
patch_map(editor,'连不上 totknavi</b>，可直接点击左边「选择存档文件」。','无法读取</b>，请在 Mac 地图开启存档同步，退出游戏并稍候重试。')
patch_map(editor,'写回失败（连不上 totknavi）','写回失败（本机连接中断）')
patch_map(editor,'navi 直连','Mac 本机')
patch_map(editor,"if (!res.body || !res.body.ok) {","if (!res.body || !res.body.ok) {\n              $('previewMask').classList.add('hidden');")
patch_map(editor,'通过本机 totknavi 安全写回游戏存档（自动备份 + save/save-tx 双目录同步 + 原子替换）','Mac 本机确认后备份并替换当前槽位')
patch_map('save-edit/editor.html','totknavi 读取','读取当前存档')
patch_map('save-edit/editor.html','通过本机 totknavi 安全写回游戏存档（自动备份 + 双目录同步）','退出游戏后确认写回，自动备份原存档')
patch_map('index.html','<head>',"""<head>
<script>window.mapScope="__MARK_SCOPE__";window.mapConstructIDs="""+json.dumps(constructs)+""";</script>
<script src="shared-marks.js"></script>""")
patch_map('js/live.js','window.routeMapAudio(p);','window.sharedMarks?.poll(p); window.routeMapAudio(p);')
# Upstream poll() and init() must share the preferences publisher.
patch_map('js/live.js','  function init() {','  var pushUiPrefs;\n  function init() {')
patch_map('js/live.js','    function pushUiPrefs(prefs) {','    pushUiPrefs = function(prefs) {')
vm='voice-memories/vm-player.js'
for file,key in [(vm,'totkmap.vm.done.v1')]+[('js/app.js',k) for k in ('totkmap_save_v1','totkmap_done_v1','totkmap_save_done_v1','totkmap_manual_profiles_v1')]:
    patch_map(file,"= '"+key+"';","= window.mapStorageKey('"+key+"');")
patch_map(vm,'    saveJson(LS_DONE, doneMap);\n    syncUI();','    saveJson(LS_DONE, doneMap);\n    window.sharedMarks?.memory(id, flag);\n    syncUI();')
patch_map(vm,'      saveJson(LS_DONE, doneMap);','      saveJson(LS_DONE, doneMap);\n      window.sharedMarks?.reset();',2)
patch_map('js/app.js','      if (!res || !res.counts) return;',"""      if (!res || !res.counts) return;
      if (Array.isArray(res.visitedLocations)) {
        state.visitedLocations = res.visitedLocations;
        renderAreas();
      }""")
patch_map(vm,'    setDone: setDone,',"""    setDone: setDone,
    applyShared: function (values) {
      var changed=false;
      for (var id in values) {
        if (!BY_ID[id] || !!doneMap[id]===values[id]) continue;
        if (values[id]) doneMap[id]=true;
        else { delete doneMap[id]; delete triggeredAt[id]; }
        changed=true;
      }
      if (!changed) return;
      saveJson(LS_DONE,doneMap);
      syncUI();
      renderMapLayer();
      if (currentItem && ui.card) renderCardContent();
    },""")
patch_map('js/app.js','  function setMarkerDoneState(doneId, isDone) {',"""  function setMarkerDoneState(doneId, isDone, fromPeer) {
    if (!fromPeer) window.sharedMarks?.construct(doneId,isDone);""")
patch_map('js/app.js','    setMarkerDoneState: setMarkerDoneState,',"""    setMarkerDoneState: setMarkerDoneState,
    manualConstructs: function(ids) {
      var profile = getActiveManualProfile();
      return ids.filter(function(id) { return profile.done[id] && !profile.undone[id]; });
    },
    applyConstructs: function(ids,values) {
      var changed=false;
      ids.forEach(function(id) {
        if (typeof values[id] !== 'boolean' || !!state.done[id]===values[id]) return;
        setMarkerDoneState(Number(id),values[id],true);
        changed=true;
      });
      if (changed) refreshAfterDoneChange(false);
    },""")
shutil.copyfile('Sources/audio-route.js',res/'Map/audio-route.js')
shutil.copyfile('Sources/desktop.js',res/'Map/desktop.js')
shutil.copyfile('Sources/service.py',res/'service.py')
version=re.search(r"var VERSION = 'TOTKMAP V([0-9.]+)'", (res/'Map/js/app.js').read_text())[1]
info=dict(CFBundleExecutable='KingdomMap',CFBundleName='王国地图',CFBundleDisplayName='王国地图',CFBundlePackageType='APPL',CFBundleIdentifier='local.zhuzaiou.kingdommap',CFBundleShortVersionString=version,CFBundleVersion=version,CFBundleDevelopmentRegion='zh_CN',CFBundleLocalizations=['zh_CN','en'],NSHighResolutionCapable=True,LSMinimumSystemVersion='14.0',NSLocalNetworkUsageDescription='启用手机镜像后，允许同一局域网的设备浏览地图和位置。',NSAppTransportSecurity=dict(NSAllowsLocalNetworking=True))
if Path('out/Map.icns').exists():
    shutil.copyfile('out/Map.icns',res/'Map.icns')
    info['CFBundleIconFile']='Map.icns'
(stage/'Contents/Info.plist').write_bytes(plistlib.dumps(info))
run(['codesign','--force','--sign','-',stage])
run(['codesign','--verify','--strict',stage])
if app.exists():
    assert plistlib.loads((app/'Contents/Info.plist').read_bytes())['CFBundleIdentifier']==info['CFBundleIdentifier']
    prev=out/'previous'
    if prev.exists(): prev.rename(Path(tempfile.mkdtemp(dir=out))/'previous')
    app.rename(prev)
try:
    stage.rename(app)
except OSError:
    if not app.exists() and 'prev' in locals(): prev.rename(app)
    raise
(stage.parent/'.DS_Store').unlink(missing_ok=True)
stage.parent.rmdir()
print(app)
