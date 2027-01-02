import {
  BufferAttribute,BufferGeometry,CylinderGeometry,DynamicDrawUsage,Group,
  Mesh,MeshStandardMaterial,TorusGeometry,Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import {ramp,span,type Player,type Pose} from './castMotion'
import {servicePose} from './places'

const {PI,sin,cos,min,max,exp}=Math
const wheelRadius=.071
const normal=new Vector3(0,0,1)
const centreZ=-5.883
const v=()=>new Vector3()

// The eye of the winch sits below the rear lip of the pipe rack. The
// splined drive travels with the organ, the spindle stays above Mina.
function turning(wheel:boolean,steel:MeshStandardMaterial){
  const sections:BufferGeometry[]=[]
  function append(g:BufferGeometry,tone:number){
    g.setAttribute('color',new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(tone),3))
    sections.push(g)
  }
  function disk(z0:number,z1:number,r:number,tone:number,n=26,x=0,y=0){
    append(new CylinderGeometry(r,r,z1-z0,n).rotateX(PI/2).translate(x,y,(z0+z1)/2),tone)
  }
  if(wheel){
    disk(-.023,.023,.064,.117)
    for(const d of [-1,1]){
      disk(.024*d-.005,.024*d+.005,.085,.31)
      append(new TorusGeometry(.078,.005,7,30).translate(0,0,d*.028),.81)
      disk(d*.033-.006,d*.033+.006,.031,.087)
      disk(d*.043-.005,d*.043+.005,.021,.72,6)
    }
    for(let i=0;i<6;i++){
      const a=i*PI/3
      disk(.028,.033,.011,i===0?.85:.024,10,.052*cos(a),.052*sin(a))
    }
    append(new TorusGeometry(wheelRadius,.008,8,36),.086)
  }else{
    disk(.042,.997,.022,.28)
    disk(.056,.249,.029,.133)
    for(let i=0;i<5;i++)disk(.065+.036*i,.074+.036*i,.03,.62)
    disk(.72,.991,.033,.19)
    disk(.963,1,.062,.36)
    disk(.952,.969,.045,.73)
  }
  const geo=mergeGeometries(sections)
  sections.forEach(g=>g.dispose())
  const mesh=new Mesh(geo,steel)
  mesh.name=wheel?'Rocchetto':'Trasmissione'
  return mesh
}

const n=30,sides=10

// Two halves meet at a scored join. Updating a fixed topology prevents
// new allocations during the break and allows each end to recoil freely.
class Strand extends Mesh<BufferGeometry,MeshStandardMaterial>{
  readonly points=Array.from({length:n+1},v)
  private readonly tangent=v()
  private readonly e=v()
  private readonly b=v()
  constructor(steel:MeshStandardMaterial){
    const g=new BufferGeometry(),idx=[]
    const count=(n+1)*sides
    const c=new BufferAttribute(new Float32Array(count*3),3)
    for(let i=0;i<=n;i++)for(let j=0;j<sides;j++){
      const a=i*sides+j,r=i*sides+(j+1)%sides
      if(i<n)idx.push(a,r,a+sides,r,r+sides,a+sides)
      // Dark core with a polished helical strand and two crimp rings.
      const crimp=i===n-3||i===n-1
      const albedo=crimp?.81:i===n-2?.048:(j-i+sides*4)%5<1?.642:.018
      c.setXYZ(a,albedo,albedo,albedo)
    }
    g.setIndex(idx)
    for(const key of ['position','normal'])g.setAttribute(key,new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage))
    g.setAttribute('color',c)
    super(g,steel)
    this.frustumCulled=false
  }
  updateTube(){
    const {position,normal:surface}=this.geometry.attributes
    for(let i=0;i<=n;i++){
      const p=this.points[i]
      const tangent=this.tangent.subVectors(this.points[min(i+1,n)],this.points[max(i-1,0)]).normalize()
      const a=this.e.crossVectors(tangent,normal).normalize()
      const b=this.b.crossVectors(tangent,a)
      const radius=i>=n-3&&i<n?.014:.009
      for(let j=0;j<sides;j++){
        const k=i*sides+j,w=2*PI*j/sides,x=cos(w),y=sin(w)
        const nx=a.x*x+b.x*y,ny=a.y*x+b.y*y,nz=a.z*x+b.z*y
        surface.setXYZ(k,nx,ny,nz)
        position.setXYZ(k,p.x+radius*nx,p.y+radius*ny,p.z+radius*nz)
      }
    }
    position.needsUpdate=surface.needsUpdate=true
  }
}

/** Follows the two weighted bones of the left nuchal skin junction, even
 * before WebGL has refreshed matrixWorld for the current frame. The 18
 * columns and five rows are the same fitted loops used in castNape. */
