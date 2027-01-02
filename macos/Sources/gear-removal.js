// The Mac service stores these flags by Second Quest pin ID. A cross is
// independent of the active manual profile and never changes a save or chest.
(() => {
  if (window.mapScope !== 'quest' || !window.sharedMarks) return;
  const eligible = new Set(window.mapRemovalKeys.map(key => Number(key.slice('remove:'.length))));
  const flagged = new Set();
  const button = document.createElement('button');
  button.id = 'ecRemove';
  button.type = 'button';
  let current = null;
  const english = () => window.I18N?.getLang() === 'en';

  function paintButton() {
    const on = flagged.has(current);
    button.textContent = english() ? 'Delete' : '删除';
    button.setAttribute('aria-pressed', String(on));
    button.title = english()
      ? (on ? 'Undo removal mark' : 'Mark for later removal. The pin stays on the map.')
      : (on ? '撤销删除标记' : '仅标记待删除，点位仍会保留');
    button.setAttribute('aria-label', button.title);
  }

  function refresh() {
    if (current !== null) paintButton();
    TOTK.state.canvasLayer?.redraw();
    TOTK_APP.buildCatalogPanel();
  }

  button.addEventListener('click', () => {
    if (current === null) return;
    const on = !flagged.has(current);
    if (on) flagged.add(current);
    else flagged.delete(current);
    window.sharedMarks.removal(current, on);
    refresh();
    TOTK_APP.toast(english()
      ? (on ? 'Marked for removal. Tap Delete again to undo.' : 'Removal mark cleared.')
      : (on ? '已标记待删除，再点「删除」可撤销' : '已撤销删除标记'));
  });

  window.gearRemoval = {
    get size() { return flagged.size; },
    has(id) { return flagged.has(id); },
    show(marker) {
      if (!eligible.has(marker?.id)) {
        current = null;
        button.remove();
        return;
      }
      current = marker.id;
      paintButton();
      document.getElementById('ecName').after(button);
    },
    apply(values) {
      let changed = false;
      for (const id of eligible) {
        const value = values['remove:' + id];
        if (typeof value !== 'boolean' || value === flagged.has(id)) continue;
        if (value) flagged.add(id);
        else flagged.delete(id);
        changed = true;
      }
      if (changed) refresh();
    },
    drawCross(ctx, x, y, size) {
      const r = size * 0.23;
      const width = Math.max(1.8, size * 0.15);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.strokeStyle = 'rgba(58, 8, 9, 0.82)';
      ctx.lineWidth = width + 1.8;
      ctx.stroke();
      ctx.strokeStyle = '#ff4949';
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.restore();
    }
  };
})();
