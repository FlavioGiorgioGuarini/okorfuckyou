import type { WorldState } from '../world'
import { clamp, smooth } from './ink'

/** Poses are evaluated from the cutscene clock, including after a pause or seek. */
export function shot(s:Pick<WorldState,'phase'|'progress'|'deaths'|'hands'|'recall'|'reduced'>) {
  if(s.phase!=='ending') return undefined
  const t=24*clamp(s.progress)
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const live=s.deaths===0, lost=s.deaths===14, mixed=!live&&!lost
  const bend=s.hands.length
    ? s.hands.reduce((sum,h)=>sum+Number(h.gesture!=='open'),0)/s.hands.length
    : .5-.5*Math.cos((t-18)*2.65)
  const active=s.recall ?? Math.min(13,Math.floor(t*14/24))
  return {
    t,active,live,lost,mixed,calm:s.reduced,arrival:ramp(.1,1.3),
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
    blink:lost ? ramp(7.25,7.84)*(1-ramp(7.9,8.48))+ramp(16.64,17.4)*(1-ramp(17.48,18.38)) : 0,
  }
}
/** Camera clearance is also part of the rig used by the collision sweep. */
export function recession(cut:Shot) {
  return (cut.live?.12+.25*cut.gate:cut.mixed?.15-.16*cut.narrow:.18)*cut.arrival
}
export type Shot = NonNullable<ReturnType<typeof shot>>
