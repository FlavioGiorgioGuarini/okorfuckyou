import type { WorldState } from '../world'
import { people } from '../story'
import { recallFrame } from '../sound/recall'
import { clamp, mix, smooth } from './ink'

type Frame = Pick<WorldState,'phase'|'progress'|'deaths'|'hands'|'recall'|'reduced'|'torn'>
export type Closure = Readonly<{
  at:number, since:number, from:number, target:number|null, bend:number
}>
const closureTarget=(s:Frame)=>s.hands.length
  ? s.hands.reduce((sum,h)=>sum+Number(h.gesture!=='open'),0)/s.hands.length
  : null
const directed=(t:number)=>.5-.5*Math.cos((t-18)*2.65)

/** Rebase each new gesture at the old curve's exact pose on the cutscene
 * clock. On tracking loss blend into the moving fallback at that same time.
 * The retry screen and recalibration render with dt=0 during a suspended run. */
export function closureAt(previous:Closure|undefined,s:Frame & {dt:number}):Closure|undefined {
  if(s.dt===0&&(s.phase==='entry'||s.phase==='calibration'))return previous
  if(s.phase!=='ending'||s.deaths===0||s.deaths===15)return undefined
  const at=24*clamp(s.progress)
  if(previous&&(s.dt<=0||at===previous.at))return previous
  const target=closureTarget(s)
  if(!previous||at<previous.at){
    const bend=target??directed(at)
    return {at,since:at-.4,from:bend,target,bend}
  }
  const bend=mix(previous.from,previous.target??directed(at),smooth((at-previous.since)/.4))
  if(previous.target!==target)return {at,since:at,from:bend,target,bend}
  return {...previous,at,bend}
}

/** Poses are evaluated from the cutscene clock, including after a pause or seek. */
export function shot(s:Frame,closure?:Closure) {
  if(s.phase!=='ending') return undefined
  const t=24*clamp(s.progress)
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const live=s.deaths===0, lost=s.deaths===15, mixed=!live&&!lost
  const bend=closure?.bend??closureTarget(s)??directed(t)
  const active=s.recall ?? recallFrame(live?16:lost?18:17,t,0,-1,-1).next
  const almaAlive=live||mixed&&!s.torn.includes(14)
  const siroMask=mixed&&almaAlive&&s.torn.includes(13)&&people[13].id==='V085'
  return {
    t,active,live,lost,mixed,almaAlive,siroMask,calm:s.reduced,arrival:ramp(.1,1.3),
    breath:live ? ramp(.1,5.6) : 0,
    gate:live ? ramp(4.5,6.6)*(1-ramp(11.5,13)) : 0,
    latch:live ? ramp(6.7,8.35) : 0,
    hold:live ? ramp(8.35,9.5)*(1-ramp(11.2,12.9)) : 0,
    escape:live ? ramp(17.6,20.2) : 0,
    turn:mixed ? ramp(6,7.8) : 0,
    echo:mixed ? ramp(11.5,13.3)*(1-ramp(16.9,18.3)) : 0,
    narrow:mixed ? ramp(18,21)*(s.reduced?.42:.43+.57*bend) : 0,
    reach:lost ? ramp(6,9.45) : 0,
    bite:lost ? ramp(12.15,13.16) : 0,
    inside:lost && t>=7.85 && t<17.45,
    reverse:lost && t>=17.45,
    blink:0,
  }
}
/** Camera clearance is also part of the rig used by the collision sweep. */
export function recession(cut:Shot) {
  // The crown must clear Alma's hair even before the gates open.
  // Transfer the same recession to the gate, so no extra step at handover.
  if(cut.live){
    const glass=.245*smooth((cut.t-.025)/.42)*(1-cut.gate)*(1-smooth((cut.t-6.1)/.5))
    return (.12+.25*cut.gate)*cut.arrival+glass
  }
  return (cut.mixed?.15-.16*cut.narrow:.18)*cut.arrival
}
export type Shot = NonNullable<ReturnType<typeof shot>>
