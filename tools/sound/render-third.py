"""Print a lossless, project-only mix. Never publish raw files.
Run from project root, pointing at a private folder with the licensed WAVs.
Python 3, Numpy, SoundFile, FFmpeg and the project's Node dependencies."""
import argparse, hashlib, json, math, subprocess
from pathlib import Path
import numpy as np
import soundfile as sf

p=argparse.ArgumentParser()
p.add_argument('bundle',type=Path)
p.add_argument('output',type=Path)
p.add_argument('--only',type=int,nargs='+')
args=p.parse_args()
root=args.bundle
out=args.output
out.mkdir(parents=True,exist_ok=True)
sr=44100
source=json.loads((root/'verified.json').read_text())
for name,item in source.items():
    path=root/'raw'/(name+'.wav')
    if hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:
        raise ValueError(f'Wrong source {name}')
    q=sf.info(path)
    if q.format!='WAV' or q.subtype not in ('PCM_16','PCM_24') or q.channels not in (1,2) or q.samplerate!=sr:
        raise ValueError(f'Unexpected format {name}')

# The physical model runs at the recording rate for the master. The fallback
# in the client uses a smaller buffer on a disconnected device.
js="""
import {performances,pressure} from './src/reactions.ts'
import {foley} from './src/sound/foley.ts'
import {mixesOnDisc,materialPcm,recordings as names} from './src/sound/impact.ts'
const envelopes=performances.map((p,i)=>Array.from({length:3350},(_,n)=>p.syllables.reduce((v,s)=>v+pressure(s,(n+.5)*.001,Boolean(i%2)),0)))
const material=Object.fromEntries(mixesOnDisc.map(k=>[k,Buffer.from(materialPcm(k,44100).buffer).toString('base64')]))
const rooms=Array.from({length:14},(_,j)=>Buffer.from(foley('echo',j,44100).buffer).toString('base64'))
console.log(JSON.stringify({envelopes,material,names,rooms}))
"""
import base64
job=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e',js]))
envelopes=job['envelopes']
material={k:np.frombuffer(base64.b64decode(v),'<f4') for k,v in job['material'].items()}

