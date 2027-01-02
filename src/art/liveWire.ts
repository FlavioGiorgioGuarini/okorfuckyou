import {
  Color,CylinderGeometry,DynamicDrawUsage,Group,InstancedMesh,Matrix4,
  MeshBasicMaterial,MeshStandardMaterial,Quaternion,Vector3,type Object3D
} from 'three'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {ramp,span,type Player,type Pose} from './castMotion'
import {servicePose} from './places'
import {rng} from './ink'

const {sin,cos,PI}=Math
const up=new Vector3(0,1,0)
// Axis of the exposed conductor in Teo's closed left hand. The slight
// eccentricity seats the cable between the five pads of this particular rig.
const grip=new Vector3(-2.29,-.931,-5.22)
const core=grip.clone().add(new Vector3(.0054,.003,0))
const radius=.02633
const ignition=core.clone().add(new Vector3(radius,0,.118))
const clock=(s:WorldState,dead:boolean)=>s.phase==='result'?
  (s.shotAge??3.5*s.progress)-reactionTiming(s.stage,dead):-1
const random=rng(643003)
const motes=Array.from({length:42},()=>{
  const side=random()*2*PI,speed=.54+random()*1.97
  return {born:random()*.184,life:.084+.274*random(),vx:cos(side)*speed,
    vy:sin(side)*speed+.43,vz:.33+random()*1.91}
})

