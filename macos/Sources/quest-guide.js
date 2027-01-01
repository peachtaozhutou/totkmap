// Second Quest 1.15 only. The web view and the read-only save helper share the
// first section. All changes are in memory and discarded on edition changes.
(() => {
  if (window.mapScope !== 'quest' || !window.questGuideData) return;
  const q = window.questGuideData;
  delete window.questGuideData;
  const byId = new Map(TOTK_MARKERS.map(m => [m.id, m]));
  const boxes = new Map(TOTK_CHESTS_OFFICIAL.map(b => [b.no, b]));
  const save = TOTK_EXPLORE_SAVE_MAP;
  const pair = i => q.labels[i];
  const local = (i, lang) => pair(i)[lang];
  const names = (ids, lang) => ids.map(i => local(i, lang)).join(lang ? ', ' : '、');
  const both = fn => [fn(0), fn(1)];
  const itemName = (k, lang) => local(q.gear[k] ?? q.bonus[k], lang);
  const dict = window.TOTK_NAMES_EN || {};
  const cat = (layer, name) => TOTK_CATALOGS.find(c => c.layer === layer && c.name === name);
  const linked = b => (TOTK_CHEST_TO_EQUIP[b.id] || []).map(id => byId.get(id));

  // These four *per-placement* flags are present in both GameData and progress.sav.
  // D-5 has no such flag. Never substitute a species kill counter for its individual mark.
  for (const [id, [east, flag]] of Object.entries(q.drakes)) {
    const m = byId.get(+id);
    if (!m || m.y !== east) throw Error('Unexpected Second Quest Gleeok ' + id);
    if (flag) {
      save.bosses[id] = flag;
      CompletismHashes.BOSSES_GLEEOKS_DEFEATED.push(Number(flag));
    }
    m.desc = flag ? '第二探索新增 · 可从存档同步击败状态。' : '第二探索 · D-5 高空。击败后请手动标记。';
    m.desc_en = flag ? 'Second Quest. Defeat status syncs from your save.' : 'Above D-5. Mark this Gleeok manually after defeating it.';
  }

  // The Lynel badge is sourced separately from the marker name.
  const lynels = window.TOTK_WORLD_XP_DATA?.lynelInfo;
  if (lynels) {
    lynels[2567].t=2;
    lynels[2141].s=lynels[2568].s=1;
  }
  // The fire fabric chest lacks a registered placement flag. Its unique reward
  // has a persistent IsGet flag even after delivery to the dye shop.
  const fire = TOTK_CHESTS_OFFICIAL.find(b => b.drop === 'Obj_SubstituteCloth_60');
  save.fabrics[linked(fire)[0].id] = fire.drop;
  fire.questGet = 0x1debe051;
  save.questRewards = {[fire.id]: '0x1debe051'};

  // Recipe costs belong to the step before upgrading. A missing first recipe
  // can indicate an exchange. Do not manufacture a Great Fairy cost for it.
  const armors = new Map(TOTK_ARMORS.map(a => [a.key, a]));
  const shop = byId.get(2620);
  const sets = {King:'国王', RedOoT:'鼓隆', BlueOoT:'卓拉', RedKoho:'织梦之勇者·红', BlueKoho:'织梦之勇者·蓝', 1043:'先民'};
  function recipe(step, [def, stars, mats]) {
    Object.assign(step, {def, stars, mats:mats.map(([i,n]) => ({zh:local(i,0), en:local(i,1), n}))});
    return step;
  }
  for (const row of Object.values(TOTK_ARMOR_UPGRADE)) {
    for (const step of row.steps) if (q.recipes[step.id]) recipe(step, q.recipes[step.id]);
  }
  for (const [key, levels] of Object.entries(q.armor)) {
    const [, family, slot] = key.split('_');
    const steps = levels.map(([label, ...cost], i) =>
      recipe({id:i ? key+'_'+(i+1) : key, lv:i+1, zh:local(label,0)}, cost));
    const name = steps[0].zh;
    TOTK_ARMOR_UPGRADE[key] = {zh:name, slot, steps};
    if (!armors.has(key)) {
      const a = {key, name, slot:({Head:'头部',Upper:'上装',Lower:'下装'})[slot],
        set:sets[family] || '', setId:'Armor_'+family, setSize:sets[family] ? 3 : 1,
        rank:1, alias:[], reqTasks:[], desc:'', how:'宝箱'};
      TOTK_ARMORS.push(a);
      armors.set(key, a);
    }
    const a = armors.get(key);
    a.next = steps[1].id;
    if (steps[1].zh !== name && !a.alias.includes(steps[1].zh)) a.alias.push(steps[1].zh);
    if (/^Armor_(Blue|Red)/.test(key)) {
      Object.assign(a, {how:'商店购买', buy:400, rank:2, gx:shop.y, gz:shop.x, gy:shop.z,
                        mapX:shop.x, mapY:shop.y, layer:shop.layer, posValid:true, posSrc:'shop'});
    }
  }
  for (const a of armors.values()) {
    const steps = TOTK_ARMOR_UPGRADE[a.key]?.steps;
    if (steps?.length) a.def = steps[(a.rank || 1)-1]?.def ?? steps[0].def;
  }
  for (const b of boxes.values()) {
    const a = armors.get(b.drop);
    if (!a) continue;
    Object.assign(a, {gx:b.x, gz:b.z, gy:b.altitude_y, mapX:b.z, mapY:b.x, layer:b.layer,
      layerCn:({18:'地表',19:'地底',20:'天空'})[b.layer], hasHeight:true, posValid:true,
      posSrc:'chest', how:'宝箱', rawDesc:b.no, reqTasks:[], req:null, note:b.no});
  }
  if (!window.TOTK_SHADOW_WEAPONS) return; // JavaScriptCore finishes here.

  function rename(m, zh, en) {
    m.name = zh;
    m.en = en;
    if (window.TOTK_MARKERS_EN) TOTK_MARKERS_EN[m.id] = en;
    m.full = catName(m) + ' ' + zh + ' ' + en;
  }
  const catNames = new Map(TOTK_CATALOGS.map(c => [c.id,c.name]));
  const catName = m => catNames.get(m.cat) || '';
  function describe(m, zh, en) {
    m.desc = zh;
    m.desc_en = en;
  }
  function aliases(m, values) {
    const terms = values.filter(Boolean);
    m.full += ' ' + terms.join(' ');
    m.questAliases = terms.map(t => t.toLowerCase());
  }
  for (const index of [...Object.values(q.gear), ...Object.values(q.bonus)]) {
    dict[local(index,0)] = local(index,1);
  }
  Object.assign(dict, {'变更怪物':'Changed monsters','散落装备':'Loose equipment','装置与建材':'Devices & building parts',
    '材料与物品':'Materials & items','地图藏宝':'Old Map treasures','怪物配装':'Monster gear','装备变化':'Equipment changes',
    '先民':'Ancient','织梦之勇者·红':'Red Mail','织梦之勇者·蓝':'Blue Mail'});
  // The chest card links to the first marker. Keep the physical reward ahead
  // of a secondary Old Map destination, independent of treasure table order.
  for (const ids of Object.values(TOTK_CHEST_TO_EQUIP)) {
    if (ids.length>1) ids.sort((a,b)=>Number(catName(byId.get(a))==='地图藏宝')-Number(catName(byId.get(b))==='地图藏宝'));
  }
  // A shop can sell several variants at one position. Keep the one stock marker
  // and give exact product searches priority over guide/loot pool mentions.
  rename(shop,'萨格诺防具店',"Cece's Armor Shop");
  const trades = Object.entries(q.trades);
  const baseKey = k => k.replace(/_2$/, '');
  const products = trades.flatMap(([,keys]) => keys.slice(0,2));
  aliases(shop, ['哈特诺村','萨格诺','Cece',...products.flatMap(k => [k, baseKey(k), ...pair(q.gear[baseKey(k)])])]);
  describe(shop,
    '每件基础防具可选一种一星款式。新款标价 400，原款标价 300。解锁、扣款和补货以游戏为准。\n回购 · '+names(q.cece,0),
    'Trade one base piece for one ★ variant. Listed prices are 400 for a color variant or 300 for the original. Check availability and charges in game.\nBuyback · '+names(q.cece,1));

  const armorInfo = {
    King:['成套穿戴可加深与随从贤者的羁绊。','Wear the set to strengthen your bond with the sages.'],
    RedOoT:['防火','Flame Guard'], BlueOoT:['游泳加速','Swim Speed Up'],
    RedKoho:['攻击力提升','Attack Up'], BlueKoho:['偏重防御','Higher defense'],
    Medoh:['寒冷时攻击力提升','Cold Weather Attack'], Rudania:['炎热时攻击力提升','Hot Weather Attack'],
    Ruta:['防滑','Slip Resistance'], Naboris:['雷雨时攻击力提升','Stormy Weather Attack'],
    Mineru:['减少左纳乌能源消耗','Energy Up'], 1043:['一星起改名为先民系列。','Renamed after the first upgrade.']
  };
  const effects = {
    Weapon_Sword_Phantom:['瘴气缠绕，剩一颗心时攻击增强','Gloom weapon. Stronger at one heart.'],
    Weapon_Sword_Razor:['突击强化，濒临损坏时威力提高','Stronger rush attacks and extra power near breaking.'],
    Weapon_Sword_Giant:['余料附加耐久 +500%','+500% added Fuse durability'],
    Weapon_Sword_Gale:['投掷距离增加','Longer throws'],
    Weapon_Sword_Koho:['投掷时释放剑气','Throw to release a blade beam.'],
    Weapon_Spear_Evil:['瘴气侵蚀使用者，不死族使用时增强','Inflicts gloom on the wielder. Stronger in undead hands.'],
    Weapon_Shield_Hylia:['抵御火焰和雷电','Resists fire and electricity'],
    Weapon_Shield_Phantom:['瘴气缠绕，剩一颗心时盾击增强','Gloom shield. Stronger shield bashes at one heart.'],
    Weapon_Shield_SotE:['装备在盾牌栏，左手防御可打出暴击','Shield slot. Left-hand defense can deal critical hits.'],
    Weapon_Bow_Hylia:['快速连续射箭','Rapid consecutive shots']
  };
  const statedLife = {Weapon_Bow_Hylia:80, Weapon_Shield_Hylia:90, Weapon_Shield_Phantom:100, Weapon_Shield_SotE:72};
  function stats(key, lang) {
    const [,atk,life] = q.stats[key], shield = key.startsWith('Weapon_Shield');
    const label = shield ? ['盾防','Guard'] : ['攻击','Attack'];
    const dur = statedLife[key] ? (lang ? 'Listed durability ' : '文案耐久 ')+statedLife[key]+' · MaxLife '+life : (lang ? 'Durability ' : '耐久 ')+life;
    return label[lang]+' '+atk+' · '+dur+'\n'+effects[key][lang];
  }
  const hints = {
    'Sc-048':['采石之岛。','Sky Mine.'],
    'Sc-090':['星见之岛内部。','Inside Starview Island.'],
    'Sc-140':['左纳尼乌姆制炼之岛。','Zonaite Forge Island.'],
    'Gc-292':['密兹达湖的洞窟。穿齐异次元恶灵头盔 Gc-056、铠甲 Gc-319、护胫 Gc-523 开门。','At Cephla Lake Cave, wear the Evil Spirit Mask (Gc-056), Armor (Gc-319) and Greaves (Gc-523) to open the door.'],
    'Sc-060':['祓暗之岛。','Lightcast Island.'],
    'Gc-212':['点燃海拉鲁城堡船坞顶部的大火盆，宝箱出现后取得幻影盾。','Light the large brazier at the top of Hyrule Castle Docks to reveal the Phantom Shield chest.'],
    'Gc-691':['北格鲁德遗迹地下。进入第八位英雄相关密室，八宝匕首在盾牌栏。','Enter the Eighth Heroine chamber beneath the North Gerudo Ruins. Check the shield slot.'],
    'Sc-141':['格鲁德空域 · 击败岛上的古栗欧克王。','Gerudo Sky. Defeat the King Gleeok on the island.'],
    'Sc-030':['海布拉空域 · 击败岛上的古栗欧克王。','Hebra Sky. Defeat the King Gleeok on the island.'],
    'Sc-164':['哈特尔空域 · 击败岛上的古栗欧克王。','Necluda Sky. Defeat the King Gleeok on the island.'],
    'Gc-013':['比隆雪原北边的洞窟。','North Biron Snowshelf Cave.'],
    'Gc-141':['蜥蜴地洞。','Lizard’s Burrow.'],
    'Gc-483':['卓拉领地地下的洞窟。','Cave Under Zora’s Domain.'],
    'Gc-680':['西格鲁德地下遗迹。','West Gerudo Underground Ruins.'],
    'Gc-044':['德依布朗遗迹。完成遗迹系列解谜后取箱。','Complete the Thyphlo Ruins puzzles to reach this chest.'],
    'Sc-121':['初始空岛 · 无尽的洞窟。强化后改名先民头饰。','Bottomless Cave, Great Sky Island. Upgrading renames the circlet.'],
    'Dc-026':['灼热竞技场。箱内是大鼓隆之剑，用坏后按配置掉落断裂的巨人之剑。','Scorching Coliseum. The chest contains Biggoron’s Sword. Breaking it is configured to drop the Broken Giant’s Knife.'],
    'Dc-271':['沙漠竞技场 · 黄昏之弓。','Desert Coliseum. Dusk Bow.'],
    'Gc-056':['骷髅池塘的洞窟 · 恶灵之枪开门所需。','Skull Lake Cave. Required for the Evil Spirit Trident.'],
    'Gc-319':['阿卡莱堡垒遗迹山顶洞窟 · 恶灵之枪开门所需。','Akkala Citadel Ruins Summit Cave. Required for the Evil Spirit Trident.'],
    'Gc-523':['朽烂千年古树内部 · 恶灵之枪开门所需。','Inside the Ancient Tree Stump. Required for the Evil Spirit Trident.']
  };
  for (const [no,keys] of trades) {
    hints[no] = both(l => (l ? 'Bring to Cece in Hateno Village for a ★ variant · ' : '哈特诺村萨格诺防具店一星兑换材料 · ')+
      names(keys.slice(0,2).map(k => q.gear[baseKey(k)]),l));
  }
  for (const [no,hint] of Object.entries(hints)) {
    const b = boxes.get(no);
    const tr = TOTK_CHEST_TRIGGER[b.id];
    if (no === 'Gc-212' || no === 'Gc-292' || ['Sc-141','Sc-030','Sc-164'].includes(no)) {
      TOTK_CHEST_TRIGGER[b.id] = {...tr, k:no.startsWith('Sc') ? 'combat' : 'quest', zh:hint[0], en:hint[1]};
    } else b.questNote = hint;
    for (const m of linked(b)) {
      if (catName(m)==='地图藏宝') continue;
      const text = both(l => {
        let extra = effects[b.drop] ? stats(b.drop,l) : armorInfo[b.drop.split('_')[1]]?.[l];
        if (no==='Dc-026') extra = itemName('Weapon_Sword_Giant',l)+' · '+stats('Weapon_Sword_Giant',l);
        return [no+' · '+hint[l],extra].filter(Boolean).join('\n');
      });
      describe(m,...text);
      if (no==='Dc-026') aliases(m, ['Weapon_Sword_Giant',...pair(q.gear.Weapon_Sword_Giant)]);
      if (q.gear[b.drop] != null) aliases(m,[b.drop,...pair(q.gear[b.drop])]);
      if (no==='Sc-121') m.full += ' 先民头饰';
    }
  }
  const sword = byId.get(19100528);
  aliases(sword, ['Weapon_Sword_Phantom',...pair(q.gear.Weapon_Sword_Phantom)]);
  describe(sword,'海拉鲁城堡本丸最高塔尖破口，直接拾取。\n'+stats('Weapon_Sword_Phantom',0),
    'Pick it up in the broken spire above Hyrule Castle Sanctum.\n'+stats('Weapon_Sword_Phantom',1));
  for (const m of TOTK_MARKERS.filter(m => m.layer===19 && catName(m)==='魔人像')) {
    describe(m,...both(l => [
      l ? 'Buyback after acquisition · ' : '已获取后可回购 · ',
      names(q.buyback,l),
      l ? '\nSacred Bow · First source unknown. ' : '\n圣弓 · 首次获取途径待确认。',
      stats('Weapon_Bow_Hylia',l),
      l ? '\nConditional ★ trades · ' : '\n满足解锁条件后可用原件兑换一星版 · ',
      names(q.cursed,l),
      l ? '\nAlso offers the base Time and Awakening pieces for repurchase.' : '\n也可回购时之勇者、织梦之勇者的基础款。'
    ].join('')));
    m.full += ' 圣弓 回购 Sacred Bow Weapon_Bow_Hylia';
  }
  for (const id of [2110,8721,8742,8791]) {
    const m = byId.get(id);
    describe(m,'电池格升满后，已获取的强力装置每件的兑换材料为 9 个左纳乌能源结晶。\n'+names(q.devices,0),
      'After maxing the Energy Cell, upgraded devices already acquired cost 9 Crystallized Charges each.\n'+names(q.devices,1));
    m.full += ' '+names(q.devices,0)+' '+names(q.devices,1);
  }
  describe(byId.get(2604),'卡拉卡拉集市 · 海拉鲁鲈鱼、兽肉、蜥蜴战士的尾巴。',
    'Kara Kara Bazaar · Hyrule Bass, Raw Meat and Lizalfos Tails.');
  const merchant = cat(18,'杂货店');
  const trader = {id:19400000,layer:18,cat:merchant.id,icon:merchant.icon,y:-3654.47,x:1326.07,z:336.31};
  rename(trader,'依盖队基地 · 武器商人','Yiga Hideout · Arms Merchant');
  describe(trader,'二连弓 ×1、爆裂冲击弹 ×4。','Duplex Bow ×1, '+itemName('Item_Enemy_YigaTrick',1)+' ×4.');
  aliases(trader,pair(q.bonus.Item_Enemy_YigaTrick));
  TOTK_MARKERS.push(trader);
  merchant.count++;

  // Keep the native soldier search and card in agreement by assigning a distinct
  // pool per (ecosystem area content, weapon class), not one pool per province.
  const sw = TOTK_SHADOW_WEAPONS;
  sw.mechanicNotice.bullets[0] = '第二探索按所在区域和持武器类型列出候选。是否需要先损坏同款武器、刷新概率及解锁条件尚未逐项实测。';
  sw.mechanicNotice.bulletsEn[0] = 'Second Quest candidates depend on area and weapon class. Break requirements, odds and unlock conditions are unverified.';
  sw.mechanicNotice.bullets.splice(1,1);
  sw.mechanicNotice.bulletsEn.splice(1,1);
  const kindNames = {Sword:['1H','单手武器','One-handed'], Lsword:['2H','双手武器','Two-handed'], Spear:['Spear','长枪','Spear']};
  // A regional label such as "Royal" would promise a weapon that may no
  // longer be in the pool. Group by the three actual weapon classes instead.
  const soldierCategories = TOTK_CATALOGS.filter(c => c.id>=241 && c.id<=248);
  for (const c of soldierCategories) c.count=0;
  const classes = new Map();
  Object.values(kindNames).forEach(([kind,zh,en],i)=>{
    const c=soldierCategories.find(c => c.id===241+i);
    c.name='残影·'+zh;
    dict[c.name]='Shadow · '+en;
    catNames.set(c.id,c.name);
    classes.set(kind,c);
  });
  for (const [id,index] of Object.entries(q.soldiers)) {
    const m = byId.get(+id), pool = q.pools[index];
    const [kind,zh,en] = kindNames[pool[0].split('_')[1]];
    const c=classes.get(kind);
    m.cat=c.id;
    m.icon=c.icon;
    c.count++;
    m.kind = kind;
    m.macro = 'quest-'+index;
    m.questPool = true;
    if (!sw.pools[m.macro]) sw.pools[m.macro] = {[kind]:pool.map(key => {
      const [i,atk,dur] = q.stats[key];
      return {name:local(i,0), nameEn:local(i,1), atk, dur};
    })};
    rename(m, '残影士兵 · '+zh, 'Shadow Soldier · '+en);
    m.full += ' '+m.region+' '+pool.join(' ');
  }
  for (const [id,items] of Object.entries(q.signs)) {
    const m = byId.get(+id);
    describe(m,'扶稳告示牌后获得 '+names(items,0),'Reward for supporting the sign · '+names(items,1));
    m.full += ' '+names(items,0)+' '+names(items,1);
  }

  // Each entry is a list of [slot, label] pairs. Negative labels mean the fuse
  // was removed. Level scaling and drop rules are not guaranteed item drops.
  const slots = [
    ['武器','Weapon'],['武器余料','Weapon fuse'],['弓','Bow'],['箭头','Arrow fuse'],
    ['盾牌','Shield'],['盾牌余料','Shield fuse'],['背负','Carried'],['工具','Tool'],
    ['护具','Guard'],['挂载','Carried'],['挂载','Carried'],['挂载','Carried'],['余料','Fuse']
  ];
  function kit(index,l) {
    return q.kits[index].map(([slot,value]) => {
      if (slot===13) return value ? ['可随等级变化','May scale'][l] : ['未启用等级变化','Scaling off'][l];
      if (slot===14) return ['掉落表','Drop table'][l]+' '+(value || ['默认','Default'][l]);
      if (slot===15) return ['行为或位置调整','Behavior or position changed'][l];
      return slots[slot][l]+' '+(value<0 ? ['已移除','Removed'][l] : local(value,l));
    }).join(' · ');
  }
  for (const [id,entries] of Object.entries(q.gearAt)) {
    const m = byId.get(+id);
    if (m===sword) continue;
    const details = both(l => entries.map(([i,index]) => (entries.length>1 ? local(i,l)+' · ' : '')+kit(index,l)).join('\n'));
    describe(m,...details);
    m.full += ' '+details[1];
  }
  // Same actor, different equipment. Keep these opt-in, separate from type swaps.
  const changes = new Map();
  for (const [offset,[layer,x,z,h,label,index,equipment]] of q.placements.entries()) {
    const cid = 21000+layer*10+Number(equipment);
    if (!changes.has(cid)) {
      const template = cat(layer,equipment ? '武器' : '西诺克斯');
      const c = {...template,id:cid,name:equipment ? '装备变化' : '怪物配装',count:0};
      TOTK_CATALOGS.push(c);
      catNames.set(cid,c.name);
      changes.set(cid,c);
    }
    const c=changes.get(cid);
    const m = {id:19500000+offset,layer,cat:cid,icon:c.icon,x:z,y:x,z:h};
    rename(m,...pair(label));
    describe(m,kit(index,0),kit(index,1));
    m.full += ' '+m.desc_en;
    TOTK_MARKERS.push(m);
    byId.set(m.id,m);
    c.count++;
  }
  // Dungeons use interior coordinates. Link contents to the entrance and keep
  // each puzzle guide, replacing the stale reward line in both languages.
  for (const [id,items] of Object.entries(q.shrines)) {
    const m = byId.get(+id);
    const guide = TOTK_SHRINES_GUIDE[id] || TOTK_SHRINES_GUIDE[m.name];
    const loot = both(l => items.map(ids => ids.map(i=>local(i,l)).join(' + ')).join(' / '));
    let note = ['',''];
    if (m.id===71) note = ['三处冷气果改为闪耀果、混乱花和烟雾蘑菇。','Three Ice Fruits are now Dazzlefruit, Muddle Bud and Puffshroom.'];
    if (q.inside[id]) note = both(l => [note[l],...q.inside[id].map(([i,k]) => local(i,l)+' · '+kit(k,l))].filter(Boolean).join('\n'));
    const existing = [m.desc || '',m.desc_en || ''];
    describe(m,...both(l => [existing[l].replace(/(?:^|\n)(?:宝箱[:：]|Chest:)[\s\S]*/i,''), note[l], (l?'Chest: ':'宝箱：')+loot[l]].filter(Boolean).join('\n')));
    m.full += ' '+loot.join(' ');
    if (guide) {
      [guide.chest_zh,guide.chest_en] = loot;
      if (note[0]) {
        guide.note_zh = [guide.note_zh,note[0]].filter(Boolean).join('\n');
        guide.note_en = [guide.note_en,note[1]].filter(Boolean).join('\n');
      }
    }
  }
  fire.questNote=['此箱缺少独立开箱记录，地图也会根据火之贤者布料的获取记录标记。','This chest has no separate save flag. The map also checks acquisition of the Fire Sage fabric.'];

  // The surface statue has the conditional armor exchanges, but does not
  // stock the Sacred Bow or the other Depths-only buybacks.
  boxes.get('Gc-551').questNote=['宝箱运动设置有调整，奖励不变。','The chest motion setting changed. Its reward is unchanged.'];
  const surfaceStatue=byId.get(8728);
  describe(surfaceStatue,'监视堡垒 · 解锁后可用原件兑换一星版。\n'+names(q.cursed,0),
    'Lookout Landing. Conditional ★ trades for the base piece.\n'+names(q.cursed,1));
  for (const m of TOTK_MARKERS.filter(m => m.layer===19 && catName(m)==='魔人像')) {
    m.desc+='\n流星落地后可能获得 '+names(q.stars,0)+'，各占 25%。';
    m.desc_en+='\nFalling star drops · '+names(q.stars,1)+' (25% each).';
  }
  describe(byId.get(2598),'卡卡利科村 · 木箭、木箭束、卡库达的翅膀（3 个独立货位）、卡库达的眼珠。',
    'Kakariko Village · Arrows, arrow bundles, three Aerocuda Wing slots and Aerocuda Eyeballs.');
  for (const m of TOTK_MARKERS) {
    const wing=q.wings[m.name+'的翅膀'];
    if (wing==null) continue;
    m.desc+='\n常规掉落 · '+local(wing,0);
    m.desc_en=(m.desc_en || '')+'\nNormal drop · '+local(wing,1);
    m.full+=' '+pair(wing).join(' ');
  }
  for (const id of q.flux) {
    const m=byId.get(id);
    m.desc+=[m.desc?'\n':'','可能掉落强力装置胶囊 · ',names(q.devices,0)].join('');
    m.desc_en=(m.desc_en || '')+'\nPossible upgraded device capsules · '+names(q.devices,1);
    m.full+=' '+names(q.devices,0)+' '+names(q.devices,1);
  }
  // NoDrop placements were excluded, and co-located event waves share one
  // conditional marker. These are encounter origins, not stationary loot.
  const roles={
    Junior:['成员','Footsoldier'],Middle:['干部','Blademaster'],Shooter_Junior:['弓手','Archer'],
    Junior_Rider:['骑手','Rider'],Junior_Rider_Bow:['骑射手','Mounted archer'],
    Junior_GateKeeper:['守卫','Guard'],Middle_Gatekeeper:['干部守卫','Blademaster guard']
  };
  dict['依盖队掉落']='Yiga drops';
  for (const layer of [18,19]) {
    const c={...cat(layer,'西诺克斯'),id:22000+layer,name:'依盖队掉落',count:0};
    TOTK_CATALOGS.push(c);
    catNames.set(c.id,c.name);
    for (const [index,[l,x,z,h,group]] of q.yiga.entries()) {
      if (l!==layer) continue;
      const m={id:19600000+index,layer,cat:c.id,icon:c.icon,y:x,x:z,z:h};
      const labels=both(n=>group.map(k=>roles[k][n]).join(' / '));
      rename(m,'依盖队 · '+labels[0],'Yiga · '+labels[1]);
      describe(m,'可能掉落爆裂冲击弹。标记为遭遇起点，敌人会移动，部分需要触发战斗。',
        'Possible drop · '+itemName('Item_Enemy_YigaTrick',1)+'. Encounter origin only. Enemies may move or require an event.');
      m.full+=' '+pair(q.bonus.Item_Enemy_YigaTrick).join(' ');
      TOTK_MARKERS.push(m);
      c.count++;
    }
  }

  // The two guide tables feed different views. Change the reward only for
  // tasks whose actual treasure source is known, preserving quest IDs/flags.
  const rewards = {
    Connect_AkkareMaze:['Dc-034'], Connect_GerudoMaze:['Dc-281'], Connect_TabantaMaze:['Dc-012'],
    GerudoDesertTreasure:['Gc-680'], GoronPond:['Gc-141'], Rito_MedoArmor:['Gc-013'], Zora_RuttaTreasure:['Gc-483'],
    TreasureOfLambda:['Gc-281'], TreasureOfLamda_FierceDeity:['Gc-056','Gc-319','Gc-523','Gc-292'],
    TreasureOfLamda_Dream:['Gc-331'], TreasureOfLamda_Dream2:['Gc-605'], TreasureOfLamda_Dream3:['Gc-336'],
    TreasureOfLamda_DuelPeak:['Gc-742'], TreasureOfLamda_Gerudo:['Gc-506'], TreasureOfLamda_Pirate:['Gc-862']
  };
  for (const task of TOTK_TASK_PLAN) {
    const guide=TOTK_QUESTS_GUIDE[task.key], g=task.guide;
    if (!g || !guide) continue;
    if (rewards[task.key]) {
      const numbers=rewards[task.key];
      g.reward=guide.reward_zh=numbers.map(no=>boxes.get(no).drop_zh);
      guide.reward_en=g.reward.map(n=>dict[n] || n);
      if (task.key==='TreasureOfLamda_FierceDeity') {
        g.note=guide.note_zh=hints['Gc-292'][0];
        guide.note_en=hints['Gc-292'][1];
      } else if (task.key.startsWith('TreasureOfLamda_')) {
        g.note=guide.note_zh=(g.note || '').replace(/汀空的(衣服|头巾|裤子)/g,g.reward[0])+'（'+numbers[0]+'）';
        guide.note_en=(guide.note_en || '').replace(/Tingle['’]s (Shirt|Hood|Tights)/g,guide.reward_en[0])+' ('+numbers[0]+')';
      }
    }
    const source=({BlindRuinsTreasure:'Gc-044',EightHeroStatues_After:'Gc-691'})[task.key];
    if (source) {
      g.note=guide.note_zh=(g.note || '')+'\n'+source+' · '+boxes.get(source).drop_zh;
      guide.note_en=(guide.note_en || '')+'\n'+source+' · '+dict[boxes.get(source).drop_zh];
    }
  }

  // Use native details elements and text nodes. Avoid extra map markers for
  // alternate shop products or individual upgrade ranks.
  for (const m of TOTK_MARKERS) {
    if (m.name==='残旧的外衣' || m.name==='残旧的鞋子') {
      const next=m.name.replace('残旧的','先民');
      m.full+=' '+next;
      m.desc+='\n一星起改名为'+next+'。';
    }
  }
  const byName = new Map([...armors.values()].map(a => [a.name,a]));
  function node(parent,tag,text,cls) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text) el.textContent=text;
    parent.append(el);
    return el;
  }
  function group(parent,title) {
    const details=node(parent,'details','','ae');
    const summary=node(details,'summary',title);
    summary.style.cssText='cursor:pointer;color:#efca83;font-size:12px;line-height:1.55';
    return details;
  }
  function line(parent,text) {
    node(parent,'div',text).style.cssText='margin:5px 0;font-size:12px;line-height:1.55;overflow-wrap:anywhere';
  }
  function upgrades(container,a,l) {
    const steps=TOTK_ARMOR_UPGRADE[a.key]?.steps;
    if (!steps || steps.length<2) return;
    const box=group(container,(l?'Defense · ':'防御 · ')+steps.map(s=>s.def).join(' → '));
    for (const step of steps.slice(0,-1)) {
      const mats = step.mats.map(m => (l ? m.en || m.zh : m.zh)+' ×'+m.n);
      const source = step.stars!=null ? [step.stars+(l?' rupees':' 卢比'),...mats].join(' · ') :
        (q.cursed.some(i => local(i,0)===a.name) ? ['魔人像兑换','Bargainer Statue trade'] :
        a.key==='Armor_175_Upper' ? ['一星取得方式待确认','First upgrade unconfirmed'] : ['萨格诺防具店兑换','Cece’s shop'])[l];
      line(box,'★'+step.lv+' · '+source);
    }
  }
  window.questCard = (container,m,isEn) => {
    const l=isEn ? 1 : 0;
    if (m.id===shop.id) {
      container.replaceChildren();
      line(container,l?'★ Exchanges · 12 color variants and 6 original pieces':'一星兑换 · 12 件新款与 6 件原款');
      for (const [no,keys] of trades) {
        const base=local(q.bases[no],l);
        const choices=keys.slice(0,2).map(k=>armors.get(baseKey(k)));
        const labels=choices.map(a => itemName(a.key,l));
        const block=group(container,base+' · '+no+' → '+labels.join(' / '));
        const button=node(block,'button',(l?'Locate material · ':'定位材料 · ')+no+' ↗','ae-piece');
        button.type='button';
        button.onclick=e=>{
          e.stopPropagation();
          const b=boxes.get(no),target=linked(b).find(x=>catName(x)==='防具');
          if (TOTK.state.layer!==target.layer) TOTK.switchLayer(target.layer);
          TOTK.openDetail(target,null);
          TOTK.gotoMarker(target);
        };
        choices.forEach((a,i)=>{
          line(block,labels[i]+' ★ · '+armorInfo[a.key.split('_')[1]][l]);
          upgrades(block,a,l);
        });
        line(block,(l?'Also available · ':'另可兑换 · ')+base+' ★');
      }
    } else if (byName.has(m.name) && catName(m)==='防具') upgrades(container,byName.get(m.name),l);
  };
})();
