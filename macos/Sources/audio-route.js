// Only a visible paired page may take over automatic audio from the Mac.
(() => {
  const hud = new URLSearchParams(location.search).has('hud');
  const phone = location.hostname !== '127.0.0.1';
  let muted = hud || phone;
  function mute(value) {
    if (value && !muted) {
      window.VoiceNav?.stop();
      window.VoiceMemories?.stop();
    }
    muted = value;
  }
  window.mapAudioQuery = () => phone && !hud && !document.hidden ? '&phoneAudio=1' : '';
  window.routeMapAudio = p => mute(hud || (phone ? document.hidden || !p : !!p?.phoneAudio));
  if (phone) document.addEventListener('visibilitychange', () => { if (document.hidden) mute(true); });
  for (const [api, method] of [[window.VoiceNav,'feed'],[window.VoiceMemories,'feedPos']]) {
    if (!api?.[method]) continue;
    const original = api[method];
    api[method] = function (...args) {
      if (!muted) return original.apply(this, args);
    };
  }
})();
