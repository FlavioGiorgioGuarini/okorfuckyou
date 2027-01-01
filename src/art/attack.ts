import type {WorldState} from '../world'
import {clamp,smooth} from './ink'

type Clock=Pick<WorldState,'phase'|'stage'|'deaths'|'time'|'shotAge'|'reduced'|'reaction'>
export type Attack={drive:number,taut:number,rattle:number,bite:number,offset:number,strength:number}
const resting:Attack={drive:0,taut:0,rattle:0,bite:0,offset:Infinity,strength:0}
/** A negative offset is a wind-up. The stop at zero has a nonzero incoming
 * velocity, then the skull rebounds without penetrating the end of the tether. */
export function attackAt(s:Clock):Attack{
  const t=s.shotAge??s.time
  if(s.reduced)return resting
  let hit=0,strength=1
  if(s.phase==='entry'||s.phase==='play'){
    const poster=s.phase==='entry'
    const first=poster?8.22:s.stage===0?9.5:5.11+(s.stage*3.71)%5.3-.13*s.deaths
    const cycle=poster?16.73:14.19+(s.stage%4)*1.51
    hit=first+cycle*Math.max(0,Math.floor((t-first+1.6)/cycle))
    strength=poster?1:.8+.2*s.deaths/14
  }else if(s.phase==='result'&&s.reaction?.dead){
    hit=s.reaction.pair?.69:1.04
    strength=s.reaction.pair?.96:.48+.024*s.deaths
  }else return resting
  const u=t-hit
  if(u < -1.42||u>2.12)return resting
  const suspense=smooth((u+1.42)/.92)
  const surge=clamp(1+u/.33)
  const rebound=Math.max(0,u)
  const decay=1-smooth((rebound-.34)/1.78)
  const spring=Math.exp(-rebound*4.9)
  const recoil=1-.32*(1-spring)-.133*Math.sin(rebound*24)*spring
  const drive=(u<0?-.112*suspense+1.112*surge**2.5:recoil*decay)*strength
  const taut=clamp((u<0?surge**3:decay*(.75+.25*spring))*strength)
  const rattle=Math.sin(49*rebound)*Math.exp(-5.4*rebound)*decay*strength
  const bite=smooth((u+.34)/.29)*(1-smooth((u-.04)/.52))*strength
  return {drive,taut,rattle,bite,offset:u,strength}
}

/** An impact can only be heard when the same shot crosses the physical stop.
 * A resumed clock, a seek or a paused stream cannot enqueue a missed strike. */
export class StrikeClock{
  private key=''
  private last=resting
  private tail=resting
  sample(s:Clock){
    let p=attackAt(s)
    const key=s.phase+'/'+s.stage
    // Let the ongoing movement die away through a verdict, even if a vote
    // arrived at the apex. A pending sound never follows a cancelled lunge.
    if(key!==this.key)this.tail=s.phase==='result'&&this.key==='play/'+s.stage?this.last:resting
    const dt=s.shotAge??s.time
    if(!s.reduced&&this.tail.strength&&dt<.46){
      const k=1-smooth(dt/.46)
      p={...p,drive:p.drive*(1-k)+this.tail.drive*k,taut:p.taut*(1-k)+this.tail.taut*k}
    }
    const hit=key===this.key&&this.last.offset<0&&p.offset>=0&&p.offset<.15&&p.offset-this.last.offset<=.16
    this.key=key
    this.last=p
    return {pose:p,impact:hit?p.strength:0}
  }
}
