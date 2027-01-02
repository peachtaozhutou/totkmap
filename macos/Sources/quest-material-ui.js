// Inserted inside app.js after matById is built, before material preferences load.
// A sky or Depths replacement must not check off a surface item at the same index.
function matProgressKey(mid, layer = state.layer) {
  const m = matById[mid];
  return m?.questSpots || (Number(layer) !== 18 && m?.questItems?.[layer])
    ? 'part.'+m.entry+'.'+layer : mid;
}

function partIcon(m) {
  return m.questIcon ? '<img class="quest-part-icon" alt="" src="'+esc(m.questIcon)+'">' : '';
}

function partUsage(m, index) {
  const en = window.I18N?.getLang()==='en';
  const spot = m.questSpots[state.layer]?.[index];
  const actor = m.questWarnings?.[spot];
  const text = m.questUsage[en ? 1 : 0];
  if (!actor) return text;
  return text + (en ? ' · Spawn unverified · ' : ' · 生成待实测 · ') + actor;
}

function revealPart(m) {
  if (!m?.questSpots) return;
  if (state.matFavOnly && !state.matFav[m.id]) {
    state.matFavOnly=false;
    buildMatPanel();
  }
  const item = $('matList').querySelector('.mat-item[data-mat="'+m.id+'"]');
  if (!item) return;
  state.matCollapsed[m.cat]=false;
  item.closest('.mat-cat').classList.remove('collapsed');
  item.scrollIntoView({block:'nearest'});
  item.classList.add('flash');
}

// Seed local material checkmarks once from the active manual map profile.
// Keep the original profile intact. Subsequent material changes are independent.
function importPartMarks() {
  if (!MATS.questCategories) return;
  document.documentElement.classList.add('quest-materials');
  const migrated = window.mapStorageKey('totkmap_quest_parts_imported_v1');
  const items = window.mapStorageKey('totkmap_quest_items_imported_v1');
  const partsDone = loadJson(migrated, false), itemsDone = loadJson(items, false);
  if (partsDone && itemsDone) return;
  for (const m of MATS.materials) {
    if (m.questItems) {
      if (itemsDone) continue;
      for (const [layer,rows] of Object.entries(m.questItems)) {
        const key = matProgressKey(m.id,layer);
        const points = matPointsByLayer[layer][m.id];
        // Stock progress used a single index list across layers. Preserve the
        // previously visible checks before separating sky and Depths records.
        if (!m.questSpots && key !== m.id) {
          for (const progress of [state.matDone,state.matCollected]) {
            const old = progress[m.id];
            if (!progress[key] && Array.isArray(old)) progress[key] = old.filter(i=>i>=0 && i<points.length);
          }
        }
        for (const [id,x,z,h] of rows) {
          if (!state.done?.[id]) continue;
          const idx = points.findIndex(p=>p[0]===x && p[1]===z && p[2]===h);
          if (idx >= 0 && !state.matDone[key]?.includes(idx)) (state.matDone[key] ??= []).push(idx);
        }
      }
      continue;
    }
    if (partsDone || !m.questSpots) continue;
    for (const [layer,ids] of Object.entries(m.questSpots)) {
      const key = matProgressKey(m.id,layer);
      if (state.matDone[key]) continue;
      const marks = [];
      ids.forEach((id,idx)=>{ if (state.done?.[id]) marks.push(idx); });
      if (marks.length) state.matDone[key] = marks;
    }
  }
  saveJson(LS_MAT_DONE,state.matDone);
  if (!itemsDone) saveJson(LS_MAT_COL,state.matCollected);
  saveJson(migrated,true);
  saveJson(items,true);
}

// Stacked parts can have identical horizontal coordinates. Let the player
// choose the correct height instead of moving any navigation targets.
function chooseMaterial(hit, evt) {
  if (!MATS.questCategories) return false;
  const nearby = state.matCanvasLayer._visibleItems.filter(other =>
    other.type==='leaf' && Math.hypot(hit.x-other.x, hit.y-other.y) <= hit.size*0.5);
  if (nearby.length < 2 || !nearby.some(it => it.m.questSpots || it.m.questItems?.[state.layer])) return false;
  const layer=state.layer;
  const choices=nearby.map(it => {
    const m=it.m, xyz=matPointsByLayer[layer][m.id][it.idx];
    return {
      name: window.I18N?.nameOf(m.cn) || m.cn,
      cat: [xyz[0],-xyz[1],xyz[2]].map(n=>Math.round(n*10)/10).join(', '),
      icon:m.questIcon || 'assets/materials/'+m.entry+'.png',
      done:isMatDone(m.id,it.idx) || isCollected(m.id,it.idx),
      pick() {
        if (state.layer!==layer) return;
        showMatDetail(m,it.latlng,it.idx,null);
        revealPart(m);
      }
    };
  });
  showPickEntries(choices,evt);
  return true;
}
