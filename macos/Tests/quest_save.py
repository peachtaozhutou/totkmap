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
