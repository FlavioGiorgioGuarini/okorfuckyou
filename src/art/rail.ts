import type {WorldState} from '../world'
import {lanes,type RailTravel} from './placePlan'
import {smooth} from './ink'

export interface RailMotion {
  speed:number
  hits:{side:number;axle:number;ago:number;cart:number}[]
  strain:number
  rattle:number
  stop:boolean
  bolt:boolean
  pan:number
  contactIn?:number
  seed?:number
  phase?:WorldState['phase']
}

export const radius=.202
export const offsets=[-.642,.216]
export const jointOrigin=-15.82
export const jointSpacing=8
export const gauge=.344
export function trolley(i:number,distance:number){
  const lane=lanes[i]
  // Positive advance moves the track toward +Z. Both wheels of an axle
  // have the same physical angular velocity about world X.
  const shift=.085*Math.sin(distance*.62+i*.91)
  const {up}=lane
  return {...lane,z:lane.z+shift,wheel:lane.y+up*.403,spin:(distance-shift)*up/radius}
}
export function jointZ(d:number,j:number){
  return jointOrigin+d+jointSpacing*j
}
export function railEvents(rail:Pick<RailTravel,'distance'|'previous'|'dt'|'speed'>):RailMotion{
  const {distance:d,previous:p,dt}=rail
  const hits:RailMotion['hits']=[]
  let mean=0
  if(dt>0&&p!==d)for(let cart=0;cart<4;cart++){
    const a=trolley(cart,p),b=trolley(cart,d)
    mean+=(d-p-(b.z-a.z))/(4*dt)
    for(const [axle,offset] of offsets.entries()){
      const at=(s:number,z:number)=>(s+jointOrigin-z-offset)/jointSpacing
      const start=at(p,a.z),end=at(d,b.z),dir=Math.sign(end-start)
      if(!dir)continue
      // Only a crossing (exclusive start, inclusive end) emits a hit.
      for(let j=dir>0?Math.floor(start)+1:Math.ceil(start)-1;dir*(end-j)>=0;j+=dir){
        let lo=0,hi=1
        for(let n=0;n<16;n++){
          const mid=(lo+hi)*.5,s=p+(d-p)*mid
          if((at(s,trolley(cart,s).z)-j)*dir<0)lo=mid
          else hi=mid
        }
        hits.push({cart,axle,side:b.side,ago:dt*(1-hi)})
      }
    }
  }
  hits.sort((a,b)=>b.ago-a.ago)
  return {speed:mean,hits,strain:0,rattle:0,pan:0,stop:false,bolt:false}
}
export function latch(s?:WorldState){
  const e=s?.event
  if(e?.kind==='plate'){
    const u=e.age-e.impact
    const lift=smooth(e.age/(e.impact*.92))
    return {give:.18*lift+.82*smooth(1+u/(e.reduced?.8:e.rush)),twist:lift,bolt:lift>=.68,stop:u>=0}
  }
  const broke=!!s&&s.deaths>=12&&!(s.phase==='result'&&s.deaths===12&&(s.reaction?.dead??s.torn.includes(s.stage)))
  const reset=s?.phase==='replay'?1-smooth(((s.shotAge??0)-1.44)/1.86):1
  return {give:broke?reset:0,twist:broke?reset:0,bolt:false,stop:false}
}
