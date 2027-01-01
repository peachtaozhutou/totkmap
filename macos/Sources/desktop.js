(() => {
  const hud = new URLSearchParams(location.search).has("hud");
  const send = data => window.webkit?.messageHandlers?.mapStatus?.postMessage(data);
  if (hud) {
    const style = document.createElement("style");
    style.textContent = "body.tk-hud-mode > :not(#map):not(#macInfo) {display:none!important} #map{inset:0!important;width:100vw!important;height:100vh!important} #macInfo{display:block!important;position:fixed;bottom:11px;left:50%;transform:translateX(-50%);background:#102828eb;color:#faf3d4;padding:6px 14px;border-radius:20px;font:600 12px -apple-system;white-space:nowrap;pointer-events:none;z-index:99999}";
    document.head.append(style);
    const badge=document.createElement('div'); badge.id='macInfo'; document.body.append(badge);
    document.body.classList.add("tk-hud-mode");
  }
  // Use the upstream height bands / rotated castle boxes, including their hysteresis.
  // Never change a manually browsed view. Only undo a zoom we applied ourselves.
  let entered = null, priorZoom = null, appliedZoom = null, floorLabel = '';
  window.macDungeonFollow = (api, map, p, following) => {
    const band = api.getPlayerBand();
    const d = band && api.getDungeonByKey(band.dgnKey);
    floorLabel = d ? d.name_zh + ' ' + band.floor : '';
    if (!following || map._isDragging || map._flyRaf || TOTK.state.layer !== p.layer) return;
    const zoom = map.getZoom();
    if (zoom !== appliedZoom) priorZoom = null;
    if (!d) {
      if (priorZoom !== null) map.setView([p.mx,p.my], priorZoom);
      entered = priorZoom = appliedZoom = null;
      return;
    }
    if (entered === d.key) return;
    entered = d.key;
    if (zoom < d.minZoom) {
      priorZoom = zoom;
      appliedZoom = d.focusZoom;
    }
    map.setView([p.mx,p.my], zoom < d.minZoom ? d.focusZoom : zoom);
  };
  const tick = () => {
    if (!window.LIVENAV || !window.TOTK?.map) return;
    const p=LIVENAV.pos(), t=LIVENAV.currentTarget();
    const label = p.located ? (floorLabel || {18:"地面",19:"地下",20:"天空"}[p.layer] || "海拉鲁")
       +"   "+[p.my,-p.mx,p.gz].map(Math.round).join("  ·  ") : "等待游戏定位";
    const target = t && p.located ? "目标  "+Math.round(Math.hypot(p.mx-t.x,p.my-t.y))+" m" : "";
    if (hud) document.getElementById("macInfo").textContent=p.located && floorLabel
      ? [floorLabel,target].filter(Boolean).join(' · ') : target||label;
    send({label, layer:TOTK.state.layer, live:p.located, slot:window.macSlot||"", target, canvas:document.querySelectorAll('#map canvas').length});
  };
  window.addEventListener('error', e=>{ if(e.message) send({error:e.message+" "+e.lineno}) });
  document.addEventListener("DOMContentLoaded",()=>{
    tick(); setInterval(tick,600);
  });
  document.addEventListener('gesturestart',event=>event.preventDefault());
  let level=0;
  document.addEventListener('gesturestart',()=>{level=window.TOTK?.map.getZoom()||4});
  document.addEventListener('gesturechange',event=>{
    if(!window.TOTK || !event.scale) return;
    event.preventDefault();
    const m=TOTK.map; m.setView(m.getCenter(), level+Math.log2(event.scale));
  });
})();

// All clients consume the same service-owned snapshot. A sleeping window never gates publication.
(() => {
  let wanted, applied, busy = false, retryAt = 0;
  window.syncCompletion = async p => {
    if (!p) return;
    wanted = p.sharedGen;
    if (!wanted || wanted === applied || busy || Date.now() < retryAt || !window.TOTK_APP) return;
    busy = true;
    try {
      const r = await fetch('/completion', {cache:'no-store'});
      if (!r.ok) throw Error('completion unavailable');
      const data = await r.json();
      if (data.gen !== wanted) return;
      TOTK_APP.applySaveSummary(data);
      window.macSlot = data.save || 'mobile';
      applied = data.gen;
      if (!data.save) TOTK_APP.toast?.('已同步 Mac 存档进度');
    } catch (e) { retryAt = Date.now() + 500; }
    finally { busy = false; }
  };
})();