# Every line has its own edit. First actor plus second register, then, where
# needed, a delayed breath or contact. Times are seconds on the individual WAV.
# Clip fields: source, in-point, speed, gain, onset, width/pan, length.
takes=[
 # Lea, cough and triplets through the teeth.
 [('u18',.14,.79,1,.11,-.19,2.52),('u6',.08,.87,.43,.83,.07,1.71)],
 [('p40',.18,.79,1,.08,-.14,2.79),('m23',.1,.94,.33,.13,.23,2.45),('p30',1.31,1,.31,.74,.15,.46)],
 # Dario, inhale through water and inverted laugh.
 [('d29',.63,.88,1,.02,.22,2.41),('l3',.52,.94,.52,.33,-.18,1.92)],
 [('m19',.57,.96,.93,.12,.19,2.64),('p41',.69,.75,.73,.64,-.11,2.31)],
 # Nora, upward cry and sharp cable recoil.
 [('u10',.024,.83,.94,.14,-.27,2.88),('d9',2.24,1,.31,.28,.05,2.52)],
 [('p43',.12,.8,1,.13,.21,2.32),('c39',.13,.77,.45,.37,-.13,1.52)],
 # Ivo, respirator and clamping valves.
 [('d27',2.96,.97,.94,.03,-.05,2.87),('u23',.36,.76,.58,.21,.15,2.77)],
 [('p42',.58,.72,1,.025,.18,2.95),('p47',.55,.97,.31,.08,-.07,2.81),('p11',.05,.84,.27,2.17,.22,.67)],
 # Ada, escaping air. Heat moves into the higher harmonics.
 [('u46',.015,.85,.96,.18,.19,2.5),('p1',.33,.89,.45,.52,-.14,1.96)],
 [('p12',.22,.93,.95,.08,.23,2.65),('p44',.25,.84,.42,.29,-.16,2.38)],
 # Rami, chatter, sharp breath and a suspended laugh.
 [('u45',.06,.83,.96,.03,-.18,2.48),('g37',3.31,1,.4,.14,.12,2.19)],
 [('p40',2.28,.9,1,.18,.13,2.51),('m38',1.88,.93,.36,.19,-.17,2.11)],
 # Elia, the abrupt clamp of the press.
 [('c49',.08,.73,.92,.09,-.2,1.04),('u34',.02,.79,.88,.71,.18,2.14),('u23',.84,.93,.58,1.31,-.17,1.47)],
 [('m23',.49,.94,.91,.14,-.2,2.83),('p32',4.72,.88,.71,.17,.13,2.71)],
 # Mina, open vowels in a second register.
 [('u14',.29,.94,1,.04,.05,2.71),('u6',.05,.79,.38,.12,.28,2.46)],
 [('p44',.22,.73,1,.18,-.21,2.59),('p42',1.1,1.03,.37,.31,.21,1.03),('c8',.22,.83,.39,.91,.15,1.52)],
 # Vera, nervous inhale and two small contractions.
 [('d9',1.54,.8,.91,.16,.12,2.46),('u40',.76,.81,.63,.08,-.24,2.39)],
 [('p41',1.44,.78,.9,.13,-.11,2.61),('p12',.36,1.05,.56,.14,.18,1.64)],
 # Teo, a stuttering open circuit.
 [('u40',1.18,.94,.87,.18,.17,2.73),('d30',3.91,.73,.53,.26,-.16,2.48)],
 [('p32',1.95,.86,1,.12,.1,2.92),('p43',.09,.86,.61,.41,-.22,2.36)],
 # Lia, first breath above the waterline.
 [('d10',4.94,.83,1,.34,-.16,2.45),('u3',.32,.93,.45,.66,.23,1.84)],
 [('p12',.61,.71,.79,.11,.21,2.65),('m19',1.53,.81,.74,.18,-.17,2.52)],
 # Bruno, breath across bare sheet metal.
 [('d22',3.45,.76,.92,.09,-.19,2.65),('m24',.86,1.02,.61,.12,.18,2.6)],
 [('p42',2.01,.81,1,.12,-.17,2.71),('c43',.34,.86,.58,.09,.16,2.68)],
 # Siro, scraped steel in two bites.
 [('m24',.84,.84,.77,.09,-.16,2.91),('u23',1.24,.8,.82,.22,.21,2.62)],
 [('p30',2.19,.86,.67,.06,.12,2.81),('m23',1.41,.84,.93,.18,-.14,2.83),('c19',.04,.8,.43,.31,.24,.46)],
 # Alma, familiar breath and the resonant second swallow.
 [('d30',5.13,.9,.94,.05,-.09,2.91),('u45',.1,.91,.62,.2,.13,1.91),('g11',1.34,.94,.25,1.36,-.21,1.58)],
 [('p32',5.28,.92,1,.16,-.16,2.99),('p44',.21,.85,.56,.11,.19,2.41),('m26',1.42,.84,.43,.07,.07,1.83)],
]
# Final positions of each studio layer relative to the contact. No words.
objects={
 'bite':[('teeth',.032,.78,.62,.0003,-.17,.23),('chain',.156,.77,.73,.027,.29,.26),('up',0,1.05,.14,.419,.53,.27),('c19',.075,.79,.81,.002,.07,.48),('m38',2.18,.91,.85,.006,-.03,.58),('p30',1.34,.91,.47,.133,.16,.48)],
 'eye':[('c12',.163,.84,.21,.002,-.27,.42),('rods',0,.41,.42,.002,.21,.23),('m41',7.72,1.02,.91,.023,.08,.97),('m42',1.96,.85,.38,.089,.11,.96)],
 'fall':[('last',0,.28,.84,.0002,-.18,.56),('thunder',.32,.71,.67,.006,.02,.97),('chain',.06,1.21,.26,.379,.33,.41),('m26',1.49,.86,.78,.006,.02,.86),('p1',2.2,.72,.56,.124,.14,.79)],
 'plate':[('rods',0,.34,.91,0,.19,.56),('anvil',0,.46,.74,.003,.08,.28),('chain',.009,.72,.84,.031,-.23,.57),('thunder',2.24,.71,1.07,.009,.12,1.02),('last',0,.18,.64,.041,.37,.45),('d27',3.26,.84,.14,.11,.02,1.06)],
 'palms':[('glass',0,.38,.53,.0001,-.38,.33),('antler',0,.27,.39,.022,.34,.43),('l1',4.64,.96,.52,.12,.02,1.51),('g37',5.51,1.04,.28,.124,-.18,1.14)],
 'double':[('down',0,.44,.49,0,-.17,.21),('p30',2.4,.74,.79,.002,.21,.33),('m19',.71,.78,.94,.012,-.06,1.59),('p30',3.71,.84,.62,.07,.1,.76),('d22',7.19,.88,.28,.5,.21,1.13)],
 'reverse':[('teeth',0,.59,.63,.0,-.68,.22),('antler',0,.34,.68,.001,.63,.19),('p30',4.77,.79,1,.003,-.02,1.24),('m26',2.71,.81,.83,.073,.04,1.07),('p47',6.06,.87,.39,.34,-.03,1.11)],
 'draw':[('m41',.05,.97,.96,.01,-.12,1.26),('m5',1.06,.98,.18,.61,-.04,.57),('p47',2.11,.88,.7,.25,.19,1.07)],
 'breath':[('p11',.009,.94,.64,0,-.14,.56),('m26',2.74,.81,.71,.09,.19,.49)],
 'blind':[('coinA',.86,.39,.55,.013,.21,.34),('p1',.364,.78,.48,0,.1,.52),('p47',.42,.91,.47,.07,-.04,.41)],
 'steam':[('g37',5.03,.92,.9,0,-.02,.92),('d10',1.38,.88,.34,.12,.13,.72)],
 'dive':[('m19',2.47,.73,.89,0,.18,.86),('m42',.73,.79,.44,.03,-.08,.79)],
 'suck':[('m42',2.14,.93,.76,0,-.17,.74),('p47',4.14,.85,.79,.02,.22,.77)],
 'splice':[('c39',.23,.86,.59,.017,-.09,.36),('p30',2.53,1.03,.96,.02,.11,.39)],
 'glass':[('glass',0,.58,.68,0,.06,.36),('down',0,.48,.76,.002,-.13,.37),('g11',1.45,.93,.15,.008,.18,.46),('g37',4.42,.89,.17,.037,-.13,.58)],
# A physical washer dangles above the right carriage.
 'washer':[('coinA',.777,.78,.62,.007,.28,.16),('rods',0,.59,.22,.33,-.21,.38)],
 'drip':[('glass',0,.61,.41,.0003,.17,.22),('p30',2.45,.89,.23,.012,-.18,.24)],
}

