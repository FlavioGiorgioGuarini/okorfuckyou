import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Matrix4,Mesh,PerspectiveCamera,Ray,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {BrunoPress} from '../src/art/brunoPress'
import {RailTravel} from '../src/art/placePlan'
import {witnessLens} from '../src/art/witnessLens'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

// Keep separate envelopes for the moving dies, the two shoes and their
// upper rails and the scored plate. In particular the face is not inside
// the solid swept by the dies. Measure the actual deformed vertices.
function envelope(press:BrunoPress){
  const {position:p,color}=press.geometry.attributes
  const boxes=Array.from({length:7},()=>new Box3())
  let stain=0
  const v=new Vector3()
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    const side=Number(v.x>0)
    const plate=v.y>1.74&&v.z<.12
    const piece=plate?6:v.y>1.44?4+side:Math.abs(v.x)>.256?2+side:side
    boxes[piece].expandByPoint(v)
    stain=Math.max(stain,color.getX(i)-color.getY(i))
  }
  for(const b of boxes)assert.ok(!b.isEmpty())
  return {boxes,gap:boxes[1].min.x-boxes[0].max.x,fold:boxes[5].min.x,stain}
}

const face=new Triangle(),bounds=new Box3(),matrix=new Matrix4()
const points:Vector3[]=[]
function verify(mesh:Mesh,toTray:Matrix4,boxes:Box3[],label:string){
  const {attributes,index}=mesh.geometry
  matrix.multiplyMatrices(toTray,mesh.matrixWorld)
  for(let i=0;i<attributes.position.count;i++){
    const p=points[i]??=new Vector3()
    mesh.getVertexPosition(i,p).applyMatrix4(matrix)
  }
  for(let i=0;i<index!.count;i+=3){
    face.a=points[index!.getX(i)]
    face.b=points[index!.getX(i+1)]
    face.c=points[index!.getX(i+2)]
    if(Math.max(face.a.y,face.b.y,face.c.y)<1.25)continue
    bounds.makeEmpty().expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c)
    for(let k=0;k<boxes.length;k++){
      const b=boxes[k]
      if(bounds.intersectsBox(b)&&b.intersectsTriangle(face))assert.fail(label+' pezzo '+k+' '+mesh.name)
    }
  }
}

test('Bruno · chiusura sul colpo, piega permanente, volto e cartellino liberi',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),cam=new PerspectiveCamera(65,16/9,.055,41),rail=new RailTravel()
  await cast.ready
  const ids=draw(0,0n)
  activate(ids)
  const slot=ids.indexOf('V078'),actor=cast.people[slot]
  const press=cast.getObjectByName('Pressa_Bruno')
  assert.ok(press instanceof BrunoPress)
  const inv=new Matrix4(),eye=new Vector3(),ray=new Ray(),hit=new Vector3()
  let samples=0,rays=0
  try{
    for(const reduced of [false,true])for(const mode of ['death','rescue','play']){
      const dead=mode==='death',play=mode==='play'
      for(let i=-16;i<=96;i+=dead&&!reduced?1:4){
        const at=i/60
        const s=frame(play?'play':'result',slot,dead?1<<slot:0,(play?1.5:reactionTiming(slot,dead))+at)
        s.reduced=reduced
        cast.draw(s,undefined,cam,rail)
        actor.frame.updateMatrixWorld(true)
        press.updateWorldMatrix(true,false)
        assert.ok(press.parent!.visible&&press.parent!.parent!.visible)
        inv.copy(press.matrixWorld).invert()
        const {boxes,gap,fold,stain}=envelope(press)
        assert.ok(gap>=.01199)
        if(!dead||at<=-.21)assert.ok(gap>.307&&fold>.269)
        if(!dead||at<=0)assert.equal(stain,0)
        if(dead&&(i===0||at>=.10))assert.ok(gap<.01201)
        if(dead&&at>=.17)assert.ok(stain>.3&&fold<.253)
        if(witnessLens(s,cam,actor)){
          for(const x of [-.03,0,.03]){
            actor.joints.head.bone.localToWorld(eye.set(x,.114,.098)).applyMatrix4(inv)
            ray.origin.copy(cam.position).applyMatrix4(inv)
            ray.lookAt(eye)
            for(const b of boxes){
              if(ray.intersectBox(b,hit))assert.ok(ray.origin.distanceTo(hit)>ray.origin.distanceTo(eye))
            }
            rays++
          }
        }
        const tag=cast.getObjectByName('tag')
        assert.ok(tag instanceof Mesh)
        tag.updateWorldMatrix(true,false)
        const label=mode+' '+at+' ridotto '+reduced
        // Reserve room for the live surface relief on the skinned mesh.
        for(const box of boxes)box.expandByScalar(.009)
        for(const mesh of [actor.body,...actor.outfit,tag])verify(mesh,inv,boxes,label)
        samples++
      }
    }
    assert.ok(rays>60)
    t.diagnostic(JSON.stringify({samples,rays}))
  }finally{cast.release();activate(draw(0,0n))}
})
