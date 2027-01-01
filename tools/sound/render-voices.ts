/**
 * Generate the monster's voice entirely from a synthetic glottis and moving
 * formants. Render at 48 kHz, play the same samples at 32 kHz for a physical
 * pitch drop of 7.02 semitones, including formants, fry and breath noise.
 * Curves are evaluated in the final 32 kHz time domain shared with the face.
 */
import { spawnSync } from 'node:child_process'
import { performances, pressure, type Performance } from '../../src/reactions.ts'
import { people } from '../../src/story.ts'

const native = 48000, rate = 32000, n = Math.round(3.35*rate), tau = Math.PI*2
const vowels = [
  [340,880,2250,3420,4370], [492,990,2440,3560,4550],
  [765,1250,2510,3720,4590], [875,1580,2680,3660,4630], [513,2050,2800,3470,4420],
]
const smooth = (x:number) => {
  const v=Math.max(0,Math.min(1,x))
  return v*v*(3-2*v)
}
function random(seed:number) {
  return () => {
    seed^=seed<<13
    seed^=seed>>>17
    seed^=seed<<5
    return (seed>>>0)/2147483648-1
  }
}
function tract(p:Performance, dead:boolean, key:number, second=false) {
  const noise = random(2150091 + key*973829 + Number(second)*1087)
  const dry = new Float32Array(n)
  const prev = new Float64Array(5), prev2=prev.slice(), pole=prev.slice(), r2=prev.slice(), scale=prev.slice()
  const bandwidth = [91,114,143,224,340], weight = [1.32,.98,.69,.34,.21]
  let phase=0, turn=0, pitchNoise=0, ampNoise=0, lastFlow=0, fast=0, slow=0, hpf=0, sway=0, last=0
  let k=0
  for(let i=0;i<n;i++) {
    const t=i/rate
    if(k+1<p.syllables.length && t>p.syllables[k][0]+p.syllables[k][1]) k++
    const s=p.syllables[k]
    const age=t-s[0], x=Math.max(0,Math.min(1,age/s[1]))
    const power=pressure(s,t,dead)
    const inhale=(t<s[0] ? Math.exp(age*18) : Math.exp(-age*45)) *.32
    const gasp=dead ? Math.exp(-Math.abs(age-.022)*31) : Math.exp(-Math.abs(age-.054)*14)
    const air=inhale+.55*gasp
    const contour = dead ? 4.2*Math.exp(-((x-.22)**2)/.042)-6.8*x
      : 6.1*Math.sin(Math.PI*x+.1)-7.2*x*x + .84*Math.sin(3*Math.PI*x)
    sway+=.00083*(noise()-sway)
    const tremor = Math.sin(tau*t*p.flutter+2.7*Math.sin(t*5.7))
    const bend = s[3]+contour+.79*tremor+13*sway + 1.16*Math.sin(5.3*t+p.lateral)
    const hz = p.hz*1.5*Math.pow(2,bend/12)*(second ? .817:1)*(1+pitchNoise)
    phase+=hz/native
    if(phase>=1) {
      phase--
      turn++
      pitchNoise=noise()*(.031+.066*p.rough)
      ampNoise=noise()*.22
    }
    // Unequal opening and closure phases with irregular period doubling.
    const open=.44+.045*tremor+.06*power
    const flow=smooth(phase/open)*(1-smooth((phase-open)/(.078+.09*(1-p.rough))))
    const body = (flow-lastFlow)*native/(hz*10)
    lastFlow=flow
    const fry = 1 + (turn%2 ? 1 : -1)*(.09+p.rough*.24)*(1-.32*power) + ampNoise
    const raw=noise()
    fast+=.64*(raw-fast)
    slow+=.12*(raw-slow)
    const turbulence=(fast-slow) * (air*1.03+power*(.076+.24*p.rough+.22*flow))
    const excitation=(body*fry*power+turbulence)*(1+.12*tremor*power)
    if(i%24===0){
      const shape=vowels[s[4]], start=vowels[dead?2:1], join=.35+.65*smooth((x+.025)/.17)-.16*smooth((x-.83)/.17)
      for(let j=0;j<5;j++) {
        const f=(start[j]+(shape[j]-start[j])*join)*(second ? .92:1)*
          (1+.024*p.lateral+(.033-.004*j)*tremor+(.09-.015*j)*Math.sin(Math.PI*x))
        const damp=Math.exp(-Math.PI*bandwidth[j]*(1.35-.41*power)/native)
        const angle=tau*f/native
        pole[j]=2*damp*Math.cos(angle)
        r2[j]=damp*damp
        scale[j]=(1-r2[j])*Math.sin(angle)*weight[j]
      }
    }
    let y=0
    for(let j=0;j<5;j++) {
      const mode=excitation*scale[j] + pole[j]*prev[j]-r2[j]*prev2[j]
      prev2[j]=prev[j]
      prev[j]=mode
      y += mode
    }
    const chest=.026*Math.sin(tau*phase)*power+.022*p.rough*Math.sin(Math.PI*(phase+turn))*power
    const mixed=Math.tanh((y+chest+turbulence*.051)*3.2)
    hpf+=.0069*(mixed-hpf)
    last+=.72*(mixed-hpf-last)
    dry[i]=last*smooth(t/.032)*smooth((3.1-t)/.16)
  }
  return dry
}

