import { Box3, Group, Mesh, Quaternion, SkinnedMesh, Sphere, Vector3 } from 'three'
import { clamp, lerp, type P } from './ink'
import { type FacialMaterials, paintSurface } from './faceMaterial'
import { type FacePose } from './faceMotion'
import type { WorldState } from '../world'

const forward=new Vector3(0,0,1)
const eyeAxis=new Vector3()
const scratch=new Vector3()
type SurfaceSite={index:number,offset:P}

export class FacialRig {
  readonly skin:SkinnedMesh
  readonly sockets:P[]=[]
  private anchors:Record<string,number[]>
  private curves=new Map<string,P[]>()
  private sites=new Map<string,SurfaceSite>()
  private rest=new Map<string,Quaternion>()
  private touched=new Set<string>()
  private normalized:Record<string,number[]|undefined>={}

  constructor(readonly root:Group,materials:FacialMaterials|null){
    this.skin=root.getObjectByName('Maschera') as SkinnedMesh
    if(!this.skin?.isSkinnedMesh || this.skin.morphTargetInfluences?.length!==60)
      throw Error('Rig facciale non compatibile')
    this.anchors=this.skin.userData.anchors
    for(const [name,indices] of Object.entries(this.anchors)){
      this.curves.set(name,indices.map(()=>[0,0,0]))
      if(name.includes('Eye')||name.includes('Brow')) continue
      const axis=indices.map(i=>this.skin.geometry.attributes.position.getX(i))
      const half=(axis.at(-1)!-axis[0])*.5
      this.normalized[name]=axis.map(x=>.5+.5*x/half)
    }
    root.traverse(node=>{
      if(node instanceof SkinnedMesh) {
        node.frustumCulled=false
        node.castShadow=['Maschera','Gengive','Denti'].includes(node.name)
        node.receiveShadow=node.name!=='Pupille'
        node.boundingSphere=new Sphere(new Vector3(),1.72)
        node.boundingBox=new Box3(new Vector3(-1.3,-1.62,-1),new Vector3(1.3,1.3,1))
        if(materials){
          const mat=materials.parts[node.name]
          if(!mat)throw Error('Superficie sconosciuta '+node.name)
          for(const old of Array.isArray(node.material)?node.material:[node.material])old.dispose()
          paintSurface(node)
          node.material=mat
        }
      }
    })
    for(const b of this.skin.skeleton.bones)this.rest.set(b.name,b.quaternion.clone())
  }

  private bone(name:string){return this.skin.skeleton.getBoneByName(name)!}

  apply(s:WorldState,p:FacePose,actions:Record<string,number>,camera:Vector3){
    this.touched.clear()
    const dict=this.skin.morphTargetDictionary!, weights=this.skin.morphTargetInfluences!
    for(const key in actions)weights[dict[key]]=actions[key]
    // A blink is solved last. In a squint the moving eyelid already covers part
    // of the eye. Limit closure at first contact instead of intersecting both edges.
    for(const side of ['L','R']){
      const k=dict['AU43_Blink_'+side]
      if(weights[k]<.42)continue
      const upper=this.anchors['EyeHigh'+side],lower=this.anchors['EyeLow'+side]
      const pos=this.skin.geometry.attributes.position
      const deltas=this.skin.geometry.morphAttributes.position!
      for(let j=1;j<upper.length-1;j++){
        const a=upper[j],b=lower[j]
        let gap=pos.getY(a)-pos.getY(b)
        for(let i=0;i<weights.length;i++)if(i!==k && weights[i]>0)
          gap+=weights[i]*(deltas[i].getY(a)-deltas[i].getY(b))
        const displacement=deltas[k].getY(b)-deltas[k].getY(a)
        if(displacement>.001)weights[k]=Math.min(weights[k],clamp((gap-.002)/displacement))
      }
    }
    const mouth=this.bone('Jaw')
    const speech=s.reaction
    // FK in radians. A smaller posterior excursion keeps the lower incisors behind the lip.
    mouth.rotation.set(.332*p.jaw+.004*p.tremor,.014*p.asym*p.jaw,.009*p.tremor)
    const curl=speech?.tongue??0
    this.bone('TongueBase').rotation.set(.105*p.jaw-.175*curl,.044*p.asym,0)
    this.bone('TongueTip').rotation.set(-.231*curl+.018*p.breath,.089*p.tremor,.043*p.asym)
    for(const [index,name] of ['L','R'].entries()){
      const dir=2*index-1, bone=this.bone('Eye_'+name)
      const target=eyeAxis.copy(camera).sub(bone.position).normalize()
      target.x+=p.eyeX+dir*.043*p.warp
      target.y+=p.eyeY+dir*(.034*p.warp+.009*p.twitch)
      target.normalize()
      bone.quaternion.setFromUnitVectors(forward,target).multiply(this.rest.get(bone.name)!)
      const pupil=this.bone('Pupil_'+name)
      const pupilScale=clamp(p.pupil+dir*.071*p.warp,.62,1.28)
      pupil.scale.set(pupilScale,pupilScale,1)
      const center=scratch.copy(target).multiplyScalar(.223).add(bone.position)
      this.sockets[index]=[center.x,center.y,center.z]
    }
    this.root.updateMatrixWorld(true)
  }

  curve(name:string){
    const row=this.curves.get(name)!
    if(!this.touched.has(name)){
      const indices=this.anchors[name]
      for(let i=0;i<row.length;i++){
        this.skin.getVertexPosition(indices[i],scratch)
        scratch.toArray(row[i])
      }
      this.touched.add(name)
    }
    return row
  }

  at(name:string,u:number):P{
    const row=this.curve(name),axis=this.normalized[name],f=clamp(u)
    if(axis){
      let j=0
      while(j<axis.length-2&&axis[j+1]<f)j++
      return lerp(row[j],row[j+1],clamp((f-axis[j])/(axis[j+1]-axis[j])))
    }
    const a=f*(row.length-1),i=Math.min(Math.floor(a),row.length-2)
    return lerp(row[i],row[i+1],a-i)
  }

  /** Cache a skin-space attachment on the nearest point of the undeformed outer shell. */
  onSkin(id:string,x:number,y:number,dz:number):P{
    let site=this.sites.get(id)
    if(!site){
      const base=this.skin.geometry.attributes.position
      let nearest=Infinity,index=0
      for(let i=0;i<base.count;i++){
        const z=base.getZ(i)
        if(z<.13)continue
        const score=(base.getX(i)-x)**2+(base.getY(i)-y)**2-.002*z
        if(score<nearest){nearest=score;index=i}
      }
      site={index,offset:[x-base.getX(index),y-base.getY(index),dz]}
      this.sites.set(id,site)
    }
    this.skin.getVertexPosition(site.index,scratch)
    return [scratch.x+site.offset[0],scratch.y+site.offset[1],scratch.z+site.offset[2]]
  }

  release(){
    this.root.traverse(n=>{
      if(n instanceof Mesh)n.geometry.dispose()
      if(n instanceof SkinnedMesh)n.skeleton.dispose()
    })
    this.root.removeFromParent()
  }
}
