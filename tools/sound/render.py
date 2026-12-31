"""Render original loop masters. Requires NumPy, SoundFile, Infinite and CC0 one-shots.
Example: python3 -B tools/sound/render.py /path/to/offline-bundle
"""
import ctypes as ct
import json
from pathlib import Path
import sys
import hashlib
import numpy as np
import soundfile as sf
from score import SCORE

BUNDLE = Path(sys.argv[1]).resolve()
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/sound/v1'
SR = 32000
T = np.pi * 2
osc = ct.CDLL(str(BUNDLE / 'instrument.dylib')).voice
osc.argtypes = [ct.c_void_p,ct.c_int,ct.c_double,ct.c_int,*([ct.c_double]*5),ct.c_int]
osc.restype = None

def synth(t, wave, freq, ratio, width, slide, detune, sync):
    output = np.empty(len(t),dtype=np.float32)
    osc(output.ctypes.data, len(t), SR, wave, freq, ratio, width, slide, detune, sync)
    return output

def time(sec):
    return np.arange(round(sec*SR))/SR

def band(x, lo, hi, order=4):
    f = np.fft.rfftfreq(len(x),1/SR)
    return np.fft.irfft(np.fft.rfft(x)*(1-1/(1+(f/lo)**order))/(1+(f/hi)**order),len(x))

def norm(x):
    return x/max(.00001,np.abs(x).max())

def window(x, attack=.0015, release=.01):
    ramp = np.arange(len(x))/SR
    return x*np.minimum(1,ramp/attack)*np.minimum(1,ramp[::-1]/release)

def hit(name,pitch,tail,hp):
    data, rate = sf.read(BUNDLE / 'stargate' / (name+'.wav'),always_2d=True)
    data = data.mean(axis=1)
    data = data[np.argmax(np.abs(data)>.02*max(abs(data))):]
    t = time(min(len(data)/rate/pitch,tail))
    body = np.interp(t*rate*pitch,np.arange(len(data)),data)
    return window(norm(band(body,hp,11500)), .0003,.018)

def place(dst, start, src, amp=1):
    # Circular writes carry room and delay tails across the loop boundary.
    end = start + len(src)
    if end > len(dst):
        dst[:end-len(dst)] += src[len(dst)-start:]*amp
    dst[start:min(end,len(dst))] += src[:len(dst)-start]*amp

