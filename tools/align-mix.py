"""Only read our game output. Locate an existing impact in the stereo master."""
from pathlib import Path
import numpy as np
import json,subprocess,sys
root=Path("test-results/130/cinema")
def audio(path):
    data=subprocess.check_output(['ffmpeg','-v','error','-threads','1','-filter_threads','1','-i',str(path),'-map','0:a','-ar','48000','-ac','1','-f','f32le','-'])
    return np.frombuffer(data,dtype=np.float32)
def align(a,ref):
    # Normalized correlation of first differences. Avoid low-frequency
    # energy from the kick dominating the highest-scoring time delay.
    x=np.diff(a).astype('f8')
    y=np.diff(ref[:5520]).astype('f8')
    n=2**(len(x)+len(y)-1).bit_length()
    conv=np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(y[::-1],n),n)[len(y)-1:len(x)]
    power=np.concatenate([[0],np.cumsum(x*x)])
    corr=conv/np.maximum(np.sqrt((power[len(y):]-power[:-len(y)])*np.sum(y*y)),1e-10)
    i=np.argmax(corr)
    return int(i),round(float(corr[i]),4)

for win in (sys.argv[1:] or ['Genocide','Pacifist','Neutral','Apertura']):
    folder=root/win
    m=json.loads((folder/'telemetry.json').read_text())
    mix=audio(folder/'game.webm')
    marks=[c for c in m['marks'] if c['cue'].startswith('impact:') or (win=='Apertura' and c['cue'].startswith('rail:joint:'))]
    rows={}
    for c in marks:
        if win=='Neutral' and c['cue']=='impact:bite': continue
        name=c['cue'].split(':')[1] if win!='Apertura' else 'entry'
        point=c['at']-m['audioStart']
        near=round(point*48000)
        ref=audio(Path('public/sound')/(c['asset']+'.flac'))
        idx,strength=align(mix[near-16800:near+26400],ref)
        lag=(idx-16800)/48000
        if name in rows and rows[name]['strength']>strength:continue
        row=dict(name=name,clock=c['at'],ref=c['asset'],lag=lag,strength=strength,
            source=point+lag)
        rows[name]=row
    print(win,[(k,round(v['lag']*1000,1),v['strength']) for k,v in rows.items()])
    (folder/'alignment.json').write_text(json.dumps(rows,indent=2))
