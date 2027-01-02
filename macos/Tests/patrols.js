async function verifyPatrols(quest, check, byId) {
  const pins = TOTK_MARKERS.filter(m => m.icon === 'quest-patrol.png');
  const categories = TOTK_CATALOGS.filter(c => c.name === '巡逻首领');
  check(pins.length === (quest ? 51 : 0) && categories.length === (quest ? 2 : 0) &&
    !!window.showPatrolRoute === quest && !!byId.get(19800000) === quest, 'patrol scope');
  if (!quest) return;
  check(pins.every(m => !m.camp && !TOTK_EXPLORE_SAVE_MAP.bosses[m.id] &&
    mapSharedMarkerIDs.includes(String(m.id)) && m.name.endsWith('首领波克布林')), 'manual patrols');
  check(pins.filter(m => m.desc.startsWith('洞窟')).length === 4, 'cave patrols');
  const squads = new Map([
    [19800049, [3109.82, -1294.18, -761.59, 5]],
    [19800050, [3307.92, -1494.46, -856.49, 8]]
  ]);
  for (const [id, [east,south,height,followers]] of squads) {
    const m = byId.get(id);
    check(m.layer === 19 && m.y === east && m.x === south && m.z === height &&
      m.name === '黑色首领波克布林' && m.desc.includes('随从 '+followers+' 只') &&
      m.desc_en.includes(followers+' followers') && m.desc_en.includes('No preset patrol route'),
      'independent squad placement '+id);
  }
  const query = s => document.querySelector(s);
  const lines = () => TOTK.map._vectors.filter(v => v.options.color === '#ffcd4b');
  I18N.setLang('zh');
  // Simulate an upgrade from a build that already migrated camps. The player
  // turned camps off on Surface and kept them enabled in the Depths.
  const storage = 'totkmap_selected_v2';
  const upgrade = filters => {
    localStorage.setItem(storage,JSON.stringify(filters));
    localStorage.setItem(storage+'_camps_v1','true');
    localStorage.removeItem(storage+'_patrols_v1');
    window.testLoadSelected();
  };
  upgrade({18:{},19:{233:true}});
  TOTK.switchLayer(18);
  check(!Object.keys(TOTK.state.selected).length, 'upgrade preserves cleared layer');
  upgrade({18:{62:true},19:{233:true,23019:true}});
  for (const [layer, n] of [[18,46],[19,5]]) {
    TOTK.switchLayer(layer);
    const cat = categories.find(c => c.layer === layer);
    const row = () => query('#catalogList [data-cat="'+cat.id+'"]');
    const onLayer = pins.filter(m => m.layer === layer);
    check(cat.count === n && onLayer.length === n && TOTK.state.selected[cat.id] &&
      row().classList.contains('active') && onLayer.every(m => TOTK.state.markers[m.id]), 'default patrols '+layer);
    check(TOTK.state.selected[layer === 18 ? 62 : 233] && !!TOTK.state.selected[23000+layer] === (layer === 19),
      'upgrade preserves independent camp choice '+layer);
    const img = row().querySelector('img');
    await img.decode();
    check(img.naturalWidth === 256 && img.src.endsWith('/quest-patrol.png'), 'patrol icon');
    row().click();
    window.testLoadSelected();
    TOTK.switchLayer(layer);
    check(!TOTK.state.selected[cat.id] && !row().classList.contains('active') &&
      onLayer.every(m => !TOTK.state.markers[m.id]), 'remember patrol opt-out '+layer);
    row().click();
    check(onLayer.every(m => TOTK.state.markers[m.id]), 'show patrols');
    if (location.search.includes('hud')) continue;
    for (const m of onLayer) {
      if (squads.has(m.id)) TOTK.openDetail(byId.get(19800046),null);
      TOTK.openDetail(m,null);
      const route = lines();
      const note = query('#ecNoteText').textContent;
      if (squads.has(m.id)) {
        check(!route.length && !window.patrolBounds(query('#exploreCard')) &&
          note.includes('独立队伍') && note.includes('没有预设巡逻路线') && !note.includes('undefined'),
          'no stale route on independent squad '+m.id);
      } else {
        check(route.length === 1 && route[0].options.interactive === false && note.includes('金色路线') &&
          route[0]._latlngs.some(p => Math.hypot(p.lat-m.x,p.lng-m.y) < 16), 'route at origin '+m.id);
      }
      check(query('#ecName').textContent === m.name &&
        !query('#ecRemove') && !query('.camp-panel'), 'patrol card '+m.id);
    }
    query('#ecClose').click();
    await Promise.resolve();
    check(!lines().length, 'close patrol route');
  }
  if (location.search.includes('hud')) return;
  window.testSearch('地底独立队伍');
  check([...squads.keys()].every(id => query('#searchResult [data-id="'+id+'"]')), 'independent squad search');
  TOTK.openDetail(byId.get(19800046),null);
  TOTK.switchLayer(18);
  await Promise.resolve();
  check(!lines().length, 'no route on another layer');
  window.testSearch('怪物首领');
  check(!!query('#searchResult [data-id="19800000"]'), 'patrol search');
  I18N.setLang('en');
  TOTK.openDetail(byId.get(19800000),null);
  check(query('#ecName').textContent === 'Black Boss Bokoblin' &&
    query('#ecNoteText').textContent.includes('5 followers'), 'patrol English');
  TOTK.openDetail(byId.get(19700668),null);
  check(!lines().length, 'switch to camp clears patrol');
}
