import { Group, Quaternion, Vector3, type DataTexture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { WorldState } from '../world'
import { Tissues } from './faceDetails'
import { FacialMaterials } from './faceMaterial'
import { facePose, facialActions } from './faceMotion'
import { FacialRig } from './faceRig'

export function faceLod(s:WorldState) {
  const close=s.phase==='intro'||s.phase==='ending'||s.phase==='result'
  return s.quality>=(close?.69:.79)?0:s.quality>=(close?.53:.63)?1:2
}

/** Every LOD shares the same FK, gaze target, expressions and anatomical attachments. */
export class Mask extends Group {
  readonly ready:Promise<void>
  get anchors(){return this.tissues.anchors}
  private readonly materials=new FacialMaterials()
  private readonly tissues:Tissues
  private readonly inverse=new Quaternion()
  private readonly target=new Vector3()
  private readonly gravity=new Vector3()
  private readonly rigs:FacialRig[]=[]
  private closed=false

  constructor(noise:DataTexture){
    super()
    this.tissues=new Tissues(noise,this.materials)
    this.add(this.tissues.mesh)
    this.ready=this.load()
  }

  private async load(){
    const loader=new GLTFLoader()
    const levels=await Promise.allSettled([0,1,2].map(async lod=>{
      const asset=await loader.loadAsync(import.meta.env.BASE_URL+'art/v3/volto-'+lod+'.glb')
      const rig=new FacialRig(asset.scene,this.closed?null:this.materials)
      if(this.closed){rig.release();return}
      rig.root.visible=false
      this.add(rig.root)
      this.rigs[lod]=rig
    }))
    if(!this.closed&&!this.rigs.length)throw Error('Modello del volto non disponibile')
    for(const level of levels)if(level.status==='rejected')console.warn('Livello del volto non disponibile',level.reason)
  }

  draw(s:WorldState){
    const lod=faceLod(s)
    const rig=this.rigs[lod]??this.rigs[1]??this.rigs[2]??this.rigs[0]
    this.tissues.mesh.visible=!!rig
    if(!rig)return
    for(const model of this.rigs)if(model)model.root.visible=model===rig
    const p=facePose(s)
    const zoom=s.phase==='intro'?.26*Math.sin(s.progress*Math.PI):0
    const step=p.approach*(s.reduced?.25:1)
    const bass=s.bass*p.micro
    const r=3.68*(1+.016*p.breath+.021*bass+.095*step+zoom-.23*p.release+.31*p.eruption)
    this.scale.set(.904*r*(1+.017*bass),r*(1-.027*bass),r)
    this.rotation.set(p.pitch,p.yaw,p.roll)
    const rush=p.attack.drive
    const advance=s.phase==='entry'?3.76:1.96
    this.position.set(.079*Math.sin(p.t*.7)*p.micro+.128*p.attack.rattle,.073*Math.sin(p.t*1.21)*p.micro+
      zoom*3.1+p.release*1.1+p.eruption*1.08-.28*rush,-13+.57*step+p.eruption*1.92+rush*advance)
    this.updateMatrixWorld(true)
    this.inverse.copy(this.quaternion).invert()
    this.target.fromArray(s.eye??[0,0,0]).sub(this.position).applyQuaternion(this.inverse).divide(this.scale)
    this.gravity.set(0,-1,0).applyQuaternion(this.inverse)
    this.materials.wounds(p.emotion.cuts,s.deaths+s.saves-1,p.level)
    this.materials.glitch.value.set(.31*p.tearGlitch,s.time*24)
    rig.apply(s,p,facialActions(s,p),this.target)
    this.tissues.draw(rig,s,p,this.gravity)
  }

  release(){
    this.closed=true
    for(const rig of this.rigs)rig?.release()
    this.rigs.length=0
    this.materials.dispose()
    this.tissues.release()
  }
}
