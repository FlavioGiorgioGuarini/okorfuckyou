import {
  BufferAttribute,BufferGeometry,CylinderGeometry,DynamicDrawUsage,Group,Quaternion,
  LatheGeometry,Mesh,MeshStandardMaterial,SphereGeometry,TorusGeometry,Vector2,Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {ramp,span,type Player,type Pose} from './castMotion'
import {injury} from './trauma'

const {PI,sin,cos}=Math
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const up=v(0,1,0),eye=.226,hub=.371
const mark=injury('V057')
const handle=v(3.541,2.38,-5.47)
const pin=v(3.743,2.387,-4.85)
const dish=v(3.016,2.188,-4.948)
const outward=v(.6,.3,.78).normalize()

function localTime(s:WorldState,dead:boolean){
  return s.phase==='result'?(s.shotAge??3.5*s.progress)-reactionTiming(s.stage,dead):-5
}

// A single indexed mesh per rigid component. The eye is open on both
// sides so the steel, silk and suspended bead stay distinct in profile.
function component(name:string,metal:MeshStandardMaterial){
  const sections:BufferGeometry[]=[]
  function append(g:BufferGeometry,tone:number){
    g.setAttribute('color',new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(tone),3))
    sections.push(g)
  }
  function rod(a:Vector3,b:Vector3,r:number,tone:number,end=r){
    const c=a.clone().lerp(b,.5)
    append(new CylinderGeometry(end,r,a.distanceTo(b),18)
      .applyQuaternion(new Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize())).translate(c.x,c.y,c.z),tone)
  }
  const axial=(start:number,end:number,r:number,tone:number,r2=r)=>rod(v(0,start),v(0,end),r,tone,r2)
  const bearing=(p:Vector3,r:number,tone:number)=>append(new SphereGeometry(r,16,10).translate(p.x,p.y,p.z),tone)
  if(name==='needle'){
    axial(0,.098,.00015,.86,.0115)
    axial(.098,.18,.0115,.69,.0125)
    axial(.18,.19,.0125,.37,.008)
    append(new TorusGeometry(.023,.0053,9,36).scale(1,1.71,1).translate(0,eye,0),.88)
    axial(.262,.296,.009,.62,.021)
    axial(.296,.321,.022,.12)
    axial(.321,.352,.023,.82,.039)
    axial(.352,.4,.039,.19)
    axial(.4,.42,.039,.54,.026)
    for(let i=0;i<5;i++)axial(.297+.005*i,.299+.005*i,.023,.72)
    for(const y of [.352,.386,.397])axial(y,y+.004,.042,.65)
    bearing(v(0,hub),.046,.34)
  }else if(name==='Colonna'){
    const base=v(pin.x,0,pin.z)
    rod(base,pin,.037,.24)
    rod(base,v(pin.x,.07,pin.z),.14,.093,.11)
    for(const y of [.08,.12,2.066,2.231,2.284]){
      rod(v(pin.x,y,pin.z),v(pin.x,y+.032,pin.z),.049,.56)
    }
    bearing(pin,.065,.19)
    rod(v(pin.x,pin.y,pin.z-.11),v(pin.x,pin.y,pin.z+.11),.041,.51)
    // A one-sided release pin withdraws through the fist before it opens.
    const socket=v(handle.x,handle.y,handle.z-.176)
    const elbow=v(pin.x,pin.y,socket.z)
    rod(pin,elbow,.02,.28)
    rod(elbow,socket,.019,.37)
    bearing(elbow,.028,.193)
    rod(v(handle.x,handle.y,handle.z-.46),socket,.031,.18)
    bearing(socket,.036,.4)
    rod(v(pin.x,dish.y-.05,pin.z),v(pin.x,dish.y-.05,dish.z),.032,.3)
  }else if(name==='Fermo'){
    rod(v(handle.x,handle.y,handle.z-.176),v(handle.x,handle.y,handle.z+.121),.02,.49)
    for(let i=-5;i<=5;i++)rod(v(handle.x,handle.y,handle.z+.018*i-.006),v(handle.x,handle.y,handle.z+.018*i+.006),.021,.065)
  }else if(name==='Vassoio'){
    const profile=[[0,0],[.128,0],[.146,.006],[.159,.027],[.165,.028],[.166,.021],[.162,.018],[.15,-.004],[.135,-.013],[0,-.013]]
    append(new LatheGeometry(profile.reverse().map(([r,y])=>new Vector2(r,y)),56),.41)
    append(new TorusGeometry(.161,.0045,7,48).rotateX(.5*PI).translate(0,.027,0),.79)
    for(const r of [.095,.105,.119])append(new TorusGeometry(r,.00075,4,36).rotateX(.5*PI),.195)
    axial(-.074,-.013,.028,.16,.054)
  }else{
    axial(0,.395,.031,.21)
    axial(.395,.49,.032,.58,.026)
    axial(.49,1,.019,.7)
    for(let j=0;j<7;j++)axial(.023+j*.051,.048+j*.051,.034,j===6?.69:.092)
    axial(.954,1,.029,.21)
  }
  const g=mergeGeometries(sections)
  sections.forEach(section=>section.dispose())
  const mesh=new Mesh(g,metal)
  mesh.name=name
  return mesh
}

