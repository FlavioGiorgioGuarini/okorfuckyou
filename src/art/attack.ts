import type {WorldState} from '../world'
import type {EventFrame} from '../events'
import {clamp,smooth} from './ink'
type Clock=Pick<WorldState,'phase'|'stage'|'deaths'|'time'|'shotAge'|'reduced'|'reaction'|'event'>
export type Attack={drive:number,taut:number,rattle:number,bite:number,offset:number,strength:number}
const resting:Attack={drive:0,taut:0,rattle:0,bite:0,offset:Infinity,strength:0}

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
  const intensity={bite:1,eye:.94,fall:.83,plate:1.04,palms:0,double:0,reverse:.67}[e.kind]
  const before={bite:-.09,eye:-.04,fall:-.16,plate:-.46,palms:-.55,double:-.14,reverse:-.26}[e.kind]
  const drive=before*(prep+(e.kind==='palms'||e.kind==='double'?reach:0))*weight+intensity*force
  const taut=clamp(reach*(e.final?.55:1)+prep*(e.kind==='reverse'?.96:e.kind==='fall'?.75:.05))
  const bite=e.kind==='bite'?reach*(.32+.68*(1-smooth((u+.063)/.076))+.18*smooth(u/.1))
    :e.kind==='plate'?prep*.88+reach:e.kind==='eye'?.13*reach:e.kind==='fall'?.55*prep+.86*reach:
      e.kind==='reverse'?smooth((u+.135)/.12)*(1-smooth((u-.1)/2.9)):0
  return {drive,taut,rattle:shake*intensity,bite:bite*(s.reduced?.35:1),offset:u,strength:intensity*weight}
}
