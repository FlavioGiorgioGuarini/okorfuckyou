import { Box3, Group, Mesh, Quaternion, SkinnedMesh, Sphere, Vector3 } from 'three'
import { SurfaceLoad } from './faceStress'
import { seatEyes } from './faceAnatomy'
import { clamp, lerp, type P } from './ink'
import { type FacialMaterials, paintSurface } from './faceMaterial'
import { type FacePose } from './faceMotion'
import type { WorldState } from '../world'

const forward=new Vector3(0,0,1)
const eyeAxis=new Vector3()
const scratch=new Vector3()
type SurfaceSite={index:number,triangle?:[number,number,number,number]}
// Index the projected triangles once. A cold expression can pin over a
// hundred sites. Scanning the whole face for each one stalls the first cue.
const restPositions=new WeakMap<object,import('three').BufferAttribute>()
const strips=new WeakMap<object,number[][]>()
const strip=(y:number)=>clamp(Math.floor(30*y)+32,0,63)
function candidates(mesh:SkinnedMesh,y:number){
  const geom=mesh.geometry
  let rows=strips.get(geom)
  if(!rows){
    rows=Array.from({length:64},()=>[])
    const index=geom.index,p=restPositions.get(geom)??geom.attributes.position
    const n=index?.count??p.count
    for(let i=0;i<n;i+=3){
      const a=index?.getX(i)??i,b=index?.getX(i+1)??i+1,c=index?.getX(i+2)??i+2
      if(Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<0)continue
      const ay=strip(p.getY(a)),by=strip(p.getY(b)),cy=strip(p.getY(c))
      const upper=Math.max(ay,by,cy)
      for(let j=Math.min(ay,by,cy);j<=upper;j++)rows[j].push(i)
    }
    strips.set(geom,rows)
  }
  return rows[strip(y)]
}
// A mark on the steep, curved forehead must stay on the triangle even if the
// long edges in the light mesh are wider than a staple.
function projectSkin(mesh:SkinnedMesh,x:number,y:number):SurfaceSite{
  const index=mesh.geometry.index,p=restPositions.get(mesh.geometry)??mesh.geometry.attributes.position
  let hit:SurfaceSite|undefined,front=-Infinity
  for(const i of candidates(mesh,y)){
    const a=index?.getX(i)??i,b=index?.getX(i+1)??i+1,c=index?.getX(i+2)??i+2
    const ay=p.getY(a),by=p.getY(b),cy=p.getY(c)
    if(y<Math.min(ay,by,cy)||y>Math.max(ay,by,cy))continue
    const ax=p.getX(a),bx=p.getX(b),cx=p.getX(c)
    if(x<Math.min(ax,bx,cx)||x>Math.max(ax,bx,cx))continue
    const den=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
    if(Math.abs(den)<1e-10)continue
    const u=((x-ax)*(cy-ay)-(cx-ax)*(y-ay))/den
    const v=((bx-ax)*(y-ay)-(x-ax)*(by-ay))/den
    if(u<0||v<0||u+v>1)continue
    const z=p.getZ(a)*(1-u-v)+p.getZ(b)*u+p.getZ(c)*v
    if(z>front){
      hit={index:a,triangle:[b,c,u,v]}
      front=z
    }
  }
  if(hit)return hit
  // At a silhouette (or an open socket), clamp to the skin instead of
  // extending an unattached cut over the void.
  let nearest=Infinity,k=0
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    if(z<0)continue
    const score=(p.getX(i)-x)**2+(p.getY(i)-y)**2-.0001*z
    if(score<nearest){nearest=score;k=i}
  }
  return {index:k}
}
// Sculpt small secondary volumes onto existing relative shape keys before GPU
// upload. Both the CPU attachment solver and rendering see identical positions.
const sculpted=new WeakSet<object>()
function deepen(mesh:SkinnedMesh){
  const geom=mesh.geometry
  if(sculpted.has(geom))return
  sculpted.add(geom)
  const pos=geom.attributes.position,keys=geom.morphAttributes.position!,dict=mesh.morphTargetDictionary!
  const inside=new Set<number>(mesh.userData.zones.cavity)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    if(inside.has(i)){
      // The floor follows the condyle. Its third ring used to rise in front of
      // the lower central roots, leaving two disconnected dots in an open jaw.
      if(y<-.457&&z>.288&&z<.629){
        const open=keys[dict.AU26_Drop]
        const follow=.087*Math.exp(-(((z-.431)/.163)**2+((y+.554)/.089)**2+(x/.321)**2))
        open.setY(i,open.getY(i)-follow)
      }
      continue
    }
    if(z<.09)continue
    const a=Math.abs(x),sign=x>0?1:-1,side=x>0?'_R':'_L'
    const patch=(u:number,v:number,w:number,h:number)=>Math.exp(-(((a-u)/w)**2+((y-v)/h)**2))
    const cheek=patch(.546,-.191,.193,.153)
    const pin=patch(.689,.34,.119,.149)
    const socket=patch(.399,.093,.198,.051)
    const crease=patch(.469,-.185,.157,.045)
    pos.setZ(i,z+.017*socket-.039*pin+.014*crease)
    const pull=(action:string,dx:number,dy:number,dz:number)=>{
      const m=keys[dict[action+side]]
      m.setXYZ(i,m.getX(i)+dx*sign,m.getY(i)+dy,m.getZ(i)+dz)
    }
    pull('AU22_Funnel',.114*cheek,.012*cheek,.189*cheek)
    pull('AU14_Dimple',-.045*cheek,.016*cheek,-.066*cheek)
    pull('AU38_Flare',.022*patch(.143,-.154,.093,.055),0,0)
    pull('SplitTemple',-.033*pin,-.023*pin,-.046*pin)
    pull('AU07_Squint',0,.009*socket,.011*socket)
  }
  geom.computeVertexNormals()
}

