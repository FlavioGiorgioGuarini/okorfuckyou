import {DynamicDrawUsage,Float32BufferAttribute,type BufferAttribute,type SkinnedMesh} from 'three'
import {clamp,smooth} from './ink'
import {stitch} from './verdict'
import type {WorldState} from '../world'

const {abs,exp,min,max,round}=Math
const span=(t:number,a:number,b:number,c:number,d:number)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)))

/** Analytic secondary motion, in seconds since the actual cue. Stateless so a
 * camera cut, LOD switch or resume does not reset a spring or play it twice. */
export function loadPath(s:WorldState,cuts:number,time:number,dead:boolean){
  const stage=s.phase==='result'?stitch[s.stage]:-1
  const soft=s.reduced
  const pair=s.reaction?.pair
  const accent=pair&&!dead&&!soft?.64*span(time,.12,.246,.285,.526):0
  const cinch=stage<0?0:soft?.52*span(time,-.318,.116,.283,1.016):
    max(accent,span(time,-.207,-.014,.004,dead?.084:.224))
  const pinch=stage<0||!dead?0:span(time,-.119,.014,.078,.34)
  const left=[0,0]
  for(let i=0;i<14;i++){
    if(!(cuts&(1<<i)))continue
    // A freed commissure pulls the cheek later than the lip.
    const influence=.58+.14*abs(i-6.5)
    left[i<7?0:1]+=influence*(i===stage?smooth((time-.083)/.427):1)/7.49
  }
  const age=s.shotAge??s.time
  const tendon=(k:number)=>s.phase==='entry'?
    span(age,k?3.322:3.139,k?3.97:3.77,k?4.13:4.19,k?4.84:4.76):0
  const hit=s.event
  const u=hit?hit.age-hit.impact:-1
  const bite=hit?.kind==='bite'?span(u,.037,.119,.161,.432)-.27*span(u,.224,.414,.454,.714):0
  const bar=hit?.kind==='eye'?span(u,-.033,.072,.296,.796):0
  const shock=soft?.18:1
  const sewn=s.phase==='intro'?14*clamp(s.progress):
    ['entry','menu','calibration'].includes(s.phase)?0:14
  return {stage,cinch,pain:pinch*shock,free:left,tendon:[tendon(0),tendon(1)],
    bite:bite*shock,bar:bar*shock,sewn,cuts,time,dead}
}
type Load=ReturnType<typeof loadPath>
type Support={
  i:number,x:number,y:number,z:number,side:number,slot:number,dir:number,seat:number,lip:number,
  malar:number,temple:number,bar:number,
}

/** Bind contact patches in the original rest coordinates. Correct the actual
 * positions before skinning so the shadow pass, suture solver and visible mesh
 * agree exactly, even when the head turns. Never integrate from the last frame. */
export class SurfaceLoad{
  private readonly rest:Support[]=[]
  private readonly pressure:Float32BufferAttribute
  private readonly pos:BufferAttribute
  private readonly strands=new Float32Array(14)
  constructor(mesh:SkinnedMesh){
    const geometry=mesh.geometry
    const pos=this.pos=geometry.attributes.position as BufferAttribute
    const pressure=this.pressure=new Float32BufferAttribute(new Float32Array(pos.count),1)
    pressure.setUsage(DynamicDrawUsage)
    geometry.setAttribute('compression',pressure)
    pos.setUsage(DynamicDrawUsage)
    const inner=new Set<number>(mesh.userData.zones.cavity)
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      if(z<.13||y<-.725||y>.64||inner.has(i))continue
      const a=abs(x),side=x<0?0:1
      const bell=(u:number,v:number,w:number,h:number)=>exp(-(((a-u)/w)**2+((y-v)/h)**2))
      const malar=bell(.499,-.146,.181,.126)
      const temple=bell(.628,.297,.12,.157)*smooth((a-.508)/.125)
      const bar=side?bell(.426,.02,.094,.094)*smooth((.107-y)/.066):0
      const d=y+.448-.097*x*x
      const dir=d>0?1:-1
      const u=x/(d>0?1.036:.958)*14+6.5-dir*.081
      const slot=clamp(round(u),0,13)
      const seat=exp(-(((u-slot)/.636)**2+((d-(d>0?.071:-.095))/.058)**2))
      const lip=exp(-(((u-slot)/.92)**2+(d/.109)**2))
      if(max(malar,temple,bar,seat,lip)<.004)continue
      this.rest.push({i,x,y,z,side,slot,dir,seat,lip,malar,temple,bar})
    }
  }

  update(load:Load,strain:number,jaw:number){
    const {pos,pressure,strands}=this
    for(let slot=0;slot<14;slot++){
      const cut=load.cuts&(1<<slot)
      const active=slot===load.stage
      const under=cut?(active?1-smooth(load.time/.106):0):smooth(load.sewn-slot)
      strands[slot]=min(1,under*(.13+.29*strain+.39*jaw)+(active?load.cinch*.81:0))
    }
    const pull=load.free
    for(const o of this.rest){
      const {i,x,y,z,side,slot,seat,lip,dir,temple,malar}=o
      const fixed=strands[slot]
      const scar=slot===load.stage&&load.dead?smooth(load.time/.136)*(1-smooth((load.time-.321)/.586)):0
      const muscle=pull[side]*malar,lag=load.tendon[side]*temple,contact=load.bar*o.bar
      const grip=seat*fixed,drag=lip*scar,whip=load.bite*malar*(side?.83:1)
      pos.setXYZ(i,
        x+(side?1:-1)*(.018*muscle-.015*lag+.012*whip-.014*contact),
        y+.029*muscle-.018*whip+.007*lag+.019*contact-dir*(.013*grip-.015*drag),
        z+.011*grip-.008*drag+.012*muscle-.021*lag-.036*contact+.029*whip)
      pressure.setX(i,min(1,.95*grip+.71*lag+.88*contact))
    }
    pos.needsUpdate=pressure.needsUpdate=true
  }
}
