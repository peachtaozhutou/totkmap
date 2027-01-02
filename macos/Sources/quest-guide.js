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
  save.questRewards[fire.id] = '0x1debe051';
  // Possessing the ★ quest reward does not prove the base chest was opened.
  linked(boxes.get('Gc-854'))[0].questChestOnly = true;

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
  Object.assign(dict, {'散落装备':'Loose equipment','地图藏宝':'Old Map treasures',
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
    'Gc-854':['基础款防御 3。沃托里村任务「爸爸的蓝色衬衫」另奖一星款，防御 5。','Base shirt, defense 3. Dad’s Blue Shirt in Lurelin Village awards a separate ★ shirt with 5 defense.'],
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
  // Keep each uncertain scene ID on its exact material point, not the
  // entire type (most stone slabs and emitters have verified actors).
  for (const m of window.TOTK_MATERIALS?.materials || []) {
    if (!m.questSpots) continue;
    for (const ids of Object.values(m.questSpots)) {
      for (const id of ids) {
        const actor=q.unverifiedActors[id];
        if (!actor) continue;
        (m.questWarnings ??= {})[id]=actor;
        if (!m.actors.includes(actor)) m.actors.push(actor);
      }
    }
  }

  // The floor overlay loads later than the main marker and task tables.
  function syncFloors() {
    for (const floor of window.TOTK_DUNGEONS || []) {
      for (const c of floor.chests || []) {
        const b=boxes.get(c.no);
        if (b && b.guid===c.guid) Object.assign(c,{drop:b.drop,drop_zh:b.drop_zh});
      }
      for (const gate of floor.gates || []) {
        if (floor.key!=='castle' || gate.kind!=='ladder' || !gate.hint_zh?.includes('黄昏弓')) continue;
        gate.hint_zh='沿爬梯前往本丸高塔上层。最高塔尖破口处可拾取幻影阔剑。黄昏之弓在地底沙漠竞技场 Dc-271。';
        gate.hint_en='Climb toward the broken Sanctum spire for the Phantom Broadsword. The Dusk Bow is in the Desert Coliseum, Dc-271.';
      }
    }
  }
  if (window.TOTK_DUNGEONS) syncFloors();
  else document.addEventListener('DOMContentLoaded',syncFloors,{once:true});

  Object.assign(dict,{
    '矿工':'Miner','激光脉冲发射器':'Laser Pulser','电击骑士':'Shock Knight','烧胎起步':'Burnout',
    '水上自行车':'Water Bike','三级火箭':'Three-Stage Rocket','自动直升机':'Auto Helicopter','巡航导弹':'Cruise Missile',
    '攀爬者':'Climber','一拳超人 Mk. II':'One Punch Man Mk. II','深渊搬运者':'Depths Hauler','水上摩托':'Jet Ski',
    '转换卡车':'Convertible Truck','平衡车':'Balancer','流星人':'Meteor Man','空中支援':'Air Support',
    '暴风云':'Storm Cloud','双翼直升机':'Twin-Rotor Helicopter','自启动双轮漫游车':'Self-Starting Two-Wheel Rover',
    '脏弹':'Dirty Bomb','即时堡垒':'Instant Fortress','轰鸣破坏者':'Rumbling Wrecker','蝎子':'Scorpion',
    '蚊子':'Mosquito','平衡板':'Balance Board','蝎王':'Scorpion King','爆破摩托':'Blast Bike',
    '双模式无人机':'Dual-Mode Drone','闪电拉里':'Lightning Larry','逃生舱':'Escape Pod',
    '脉冲光束炮塔':'Pulsed Beam Turret','巴博机械':'Babo Machine',
    '左纳尼乌姆 ×3':'Zonaite ×3','黄玉 ×3':'Topaz ×3','蓝宝石 ×3':'Sapphire ×3','蛋白石 ×5':'Opal ×5',
    '潜行药（一级）':'Sneaky Elixir (Lv. 1)','粗棒 + 尖刺球':'Thick Stick + Spiked Ball',
    '结实长棒 + 多节长棒':'Sturdy Long Stick + Gnarled Long Stick'
  });
  for (const b of boxes.values()) {
    if (!b.drop.startsWith('Obj_AutoBuilderDraftAssassin_') || !dict[b.drop_zh]) continue;
    for (const m of linked(b)) rename(m,'依盖队设计图：'+b.drop_zh,'Yiga Schematic: '+dict[b.drop_zh]);
  }
  for (const [id,zh,en] of [
    [3167,'两栖气垫船','Amphibious Hovercraft'], [3178,'强力雷击船','Powerful Shock Boat'],
    [3180,'强力即时加农炮','Powerful Instant Cannon'], [3171,'热气球','Hot-Air Balloon'],
    [3323,'强力光线摩托','Powerful Beam Bike'], [3170,'跑道风扇飞机','Runway Fan Plane']
  ]) rename(byId.get(id),'设计图石板：'+zh,'Schema Stone: '+en);
  describe(byId.get(3167),'两栖气垫船','Amphibious Hovercraft');
  for (const [ids,zh,en] of [
    [[3956,3957],'旅人之弓',"Traveler’s Bow"], [[3988],'骑士之弓',"Knight’s Bow"], [[3990],'格鲁德之弓','Gerudo Bow'],
    [[2231,3595],'岩家巨人','Battle Talus'], [[2955,2957,2959,3559],'熔岩巨人','Igneo Talus'],
    [[3650,3667],'冰岩巨人','Frost Talus']
  ]) {
    for (const id of ids) {
      const m=byId.get(id);
      rename(m,zh,en);
      if (m.desc) m.desc=m.desc.replace('岩石巨人',zh);
    }
  }
  for (const [id,zh,en,place,placeEn] of [
    [8707,'格鲁德之枪','Gerudo Spear','卡拉卡拉集市西侧哨塔残垣','West watchtower ruins, Kara Kara Bazaar'],
    [8711,'木枝','Tree Branch','利特村飞行训练场','Flight Range, Rito Village']
  ]) {
    const m=byId.get(id);
    rename(m,zh,en);
    describe(m,place+'。按场景配置标注，事件是否替换物品待实测。',placeEn+'. Scene placement only. Event changes unverified.');
  }
  for (const [id,from,to] of [[2246,'魔像头部','魔像的头部'],[2630,'滑撬','滑橇']]) {
    const m=byId.get(id);
    m.desc=m.desc.replace(from,to);
    m.full=m.name+' '+m.desc;
  }
  describe(byId.get(3374),'古老祭坛遗迹内有一只魔犹伊。附近宝箱 Gc-807 可获得橡胶紧身裤。',
    'One Bubbulfrog inside the Ancient Altar Ruins. Nearby chest Gc-807 holds the Rubber Tights.');
  describe(byId.get(2901),'拉姆达的财宝 时之笛 · 解开石柱影子的谜题，进入洞窟取得希克面罩（Gc-336）。',
    'Misko’s Treasure: Ocarina of Time. Solve the shadow puzzle and collect Sheik’s Mask in Gc-336.');
  for (const [id,dragon,en] of [[3153,'奥尔龙','Dinraal'],[2753,'聂尔龙','Naydra'],[2754,'费罗龙','Farosh']]) {
    describe(byId.get(id),'将'+dragon+'的鳞片放入泉水中。完成三泉任务后，返回忘却神殿向母亲女神像祈祷可获海利亚盾。',
      'Offer '+en+'’s Scale in the spring. After all three offerings, pray at the Mother Goddess Statue in the Forgotten Temple for the Hylian Shield.');
  }
  describe(byId.get(8725),'在三处泉水献上对应龙的鳞片后，回到忘却神殿最深处祈祷，可获海利亚盾。天空的白刃剑在地底 Dc-053。',
    'Offer a scale at each spring, then pray here in the Forgotten Temple for the Hylian Shield. The White Sword of the Sky is in Dc-053.');
  for (const [id,zh,newZh,en,newEn] of [
    [170,'神兽兵装·露塔','水之贤者基雅的面具','Vah Ruta Divine Helm',dict['水之贤者基雅的面具']],
    [170,'卓拉之剑','卓拉英杰的布料','Zora Sword','Zora-Champion Fabric'],
    [2035,'神兽兵装·梅德','风之贤者库拉斐卡的面具','Vah Medoh Divine Helm',dict['风之贤者库拉斐卡的面具']],
    [163,'速速胡萝卜','毅力胡萝卜','Swift Carrot','Endura Carrot'],
    [163,'力量岩盐烤蟹','格鲁德王的布料','Mighty Salt-Grilled Crab','Gerudo-King Fabric'],
    [176,'毅力胡罗卜。卢比。酥麻凤蝶','毅力胡萝卜、卢比、左纳乌的布料','Electric Darner/Sunset Firefly','Zonai Fabric'],
    [180,'速速蘑菇','海拉鲁蘑菇 ×8','Rushroom','Hylian Shroom ×8']
  ]) {
    const m=byId.get(id);
    describe(m,m.desc.replace(zh,newZh),m.desc_en.replace(en,newEn));
  }

  const trials={
    288:'平衡之形',79:'吻合之形',504:'飘浮之物',2262:'劳鲁的祝福',86:'战斗的教导 盾的精髓',
    293:'战斗的教导 投掷的精髓',415:'劳鲁的祝福',245:'战斗的教导'
  };
  const shrineNotes={
    422:['将冰块和石板组合，挡住火焰。通过第一道门后，宝箱在左侧平台上。',
      'Use ice and stone slabs to block the flames. Look for the chest on the left platform past the first gate.'],
    2270:['命中神庙内的所有靶子即可通关，建议使用附加炸弹花的箭矢。',
      'Hit all the targets in the shrine. Arrows fused with Bomb Flowers make this easier.'],
    3156:['与神庙互动后，从冰水中取出水晶。融冰后找到的洞窟宝箱 Gc-015 内为滑橇胶囊 ×3。如打算用翼运送水晶，请自备翼胶囊。',
      'Retrieve the crystal from the icy water. Melting the ice reveals Gc-015 with three Sled capsules. Bring your own Wing capsule if using a Wing.'],
    593:['先在依盖队的三处据点集齐套装，穿齐后参加干部试炼。完成试炼即可进入干部身后的房间。',
      'Collect the three armor pieces at Yiga bases. Wear the full set to take the Blademaster exam and gain entry to the room behind him.']
  };
  // Dungeons use interior coordinates. Link contents to the entrance and keep
  // each puzzle guide, replacing the stale reward line in both languages.
  for (const [id,items] of Object.entries(q.shrines)) {
    const m = byId.get(+id);
    const guide = TOTK_SHRINES_GUIDE[id] || TOTK_SHRINES_GUIDE[m.name];
    const loot = both(l => items.map(ids => ids.map(i=>local(i,l)).join(' + ')).join(' / '));
    let note = ['',''];
    if (m.id===71) note = ['三处冷气果改为闪耀果、混乱花和烟雾蘑菇。','Three Ice Fruits are now Dazzlefruit, Muddle Bud and Puffshroom.'];
    if (q.inside[id]) note = both(l => [note[l],...q.inside[id].map(([i,k]) => local(i,l)+' · '+kit(k,l))].filter(Boolean).join('\n'));
    if (guide && (trials[id] || shrineNotes[id])) {
      guide.trial_zh=trials[id] || guide.trial_zh;
      guide.trial_en=guide.trial_en || m.desc_en.match(/^Trial: (.*)/)?.[1] || '';
      guide.place_zh=guide.place_zh.replace(/伊盖队/g,'依盖队');
      guide.note_zh=guide.note_zh.replace('名中','命中');
      if (shrineNotes[id]) [guide.note_zh,guide.note_en]=shrineNotes[id];
      describe(m,'名称：'+guide.trial_zh+'\n位置：'+guide.place_zh+'\n注意事项：'+guide.note_zh,
        'Trial: '+guide.trial_en+'\nLocation: '+guide.place_en+'\nNotes: '+guide.note_en);
    }
    const existing = [m.desc || '',m.desc_en || ''];
    describe(m,...both(l => [existing[l].replace(/(?:^|\n)(?:宝箱[:：]|Chest:)[\s\S]*/i,''), note[l], (l?'Chest: ':'宝箱：')+loot[l]].filter(Boolean).join('\n')));
    m.full += ' '+loot.join(' ');
    if (guide) {
      [guide.chest_zh,guide.chest_en] = loot;
      if (note[0]) {
        guide.note_zh = [guide.note_zh,note[0]].filter(Boolean).join('\n');
        guide.note_en = [guide.note_en,note[1]].filter(Boolean).join('\n');
      }
      const en=window.TOTK_SHRINES_GUIDE_EN?.[id];
      if (en) Object.assign(en,{note:guide.note_en,chest:guide.chest_en});
    }
  }
  for (const no of ['Gc-881','Dc-315']) {
    boxes.get(no).questNote=['可读取当前开箱记录，刷新后能否保持待实测。','Current chest state only. Persistence after a reset is unverified.'];
  }
  boxes.get('Gc-250').questNote=['仅查到附加装备，实际开箱奖励待实测。','Only the attached weapon is specified. Actual loot is unverified.'];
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
  const mergedYiga = new Map();
  const yigaDrop = pair(q.bonus.Item_Enemy_YigaTrick);
  for (const layer of [18,19]) {
    const c={...cat(layer,'西诺克斯'),id:22000+layer,name:'依盖队',icon:'quest-yiga.png',count:0};
    TOTK_CATALOGS.push(c);
    catNames.set(c.id,c.name);
    for (const indices of q.yigaGroups) {
      const index=indices[0], [l,x,z,h]=q.yiga[index];
      if (l!==layer) continue;
      const m={id:19600000+index,layer,cat:c.id,icon:c.icon,y:x,x:z,z:h};
      for (const i of indices.slice(1)) mergedYiga.set(19600000+i,m.id);
      const group=[...new Set(indices.flatMap(i=>q.yiga[i][4]))];
      const labels=both(n=>group.map(k=>roles[k][n]).join(n?', ':'、'));
      rename(m,c.name,'Yiga');
      m.full=m.name+' '+m.en;
      describe(m,'出没成员 · '+labels[0]+'\n可能掉落 · '+yigaDrop[0]+'\n敌人会移动，部分遭遇需要触发。',
        'Nearby enemies · '+labels[1]+'. Possible drop · '+yigaDrop[1]+'.\nEnemies may move or require an event.');
      aliases(m,[...yigaDrop,...group.flatMap(k=>roles[k])]);
      TOTK_MARKERS.push(m);
      c.count++;
    }
  }
  // Consolidate old marks in the active profile before computing progress.
  // Retiring the old IDs lets the player uncheck the merged encounter later.
  window.questMergeYigaMarks = ({done,undone}) => {
    for (const [oldId,id] of mergedYiga) {
      if (!done[oldId] && !undone[oldId]) continue;
      if (done[oldId] && !undone[oldId]) {
        done[id]=true;
        delete undone[id];
      }
      delete done[oldId];
      delete undone[oldId];
    }
  };

  // Keep quest keys and progress flags stable. Take loot names from the same
  // chest or event pins that the player sees on the map.
  const chests = {
    Connect_AkkareMaze:'Dc-034', Connect_GerudoMaze:'Dc-281', Connect_TabantaMaze:'Dc-012',
    GerudoDesertTreasure:'Gc-680', GoronPond:'Gc-141', Rito_MedoArmor:'Gc-013', Zora_RuttaTreasure:'Gc-483',
    TreasureOfLambda:'Gc-281', TreasureOfLamda_FierceDeity:'Gc-292',
    TreasureOfLamda_Dream:'Gc-331', TreasureOfLamda_Dream2:'Gc-605', TreasureOfLamda_Dream3:'Gc-336',
    TreasureOfLamda_DuelPeak:'Gc-742', TreasureOfLamda_Gerudo:'Gc-506', TreasureOfLamda_Pirate:'Gc-862',
    CreateArmor:'Gc-488', Createshinguard:'Sc-088'
  };
  const titles = {
    TreasureOfLamda_Dream:['黄昏公主','Twilight Princess'],
    TreasureOfLamda_Dream2:['魔吉拉的面具','Majora’s Mask'],
    TreasureOfLamda_Dream3:['时之笛','Ocarina of Time'],
    TreasureOfLamda_FierceDeity:['恶灵装备','Evil Spirit Armor']
  };
  const eventRewards = {
    AisyaRescue:[19400006], FindWhiteHorse:['紫卢比','毅力胡萝卜'], FirstskyislandReturns:[2876],
    GerudoCanyon_TumbleweedSweep:['格鲁德双手剑'], GoronReturntoNature:[19400001],
    Goron_MiniGame_Tutorial_03:['木箭 ×10',2777], Hateno_CoolGuy:['海拉鲁蘑菇 ×8'],
    HorseInnChallenge003:['左纳乌能源'], Know_FourStonePlates:[19400002], NewCanyonMissingPersonsCase:['星星碎片'],
    Raise_GoddesStatue:[19400011], SaihateSubjugation:['费罗龙的犄角'], ZonauReliefSearch:['银卢比',19400008],
    ZoraStatue_Picture:[19400005], ExcavateFossil2:['银卢比'], ExcavateFossil3:['金卢比'],
    GoneSnowQueen:['左纳尼乌姆之坚盾'], Hebra_SkyRingChallenge:[19400004,'紫卢比'],
    MonsterFigures05:['钻石',19400007], Uotori_WhiteLineGame:[19400012],
    BlindRuinsTreasure:[19400003,'大容量电池','钻石']
  };
  const english={
    '紫卢比':'Purple Rupee','银卢比':'Silver Rupee','金卢比':'Gold Rupee','木箭 ×10':'Arrows ×10',
    '海拉鲁蘑菇 ×8':'Hylian Shroom ×8','费罗龙的犄角':"Farosh’s Horn",'毅力胡萝卜':'Endura Carrot',
    '左纳乌能源':'Zonai Charge','星星碎片':'Star Fragment','大容量电池':'Big Battery'
  };
  const notes={
    Hateno_CoolGuy:['先询问阿伊比的喜好，回去告诉万作，然后收集 10 只速速青蛙交给他。哈特诺村的井里可以找到青蛙。',
      'Ask about Ivee’s preferences, report back to Manny, then bring him 10 Hot-Footed Frogs from the wells in Hateno Village.'],
    TreasureOfLamda_DuelPeak:['记下双子山北边洞窟的顶棚图案，到南边洞窟按图案把石头放在机关板上。',
      'Note the ceiling pattern in Dueling Peaks North Cave and arrange the stones accordingly in the South Cave.'],
    AisyaRescue:['在托卢玛沙丘救出艾夏后，回格鲁德小镇的珠宝店找她领取布料。',
      'Rescue Isha in the Toruma Dunes, then return to her jewelry shop in Gerudo Town for the fabric.'],
    CreateArmor:['从东部储水湖的漩涡进入古代卓拉祭殿，在底部通往祭殿下方的洞穴深处开启宝箱。',
      'Enter the Ancient Zora Waterworks through the East Reservoir Lake whirlpool. Open the chest deep in the cave below.'],
    Createshinguard:['前往空中的鱼鳞飞舞之岛，从鱼身侧面的洞口进入岛内取宝箱。',
      'Find the hidden entrance on the side of Floating Scales Island and open the chest inside.'],
    TreasureOfLamda_Dream:['踩下古代石柱群高处的机关进入洞窟。开箱后，阅读旁边的石碑获得下一处线索。',
      'Step on the switch atop a pillar at the Ancient Columns. Open the chest in the cave and read the nearby tablet.'],
    TreasureOfLamda_Dream2:['把竞技场遗迹内的双手剑装到空手的士兵雕像上，进入洞窟开箱。阅读旁边的石碑获得下一处线索。',
      'Place the claymore in the hands of the unarmed statue in the Coliseum Ruins. Enter the cave and read the tablet beside the chest.'],
    TreasureOfLamda_Dream3:['正午在雷之台地用原木延长南侧石柱的影子，让影子连到北侧石柱，进入洞窟开箱。',
      'At noon, use joined logs to extend the southern pillar’s shadow to the northern pillar on Thundra Plateau. Enter the cave.'],
    TreasureOfLamda_FierceDeity:hints['Gc-292'],
    TreasureOfLamda_Gerudo:['用镜子把光反射到第八位英雄雕像胸口，进入洞窟后用风扇吹开沙堆取宝箱。',
      'Reflect light onto the Eighth Heroine statue’s chest, then blow away the sand inside the cave.'],
    Goron_MiniGame_Tutorial_03:['完成「速射矿车游戏！」后到死亡之山挑战超高难度赛道。卡贝塔提供木箭，称霸全部赛道后可领取鼓隆英杰的布料。',
      'After the Quickshot Course, head to Death Mountain. Arrows are supplied for the challenge. Clear all courses for the Goron-Champion Fabric.'],
    Hebra_SkyRingChallenge:['在飞行训练场限时穿过光环。布料和紫卢比分属不同奖励分支。',
      'Fly through the rings at the Flight Range within the time limit. The fabric and Purple Rupee come from separate reward branches.'],
    Raise_GoddesStatue:['在勇气、力量、智慧之泉分别献上费罗龙、奥尔龙、聂尔龙的鳞片。完成后回忘却神殿向母亲女神像祈祷。',
      'Offer Farosh’s, Dinraal’s and Naydra’s scales at the springs of Courage, Power and Wisdom respectively. Return to the Mother Goddess Statue in the Forgotten Temple.'],
    Uotori_WhiteLineGame:['在沃托里村海湾找回装有衬衫的铁宝箱，与基兹塔一起回报父亲。任务发放一星款（防御 5），Gc-854 装的是基础款（防御 3）。',
      'Retrieve the sunken chest in Lurelin Bay and report back with Zuta. The quest awards the ★ shirt (5 defense). Gc-854 holds the base shirt (3 defense).'],
    BlindRuinsTreasure:['调查四座石碑并完成解谜。布料来自石碑事件，具体领取分支待实测。暗室宝箱另有奖励。',
      'Solve the four tablet puzzles. The fabric comes from a tablet event, with the exact branch unverified. The hidden chamber has a separate chest.']
  };
  const starts={
    Goron_MiniGame_Tutorial_03:['到死亡之山山顶与卡贝塔对话。','Speak to the course attendant at the summit of Death Mountain.'],
    Hebra_SkyRingChallenge:['在飞行训练场与卡昂对话。','Talk to Kaneli at the Flight Range.'],
    TreasureOfLamda_Dream:['阅读记载古代石柱群线索的石碑。','Read the clue pointing to the Ancient Columns.'],
    TreasureOfLamda_Dream2:['阅读古代石柱群的洞窟内的石碑。','Read the tablet in Ancient Columns Cave.'],
    TreasureOfLamda_Dream3:['阅读竞技场遗迹的洞窟内的石碑。','Read the tablet in Coliseum Ruins Cave.']
  };
  const springs={Courage:['费罗龙','Farosh'],Power:['奥尔龙','Dinraal'],Wisdom:['聂尔龙','Naydra']};
  const sourceNotes={BlindRuinsTreasure:'Gc-044',EightHeroStatues_After:'Gc-691'};
  const uncertain=new Set(['HorseInnChallenge007','NowInTheVillageOfLurelin']);
  for (const task of TOTK_TASK_PLAN) {
    const key=task.key, guide=TOTK_QUESTS_GUIDE[key], g=task.guide;
    // Some stock steps stop at the first inline color tag. Only append a
    // continuation when that exact truncated ending is still present.
    const text=q.stepText[key];
    if (text) {
      for (const step of task.stepsUI || []) {
        const fix=text[step.name];
        if (typeof fix==='string') step.text=fix;
        else if (fix && step.text.endsWith(fix[0])) step.text+=fix[1];
      }
    }
    const no=chests[key], spring=springs[key.replace(/^Raise_GoddesStatue_/,'')];
    if (!g || !guide || !(no || spring || eventRewards[key] || sourceNotes[key] || uncertain.has(key))) continue;
    if (titles[key]) {
      task.name=task.rawName=guide.name_zh='拉姆达的财宝 '+titles[key][0];
      guide.name_en='Misko’s Treasure: '+titles[key][1];
      dict[task.name]=guide.name_en;
    }
    if (starts[key]) [g.start,guide.start_en]=starts[key];
    if (notes[key]) [g.note,guide.note_en]=notes[key];
    if (spring) {
      g.start='调查'+task.name+'。';
      g.note='先去忘却神殿查看倒下的母亲女神像，再回到泉水前献上'+spring[0]+'的鳞片。';
      guide.note_en='Inspect the fallen Mother Goddess Statue in the Forgotten Temple, then offer '+spring[1]+'’s Scale at this spring.';
    }
    if (eventRewards[key]) g.reward=eventRewards[key].map(v=>typeof v==='number' ? byId.get(v).name : v);
    if (no) g.reward=[boxes.get(no).drop_zh];
    if (uncertain.has(key)) {
      g.reward=['待实测'];
      g.note+=' 事件检查星星碎片的背包容量，实际发放物品待确认。';
      guide.note_en+=' The event checks capacity for a Star Fragment. Actual reward unverified.';
    }
    const source=no || sourceNotes[key];
    const loot=source && boxes.get(source).drop_zh;
    const translate=zh=>english[zh] || dict[zh] || zh;
    if (source) {
      g.note+='\n'+source+' · '+loot;
      guide.note_en+='\n'+source+' · '+translate(loot);
    }
    function correct(text) {
      if (!text) return text;
      if (spring) return text.replace(/爪子?/g,'鳞片');
      if (key==='Hebra_SkyRingChallenge') return text.replace('卡尔加岭鸟望台·卡昂','飞行训练场·卡昂');
      if (key==='CreateArmor') return text.replace(/一件卓拉护胫/g,'一顶卓拉头盔').replace(/卓拉护胫/g,'卓拉头盔').replace('卓拉铠甲·优娜','友好之证·优娜');
      if (key==='Createshinguard') return text.replace(/头盔/g,'护胫');
      if (key==='TreasureOfLamda_FierceDeity') return text.replace(/鬼神帽子/g,'异次元恶灵头盔').replace(/鬼神服/g,'异次元恶灵铠甲')
        .replace(/鬼神靴/g,'异次元恶灵护胫').replace(/鬼神大剑/g,loot).replace(/鬼神/g,'恶灵')
        .replace('遗存阿卡莱的红色堡垒之顶的卧房','阿卡莱红色堡垒的卧房下方').replace('阿卡莱堡垒迹','阿卡莱堡垒遗迹');
      if (key==='TreasureOfLambda') return text.replace(/火焰裤子/g,loot).replace(/鬼神装备/g,'恶灵装备');
      if (key==='Raise_GoddesStatue') return text.replace(/天空的白刃剑/g,'海利亚盾').replace(/爪子?/g,'鳞片');
      if (key==='Uotori_WhiteLineGame') return text.replace('水下宝箱·蓝色大虾衬衫','水下宝箱·基础款 Gc-854');
      if (source) return text.replace(/神兽兵装·(?:梅德|鲁达尼亚|娜波力斯|露塔)|织梦之勇者(?:服|裤子|面具)|汀空的(?:衣服|头巾|裤子)|黄昏之大剑/g,loot);
      return text;
    }
    for (const s of [...(task.steps || []),...(task.stepsUI || [])]) s.text=correct(s.text);
    for (const p of task.flowPts || []) p.note=correct(p.note);
    if (key==='TreasureOfLamda_Dream2') g.deliver='把士兵双手剑装到空手的士兵雕像上。';
    guide.start_zh=g.start=correct(g.start);
    guide.note_zh=g.note=correct(g.note);
    guide.reward_zh=g.reward;
    guide.reward_en=uncertain.has(key) ? ['Unverified'] : g.reward.map(translate);
    if (g.deliver) guide.deliver_zh=g.deliver=correct(g.deliver);
    if (task.raw) Object.assign(task.raw,{'开启任务':g.start,'注意事项':g.note,'任务奖励':g.reward.join('、')});
    if (key==='TreasureOfLambda') {
      g.unlocks=g.unlocks.map(correct);
      if (task.raw) task.raw['解锁任务']=g.unlocks.join('、');
      for (const row of task.unlockList || []) row.reqName=correct(row.reqName);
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
        a.key==='Armor_175_Upper' ? ['沃托里村任务「爸爸的蓝色衬衫」','Dad’s Blue Shirt in Lurelin Village'] : ['萨格诺防具店兑换','Cece’s shop'])[l];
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