# name, duration and layers. Different portions of the actual chain / bearings
# are used even at constant speed. Do not shift the pitch of a single loop.
extras={
 'crack':(.43,[('p30',3.04,1.08,.82,.001,-.07,.38),('down',0,.76,.58,0,.2,.17)]),
 'airA':(2.4,[('m34',.15,1,.74,.01,-.09,2.1),('g37',1.31,1,.21,.35,.2,1.46)]),
 'airB':(2.61,[('m34',2.41,.99,.81,.01,.17,2.31),('p47',1.35,.96,.23,.81,-.29,1.61)]),
 'airC':(2.99,[('m34',7.72,1.06,.82,.02,-.05,2.83),('d27',.53,.81,.19,.52,.11,1.78)]),
 'airD':(2.59,[('m34',12.46,1.03,.82,.06,.21,2.38),('p1',1.55,.91,.26,.56,-.11,1.62)]),
 'wheel':(4.3,[('thunder',2.25,.78,.48,.0,-.08,4.27),('coinA',.33,.68,.44,.03,.19,4.14),('chain',.014,.68,.74,0,.07,.29)]),
 'bearing':(3.43,[('thunder',7.18,.78,.37,.0,.19,3.39),('coinB',.28,.53,.44,.012,-.14,3.3),('chain',.113,.54,.88,.01,.21,.27)]),
 'jointA':(.209,[('antler',0,.38,.76,0,-.06,.176),('rods',0,.47,.29,.007,.16,.13)]),
 'jointB':(.238,[('last',0,.34,.68,0,.1,.186),('down',0,.65,.38,.004,-.14,.134)]),
 'jointC':(.193,[('anvil',0,.37,.51,0,-.13,.18),('fork',0,.19,.62,.003,.13,.177)]),
 'slip':(.43,[('coinB',.069,.68,.81,0,.12,.31),('chain',0,.41,.63,.03,-.21,.31)]),
 'brake':(.51,[('coinA',1.91,.54,.84,0,.12,.37),('lid',.61,.21,.18,.001,-.12,.43)]),
 'linkA':(.185,[('chain',.041,.88,.92,0,.17,.105),('rods',0,.48,.27,.035,-.08,.121)]),
 'linkB':(.276,[('chain',.127,.82,.88,0,-.14,.172),('coinA',1.39,.59,.32,.022,.23,.18)]),
 'linkC':(.199,[('chain',.16,1.12,.88,0,-.18,.128),('coinB',.78,.74,.39,.01,.08,.161)]),
 'pullA':(.416,[('chain',.011,.75,.9,0,-.11,.34),('fork',0,.31,.52,.136,.17,.261)]),
 'pullB':(.481,[('coinA',.677,.66,.49,0,.1,.391),('chain',.109,.53,.79,.002,-.23,.359),('anvil',0,.42,.49,.088,.14,.275)]),
 'bond':(.697,[('chain',.161,.61,.81,0,-.11,.43),('last',0,.36,.83,.002,.21,.48),('thunder',3.65,.77,.53,.024,.05,.51)]),
 'squeal':(.276,[('lid',.86,.86,.54,0,.012,.19),('chain',.014,.77,.71,.003,.17,.173),('coinA',.224,.81,.39,.04,-.14,.176)]),
 'pin':(.619,[('anvil',0,.58,.52,.0,.12,.392),('rods',0,.29,.72,.013,-.16,.41),('thunder',.18,1,.39,.003,.11,.45)]),
 'needle':(.227,[('up',0,1.13,.46,0,.12,.142),('p30',2.4,1.14,.45,.011,-.11,.18),('coinA',.785,.89,.27,.083,.05,.11)]),
 'jaw':(.52,[('teeth',.031,.81,.76,0,-.13,.383),('p30',1.51,.85,.58,.002,.08,.423)]),
 'thread':(.606,[('p30',1.17,.76,.73,.01,.13,.53),('coinB',1.72,.76,.36,.12,-.17,.32)]),
}