// All the insulation, contacts and lamp housings share one draw. A second
// batch carries the lit filaments, the short local arc and ballistic sparks.
export class LiveWire extends Group {
  private readonly die=new CylinderGeometry(1,1,1,10)
  private readonly steel=new MeshStandardMaterial({metalness:.37,roughness:.43,transparent:true})
  private readonly hot=new MeshBasicMaterial({transparent:true,toneMapped:false})
  private readonly conduit=new InstancedMesh(this.die,this.steel,128)
  private readonly light=new InstancedMesh(this.die,this.hot,96)
  private match?:Object3D
  private readonly brush=new Color()
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  private readonly midpoint=new Vector3()
  private readonly delta=new Vector3()
  private readonly rot=new Quaternion()
  private readonly pieceMatrix=new Matrix4()
  private readonly extent=new Vector3()
  private readonly target=grip.clone()
  readonly wick=new Vector3()
  burning=false
  readonly tip=new Vector3()
  readonly arcRoot=new Vector3()
  readonly socket=new Vector3()
  readonly conductorRadius=radius
  sparks=0
  lamps=0
  energised=false
  constructor(){
    super()
    this.name='Teo · quadro sotto tensione'
    this.visible=false
    for(const batch of [this.conduit,this.light]){
      batch.frustumCulled=false
      batch.instanceMatrix.setUsage(DynamicDrawUsage)
      batch.setColorAt(0,this.brush)
      batch.instanceColor!.setUsage(DynamicDrawUsage)
      batch.count=0
      this.add(batch)
    }
  }
  prepare(s:WorldState,p:Pose,_deck:number){
    const dead=s.torn.includes(s.stage),u=clock(s,dead)
    // The crimp slides out axially before the elbow recoils. No lateral
    // motion across the fingers, even when skipping the instant of release.
    p.hold=s.phase==='play'?ramp(s.shotAge??s.time,.19,.68):1-ramp(u,dead?.389:.208,dead?.766:.537)
    p.target=this.target.copy(grip)
  }
  private rod(a:Vector3,b:Vector3,r:number,value:number,lit=false){
    const mesh=lit?this.light:this.conduit
    const n=mesh.count++
    this.delta.subVectors(b,a)
    const length=this.delta.length()
    this.rot.setFromUnitVectors(up,this.delta.normalize())
    this.midpoint.lerpVectors(a,b,.5)
    this.pieceMatrix.compose(this.midpoint,this.rot,this.extent.set(r,length,r))
    mesh.setMatrixAt(n,this.pieceMatrix)
    mesh.setColorAt(n,this.brush.setScalar(value))
  }
  private pole(x:number,y:number,z:number,h:number,r:number,value:number,lit=false){
    this.rod(this.a.set(x,y,z),this.b.set(x,y+h,z),r,value,lit)
  }
  private cable(travel:number,recoil:number){
    const x=core.x+.42*recoil,y=core.y+.38*recoil,z=core.z+travel
    this.tip.set(x,y,z-.115)
    this.arcRoot.set(x+radius,y,z+.118)
    // The heavier feeder goes behind the knuckles, never across the face.
    // The thin return wire frays a few centimetres beyond the thumb.
    const {a,b,socket}=this
    for(let i=0;i<2;i++){
      const lateral=.16*i
      const endZ=z+(i?.276:-.219)
      a.copy(socket)
      a.y+=.057*i
      for(let j=1;j<=24;j++){
        const q=j/24,h=1-q
        b.set(
          h*h*h*socket.x+3*q*h*h*(-1.61+lateral)+3*q*q*h*(x+.48+lateral)+q*q*q*(x+lateral),
          h*h*h*(socket.y+.057*i)+3*q*h*h*(socket.y+.06+.068*i)+3*q*q*h*(y+.288+.135*i)+q*q*q*(y+.106*i),
          h*h*h*socket.z+3*q*h*h*(socket.z+.15)+3*q*q*h*(endZ+(i?.18:-.26))+q*q*q*endZ)
        this.rod(a,b,i?.009:.019,j===15||j===16?.27:i?.107:.035)
        a.copy(b)
      }
    }
    const sleeve=(near:number,far:number,r:number,value:number)=>{
      this.rod(a.set(x,y,z+near),b.set(x,y,z+far),r,value)
    }
    sleeve(-.219,-.139,.028,.05)
    sleeve(-.139,-.129,.032,.48)
    sleeve(-.129,-.115,.029,.24)
    sleeve(-.115,.118,radius,.61)
    for(let j=0;j<4;j++)sleeve(-.211+.016*j,-.205+.016*j,.031,.145)
    this.rod(a.set(x+.16,y+.106,z+.276),b.set(x+.16,y+.106,z+.183),.011,.059)
    for(let i=-1;i<=1;i++){
      this.rod(a.set(x+.16+i*.006,y+.106,z+.183),b.set(x+.142+.018*i,y+.082-.01*i,z+.124+.019*i),.004,.66)
    }
  }
  private discharge(u:number){
    const {a,b}=this
    const o=ignition
    if(u<.248){
      const size=.0047*span(u,-.011,.023,.163,.248)
      a.copy(o)
      for(let i=1;i<=9;i++){
        const k=i/9,w=i===9?0:.021*sin(PI*k)
        b.set(o.x+(.142-radius)*k+w*sin(8*i-31*u),
          o.y+.082*k+w*cos(16*i+37*u),o.z+.006*k+w*sin(5*i+28*u))
        this.rod(a,b,size,1,true)
        a.copy(b)
      }
    }
    for(const p of motes){
      const age=u-p.born
      if(age<=0||age>=p.life)continue
      const t=age*.92
      a.set(o.x+p.vx*t,o.y+p.vy*t-4.905*t*t,o.z+p.vz*t)
      b.set(o.x+p.vx*age,o.y+p.vy*age-4.905*age*age,o.z+p.vz*age)
      const fade=1-ramp(age,p.life*.41,p.life)
      this.rod(a,b,.0029*fade,fade,true)
      this.sparks++
    }
  }
  private kindle(u:number,reduced:boolean){
    // Same envelope as the reflection in Places.relay(). The head of the
    // real match sits 112 mm from its centre in castProps, along local Y.
    const flame=span(u,-.06,.27,1.22,1.95)
    if(!flame)return
    this.match??=this.parent?.getObjectByName('Oggetti dei testimoni')?.getObjectByName('match')
    const match=this.match
    if(!match?.visible||match.name!=='match')return
    this.burning=true
    const base=this.wick.set(0,.122,0).applyQuaternion(match.quaternion).add(match.position)
    const wind=reduced?0:.013*sin(u*8.6)+.006*sin(u*19.4)
    const h=flame*(.081+wind)
    this.a.copy(base)
    for(let i=1;i<=12;i++){
      const q=i/12
      this.b.set(base.x+wind*q*q,base.y+h*q,base.z+.008*q*q)
      const width=.018*flame*(.14+.88*sin(PI*Math.sqrt(q)))
      this.rod(this.a,this.b,width,1-.48*q*q,true)
      this.a.copy(this.b)
    }
  }
  private corridor(deck:number,u:number,dead:boolean,reduced:boolean){
    // A row of protected work lights, switched in order and left on.
    const y=deck+2.285,x=-5.62
    for(let i=0;i<4;i++){
      const z=-7.19-i*1.32
      const on=dead?ramp(u,.055+i*.12,(reduced?.46:.159)+i*.12):0
      this.pole(x,deck,z,2.139,.029,.084)
      this.pole(x,y-.182,z,.066,.094,.156)
      this.pole(x,y+.131,z,.027,.093,.203)
      this.pole(x,y-.116,z,.247,.057,.032+.95*on,true)
      for(let j=0;j<5;j++)this.pole(x+.076*cos(2*PI*j/5),y-.116,z+.076*sin(2*PI*j/5),.247,.006,.12)
      if(on>.5)this.lamps++
      if(i<3)this.rod(this.a.set(x,y-.211,z),this.b.set(x,y-.211,z-1.32),.018,.14)
    }
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number){
    this.visible=actor.frame.visible&&p.opacity>.01
    this.energised=this.burning=false
    this.sparks=this.lamps=0
    if(!this.visible)return
    this.conduit.count=this.light.count=0
    this.steel.opacity=this.hot.opacity=p.opacity
    const dead=s.torn.includes(s.stage),u=clock(s,dead)
    const relay=servicePose(s)
    this.socket.set(relay.x-.38*relay.sx,relay.y-.37,relay.z+.096)
    const age=s.shotAge??s.time
    const slide=s.phase==='play'?1-ramp(age,.952,1.121):ramp(u,dead?.249:.016,dead?.388:.204)
    const recoil=s.phase==='play'?1-ramp(age,.644,.942):ramp(u,dead?.389:.208,dead?.61:.485)
    this.cable(-.253*slide+relay.z+4.46,recoil)
    this.corridor(deck,u,dead,s.reduced)
    if(!dead)this.kindle(u,s.reduced)
    this.energised=dead&&u>=0&&u<.248&&p.hold===1&&actor.handle.distanceToSquared(grip)<1e-8
    if(dead&&!s.reduced&&u>=0&&u<.55&&(this.energised||u>=.248))this.discharge(u)
    for(const mesh of [this.conduit,this.light]){
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
  dispose(){
    this.conduit.dispose()
    this.light.dispose()
    this.die.dispose()
    this.steel.dispose()
    this.hot.dispose()
  }
}
