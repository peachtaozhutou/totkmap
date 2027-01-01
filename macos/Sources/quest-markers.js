// Run before the page creates indexes. SaveSummary uses the same overlay without UI tables.
(() => {
  if (window.mapScope !== 'quest' || !window.questData) return;
  const q = window.questData;
  delete window.questData;
  const markers = window.TOTK_MARKERS, catalogs = window.TOTK_CATALOGS;
  const boxes = window.TOTK_CHESTS_OFFICIAL, save = window.TOTK_EXPLORE_SAVE_MAP;
  const links = window.TOTK_CHEST_TO_EQUIP;
  const byId = new Map(markers.map(m => [m.id, m]));
  const byNo = new Map(boxes.map(b => [b.no, b]));
  const touched = new Set();
  const category = (name, layer) => catalogs.find(c => c.name === name && c.layer === layer);
  const extra = ['变更怪物', '散落装备', '装置与建材', '材料与物品', '地图藏宝'];
  for (const layer of [18, 19, 20]) {
    extra.forEach((name, i) => {
      const template = category(['西诺克斯', '武器', '左纳乌制造机', '宝箱', '残旧的地图'][i], layer);
      catalogs.push({...template, id: 20000 + layer * 10 + i, name, count: 0});
    });
  }

  function place(id, type, layer, name, east, south, height, desc = '第二探索专属') {
    const c = category(type, layer);
    let m = byId.get(id);
    if (m) {
      touched.add(m.cat);
      delete m.desc_en;
      delete m.en;
      if (window.TOTK_MARKERS_EN) delete window.TOTK_MARKERS_EN[id];
    } else {
      m = {id};
      markers.push(m);
      byId.set(id, m);
    }
    touched.add(c.id);
    Object.assign(m, {layer, cat:c.id, icon:c.icon, name, full:type + '-' + name,
                      x:south, y:east, z:height, desc});
    return m;
  }

  for (const [id, cell, east, height, south] of [
    [19002331, 'C-5', -2305.672, -687.939, 340.852],
    [19002332, 'H-8', 2547.525, -472.478, 3461.406],
  ]) {
    const m = place(id, '瘴气魔-固定', 19, '瘴气魔（第二探索 · ' + cell + '）',
                    east, south, height - 105, '第二探索专属 · 瘴气之手（幻影加侬）');
    m.en = 'Gloom Spawn (Second Quest · ' + cell + ')';
  }
  for (const [id, name] of Object.entries(q.bosses)) {
    const m = byId.get(+id);
    place(m.id, catalogs.find(c => c.id === m.cat).name, m.layer, name, m.y, m.x, m.z, '第二探索 · 种类变更');
  }
  q.points.forEach(([type, layer, name, ...coords], i) => {
    // The Lurelin bow already has a stock marker at this exact position.
    const existing = byId.get(3936);
    const reuse = type === '散落装备' && existing?.y === coords[0] && existing.x === coords[1];
    const m = place(reuse ? existing.id : 19100000 + i, type, layer, name, ...coords);
    if (type === '古栗欧克') m.desc = '第二探索新增 · 击败后请手动标记完成。';
  });
  const shrine = byId.get(71); // Dungeon085 uses local coordinates.
  shrine.desc += '\n第二探索：神庙内三处冷气果分别改为闪耀果、混乱花和烟雾蘑菇。';
  shrine.desc_en += '\nSecond Quest replaces three Ice Fruits with Dazzlefruit, Muddle Bud and Puffshroom.';
  for (const [id, items] of Object.entries(q.devices)) {
    const m = byId.get(+id);
    m.desc = items.join('、');
    m.full = m.name + '-' + m.desc;
    delete m.desc_en;
    // Stock percentages belong to a different item pool.
    if (window.TOTK_DISPENSER_INFO) delete window.TOTK_DISPENSER_INFO[id];
  }

  // Capture item identity before replacing rewards. Chest completion follows the
  // physical GUID, while maps and armor follow their item to the new chest.
  const previous = new Map(boxes.map(b => [b.guid, b.drop]));
  const ids = {};
  for (const key of ['armors', 'treasure_maps', 'sages']) {
    ids[key] = new Map();
    for (const [id, guid] of Object.entries(save[key])) {
      const item = previous.get(guid);
      if (!ids[key].has(item)) ids[key].set(item, []);
      ids[key].get(item).push(+id);
    }
  }
  for (const [no, drop, drop_zh, category] of q.rewards) {
    Object.assign(byNo.get(no), {drop, drop_zh, category});
  }
  for (const [no, kind] of Object.entries(q.kinds)) byNo.get(no).questKind = kind;
  const next = {18:0, 19:0, 20:0};
  for (const b of boxes) next[b.layer] = Math.max(next[b.layer], Number(b.no.split('-')[1]));
  q.boxes.forEach(([layer, guid, questKind, x, north, altitude_y, drop, drop_zh, category], i) => {
    const id = 'c_' + (19000001 + i);
    const no = ({18:'Gc-', 19:'Dc-', 20:'Sc-'})[layer] + (++next[layer]);
    const location_type_zh = ({18:'地表', 19:'地底', 20:'天空'})[layer];
    boxes.push({id, no, guid, questKind, x, z:-north, altitude_y, layer, drop, drop_zh, category,
                is_cave:false, location_type_zh, height_desc:altitude_y + 'm (' + location_type_zh + ')'});
    save.chests[id] = guid;
  });

  const fabricIds = new Map(Object.entries(save.fabrics).map(([id, item]) => [item, +id]));
  const weaponIds = new Map(Object.entries(save.weapons).map(([id, g]) => [g, +id]));
  const unused = new Set(weaponIds.values());
  for (const id of Object.keys(links)) delete links[id];
  function bind(b, id, type, key, name = b.drop_zh, desc = '') {
    const m = place(id, type, b.layer, name, b.x, b.z, b.altitude_y, '第二探索 · 宝箱 ' + b.no + desc);
    delete m.no;
    if (key) save[key][id] = b.guid;
    if (!links[b.id]) links[b.id] = [];
    links[b.id].push(id);
  }
  boxes.forEach((b, i) => {
    const rewardId = 19200000 + i;
    if (b.category === 'Armor') {
      bind(b, ids.armors.get(b.drop)?.shift() || rewardId, '防具', 'armors');
    } else if (q.maps[b.drop]) {
      const t = byNo.get(q.maps[b.drop]);
      const at = [t.x, -t.z, t.altitude_y].map(Math.round).join(', ');
      bind(b, ids.treasure_maps.get(b.drop).shift(), '残旧的地图', 'treasure_maps',
           b.drop_zh, '\n地底 ' + t.no + '（' + at + '） · ' + t.drop_zh);
      bind(t, 19300000 + i, '地图藏宝', null, t.drop_zh, '\n' + b.drop_zh + ' · 获取宝箱 ' + b.no);
    } else if (b.drop === 'Obj_SageWill') {
      bind(b, ids.sages.get(b.drop).shift(), '贤者的遗志', 'sages');
    } else if (q.plans[b.drop]) {
      bind(b, q.plans[b.drop], '设计图石板', null, '依盖队设计图：' + b.drop_zh);
    } else if (b.drop.startsWith('Obj_SubstituteCloth_')) {
      bind(b, fabricIds.get(b.drop) || rewardId, '滑翔帆的布料', 'fabrics');
    } else if (['Weapon', 'Shield', 'Bow'].includes(b.category)) {
      const id = weaponIds.get(b.guid) || rewardId;
      unused.delete(id);
      bind(b, id, {Weapon:'武器', Shield:'盾牌', Bow:'弓与箭'}[b.category], 'weapons');
    }
  });
  for (const id of unused) {
    const m = byId.get(id);
    touched.add(m.cat);
    markers.splice(markers.indexOf(m), 1);
    delete save.weapons[id];
  }
  const totals = new Map();
  for (const m of markers) totals.set(m.cat, (totals.get(m.cat) || 0) + 1);
  for (const c of catalogs) {
    if (touched.has(c.id)) c.count = totals.get(c.id) || 0;
    if (c.name === '宝箱') c.count = boxes.filter(b => b.layer === c.layer).length;
  }

  const materials = window.TOTK_MATERIALS;
  if (!materials) return;
  const p = materials.points;
  for (const [from, to, layer, x, z, h] of q.materials) {
    let found = false;
    for (let i = 0; i < p.length; i += 5) {
      if (p[i] !== from || p[i+1] !== layer || Math.abs(p[i+2]-x) > 0.15 ||
          Math.abs(p[i+3]-z) > 0.15 || Math.abs(p[i+4]-h) > 0.15) continue;
      p[i] = to;
      materials.materials[from].count--;
      found = true;
      break;
    }
    if (!found) p.push(to, layer, x, z, h);
    materials.materials[to].count++;
  }
  materials.meta.points = p.length / 5;
})();
