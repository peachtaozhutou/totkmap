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
  if (!quest) {
    check(!shop.full.includes('鼓隆帽') && byId.get(8096).kind==='2H','original shop and shadow');
    check(!TOTK_ARMOR_UPGRADE.Armor_King_Head,'original armor');
    return;
  }
  check(TOTK_WORLD_XP_DATA.lynelInfo[2567].t===2 && TOTK_WORLD_XP_DATA.lynelInfo[2568].s===1,'Lynel badges');
  check(TOTK_MARKERS.filter(m=>m.id>=19500000 && m.id<19600000).length===1904,'loadout locations');
  check(TOTK_MARKERS.filter(m=>m.id>=19600000).length===118,'Yiga encounters');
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
  TOTK.switchLayer(18);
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
