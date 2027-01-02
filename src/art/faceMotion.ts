import type { WorldState } from '../world'
import { clamp, smooth } from './ink'
import { people } from '../story'
import { expression,stitch } from './verdict'
import { attackAt } from './attack'
import { performance } from './faceScore'
import { reactionTiming } from '../reactions'
import { loadPath } from './faceStress'

const {abs,sin,cos,max,PI}=Math

const pulse=(t:number,a:number,d:number,r=.3)=>{
  const x=(t-a)/d
  return smooth(x/r)*smooth((1-x)/(1-r))
}
const breathe=[
  // resting, shallow restraint, interrupted inhale, sobs, forced exhale, apnoea
  (p:number)=>.5-.5*cos(p),
  (p:number)=>.32-.28*cos(p*1.78+.23*sin(p)),
  (p:number)=>.46+.33*sin(p)+.16*sin(p*3.1)*max(0,sin(p)),
  (p:number)=>.27+.66*abs(sin(1.43*p))**3*(.72+.28*cos(.69*p)),
  (p:number)=>.17+.77*(.5+.5*cos(.75*p))**3,
  (p:number)=>.079+.73*max(0,sin(p*.78))**6,
]

// Attack, release and optional secondary closure, in seconds.
const lidScore=[
  [.08,.146,0,.98],[.056,.087,.234,.94],[.143,.317,0,.86],[.04,.137,0,.47],
  [.092,.101,.161,.72],[.187,.301,0,.99],[.06,.095,0,.92],[.115,.232,.375,.63],
]
const blinkStarts=[1.93,6.1,8.48,13.07,15.46,21.97,24.22,28.08]
function blink(t:number,side:number) {
  const phase=t%31.7
  let value=0
  for(let i=0;i<blinkStarts.length;i++){
    const [attack,release,repeat,depth]=lidScore[i]
    const age=phase-blinkStarts[i]-side*(i%3===0?.025:.009)
    if(age<0||age>.99)continue
    value=max(value,depth*pulse(age,0,attack+release,attack/(attack+release)))
    if(repeat)value=max(value,depth*.84*pulse(age,repeat,.178))
  }
  return value
}

// Twenty short independent actions, not a random displacement per rendered frame.
export const microExpressions=[
  ['AU01_InnerBrow_L',.95,.49,.21],['AU02_OuterBrow_R',2.4,.78,.28],
  ['AU38_Flare_L',4.68,.37,.31],['AU14_Dimple_R',5.36,.71,.24],
  ['AU10_UpperLip_L',7.29,.29,.12],['AU07_Squint_L',8.88,.53,.27],
  ['AU09_NoseWrinkle_R',9.77,.56,.25],['AU18_Pucker_L',11.52,.38,.1],
  ['AU06_CheekLift_R',12.46,.32,.22],['AU17_Chin',13.79,.81,.24],
  ['AU04_BrowLower_L',16.12,.65,.31],['AU15_Frown_R',17.19,.67,.12],
  ['AU39_Compress_R',18.26,.48,.21],['AU16_LowerLip_L',19.06,.28,.18],
  ['AU23_Tighten_R',21.46,.49,.26],['AU11_Nasolabial_L',22.38,.54,.23],
  ['AU20_Stretch_L',24.91,.44,.12],['Masseter',25.8,.72,.24],
  ['AU28_Suck_R',27.3,.91,.24],['AU12_Smile_R',30.1,.69,.11],
] as const

/** Six persistent anatomical stages. The full rupture is reserved for 15 deaths. */
export function woundStage(deaths:number) {
  return deaths===0 ? 0 : deaths<=2 ? 1 : deaths<=5 ? 2 : deaths<=9 ? 3 : deaths<=14 ? 4 : 5
}

