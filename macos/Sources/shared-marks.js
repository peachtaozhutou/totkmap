// The native app already isolates WebKit storage per edition. A phone can reuse
// a LAN port, so namespace its keys before app.js and vm-player.js read them.
(() => {
  const scope = window.mapScope;
  const hud = new URLSearchParams(location.search).has('hud');
  const prefix = 'map.' + scope + '.';
  const mobile = location.hostname !== '127.0.0.1';
  window.mapStorageKey = key => {
    if (!mobile) return key;
    const scoped = prefix + key;
    try {
      const owner = 'map.legacyScope';
      if (!localStorage.getItem(owner)) localStorage.setItem(owner, scope);
      if (localStorage.getItem(owner) === scope && localStorage.getItem(scoped) === null) {
        const legacy = localStorage.getItem(key);
        if (legacy !== null) localStorage.setItem(scoped, legacy);
      }
    } catch {}
    return scoped;
  };
  if (hud) return;
  let ready=false, busy=false, rev=-1, retry=0, pending={};
  const queueKey=prefix+'pending';
  try { pending=JSON.parse(localStorage.getItem(queueKey) || '{}'); } catch {}
  const persist=()=>{try { localStorage.setItem(queueKey,JSON.stringify(pending)); } catch {}};
  const markerIDs = window.mapSharedMarkerIDs;
  const markers = new Set(markerIDs);
  const removalKeys = new Set(window.mapRemovalKeys);
  const fortKeys = new Set(window.mapFortKeys);
  // Do not let a retired marker or removal key block the rest of the queue.
  for (const id of Object.keys(pending)) {
    if (/^\d+$/.test(id) && !markers.has(id)) delete pending[id];
    if (id.startsWith('remove:') && !removalKeys.has(id)) delete pending[id];
    if (id.startsWith('fort:') && !fortKeys.has(id)) delete pending[id];
  }
  let seed=[];
  function mark(id, value) {
    pending[id]=!!value;
    persist();
    sync();
  }
  window.sharedMarks = {
    memory: mark,
    reset() {
      for (const item of VoiceMemories.getData()) pending[item.id]=false;
      persist();
      sync();
    },
    marker(id,value) {
      if (markers.has(String(id))) mark(String(id),value);
    },
    fort(key,value) {
      if (fortKeys.has(key)) mark(key,value);
    },
    removal(id,value) {
      const key='remove:'+id;
      if (removalKeys.has(key)) mark(key,value);
    },
    poll(p) {
      if (p && p.marksRev !== undefined && (p.marksRev !== rev || Object.keys(pending).length)) sync();
    }
  };
  async function sync() {
    if (!ready || busy || Date.now()<retry) return;
    busy=true;
    const sent={...pending};
    // A queued change overrides a seed. Send each ID once to keep even a
    // full offline replay within the browser's 64 KiB keepalive budget.
    const initial=seed.filter(id => !(id in sent));
    try {
      const res=await fetch('/shared-marks',{
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({scope,seed:initial,changes:sent}),keepalive:true,
        signal:window.AbortSignal?.timeout?.(8000)
      });
      if (!res.ok) throw Error('sync failed');
      const data=await res.json();
      for (const id in sent) if (pending[id]===sent[id]) delete pending[id];
      persist();
      seed=[];
      const merged={...data.values,...pending};
      window.questForts?.apply(merged);
      window.gearRemoval?.apply(merged);
      VoiceMemories.applyShared(merged);
      TOTK_APP.applySharedMarkers(markerIDs,merged);
      rev=data.rev;
    } catch { retry=Date.now()+1500; }
    finally { busy=false; }
    if (Object.keys(pending).length && Date.now()>=retry) sync();
  }
  document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{
    window.questForts?.apply(pending);
    window.gearRemoval?.apply(pending);
    seed=VoiceMemories.getData().filter(it=>VoiceMemories.isDone(it.id)).map(it=>it.id);
    seed.push(...TOTK_APP.manualMarkerIDs(markerIDs));
    ready=true;
    sync();
  },0));
})();
