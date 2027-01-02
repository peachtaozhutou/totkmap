// Second Quest patrol origins and FittedGuide curves. The data uses the map's
// [south, east] order. Actor IDs remain decimal strings for future updates.
(() => {
  if (window.mapScope !== 'quest') return;
  const patrols = window.questPatrolData;
  delete window.questPatrolData;
  const category = '巡逻首领', icon = 'quest-patrol.png';
  const ranks = {
    Junior: ['首领波克布林', 'Boss Bokoblin'],
    Middle: ['蓝色首领波克布林', 'Blue Boss Bokoblin'],
    Senior: ['黑色首领波克布林', 'Black Boss Bokoblin']
  };
  TOTK_NAMES_EN[category] = 'Patrol Leaders';
  const groups = new Map();
  for (const layer of [18, 19]) {
    const template = TOTK_CATALOGS.find(c => c.layer === layer && c.name === '西诺克斯');
    const c = {...template, id:24000 + layer, name:category, icon, count:0,
               defaultOn:true, defaultKey:'patrols_v1'};
    groups.set(layer,c);
    TOTK_CATALOGS.push(c);
  }
  for (const [key, p] of Object.entries(patrols)) {
    const c = groups.get(p.layer);
    const [name, en] = ranks[p.rank];
    const where = p.cave ? '洞窟' : p.layer === 19 ? '地下' : '地上';
    const area = p.cave ? 'Cave' : p.layer === 19 ? 'Depths' : 'Surface';
    const desc = where + ' · 随从 ' + p.followers + ' 只 · ' + (p.path ? (p.closed ? '环线' : '非环线') : '独立队伍') +
      (p.scales ? ' · 可成长' : '') + (p.path ? '\n图标为起点，金色路线约 ' + p.meters + ' 米'
                                             : '\n图标为初始位置，没有预设巡逻路线。');
    const desc_en = area + ' · ' + p.followers + ' followers' + (p.scales ? ' · Scales' : '') +
      (p.path ? '\nPin at start · Gold ' + (p.closed ? 'loop' : 'route') + ' ≈ ' + p.meters + ' m'
              : '\nIndependent squad. Pin at spawn. No preset patrol route.');
    const questAliases = ['巡逻首领','怪物首领','波克布林首领','首领波克布林','patrol leaders','boss bokoblin'];
    if (!p.path) questAliases.push('地底独立队伍','独立队伍','independent squad');
    TOTK_MARKERS.push({id:Number(key), layer:p.layer, cat:c.id, x:p.x, y:p.y, z:p.z,
      icon, name, en, desc, desc_en, questAliases, full:[name,en,where,...questAliases].join(' ')});
    c.count++;
  }

  // Draw only the selected patrol. Removing the card, including by Escape or
  // layer changes, must not leave a path on another floor.
  let lines = [], active = null;
  const card = document.getElementById('exploreCard');
  const observer = new MutationObserver(() => {
    if (card.classList.contains('hidden')) clear();
  });
  function clear() {
    observer.disconnect();
    active = null;
    for (const line of lines) line.remove();
    lines = [];
  }
  window.showPatrolRoute = marker => {
    clear();
    const p = patrols[marker?.id];
    if (!p?.path || p.layer !== TOTK.state.layer) return;
    active = p;
    const stroke = (color,weight) => L.polyline(p.path, {
      color, weight, opacity:0.95, lineCap:'round', lineJoin:'round', interactive:false
    }).addTo(TOTK.map);
    lines = [stroke('#382116',5.5), stroke('#ffcd4b',2.8)];
    observer.observe(card,{attributes:true,attributeFilter:['class']});
  };
  window.patrolBounds = el => {
    if (el !== card || !active) return null;
    const points = active.path.map(ll => TOTK.map.latLngToContainerPoint(ll));
    const x = points.map(p => p.x), y = points.map(p => p.y);
    return {left: Math.min(...x)-16, right: Math.max(...x)+16,
            top: Math.min(...y)-16, bottom: Math.max(...y)+16};
  };
})();