export class FacialRig {
  readonly skin:SkinnedMesh
  readonly sockets:P[]=[]
  private anchors:Record<string,number[]>
  private curves=new Map<string,P[]>()
  private sites=new Map<string,SurfaceSite>()
  private posedPins=new Map<number,Vector3>()
  private sampled=new Set<number>()
  private rest=new Map<string,Quaternion>()
  private touched=new Set<string>()
  private pose?:FacePose
  private condyle:Vector3
  private readonly tension:SurfaceLoad
  private normalized:Record<string,number[]|undefined>={}

  constructor(readonly root:Group,materials:FacialMaterials|null){
    this.skin=root.getObjectByName('Maschera') as SkinnedMesh
    if(!this.skin?.isSkinnedMesh || this.skin.morphTargetInfluences?.length!==60)
      throw Error('Rig facciale non compatibile')
    deepen(this.skin)
    restPositions.set(this.skin.geometry,this.skin.geometry.attributes.position.clone() as import('three').BufferAttribute)
    this.tension=new SurfaceLoad(this.skin)
    this.condyle=this.bone('Jaw').position.clone()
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
    seatEyes(this.root,this.skin.userData.lod,materials?.parts.Cornee)
    for(const b of this.skin.skeleton.bones)this.rest.set(b.name,b.quaternion.clone())
  }

  private bone(name:string){return this.skin.skeleton.getBoneByName(name)!}

  apply(s:WorldState,p:FacePose,actions:Record<string,number>,camera:Vector3){
    this.touched.clear()
    this.sampled.clear()
    this.tension.update(p.tissue,p.strain,p.jaw)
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
    this.pose=p
    mouth.position.copy(this.condyle)
    mouth.position.x+=.006*p.act.side
    mouth.position.z+=p.act.push-.006*p.act.chew
    mouth.rotation.set(.332*p.jaw+.004*p.tremor,.014*p.asym*p.jaw+.022*p.act.side,.009*p.tremor+.012*p.act.side)
    const curl=clamp((speech?.tongue??0)+p.act.tongue)
    this.bone('TongueBase').rotation.set(.105*p.jaw-.166*curl,.044*p.asym+.128*p.act.side,0)
    const lag=s.event&&s.event.age>s.event.impact&&!s.reduced
      ?.119*Math.sin((s.event.age-s.event.impact)*23)*Math.exp(-6.9*(s.event.age-s.event.impact)):0
    this.bone('TongueTip').rotation.set(-.193*curl-.089*p.act.tip+.018*p.breath+lag,.089*p.tremor+.092*p.act.side,.043*p.asym)
    this.retarget(camera)
    this.root.updateMatrixWorld(true)
  }

  retarget(camera:Vector3){
    const p=this.pose
    if(!p)return
    for(const [index,name] of ['L','R'].entries()){
      const dir=2*index-1, bone=this.bone('Eye_'+name)
      const target=eyeAxis.copy(camera).sub(bone.position).normalize()
      target.x+=(p.eyeX+p.act.look[index]+dir*.043*p.warp)*(1-p.fixation)
      target.y+=(p.eyeY+dir*(.034*p.warp+.009*p.twitch))*(1-p.fixation)
      target.normalize()
      bone.quaternion.setFromUnitVectors(forward,target).multiply(this.rest.get(bone.name)!)
      const pupil=this.bone('Pupil_'+name)
      const pupilScale=clamp(p.pupil+p.act.pupil[index]+dir*.071*p.warp,.62,1.53)
      pupil.scale.set(pupilScale,pupilScale,1)
      const center=scratch.copy(target).multiplyScalar(.223).add(bone.position)
      this.sockets[index]=[center.x,center.y,center.z]
    }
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

  private pin(index:number){
    let point=this.posedPins.get(index)
    if(!point)this.posedPins.set(index,point=new Vector3())
    if(!this.sampled.has(index)){
      this.skin.getVertexPosition(index,point)
      this.sampled.add(index)
    }
    return point
  }

  onSkin(id:string,x:number,y:number,dz:number):P{
    let site=this.sites.get(id)
    if(!site){
      site=projectSkin(this.skin,x,y)
      this.sites.set(id,site)
    }
    const a=this.pin(site.index)
    if(!site.triangle)return [a.x,a.y,a.z+dz]
    const [j,k,u,v]=site.triangle,b=this.pin(j),c=this.pin(k),w=1-u-v
    return [w*a.x+u*b.x+v*c.x,w*a.y+u*b.y+v*c.y,w*a.z+u*b.z+v*c.z+dz]
  }

  release(){
    this.root.traverse(n=>{
      if(n instanceof Mesh)n.geometry.dispose()
      if(n instanceof SkinnedMesh)n.skeleton.dispose()
    })
    this.root.removeFromParent()
  }
}
