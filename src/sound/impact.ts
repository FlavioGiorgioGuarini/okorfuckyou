import type {EventFrame,Kind} from '../events'

export type Collision=Exclude<Kind,'calm'>
export const thirdTracks={palms:16,double:17,reverse:18} as const
export const resonanceRate=24000
export const materials=[
  'glass','draw','splice','breath','blind','drip','washer','steam','dive','suck',
  'bite','eye','fall','plate','palms','double','reverse',
] as const
export type Material=typeof materials[number]
type Stroke=[at:number,duration:number,hz:number,end:number,strength:number,attack?:number,falloff?:number]
const {sin,PI,exp,min,tanh}=Math
const tau=2*PI

// 00–27 are the actor performances. The remaining cues are finished mixes
// of physical transients, studio recordings, and the same room reflections.
export const mixesOnDisc=['bite','eye','fall','plate','palms','double','reverse','draw',
  'breath','blind','steam','dive','suck','splice','glass','washer','drip'] as const
export const hardware=['crack','airA','airB','airC','airD','wheel','bearing','jointA','jointB','jointC',
  'slip','brake','linkA','linkB','linkC','pullA','pullB','bond','squeal','pin','needle','jaw','thread'] as const
export const recordings=[...mixesOnDisc,...hardware,...Array.from({length:14},(_,i)=>'object'+i)]
export const recordId=(name:string)=>28+recordings.indexOf(name)

/** Time-domain score for one piece of material. Only positive-time reflections
 * are mixed, so the first sample is the same origin as the physical contact. */
