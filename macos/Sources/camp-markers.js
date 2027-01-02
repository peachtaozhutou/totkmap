// Run after the edition-specific chest table has been applied, before indexing.
// Camp IDs are manual map pins only. Keep them out of the save and progress maps.
(() => {
  const {labels, kits, sites, questSites} = window.campData;
  delete window.campData;
  const quest = window.mapScope === 'quest';
  if (quest) sites.push(...questSites);
  const name = '怪物营地', en = 'Monster Camp', icon = 'monster-camp.png';
  window.TOTK_NAMES_EN[name] = en;
  const types = {
    camp:['怪物营地','Monster Camp'], cave:['洞窟营地','Cave Camp'],
    well:['井下营地','Well Camp'], mine:['矿区营地','Mining Camp'],
    skull:['骷髅岩','Skull Rock'], zonai:['魔像据点','Construct Camp'],
    pirate:['海盗船','Pirate Ship'], lurelin:['沃托里村','Lurelin Village']
  };
  const slots = [
    ['武器','Weapon'], ['武器余料','Weapon fuse'], ['弓','Bow'], ['箭头','Arrow'],
    ['盾','Shield'], ['盾牌余料','Shield fuse'], ['背篓','Basket'], ['工具','Tool'], ['护具','Armor']
  ];
  const groups = new Map();
  for (const layer of [18, 19, 20]) {
    const template = TOTK_CATALOGS.find(c => c.layer === layer && c.name === '西诺克斯');
    const c = {...template, id:23000 + layer, name, icon, count:0, showName:false,
               defaultOn:true, defaultKey:'camps_v1'};
    TOTK_CATALOGS.push(c);
    groups.set(layer, c);
  }
  // Chest numbers come from direct encounter links, never a radius search.
  const boxes = new Map(TOTK_CHESTS_OFFICIAL.map(b => [b.no, b]));
  for (const [id, layer, type, flags, no, basePos, baseTeam, questPos, questTeam] of sites) {
    const c = groups.get(layer);
    const [y,x,z] = (quest && questPos) || basePos;
    const team = (quest && questTeam) || baseTeam;
    const total = team.reduce((n, [,count]) => n + count, 0);
    const full = [...new Set([name, en, ...types[type], ...team.flatMap(([k]) => labels[kits[k][0]])])].join(' ');
    const camp = {type, flags, team, total, chest:boxes.get(no)};
    TOTK_MARKERS.push({id, layer, cat:c.id, icon, x, y, z, name, en, full, desc:'', camp});
    c.count++;
  }

  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  window.campCard = (container, m, isEn) => {
    const {type, flags, team, total, chest} = m.camp;
    const lang = isEn ? 1 : 0, label = i => labels[i][lang];
    const edition = quest ? (isEn ? 'Second Quest' : '第二探索') : (isEn ? 'Original' : '原版');
    document.getElementById('ecChip').textContent = (isEn ? en : name) + ' · ' + edition;
    const enemies = total + (total === 1 ? ' enemy' : ' enemies');
    const title = type === 'camp'
      ? (isEn ? enemies + ' · ' + team.length + (team.length === 1 ? ' loadout' : ' loadouts')
              : total + ' 只怪物 · ' + team.length + ' 种配置')
      : types[type][lang] + ' · ' + (isEn ? enemies : total + ' 只');
    document.getElementById('ecName').textContent = title;
    const panel = add(container, 'div', 'camp-panel');
    if (chest) {
      const button = add(panel, 'button', 'camp-reward');
      button.type = 'button';
      const opened = window.TOTK.state.done[chest.id];
      add(button, 'span', '', (opened ? '✓ ' : '') + (isEn ? 'Chest ' : '宝箱 ') + chest.no);
      const reward = chest.drop_zh || chest.drop;
      add(button, 'b', '', isEn ? I18N.nameOf(reward) : reward);
      add(button, 'span', '', '›');
      button.addEventListener('click', () => window.TOTK.openChestDetail(chest, null));
    }
    if (flags & 1) add(panel, 'div', 'camp-note', isEn
      ? 'Some enemies depend on quest progress.' : '部分怪物的出现受任务进度影响。');
    if (quest && (flags & 2)) add(panel, 'div', 'camp-note', isEn
      ? 'One replacement at the same location is unverified.' : '有 1 只按同坐标替换匹配，待实测。');
    const loot = new Set();
    for (const [index, count] of team) {
      const [enemy, scale, gear, drops] = kits[index];
      const row = add(panel, 'div', 'camp-unit');
      const head = add(row, 'div', 'camp-line');
      add(head, 'b', '', label(enemy));
      if (scale) add(head, 'small', '', isEn ? 'Scales' : '可成长');
      add(head, 'b', 'camp-qty', '×' + count);
      const parts = [];
      for (const [slot, i, unverified] of gear) {
        if (unverified) {
          const field = slot === 2 ? (isEn ? 'Bow slot' : '弓栏') : slots[slot][lang];
          parts.push(field + ' ' + label(i) + (isEn ? ' (unverified)' : '（待确认）'));
        } else if (slot === 1 || slot === 5) {
          parts[parts.length-1] += ' ＋ ' + label(i);
        } else parts.push(slots[slot][lang] + ' ' + label(i));
      }
      if (parts.length) add(row, 'div', 'camp-gear', parts.join(' · '));
      for (const drop of drops) loot.add(label(drop));
      if (!drops.length) add(row, 'div', 'camp-note', isEn ? 'Drops unverified' : '掉落待确认');
    }
    if (loot.size) {
      const footer = add(panel, 'div', 'camp-loot');
      add(footer, 'b', '', isEn ? 'Possible drops' : '可能掉落');
      add(footer, 'div', '', [...loot].join(isEn ? ', ' : '、'));
    }
    if (team.some(([i]) => kits[i][1])) add(panel, 'div', 'camp-note', isEn
      ? 'Base ranks shown. Enemy ranks and drops can change with world XP.'
      : '显示基础配置。可成长怪物的等级和掉落可能随世界经验变化。');
  };
})();
