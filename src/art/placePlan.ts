import type {WorldState} from '../world'
import type {EventFrame} from '../events'
import {clamp,smooth} from './ink'

/** One assignment per encounter. Bearings are in camera space. The transverse
 * and vertical radii change only the walls, leaving four fixed anchoring lanes. */
// Service galleries are outboard of the four longitudinal carriage tracks.
// This offset is also applied to the shader's lamp centres.
export const gallery=5.04
type Bay={
  prop:string,side:1|-1,sides:number,radius:number,ceiling:number,
  lamp:readonly [number,number,number], // centred in one eight-metre bay
  water:number, mist:number, exposure:number,
}
export const places:readonly Bay[]=[
 {prop:'chiave',side:-1,sides:8,radius:6.85,ceiling:5.63,lamp:[-5.31,2.4,-2.36],water:.64,mist:.43,exposure:1.04},
 {prop:'filtro',side:1,sides:16,radius:6.73,ceiling:5.17,lamp:[3.43,3.54,-6.76],water:.98,mist:.62,exposure:.86},
 {prop:'cabina',side:1,sides:8,radius:6.64,ceiling:8.55,lamp:[4.19,4.27,-1.15],water:.43,mist:.47,exposure:.88},
 {prop:'respiratore',side:-1,sides:12,radius:7.31,ceiling:5.08,lamp:[-4.58,2.73,-5.56],water:.49,mist:.41,exposure:1.12},
 {prop:'valvola',side:1,sides:10,radius:7.41,ceiling:6.11,lamp:[4.76,3.05,-4.88],water:.88,mist:.68,exposure:.95},
 {prop:'plico',side:-1,sides:8,radius:7.16,ceiling:5.32,lamp:[-4.82,1.56,-4.03],water:.73,mist:.58,exposure:1.14},
 {prop:'pressa',side:1,sides:8,radius:6.88,ceiling:5.28,lamp:[2.88,4.01,-2.37],water:.16,mist:.33,exposure:.85},
 {prop:'organo',side:-1,sides:10,radius:7.04,ceiling:7.36,lamp:[-4.73,3.41,-6.07],water:.29,mist:.56,exposure:.8},
 {prop:'ago',side:1,sides:12,radius:6.56,ceiling:5.25,lamp:[3.66,1.21,-.68],water:.47,mist:.39,exposure:1.19},
 {prop:'relè',side:-1,sides:8,radius:6.97,ceiling:5.71,lamp:[-4.82,1.67,-1.44],water:.59,mist:.42,exposure:.88},
 {prop:'girante',side:1,sides:16,radius:6.53,ceiling:5.91,lamp:[3.81,2.77,-5.65],water:1,mist:.64,exposure:1.04},
 {prop:'guida',side:-1,sides:8,radius:7.32,ceiling:5.23,lamp:[-3.85,3.43,-3.04],water:.68,mist:.53,exposure:1.14},
 {prop:'sbarra',side:1,sides:8,radius:6.63,ceiling:5.41,lamp:[4.01,2.88,-1.84],water:.27,mist:.38,exposure:.81},
 {prop:'laringe',side:1,sides:16,radius:7.09,ceiling:5.87,lamp:[-4.44,2.78,-3.89],water:.91,mist:.65,exposure:.94},
]

/** A tag is white when a living person crossed the threshold, stained only
 * when that person's verdict is in the ledger. Unresolved sockets stay dark. */
export function wardMask(torn:readonly number[]){
  let mask=0
  for(const index of torn)mask|=1<<index
  return mask
}

export function recallItem(s:Pick<WorldState,'torn'|'phase'|'deaths'|'shotAge'|'time'>){
  const t=s.shotAge??s.time
  if(s.phase!=='ending'||s.deaths===0||s.deaths===15||t<6||t>=12)return -1
  return s.torn.at(-1)??-1
}

export function lampShade(event?:EventFrame) {
  if(!event||event.kind==='calm')return 0
  const age=event.age
  const weight=event.reduced?.23:1
  const after=age-event.impact
  const release=event.final?2.45:event.duration-event.impact
  // Exposure closes ahead of contact, then slowly recovers without overshoot.
  const shutter=smooth(age/Math.max(.38,event.impact*.83))*(1-smooth(after/release))
  return shutter*weight
}

export function roomPose(s:WorldState){
  const t=s.shotAge??s.time
  const age=s.phase==='result'?t:s.phase==='play'?-1:4
  const e=s.event
  const shade=lampShade(e)
  const lost=s.torn.includes(s.stage)
  const motion=s.reduced?.18:1
  const first=e?.kind==='double'?e.age-e.impact:-30
  const deathOrder=(s.deaths-clamp(s.deaths,0,1))/14
  const pulse=age>=0&&lost ? smooth(age/.68)*(1-smooth((age-1.6)/1.8)) : 0
  const recall=recallItem(s)
  return {age,shade,motion,first,lost,recall,deathOrder,
    liveMask:wardMask(s.torn),count:s.saves+s.deaths,
    pressure:pulse*(.35+.65*deathOrder)*motion,
    last:s.torn.at(-1)??-1}
}
export type RoomPose=ReturnType<typeof roomPose>
/** Fixed swept envelopes in tunnel space. The central lanes never inherit the
 * compressing wall transforms. Bolts, eyes, flanges and the S12 hinge lie
 * inside these limits, including a positive reserve at the released corner. */
export const lanes=[-11.54,-11.62,-11.65,-11.48].map((z,i)=>{
  const up=i<2?1:-1
  const side=i%2?1:-1
  const x=4.67*side,y=i<2?2.68:-1.56,rail=y+up*.649
  return {x,y,z,rail,up,side,bearing:y+up*.831,
    loX:side<0?-5.4:3.76,hiX:side<0?-3.76:5.4,loY:i<2?1.85:-2.5,hiY:i<2?3.56:-.81}
})

export class RailTravel{
  previous=0
  distance=0
  speed=0
  dt=0
  module=0
  width=1
  vertical=1
  readonly length=1
  readonly lanes=lanes

  /** Integrate the exact exponential transition; the phase modulo eight
   * exclusively drives recycled geometry. Backwards travel is signed. */
  advance(dt:number,target:number,width:number,vertical:number){
    this.previous=this.distance
    this.width=Math.max(.746,width)
    this.vertical=Math.max(.887,vertical)
    this.dt=Math.max(0,dt)
    if(this.dt>0){
      const tau=.183
      const gain=-Math.expm1(-this.dt/tau)
      const delta=target-this.speed
      this.distance+=target*this.dt-tau*delta*gain
      this.speed+=delta*gain
    }
    this.module=((this.distance%8)+8)%8
  }
}
