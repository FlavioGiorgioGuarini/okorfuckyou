import type {Shot} from './cinema'
import type {WorldState} from '../world'
import type {EventFrame} from '../events'
import {clamp,smooth} from './ink'
type Clock=Pick<WorldState,'phase'|'stage'|'deaths'|'time'|'shotAge'|'reduced'|'reaction'|'event'>
export type Attack={drive:number,taut:number,rattle:number,bite:number,offset:number,strength:number}
const resting:Attack={drive:0,taut:0,rattle:0,bite:0,offset:Infinity,strength:0}

export function reflects(s:Pick<WorldState,'event'>,cut:Shot|undefined){
  return s.event?.kind==='empty'||s.event?.kind==='double'||!!cut?.echo
}

/** The virtual camera sees the nape first. Turn around the base of the
 * skull before the last 16 cm of travel. Never turn the tethered original. */
export function reflectionAt(e:EventFrame){
  const u=e.age-e.impact
  const soft=e.reduced
  // Submerge the tips of the upper chains as well as the crown. Otherwise
  // a disconnected ring appears on the first and last frame of the cue.
  const rise=smooth((e.age-.025)/.88)
  const turn=smooth(1+u/(soft?.95:e.rush))
  const close=smooth(1+u/(soft?.66:e.rush*.82))
  const retreat=smooth((u-.22)/(e.duration-e.impact-.22))
  const fill=rise*(1-retreat)
  const reach=close*fill
  const recoil=soft?0:Math.sin(23*Math.max(0,u))*Math.exp(-8*Math.max(0,u))
  return {
    x:e.direction*(.21*(1-reach)-.05*reach),
    y:-10.32*(1-fill)-.06-.18*reach+.03*recoil,
    z:-5.3+(soft?1.06:2.34)*reach-.067*Math.max(0,recoil),
    yaw:e.direction*(Math.PI*(1-turn)+.045*recoil),
    pitch:.07+.092*reach-.044*recoil,
    roll:e.direction*(.055-.139*reach),
    radius:1.74+.144*reach,
    load:reach,
  }
}

export function approach(e:EventFrame){
  const u=e.age-e.impact
  const soft=e.reduced
  const start=soft?Math.min(e.impact,.98):e.rush
  const before=clamp(1+u/start)
  const strike=soft?smooth(before):before**2.25
  const recover=e.final?(e.kind==='reverse'?5.8:4.7):e.duration-e.impact
  const ease=1-smooth((u-(soft?.02:.1))/(recover-(soft?.02:.1)))
  const pull=smooth(e.age/Math.max(.15,e.impact-start))*(1-strike)
  const shake=soft||u<0?0:Math.sin(u*39)*Math.exp(-u*6.8)*ease
  return {u,reach:strike*ease,prep:pull,shake}
}
/** An unfinished motion has no contact marker. Only a queued shot can bite. */
export function attackAt(s:Clock):Attack{
  const t=s.shotAge??s.time
  const e=s.event
  if(!e||e.kind==='calm'){
    if(s.phase!=='entry'&&s.phase!=='play')return resting
    const poster=s.phase==='entry',period=poster?16.73:14.19
    const first=poster?8.22:9.5
    const u=t-first-period*Math.max(0,Math.floor((t-first+2)/period))
    if(u< -1.32||u>2.42)return resting
    const amount=s.reduced?.12:1
    const swallow=smooth((u+1.32)/1.1)*(1-smooth((u-.12)/2.3))*amount
    return {...resting,drive:-.096*swallow,taut:.29*swallow,bite:.062*swallow}
  }
  const {u,reach,prep,shake}=approach(e)
  const weight=s.reduced?.18:1
  const recoil=1-.12*Math.max(0,shake)
  const force=reach*recoil*weight
  const intensity={bite:1,eye:.94,fall:.83,plate:1.04,empty:0,palms:0,double:0,reverse:.67}[e.kind]
  const before={bite:-.09,eye:-.04,fall:-.16,plate:-.46,empty:-.49,palms:-.55,double:-.14,reverse:-.26}[e.kind]
  const drive=before*(prep+(e.kind==='palms'||e.kind==='double'||e.kind==='empty'?reach:0))*weight+intensity*force
  const taut=clamp(reach*(e.final?.55:1)+prep*(e.kind==='reverse'?.96:e.kind==='fall'?.75:.05))
  const bite=e.kind==='bite'?reach*(.32+.68*(1-smooth((u+.063)/.076))+.18*smooth(u/.1))
    :e.kind==='plate'?prep*.88+reach:e.kind==='eye'?.13*reach:e.kind==='fall'?.55*prep+.86*reach:
      e.kind==='reverse'?smooth((u+.135)/.12)*(1-smooth((u-.1)/2.9)):0
  return {drive,taut,rattle:shake*intensity,bite:bite*(s.reduced?.35:1),offset:u,strength:intensity*weight}
}
