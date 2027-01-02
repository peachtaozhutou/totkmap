// The same Second Quest rules run in SaveSummary and on a local file import.
(() => {
  if (window.mapScope !== 'quest') return;
  // Slot 0 is Hebra. Slots 1–5 are the game's CageSet numbers, not a visit order.
  // Use the actual cage for rescue navigation, including the four shared pins.
  const sites = [
    {place:['南塔邦挞雪原','South Tabantha Snowfield'], boss:[-1800.53,2202.84,256.35],
      task:['为海布拉带来和平！','Bring Peace to Hebra!']},
    {place:['波奈湖东边的洞窟','Boné Pond East Cave'], cage:[2250.44,82.45,65.34]},
    {place:['加卜台地',"Ja'Abu Ridge"], boss:[4176.34,66.82,332.29], cage:[4160.78,68.66,332.41],
      task:['攻略加卜台地的堡垒',"The Fort at Ja'Abu Ridge"]},
    {place:['海拉鲁平原','Hyrule Field'], boss:[-923.69,-56.32,89.497], cage:[-917.32,-41.40,89.63]},
    {place:['马布尔德平原','Marblod Plain'], boss:[2801.55,-2240.03,108.71], cage:[2808.52,-2254.24,108.84]},
    {place:['费罗龙台地','Farosh Hills'], boss:[567.05,-2395.63,95.33], cage:[573.13,-2381.07,95.46]}
  ];
  const pin = i => 19900000 + i;
  const manual = [3,4,5];
  const key = i => 'fort:' + pin(i);
  const api = window.questForts = {
    read(value, done) {
      const flag = name => value(hash(name) >>> 0) === 1;
      const reached = (task, step) => {
        const stage = value(TOTK_TASK_SAVE[task].hash);
        return stage === (hash(step) >>> 0) || stage === (hash('Complete') >>> 0);
      };
      return sites.map((site,i) => {
        // CheckGameData in Npc_SouthHateru007 counts Clear_01..05. Neither a
        // sighting, the greeting flags nor the global prize is a per-site clear.
        const row = {};
        if (site.cage) row.rescue = flag('Npc_EnemyBase_Clear_0'+i);
        if (i === 0) row.clear = reached('MercenaryChallenge_Hateru','Report');
        if (i === 2) row.clear = flag('Zora_Enemy_hunt_Clear') || reached('Zora_Enemy_hunt','Step2');
        // E-5 / H-7 / F-7 wire Boss03Defeated, not All_Defeated, to this
        // resettable flag. Keep it out of the permanent completion test.
        if (manual.includes(i)) row.leader = flag('Npc_EnemyBase_Defeat_Boss0'+i);
        if ((!site.cage || row.rescue) && (!site.boss || row.clear)) done[pin(i)] = true;
        return row;
      });
    }
  };
  if (typeof document === 'undefined') return;

  const name = '要塞与救援', icon = 'quest-fort.png';
  const template = TOTK_CATALOGS.find(c => c.layer === 18 && c.name === '西诺克斯');
  const cat = {...template, id:25018, name, icon, count:sites.length, showName:false,
    defaultOn:true, defaultKey:'forts_v1'};
  TOTK_CATALOGS.push(cat);
  TOTK_NAMES_EN[name] = 'Forts & Rescues';
  sites.forEach((site,i) => {
    const {place,cage,boss,task} = site;
    const [y,north,z] = cage || boss;
    const labels = boss ? ['大型怪物要塞','Monster Fort'] : ['救援西纳巴冈','Rescue Hino'];
    const terms = [name, ...place, ...labels, ...(task || [])];
    if (boss) terms.push('怪物要塞','要塞','堡垒','monster stronghold');
    if (cage) terms.push('西纳巴冈','救援西纳巴冈','西纳巴冈救援','救援','hino','rescue hino');
    const desc = [], en = [];
    if (task) {
      desc.push('清剿任务「'+task[0]+'」');
      en.push(task[1]);
    }
    if (cage) {
      desc.push('打开牢笼后与西纳巴冈交谈。');
      en.push('Free Hino and talk to him.');
    }
    TOTK_MARKERS.push({id:pin(i), layer:18, cat:cat.id, icon:boss ? icon : 'quest-rescue.png',
      x:-north, y, z, name:labels[0]+' · '+place[0], en:labels[1]+' · '+place[1],
      full:terms.join(' '), questAliases:terms.map(s=>s.toLowerCase()), fortIndex:i,
      desc:desc.join('\n'), desc_en:en.join('\n')});
  });

  // Keep sub-objectives outside doneIds. Only a complete location contributes
  // a checkmark, even when it has two objectives. No chest or camp is linked.
  const storage = mapStorageKey('totkmap_forts_v1');
  let progress = [], cleared = {};
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || '{}');
    progress = saved.progress || [];
    cleared = saved.cleared || {};
  } catch {}
  function persist() {
    try { localStorage.setItem(storage,JSON.stringify({progress,cleared})); } catch {}
  }
  api.load = rows => {
    progress = rows || [];
    persist();
  };
  api.combined = id => {
    const i = Number(id) - pin(0);
    return manual.includes(i) && cleared[key(i)] && progress[i]?.rescue;
  };
  api.merge = (set,src) => {
    for (const i of manual) {
      if (!api.combined(pin(i))) continue;
      set[pin(i)] = true;
      src[pin(i)] = 'manual';
    }
  };
  api.apply = values => {
    let changed = false;
    for (const i of manual) {
      const k = key(i);
      if (typeof values[k] !== 'boolean' || !!cleared[k] === values[k]) continue;
      cleared[k] = values[k];
      changed = true;
    }
    if (changed) {
      persist();
      TOTK_APP.refreshFortMarks();
    }
  };
  // If only clearance is outstanding, the footer and the row should both
  // change the same shared mark. Preserve an existing local profile override.
  api.bindDone = (m,btn,profile,en) => {
    const i = m.fortIndex;
    if (i < 2) return;
    if (manual.includes(i) && progress[i]?.rescue && !profile.done[m.id] && !profile.undone[m.id]) {
      btn.onclick = () => document.querySelector('button.fort-row')?.click();
    } else {
      btn.textContent = TOTK.state.done[m.id] ? (en?'Undo pin':'取消整点') : (en?'Mark pin':'标记整点');
    }
  };
  api.card = (box,m,en) => {
    const i = m.fortIndex, site = sites[i], row = progress[i] || {};
    const panel = document.createElement('div');
    panel.className = 'fort-panel';
    box.append(panel);
    if (site.boss && site.cage) {
      // A phone can clamp the description to two lines. Keep both coordinates visible.
      const position = document.createElement('div');
      position.className = 'fort-coords';
      position.textContent = (en?'Boss Bokoblin  ':'首领位置  ')+site.boss.map(Math.round).join(', ');
      panel.append(position);
    }
    function line(label, done, toggle) {
      const item = document.createElement(toggle ? 'button' : 'div');
      const state = document.createElement('b');
      state.textContent = done ? (en?'✓ Done':'✓ 已完成') :
        toggle ? (en?'Mark cleared':'标记清剿') :
        done === undefined ? (en?'No save':'未同步') : (en?'Pending':'未完成');
      if (toggle) {
        item.type = 'button';
        item.setAttribute('aria-pressed',String(done));
        item.onclick = () => {
          window.sharedMarks.fort(key(i),!done);
          api.apply({[key(i)]:!done});
        };
      }
      item.className = 'fort-row' + (done?' complete':'');
      item.append(label,state);
      panel.append(item);
    }
    if (site.boss) {
      if (manual.includes(i)) {
        line(en?'Clear fort · Manual':'清剿要塞 · 手动',!!cleared[key(i)],true);
        if (row.leader) {
          const hint = document.createElement('small');
          hint.textContent = en?'Boss defeated this cycle. Check for remaining enemies.':'本轮已击败首领，请确认剩余守军。';
          panel.append(hint);
        }
      } else line(en?'Clear fort · Save':'清剿要塞 · 存档',row.clear);
    }
    if (site.cage) line(en?'Rescue Hino · Save':'救援西纳巴冈 · 存档',row.rescue);
  };
})();
