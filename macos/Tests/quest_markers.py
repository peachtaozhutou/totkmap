"""Check the packaged map in a nonpersistent WebKit view with no game or save."""
import secrets, subprocess, sys, tempfile
from pathlib import Path
sys.path.insert(0,'Sources')
import service as s

s.root = Path(sys.argv[1] if len(sys.argv)>1 else '../王国地图.app/Contents/Resources/Map').resolve()
tmp = tempfile.TemporaryDirectory()
s.support = Path(tmp.name)
s.localServer = s.host('127.0.0.1',0)
phone = s.host('127.0.0.1',0)
class Probe(s.Handler):
    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if self.path.startswith('/js/app.js') and code==200:
            body=body.replace(b'window.TOTK = {',b'window.testSearch = doSearch; window.testLoadSelected = loadSelected; window.TOTK = {')
            if role=='phone':
                body=b"""window.testLegacyFilters=true;
                    localStorage.setItem('totkmap_selected_v2',JSON.stringify({18:{62:true},19:{233:true}}));
                    """+body
            if s.edition==3:
                body=b"""localStorage.setItem(window.mapStorageKey('totkmap_manual_profiles_v1'),
                    JSON.stringify({active:'default',profiles:{default:{name:'test',done:{
                        19100004:true,19101367:true,19100319:true,19100056:true,19100002:true,
                        19600040:true,19600045:true
                    },undone:{}}}}));
                    localStorage.setItem(window.mapStorageKey('totkmap_matcol_v1'),JSON.stringify({108:[0]}));
                    """+body
                if role=='phone':
                    body=b"""localStorage.setItem(window.mapStorageKey('totkmap_quest_parts_imported_v1'),'true');
                    localStorage.setItem(window.mapStorageKey('totkmap_matdone_v1'),
                        JSON.stringify({'part.SpObj_EnergyBank_A_01.19':[0],45:[0]}));
                    """+body
        if role=='hud' and code==302:
            headers['Location']='/?hud=1'
        if self.path == '/desktop.js' and code == 200:
            test = '\n'.join(Path(f'Tests/{name}.js').read_text() for name in
                             ('quest_guide', 'quest_materials', 'camps', 'patrols', 'forts')) + """
            window.addEventListener('load', async () => {
              try {
                document.querySelector('#layerSwitch [data-layer="19"]').click();
                const spots = TOTK_MARKERS.filter(m=>m.cat===233 && m.layer===19);
                const count = TOTK_CATALOGS.find(c=>c.id===233).count;
                const added = spots.filter(m=>m.name.includes('第二探索'));
                const expect = EXPECTED;
                const row = document.querySelector('#catalogList [data-cat="233"]');
                if (!row || !row.textContent.includes(String(expect)) ||
                    spots.length!==expect || count!==expect || added.length!==expect-7)
                  throw Error(JSON.stringify([mapScope,spots.length,count,added.length,row?.textContent]));
                const coords = added.map(m=>{const c=coordToGame(m);return [Math.round(c.x),Math.round(c.y),Math.round(c.h)]});
                if (expect===9 && JSON.stringify(coords)!=='[[-2306,-341,-793],[2548,-3461,-577]]')
                  throw Error(JSON.stringify(coords));
                const quest = expect === 9, boxes = TOTK_CHESTS_OFFICIAL;
                function check(ok, label) { if (!ok) throw Error(mapScope + ' ' + label) }
                check(!!document.querySelector('script[src="quest-data.js"]') === quest, 'scope');
                const countOf = name => TOTK_CATALOGS.filter(c=>c.name===name).reduce((n,c)=>n+c.count,0);
                check(countOf('古栗欧克') === (quest ? 19 : 14), 'gleeoks');
                check(countOf('依盖队') === (quest ? 51 : 0), 'Yiga filter');
                if (quest) {
                  const icon=document.querySelector('#catalogList [data-cat="22019"] img');
                  check(icon?.src.endsWith('/assets/icons/quest-yiga.png'), 'Yiga filter icon');
                  await icon.decode();
                  check(icon.naturalWidth===256 && icon.naturalHeight===256, 'Yiga icon size');
                }
                check(boxes.length === (quest ? 1341 : 1334), 'chests');
                check(boxes.filter(b=>b.questKind).length===(quest ? 107 : 0), 'chest types');
                check(boxes.filter(b=>b.drop.startsWith('Obj_SubstituteCloth_')).length===(quest ? 21 : 2), 'fabric');
                check(new Set(boxes.map(b=>b.no)).size===boxes.length, 'numbers');
                check(new Set(boxes.map(b=>b.guid)).size===boxes.length, 'GUIDs');
                check(new Set(TOTK_MARKERS.map(m=>m.id)).size===TOTK_MARKERS.length, 'marker IDs');
                const retiredNames = ['怪物配装','变更怪物','装备变化','材料与物品','依盖队掉落'];
                const retiredIDs = new Set([20180,20190,20200,20183,20193,20203,21180,21181,21190,21191,21200,21201]);
                check(!TOTK_CATALOGS.some(c=>retiredIDs.has(c.id) || retiredNames.includes(c.name)), 'removed filters');
                check(!TOTK_MARKERS.some(m=>retiredIDs.has(m.cat)), 'removed pins');
                check(!retiredNames.some(name=>TOTK_NAMES_EN[name]), 'removed translations');
                check(countOf('散落装备') === (quest ? 98 : 0), 'gear');
                check(countOf('地图藏宝') === (quest ? 31 : 0), 'treasure');
                check(countOf('装置与建材') === 0, 'parts');
                const e = TOTK_EXPLORE_SAVE_MAP, byId = new Map(TOTK_MARKERS.map(m=>[m.id,m]));
                check(Object.keys(e.chests).length===boxes.length, 'save');
                check(Object.keys(e.treasure_maps).length===31, 'maps');
                for (const [id,g] of Object.entries(e.treasure_maps)) {
                  const m=byId.get(+id), b=boxes.find(b=>b.guid===g);
                  check(m.layer===(quest ? 18 : 20) && b.drop.startsWith('Obj_TreasureMap'), 'map acquisition');
                }
                check(byId.get(2273).desc.includes('强力弹簧')===quest, 'dispenser');
                check(byId.get(71).desc.includes('混乱花')===quest, 'shrine');
                if (quest) {
                  check(!document.querySelector('#catalogList [data-cat="20192"]'), 'parts filter');
                  for (const b of boxes) {
                    for (const id of TOTK_CHEST_TO_EQUIP[b.id] || []) {
                      const m=byId.get(id);
                      check(m.y===b.x && m.x===b.z && m.layer===b.layer, 'link '+b.no);
                    }
                  }
                }
                verifyGuide(quest, check, byId, boxes);
                await verifyMaterials(quest,check,byId);
                await verifyCamps(quest,check,byId);
                await verifyForts(quest,check,byId);
                await verifyPatrols(quest,check,byId);
                webkit.messageHandlers.mapStatus.postMessage({editorVerified:true});
              } catch(e) {webkit.messageHandlers.mapStatus.postMessage({error:"FAILED "+String(e)+" "+e.stack});webkit.messageHandlers.mapStatus.postMessage({editorVerified:true})}
            });
            """
            body += ('\n;' + test.replace('EXPECTED',str(9 if s.edition==3 else 7))).encode()
        return super().reply(body,code,mime,headers,cache)
s.localServer.RequestHandlerClass=phone.RequestHandlerClass=Probe
try:
    for s.edition,role in [(2,'markers'),(3,'main'),(3,'hud'),(3,'phone'),(1,'markers')]:
        # Each WebKit process exercises a fresh session. Don't let a prior
        # session's last layer arrive during the next material search.
        s.displayPrefs.clear()
        s.secret=s.sharing=secrets.token_hex(16)
        server=phone if role=='phone' else s.localServer
        test=subprocess.run(['out/webtest',role],input=f'http://127.0.0.1:{server.server_port}/pair/{s.secret}\n',
                            text=True,check=True,timeout=30,stdout=subprocess.PIPE)
        if 'FAILED' in test.stdout:
            raise RuntimeError(test.stdout)
        print('PASS',s.edition,role,flush=True)
finally:
    for server in (s.localServer,phone):
        server.shutdown()
        server.server_close()
