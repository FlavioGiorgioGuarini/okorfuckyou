"""Private, offline import. Stages a candidate outside the tree, never modifies a release."""
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]

def prepare(src, markers, output):
    if ROOT == output or ROOT in output.parents:
        raise ValueError('Usa una destinazione privata fuori dal repository.')
    if not src.is_file() or not markers.is_file():
        raise ValueError('Servono una traccia locale e il suo file marker.')
    data = json.loads(markers.read_bytes())
    if data['authorized'] is not True:
        raise ValueError('Manca la conferma dei diritti per questa traccia.')
    score = json.loads((ROOT/'src/sound/score.json').read_bytes())
    slot = data['slot']
    if type(slot) is not int or not 0 <= slot < len(score):
        raise ValueError('Slot non valido.')
    bpm = score[slot]['bpm']
    if data['bpm'] != bpm:
        raise ValueError(f'Esporta la traccia a {bpm} BPM prima di importarla.')
    start = float(data['startSeconds'])
    if not math.isfinite(start) or start<0:
        raise ValueError('Inizio non valido.')
    title = data['title'].strip()
    if not 0<len(title)<=72 or not title.isprintable():
        raise ValueError('Titolo non valido.')
    kicks = data['kickSteps']
    if (not kicks or any(type(x) not in [int,float] or not 0<=x<256 for x in kicks)
            or sorted(set(kicks))!=kicks or any(x not in kicks for x in (0,64,128,192))):
        raise ValueError('Marker kick non ordinati, mancanti o fuori dalle 16 battute.')
    rate = 32000
    frames = round(rate*64*60/bpm)
    raw = subprocess.run(['ffmpeg','-loglevel','error','-nostdin','-protocol_whitelist','file,pipe',
        '-ss',str(start),'-i',str(src),'-t',str(64*60/bpm+.1),'-map','0:a:0','-vn',
        '-ac','1','-ar',str(rate),'-f','f32le','pipe:1'], check=True,stdout=subprocess.PIPE).stdout
    mix = np.frombuffer(raw,'<f4')[:frames].astype(float)
    if len(mix)!=frames or not np.isfinite(mix).all() or np.max(np.abs(mix))<1e-4:
        raise ValueError('Traccia troppo corta, silenziosa o corrotta.')
    mix -= np.mean(mix)
    if np.max(np.abs(mix))<1e-4:
        raise ValueError('Manca il segnale musicale.')
    mix[:64] *= np.linspace(0,1,64)
    mix[-64:] *= np.linspace(1,0,64)
    mix *= min(.197/np.sqrt(np.mean(mix**2)),.73/np.abs(mix).max())
    output.mkdir(exist_ok=False)
    master = output/f'{slot:02}.flac'
    sf.write(master,mix,rate,subtype='PCM_16')
    row = dict(title=title,bpm=bpm,kicks=kicks,sections=score[slot]['sections'],
               sha256=hashlib.sha256(master.read_bytes()).hexdigest())
    (output/'candidate.json').write_text(json.dumps({'slot':slot,'entry':row},ensure_ascii=False,indent=2)+'\n')
    print(f'Candidato privato pronto nello slot {slot}, {bpm} BPM, 64 beat. Verifica ascolto, licenze e picchi prima di qualsiasi rilascio.')

if __name__ == '__main__':
    if len(sys.argv)!=4:
        sys.exit('Uso: import-cover.py AUDIO MARKER_JSON NUOVA_CARTELLA_PRIVATA')
    try:
        prepare(*(Path(s).resolve() for s in sys.argv[1:]))
    except (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
