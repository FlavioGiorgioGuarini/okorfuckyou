"""Produce la partitura in uno spazio di lavoro privato specificato dall'autore."""
from pathlib import Path
import json, subprocess, sys, time
directory=Path(sys.argv[1]).resolve()
directory.mkdir(parents=True,exist_ok=True)
score=Path.home()/'Applications/ossia score.app/Contents/MacOS/ossia score'
out=directory/'suture.score'
if out.exists(): raise SystemExit('Usa una nuova cartella per conservare la partitura.')
script=directory/'create.js'
script.write_text('var OUT = '+json.dumps(str(out))+'\n'+Path(__file__).with_name('suture.js').read_text())
with open(directory/'log.txt','wb') as log:
    p=subprocess.Popen([score,'--no-restore','--no-gui','--no-opengl','--script',script],stdout=log,stderr=log)
    try:
        for i in range(160):
            if out.exists() or p.poll()!=None: break
            time.sleep(.125)
        time.sleep(.4)
    finally:
        if p.poll() is None: p.terminate()
        p.wait(timeout=5)
if not out.is_file(): raise SystemExit('Esportazione fallita. Controlla log.txt.')
data=json.loads(out.read_bytes())
def nodes(obj):
    if isinstance(obj,dict):
        yield obj
        for v in obj.values(): yield from nodes(v)
    elif isinstance(obj,list):
        for v in obj: yield from nodes(v)
segments=next(o['Segments'] for o in nodes(data) if len(o.get('Segments',[]))==43)
peaks=[s['End'][0]*14 for s in segments if s['End'][1]>.99]
assert len(peaks)==14
print(*peaks)
if len(sys.argv)>2:
    sdk=Path(sys.argv[2]).resolve()
    exe=directory/'cues'
    subprocess.run(['clang++','-std=c++17','-I'+str(sdk/'include'),str(Path(__file__).with_name('cues.cpp')),'-L'+str(sdk/'lib'),'-Wl,-rpath,'+str(sdk/'lib'),'-lossia','-o',exe],check=True)
    js=subprocess.check_output([exe],input=' '.join(map(str,peaks)),text=True,timeout=4)
    assert len(json.loads(js)['needle']['seconds'])==14
    (directory/'cues.json').write_text(js)
