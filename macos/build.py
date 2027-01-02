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
run(['swiftc','-swift-version','5','-O','-module-cache-path','out/modules','Sources/SaveSummary.swift','-o',mac/'SaveSummary'])
run(['codesign','--force','--sign','-',mac/'SaveSummary'])
if not (res/'Map').exists():
    shutil.copytree('../app',res/'Map',ignore=shutil.ignore_patterns('.DS_Store','update','sw.js'))
for rel in ['index.html','js/live.js','js/app.js','js/hud-sync.js','js/dragon-layer.js']:
    s=Path('../app',rel).read_text()
    if rel=='index.html':
        s=s.replace('</body>','<script src="audio-route.js"></script><script src="desktop.js"></script></body>')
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
        # The service publishes a completed generation even when all Mac web views sleep.
        start=s.index('    /* 进度代次变化')
        end=s.index('    if (!paused && window.EXPLORE_AUTO',start)
        assert s[start:end].count("'/save?t='")==1
        s=s[:start]+'    window.syncCompletion?.(p);\n'+s[end:]
        s=re.sub(r'^  var lastProgGen = null, .*\n','',s,flags=re.M)
        for old,new in [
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
# V3.2.1 loads the 55 save flags directly from the shared upstream map.
index=(res/'Map/index.html').read_text()
if index.count('src="data/construct_save_map.js')!=1 or not (res/'Map/data/construct_save_map.js').is_file():
    raise ValueError('Expected one upstream construct save map')
constructs=[str(m['id']) for m in markers if m.get('full','').startswith('魔像-')]
# Keep both allowlists in sync with the actual pins. Never include a chest
# just because it is linked from a camp card.
camp_data=Path('Sources/camp-data.js').read_text()
def camp_ids(field, filename):
    rows=json.JSONDecoder().raw_decode(camp_data.split('\n'+field+':',1)[1])[0]
    ids=[str(row[0]) for row in rows]
    if set(ids)!=set(json.loads(Path('Sources',filename).read_text())):
        raise ValueError('Camp group mapping does not match '+field)
    return ids
camps=camp_ids('sites','camp-groups.json')
quest_camps=camp_ids('questSites','quest-camp-groups.json')
manual_ids=constructs+camps
# Only these Second Quest pins are manual. The same IDs occur in the
# original map, and the quest overlay reassigns some other IDs to chests.
quest_equipment={
    76: [2054,2487,2501,2563,2768,3330,3423,3604,3617,3621,3635,3997,4026,
         8701,8702,8703,8704,8705,8706,8707,8708,8709,8710,8711],
    121: [2113],  # Sky weapons
    77: [2491,3328,3632,3911,3952,3954,3956,3957,3960,3964,3968,3988,3990,4040],
    78: [2486,2556,3131],
}
marker_cats={m['id']:m['cat'] for m in markers}
assert all(marker_cats.get(i)==cat for cat,ids in quest_equipment.items() for i in ids)
equipment_ids=[str(i) for ids in quest_equipment.values() for i in ids]
patrol_data=Path('Sources/quest-patrols.json').read_text()
patrols=json.loads(patrol_data)
assert len({p['actor'] for p in patrols.values()})==len(patrols)==51
assert {k for k,p in patrols.items() if not p.get('path')}=={'19800049','19800050'}
quest_manual=quest_camps+equipment_ids+list(patrols)
assert constructs and camps and quest_camps and memories and len(equipment_ids)==42
assert len(set(manual_ids+quest_manual))==len(manual_ids)+len(quest_manual)
shared_ids=manual_ids+[m['id'] for m in memories]
# A removal flag belongs to a map location, not to a completed item. Loose
# gear can be flagged without making its completion a shared save marker.
points=json.JSONDecoder().raw_decode(Path('Sources/quest-data.js').read_text().split('  points: ',1)[1])[0]
loose_ids=[str(row[0]) for row in points if row[1]=='散落装备']
removal_keys=['remove:'+i for i in equipment_ids+loose_ids+camps+quest_camps]
assert len(loose_ids)==98 and len(set(removal_keys))==140+len(camps)+len(quest_camps)
(res/'Map/shared-ids.json').write_text(json.dumps(shared_ids))
fort_keys=['fort:19900003','fort:19900004','fort:19900005']
(res/'Map/shared-ids-quest.json').write_text(json.dumps(shared_ids+quest_manual+removal_keys+fort_keys))
shutil.copyfile('Sources/shared-marks.js',res/'Map/shared-marks.js')
def patch_map(file,old,new,count=1):
    path=res/'Map'/file
    text=path.read_text()
    if text.count(old)!=count: raise RuntimeError('Unexpected '+file+': '+old)
    path.write_text(text.replace(old,new))
for script in ('quest-data.js', 'quest-markers.js', 'quest-guide-data.js', 'quest-guide.js', 'gear-removal.js',
               'camp-data.js', 'camp-markers.js', 'quest-forts.js'):
    shutil.copyfile('Sources/'+script, res/'Map'/script)
shutil.copyfile('Sources/quest-yiga.png',res/'Map/assets/icons/quest-yiga.png')
shutil.copyfile('Sources/quest-patrol.png',res/'Map/assets/icons/quest-patrol.png')
for icon in ('quest-fort.png','quest-rescue.png'):
    shutil.copyfile('Sources/'+icon,res/'Map/assets/icons'/icon)
(res/'Map/quest-patrols.js').write_text('window.questPatrolData = '+patrol_data+';\n'+
                                       Path('Sources/quest-patrols.js').read_text())
shutil.copyfile('Sources/monster-camp.png',res/'Map/assets/icons/monster-camp.png')
# Upgrade each new category once across its layers. Keep the existing camp key
# so that enabling patrols never re-selects camps the player switched off.
patch_map('js/app.js', '''      pruneSelectedMap(state.selectedByLayer[k]);
    });''', '''      pruneSelectedMap(state.selectedByLayer[k]);
    });
    const upgrades = new Set();
    for (const c of CATALOGS) {
      if (!c.defaultOn || !c.defaultKey) continue;
      const key = LS_SELECTED + '_' + c.defaultKey;
      if (loadJson(key, false)) continue;
      if (hasUserSelection(c.layer)) state.selectedByLayer[c.layer][c.id] = true;
      upgrades.add(key);
    }
    if (upgrades.size) {
      saveJson(LS_SELECTED, state.selectedByLayer);
      for (const key of upgrades) saveJson(key, true);
    }''')
patch_map('js/app.js', '''    bindSelected();
    if (hasUserSelection(state.layer)) return;''', '''    const saved = state.selectedByLayer[state.layer];
    bindSelected();
    if (saved) return;''')
patch_map('js/app.js', 'if (list.indexOf(c.id) >= 0) state.selected[c.id] = true;',
          'if (c.defaultOn || list.indexOf(c.id) >= 0) state.selected[c.id] = true;')
# A peer may not have visited our current layer yet.
patch_map('js/app.js', '          bindSelected();\n          saveJson(LS_SELECTED, state.selectedByLayer);',
          '          selectDefault();\n          saveJson(LS_SELECTED, state.selectedByLayer);')
patch_map('js/app.js', '    for (var did in cur.done) {',
          '    window.questMergeYigaMarks?.(cur);\n    window.questForts?.merge(set,src);\n    for (var did in cur.done) {')
# Partial fortress objectives are independent of the map's completed marker IDs.
patch_map('js/save-parser.js','    var map = getExploreMap(exploreMap);',
          '''    var map = getExploreMap(exploreMap);
    if (window.questForts) parsed.forts = window.questForts.read(hval, out);''')
patch_map('js/app.js','    applyProgressDone(Object.keys(pd || {}));',
          '''    window.questForts?.load(parsed.forts);
    applyProgressDone(Object.keys(pd || {}));''')
patch_map('js/app.js','if (state.saveDone && state.saveDone[tid]) cur.undone[tid] = true;',
          'if (state.saveDone?.[tid] || window.questForts?.combined(tid)) cur.undone[tid] = true;')
patch_map('js/app.js','    refreshOpenCard: refreshOpenCard,',
          '''    refreshOpenCard: refreshOpenCard,
    refreshFortMarks: function() { refreshAfterDoneChange(false); },''')
patch_map('js/app.js',"    var ecPrev = $('ecPrev'), ecNext = $('ecNext');",
          """    if (m.fortIndex != null && !opts.custom) window.questForts.bindDone(m,btnDone,getActiveManualProfile(),isEn);
    var ecPrev = $('ecPrev'), ecNext = $('ecNext');""")
# Second Quest scene parts use the existing material panel, map clusters and
# collection queue. Reserve the stock indices and keep stock UI unchanged.
for icon in Path('Sources/quest-materials').glob('*.png'):
    target=res/'Map/assets/materials'/icon.name
    if target.exists(): raise ValueError('Duplicate material icon '+icon.name)
    shutil.copyfile(icon,target)
part_ui=Path('Sources/quest-material-ui.js').read_text()
patch_map('js/app.js', "  state.matTab = 'explore';",
          part_ui + "\n  MAT_CAT_ORDER = MAT_CAT_ORDER.concat(MATS.questCategories || []);\n  state.matTab = 'explore';")
patch_map('js/app.js', '  state.matFavOnly = false;', '  importPartMarks();\n  state.matFavOnly = false;')
# Use the same versioned URL in the panel, map, clusters and detail card.
patch_map('js/app.js', "img: 'assets/materials/' + m.entry + '.png',",
          "img: m.questIcon || 'assets/materials/' + m.entry + '.png',")
patch_map('js/totk-map-engine.js', "var url = matKey ? ('assets/materials/' + matKey + '.png') : null;",
          "var url = m.questIcon || (matKey ? ('assets/materials/' + matKey + '.png') : null);", 2)
patch_map('js/app.js', "usage: usageFor(m),", "usage: m.questSpots ? partUsage(m,idx) : usageFor(m),")
patch_map('js/app.js', "compendium: (window.TOTK_COMPENDIUM_URL ?", "compendium: (!m.questSpots && window.TOTK_COMPENDIUM_URL ?")
patch_map('js/app.js', "html += '<span class=\"mat-item-name\">'", "html += partIcon(m) + '<span class=\"mat-item-name\">'")
patch_map('js/app.js', """'<span class="sr-hist-ic">🌿</span>' +""",
          """(partIcon(mat) || '<span class="sr-hist-ic">🌿</span>') +""")
patch_map('js/app.js', """'<span class="sr-name">' + esc(dispNm)""",
          """partIcon(m) + '<span class="sr-name">' + esc(dispNm)""")
patch_map('js/app.js', 'if (m.cn.toLowerCase().indexOf(ql) >= 0 ||',
          """if ((m.questSpots && (m.cat+' '+window.I18N.catOf(m.cat)+' '+window.TOTK_NAMES_EN[m.cn]).toLowerCase().includes(ql)) ||
            m.cn.toLowerCase().indexOf(ql) >= 0 ||""")
patch_map('js/app.js', "matEn + ' ' + (mat.cat || ''), ql",
          "matEn + ' ' + (mat.cat || '') + (mat.questSpots ? ' '+window.TOTK_NAMES_EN[mat.cn] : ''), ql")
patch_map('js/app.js', "        var mName = mObj ?", "        revealPart(mObj);\n        var mName = mObj ?")
patch_map('js/app.js', "          var mName = window.I18N ? (window.I18N.nameOf(matById[mid].cn)",
          "          revealPart(matById[mid]);\n          var mName = window.I18N ? (window.I18N.nameOf(matById[mid].cn)")
patch_map('js/app.js', '    matById: function (mid)', '    matProgressKey: matProgressKey,\n    matById: function (mid)')
patch_map('js/app.js', '    matCollect: function (mid, idx) {', '    matCollect: function (mid, idx, layer) {')
patch_map('js/app.js', 'state.matCollected[mid] || []', 'state.matCollected[matProgressKey(mid, layer)] || []')
patch_map('js/app.js', 'state.matCollected[mid] = arr', 'state.matCollected[matProgressKey(mid, layer)] = arr')
patch_map('js/app.js', 'state.matCollected[mid];', 'state.matCollected[matProgressKey(mid)];')
patch_map('js/app.js', 'state.matDone[mid]', 'state.matDone[matProgressKey(mid)]', 6)
patch_map('js/app.js', 'if (nowOn && state.matDone[matProgressKey(mid)]) {',
          'if (nowOn && !matById[mid]?.questSpots && !matById[mid]?.questItems?.[state.layer] && state.matDone[matProgressKey(mid)]) {')
patch_map('js/mat-auto.js', 'st.matCollected[curMid]', 'st.matCollected[A.matProgressKey(curMid,layer)]')
patch_map('js/mat-auto.js', 'st.matDone[curMid]', 'st.matDone[A.matProgressKey(curMid,layer)]')
patch_map('js/mat-auto.js', 'st.matCollected[mid]', 'st.matCollected[A.matProgressKey(mid)]')
patch_map('js/mat-auto.js', 'A.matCollect(current.mid, current.idx);', 'A.matCollect(current.mid, current.idx, lastLayer);', 2)
for key in ('totkmap_mats_v1','totkmap_matfav_v1','totkmap_matdone_v1','totkmap_matcol_v1'):
    patch_map('js/app.js', "= '"+key+"';", "= window.mapScope === 'quest' ? window.mapStorageKey('"+key+"') : '"+key+"';")
patch_map('js/app.js','      showMatDetail(hit.m, hit.latlng, hit.idx, e);',
          '''      if (chooseMaterial(hit,e)) return;
      showMatDetail(hit.m, hit.latlng, hit.idx, e);''')
# A material is drawn above an exploration pin. The visible part should get
# its click even when a user left an exploration filter enabled underneath.
patch_map('js/totk-map-engine.js','      for (var i = self._exploreLayers.length - 1; i >= 0; i--) {',
          '''      if (root.mapScope === 'quest') {
        for (var k = self._matLayers.length-1; k>=0; k--) {
          var ml=self._matLayers[k];
          if (ml.options.isActive() && ml._pickItem(spt.x,spt.y)?.m?.questSpots && ml._handleClick(spt,ev)) return;
        }
      }
      for (var i = self._exploreLayers.length - 1; i >= 0; i--) {''')
patch_map('index.html', '<script src="data/task-save.js',
          '<!--QUEST_POINTS-->\n<script src="camp-data.js"></script>\n'
          '<script src="camp-markers.js"></script>\n<script src="data/task-save.js')
patch_map('js/app.js', 'var total = (saveObj && saveObj.total) || PROGRESS_TOTALS[k] || 0;',
          '''var total = (saveObj && saveObj.total) || PROGRESS_TOTALS[k] || 0;
    if (window.mapScope === 'quest' && k === '古栗欧克') total = 19;''')
patch_map('js/app.js', 'chestPlace: chestPlace,',
          "chestPlace: ch.questKind ? ch.questKind + ' · ' + chestPlace : chestPlace,")
# The map also has a manual-only Gleeok. Keep the denominator identical in
# background summaries, manual imports, and the visible exploration panel.
patch_map('js/save-parser.js', "c('古栗欧克', C.BOSSES_GLEEOKS_DEFEATED);",
          """c('古栗欧克', C.BOSSES_GLEEOKS_DEFEATED);
    if (window.mapScope === 'quest') out['古栗欧克'].total = 19;""")
# The quest shirt and its base chest have distinct acquisition sources.
patch_map('js/save-parser.js', '      var mk = markers[m];',
          '''      var mk = markers[m];
      if (mk && mk.questChestOnly) continue;''')
patch_map('js/save-parser.js', '          if (hit) chestDone++;',
          '''          if (!hit && item.questGet && vb[item.questGet] !== undefined)
            hit = dv.getUint32(vb[item.questGet], true) === 1;
          if (hit) chestDone++;''')
patch_map('js/app.js', '      bindArmorEnhance(aeBox);',
          """      if (m.camp) window.campCard(aeBox, m, isEn);
      else if (m.fortIndex != null) window.questForts.card(aeBox, m, isEn);
      else if (window.questCard) window.questCard(aeBox, m, isEn);
      bindArmorEnhance(aeBox);""")
patch_map('js/app.js', '      noteRaw = swLines;',
          """      noteRaw = swLines;
      if (m.questPool) noteRaw += isEnSW ? '\\nRandom pool. No item is guaranteed.' : '\\n区域随机候选，非必定出现。';""")
patch_map('js/app.js', 'chestNote: chestNote,',
          "chestNote: ch.questNote ? [chestNote, ch.questNote[isEn ? 1 : 0]].filter(Boolean).join('\\n') : chestNote,")
patch_map('js/app.js', "mScore = scoreTextMatch(m.name || '', secondary, ql);",
          """mScore = scoreTextMatch(m.name || '', secondary, ql);
        if (m.questAliases && m.questAliases.includes(ql)) mScore = 0;""")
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
<script>window.mapScope="__MARK_SCOPE__";window.mapSharedMarkerIDs="""+json.dumps(manual_ids)+""";
if (window.mapScope==="quest") {
  window.mapSharedMarkerIDs.push(..."""+json.dumps(quest_manual)+""");
  window.mapRemovalKeys="""+json.dumps(removal_keys)+""";
  window.mapFortKeys="""+json.dumps(fort_keys)+""";
}</script>
<script src="shared-marks.js"></script>""")
# Count a crossed-out pin once, even if it also has a completion checkmark.
# Keep the separate completion/profile state and save-driven progress intact.
patch_map('js/app.js', 'if (state.done && state.done[m.id]) done++;',
          'if (state.done?.[m.id] || window.gearRemoval?.has(m.id)) done++;')
patch_map('js/app.js', 'var hasSaveData = state.done && Object.keys(state.done).length > 0;',
          'var hasSaveData = (state.done && Object.keys(state.done).length > 0) || window.gearRemoval?.size > 0;')
patch_map('js/app.js', "    var elNo = $('ecNo');",
          """    window.gearRemoval?.show(opts.custom ? null : m);
    window.showPatrolRoute?.(opts.custom ? null : m);
    var elNo = $('ecNo');""")
# Prefer a position outside the selected patrol while preserving the normal
# pin/player avoidance fallback on narrow screens.
patch_map('js/card-layout.js','    var best = null;',"""    var route = window.patrolBounds?.(card);
    if (route) cands.push([route.right, ty-ch/2], [route.left-cw, ty-ch/2],
                          [tx-cw/2, route.bottom], [tx-cw/2, route.top-ch]);
    var best = null;""")
patch_map('js/card-layout.js','      if (!hitT && !hitP) {',"""      if (!hitT && !hitP) {
        if (route && r.left < route.right && r.right > route.left &&
            r.top < route.bottom && r.bottom > route.top) {
          if (!best) best = { x:lx, y:ly };
          continue;
        }""")
patch_map('js/app.js', "return (isDone ? '✓ ' : '') + disp;",
          "return (window.gearRemoval?.has(m.id) ? '× ' : isDone ? '✓ ' : '') + disp;")
patch_map('js/totk-map-engine.js',
          'var targetAlpha = dgnDim ? (isDone ? 0.14 : 0.22) : (isDone ? 0.45 : 1.0);',
          '''var crossed = root.gearRemoval?.has(m.id);
          var faded = crossed || isDone;
          var targetAlpha = dgnDim ? (faded ? 0.14 : 0.22) : (faded ? 0.45 : 1.0);''')
patch_map('js/totk-map-engine.js', '''          if (isDone) {
            if (curAlpha !== 1.0)''', '''          if (crossed) {
            if (curAlpha !== 1.0) { ctx.globalAlpha = 1.0; curAlpha = 1.0; }
            root.gearRemoval.drawCross(ctx, x, y, size);
          } else if (isDone) {
            if (curAlpha !== 1.0)''')
# Separate the upstream dungeon calculation from its rendering and storage side effects.
dungeon='js/dungeon-layer.js'
patch_map(dungeon,'  function syncFromSave(parsed) {','  function completionFromSave(parsed) {')
patch_map(dungeon,'    saveTermDone = next;',"""    return next;
  }
  function syncFromSave(parsed) {
    applyCompletion(completionFromSave(parsed));
  }
  function applyCompletion(next) {
    if (!next) return;
    saveTermDone = next;""")
patch_map(dungeon,'    syncFromSave: syncFromSave,',"""    syncFromSave: syncFromSave,
    completionFromSave: completionFromSave,
    applyCompletion: applyCompletion,""")
patch_map(dungeon,"  if (document.readyState === 'loading')", """  if (typeof document === 'undefined') return;
  if (document.readyState === 'loading')""")
# Reuse the automatic import's UI refresh. Manual imports still parse the selected file locally.
appjs=res/'Map/js/app.js'
source=appjs.read_text()
start=source.index('  /* 自动同步（2026-10-28')
end=source.index('    renderProgress();',start)
assert 'function applyAutoSave(parsed, progress, slot)' in source[start:end]
appjs.write_text(source[:start]+r"""  function applySaveSummary(data) {
    state.save = data.counts;
    state.saveVersion = data.version + ' · 服务端自动同步';
    state.worldXP = data.worldXP;
    state.visitedLocations = data.visitedLocations;
    var m = String(data.save || '').match(/slot_(\d+)/);
    serverSaveSlot = m ? m[1] : '';
    saveJson(LS_SAVE, {version: data.version, progress: state.save,
                       worldXP: state.worldXP, visitedLocations: state.visitedLocations});
    window.questForts?.load(data.forts);
    applyProgressDone(data.doneIds);
    window.TaskDone?.applySave(data.questDone);
    window.TOTK_DUNGEON_LAYER?.applyCompletion(data.dungeonDone);
""" + source[end:])
patch_map('js/app.js','    applyAutoSave: applyAutoSave,','    applySaveSummary: applySaveSummary,')
patch_map('js/dungeon-layer.js','    onPlayerPos: onPlayerPos,',
          '    getPlayerBand: function () { return lastAutoBand; },\n    onPlayerPos: onPlayerPos,')
positionCall='window.TOTK_DUNGEON_LAYER.onPlayerPos(pos.gx, -pos.gy, pos.gz + 105, renderLayer());'
patch_map('js/live.js',positionCall,positionCall+'''
      window.macDungeonFollow(window.TOTK_DUNGEON_LAYER, map, pos,
        follow && !followDrifted && autoLayer && layerLock == null);''')
# The delayed initial follow zoom must not undo indoor focus on the first poll.
patch_map('js/live.js','if (map && map.setView) map.setView(map.getCenter(), 6,',
          'if (map && map.setView && !window.TOTK_DUNGEON_LAYER?.getPlayerBand()) map.setView(map.getCenter(), 6,')
patch_map('js/live.js','window.routeMapAudio(p);','window.sharedMarks?.poll(p); window.routeMapAudio(p);')
# Upstream poll() and init() must share the preferences publisher.
patch_map('js/live.js','  function init() {','  var pushUiPrefs;\n  function init() {')
patch_map('js/live.js','    function pushUiPrefs(prefs) {','    pushUiPrefs = function(prefs) {')
vm='voice-memories/vm-player.js'
for file,key in [(vm,'totkmap.vm.done.v1'),('js/dungeon-layer.js','totkmap_dgn_terms_save_v1'),
                 ('js/dungeon-layer.js','totkmap_dgn_terms_manual_v1')]+[('js/app.js',k) for k in ('totkmap_save_v1','totkmap_done_v1','totkmap_save_done_v1','totkmap_manual_profiles_v1')]:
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
    if (!fromPeer) window.sharedMarks?.marker(doneId,isDone);""")
# The initial merge can update hundreds of camps. Apply the entire batch to
# the active profile before saving it and redrawing the map and open card once.
patch_map('js/app.js', '    rebuildMergedDone();\n    if (Array.isArray(MARKERS)) {',
          '    if (fromPeer) return;\n    rebuildMergedDone();\n    if (Array.isArray(MARKERS)) {')
patch_map('js/app.js','    setMarkerDoneState: setMarkerDoneState,',"""    setMarkerDoneState: setMarkerDoneState,
    manualMarkerIDs: function(ids) {
      var profile = getActiveManualProfile();
      return ids.filter(function(id) { return profile.done[id] && !profile.undone[id]; });
    },
    applySharedMarkers: function(ids,values) {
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
with (res/'Map/css/style.css').open('a', encoding='utf-8') as style:
    style.write('\n' + Path('Sources/sidebar.css').read_text(encoding='utf-8'))
    style.write('\n' + Path('Sources/camp.css').read_text(encoding='utf-8'))
    style.write('\n' + Path('Sources/gear-removal.css').read_text(encoding='utf-8'))
shutil.copyfile('Sources/service.py',res/'service.py')
version=re.search(r"var VERSION = 'TOTKMAP V([0-9.]+)'", (res/'Map/js/app.js').read_text())[1]
info=dict(CFBundleExecutable='KingdomMap',CFBundleName='王国地图',CFBundleDisplayName='王国地图',CFBundlePackageType='APPL',CFBundleIdentifier='local.zhuzaiou.kingdommap',CFBundleShortVersionString=version,CFBundleVersion=version,CFBundleDevelopmentRegion='zh_CN',CFBundleLocalizations=['zh_CN','en'],NSHighResolutionCapable=True,LSMinimumSystemVersion='14.0',NSLocalNetworkUsageDescription='启用手机镜像后，允许同一局域网的设备浏览地图和位置。',NSAppTransportSecurity=dict(NSAllowsLocalNetworking=True))
if Path('out/Map.icns').exists():
    shutil.copyfile('out/Map.icns',res/'Map.icns')
    info['CFBundleIconFile']='Map.icns'
(stage/'Contents/Info.plist').write_bytes(plistlib.dumps(info))
run(['codesign','--force','--sign','-',stage])
run(['codesign','--verify','--strict',stage])
from update_backup import install
install(stage,app,out)
(stage.parent/'.DS_Store').unlink(missing_ok=True)
stage.parent.rmdir()
print(app)