def render(i,s):
    rng = np.random.default_rng(74437+i)
    root = 440*2**((s.root-69)/12)
    beat = 60/s.bpm
    n = round(SR*64*beat)
    mid = np.zeros(n)
    drum = np.zeros(n)
    gate = np.ones(n)
    low = np.zeros(n)
    clicks = np.zeros(n)
    # Pitched clipped membrane + transient + filtered reverse pressure.
    t = time(beat*(.54+.05*(i%4)))
    exp = .017 + .002*(i%5)
    phase = T*(root*t + s.pitch_drop*exp*(1-np.exp(-t/exp)))
    punch = np.sin(phase + .3*np.sin(2*phase))
    punch += .33*np.sin(2*phase)*np.exp(-t*18)+.24*np.sin(3*phase)*np.exp(-t*27)
    crack = rng.normal(0,.35,len(t))*np.exp(-t*520) + .55*np.sin(T*(780+i*69)*t)*np.exp(-t*305)
    punch = np.tanh(punch*s.crunch*np.exp(-t*12)+crack*3)*np.exp(-t/(.112+.008*(i%4)))
    punch = window(norm(band(punch,27,10500)),.00025,.028)
    tap = np.interp(t[:len(t)//2]*1.47,t,punch)
    # Rumble has its own meter and a tuned moving sub. Sidechain follows actual hits.
    u = time(beat*(1.9+.18*(i%3)))
    room = np.zeros(len(u))
    for k in range(32):
        pos = round((.037*k+rng.uniform(.03,.065))*beat*SR)
        room[pos:pos+len(punch)] += punch * rng.uniform(.25,.95) * np.exp(-k*.048)
    room = window(norm(band(np.tanh(room),37,140+i*6)),.012,.05)
    v = time(.54*beat)
    slide = np.sin(T*(root*v+.22*(1-np.exp(-22*v))))
    buzz = synth(v,(i+2)%4,root,1.996,.3+i*.012,.16,.001,False)
    sub = window(norm(band(np.tanh((slide+.34*buzz)*2.1)*np.exp(-12*v),27,360)),.006,.025)
    # Percussion
    rate = .79 + .067*(i%8)
    hat = hit(('sdbkit' if i%2 else 'distkit')+'-hatclsd',rate,.055+.006*(i%7),3400)
    open_hat = hit(('x0xproc2' if i%3 else 'synthkit')+'-hatopen',1.72-rate*.67,beat*.48,2450)
    clap = hit('distkit-clap',rate,.18,550)
    snare = hit('x0xproc1-snare',.7+.036*(i%11),.26,190)
    tom = hit('synthkit-midtom',1.6-rate*.69,.21,95)
    ride = hit('distkit-ride',1.12*rate,beat*1.14,2800)
    # Lead stabs & suspended organ. Hard sync in the harsher sections.
    tones = {}
    def voice(degree,long=False):
        if (degree,long) in tones:
            return tones[degree,long]
        duration = beat*(6.8 if long else .36+.11*(i%5))
        u = time(duration)
        f = root*2**(degree/12)*(4 if long else [4,8,2,4,4,2,4][i%7])
        raw = synth(u,s.osc,f,s.ratio,.15+.046*(i%8),.07 if long else .016*(i%8),.007,long or i%3==0)
        if long:
            raw += synth(u,1,f*.997,1.01,.5,0,.006,False)*.8
            amp = .57+.4*np.sin(T*u/beat*.5+.7*i)
            cutoff = 870+67*i
        else:
            raw = np.sin((1.37+.49*(i%5))*raw + np.sin(T*f*1.01*u)*np.exp(-u*41))
            amp = np.exp(-u*(8+i%7))*(.9+.1*np.sin(T*34*u))
            cutoff = 1900+270*(i%9)
        result = window(norm(band(raw,130,cutoff))*amp,.28 if long else .0018,.37 if long else .026)
        tones[degree,long] = result
        return result

    kicks = []
    for bar, part in enumerate(s.arrangement):
        offset = bar*16
        def pos(step):
            return round((offset+step+(s.swing if step%2==1 else 0))*n/256)%n
        heavy = part in 'XF'
        notes = '08' if part=='H' else ('0' if part=='B' else ('048abd' if part=='F' else '048c'))
        if bar%4==3 and part=='X':
            notes += ['e','af','b','f'][i%4]
        for x in sorted(int(j,16) for j in set(notes)):
            a = pos(x)
            kicks.append(round(offset+x+(s.swing if x%2 else 0),2))
            place(drum,a,punch if x%4==0 else tap,1 if x%4==0 else .53)
            place(low,a,room,.26 if part!='B' else .5)
            duck = .055 + .945*np.clip((t-.038)/(.066+.01*(i%5)),0,1)
            length = min(len(t), n-a)
            gate[a:a+length] = np.minimum(gate[a:a+length],duck[:length])
            if length < len(t):
                gate[:len(t)-length] = np.minimum(gate[:len(t)-length],duck[length:])
        if part != 'B':
            for j in s.subs:
                x = int(j,16)
                place(low,pos(x),sub,(.32 if x%4==2 else .21)*(.8 if part=='H' else 1))
            for j in s.hats:
                x = int(j,16)
                if part in 'PH' and x%2: continue
                place(clicks,pos(x),open_hat if heavy and x%4==2 else hat,
                      (.23 if x%4==2 else .14)*rng.uniform(.78,1.21))
            for j in s.accent:
                x = int(j,16)
                voice_id = (x//4+i+bar%2)%3
                place(clicks,pos(x),[clap,tom,snare][voice_id],.27 if part!='P' else .13)
        if part=='F':
            for x in range(12,16):
                place(clicks,pos(x),snare,.055*(x-10))
        if heavy:
            for x in ([0,8] if i<8 else [0,4,8,12]):
                place(clicks,pos(x),ride,.09 if x else .18)
        if bar%2==0 or part=='B':
            for chord in s.chord:
                place(mid,pos(0),voice(chord+(0 if bar%8<4 else [-1,5,3,-5][i%4]),True),
                      (.245 if part=='B' else .126)/np.sqrt(len(s.chord)))
        if part in 'TXFB':
            for k,j in enumerate(s.motif):
                if part=='T' and k%2: continue
                v = voice(s.notes[(k+bar//2)%len(s.notes)]+(12 if part=='F' else 0))
                place(mid,pos(int(j,16)),v,.15 if part=='T' else .26)
    for count,volume in enumerate([.33,.16,.085],start=1):
        mid += volume*np.roll(mid,round(n/256*(3 if i%2 else 5)*count))
    pad = band(mid,135,7200)*(.36+.64*gate)
    bass = band(low*gate,28,680)
    mix = drum + clicks + pad + bass
    mix = band(np.tanh(1.48*mix),22,13900,8)
    # Target RMS with measured crest reserve. Final loudness checked independently.
    mix *= min(.197/np.sqrt(np.mean(mix**2)),.73/np.abs(mix).max())
    dst = OUT / f'{i:02}.flac'
    sf.write(dst,mix,SR,subtype='PCM_16')
    print(i,s.title,n,round(np.abs(mix).max(),3),round(np.sqrt(np.mean(mix**2)),3),dst.stat().st_size,flush=True)
    return dict(title=s.title,bpm=s.bpm,kicks=kicks,sections=s.arrangement,sha256=hashlib.sha256(dst.read_bytes()).hexdigest())

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    results = [render(i,s) for i,s in enumerate(SCORE)]
    (ROOT / 'src/sound/score.json').write_text('[\n  '+',\n  '.join(json.dumps(s, ensure_ascii=False,separators=(',',':')) for s in results)+'\n]\n')
