// Run inside the packaged page with a nonpersistent data store.
async function verifyMaterials(quest, check, byId) {
  const data=TOTK_MATERIALS, app=TOTK_APP, state=TOTK.state, query=s=>document.querySelector(s);
  const parts=data.materials.filter(m=>m.questSpots);
  check(!TOTK_CATALOGS.some(c=>c.name==='装置与建材' || [20182,20192,20202].includes(c.id)),'retired filters');
  check(data.meta.count===(quest?156:112) && data.points.length===(quest?52152:49955)*5,'material totals');
  check(parts.length===(quest?44:0),'material types');
  if (!quest) return;
  const stock=data.materials.slice(0,112);
  for (const key of ['cn','id','entry']) {
    const known=new Set(stock.map(m=>m[key]));
    for (const m of parts) {
      check(!known.has(m[key]),'duplicate material '+key+' '+m.cn);
      known.add(m[key]);
    }
  }
  const actors=new Set(stock.flatMap(m=>m.actors));
  check(parts.every(m=>m.actors.every(a=>!actors.has(a))),'stock material actors');
  const qty={'左纳乌装置':548,'强力左纳乌装置':106,'岩石':640,'机械零件':404,'建材与杂物':480,'怪物素材':2,'食物':14};
  const part=name=>parts.find(m=>m.cn===name);
  const legacy=part('备用电池');
  check(state.matDone[app.matProgressKey(legacy.id,19)]?.includes(legacy.questSpots[19].indexOf(19100004)) &&
        state.manualProfiles.profiles.default.done[19100004],'migrated legacy mark');
  check(part('蓄电池').count===77 && TOTK_NAMES_EN['电池']==='Energy Cell','independent battery names');
  const used=new Set(), spots=new Set(), allByLayer={18:0,19:0,20:0};
  const stockXY=new Set(), stacked=new Map();
  for (const [cat,n] of Object.entries(qty))
    check(parts.filter(m=>m.cat===cat).reduce((sum,m)=>sum+m.count,0)===n,cat);
  check(part('强力热气球').count===23 && part('强力热气球胶囊').count===3,'capsules');
  check(parts.reduce((n,m)=>n+Object.keys(m.questWarnings || {}).length,0)===22,'scene warnings');
  for (const m of data.materials) {
    check(data.materials[m.id]===m,'material ID');
    let count=0;
    for (const layer of [18,19,20]) {
      const pts=app.matPoints(layer)[m.id] || [];
      count+=pts.length;
      for (const [index,pt] of pts.entries()) {
        const key=layer+':'+pt.join(',');
        const xy=layer+':'+pt.slice(0,2).join(',');
        if (m.questSpots) {
          const id=m.questSpots[layer][index];
          check(id && !byId.has(id) && !spots.has(id) && !used.has(key) && !stockXY.has(xy),'duplicate '+id);
          stacked.set(xy,(stacked.get(xy)||0)+1);
          spots.add(id);
          allByLayer[layer]++;
        } else stockXY.add(xy);
        used.add(key);
      }
    }
    check(count===m.count,'count '+m.cn);
  }
  check(spots.size===2194 && allByLayer[18]===50 && allByLayer[19]===2051 && allByLayer[20]===93,'part layers');
  const moved=new Set();
  for (const m of data.materials) {
    for (const [layer,rows] of Object.entries(m.questItems || {})) {
      const pts=app.matPoints(+layer)[m.id];
      for (const [id,x,z,h] of rows) {
        const at=pts.findIndex(pt=>pt[0]===x && pt[1]===z && pt[2]===h);
        check(at>=0 && !moved.has(id) && !byId.has(id),'material migration '+id);
        moved.add(id);
        if ([19101367,19100319,19100056].includes(id)) {
          check(state.matDone[app.matProgressKey(m.id,+layer)]?.includes(at),'import '+id);
          if (+layer===20) check(!state.matDone[app.matProgressKey(m.id,18)]?.includes(at),'sky mark isolation');
        }
      }
    }
  }
  check(moved.size===36 && [...moved].filter(id=>spots.has(id)).length===16,'merged material spots');
  check(state.matCollected[app.matProgressKey(108,19)]?.includes(0) &&
    state.matCollected[app.matProgressKey(108,18)]?.includes(0) &&
    app.matProgressKey(108,19)!==app.matProgressKey(108,18),'previous ore collection');
  if (state.matDone[45]?.includes(0)) {
    check(state.matDone[app.matProgressKey(45,20)]?.includes(0),'previous golden apple mark');
  }
  check(stock[89].count===14 && stock[88].count===7 && stock[45].count===98 && stock[108].count===3 &&
    stock[92].count===230 && stock[97].count===92 && stock[74].count===389,'updated stock items');
  check(part('卡瓦纳的翅膀').count===1 && part('卡派玛的翅膀').count===1,'exclusive wings');
  check([...stacked.values()].filter(n=>n===2).length===16 && Math.max(...stacked.values())===2,'stacked pairs');
  if (location.search.includes('hud')) return;
  await Promise.all(parts.map(async m=>{
    const img=new Image();
    check(m.questIcon.startsWith('assets/materials/'+m.entry+'.png?v='),'versioned icon '+m.cn);
    img.src=m.questIcon;
    await img.decode();
    check(img.naturalWidth===256 && img.naturalHeight===256,'icon '+m.cn);
  }));
  I18N.setLang('zh');
  TOTK.switchLayer(18);
  window.testSearch('卡瓦纳的翅膀');
  check(query('#searchResult [data-mat-jump="'+part('卡瓦纳的翅膀').id+'"]'),'wing material search');
  const rock=part('蓝色岩石'), ice=part('冰岩碎片');
  window.testSearch(rock.cn);
  const jump=query('#searchResult [data-mat-jump="'+rock.id+'"]');
  check(jump?.querySelector('img.quest-part-icon'),'global material search');
  jump.click();
  check(state.layer===19 && state.matTab==='material' && state.matSelected[rock.id],'material jump');
  const search=query('#matSearchInput');
  search.value='岩石';
  search.dispatchEvent(new Event('input'));
  await new Promise(resolve=>setTimeout(resolve,320));
  check(query('#matSearchResult [data-mat="'+ice.id+'"] img'),'category search');
  query('#matSearchResult [data-mat="'+ice.id+'"]').click();
  check(state.matSelected[ice.id],'material selection');
  const open=(m,idx=0)=>{
    const [x,z]=app.matPoints(state.layer)[m.id][idx];
    app.showMatCard(m.id,[z,x],idx,null);
    check(query('#detailImg').getAttribute('src')===m.questIcon,'card icon '+m.cn);
    return query('#detailUsage').textContent;
  };
  check(open(rock).includes('+5') && !query('#detailCompLink').offsetWidth,'rock use');
  check(open(part('马达')).includes('转轴') && open(part('蓄电池')).includes('储电'),'electrical parts');
  check(open(part('尖石')).includes('普通尖石模型'),'unverified sharp rock reference');
  const slab=part('轻质石板');
  check(open(slab,slab.questSpots[19].findIndex(id=>slab.questWarnings[id])).includes('待实测'),'warning');
  check(!open(slab,slab.questSpots[19].findIndex(id=>!slab.questWarnings[id])).includes('待实测'),'normal slab');
  open(ice);
  query('#detailDone').click();
  check(state.matCanvasLayer.options.isDone(ice.id,0),'manual mark');
  for (let i=0;i<2;i++) query('#matList [data-mat="'+ice.id+'"]').click();
  check(state.matCanvasLayer.options.isDone(ice.id,0),'mark survives reselection');
  TOTK.switchLayer(18);
  check(!state.matCanvasLayer.options.isDone(ice.id,0),'independent manual marks');
  app.matCollect(ice.id,0);
  TOTK.switchLayer(19);
  check(!state.matCanvasLayer.options.isCollected(ice.id,0),'independent collection');
  const count=new Set();
  for (const layer of [19,18,20]) {
    TOTK.switchLayer(layer);
    for (const m of parts.filter(m=>m.questSpots[layer])) {
      const row=query('#matList [data-mat="'+m.id+'"]');
      check(row?.querySelector('img.quest-part-icon')?.getAttribute('src')===m.questIcon && Number(row.querySelector('.mat-item-count').textContent)===m.questSpots[layer].length,'material row '+m.cn);
      count.add(m.id);
      check(!open(m).includes('料理材料'),'material use '+m.cn);
    }
  }
  check(count.size===44,'all displayed');
  const spring=part('强力弹簧'), canvas=state.matCanvasLayer;
  query('#matClear').click();
  query('#matList [data-mat="'+spring.id+'"]').click();
  TOTK.map.setView([2781.88,2791.88],7);
  await new Promise(resolve=>setTimeout(resolve,250));
  const hit=canvas._visibleItems.find(i=>i.mid===spring.id && i.type==='leaf' && Math.abs(i.latlng[1]-2791.88)<0.05);
  check(hit,'render leaf');
  canvas._handleClick(hit,{});
  const choices=[...document.querySelectorAll('.tk-pick-row')];
  check(choices.length>=2 && choices.some(el=>el.textContent.includes('1149.1')) && choices.some(el=>el.textContent.includes('1147.5')),'stacked material picker');
  choices[0].click();
  check(query('#detailName').textContent===spring.cn,'picked material');
  I18N.setLang('en');
  check(open(spring).includes('Mighty device') && query('#detailName').textContent==='Mighty Spring','English');
}
