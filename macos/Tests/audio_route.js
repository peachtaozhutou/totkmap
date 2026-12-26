const vm=require('vm'),assert=require('assert'),fs=require('fs');
const src=fs.readFileSync('../王国地图.app/Contents/Resources/Map/audio-route.js','utf8');
for (const role of ['desktop','hud','phone']) {
 let count=0,stop=0,hide;
 const event=()=>count++;
 const window={VoiceNav:{feed:event, stop:()=>stop++},VoiceMemories:{feedPos:event,stop:()=>stop++}};
 const document={hidden:false,addEventListener:(n,f)=>hide=f};
 const location={hostname:role==='phone'?'192.168.1.4':'127.0.0.1',search:role==='hud'?'?hud=1':''};
 vm.runInNewContext(src,{window,document,location,URLSearchParams});
 const check=n=>{count=0;window.VoiceNav.feed();window.VoiceMemories.feedPos();assert.equal(count,n)};
 window.routeMapAudio({ok:true}); check(role==='hud'?0:2);
 assert.equal(window.mapAudioQuery(),role==='phone'?'&phoneAudio=1':'');
 if(role==='phone'){
  document.hidden=true;hide();check(0);assert.equal(window.mapAudioQuery(),'');
  document.hidden=false;window.routeMapAudio({});check(2);
 }else{
  window.routeMapAudio({phoneAudio:true});check(0);
  window.routeMapAudio({phoneAudio:false});check(role==='hud'?0:2);
 }
 assert.equal(stop,role==='hud'?0:2);
}
console.log('PASS desktop, HUD, phone, auto voice and memories');
