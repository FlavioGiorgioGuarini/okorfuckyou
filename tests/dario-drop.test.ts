import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Matrix4,Mesh,Ray,ShaderMaterial,Triangle,PerspectiveCamera,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {otherContacts} from '../src/sound/witness'

// Independent reconstruction of the fingerVolume shader. getVertexPosition
// alone misses the thumb's lead and the curved intermediate phalanges.
const lengths=[.064,.079,.086,.079]
function handVertex(body:SkinnedMesh,i:number,v:Vector3){
  const {finger,position,uv}=body.geometry.attributes,n=finger.getX(i)
  if(n<.5)return body.getVertexPosition(i,v)
  v.fromBufferAttribute(position,i)
  const d=Math.sign(v.x),grip=d>0?1:0,f=body.morphTargetInfluences![grip]
  const m=body.geometry.morphAttributes.position![grip]
  const offset=n>4.5?-.14:.09-.027*n
  let close=Math.min(1,Math.max(0,f+4*f*(1-f)*(.023-offset-.056*finger.getY(i))))
  if(grip===0&&n>4.5)close=Math.max(close,(body.material as ShaderMaterial).uniforms.thumbHold.value)
  v.x+=close*m.getX(i)
  v.y+=close*m.getY(i)
  v.z+=close*m.getZ(i)
  if(n<4.5){
    const t=uv.getY(i),length=lengths[n-1],sweep=.51+2.59*close
    const arc=(length+(.0775-length)*close)/sweep
    const phase=t*sweep,base=d*(.225+(Math.cos(.51*t)-1)*length/.51)
    const radius=(position.getX(i)-base)/Math.cos(.51*t)
    const web=Math.max(0,1-t/.143)
    const x=d*(.225-.002*close+(Math.cos(phase)-1)*arc)+radius*Math.cos(phase)
    const y=.766-Math.sin(phase)*(arc+d*radius)+.009*web*web*(3-2*web)
    const a=Math.max(0,(close-.71)/.29),mix=a*a*(3-2*a)
    v.x=x+(v.x-x)*mix
    v.y=y+(v.y-y)*mix
  }
  return body.applyBoneTransform(i,v)
}

// Test the actual bevels, open jaws, faceted grip and hollow torus.
// forge() joins closed solids by colour without welding their surfaces.
const sections=new Map([[525,'testa'],[240,'manico'],[397,'anello'],[93,'fascia'],[590,'tacche']])
const closest=new Vector3()
const ray=new Ray(new Vector3(),new Vector3(.613,.271,1).normalize())
const segment=new Ray(),contact=new Vector3(),sample=new Vector3()
const box=new Box3()
function bounds(t:Triangle,b:Box3){
  return b.makeEmpty().expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c)
}
function crosses(a:Vector3,b:Vector3,face:Triangle){
  segment.origin.copy(a)
  const length=segment.direction.subVectors(b,a).length()
  if(length<1e-8)return false
  segment.direction.divideScalar(length)
  if(!segment.intersectTriangle(face.a,face.b,face.c,false,contact))return false
  const distance=a.distanceTo(contact)
  return distance>1e-7&&distance<length-1e-7
}
function cuts(a:Triangle,b:Triangle){
  return crosses(a.a,a.b,b)||crosses(a.b,a.c,b)||crosses(a.c,a.a,b)
}
class Section{
  bounds=new Box3()
  faces:Triangle[]=[]
  boxes:Box3[]=[]
  gap=Infinity
  instant=0
  vertex=0
  digit=0
  crossing=Infinity
  // A thin bevel can pass between adjacent samples. Test all six
  // edges of close triangle pairs even when no vertex is embedded.
  check(face:Triangle,u:number,index:number,digit:number){
    if(!this.bounds.intersectsBox(box))return
    for(let i=0;i<this.faces.length;i++){
      if(!this.boxes[i].intersectsBox(box))continue
      const other=this.faces[i]
      if(cuts(face,other)||cuts(other,face)){
        this.crossing=Math.min(u,this.crossing)
        // A vertex-only measurement can miss the pad of a thumb
        // folding over a cylindrical surface. Refine cut edges only.
        for(let j=1;j<8;j++){
          this.record(sample.lerpVectors(face.a,face.b,j/8),u,index,digit)
          this.record(sample.lerpVectors(face.b,face.c,j/8),u,index,digit)
          this.record(sample.lerpVectors(face.c,face.a,j/8),u,index,digit)
        }
        break
      }
    }
  }
  record(p:Vector3,u:number,index:number,digit:number){
    const limit=Math.max(0,this.gap)
    if(this.bounds.distanceToPoint(p)>limit)return
    let d2=Infinity,hits=0
    const inside=this.bounds.containsPoint(p)
    ray.origin.copy(p)
    for(const face of this.faces){
      d2=Math.min(d2,face.closestPointToPoint(p,closest).distanceToSquared(p))
      if(inside&&ray.intersectTriangle(face.a,face.b,face.c,false,closest))hits++
    }
    const distance=Math.sqrt(d2)*(hits%2?-1:1)
    if(distance>=this.gap)return
    this.gap=distance
    this.instant=u
    this.vertex=index
    this.digit=digit
  }
}
function profile(item:Mesh){
  const sections3d=new Map(Array.from(sections.values(),key=>[key,new Section()]))
  const {color,position}=item.geometry.attributes
  assert.equal(item.geometry.index,null)
  for(let i=0;i<position.count;i+=3){
    const key=sections.get(Math.round(1000*color.getX(i)))
    assert.ok(key)
    const shape=sections3d.get(key)!
    const tri=new Triangle().setFromAttributeAndIndices(position,i,i+1,i+2)
    shape.faces.push(tri)
    shape.boxes.push(bounds(tri,new Box3()))
    shape.bounds.expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
  }
  for(const section of sections3d.values())assert.ok(section.faces.length)
  return sections3d
}