export function materialPcm(name:Material,SR=resonanceRate){
  const length:Record<Material,number>={
    glass:.68,draw:1.52,splice:.46,breath:.61,blind:.53,drip:.35,washer:.81,
    steam:.94,dive:.97,suck:.82,bite:.96,eye:1.21,fall:1.11,plate:1.37,palms:1.46,double:1.73,reverse:1.62,
  }
  const pcm=new Float32Array(Math.round(length[name]*SR))
  let seed=7834+materials.indexOf(name)*7399
  const tone=(...args:Stroke)=>{
    const [at,duration,hz,end,level,rise=.0007,decay=6]=args
    const from=Math.round(at*SR),n=Math.min(pcm.length-from,Math.round(duration*SR))
    const step=tau*hz/SR,bend=tau*(end-hz)/(SR*n),damp=exp(-decay/n)
    let phase=0,amp=level
    for(let i=0;i<n;i++) {
      phase+=step+i*bend
      pcm[from+i]+=amp*sin(phase)*min(1,i/(rise*SR),(n-1-i)/80)
      amp*=damp
    }
  }
  // Two integrators form a narrow or broad friction band. Change bandwidth,
  // attack and pressure separately for wet tissue, moving iron and exhalation.
  const rasp=(...args:Stroke)=>{
    const [at,duration,lo,hi,level,rise=.0005,decay=5]=args
    const from=Math.round(at*SR),n=min(pcm.length-from,Math.round(duration*SR))
    const a=1-exp(-tau*lo/SR),b=1-exp(-tau*hi/SR),damp=exp(-decay/n)
    let low=0,high=0,amp=level
    for(let i=0;i<n;i++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const noise=seed/2147483648-1
      high+=b*(noise-high)
      low+=a*(noise-low)
      pcm[from+i]+=amp*(high-low)*min(1,i/(rise*SR),(n-1-i)/90)
      amp*=damp
    }
  }
  const pane=(at:number,force:number)=>{
    tone(at,.22,218,191,.58*force)
    tone(at,.36,485,483,.56*force)
    tone(at,.47,1163,1165,.37*force)
    tone(at,.6,2135,2141,.12*force)
    rasp(at,.06,1100,9500,1.3*force)
  }
  switch(name){
    case 'glass':
      pane(0,1)
      break
    case 'draw': // Pressure without a release. The silence is the missing third beat.
      rasp(0,1.28,150,2140,1.5,.58,1.7)
      tone(.18,.83,96,132,.34,.47,1.22)
      tone(.3,.72,701,792,.16,.29,1.1)
      rasp(.92,.56,160,844,1.9,.13,2.1)
      break
    case 'splice': // Stretch the attack, drop out in narrow slices, then rejoin.
      tone(0,.15,860,127,.51,.069,1.3)
      rasp(.032,.19,430,4800,.86,.036,2)
      for(let j=0;j<4;j++)tone(.086+.028*j,.017,470+j*108,311+j*53,.41,.002,2.1)
      rasp(.182,.14,560,7600,.89)
      tone(.185,.24,521,511,.42,.004,4)
      break
    case 'breath':
      rasp(0,.52,192,1031,2.6,.32,1.8)
      tone(.03,.34,138,63,.32,.16,1.9)
      rasp(.261,.21,159,3300,.92,.05,2.3)
      break
    case 'blind':
      rasp(0,.51,1140,6350,.81,.065,3.8)
      for(let i=0;i<6;i++)tone(.034+i*.043,.16,510+i*22,623+i*11,.38,.008,3.8)
      break
    case 'drip':
      tone(0,.089,277,899,.63)
      tone(.007,.063,844,1234,.39)
      rasp(.018,.19,200,3480,.49)
      break
    case 'washer':
      for(let i=0;i<5;i++){
        tone(.13*i+.008*i*i,.26,2039-i*149,1631-i*68,.35,.004)
        tone(.13*i+.008*i*i,.34,549+i*27,553+i*34,.5,.006)
      }
      break
    case 'steam':
      rasp(0,.92,173,1040,1.24,.45,1.25)
      tone(.23,.48,278,308,.094,.36,.95)
      break
    case 'dive':
      tone(0,.94,112,42,.61,.62,1)
      rasp(0,.82,35,460,2.2,.51,1.3)
      for(let i=0;i<4;i++)tone(.07+.14*i,.31,177-i*21,210+i*7,.23,.016)
      break
    case 'suck':
      tone(0,.78,83,238,.46,.54,.75)
      tone(.1,.68,1511,634,.23,.58,.81)
      rasp(.07,.75,210,2700,1.1,.61,.75)
      break
    case 'bite':
      // Dry enamel, then the upper constraint bites into its eye at +35 ms.
      rasp(0,.049,902,10100,2.8)
      tone(0,.106,1778,1440,.75)
      tone(.006,.126,2921,2812,.58)
      tone(.012,.273,166,63,.93)
      for(const f of [389,904,1851,3407])tone(.035,.57,f,f-.77,.42)
      rasp(.035,.143,37,3900,1.9)
      tone(.042,.65,89,43,.81)
      rasp(.153,.25,210,1420,1.64,.01)
      tone(.51,.21,3170,3110,.22)
      tone(.623,.141,2611,2658,.134)
      break
    case 'eye':
      // Bent bar and a close moist breath to the left.
      tone(0,.28,290,98,1.16)
      rasp(0,.082,160,4760,1.71)
      tone(0,.177,1216,743,.87)
      tone(.105,.74,432,778,.69,.006)
      tone(.091,.54,1424,1837,.21,.012)
      rasp(.06,.68,113,1024,2.3,.103,2.65)
      rasp(.352,.73,461,1900,1.14,.095,3.9)
      tone(.27,.64,94,53,.28,.05)
      break
    case 'fall':
      // Crosspiece, second ring, delayed shower of rust.
      tone(0,.47,105,66,1.63)
      tone(0,.61,186,164,.74)
      tone(0,.41,377,296,.52)
      rasp(0,.35,29,2351,2.58)
      tone(.117,.38,1763,1744,.62)
      tone(.123,.62,851,849,.47)
      for(let i=0;i<24;i++)rasp(.19+.027*i+.02*sin(i*7),.051,710,8800,.77-i*.022)
      break
    case 'plate':
      tone(0,.177,3028,2108,.6)
      tone(.001,.49,1095,841,.61)
      rasp(0,.078,2170,9820,1.94)
      tone(.011,.78,205,98,1.12)
      tone(.019,.81,68,31,1.22)
      rasp(.028,.44,37,2200,1.7)
      for(const f of [292,601,956])tone(.115,1.17,f,f*.85,.35,.038)
      rasp(.3,.8,111,990,1.32,.08,4.2)
      break
    case 'palms':
      pane(0,1.17)
      pane(.018,.61)
      tone(0,.68,118,92,.88)
      rasp(0,.29,61,3435,2.34)
      tone(.056,.9,339,324,.38,.014)
      rasp(.119,1.13,116,1406,1.18,.19,2.6)
      tone(.36,.87,804,412,.14,.123,3.1)
      break
    case 'double':
      // Inward slap from below the water line, bubbles follow in reverse order.
      rasp(0,.146,110,2990,2.45)
      tone(0,.312,149,43,1.31)
      tone(.031,.28,524,148,.65)
      tone(.04,1.32,54,30,.63,.03,4.7)
      rasp(.04,1.26,41,812,3.31,.102,2.62)
      for(let i=0;i<10;i++){
        const at=.093+.073*i+i*i*.005
        tone(at,.142,418-i*31,1190-i*77,.42-i*.02)
        rasp(at,.12,119,3300,.65)
      }
      break
    case 'reverse':
      // The room collapses into bone conduction, without a long exterior echo.
      tone(0,.071,3765,2780,.73)
      tone(0,.155,1044,686,.85)
      rasp(0,.132,558,9400,2)
      tone(.005,.51,148,69,1.31)
      tone(.02,1.42,82,52,.73,.011,4.12)
      tone(.03,1.22,167,108,.39,.015,4.2)
      rasp(.013,1.42,55,390,2.51,.059,3.1)
      tone(.128,1.37,396,212,.23,.084,3.6)
      break
  }
  const delay=name==='reverse' ? .016 : name==='double' ? .142 : .076
  const reflection=Math.round(SR*delay),back=Math.round(SR*(delay*1.71))
  for(let i=0;i<pcm.length;i++){
    const wall=i>=reflection ? .24*pcm[i-reflection] : 0
    const water=i>=back ? .135*pcm[i-back] : 0
    pcm[i]=.87*tanh((pcm[i]+wall-water)*1.25)*min(1,i/7,(pcm.length-1-i)/720)
  }
  return pcm
}

