// Run from macos/ after building. Optional arguments are read-only progress.sav files.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({console,TextDecoder,ArrayBuffer,DataView,Uint8Array});
ctx.window = ctx;
const root = '../王国地图.app/Contents/Resources/Map/';
for (const file of ['vendor/murmurhash3js.min.js','data/totk_save_hashes.js',
  'data/locations_index.js','data/markers.js','data/explore_save_map.js','data/construct_save_map.js','js/save-parser.js']) {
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
const actors = {
  1998:'Minus0021',
  1999:'Minus0002',
  2000:'Minus0005',
  2001:'Minus0001',
  8742:'BaseCamp_01',
  8743:'Shrine_00',
  8744:'Shrine_01',
  8746:'Minus0025',
  8747:'Minus0003',
  8750:'Minus0022',
  8752:'Minus0006',
  8754:'Minus0008',
  8759:'Minus0010',
  8760:'Minus0007',
  8762:'Minus0004',
  8764:'Minus0024',
  8765:'Minus0009',
  8767:'SkyIsland0002',
  8768:'SkyIsland0001',
  8769:'SkyIsland0003',
  8770:'FirstIsland_00',
  8780:'FirstIsland_11',
  8788:'FirstIsland_19',
  8789:'FirstIsland_20',
  8791:'FirstIsland_22',
};
const stewards = {...map.stewardConstructs,8742:refinery[8742],8791:refinery[8791]};
const all = [...constructs].filter(m=>m.full==='魔像-管家魔像').map(m=>String(m.id));
const excluded = ['8741','8777','8778','8779'];
assert.deepEqual(Object.keys(stewards),Object.keys(actors));
assert.deepEqual(all.filter(id=>!stewards[id]).sort(),excluded);
assert.equal(new Set(Object.values(stewards)).size,25);
const marked = hashes => {
  const done = parser.matchExploreDone({ok:true,hashes},map);
  return all.filter(id=>done[id]);
};
for (const [id,name] of Object.entries(actors)) {
  const flag = ctx.hash('HaveTalked.Npc_Zonau_Golem_Servant_'+name);
  assert.equal(Number(stewards[id]),flag);
  assert.deepEqual(marked({[flag]:1}),[id]);
  assert.deepEqual(marked({[flag]:0}),[]);
}
assert.deepEqual(marked({0x8be79c68:1,0x6fcc954e:1,0x8288f9d4:1,0x4d27ed30:1}),[]);
console.log('PASS: 25 independent stewards and four manual exclusions');
const otherActors = {
  1997:'ZonauChallenge_00',
  8756:'ZonauChallenge_01',
  8757:'ZonauChallenge_02',
  8771:'FirstIsland_02',
  8772:'FirstIsland_03',
  8773:'FirstIsland_04',
  8774:'FirstIsland_06',
  8775:'FirstIsland_07',
  8776:'FirstIsland_08',
  8781:'FirstIsland_12',
  8782:'FirstIsland_13',
  8783:'FirstIsland_14',
  8784:'FirstIsland_15',
  8785:'FirstIsland_16',
  8786:'FirstIsland_17',
  8787:'FirstIsland_18',
  8792:'FirstIsland_23',
};
const others = map.otherConstructs;
assert.deepEqual(Object.keys(others),Object.keys(otherActors));
const automatic = {...flags,...stewards,...others};
const manual = [...excluded,'8758'].sort();
assert.equal(new Set(Object.values(automatic)).size,53);
assert.deepEqual([...constructs].map(m=>String(m.id)).filter(id=>!automatic[id]).sort(),manual);
for (const [id,name] of Object.entries(otherActors)) {
  const hash = ctx.hash('HaveTalked.Npc_Zonau_Golem_Servant_'+name);
  assert.equal(Number(others[id]),hash);
  for (const value of [0,1]) {
    const done = parser.matchExploreDone({ok:true,hashes:{[hash]:value}},map);
    assert.deepEqual(Object.keys(done).filter(k=>constructs.some(m=>String(m.id)===k)),value?[id]:[]);
  }
}
const events = {0x4c1a3d08:1,0x5d1e59be:1,0x1d1737f3:1,0xe5137c9d:1,0x8be79c68:1,
                0x6fcc954e:1,0x8288f9d4:1,0x4d27ed30:1};
const eventDone = parser.matchExploreDone({ok:true,hashes:events},map);
assert.ok(manual.every(id=>!eventDone[id]));
console.log('PASS: 17 additional constructs and five manual exclusions');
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
  for (const [id,flag] of Object.entries({...stewards,...others})) {
    const value=parsed.hashes[Number(flag)];
    assert.ok(value===0 || value===1);
    assert.equal(!!done[id],value===1);
  }
  assert.ok(manual.every(id=>!done[id]));
  console.log('Other constructs:',Object.keys(others).filter(id=>done[id]).length,'of 17');
  console.log('Stewards:',all.filter(id=>done[id]).length,'of 25');
  console.log('Refinery and attendant IDs:',keys.filter(id=>done[id]));
  console.log('PASS:',ids.filter(id=>done[id]).length,'of 11 active');
}