test('Dario · la chiave lascia la presa senza attraversare dita e polsi a 240 Hz',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  const u0=reactionTiming(1,true),local=new Matrix4()
  const errors:string[]=[]
  try{
    await cast.ready
    const actor=cast.people[1],body=actor.body
    const {skinIndex,finger}=body.geometry.attributes
    const points:Vector3[]=[],index=body.geometry.index!.array
    for(const scale of [1,.974])for(const reduced of [false,true]){
      rail.vertical=scale
      const draw=(u:number)=>{
        const s=frame('result',1,2,u0+u)
        s.reduced=reduced
        cast.draw(s,undefined,camera,rail)
        actor.frame.updateMatrixWorld(true)
      }
      draw(-.15)
      const item=cast.getObjectByName('wrench')
      assert.ok(item instanceof Mesh)
      const hands=['wristR','wristL'].map(name=>{
        const indices=Array.from({length:skinIndex.count},(_,i)=>i)
          .filter(i=>body.skeleton.bones[skinIndex.getX(i)].name===name)
        assert.ok(indices.length>=635)
        const faces:{tri:Triangle,id:number}[]=[]
        for(const i of indices)points[i]=new Vector3()
        for(let i=0;i<index.length;i+=3){
          if(body.skeleton.bones[skinIndex.getX(index[i])].name!==name)continue
          faces.push({tri:new Triangle(points[index[i]],points[index[i+1]],points[index[i+2]]),id:index[i]})
        }
        assert.ok(faces.length>=1100)
        return {name,indices,faces,parts:profile(item)}
      })
      for(let f=-36;f<=84;f++){
        const u=f/240
        draw(u)
        item.updateWorldMatrix(true,false)
        local.copy(item.matrixWorld).invert().multiply(body.matrixWorld)
        for(const {indices,faces,parts} of hands){
          for(const i of indices){
            const v=handVertex(body,i,points[i]).applyMatrix4(local)
            for(const section of parts.values())section.record(v,u,i,finger.getX(i))
          }
          for(const {tri,id} of faces){
            bounds(tri,box)
            if(!item.geometry.boundingBox!.intersectsBox(box))continue
            for(const section of parts.values())section.check(tri,u,id,finger.getX(id))
          }
        }
      }
      const impact=otherContacts('V008',true).filter(c=>c.name==='washer')
      assert.equal(impact.length,1)
      const cue=impact[0].offset
      assert.equal(cue,.777)
      const aboveDeck=(time:number)=>{
        draw(time)
        item.updateWorldMatrix(true,false)
        const pos=item.geometry.attributes.position
        let y=Infinity
        for(let i=0;i<pos.count;i++)y=Math.min(y,closest.fromBufferAttribute(pos,i).applyMatrix4(item.matrixWorld).y)
        return y+3.584*scale
      }
      const label=scale+' '+(reduced?'ridotti':'normale')
      const before=aboveDeck(cue-1/240),landing=aboveDeck(cue),after=aboveDeck(cue+1/240)
      t.diagnostic(label+' · quota al colpo '+(1000*landing).toFixed(3)+' mm a '+cue*1000+' ms')
      if(!(before>.0001&&Math.abs(landing)<1e-5&&Math.abs(after)<1e-5)){
        errors.push(label+' · quota a terra prima/durante/dopo '+[before,landing,after].map(x=>(1000*x).toFixed(3)).join('/')+' mm')
      }
      for(const {name,parts} of hands){
        const report:string[]=[]
        for(const [key,hit] of parts){
          const digit=['palmo','mignolo','anulare','medio','indice','pollice'][hit.digit]
          const crossing=Number.isFinite(hit.crossing)?' · incrocio a '+(1000*hit.crossing).toFixed(2)+' ms':''
          const msg=key+' '+(1000*hit.gap).toFixed(3)+' mm a '+(1000*hit.instant).toFixed(2)+' ms '+digit+' v'+hit.vertex+crossing
          report.push(msg)
          if(!Number.isFinite(hit.gap)||hit.gap<-.00001||crossing)errors.push(label+' '+name+' '+msg)
        }
        t.diagnostic(label+' '+name+' · '+report.join(' · '))
      }
    }
    assert.deepEqual(errors,[])
  }finally{cast.release()}
})