# The same identifiable material is recalled by each person. Use only a
# discreet physical resonator underneath the recorded, foreground material.
people=[
 [('coinA',.37,.79,.86,0,-.15,.66),('anvil',0,.87,.42,.153,.2,.37)],
 [('p30',1.47,.84,.83,.023,-.24,.79),('m19',1.05,.81,.51,.061,.16,.74)],
 [('blade',0,.57,.53,.012,.31,.67),('lid',.6,.39,.79,.09,-.18,.69)],
 [('d27',3.15,.92,.79,.13,-.09,.94),('fork',0,.64,.53,.005,.16,.28)],
 [('g11',2.14,1.18,.96,.004,.18,.87),('rods',0,.47,.44,.231,-.17,.44)],
 [('teeth',0,.91,.91,0,-.15,.56),('down',0,1.03,.23,.315,.16,.25)],
 [('antler',0,.44,.81,0,.16,.26),('last',0,.34,.51,.034,-.14,.41)],
 [('bowl',0,.62,.66,.01,-.19,.79),('g37',2.81,.87,.52,.016,.18,1.02)],
 [('up',0,1.11,.42,.001,.1,.23),('rods',0,1.17,.83,.024,-.1,.42)],
 [('down',0,1.03,.47,0,.21,.14),('up',0,1.06,.66,.06,-.21,.13),('coinB',1.39,1.17,.44,.117,.17,.39)],
 [('p30',3.83,.77,.79,0,.17,.5),('m42',1.73,.79,.62,.06,-.11,.88)],
 [('coinB',.6,.54,.88,0,-.03,.63),('fork',0,.39,.52,.39,.1,.42)],
 [('teeth',.03,.56,.67,0,-.17,.41),('blade',0,.28,.76,.015,.11,.66)],
 [('l1',4.38,.93,.91,0,.03,1.21),('g11',2.72,.98,.11,.134,-.16,.96)],
]
for j,take in enumerate(people):extras['object'+str(j)]=(1.3,take)
assert list(extras)==job['names'][17:]
def rolling(take,n,i):
    # Overlap many grains of rotary metal and the natural low end at
    # unequal spacings. The join is an overlap, not a dip to silence.
    rng=np.random.default_rng(i*531)
    body=layer(n,*take[0])
    texture=layer(n,*take[1])+layer(n,*take[2])
    grain=np.zeros((n,2))
    t=0
    while t<n:
        size=min(n-t,int(rng.uniform(.032,.114)*sr))
        a=rng.integers(0,n-size-1)
        grain[t:t+size]+=np.hanning(size)[:,None]*texture[a:a+size]
        t+=max(1,size//3)
    roller=body+grain*(.62 if i==50 else 1.1)
    muted=np.stack([blur(c,9 if i==50 else 3) for c in roller.T],axis=1)
    x=muted+.09*grain
    overlap=round(.18*sr)
    ang=np.linspace(0,np.pi/2,overlap)[:,None]
    x[:overlap]=np.cos(ang)*x[-overlap:]+np.sin(ang)*x[:overlap]
    return x[:-overlap]

def blur(x,width):
    v=np.cumsum(np.pad(x,(width+1,width)))
    return (v[2*width+1:]-v[:-2*width-1])/(2*width+1)

metal={k for k,item in source.items() if 'github.com/' in item['page']}

def layer(n,name,start,speed,gain,offset,pan,duration):
    # Polyphase Kaiser-windowed sinc resampling. Retain the original two channels.
    path=root/'raw'/(name+'.wav')
    samples,_=sf.read(path,start=round(sr*start),frames=round(sr*(duration*speed+.02)))
    if samples.ndim==1:samples=np.stack((samples,samples),axis=1)
    result=subprocess.run(['ffmpeg','-nostdin','-v','error','-threads','1','-filter_threads','1','-f','f64le',
        '-ac','2','-ar',str(round(sr*speed)),'-i','pipe:0','-af','aresample=44100:filter_size=64:cutoff=0.965:kaiser_beta=10',
        '-f','f64le','pipe:1'],input=samples.astype('<f8').tobytes(),capture_output=True,check=True)
    y=np.frombuffer(result.stdout,dtype='<f8').reshape(-1,2).copy()
    i=round(offset*sr)
    y=y[:min(round(duration*sr),n-i)]
    assert len(y)>32,name
    y-=y.mean(axis=0)
    # Attenuate subsonic noise and spread the air around a centered body.
    y-=np.stack([blur(c,460) for c in y.T],axis=1)
    y/=np.sqrt(np.mean(y*y))+.00001
    w=np.arange(len(y))/sr
    env=np.minimum(1,w/(.00034 if name in metal else .005))*np.clip((len(y)/sr-w)/min(.14,duration*.16),0,1)
    out=np.zeros((n,2))
    out[i:i+len(y)]=gain*y*env[:,None]*np.sqrt([1-pan,1+pan])
    return out

def room(z,idx,wet):
    # Asymmetric, polarity-preserving reflections from steel, water and corridor.
    x=z.copy()
    for delta,gain in [(.016,.54),(.038,.43),(.061,.34),(.113,.31),(.143,.24),(.22,.15),(.298,.095)]:
        k=round(sr*(delta+.0017*(idx%4)))
        x[k:,0]+=wet*gain*(.56*z[:-k,1]+.44*z[:-k,0])
        k+=round(sr*(.005+(idx%3)*.0007))
        x[k:,1]+=wet*gain*(.53*z[:-k,0]+.47*z[:-k,1])
    return x

def render(i):
    if i<28:
        n=round(sr*3.35)
        t=np.arange(n)/sr
        take=takes[i]
        voice=sum(layer(n,*a) for a in take)
        env=np.interp(t*1000-.5,np.arange(3350),envelopes[i])
        # Preserve the actor's phonation. Side-chain to the same breath groups
        # as the jaw, allowing a low level of air through the closed teeth.
        rms=np.sqrt(blur(np.mean(voice*voice,axis=1),round(.018*sr))+.00001)
        vocal=voice/(.051+rms[:,None])**.834
        # A breath may continue between clacks of the teeth. Avoid chopping
        # those real inhalations and lip consonants into identical pulses.
        between=[.14,.27,.11,.24,.28,.11,.23,.29,.12,.19,.24,.27,.18,.31][i//2] if i%2 else .104
        air=between*np.clip((3.03-t)/.64,0,1)*np.clip((t-.17)/.16,0,1)
        y=room(vocal*((1-air)*env**.86+air)[:,None],i,.122)
        level=.22 if i%2 else .206
        x=.886*np.tanh(y*level/.886)
        # Alma's final vowel reaches its pressure plateau early. Move the
        # studio take onto the facial score without stretching the consonant.
        if i==26:
            shift=round(.04*sr)
            x=np.pad(x[:-shift],((shift,0),(0,0)))
        name='voice'+str(i)
    elif i<45:
        name=list(material)[i-28]
        dry=material[name]
        if name=="palms":dry=np.pad(dry,(0,round(.33*sr)))
        n=len(dry)
        take=objects[name]
        recorded=sum(layer(n,*a) for a in take)

        # Keep a much quieter low register from the acoustic model. Its
        # instantaneous pressure step is sample-aligned to the recorded transient.
        impact=i<35
        contour=.29 if name=='plate' else .39 if impact else .29 if name in ('glass','splice','drip') else .093
        z=recorded*(.139 if impact else .166)+dry[:,None]*contour
        if name=='splice':
            b=round(.052*sr)
            n1=round(.034*sr)
            for x0 in [b+n1,b+2*n1]:
                z[x0:x0+n1]=z[b:b+n1]*np.hanning(n1)[:,None]
        if name=='reverse':
            w=np.clip((np.arange(n)/sr-.115)/.29,0,1)[:,None]
            z=z*(1-w)+w*np.stack([blur(c,38) for c in z.T],axis=1)
        x=.886*np.tanh(room(z,i,.063 if impact else .09)*1.17)
    else:
        name=job['names'][i-28]
        length,take=extras[name]
        n=round(length*sr)
        if name in ('wheel','bearing'):
            z=rolling(take,n,i)
            n=len(z)
        else:
            z=room(sum(layer(n,*a) for a in take),i,.12)
        if i>=68:
            body=np.frombuffer(base64.b64decode(job['rooms'][i-68]),'<f4')
            z+=.31*body[:,None]
        x=.87*np.tanh(z*.218)
    if name not in ('wheel','bearing'):
        x*=np.minimum(1,np.arange(n)/9)[:,None]
        x*=np.minimum(1,np.arange(n)[::-1]/1470)[:,None]
    file=out/('%02d.flac'%i)
    assert np.isfinite(x).all() and np.max(np.abs(x))<.96
    sf.write(file,x,sr,format='FLAC',subtype='PCM_24')
    print(i,name,'%.3fs'%(len(x)/sr),'peak %.3f'%(np.max(np.abs(x))),
        'rms %.3f'%np.sqrt(np.mean(x*x)),file.stat().st_size,hashlib.sha256(file.read_bytes()).hexdigest(),flush=True)
    return dict(name=name,sources=[a[0]for a in take],sha256=hashlib.sha256(file.read_bytes()).hexdigest())

summary={str(i):render(i) for i in args.only or range(28+len(job["names"]))}
if args.only and (root/'manifest.json').exists():
    current=json.loads((root/'manifest.json').read_text())
    current.update(summary)
    (root/'manifest.json').write_text(json.dumps(current,indent=2))
if not args.only:
    (root/'manifest.json').write_text(json.dumps(summary,indent=2))
    assert len(summary)==82
    assert set(source)==set(k for item in summary.values() for k in item['sources']),set(source)-set(k for item in summary.values() for k in item['sources'])