export function facePose(s:WorldState) {
  const attack=s.strike??attackAt(s)
  const r=s.reaction
  const result=s.phase==='result'
  const cutscene=s.phase==='intro'
  const ending=s.phase==='ending'
  const end=ending?s.progress:s.phase==='replay'?1:0
  const intro=cutscene?s.introId??0:-1
  const t=s.time,v=s.variation??0
  const elapsed=r?.seconds??s.shotAge??(result?s.progress*3.5:0)
  const act=performance(s,elapsed)
  const verdictDead=r?.dead??s.torn.includes(s.deaths+s.saves-1)
  const w=expression(s)
  const calm=s.reduced?.12:1
  const cutAt=result?reactionTiming(s.stage,verdictDead):0
  const cutAge=elapsed-cutAt
  const ruptured=result&&verdictDead&&cutAge<0 ? w.cuts&~(1<<stitch[s.stage]) : w.cuts
  const tissue=loadPath(s,ruptured,cutAge,verdictDead)
  const newImpact=result ? 1-smooth((elapsed-.04)/(.37+.54*cutAt)) : 0
  const reveal=result ? smooth((elapsed-.039)/.395):1
  let side=0,streak=0
  for(let i=s.deaths+s.saves-1;i>=0;i--){
    const dead=s.torn.includes(i)
    if(i===s.deaths+s.saves-streak-1 && dead===verdictDead)streak++
    side+=(dead?1:-1)*sin(i*18.31+.359)*.049
  }
  const memory=clamp(side+.037*sin(v*PI*2),-.19,.19)
  const swing=calm*(r?.tremor??0)
  const crueltyTotal=people.reduce((n,person)=>n+person.cruelty,0)
  const weight=.31/15+.69*people[s.stage].cruelty/crueltyTotal
  const evil=clamp(w.evil-(result&&verdictDead?weight*newImpact:0))
  const grief=clamp(w.grief-(result&&!verdictDead?newImpact/15:0))
  const level=woundStage(s.deaths)
  const joy=s.deaths/15
  const film=cutscene?clamp((s.shotAge??s.progress*14)/14):0
  const prologue=['entry','menu','calibration'].includes(s.phase)
  const prior=s.lastWin
  const echoTime=(film*15)%1
  const echo=(intro===8||intro===13)?pulse(echoTime,.027,.79,.27):0
  const echoDead=!!((s.previousMask??0)&(1<<Math.min(14,Math.floor(film*15))))
  const surgery=cutscene?1-smooth(s.progress):0
  const arrest=(intro===1?smooth(film/.18)*(1-smooth((film-.66)/.22))
    :intro===5?1-smooth((film-.57)/.12)
    :intro===12?1-smooth((film-.74)/.16):0)
  const freeze=clamp(act.hold+arrest+(result&&r?.pair?1-smooth(elapsed/.17):0))
  // Stillness changes the cadence of the involuntary corrections only.
  // Never interrupt the scored prologues, a verdict or a deliberate movement.
  const pause=(t+.41*s.stage+v)%23.71
  const idle=s.phase==='play'
  const quiet=idle?max(smooth((pause-3.1)/.65)*(1-smooth((pause-5.01)/.38)),
    smooth((pause-15.67)/.42)*(1-smooth((pause-18.42)/.73))):0
  const micro=(1-freeze)*(1-quiet)*calm
  const rhythm=(s.stage*.7+streak+v)*.37
  const breathId=intro===11?2:intro===5?5:prologue?0:r?.dead?4:r?3:
    grief>.6?3:joy>.66?4:streak>=3?2:joy>.23?1:0
  const breath=act.inhale*clamp(.05+.76*breathe[breathId](t*1.65+rhythm)*micro+.46*(r?.breath??0))
  const twitch=(intro===11?sin(film*89)*sin(film*31)*.39:0)*micro
  const split=intro===6?sin(PI*film)*.67:intro===3&&prior==='Neutral'?.45*(1-smooth(film/.71)):ending&&s.deaths>0&&s.deaths<15
    ? (.49+.12*sin(end*8*PI))*sin(end*PI*3+.69+memory*6):0
  const lean=intro===10?pulse(film,.06,.65,.27):0
  const invitation=intro===9?smooth(film/.54)*(1-smooth((film-.58)/.27)):0
  const haunted=intro===3?1-smooth((film-.19)/.5):0
  const eruption=smooth((end-.016)/.288)*Number(s.deaths===15)
  const release=smooth((end-.375)/.344)*Number(s.deaths===0)
  const scar=intro===4?sin(PI*film)**2:intro===13?sin(PI*film)**2*.81:0
  const priorGrief=haunted*Number(prior==='Pacifist')
  const priorSmile=haunted*Number(prior==='Genocide')
  const grimace=clamp((r?.grief??0)+grief*.58+.5*priorGrief+.27*release)
  const warp=clamp((r?.warp??0)*.59+.24*scar+.34*intrusion(s)+max(0,(joy-.56)*1.6)+.37*eruption)
  // The nociceptive wince precedes release. Delay only the new contribution.
  const delight=result&&verdictDead?smooth((cutAge-.056)/.267):1
  const smile=act.smile*clamp(.84*evil+(1-.6*evil)*.48*delight*(r?.smile??0)+.73*priorSmile+.32*invitation
    +(prologue?.018:cutscene?(intro===2?.053:.13)*surgery:0)+(intro===2?.184*pulse(film,.01,.248):0)
    +.17*echo*Number(echoDead))
  const frown=act.frown*clamp(.9*grief+(1-.56*grief)*.58*(r?.grief??0)+.58*priorGrief+.14*release+.23*echo*Number(!echoDead))
  const strain=clamp(.4*evil+.29*grimace+.33*(r?.strain??0)+.19*warp)
  const crying=clamp(.76*act.tear+.73*(r?.tear??0)*smooth((elapsed-.46)/.34)+.08*grief+.88*release)
  const quiver=calm*(.021*sin(t*34)*grief+.04*swing+.027*sin(t*39)*release)
  // Keep the resting expression through the permission sheet and let the
  // muscles release progressively as the needle approaches.
  const lobby=prologue?1:cutscene?1-smooth(film*14/.64):0
  const inspect=lobby*calm*(.5+.5*sin(t*.92+.28*sin(.66*t)))**3
  const defaultOpen=lobby*(.135+.033*breath+.44*attack.bite+.043*inspect)
    +(1-lobby)*(cutscene?.22*surgery:0)
  const gasp=intro===7?.65*pulse(film,.04,.74,.5):intro===13?.52*pulse(film,.46,.39):0
  const jaw=clamp((.021*breath+defaultOpen+.515*evil+.092*joy+.057*s.bass*micro
    +gasp+quiver+.106*echo+.16*priorSmile+.32*eruption+(.65-.24*joy)*(r?.jaw??0))*(1-.98*act.lock)+act.jaw)*(1-.973*act.chew)
  const headPause=1-freeze
  const tremor=calm*(swing+.19*twitch+.51*warp*sin(t*21.31)*Number(!!r?.pair))
  const drop=smooth((elapsed-.11)/.34)*(r?.pitch??0)
  const pitch=act.pitch+.137-.037*inspect+.012*cos(t*1.67)*micro-.205*release+.164*drop+.049*tremor+.092*lean-.098*attack.bite+.043*attack.rattle
  const yaw=act.yaw-.042+.056*inspect+.028*sin(t*.71)*micro+.163*(r?.yaw??0)*headPause+.027*tremor+.018*side+.069*attack.drive
  const roll=act.roll-.081+.023*inspect+.018*sin(t*.97)*micro+.158*(r?.roll??0)+.077*twitch+.019*tremor+.063*attack.drive
    +(s.deaths>0&&s.deaths<15?.227*smooth(end):0)
  // Eye leads head. Never feed an interpolated target back to the decision engine.
  const glance=(t+v*1.23)%14.79
  const aim=s.hands[0]?.points[9]
  const attention=clamp(lean+(aim?.x!==undefined && s.phase==='play'?pulse(glance,10.07,.77,.24)*micro:0))
  const saccade=(t+.71*v)%9.81
  const snap=pulse(saccade,6.15,.36,.15)-pulse(saccade,6.55,.29,.16)
  const eyeX=act.x+(aim?.x!==undefined?aim.x-.5:.25)*attention*.57+.031*snap*micro
  const eyeY=act.y-attention*.26-(r?.lookDown??0)*.265+.013*(pulse(saccade,1.3,1.13)-pulse(saccade,6.45,.31))*micro
  const pupil=clamp(.961+.17*sin(t*.71)*micro-.133*s.kick*micro+.53*(r?.pupil??0)-.26*evil,.64,1.34)
  const one=intro===12?pulse(film,.69,.249,.46):0
  const eyeWide=clamp(.086+.15*echo+.22*smile+.52*(r?.eyeWide??0)+.17*warp+.46*one+.67*attack.bite)
  const amount=clamp((r?.amount??0)+.43*scar)
  return {
    t,elapsed,intro,prologue,lobby,echo,film,level,evil,grief,joy,breath,micro,memory,freeze,reveal,smile,frown,attack,
    act,focus:act.focus,strain,crying,release,eruption,warp,jaw,pitch,yaw,roll,eyeX,eyeY,pupil,eyeWide,split,amount,
    tremor,twitch,attention,scar,one,grimace,surgery,
    asym:clamp((r?.asymmetry??0)+memory+twitch*.52,-1,1),
    approach:clamp((r?.approach??0)+.27*amount),
    voice:r?.voice??0,
    tearGlitch:!s.reduced&&r&&!r.dead?r.glitch:0,
    ruptured,cutAge,tissue,fixation:s.event?.kind==='eye'?smooth(act.open[1]/.96):0,
    blinkPhase:t+.69*v,emotion:w,
  }
}
function intrusion(s:WorldState){
  return s.phase==='intro'&&s.introId===13?sin(PI*s.progress)**2:0
}
export type FacePose=ReturnType<typeof facePose>

