// Run by quest_markers.py in the real packaged WebKit page. The test server
// exposes the page's search function without installing a hook in the app.
function verifyGuide(quest, check, byId, boxes) {
  const box=no=>boxes.find(b=>b.no===no);
  const marker=b=>byId.get(TOTK_CHEST_TO_EQUIP[b.id][0]);
  const results=term=>{
    window.testSearch(term);
    return [...document.querySelectorAll('#searchResult [data-id]')].map(x=>Number(x.dataset.id));
  };
  const text=id=>document.getElementById(id).textContent;
  const shop=byId.get(2620), save=TOTK_EXPLORE_SAVE_MAP;
  check(box('Gc-212').drop_zh===(quest?'幻影盾':'海利亚盾'),'docks');
  check(box('Gc-292').drop_zh===(quest?'恶灵之枪':'鬼神大剑'),'cave');
  check(box('Sc-121').drop_zh===(quest?'残旧的头饰':'琥珀'),'circlet');
  check(CompletismHashes.BOSSES_GLEEOKS_DEFEATED.length===(quest?18:14),'boss list');
  check(TOTK_MARKERS.filter(m=>m.questPool).length===(quest?679:0),'pools');
  check(!!window.questCard===quest,'guide script');
  check(!!byId.get(19400000)===quest,'Yiga merchant');
  check(TOTK_CHEST_TRIGGER[box('Gc-212').id].en.includes(quest?'Phantom Shield':'Hylian Shield'),'trigger');
  const task=key=>TOTK_TASK_PLAN.find(t=>t.key===key);
  check(byId.get(2777).name===(quest?'鼓隆英杰的布料':'鼓隆族的布料'),'Death Mountain fabric');
  check(byId.get(2876).name===(quest?'塞尔达公主的布料':'左纳乌的布料'),'sky fabric');
  check(!!byId.get(19400012)===quest && byId.has(3629)!==quest,'reward isolation');
  check(task('TreasureOfLamda_Dream2').name===(quest?'拉姆达的财宝 魔吉拉的面具':'拉姆达的财宝 织梦之勇者服2'),'quest title');
  check(box('Dc-005').drop_zh===(quest?'矿工':'挖掘车'),'schematic');
  if (quest) {
    check(TOTK_MARKERS.filter(m=>!m.camp).length===4058 && Object.keys(save.fabrics).length===47,'marker counts');
    check([19100002,19100082,19100196,19101703].every(id=>!byId.has(id)) &&
      byId.get(19400000).desc.includes('爆裂冲击弹 ×4') &&
      byId.get(19400000).desc_en.includes('Explosive Upheaval Charge ×4'),'Yiga shop merchandise');
    check([2536,2557,3329,3629,3929,3930].every(id=>!byId.has(id)),'obsolete markers');
    check(!byId.has(19100000) && !byId.has(19100174) && !byId.has(19103424),'removed monster IDs');
    check(byId.get(3936).name==='尖刺波克弓' && byId.get(19100528).name==='幻影阔剑','stable equipment IDs');
    check(byId.get(2046).desc.includes('王族之剑') &&
      TOTK_SHRINES_GUIDE[182].note_zh.includes('冰龙头'),'retained boss and shrine details');
    const floorChests=TOTK_DUNGEONS.flatMap(d=>d.chests);
    check(floorChests.length===61 && floorChests.every(c=>c.guid===box(c.no).guid &&
      c.drop===box(c.no).drop && c.drop_zh===box(c.no).drop_zh),'floor chest labels');
    check(TOTK_DUNGEONS.flatMap(d=>d.gates || []).filter(g=>g.hint_zh?.includes('Dc-271')).length===4,'castle hints');
    check(box('Gc-881').is_cave && box('Gc-592').drop_zh==='潜行药（一级）','cave / elixir');
    check(box('Gc-172').drop_zh.includes('尖刺球') && box('Gc-758').drop_zh.includes('多节长棒'),'fused items');
    check(boxes.filter(b=>b.drop.startsWith('Obj_AutoBuilderDraftAssassin_'))
      .every(b=>marker(b).name==='依盖队设计图：'+b.drop_zh),'schematic links');
    check(!TOTKSaveParser.matchArmorMarkers(['Armor_175_Upper_2']).includes(marker(box('Gc-854')).id),'shirt source');
    check(TOTK_SHRINES_GUIDE[288].trial_zh==='平衡之形' && byId.get(293).desc.includes('命中'),'trials');
    check(!byId.get(422).desc.includes('刚枪') && !byId.get(2270).desc.includes('大的左纳乌能源') &&
      TOTK_SHRINES_GUIDE[3156].note_zh.includes('滑橇胶囊 ×3'),'shrine hints');
    check(byId.get(3374).desc.includes('橡胶紧身裤') && byId.get(3167).name.includes('两栖气垫船'),'linked notes');
    for (const [key,item] of Object.entries({
      CreateArmor:'卓拉头盔',Createshinguard:'卓拉护胫',Raise_GoddesStatue:'海利亚盾',
      TreasureOfLamda_Dream:'米多娜的王冠',TreasureOfLamda_Dream2:'魔吉拉的面具',TreasureOfLamda_Dream3:'希克面罩',
      FirstskyislandReturns:'塞尔达公主的布料',Uotori_WhiteLineGame:'蓝色大虾衬衫 ★',MonsterFigures05:'波克布林的布料'
    })) {
      check(task(key).guide.reward.includes(item) && TOTK_QUESTS_GUIDE[key].reward_zh.includes(item),key);
    }
    check(['Power','Wisdom','Courage'].every(s=>!JSON.stringify(task('Raise_GoddesStatue_'+s)).includes('爪')),'scale offerings');
    check(!JSON.stringify(task('TreasureOfLamda_FierceDeity')).includes('鬼神'),'quest steps');
  }
  if (!quest) {
    check(!shop.full.includes('鼓隆帽') && byId.get(8096).kind==='2H','original shop and shadow');
    check(!TOTK_ARMOR_UPGRADE.Armor_King_Head,'original armor');
    return;
  }
  check(TOTK_TASK_PLAN.every(t=>(t.stepsUI || []).every(s=>/[。！？…”!?]$/.test(s.text))),'complete step sentences');
  check(task('Createshinguard').stepsUI.some(s=>s.text.includes('存放在天空之鱼中')),'truncated steps');
  check(task('Uotori_WhiteLineGame').stepsUI.some(s=>s.text.includes('铁宝箱')),'shirt step');
  check(TOTK_WORLD_XP_DATA.lynelInfo[2567].t===2 && TOTK_WORLD_XP_DATA.lynelInfo[2568].s===1,'Lynel badges');
  check(!TOTK_MARKERS.some(m=>m.id>=19500000 && m.id<19600000),'removed loadout locations');
  for (const [layer,count] of [[18,14],[19,37]]) {
    const cat=TOTK_CATALOGS.find(c=>c.id===22000+layer);
    const pins=TOTK_MARKERS.filter(m=>m.cat===cat.id);
    check(cat.name==='依盖队' && cat.count===count && cat.icon==='quest-yiga.png' &&
      pins.length===count && pins.every(m=>m.layer===layer && m.name===cat.name && m.icon===cat.icon &&
      m.desc.includes('爆裂冲击弹') && m.en==='Yiga'),'Yiga encounters '+layer);
  }
  check(byId.has(19600092) && byId.has(19600094) && !byId.has(19600040) && !byId.has(19600045) &&
    byId.get(19600042).desc.includes('骑手、骑射手'),'distinct bases and patrol types');
  check(TOTK.state.done[19600042] && !TOTK.state.done[19600040] && !TOTK.state.done[19600045],
    'merged Yiga completion');
  TOTK_APP.setMarkerDoneState(19600042,false);
  check(!TOTK.state.done[19600042],'uncheck merged encounter');
  check(TOTK_QUESTS_GUIDE.TreasureOfLamda_FierceDeity.reward_zh.includes('恶灵之枪'),'quest reward');
  check(TOTK_TASK_PLAN.find(t=>t.key==='Connect_AkkareMaze').guide.reward.includes('左纳尼乌姆之前挂'),'labyrinth');
  check(Object.keys(save.addison).every(id=>byId.get(+id).desc.includes('红卢比')),'signs');
  check(Object.keys(save.shrines).every(id=>TOTK_SHRINES_GUIDE[id].chest_zh),'shrine chests');
  check(byId.get(8096).kind==='1H' && byId.get(8230).kind==='2H','changed weapon types');
  check(Object.keys(save.bosses).filter(id=>+id>19000000).length===4 && !save.bosses[19101732],'D-5');
  const pools=TOTK_MARKERS.filter(m=>m.questPool);
  for(const [item,n] of Object.entries({'幻影阔剑':18,'恶灵之枪':10,'断裂的巨人之剑':13,'疾风回旋镖':30,'可湖霖之剑':4,'剃刀剑':10})) {
    check(pools.filter(m=>TOTK_SHADOW_WEAPONS.pools[m.macro][m.kind].some(w=>w.name===item)).length===n,item);
  }
  if (location.search.includes('hud')) return;
  I18N.setLang('zh');
  for (const t of TOTK_TASK_PLAN) {
    const html=TaskCard.buildHtml(TaskData.byKey(t.key));
    check(!/undefined|NaN|\[object Object\]/.test(html),'render task '+t.key);
    if (t.key==='TreasureOfLamda_Dream') check(html.includes('米多娜的王冠') && !html.includes('织梦之勇者服'),'Dream task');
    if (t.key==='Createshinguard') check(html.includes('Sc-088') && html.includes('卓拉护胫') && !html.includes('卓拉头盔'),'Zora task');
    if (t.key==='Raise_GoddesStatue_Power') check(html.includes('奥尔龙的鳞片') && !html.includes('爪子'),'Power task');
    if (t.key==='Uotori_WhiteLineGame') check(html.includes('蓝色大虾衬衫 ★') && html.includes('Gc-854'),'shirt task');
  }
  TOTK.switchLayer(18);
  check(results('依盖队').includes(19600001) && results('爆裂冲击弹').includes(19600001) &&
    results('骑射手').includes(19600042),'Yiga name, drop and patrol search');
  for (const id of [2777,2876,19400001,19400002,19400011,19400012])
    check(results(byId.get(id).name).includes(id),'event search '+id);
  TOTK.openDetail(byId.get(3156),null);
  check(text('ecChest').includes('大容量电池') && text('ecNoteText').includes('滑橇胶囊'),'cave shrine');
  TOTK.openDetail(marker(box('Gc-854')),null);
  check(text('ecArmor').includes('爸爸的蓝色衬衫'),'shirt upgrade');

  const fixed='Sc-048 Sc-090 Sc-140 Gc-292 Sc-060 Gc-212 Gc-691 Sc-141 Sc-030 Sc-164 Gc-013 Gc-141 Gc-483 Gc-680 Gc-044 Sc-121'.split(' ');
  for (const no of fixed) {
    const b=box(no),m=marker(b);
    check(results(b.drop_zh).includes(m.id) && m.layer===b.layer && m.desc.includes(no),no);
  }
  for(const item of ['鼓隆帽','鼓隆外套','鼓隆长裤','卓拉之帽','卓拉外套','卓拉长裤',
      '织梦之勇者面具·红','织梦之勇者面具·蓝','织梦之勇者服·红','织梦之勇者服·蓝','织梦之勇者裤子·红','织梦之勇者裤子·蓝']) {
    check(results(item)[0]===2620,'shop '+item);
  }
  check(results('断裂的巨人之剑')[0]===marker(box('Dc-026')).id,'broken weapon');
  check(results('幻影阔剑')[0]===19100528,'spire');
  check(results('圣弓').length===6 && results('圣弓').every(id=>byId.get(id).desc.includes('首次获取途径待确认')),'bow');
  for (const lang of ['zh','en']) {
    I18N.setLang(lang);
    const en=lang==='en';
    TOTK.openDetail(byId.get(19600007),null);
    check(text('ecName')===(en?'Yiga':'依盖队') && text('ecNoteText').includes(en?'Archer':'弓手'),
      'Yiga encounter card '+lang);
    TOTK.openDetail(shop,null);
    check(text('ecArmor').includes(en?'Zora Cap':'卓拉之帽') && text('ecArmor').includes('Dc-088'),'exchange list '+lang);
    TOTK.openChestDetail(box('Gc-212'),null);
    check(text('ecSolve').includes(en?'Phantom Shield':'幻影盾') && text('ecName').includes(en?'Phantom Shield':'幻影盾'),'brazier '+lang+' '+text('ecName'));
    TOTK.openChestDetail(box('Gc-292'),null);
    check(text('ecSolve').includes('Gc-523'),'set');
    TOTK.openDetail(marker(box('Sc-121')),null);
    check(text('ecArmor').includes('1 → 3 → 7 → 10 → 16'),'upgrade');
    TOTK.openDetail(marker(box('Dc-026')),null);
    check(document.getElementById('ecNoteText')._fullText.includes(en?'Broken Giant':'断裂的巨人之剑'),'damage');
    TOTK.openDetail(byId.get(71),null);
    check(text('ecChest').includes(en?'Magic':'魔法长杖'),'shrine '+text('ecChest'));
    TOTK.openDetail(byId.get(19101732),null);
    check(text('ecNoteText').includes(en?'manually':'手动'),'manual');
  }
  check(results('Goron Cap')[0]===2620 && results('Phantom Broadsword')[0]===19100528,'English search');
  TOTK.openDetail(shop,null);
  document.querySelector('#ecArmor details button').click();
  check(TOTK.getCurrent()?.id===2643 && TOTK.state.layer===19,'shop jump');
}
