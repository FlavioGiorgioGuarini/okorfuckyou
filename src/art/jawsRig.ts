import {sceneAsset} from '../asset'
import {
  Euler, Group, Plane, Quaternion, SkinnedMesh, Vector3, type PerspectiveCamera,
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import type {WorldState} from '../world'
import type {FacialRig} from './faceRig'
import type {FacePose} from './faceMotion'
import {mix,smooth} from './ink'
import {approach} from './attack'
import {archLoad,wax} from './jawsWet'

const {sin,PI}=Math
const clock=(s:WorldState)=>s.phase==='ending'&&s.deaths===14?24*s.progress:
  s.event?.kind==='reverse'?s.event.age-s.event.impact:undefined

// The old facial skin terminates in a shallow blind pouch. Keep the lip,
// commissures and wet line. Push the unseen backstop behind the new pharynx.
function makeRoom(rig:FacialRig){
  const {color,position:pos}=rig.skin.geometry.attributes
  for(const i of rig.skin.userData.zones.cavity as number[]){
    // Let the vestibular lining catch weak reflected light where the cheek
    // meets the gum. The recessed rear wall stays occluded.
    const pale=.024+.129*smooth((pos.getZ(i)-.12)/.39)
    if(color)color.setXYZ(i,pale,pale,pale)
    const k=smooth((.49-pos.getZ(i))/.23)
    if(!k)continue
    // A flat setback can emerge through the occiput. Taper around the
    // masseters and slope forward at the mandibular angle.
    const x=pos.getX(i)*(1+.18*k)
    const y=pos.getY(i)+k*(pos.getY(i)>-.43?.063:-.079)
    const back=-.428+.67*x*x+.49*(y+.388)**2+.34*Math.max(0,-y-.46)
    pos.setXYZ(i,x,y,Math.max(back,pos.getZ(i)-.61*k))
  }
  pos.needsUpdate=true
  if(color)color.needsUpdate=true
  for(const part of ['Gengive','Lingua','Denti']){
    const child=rig.root.getObjectByName(part)
    if(child)child.visible=false
  }
}

let source:Promise<Group>|undefined
let users=0
export class Jaws extends Group{
  readonly ready:Promise<void>
  private readonly wet=wax()
  private readonly patrons=new WeakSet<FacialRig>()
  private readonly localEye=new Vector3()
  private readonly orientation=new Quaternion()
  private readonly turn=new Euler()
  private mesh?:SkinnedMesh
  private closed=false
  private openness=0
  private root?:Group

  constructor(reflected:boolean,asset?:Promise<Group>){
    super()
    // The title can draw the corridor while other models are streaming.
    // Display neither an unattached jaw nor a bind pose during that interval.
    this.visible=false
    if(reflected)this.wet.clippingPlanes=[new Plane(new Vector3(0,1,0),3.72)]
    users++
    source??=asset??sceneAsset(new GLTFLoader(),import.meta.env.BASE_URL+'art/v5/jaws.glb').then(a=>a.scene)
    this.ready=source.then(original=>{
      if(this.closed)return
      const root=clone(original) as Group
      const mesh=root.getObjectByName('Fauci') as SkinnedMesh
      if(!mesh?.isSkinnedMesh||mesh.morphTargetInfluences?.length!==2||!mesh.geometry.attributes._surface)
        throw Error('Rig delle fauci non compatibile')
      mesh.material=this.wet
      mesh.frustumCulled=false
      this.mesh=mesh
      this.root=root
      this.add(root)
    })
  }
  pose(s:WorldState,p:FacePose){
    const t=clock(s)
    if(t===undefined)return
    const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
    // Where the upper and lower teeth meet, the lip lags the condyle.
    const close=ramp(s.reduced?-.61:-.123,-.004)
    const gasp=ramp(.12,2.38)
    const passage=ramp(5.1,7.19)
    const second=ramp(11.9,13.16)*(1-ramp(14.82,16.91))
    const cycle=.131+.436*gasp+.328*passage-.79*second+.032*sin(3.1*t)
    p.jaw=mix(p.jaw,cycle,close)
    p.act.lip+=.43*close*(1-ramp(.16,.68))+.34*second
    p.act.tongue*=1-.76*passage
  }

  apply(s:WorldState,p:FacePose,rig:FacialRig){
    const mesh=this.mesh
    if(!mesh)return
    this.visible=true
    if(!this.patrons.has(rig)){
      makeRoom(rig)
      this.patrons.add(rig)
    }
    for(const bone of mesh.skeleton.bones){
      const live=rig.skin.skeleton.getBoneByName(bone.name)!
      bone.position.copy(live.position)
      bone.quaternion.copy(live.quaternion)
    }
    const t=clock(s)
    const impact=s.event?.kind==='bite'?s.event.age-s.event.impact:-1
    const chip=Number(p.focus.chip)
    const u=this.wet.uniforms
    u.clock.value=s.reduced?0:s.time
    u.gape.value=this.openness=p.jaw
    u.drag.value.set(...archLoad(p.jaw,impact,s.reduced))
    u.gravity.value.set(0,-1,0)
    if(this.parent)u.gravity.value.applyQuaternion(this.orientation.copy(this.parent.quaternion).invert())
    u.blood.value=s.deaths===0?0:.24+.76*s.deaths/14
    u.chip.value=mesh.morphTargetInfluences![0]=chip
    u.shard.value=s.reduced?-1:impact
    u.exposure.value=t===undefined?0:smooth((t-4)/3)
    const swallow=t===undefined?.27*p.act.chew:
      smooth((t-5.31)/1.77)*(1-.59*smooth((t-8.85)/1.06))+.55*smooth((t-11.82)/.92)
    mesh.morphTargetInfluences![1]=swallow
  }

  look(local:Vector3){
    this.wet.uniforms.eye.value.copy(local)
  }

  // One camera remains in the same cranial coordinate system from the
  // approach through the damaged right incisor to the inner enamel face.
  frame(head:Group,s:WorldState,cam:PerspectiveCamera){
    const bite=s.event?.kind==='bite'
    const t=clock(s)
    if(t===undefined&&!bite)return
    const u=t??s.event!.age-s.event!.impact
    const p=cam.projectionMatrix.elements
    let amount=1,fov=65
    if(t!==undefined&&t>=17.45){
      this.localEye.set(head.position.x+.073*sin(t*1.25),head.position.y-.12,head.position.z+2.36)
      const follow=smooth((t-19.5)/4.35)
      this.orientation.setFromEuler(this.turn.set(.036+(8*PI/180)*follow,PI,0,'XYZ'))
    }else{
      const k=(a:number,b:number)=>smooth((u-a)/(b-a))
      if(bite)amount=approach(s.event!).reach*(s.reduced?.42:1)
      else if(s.event?.kind==='reverse')amount=k(s.reduced?-.94:-s.event.rush,0)
      const advance=k(5.16,9.49)
      const rotation=k(9.4,12.53)
      const pull=k(.11,2.27)
      const mouth=.454+.089*this.openness
      const gaze=k(7.39,8.94)*(1-rotation)
      const angle=.019*sin(2.1*u)+.173*gaze
      const y=-mouth+.013-.017*advance+.031*rotation+.057*gaze
      const x=(bite?.124:.023)+.032*sin(.81*u)-.04*rotation
      const z=bite?(s.reduced?1.39:1.034):.941+.154*pull-.762*advance-.029*rotation
      this.localEye.set(x,y,z)
      head.localToWorld(this.localEye)
      this.turn.set(angle,(bite?.147:0)-PI*rotation-.062*sin(1.82*u),.023*sin(u), 'YXZ')
      this.orientation.copy(head.quaternion).multiply(this.orientationLocal.setFromEuler(this.turn))
      fov=bite?49:53+23*advance+8*rotation
    }
    if(amount===0)return
    cam.position.lerp(this.localEye,amount)
    cam.quaternion.slerp(this.orientation,amount)
    const focal=1/Math.tan(fov*PI/360)
    p[0]=mix(p[0],focal/cam.aspect,amount)
    p[5]=mix(p[5],focal,amount)
    p[8]*=1-amount
    p[9]*=1-amount
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  private readonly orientationLocal=new Quaternion()
  release(){
    this.closed=true
    this.mesh?.skeleton.dispose()
    this.root?.removeFromParent()
    this.wet.uniforms.pores.value.dispose()
    this.wet.dispose()
    if(--users===0){
      const original=source
      source=undefined
      void original?.then(root=>root.traverse(part=>{
        if(part instanceof SkinnedMesh){
          part.geometry.dispose()
          part.skeleton.dispose()
          part.material.dispose()
        }
      }),()=>{})
    }
  }
}