export function facialActions(s:WorldState,p:FacePose) {
  const r=s.reaction
  const values:Record<string,number>={}
  const a=p.act
  for(const [sign,side] of [[-1,'L'],[1,'R']] as const){
    const k=sign<0?0:1
    const shift=sign*p.asym
    const blinkNow=clamp(max(
      a.lids[k],
      blink(p.blinkPhase,sign)*p.micro,
      (r?.blink??0)*(1+shift*.18),
      p.release,
      p.intro===5&&sign===1?.59*pulse(p.film,.562,.171):0,
    )*(1-.885*a.open[k]))
    const attenuation=(1-blinkNow)**2
    const eyeShift=clamp(a.open[k]*(s.event?.kind==='eye'?.53:1)+p.eyeWide+shift*.18+p.twitch*sign)
    const freed=p.tissue.free[k],pain=p.tissue.pain*(p.tissue.stage<7?k?.26:1:k?1:.26)
    const drag=(p.tissue.free[1-k]-freed)*.26
    const smile=clamp(p.smile*(1+.38*shift-drag)+p.split*sign+.34*a.corners[k]*a.smile-.19*pain)
    const frown=clamp(p.frown*(1-.28*shift)-p.split*sign+p.lobby*(.49-.059*sign)*(1-.68*p.attack.bite))
    const sorrow=clamp(p.grimace-frown*.1)
    const corner=clamp(.14*p.amount*shift+.38*p.strain+.22*smile)
    const purse=clamp((r?.purse??0)+a.purse)
    const add=(name:string,x:number)=>{values[name+'_'+side]=clamp(x)}
    add('AU01_InnerBrow',.42*sorrow+.42*(r?.browInner??0)+.13*frown+.56*a.brows[k])
    add('AU02_OuterBrow',.05+eyeShift*.27+.15*a.pin[k]+.21*shift+.14*p.one)
    add('AU04_BrowLower',.38+.35*pain+.21*smile+.24*a.brows[k]+.42*(r?.browDown??0)+.09*(1-p.breath)-.25*sorrow)
    add('AU05_LidRaise',eyeShift*attenuation)
    add('AU06_CheekLift',.24*smile+.29*pain+.14*freed+.31*(r?.cheek??0)+.55*a.cheeks[k])
    add('AU07_Squint',attenuation*(.39*pain+.48*(r?.squint??0)+.21*frown+(.44+.15*sign)*(1-eyeShift)))
    add('AU09_NoseWrinkle',.48*(r?.sneer??0)+.19*corner)
    add('AU10_UpperLip',(.68+.19*sign+.09*p.attack.bite)*p.lobby+.25*smile+.51*a.lift[k]+.37*(r?.lipCurl??0)+.26*(r?.teeth??0))
    add('AU11_Nasolabial',.51*smile+.25*freed+.51*(r?.sneer??0)+.11*p.breath)
    add('AU12_Smile',.96*smile)
    add('AU13_SharpPull',.21*smile+.22*corner+.18*(r?.strain??0))
    add('AU14_Dimple',.27*smile+.34*max(0,-a.puff[k])+.28*warpSide(p.warp,shift))
    add('AU15_Frown',frown)
    add('AU16_LowerLip',.36*p.jaw+.12*frown+.12*p.voice-.29*a.lip)
    add('AU18_Pucker',.21*purse+.12*frown)
    add('AU20_Stretch',.27*smile+.143*p.jaw)
    add('AU22_Funnel',.26*purse+.17*p.breath+.41*max(0,a.puff[k]))
    add('AU23_Tighten',.31*p.strain+.22*max(0,drag)+.28*p.voice+.15*p.surgery)
    add('AU24_Press',.21*frown+.29*purse+.066*(1-p.jaw)+.24*a.lip)
    add('AU28_Suck',.17*purse+.21*(1-p.breath)+.17*max(0,-a.puff[k]))
    add('AU38_Flare',.66*p.breath+.21*p.voice+.08*p.twitch*sign+.81*a.nose[k])
    add('AU39_Compress',.22*(1-p.breath)+.19*corner)
    add('AU43_Blink',blinkNow)
    add('CorrectLid',4*blinkNow*(1-blinkNow))
    add('CorrectJaw',p.jaw*(.35+.41*smile))
    add('ScarPull',warpSide(p.warp,shift)*.76)
    add('SplitTemple',warpSide(p.warp,shift)*.89+.61*a.pin[k])
  }
  values.AU17_Chin=clamp(.31*p.frown+.21*(r?.lipCurl??0)+.46*a.chin+.19*a.lip)
  values.AU25_Part=clamp(.84*p.jaw+.11*p.smile)
  values.AU26_Drop=.92*p.jaw
  values.AU27_Gape=clamp(.18*p.jaw+.28*p.eruption+.087*p.attack.bite*p.lobby)
  values.Masseter=clamp(.59*p.strain+.18*p.breath)
  values.Rictus=.72*p.warp
  const clock=(p.t+(s.variation??0)*12)%32
  for(const [key,start,duration,amplitude] of microExpressions){
    const k=pulse(clock,start,duration)*p.micro
    if(k>0)values[key]=clamp(values[key]+k*amplitude)
  }
  return values
}
function warpSide(warp:number,shift:number){return clamp(warp*(.91+.32*shift))}
