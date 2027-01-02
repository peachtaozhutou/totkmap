async function verifyForts(quest, check, byId) {
  const query = s => document.querySelector(s);
  const cat = TOTK_CATALOGS.find(c => c.id === 25018);
  const pins = TOTK_MARKERS.filter(m => m.cat === 25018);
  check(!!cat===quest && pins.length===(quest?6:0) && !!window.questForts===quest &&
    !!window.mapFortKeys===quest && !!query('script[src="quest-forts.js"]')===quest,'fort scope');
  if (!quest) return;
  const pin = i => byId.get(19900000+i);
  const {state} = TOTK;
  const count = () => query('[data-cat="25018"] .cat-count').textContent;
  I18N.setLang('zh');
  TOTK.switchLayer(18);
  check(cat.count===6 && cat.name==='要塞与救援' && cat.groupCn==='怪物' &&
    state.selected[cat.id] && pins.every(m=>m.layer===18 && state.markers[m.id]),'fort defaults');
  check(pins.filter(m=>m.icon==='quest-fort.png').length===5 && pin(1).icon==='quest-rescue.png' &&
    pins.every(m=>!m.camp && !mapSharedMarkerIDs.includes(String(m.id))), 'six independent pins');
  for (const m of [pin(1),pin(2)]) {
    const img = new Image();
    img.src = state.canvasLayer.options.getIconUrl(m);
    await img.decode();
    check(img.naturalWidth===256 && img.src.endsWith(m.icon),'fort icon');
  }
  if (location.search.includes('hud')) return;
  const results = term => {
    window.testSearch(term);
    return pins.filter(m=>query('#searchResult [data-id="'+m.id+'"]')).map(m=>m.fortIndex).sort().join('');
  };
  check(results('西纳巴冈')==='12345' && results('大型怪物要塞')==='02345' && results('Hino')==='12345',
    'fort and rescue searches');
  for (const m of pins) {
    TOTK.openDetail(m,null);
    const i = m.fortIndex;
    const panel = query('.fort-panel');
    check(panel.querySelectorAll('.fort-row').length===(i<2?1:2) &&
      panel.textContent.includes('救援西纳巴冈')===(i!==0) && !!query('.fort-panel button')===(i>=3) &&
      !!query('.fort-coords')===(i>=2) && !query('#ecRemove'),'fort details '+i);
  }
  const apply = hashes => {
    const p = {ok:true,hashes};
    const done = TOTKSaveParser.matchExploreDone(p,TOTK_EXPLORE_SAVE_MAP);
    TOTK_APP.applySaveSummary({counts:{},version:'test',forts:p.forts,doneIds:Object.keys(done),
      questDone:{},visitedLocations:[],dungeonDone:{}});
  };
  TOTK.openDetail(pin(2),null);
  apply({0xb2a543b0:1});
  check(!state.done[pin(2).id] && query('.fort-row.complete').textContent.includes('清剿'),'task alone');
  apply({0x1fd56330:1});
  check(!state.done[pin(2).id] && query('.fort-row.complete').textContent.includes('救援'),'rescue alone');
  const all = {0x19ec0c0f:0x374586c1,0xb2a543b0:1,0x0d75cdae:1,0x1fd56330:1,0x247bcaba:1,
    0x0e5eba3b:1,0x89f542f5:1,0xdbf644cf:1};
  apply(all);
  check(count()==='3/6' && !state.done[19700536] && query('#ecDone').classList.contains('done'),
    'three automatic locations, independent cave camp');
  const button = () => query('button.fort-row');
  for (const i of [3,4,5]) {
    TOTK.openDetail(pin(i),null);
    check(!!query('.fort-panel small')===(i===3) && !state.done[pin(i).id],'leader alone '+i);
    (i===3 ? query('#ecDone') : button()).click();
    check(state.done[pin(i).id] && button().getAttribute('aria-pressed')==='true' &&
      count()===(i+1)+'/6','clear and rescue '+i);
  }
  apply({});
  check(!pins.some(m=>state.done[m.id]) && !query('#ecDone').classList.contains('done'),
    'earlier save removes rescue, clear alone does not complete');
  apply(all);
  check(count()==='6/6','manual clears survive save refresh');
  for (const i of [3,4,5]) {
    TOTK.openDetail(pin(i),null);
    button().click();
    check(!state.done[pin(i).id],'undo clear '+i);
  }
  I18N.setLang('en');
  TOTK.openDetail(pin(1),null);
  check(query('#ecName').textContent.includes('Boné Pond East Cave') &&
    query('.fort-panel').textContent.includes('Rescue Hino'),'rescue English');
  TOTK.openDetail(byId.get(19700536),null);
  check(!query('.fort-panel') && !!query('.camp-panel'),'no stale rescue UI');
}
