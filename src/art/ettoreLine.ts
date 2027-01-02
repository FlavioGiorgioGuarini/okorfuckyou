import {
  BufferGeometry,DynamicDrawUsage,Float32BufferAttribute,Mesh,MeshStandardMaterial,
  Quaternion,Vector3
} from 'three'
import receiver from './receiver.json'
import {ramp,span,type Player,type Pose} from './castMotion'

const {PI,cos,sin,max,min}=Math
const TAU=2*PI
export const handsetRelease=.134
const xAxis=new Vector3(1,0,0)
const zAxis=new Vector3(0,0,1)
const ground=new Quaternion().setFromAxisAngle(zAxis,-PI*.5)
const up=new Vector3(0,1,0)

/** Blender axes X along the handle and Z towards the perforated caps.
 * The bind grip is parallel to wrist Z, in metres in the unscaled rig. */
function handset(){
  const g=new BufferGeometry(),pos=[],rgb=[]
  for(let i=0;i<receiver.gray.length;i++){
    const c=receiver.gray[i]/255,v=3*i
    pos.push(receiver.points[v+2]*.0001,-receiver.points[v+1]*.0001,receiver.points[v]*.0001)
    rgb.push(c,c,c)
  }
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setAttribute('color',new Float32BufferAttribute(rgb,3))
  g.setIndex(receiver.cells)
  g.computeVertexNormals()
  g.computeBoundingBox()
  return g
}

export function ettorePose(p:Pose,u:number,dead:boolean,motion:number){
  // First try to haul the twisted lead away from the trachea. The other
  // hand loses the receiver a fraction later, irrespective of the vote.
  p.lateral=-1
  const tighten=dead?span(u,-.28,.032,.24,.89):0
  const open=ramp(u,handsetRelease-.033,handsetRelease+.08)
  const relief=dead?0:span(u,.026,.29,.8,1.58)
  const fade=ramp(u,.14,.56)
  p.handset=1-open
  p.gesture=(p.gesture??0)*fade+(.79+.022*sin(p.t*2.7)*motion)*(1-fade)
  p.extend=(p.extend??0)*fade+.52*(1-fade)
  p.spare=(p.spare??.34)+.14*tighten-.26*relief
  p.dip-=motion*(.147*tighten+.177*relief)
  p.look-=.22*(1-fade)
  p.tilt=(p.tilt??0)-.16*(1-fade)+.086*relief
}

const flex=234,loop=103,sides=7
const steps=flex+loop
const ringCos=Array.from({length:sides},(_,i)=>cos(i*TAU/sides))
const ringSin=Array.from({length:sides},(_,i)=>sin(i*TAU/sides))

/** One indexed length of rubber, transported from the strain relief to
 * the neck. No TubeGeometry allocation, spring simulation or frame history. */