export class OrganThread extends Group{
  private readonly steel=new MeshStandardMaterial({vertexColors:true,metalness:.27,roughness:.36,transparent:true})
  readonly drive=turning(false,this.steel)
  readonly drum=turning(true,this.steel)
  readonly lower=new Strand(this.steel)
  readonly upper=new Strand(this.steel)
  private readonly anchor=v()
  private readonly outlet=v()
  private readonly rest=v()
  private vertex=-1
  constructor(){
    super()
    this.visible=false
    this.name='Filo di Mina'
    this.lower.name='Filo alla nuca'
    this.upper.name='Filo all’organo'
    this.add(this.drive,this.drum,this.lower,this.upper)
  }
  private locate(actor:Player){
    const body=actor.body,f=actor.frame
    const {position,uv,skinIndex,skinWeight,_cloth}=body.geometry.attributes
    if(this.vertex<0){
      const neck=body.skeleton.bones.indexOf(actor.joints.cervical.bone)
      for(let j=0;j<position.count;j++){
        if(skinIndex.getX(j)===neck&&_cloth.getX(j)===1&&Math.abs(uv.getY(j)-.5)<1e-5&&
           Math.abs(uv.getX(j)-12/17)<1e-5){this.vertex=j;break}
      }
    }
    const a=this.anchor.set(0,0,0)
    if(this.vertex<0){
      const neck=actor.joints.cervical
      a.set(-.05,.058,-.017).applyQuaternion(neck.q).add(neck.p)
    }else{
      for(let k=0;k<2;k++){
        const index=skinIndex.getComponent(this.vertex,k)
        const joint=actor.joints[body.skeleton.bones[index].name]
        this.rest.fromBufferAttribute(position,this.vertex).applyMatrix4(body.skeleton.boneInverses[index])
        a.addScaledVector(this.rest.applyQuaternion(joint.q).add(joint.p),skinWeight.getComponent(this.vertex,k))
      }
    }
    return a.multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
  }
  draw(s:WorldState,actor:Player,p:Pose){
    this.visible=actor.frame.visible&&p.opacity>.01
    if(!this.visible)return
    this.steel.opacity=p.opacity
    const socket=servicePose(s)
    const dead=s.phase==='result'&&s.torn.includes(s.stage)
    const age=s.phase==='result'?(s.shotAge??3.5*s.progress)-reactionTiming(s.stage,dead):-5
    const strength=s.reduced?.24:1
    const pulse=.5+.5*cos(s.beat*PI)
    const tighten=ramp(age,-.275,-.018)
    const relax=dead?ramp(age,.147,.549):0
    const snap=dead?0:ramp(age,0,.139)
    const slip=dead?0:ramp(age,.522,.762)
    const elapsed=dead?0:max(0,age-.522)
    const jerk=max(0,age)
    const shake=sin(jerk*32)*exp(-6*jerk)*strength
    const a=this.locate(actor)
    const centre=this.drum.position.set(socket.x+.715*socket.sx,socket.y-.602,centreZ)
    this.drive.position.copy(centre)
    this.drive.scale.z=socket.z-.09-centreZ
    const contact=Math.atan2(a.y-centre.y,a.x-centre.x)-Math.acos(wheelRadius/Math.hypot(a.x-centre.x,a.y-centre.y))
    const tangent=contact*(1-snap)-PI*.5*snap
    const b=this.outlet.set(centre.x+wheelRadius*cos(tangent),centre.y+wheelRadius*sin(tangent),centreZ)
    const takeUp=.28*ramp(s.phase==='play'?(s.shotAge??0):12,.69,9.3)
    const force=(.12+takeUp+.47*pulse)*strength*(1-tighten)+tighten
    const bow=.018+.115*(1-force)-.018*tighten+.116*relax
    this.drum.rotation.z=tangent+1.16*force+.38*shake-1.11*relax+1.42*snap
    // First the severed ends recoil, then the organ end swings under
    // gravity while the loose tail at the nape falls behind the shoulder.
    const sway=sin(jerk*12.7)*exp(-2.01*jerk)*strength
    const fall=4.905*elapsed*elapsed
    const independent=ramp(elapsed,.13,.47)
    for(let i=0;i<=n;i++){
      const t=i/n
      const u=.5*t
      const bend=4*u*(1-u)
      const m=this.lower.points[i].copy(a).lerp(b,u)
      const h=this.upper.points[i].copy(b).lerp(a,u)
      const ring=.018*shake*sin(PI*t)
      m.y-=bow*bend+ring
      h.y-=bow*bend-ring
      m.z-=.037*bend*(1-tighten+relax)
      h.z-=.037*bend*(1-tighten+relax)
      if(snap>0){
        const spring=sin(PI*t)
        const pitch=.113*sway*t*t
        m.lerp(this.rest.set(
          a.x-(.261+pitch)*t-.064*spring,
          a.y-.21*t+.091*spring+.096*shake*t,
          a.z-.243*t-.035*spring),snap)
        h.lerp(this.rest.set(
          b.x+(.073+.235*sway)*t+.067*spring,
          b.y-.398*t+.058*shake*t,
          b.z-.023*t-.079*sway*spring),snap)
        // Slide off the collar before free fall. Let each section land
        // separately so the severed silk comes to rest on the actual deck.
        m.x-=.236*slip
        m.z-=.2*slip
        m.lerp(this.rest.set(
          -3.225-.27*t-.068*spring,
          p.floor+2.505-.21*t+.091*spring,
          -5.971-.24*t-.041*spring),independent)
        m.y-=fall
        if(m.y<p.floor+.014){
          m.x-=.071*t*min(1,p.floor+.014-m.y)
          m.y=p.floor+.014
        }
      }
    }
    this.lower.updateTube()
    this.upper.updateTube()
  }
  dispose(){
    for(const mesh of [this.drive,this.drum,this.lower,this.upper])mesh.geometry.dispose()
    this.steel.dispose()
  }
}
