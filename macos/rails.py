import json
from pathlib import Path
here=Path(__file__).resolve().parent
out=here/"out"
def generate():
    # Generate reference points for validating candidate vectors, including the high sky route.
    routes=json.loads((here/'../app/data/dragon_paths_rom.js').read_text().split(' = ',1)[1].strip().rstrip(';'))
    items={d['id']:d for d in routes['items']}
    with (out/'rails.h').open('w') as f:
        for k in ('farosh','dinraal','naydra','light'):
            d=items[k]
            points=[xy for r in [d]+d.get('extraRails',[]) for xy in r['segments']]
            f.write('static const float '+k+'[][2]='+json.dumps(points).replace('[','{').replace(']','}')+';\n')
