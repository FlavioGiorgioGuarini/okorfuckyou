import {sceneAsset} from '../asset'
import { Plane, Group, Quaternion, Vector3, type DataTexture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { WorldState } from '../world'
import { Tissues } from './faceDetails'
import { FacialMaterials } from './faceMaterial'
import {approach,reflectionAt} from './attack'
import {ReflectedChain} from './reflectedChain'
import {smooth} from './ink'
import { facePose, facialActions } from './faceMotion'
import { FacialRig } from './faceRig'
import { Jaws } from './jawsRig'

export function faceLod(s:WorldState) {
  const close=s.phase==='scare'||s.phase==='intro'||s.phase==='ending'||s.phase==='result'
  return s.quality>=(close?.69:.79)?0:s.quality>=(close?.53:.63)?1:2
}

/** Every LOD shares the same FK, gaze target, expressions and anatomical attachments. */
export class Mask extends Group {
  readonly ready:Promise<void>
  get anchors(){return this.tissues.anchors}
  get skinTexture(){return this.materials.skinTexture}
  private readonly materials=new FacialMaterials()
  private readonly tissues:Tissues
  private readonly jaws:Jaws
  private readonly mirroredIron?:ReflectedChain
  private readonly inverse=new Quaternion()
  private readonly target=new Vector3()
  private readonly gravity=new Vector3()
  private readonly rigs:FacialRig[]=[]
  private closed=false
  private current?:FacialRig
  private locked?:number

  constructor(noise:DataTexture,private reflected=false){
    super()
    this.tissues=new Tissues(noise,this.materials)
    this.jaws=new Jaws(reflected)
    this.add(this.jaws)
    if(reflected){
      this.mirroredIron=new ReflectedChain()
      this.add(this.mirroredIron)
      const water=new Plane(new Vector3(0,1,0),3.72)
      for(const mat of [this.materials.details,...Object.values(this.materials.parts),this.mirroredIron.material as import('three').Material]){
        mat.clippingPlanes=[water]
        mat.clipShadows=true
      }
    }
    this.add(this.tissues.mesh)
    this.ready=Promise.all([this.load(),this.jaws.ready]).then(()=>{})
  }

  private async load(){
    const loader=new GLTFLoader()
    const levels=await Promise.allSettled([0,1,2].map(async lod=>{
      const [asset]=await Promise.all([
        sceneAsset(loader,import.meta.env.BASE_URL+'art/v3/volto-'+lod+'.glb'),this.jaws.ready
      ])
      const rig=new FacialRig(asset.scene,this.closed?null:this.materials)
      if(this.closed){rig.release();return}
      rig.root.visible=false
      this.add(rig.root)
      this.rigs[lod]=rig
    }))
    await this.materials.ready
    if(!this.closed&&!this.rigs.length)throw Error('Modello del volto non disponibile')
    for(const level of levels)if(level.status==='rejected'&&!this.closed)throw level.reason
  }

  draw(s:WorldState){
    const lock=s.phase==='scare'||s.phase==='ending'&&s.progress<.1
    const lod=lock?(this.locked??=faceLod(s)):faceLod(s)
    if(!lock)this.locked=undefined
    const rig=this.rigs[lod]??this.rigs[1]??this.rigs[2]??this.rigs[0]
    this.tissues.mesh.visible=!!rig
    this.current=rig
    if(!rig)return
    for(const model of this.rigs)if(model)model.root.visible=model===rig
    const p=facePose(s)
    if(!this.reflected)this.jaws?.pose(s,p)
    if(this.reflected){
      const left=s.torn.filter(i=>i<7).length
      const sign=left*2>=s.torn.length?-1:1
      p.micro=0;p.release=0;p.eyeWide=.81
      p.act={...p.act,open:[1,.87],lids:[0,0]}
      p.smile=.73;p.frown=.84;p.split=.76*sign;p.crying=1
      p.eyeX=0;p.eyeY=.09;p.jaw=.38+.25*Math.sin(3*s.time+.4)
      p.strain=.96;p.warp=.19
    }
    const zoom=s.phase==='intro'?.26*Math.sin(s.progress*Math.PI):0
    const step=p.approach*(s.reduced?.25:1)
    const bass=s.bass*p.micro
    const breath=3.68*(1+.016*p.breath+.021*bass+.095*step+.09*zoom-.23*p.release+.31*p.eruption)
    // The cranium has a finite excursion. Ease the final part of inflation
    // before applying rotation, without a change of scale at chain contact.
    const r=breath<=3.76?breath:3.76+.14*Math.tanh((breath-3.76)/.14)
    this.scale.set(.904*r*(1+.017*bass),r*(1-.027*bass),r)
    this.rotation.set(p.pitch,p.yaw,p.roll)
    const rush=p.attack.drive
    const advance=4.31
    this.position.set(.079*Math.sin(p.t*.7)*p.micro+.128*p.attack.rattle,.073*Math.sin(p.t*1.21)*p.micro+
      zoom*.44+p.release*1.1+p.eruption*1.08-.28*rush,-13+.57*step+p.eruption*1.92+rush*advance)
    const e=s.event
    if(e&&e.kind!=='calm'){
      const {reach,prep}=approach(e)
      const k=e.reduced?.18:1
      const w=reach*k,anticipate=prep*k
      switch(e.kind){
        case 'bite': this.rotation.x+=.12*anticipate-.09*w;this.position.x+=.12*w*e.direction;break
        case 'eye':
          this.position.x+=.55*anticipate-.94*w
          this.rotation.y+=.31*anticipate+.18*w
          this.rotation.z-=.24*w
          break
        case 'fall':
          this.position.y+=.77*anticipate+.59*w
          this.rotation.x-=.33*anticipate-.25*w
          this.rotation.z+=.11*e.direction*(w+anticipate)
          break
        case 'plate':
          this.position.x+=.9*w-.25*anticipate
          this.position.y+=.58*w
          this.rotation.z+=.29*w
          break
        case 'palms':this.position.x+=1.05*(anticipate+w);break
        case 'double':
          this.rotation.x+=.04*(anticipate+w);this.position.x-=.51*(anticipate+w)
          break
        case 'reverse':this.rotation.z*=1-.88*(anticipate+w);break
      }
    }
    if(s.phase==='entry'&&!s.reduced){
      const t=s.shotAge??s.time
      this.rotation.y+=.063*smooth((t-4.1)/.4)*(1-smooth((t-5.17)/.73))
    }
    const mirror=this.reflected&&e?.kind==='empty'?reflectionAt(e):undefined
    if(mirror){
      const shot=mirror
      this.scale.set(-.904*shot.radius,shot.radius,shot.radius)
      this.position.set(shot.x,shot.y,shot.z)
      this.rotation.set(shot.pitch,shot.yaw,shot.roll,'YXZ')
      p.frown=.26
      p.eyeWide=1
      p.smile=.34+.66*shot.load
      p.jaw=.14+.74*shot.load
      p.act={...p.act,open:[1,1],lids:[0,0]}
    }else if(this.reflected){
      const t=s.phase==='ending'?s.progress*24:(e?.age??0)-(e?.impact??0)
      const rise=smooth(1+t/(s.reduced?.86:.145))
      const lift=rise*(1-smooth((t-1.11)/3.35))
      const echo=smooth((t-11.53)/1.77)*(1-smooth((t-16.31)/1.93))
      const drift=e?.direction??1
      const scale=1.12+.33*lift-.47*echo
      this.scale.set(-.904*scale,scale,scale)
      this.position.set(-.058+.37*drift*(1-lift)-.51*echo,
       -3.69+2.32*lift+.86*echo-1.54*smooth((t-3.63)/1.51)*(1-echo),
       -5.02+1.93*lift-1.4*echo)
      const empty=s.torn.includes(14)
      this.rotation.set(-.59+.69*lift,.046+.081*Math.sin(s.time),.081*drift-.27*lift,'XYZ')
      if(empty){
        this.position.x+=.39*lift+1.09*echo
        this.rotation.z+=.34*lift-.13*echo
        p.eyeWide=1
        p.jaw=.71*lift+.23*echo
      }
    }
    this.updateMatrixWorld(true)
    this.inverse.copy(this.quaternion).invert()
    this.target.fromArray(s.eye??[0,0,0]).sub(this.position).applyQuaternion(this.inverse).divide(this.scale)
    this.gravity.set(0,-1,0).applyQuaternion(this.inverse)
    this.materials.wounds(p.ruptured,s.deaths+s.saves-1,p.level)
    this.materials.glitch.value.set(p.tearGlitch,s.time*24)
    this.materials.scarFocus?.(p.focus)
    rig.apply(s,p,facialActions(s,p),this.target)
    this.materials.illumination?.(rig,s)
    this.jaws?.apply(s,p,rig)
    this.jaws?.look(this.target)
    this.tissues.draw(rig,s,p,this.gravity)
    if(this.mirroredIron){
      this.mirroredIron.visible=!!mirror
      if(mirror)this.mirroredIron.draw(this.anchors,mirror.load)
    }
  }

  mouthView(s:WorldState,camera:import('three').PerspectiveCamera){
    this.jaws.frame(this,s,camera)
  }

  look(eye:Vector3){
    this.current?.retarget?.(this.worldToLocal(this.target.copy(eye)))
    this.jaws?.look(this.target)
  }

  release(){
    this.closed=true
    this.jaws.release()
    this.mirroredIron?.dispose()
    for(const rig of this.rigs)rig?.release()
    this.rigs.length=0
    this.materials.dispose()
    this.tissues.release()
  }
}