function telescope(mesh:Mesh,start:Vector3,end:Vector3){
  mesh.position.copy(start)
  mesh.scale.y=start.distanceTo(end)
  mesh.quaternion.setFromUnitVectors(up,mesh.up.subVectors(end,start).normalize())
}

const rings=23,facets=6
class Silk extends Mesh<BufferGeometry,MeshStandardMaterial>{
  private readonly origin=v()
  private readonly arch=v()
  private readonly tail=v()
  private readonly front=v()
  private readonly back=v()
  private readonly previous=v()
  private readonly normal=v()
  private readonly binormal=v()
  private readonly tangent=v()
  private readonly point=v()
  constructor(material:MeshStandardMaterial){
    const g=new BufferGeometry()
    const n=rings*facets,idx=[]
    for(let i=0;i<rings-1;i++)for(let j=0;j<facets;j++){
      const a=i*facets+j,b=i*facets+(j+1)%facets
      idx.push(a,b,a+facets,b,b+facets,a+facets)
    }
    g.setIndex(idx)
    for(const attr of ['position','normal'])g.setAttribute(attr,new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage))
    g.setAttribute('color',new BufferAttribute(new Float32Array(n*3).fill(.024),3))
    super(g,material)
    this.frustumCulled=false
    this.name='Seta chirurgica'
  }
  pull(actor:Player,centre:Vector3,needle:Mesh,free:number,slack:number){
    const {position,normal}=this.geometry.attributes
    const wrist=actor.joints.wristR,frame=actor.frame
    const start=this.origin.set(.037,-.106,.013).applyQuaternion(wrist.q).add(wrist.p)
      .multiply(frame.scale).applyQuaternion(frame.quaternion).add(frame.position)
    const front=this.front.set(0,0,.053).applyQuaternion(needle.quaternion).add(centre)
    const back=this.back.set(0,0,-.076).applyQuaternion(needle.quaternion).add(centre)
    // Once the last millimetres clear the eye, the free end swings
    // under the hand. It stays there as the wrist turns or goes limp.
    front.lerp(this.tail.set(start.x+.073,start.y-.364,start.z+.162),slack)
    this.arch.copy(start).lerp(front,.47)
    this.arch.y-=.14-.125*span(free,.01,.46,.74,.96)
    this.arch.z+=.081+.032*slack
    for(let i=0;i<rings;i++){
      const s=(1.34-.72*free)*i/(rings-1)
      if(s<1){
        this.point.copy(start).multiplyScalar((1-s)*(1-s)).addScaledVector(this.arch,2*s*(1-s)).addScaledVector(front,s*s)
      }else this.point.copy(front).lerp(back,(s-1)/.34)
      if(i===0)this.tangent.subVectors(this.arch,start).normalize()
      else this.tangent.subVectors(this.point,this.previous).normalize()
      this.previous.copy(this.point)
      this.normal.crossVectors(this.tangent,up).normalize()
      this.binormal.crossVectors(this.tangent,this.normal)
      for(let j=0;j<facets;j++){
        const a=2*PI*j/facets,c=cos(a),d=sin(a)
        const x=c*this.normal.x+d*this.binormal.x,y=c*this.normal.y+d*this.binormal.y,z=c*this.normal.z+d*this.binormal.z
        const k=i*facets+j
        normal.setXYZ(k,x,y,z)
        position.setXYZ(k,this.point.x+.0029*x,this.point.y+.0029*y,this.point.z+.0029*z)
      }
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}

/** Vera controls a safety bar. Release drives the shuttle along its
 * gimbal to the exact skin site used by the ballistic blood system.
 * Locking the cylinder instead diverts the still-turning spindle onto
 * a sliding catch tray. Every pose is seekable on the reaction clock. */
export class VeraNeedle extends Group{
  private readonly steel=new MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.31,transparent:true})
  private readonly mount=component('Colonna',this.steel)
  readonly brake=component('Fermo',this.steel)
  private readonly arm=component('Braccio',this.steel)
  private readonly track=component('Guida',this.steel)
  readonly needle=component('needle',this.steel)
  readonly tray=component('Vassoio',this.steel)
  readonly silk=new Silk(this.steel)
  readonly bead=new Mesh(new SphereGeometry(1,18,14),
    new MeshStandardMaterial({color:0xaa0606,roughness:.13,transparent:true}))
  private readonly grip=v()
  private readonly axis=v()
  private readonly cross=v()
  private readonly temp=v()
  private readonly support=v(pin.x,dish.y-.05,dish.z)
  private readonly point=v()
  constructor(private readonly holder:Group){
    super()
    this.visible=false
    this.name='Cruna di Vera'
    this.bead.name='Goccia trattenuta'
    this.add(this.mount,this.brake,this.arm,this.track,this.needle,this.tray,this.silk,this.bead)
  }
  prepare(s:WorldState,p:Pose,deck:number){
    const dead=s.torn.includes(s.stage)
    const age=localTime(s,dead)
    p.hold=1-ramp(age,dead?.415:.631,dead?.594:.933)
    p.target=this.grip.copy(handle)
    p.target.y+=deck
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number){
    this.visible=actor.frame.visible&&p.opacity>.01
    if(!this.visible)return
    this.holder.visible=true
    for(const child of this.holder.children)if(child!==this)child.visible=false
    this.steel.opacity=this.bead.material.opacity=p.opacity
    const dead=s.torn.includes(s.stage),age=localTime(s,dead)
    const strength=s.reduced?.27:1
    this.mount.position.y=deck
    this.brake.position.set(0,deck,-.275*ramp(age,dead?.268:.407,dead?.4:.593))
    const chest=actor.joints.ribcage,f=actor.frame
    const tip=this.needle.position.set(mark.x,mark.y-1.14,mark.z)
      .applyQuaternion(chest.q).add(chest.p)
      .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    const axis=this.axis.copy(outward)
    const seat=this.tray.position.copy(dish)
    seat.y+=deck
    seat.x+=.487*(dead?1:1-ramp(age,.137,.716))
    const slack=dead?ramp(age,.062,.293):ramp(age,.585,.95)
    const pull=dead?ramp(age,-.066,.183):ramp(age,.31,.769)
    const entry=dead?1-ramp(age,-.118,0):1-.59*span(age,-.16,-.037,.076,.25)
    const tremble=.009*strength*sin(11*s.time)*entry
    const plunge=dead?.21*span(age,0,.09,.158,.413):0
    tip.addScaledVector(axis,(.146+tremble)*entry-plunge)
    if(dead){
      const withdraw=ramp(age,.232,.638)
      tip.lerp(this.point.set(2.943,deck+1.837,-5.191),withdraw)
      axis.lerp(this.point.set(.73,.673,.118),withdraw).normalize()
    }else{
      const swing=ramp(age,.247,.836),arc=9.64*age
      const lift=.156*span(age,.27,.54,.67,.91)
      const radius=.058*strength*ramp(age,.794,.991)
      axis.lerp(this.point.set(.48,.87,.11),swing).normalize()
      tip.lerp(this.point.copy(seat),swing)
      tip.x+=radius*cos(arc)
      tip.y+=lift
      tip.z+=radius*sin(arc)
    }
    this.needle.quaternion.setFromUnitVectors(up,axis)
    telescope(this.arm,this.point.copy(pin).addScaledVector(up,deck),this.temp.copy(tip).addScaledVector(axis,hub))
    telescope(this.track,this.point.copy(this.support).addScaledVector(up,deck),this.temp.copy(seat).addScaledVector(up,-.05))
    this.cross.copy(tip).addScaledVector(axis,eye)
    this.silk.pull(actor,this.cross,this.needle,pull,slack)
    const wet=dead&&!s.reduced?ramp(age,.173,.475):0
    this.bead.visible=wet>0
    if(this.bead.visible){
      this.bead.position.copy(this.cross).addScaledVector(axis,-.014*(1-wet))
      this.bead.quaternion.copy(this.needle.quaternion)
      this.bead.scale.set(.019*wet,.032*wet,.017*wet)
    }
  }
  dispose(){
    for(const mesh of [this.mount,this.brake,this.needle,this.tray,this.track,this.arm,this.silk,this.bead])mesh.geometry.dispose()
    this.steel.dispose()
    this.bead.material.dispose()
  }
}
