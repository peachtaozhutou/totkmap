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
  // Slot numbers are part of the saved filter IDs. Leave retired slots unused.
  const extra = [[1,'散落装备','武器'], [4,'地图藏宝','残旧的地图']];
  for (const layer of [18, 19, 20]) {
    for (const [slot, name, source] of extra) {
      catalogs.push({...category(source, layer), id: 20000 + layer * 10 + slot, name, count: 0});
    }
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
  const partPoints = [];
  for (const [id, type, layer, name, ...coords] of q.points) {
    if (type === '装置与建材') {
      if (window.TOTK_MATERIALS) partPoints.push([id,layer,name,...coords]);
      continue;
    }
    place(id, type, layer, name, ...coords);
  }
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
    const is_cave = no === 'Gc-881'; // Cave_Firone_0023
    boxes.push({id, no, guid, questKind, x, z:-north, altitude_y, layer, drop, drop_zh, category,
                is_cave, location_type_zh:is_cave ? '海利亚湖的漩涡洞窟' : location_type_zh,
                height_desc:altitude_y + 'm (' + location_type_zh + ')'});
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
  // Six stock equipment pins had no save mapping. Their physical chests have
  // already been rebound above. Never remove a pin now used by a new reward.
  for (const [id, no] of [[2536,'Gc-672'],[2557,'Gc-662'],[3329,'Gc-812'],
                          [3629,'Gc-044'],[3929,'Gc-162'],[3930,'Gc-058']]) {
    const m=byId.get(id), b=byNo.get(no);
    if (m && b && !weaponIds.has(b.guid) &&
        Math.hypot(m.y-b.x, m.x-b.z, m.z-b.altitude_y)<0.12) unused.add(id);
  }
  for (const id of unused) {
    const m = byId.get(id);
    touched.add(m.cat);
    markers.splice(markers.indexOf(m), 1);
    byId.delete(id);
    delete save.weapons[id];
  }
  // Event rewards use acquisition flags. These are NPC / quest reference
  // locations, never synthetic chests. Keep the same IDs in SaveSummary.
  function reward(id, type, key, zh, en, where, source, sourceEn, actor = key) {
    const ref = Number.isInteger(where) ? byId.get(where) : null;
    const [layer,x,z,h] = ref ? [ref.layer,ref.y,ref.x,ref.z] : where;
    const m = place(id,type,layer,zh,x,z,h,source);
    m.en = en;
    m.desc_en = sourceEn;
    if (window.TOTK_MARKERS_EN) TOTK_MARKERS_EN[id]=en;
    m.full += ' ' + en + ' ' + actor;
    m.questAliases = [zh,en,actor].map(t=>t.toLowerCase());
    if (window.TOTK_NAMES_EN) TOTK_NAMES_EN[zh]=en;
    if (type==='滑翔帆的布料') save.fabrics[id]=key;
    else (save.questRewards ??= {})[id]=key;
  }
  function fabric(id, suffix, zh, en, where, source, sourceEn) {
    reward(id,'滑翔帆的布料','Obj_SubstituteCloth_'+suffix,zh,en,where,
           source+(/[。！？]$/.test(source) ? '' : '。')+'按布料获取记录同步。',sourceEn+'. Marked when the fabric is obtained.');
  }
  fabric(2777,'29','鼓隆英杰的布料','Goron-Champion Fabric',2777,
    '死亡之山矿车赛道 · 超高难度的死亡之山赛道！','Death Mountain mine-cart course · The Death Mountain Special Course');
  fabric(2876,'52','塞尔达公主的布料','Princess Zelda Fabric',2876,
    '时之神殿屋顶 · 初始空岛的渊源','Temple of Time roof · Legend of the Great Sky Island');
  fabric(19400001,'00','鼓隆族的布料','Goron Fabric',[18,1670,-2426,383],
    '鼓隆城 · 鼓隆们的赏月，交付照片','Goron City · Moon-Gazing Gorons, show the photo');
  fabric(19400002,'04','左纳乌的布料','Zonai Fabric',[18,1817.5,992.8,113.3],
    '卡卡利科村 · 远古史诗巡礼，回报布古力','Kakariko Village · A Trip through History, report to Bugut');
  fabric(19400003,'08','左纳乌调查队的布料','Zonai Survey Team Fabric',[18,371.41,-3089.78,174.78],
    '德依布朗遗迹 · 石碑事件，具体分支待确认','Thyphlo Ruins · stone tablet event, conditions unverified');
  fabric(19400004,'30','利特英杰的布料','Rito-Champion Fabric',[18,-3794,-2321,163],
    '飞行训练场 · 利特族的新式飞行训练，标记为任务起点','Flight Range · Kaneli’s Flight Training, quest start');
  fabric(19400005,'31','卓拉英杰的布料','Zora-Champion Fabric',[18,3269,-542,156],
    '卓拉领地 · 伫立月下的卓拉公主，交付照片','Zora’s Domain · The Moonlit Princess, show the photo');
  fabric(19400006,'32','格鲁德英杰的布料','Gerudo-Champion Fabric',3872,
    '格鲁德小镇珠宝店 · 下落不明的老板，救出艾夏后回店','Gerudo Town jewelry shop · The Missing Owner, return after rescuing Isha');
  fabric(19400007,'34','波克布林的布料','Bokoblin Fabric',[18,3961,-1640,128],
    '一始村 · 只属于我的怪物收藏品5','Tarrey Town · A Monstrous Collection V');
  fabric(19400008,'53','格鲁德王的布料','Gerudo-King Fabric',[18,1836.7,955.7,116.9],
    '卡卡利科村 · 来自古代的信息，向里德乌报告','Kakariko Village · Messages from an Ancient Era, report to Wortsworth');
  // Both rewards are from the same soldier. Do not imply two separate NPCs.
  for (const [id,suffix,zh,en] of [[19400009,'26','回忆服的布料','Tunic of Memories Fabric'],
                                   [19400010,'51','新式·英杰服的布料',"Champion's Leathers Fabric"]]) {
    fabric(id,suffix,zh,en,[18,-252.07,-86.17,8.63],
      '监视堡垒 · 士兵事件参考位置。两款布料来自同一士兵的不同分支，领取条件待实测',
      'Lookout Landing · approximate location. Both fabrics come from different branches of the same soldier event, conditions unverified');
  }
  reward(19400011,'盾牌','0xa7b9ea5c','海利亚盾','Hylian Shield',8725,
    '忘却神殿 · 完成三泉的献鳞任务后，向母亲女神像祈祷。按海利亚盾获取记录同步。',
    'Forgotten Temple · pray to the Mother Goddess Statue after offering scales at all three springs. Tracks shield acquisition.','Weapon_Shield_030');
  reward(19400012,'防具','0x431d2f8e','蓝色大虾衬衫 ★','Island Lobster Shirt ★',[18,2889,3437,0],
    '沃托里村 · 爸爸的蓝色衬衫。此处为任务起点，一星款防御 5，基础款在 Gc-854。按一星款获取记录同步。',
    'Lurelin Village · Dad’s Blue Shirt quest start. The ★ version has 5 defense. Gc-854 holds the base shirt. Tracks the ★ version.','Armor_175_Upper_2');
  const totals = new Map();
  for (const m of markers) totals.set(m.cat, (totals.get(m.cat) || 0) + 1);
  for (const c of catalogs) {
    if (touched.has(c.id)) c.count = totals.get(c.id) || 0;
    if (c.name === '宝箱') c.count = boxes.filter(b => b.layer === c.layer).length;
  }

  const materials = window.TOTK_MATERIALS;
  if (!materials) return;
  const p = materials.points;
  // Append to the material index so the existing 112 materials retain their
  // IDs and point order. A material's point indices start over on each layer.
  const parts = new Map();
  const names = window.TOTK_NAMES_EN || {};
  materials.questCategories = [];
  function group(cat, en, usage, entries) {
    materials.questCategories.push(cat);
    names[cat] = en;
    for (const [cn, label, entry, hint = usage, sourceName = cn] of entries) {
      const m = {id:materials.materials.length, cat, cn, entry, actors:[entry],
                 count:0, questSpots:{}, questUsage:hint,
                 questIcon:'assets/materials/'+entry+'.png?v=2'};
      names[cn] ??= label;
      materials.materials.push(m);
      parts.set(sourceName, m);
    }
  }

  group('左纳乌装置','Zonai Devices',['究极手组装','Ultrahand assembly'],[
    ['小轮胎','Small Wheel','SpObj_FastWheel_A_01'],
    ['操纵杆','Steering Stick','SpObj_ControlStick_A_01'],
    ['平台车','Cart','SpObj_Cart_A_01'],
    ['滑橇','Sled','SpObj_SlipBoard_A_01'],
    ['风扇机','Fan','SpObj_WindGenerator_A_01'],
    ['热气球','Balloon','SpObj_BalloonEnvelope_A_01'],
    ['浮游石','Hover Stone','SpObj_FloatingStone_A_01'],
    ['弹簧','Spring','SpObj_SpringPiston_A_01'],
    ['火龙头','Flame Emitter','SpObj_FlameThrower_A_01'],
    ['雷龙头','Shock Emitter','SpObj_ElectricBoxGenerator'],
    ['灯','Light','SpObj_FlashLight_A_01'],
    ['计时炸弹','Time Bomb','SpObj_TimerBomb_A_01'],
    ['备用电池','Battery','SpObj_EnergyBank_A_01'],
    ['大容量电池','Big Battery','SpObj_EnergyBank_A_02']
  ]);
  group('强力左纳乌装置','Mighty Zonai Devices',['强力装置 · 究极手组装','Mighty device · Ultrahand assembly'],[
    ['强力翼','Mighty Wing','SpObj_LiftGeneratorWing_Gold'],
    ['强力热气球','Mighty Balloon','SpObj_BalloonEnvelope_Gold'],
    ['强力热气球胶囊','Mighty Balloon Capsule','SpObj_BalloonEnvelope_Capsule_Gold',['装置胶囊 · 可收入背包','Device capsule · Store in pouch']],
    ['强力弹簧','Mighty Spring','SpObj_SpringPiston_Gold'],
    ['强力火龙头','Mighty Flame Emitter','SpObj_FlameThrower_Gold'],
    ['强力雷龙头','Mighty Shock Emitter','SpObj_ElectricBoxGenerator_Gold'],
    ['强力光线头','Mighty Beam Emitter','SpObj_Beamos_Gold'],
    ['强力放水栓','Mighty Hydrant','SpObj_WaterPump_Gold'],
    ['强力大炮','Mighty Cannon','SpObj_Cannon_Gold']
  ]);
  group('岩石','Rocks',['余料建造','Fuse'],[
    ['蓝色岩石','Blue Stone','AsbObj_SharpRock_Blue',['余料建造 · 攻击力 +5 · 可砍树','Fuse +5 · Tree cutting']],
    ['黑色岩石','Black Stone','AsbObj_SharpRock_Black',['余料建造 · 攻击力 +10 · 可砍树','Fuse +10 · Tree cutting']],
    ['冰岩碎片','Ice Shard','AsbObj_SharpRock_Ice',['余料建造 · 攻击力 +2 · 冰属性','Fuse +2 · Ice']],
    ['熔岩碎片','Fire Shard','AsbObj_SharpRock_Fire',['余料建造 · 攻击力 +10 · 火属性','Fuse +10 · Fire']],
    ['尖石','Sharp Rock','AsbObj_SharpRock_Arena',['配图参考原位置的普通尖石模型，实际外观待确认','Reference image from the original Sharp Rock. Appearance unconfirmed.']]
  ]);
  group('机械零件','Mechanical Parts',['机械组装','Machine assembly'],[
    ['马达','Motor','DgnObj_Motor_A_01',['通电后转轴旋转，可在轴端安装螺旋桨产生风力','The shaft spins when powered. Attach a propeller to the shaft to create airflow.']],
    ['螺旋桨','Propeller','DgnObj_PropellerAndWind',['将中心固定在马达转轴上，旋转时产生风力','Attach the hub to a motor shaft to generate airflow as it spins.']],
    // The unqualified name 电池 already denotes the player's Energy Cell.
    ['蓄电池','Electric Battery','DgnObj_SwitchElectric_Dynamic',['游戏名「电池」· 接入电源后储电，可给电力机关供电。与左纳乌备用电池用途不同','Stores electricity for electrical mechanisms. Separate from Zonai batteries.'],'电池'],
    ['左纳乌轮','Zonai Wheel','AsbObj_ZonauGimbal'],
    ['滑块','Slider','DgnObj_Zonau_SliderBox_A_02']
  ]);
  group('建材与杂物','Building Parts & Objects',['场景物件','World object'],[
    ['轻质石板','Light Stone Slab','AsbObj_StoneLightSquare_A_M_01',['究极手组装 · 建材','Ultrahand · Building material']],
    ['白色木板','White Plank','AsbObj_WhiteWoodRectangle_A_M_01',['究极手组装 · 建材','Ultrahand · Building material']],
    ['黄金尖刺球','Gold Spiked Ball','Obj_SpikeBall_Gold'],
    ['左纳乌容器','Zonai Container','Obj_ZonauContainer_A_07'],
    ['金色海象','Gold-Seal Toy','TwnObj_GerudoDoll_Gold']
  ]);
  group('怪物素材','Monster Parts',['第二探索专属 · 卡卡利科村杂货店货架','Second Quest · Kakariko Village shop display'],[
    ['卡瓦纳的翅膀','Aerowana Wing','Item_Enemy_124_Middle'],
    ['卡派玛的翅膀','Aeropaima Wing','Item_Enemy_124_Senior']
  ]);
  group('食物','Food',['烤制食物','Roasted food'],[
    ['烤生命鲈鱼','Roasted Hearty Bass','Item_RoastFish_02'],
    ['烤鲷鱼','Roasted Porgy','Item_RoastFish_09_F',['大剑鲷鱼烤制 · 攻击力提升','Roasted Mighty Porgy · Attack Up']],
    ['烤苹果','Baked Apple','Item_Roast_03'],
    ['兽肉','Raw Meat','Item_Meat_01',['卡拉卡拉集市 · 烹饪用','Kara Kara Bazaar · Cooking ingredient']]
  ]);
  // Keep the original material point order, including the three shop fish
  // already appended in earlier versions. Merchant stock stays on the shop pin.
  const byEntry = new Map(materials.materials.map(m => [m.entry, m]));
  for (const [id, from, to, layer, x, z, h] of q.materials) {
    const m = typeof to === 'string' ? byEntry.get(to) : materials.materials[to];
    let offset = p.length;
    if (from !== null) {
      for (let i = 0; i < p.length; i += 5) {
        if (p[i] !== from || p[i+1] !== layer || Math.abs(p[i+2]-x) > 0.15 ||
            Math.abs(p[i+3]-z) > 0.15 || Math.abs(p[i+4]-h) > 0.15) continue;
        offset = i;
        p[i] = m.id;
        materials.materials[from].count--;
        break;
      }
    }
    if (offset === p.length) p.push(m.id, layer, x, z, h);
    m.count++;
    if (m.questSpots) (m.questSpots[layer] ??= []).push(id);
    // The UI indexes each material separately per layer, after all replacements.
    m.questItems ??= {};
    (m.questItems[layer] ??= []).push([id, p[offset+2], p[offset+3], p[offset+4]]);
  }
  for (const [id,layer,cn,x,z,h] of partPoints) {
    const m = parts.get(cn);
    if (!m) throw Error('Unknown Second Quest material '+cn);
    (m.questSpots[layer] ??= []).push(id);
    p.push(m.id,layer,x,z,h);
    m.count++;
  }
  materials.meta.count = materials.materials.length;
  materials.meta.points = p.length / 5;
})();
