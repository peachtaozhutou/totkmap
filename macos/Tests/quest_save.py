"""Exercise the packaged save helper on memory copies only. Never write a save."""
from pathlib import Path
import json, struct, subprocess, sys

app = Path(sys.argv[1] if len(sys.argv)>1 else '../王国地图.app')
helper = app/'Contents/MacOS/SaveSummary'
root = Path.home()/'Library/Application Support/MacNativeGames/TOTK2/SecondQuest/profile/save'
slots = list(root.glob('*/slot_*/progress.sav'))
original = max(slots, key=lambda p:p.stat().st_mtime_ns).read_bytes()
offsets = {}
for i in range(0x28, len(original)-7, 8):
    k = struct.unpack_from('<I', original, i)[0]
    if k == 0xa3db7114:
        break
    offsets[k] = i+4
flags = {0xa8d01022:19101726, 0x897bc945:19101735, 0x670e6d06:19101737, 0x9a7f1412:19101736}
assert not 0x536c8b3e in offsets
def summary(active, quest=True):
    copy = bytearray(original)
    for flag in [*flags,0x1debe051]:
        struct.pack_into('<I',copy,offsets[flag],int(flag in active))
    args=[helper] + (['--quest'] if quest else [])
    reply = json.loads(subprocess.check_output(args,input=copy))
    boss=reply['counts']['古栗欧克']
    assert boss['total']==(19 if quest else 14)
    hits = set(reply['doneIds'])
    assert '19101732' not in hits
    assert ('c_19000003' in hits)==(quest and 0x1debe051 in active)
    for flag,mid in flags.items():
        assert (str(mid) in hits)==(quest and flag in active)
    return boss['done'],reply['counts']['宝箱']['done']
base,chests=summary([])
for flag in flags:
    assert summary([flag])==(base+1,chests)
assert summary([*flags,0x1debe051])==(base+4,chests+1)
assert summary([*flags,0x1debe051],False)==summary([],False)
print('PASS independent flags, manual D-5, fabric fallback and vanilla isolation')

# Clear only the in-memory test data. An already owned cloth in the player's
# pouch would otherwise hide an incorrect IsGet binding.
rewards = {
    0xf4b333f4:2777, 0xecdaad78:2876, 0x73c55d50:19400001, 0x718d9c2e:19400002,
    0xee635f51:19400003, 0x7e383b1d:19400004, 0xeaa13886:19400005, 0x721e37ce:19400006,
    0x94bb2272:19400007, 0xd1ab6f10:19400008, 0x794202f5:19400009, 0xda5a7389:19400010,
    0xa7b9ea5c:19400011, 0x431d2f8e:19400012
}
blank = bytearray(len(original))
end = max(offsets.values())+4
blank[:end+8] = original[:end+8]
for pos in offsets.values():
    struct.pack_into('<I', blank, pos, 0)
struct.pack_into('<I', blank, end+4, 1100000)
def reward_hits(flag, quest):
    sample = blank.copy()
    struct.pack_into('<I', sample, offsets[flag], 1)
    args = [helper] + (['--quest'] if quest else [])
    return set(json.loads(subprocess.check_output(args, input=sample))['doneIds'])
for flag,mid in rewards.items():
    hits = reward_hits(flag, True)
    assert hits == {str(mid)}, (hex(flag), mid, hits)
assert reward_hits(0x73c55d50, False) == {'2777'}
assert reward_hits(0x718d9c2e, False) == {'2876'}
assert not reward_hits(0x431d2f8e, False)
print('PASS 14 isolated event rewards and original fabric bindings')

# Use the independently verified GameData keys, not a copy of the JS matcher.
rescue = [0x0d75cdae,0x1fd56330,0x247bcaba,0x0e5eba3b,0x89f542f5]
leaders = [0xdbf644cf,0x6d458f5d,0x41b0f2d5]
hebra, zora, fort_clear = 0x19ec0c0f,0x162ae2d5,0xb2a543b0
def forts(changes, expected, quest=True):
    sample = blank.copy()
    for flag,value in changes.items():
        struct.pack_into('<I',sample,offsets[flag],value)
    reply = json.loads(subprocess.check_output([helper]+(['--quest'] if quest else []),input=sample))
    tasks = {name for h,name in [(hebra,'MercenaryChallenge_Hateru'),(zora,'Zora_Enemy_hunt')]
             if changes.get(h)==0x4c0a63f4}
    assert set(reply['doneIds']) == tasks | {str(19900000+i) for i in expected}, reply['doneIds']
    assert ('forts' in reply)==quest
    return reply.get('forts')

for i,flag in enumerate(rescue,1):
    rows = forts({flag:1}, [1] if i==1 else [])
    assert [j for j,r in enumerate(rows) if r.get('rescue')]==[i]
    assert not any(r.get('clear') or r.get('leader') for r in rows)
partial = forts({hebra:0x100c9065,zora:0x1cbd80c1,0x47d9f1a6:1,0x5d398944:1,0xaac7bbe3:1},[])
assert not any(any(r.values()) for r in partial)
assert forts({fort_clear:1},[])[2] == dict(rescue=False,clear=True)
forts({rescue[1]:1,fort_clear:1},[2])
forts({hebra:0x374586c1,zora:0x8e965eda,rescue[1]:1},[0,2])
completed = {**dict.fromkeys(rescue+leaders,1),hebra:0x4c0a63f4,zora:0x4c0a63f4}
rows = forts(completed,[0,1,2])
assert rows[3:]==[dict(leader=True,rescue=True)]*3
forts(completed,[],False)
print('PASS 5 Hino rescues, 2 fort tasks, partial clears, 3 leader hints and original scope')