export class EttoreLine extends Mesh<BufferGeometry,MeshStandardMaterial>{
  readonly phone=handset()
  private path=Array.from({length:steps+1},()=>new Vector3())
  private tangent=new Vector3()
  private normalAxis=new Vector3()
  private bitangent=new Vector3()
  private sample=new Vector3()
  private collar=new Vector3()
  private axis=new Vector3()
  private tilt=new Quaternion()
  constructor(){
    super(new BufferGeometry(),new MeshStandardMaterial({
      vertexColors:true,metalness:.18,roughness:.425,transparent:true
    }))
    this.name='Ettore · cavo del centralino'
    this.visible=false
    this.frustumCulled=false
    const n=(steps+1)*sides
    const index=[],colors=[]
    for(let i=0;i<=steps;i++){
      const c=i<20&&i%4<2?.13:i===flex?.29:.027
      for(let j=0;j<sides;j++){
        colors.push(c,c,c)
        if(!i)continue
        const a=i*sides+j,b=i*sides+(j+1)%sides
        index.push(a-sides,b-sides,b,a-sides,b,a)
      }
    }
    for(const a of ['normal','position']){
      this.geometry.setAttribute(a,new Float32BufferAttribute(n*3,3).setUsage(DynamicDrawUsage))
    }
    this.geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
    this.geometry.setIndex(index)
  }
  hold(actor:Player,item:Mesh){
    const f=actor.frame,j=actor.joints.wristR
    item.geometry=this.phone
    item.scale.setScalar(f.scale.y)
    item.position.set(.034,-.082,.002).applyQuaternion(j.q).add(j.p)
      .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    item.quaternion.copy(f.quaternion).multiply(j.q)
  }
  fall(item:Mesh,t:number,deck:number,quiet:number){
    const h=item.position.y-deck
    const duration=Math.sqrt(max(.02,h-.033*item.scale.y)/4.905)
    const air=min(t,duration),after=t-air
    const roll=ramp(air,duration*.18,duration)
    const settle=ramp(after,0,.32)
    item.quaternion.slerp(ground,roll)
    item.rotateX(.48*roll-.22*settle)
    item.position.x-=.24*air+.045*settle
    item.position.z+=.51*air+.17*settle
    const rebound=quiet*.033*max(0,1-Math.pow((after-.078)/.078,2))
    const y=h-4.905*air*air
    if(y<.29){
      // Inverse support map on the exact caps. No disc can disappear
      // beneath the floor when a low frame rate skips the bounce.
      const a=this.axis.copy(up).applyQuaternion(this.tilt.copy(item.quaternion).invert())
      const pos=this.phone.attributes.position
      let bottom=0
      for(let i=0;i<pos.count;i++)bottom=min(bottom,a.x*pos.getX(i)+a.y*pos.getY(i)+a.z*pos.getZ(i))
      item.position.y=deck+max(y,-bottom*item.scale.y)+rebound
    }else item.position.y=deck+y
  }
  draw(actor:Player,p:Pose,item:Mesh,u:number,dead:boolean,deck:number){
    this.visible=true
    this.material.opacity=p.opacity
    const neck=actor.joints.cervical,f=actor.frame
    const torque=dead?ramp(u,-.257,.026):0
    const freed=dead?0:ramp(u,-.039,.627)
    const width=.073-.017*torque+.034*freed
    const from=this.path[0].set(.019,0,-.124).multiply(item.scale).applyQuaternion(item.quaternion).add(item.position)
    const end=this.path[flex]
    const axis=this.axis.set(0,0,-1).applyQuaternion(item.quaternion)
    const fall=dead?0:ramp(u,.43,1.26)
    const withdraw=freed*.99
    const start=-PI*.57
    // On release the split ends peel around the outside of his collar.
    // The part free of his shoulder then follows the handset to the deck.
    for(let i=0;i<=loop;i++){
      const fwd=i/loop,angle=start+TAU*(1.16-withdraw)*fwd
      const x=width*sin(angle),z=.003+(width+.005)*cos(angle)
      const point=this.path[flex+i].set(x,.044+.022*fwd,z)
        .applyQuaternion(neck.q).add(neck.p).multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
      point.x-=.31*freed+.14*fall
      point.z+=.49*freed+.135*fall
      point.y+=(deck+.014-point.y)*fall
    }
    // A stranded telephone lead with a visibly wound middle. The spring
    // stretches axially under the load, so its windings have fixed count.
    this.collar.copy(from).addScaledVector(axis,.115)
    const distance=end.distanceTo(from)
    const sag=(.158+.078*(1-torque))*(1-ramp(distance,.46,1.73))
    const reach=dead?.23:.22
    const lateral=this.normalAxis.subVectors(end,from).normalize()
    const out=this.tangent.crossVectors(lateral,up)
    if(out.lengthSq()<.001)out.copy(xAxis)
    out.normalize()
    const cross=this.bitangent.crossVectors(out,lateral)
    for(let i=1;i<flex;i++){
      const t=i/flex,b=1-t,w=b*b*t*3,k=b*t*t*3
      const point=this.path[i].copy(from).multiplyScalar(b*b*b)
        .addScaledVector(this.collar,w).addScaledVector(end,k+t*t*t)
      point.x-=reach*k
      point.y-=sag*(k+.75*w)
      point.z+=.33*k
      const r=.012*span(t,.07,.159,.74,.876)*(1-.44*torque)
      point.addScaledVector(out,r*cos(t*TAU*23)).addScaledVector(cross,r*sin(t*TAU*23))
      point.y=max(deck+.011,point.y)
    }
    this.sweep()
  }
  private sweep(){
    const {position,normal}=this.geometry.attributes
    const a=this.normalAxis.copy(up),b=this.bitangent,dir=this.tangent,v=this.sample
    for(let i=0;i<=steps;i++){
      const p=this.path[i],radius=i<18?.0063:i<flex?.0047:.0061
      dir.subVectors(this.path[min(i+1,steps)],this.path[max(i-1,0)]).normalize()
      if(Math.abs(a.dot(dir))>.995)a.copy(Math.abs(dir.x)<.75?xAxis:zAxis)
      b.crossVectors(dir,a).normalize()
      a.crossVectors(b,dir)
      for(let j=0;j<sides;j++){
        const idx=i*sides+j
        v.copy(a).multiplyScalar(ringCos[j]).addScaledVector(b,ringSin[j])
        normal.setXYZ(idx,v.x,v.y,v.z)
        position.setXYZ(idx,p.x+v.x*radius,p.y+v.y*radius,p.z+v.z*radius)
      }
    }
    normal.needsUpdate=position.needsUpdate=true
  }
  dispose(){
    this.geometry.dispose()
    this.material.dispose()
    this.phone.dispose()
  }
}
