async function verifyCamps(quest, check, byId) {
  const pins = TOTK_MARKERS.filter(m => m.camp);
  const query = s => document.querySelector(s);
  const regionIDs = new Set(Object.values(TOTK_REGION_EXPLORE_INDEX.regions).flatMap(r => r.m || []).map(Number));
  check(pins.length === 668 && pins.every(m => m.camp.total >= 3 && !regionIDs.has(m.id)), 'camp threshold and regions');
  check(pins.reduce((n,m) => n + m.camp.total, 0) === 3253, 'camp members');
  check(new Set(pins.map(m => [m.layer,m.x,m.y,m.z].join('|'))).size === pins.length, 'distinct camp positions');
  const links = pins.filter(m => m.camp.chest).map(m => m.camp.chest);
  check(links.length === 51 && new Set(links).size === 51 && links.every(b => TOTK_CHESTS_OFFICIAL.includes(b)), 'linked chests');
  const {state} = TOTK;
  I18N.setLang('zh');
  query('#sideTabs [data-tab="explore"]').click();
  for (const [layer, count] of [[20,6],[19,430],[18,232]]) {
    const id = 23000 + layer, cat = TOTK_CATALOGS.find(c => c.id === id);
    check(cat.groupCn === '怪物' && cat.name === '怪物营地' && cat.count === count &&
      pins.filter(m => m.cat === id && m.layer === layer && m.icon === cat.icon).length === count, 'camp category '+layer);
    query('#layerSwitch [data-layer="' + layer + '"]').click();
    const row = query('#catalogList [data-cat="' + id + '"]');
    check(state.selected[id] && row?.classList.contains('active'), 'camp default on '+layer);
    const visible = () => pins.filter(m => m.layer === layer && state.markers[m.id]).length;
    check(visible() === count, 'camp markers visible '+layer);
    if (window.testLegacyFilters && layer !== 20) {
      check(state.selected[layer===18 ? 62 : 233] && !state.selected[layer===18 ? 63 : 97],
        'preserve existing filters '+layer);
    }
    const img = row.querySelector('img');
    await img.decode();
    check(img.src.endsWith('/monster-camp.png') && img.naturalWidth === 256, 'camp icon');
    row.click();
    check(!state.selected[id] && !visible(), 'hide camps');
    row.click();
    check(state.selected[id] && visible() === count, 'show camps');
  }
  query('#catalogList [data-cat="23018"]').click();
  TOTK.switchLayer(20);
  query('#ltClear').click();
  window.testLoadSelected();
  TOTK.switchLayer(19);
  check(state.selected[23019], 'other layers keep camps enabled');
  TOTK.switchLayer(20);
  check(!Object.keys(state.selected).length, 'cleared layer stays empty');
  TOTK.switchLayer(18);
  check(state.selected[62] && !state.selected[23018] &&
    !query('#catalogList [data-cat="23018"]').classList.contains('active'), 'remember camp opt-out');
  TOTK_APP.applyRemoteUiPrefs({selectedByLayer:{19:{97:true}}});
  check(state.selected[23018], 'missing peer layer uses defaults');
  TOTK.switchLayer(19);
  check(state.selected[97] && !state.selected[23019], 'respect peer camp opt-out');
  TOTK.switchLayer(18);
  if (location.search.includes('hud')) return;
  const show = id => {
    TOTK.openDetail(byId.get(id),null);
    return query('.camp-panel').textContent;
  };
  const camp = byId.get(19700023);
  check(show(camp.id).includes(quest ? '放水栓' : '小轮胎'), 'edition loadout');
  check(query('.camp-reward').textContent.includes(quest ? '冰龙头胶囊 ×5' : '冰龙头胶囊 x3'), 'camp reward');
  query('.camp-reward').click();
  check(!query('.camp-panel') && query('#ecName').textContent === camp.camp.chest.drop_zh, 'linked chest opens');
  const members = show(19700641);
  check(members.includes(quest ? '黑色波克布林' : '龙骨波克弓') && members.includes('可能掉落') &&
    !members.includes(quest ? '龙骨波克弓' : '黑色波克布林') && !query('.camp-reward'), 'isolated rosters');
  check(show(19700305).includes('同坐标') === quest, 'unconfirmed replacement');
  if (quest) {
    const oddSlot = show(19700132);
    check(oddSlot.includes('盾牌余料 鱼纹盾（待确认）') && !oddSlot.includes('结实木棒 ＋ 鱼纹盾'), 'unpaired fuse');
  }
  for (const m of pins) {
    const box = document.createElement('div');
    window.campCard(box,m,false);
    const total = [...box.querySelectorAll('.camp-qty')].reduce((sum,el) => sum + Number(el.textContent.slice(1)),0);
    check(total === m.camp.total && !/undefined|NaN|\[object Object\]/.test(box.textContent) &&
      !!box.querySelector('.camp-reward') === !!m.camp.chest, 'camp detail '+m.id);
  }
  I18N.setLang('en');
  check(show(camp.id).includes('Soldier Construct') && query('#ecChip').textContent.includes('Monster Camp'), 'camp English');
  const oldSave = state.save;
  state.save = oldSave || {};
  const progress = () => { TOTK_APP.renderProgress(); return query('#progressList').textContent; };
  const before = progress();
  TOTK_APP.setMarkerDoneState(camp.id, true);
  check(state.done[camp.id] && !state.done[camp.camp.chest.id] && before === progress(), 'independent camp completion');
  TOTK_APP.setMarkerDoneState(camp.id, false);
  state.save = oldSave;
}