export type Emission=Readonly<{at:number,name:Material,gain:number,pan:number,tag:string,rate:number}>
export type Mix={freq:number,depth:number,bed:number,pan:number}
export const mixes:Record<Collision,Mix>={
  bite:{freq:124,depth:5,bed:.72,pan:0},
  eye:{freq:1820,depth:8,bed:.91,pan:-.83},
  fall:{freq:376,depth:8,bed:.66,pan:.08},
  empty:{freq:2760,depth:9,bed:.33,pan:.08},
  plate:{freq:865,depth:4,bed:.38,pan:0},
  palms:{freq:481,depth:7,bed:.68,pan:0},
  double:{freq:3410,depth:11,bed:.8,pan:0},
  reverse:{freq:2510,depth:7,bed:.48,pan:0}
}
export const prelude:readonly Emission[]=[
  {at:.15,name:'steam',gain:.13,pan:.37,tag:'condensation',rate:.96},
  {at:1.24,name:'glass',gain:.31,pan:-.38,tag:'knock:1',rate:1},
  {at:2.45,name:'glass',gain:.35,pan:.35,tag:'knock:2',rate:.96},
  {at:3.34,name:'washer',gain:.103,pan:.54,tag:'iron',rate:.73},
  {at:5.35,name:'draw',gain:.181,pan:.17,tag:'expectation',rate:1.06}
]

export function scoreImpact(f:EventFrame):Emission[]{
  if(f.kind==='calm')return []
  const a=f.impact
  const cues:Emission[]=[]
  function cue(at:number,name:Material,gain:number,pan:number,tag:string,rate=1){
    cues.push({name,at,gain,tag,pan,rate})
  }
  if(f.final){
    const rate=f.kind==='double'?.73:f.kind==='reverse'?1.31:1
    cue(a-1.72,'glass',.29,-.38,'knock:1',rate)
    cue(a-.98,'glass',.32,.35,'knock:2',rate*.96)
  }
  switch(f.kind){
    case 'bite':cue(a-.56,'breath',.29,f.direction*.16,'swallow',.97+f.seed*.06);break
    case 'eye':cue(.05,'blind',.23,.87,'misdirection',.92+f.seed*.16);break
    case 'fall':cue(.018,'drip',.32,.21,'above',1+f.seed*.12);break
    case 'empty':cue(a-.82,'suck',.18,-.43,'retreat',.77);cue(a+.12,'steam',.093,.13,'condensation',.71);break
    case 'plate':cue(.037,'washer',.19,.81,'loose',.78+f.seed*.15);break
    case 'palms':cue(a-.91,'steam',.22,.11,'fog');break
    case 'double':cue(a-.96,'dive',.39,-.27,'below');break
    case 'reverse':cue(a-.81,'suck',.25,0,'inward');break
  }
  cue(a,f.kind==='empty'?'glass':f.kind,f.reduced?.17:f.kind==='empty'?.47:.69,mixes[f.kind].pan,'impact:'+f.kind,f.kind==='empty'?.58:f.kind==='double'&&f.almaAlive===false?.86:1)
  return cues
}
