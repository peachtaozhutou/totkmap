"""Check the packaged map in a nonpersistent WebKit view with no game or save."""
import secrets, subprocess, sys, tempfile
from pathlib import Path
sys.path.insert(0,'Sources')
import service as s

s.root = Path(sys.argv[1] if len(sys.argv)>1 else '../王国地图.app/Contents/Resources/Map').resolve()
tmp = tempfile.TemporaryDirectory()
s.support = Path(tmp.name)
s.localServer = s.host('127.0.0.1',0)
class Probe(s.Handler):
    def reply(self,body,code=200,mime='application/json',headers=None,cache=False):
        if self.path == '/desktop.js' and code == 200:
            test = """
            window.addEventListener('load', () => {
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
                check(boxes.length === (quest ? 1341 : 1334), 'chests');
                check(boxes.filter(b=>b.questKind).length===(quest ? 107 : 0), 'chest types');
                check(boxes.filter(b=>b.drop.startsWith('Obj_SubstituteCloth_')).length===(quest ? 21 : 2), 'fabric');
                check(new Set(boxes.map(b=>b.no)).size===boxes.length, 'numbers');
                check(new Set(boxes.map(b=>b.guid)).size===boxes.length, 'GUIDs');
                check(new Set(TOTK_MARKERS.map(m=>m.id)).size===TOTK_MARKERS.length, 'marker IDs');
                check(countOf('变更怪物') === (quest ? 1106 : 0), 'enemies');
                check(countOf('散落装备') === (quest ? 98 : 0), 'gear');
                check(countOf('地图藏宝') === (quest ? 31 : 0), 'treasure');
                check(countOf('装置与建材') === (quest ? 2176 : 0), 'parts');
                check(countOf('材料与物品') === (quest ? 40 : 0), 'materials');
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
                  check(document.querySelector('#catalogList [data-cat="20192"]'), 'parts filter');
                  for (const b of boxes) {
                    for (const id of TOTK_CHEST_TO_EQUIP[b.id] || []) {
                      const m=byId.get(id);
                      check(m.y===b.x && m.x===b.z && m.layer===b.layer, 'link '+b.no);
                    }
                  }
                }
                webkit.messageHandlers.mapStatus.postMessage({editorVerified:true});
              } catch(e) {webkit.messageHandlers.mapStatus.postMessage({error:String(e)})}
            });
            """
            body += ('\n;' + test.replace('EXPECTED',str(9 if s.edition==3 else 7))).encode()
        return super().reply(body,code,mime,headers,cache)
s.localServer.RequestHandlerClass=Probe
try:
    for s.edition in (2,3,1):
        s.secret = secrets.token_hex(16)
        subprocess.run(['out/webtest','markers'],input=f'http://127.0.0.1:{s.localServer.server_port}/pair/{s.secret}\n',text=True,check=True,timeout=22)
        print('PASS',s.edition,flush=True)
finally:
    s.localServer.shutdown()
    s.localServer.server_close()