function tissue(dry:Float32Array,p:Performance,key:number) {
  // Close mechanical detail on the same breathing groups, inside the room.
  const noise=random(834756+key), dead=Boolean(key%2)
  for(const [j,s] of p.syllables.entries()) {
    const at=Math.round((s[0]-.021)*rate)
    const hz=79+key*1.41+12*j, pull=462+key*10
    let low=0
    for(let i=0;i<Math.round(rate*.22);i++) {
      const t=i/rate
      const x=noise()
      low+=.35*(x-low)
      const joint=(Math.sin(tau*hz*t)+.64*low)*Math.exp(-t*51)
      const thread=Math.sin(tau*(pull*t+520*t*t))*Math.exp(-t*18)
      const tissue=low*Math.pow(Math.sin(74*t),4)*Math.exp(-t*15)
      dry[at+i]+=smooth(t/.003)*(.045*joint+.052*tissue+(dead ? .007:.016)*thread)
    }
  }
}

function spatialize(dry:Float32Array, key:number, pair:boolean) {
  const output = new Float32Array(n*2)
  // Feedback delay network with orthogonal mixing and high-frequency damping.
  const taps=[.0343,.0427,.0547,.0633,.0671,.0753,.0877,.0973]
    .map(t=>new Float32Array(Math.round(t*rate)+(key%4)*17))
  const damp=new Float64Array(taps.length)
  const side=performances[key].lateral
  const wet=pair ? .53 : .42
  let energy=0
  for(let i=0;i<n;i++) {
    let common=0
    for(let j=0;j<8;j++){
      const buf=taps[j]
      damp[j]+=.46*(buf[i%buf.length]-damp[j])
      common+=damp[j]*.25
    }
    for(let j=0;j<8;j++){
      const buf=taps[j]
      buf[i%buf.length]=dry[i]*.39+(damp[j]-common)*(.655-.013*j)
    }
    const left=damp[0]+damp[3]-damp[5]+damp[6]
    const right=damp[1]-damp[2]+damp[4]+damp[7]
    const fade=smooth((n-1-i)/(.151*rate))
    output[2*i]=(dry[i]*(1-side*.048)+wet*left+.097*(dry[i-557]??0))*fade
    output[2*i+1]=(dry[i]*(1+side*.048)+wet*right+.092*(dry[i-743]??0))*fade
    energy+=output[2*i]**2+output[2*i+1]**2
  }
  const gain=.157/Math.sqrt(energy/output.length)
  let peak=0
  for(let i=0;i<output.length;i++) {
    output[i]=.69*Math.tanh(gain*output[i]/.69)
    peak=Math.max(peak,Math.abs(output[i]))
  }
  if(!Number.isFinite(peak)||peak<.30) throw Error('Voce vuota o non finita')
  return output
}

for(const [key,p] of performances.entries()) {
  if(process.argv.length>2 && !process.argv.slice(2).includes(String(key))) continue
  const pair=people[key>>1].pair, dead=Boolean(key%2)
  const dry=tract(p,dead,key)
  if(pair) {
    // A second independent larynx, lower, arriving just behind the principal.
    const lower=tract(p,dead,key,true)
    const delay=Math.round((dead ? .018:.023)*rate)
    for(let i=delay;i<n;i++) dry[i]+=lower[i-delay]*(dead ? .52:.43)
  }
  tissue(dry,p,key)
  const out=spatialize(dry,key,pair)
  const dest='public/sound/v2/'+String(key).padStart(2,'0')+'.flac'
  const result=spawnSync('ffmpeg',['-v','error','-y','-f','f32le','-ac','2','-ar',String(rate),'-i','pipe:0',
    '-map_metadata','-1','-fflags','+bitexact','-flags:a','+bitexact','-c:a','flac','-sample_fmt','s16',dest],
    {input:out})
  if(result.status!==0) throw Error(String(result.stderr))
  console.log(dest,p.title)
}
