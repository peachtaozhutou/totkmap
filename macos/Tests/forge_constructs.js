// Run from macos/ after building. Optional arguments are read-only progress.sav files.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({console,TextDecoder,ArrayBuffer,DataView,Uint8Array});
ctx.window = ctx;
const root = '../王国地图.app/Contents/Resources/Map/';
for (const file of ['vendor/murmurhash3js.min.js','data/totk_save_hashes.js',
  'data/locations_index.js','data/markers.js','data/explore_save_map.js','js/save-parser.js']) {
  vm.runInContext(fs.readFileSync(root+file,'utf8'),ctx);
}
const parser = ctx.TOTKSaveParser, map = ctx.TOTK_EXPLORE_SAVE_MAP;
const flags = map.forgeConstructs, ids = Object.keys(flags);
const constructs = ctx.TOTK_MARKERS.filter(m=>m.full.startsWith('魔像-'));
assert.equal(ids.length,11);
assert.equal(new Set(Object.values(flags)).size,11);
assert.equal(Object.keys(map.dispensers).length,30);
for (const id of ids) {
  const m = constructs.find(m=>String(m.id)===id);
  const loc = ctx.TOTK_LOCATIONS_INDEX.find(l=>l.h===flags[id]);
  assert.equal(m.name,'制炼魔像');
  assert.equal(loc.zh,'制炼魔像（'+m.desc.slice(2).split('；')[0]+'）');
  assert.equal(loc.layer,m.layer);
  assert.ok(loc.id.startsWith(m.layer===20?'HaveTalked.':'IsActivated_'));
  const hash = Number(flags[id]);
  for (const value of [1,0]) {
    const done = parser.matchExploreDone({ok:true,hashes:{[hash]:value}},map);
    assert.deepEqual(Object.keys(done).filter(key=>constructs.some(m=>String(m.id)===key)),value?[id]:[]);
  }
}
console.log('PASS: 11 individual Forge Construct flags on/off');
const refinery = map.crystalRefineries;
assert.deepEqual({...refinery},{2110:'0x7669aaf8',8742:'0x9447b5c9',8721:'0xae38be8e',8791:'0x84337991'});
const keys = Object.keys(refinery);
for (let mask=0; mask<16; mask++) {
  const hashes = {}, expected = [];
  keys.forEach((id,i)=>{
    const value = (mask>>i)&1;
    hashes[Number(refinery[id])] = value;
    if (value) expected.push(id);
  });
  const done = parser.matchExploreDone({ok:true,hashes},map);
  assert.deepEqual(Object.keys(done).filter(id=>keys.includes(id) ||
    constructs.some(m=>m.full==='魔像-管家魔像' && String(m.id)===id)),expected);
}
console.log('PASS: all 16 combinations of access and dialogue');
for (const path of process.argv.slice(2)) {
  const b=fs.readFileSync(path);
  const parsed=parser.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  assert.ok(parsed.ok);
  const visited=new Set(parser.collectLocationsVisited(parsed).visitedHashes);
  const done=parser.matchExploreDone(parsed,map);
  for (const id of ids) assert.equal(!!done[id],visited.has(flags[id]));
  for (const id of keys) {
    const value=parsed.hashes[Number(refinery[id])];
    assert.ok(value===0 || value===1);
    assert.equal(!!done[id],value===1);
  }
  console.log('Refinery and attendant IDs:',keys.filter(id=>done[id]));
  console.log('PASS:',ids.filter(id=>done[id]).length,'of 11 active');
}
