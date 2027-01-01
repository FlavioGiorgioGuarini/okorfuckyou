import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Vector3,type SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast,custodian} from '../src/art/cast.ts'
import {wardPose} from '../src/art/castBay.ts'
import {fitWrists,fingerVolume} from '../src/art/castWrists.ts'
import {frame} from '../tools/face-scan.ts'

async function actorRig(){
  const raw=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const original=scene.getObjectByName('Ward') as SkinnedMesh
  const rest=original.geometry.attributes.position.clone()
  const grip=original.geometry.morphAttributes.position!.slice(0,2).map(a=>a.clone())
  const indices=original.geometry.index!.array.slice()
  const cast=new Cast(scene)
  await cast.ready
  return {cast,rest,grip,indices}
}

test('Polsi · geometria condivisa, ordine degli indici e contatto invariato per tutte e dieci le dita',async t=>{
  const {cast,rest,grip,indices}=await actorRig()
  try{
    const body=cast.people[1].body
    const g=body.geometry
    assert.ok(cast.people.every(a=>a.body.geometry===g))
    assert.ok((body.material as import('three').ShaderMaterial).vertexShader.includes(fingerVolume))
    assert.deepEqual(g.index!.array.slice(0,indices.length),indices)
    const closed=g.index!.count
    fitWrists(body)
    assert.equal(g.index!.count,closed)
    const {position,normal,finger}=g.attributes
    let deviation=0,count=0
    const old=new Vector3(),next=new Vector3(),v=new Vector3()
    for(let i=0;i<position.count;i++){
      if(finger.getX(i)<.5)continue
      const side=Number(position.getX(i)>0)
      old.fromBufferAttribute(rest,i).add(v.fromBufferAttribute(grip[side],i))
      next.fromBufferAttribute(position,i).add(v.fromBufferAttribute(g.morphAttributes.position![side],i))
      deviation=Math.max(deviation,old.distanceTo(next))
      assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-5)
      count++
    }
    assert.equal(count,1000)
    assert.ok(deviation<5e-8)
    assert.ok(g.index!.array.every(i=>i<position.count))
    t.diagnostic(JSON.stringify({count,deviation,trianglesSinceGLB:(closed-indices.length)/3}))
  }finally{cast.release()}
})

test('Polsi · sezione del carpo sotto carico e polpastrelli arrotondati di Dario e Lea',async t=>{
  const {cast}=await actorRig()
  let narrowest=Infinity,widest=0
  try{
    for(const id of [0,1]){
      const actor=cast.people[id],body=actor.body
      const {skinIndex,position,finger}=body.geometry.attributes
      const wrist=body.skeleton.bones.indexOf(actor.joints.wristL.bone)
      const group=Array.from({length:position.count},(_,k)=>k)
        .filter(k=>skinIndex.getX(k)===wrist)
      const ring=group.filter(k=>finger.getX(k)===0).slice(6*15,7*15)
      assert.equal(ring.length,15)
      const a=new Vector3(),b=new Vector3()
      for(const clock of [0,.45,.82,1,1.31,1.55,2.1,3.8,5.9,6.45,7,7.93,8.36]){
        actor.pose(id===0&&clock>5?custodian(clock,-3.584):wardPose(frame('play',id,1,clock),-3.584))
        actor.frame.updateMatrixWorld(true)
        for(let j=0;j<7;j++){
          body.getVertexPosition(ring[j],a)
          body.getVertexPosition(ring[j+7],b)
          narrowest=Math.min(narrowest,a.distanceTo(b))
          widest=Math.max(widest,a.distanceTo(b))
        }
      }
      // The tip must end with an actual pad before its small closing cap.
      for(let f=0;f<5;f++){
        const span=group.filter(k=>finger.getX(k)===f+1)
        assert.equal(span.length,100)
        for(const row of [7,8,9]){
          a.fromBufferAttribute(position,span[10*row])
          b.fromBufferAttribute(position,span[10*row+4])
          assert.ok(a.distanceTo(b)>(row===9?.005:.012))
        }
      }
    }
    assert.ok(narrowest>.049&&widest<.065)
    t.diagnostic(JSON.stringify({narrowest,widest}))
  }finally{cast.release()}
})
