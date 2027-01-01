// Four short chains running taut against steel anchors. All samples are synthesized
// locally, including the early reflections. No pitched sample, loop or codec.
export const chainRate=32000
const frames=Math.round(chainRate*1.14)
type Mode = [hz:number, decaySeconds:number, level:number]
const anchor: Mode[] = [
  [59,.049,.85],[103,.061,.9],[162,.055,.69],[241,.077,.48],
  [402,.047,.31],[757,.04,.19],[1287,.03,.13],[2629,.017,.18],
]
const iron: Mode[] = [
  [311,.025,.34],[531,.041,.32],[912,.044,.23],[1321,.053,.29],
  [1793,.042,.28],[2889,.033,.24],[4811,.027,.29],[7117,.019,.19],
]

/** Inharmonic bending modes of a thick link. Each mode is a damped two-pole impulse. */
function body(modes:Mode[],size:number,loss:number) {
  const pcm=new Float32Array(chainRate*.5)
  for(const [hz,decay,gain] of modes) {
    const theta=2*Math.PI*hz*size/chainRate
    const radius=Math.exp(-loss/(chainRate*decay))
    const a=2*radius*Math.cos(theta),b=radius*radius
    let x=0,y=-gain*Math.sin(theta)/radius
    for(let i=0;i<pcm.length;i++) {
      const current=x*a-y*b
      pcm[i]+=current
      y=x
      x=current
    }
  }
  return pcm
}

export function restraintImpact() {
  const left=new Float32Array(frames),right=new Float32Array(frames)
  const bodies=[body(anchor,1,.86),body(iron,.86,1),body(iron,1.14,1.27),body(iron,.98,.85)]
  let seed=14771
  // The anchors take the load first. The smaller links strike from opposite
  // sides and progressively lose energy as the residual slack travels back.
  const strikes=[
    [0,0,1,-.12],[3,1,.77,.56],[8,2,.47,-.58],[17,3,.54,.26],[22,1,.35,-.54],
    [36,2,.45,.45],[49,3,.44,-.74],[65,1,.72,-.41],[76,2,.55,.63],[96,1,.31,.56],
    [127,3,.43,-.55],[138,2,.28,.41],[153,1,.21,.66],[212,3,.24,-.43],
    [251,2,.19,-.61],[277,1,.16,.51],[364,3,.13,.56],[437,1,.071,-.62],
  ]
  for(const [ms,id,level,pan] of strikes) {
    const at=Math.round(chainRate*ms/1000), target=bodies[id]
    const l=level*Math.sqrt(1-pan),r=level*Math.sqrt(1+pan)
    let low=0,rough=1
    for(let j=0;j<target.length;j++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const noise=seed/2147483648-1
      low+=.35*(noise-low)
      const scrape=(noise*.87+low*.54)*rough
      rough*=id ? .997 : .999
      const sample=(target[j]+scrape)*Math.min(1,j/6)
      left[at+j]+=l*sample
      right[at+j]+=r*sample
    }
  }
  let lp=0,rp=0
  for(let i=0;i<frames;i++) {
    // Unequal wall returns. Low-pass the feedback to leave a dark, short tail.
    if(i>=1801) {
      lp+=.38*(left[i-1801]+.53*(right[i-2689]??0)-lp)
      rp+=.38*((right[i-2017]??0)+.48*(left[i-2441]??0)-rp)
    }
    const fade=Math.min(1,(frames-1-i)/1200)
    left[i]=.79*Math.tanh((left[i]+.37*lp)*.71)*fade
    right[i]=.79*Math.tanh((right[i]+.37*rp)*.71)*fade
  }
  return [left,right] as const
}
