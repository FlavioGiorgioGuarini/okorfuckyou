import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Ray,SkinnedMesh,Triangle,Vector3} from 'three'
import {fitNape} from '../src/art/castNape'
import {knuckles,tailorWard} from '../src/art/castLight'

test('Nuca · bordo superiore nascosto nel cranio v9 e cucitura continua',async t=>{
  const raw=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const body=scene.getObjectByName('Ward')
  assert.ok(body instanceof SkinnedMesh)
  tailorWard(body)
  const g=body.geometry
  const {skinIndex,skinWeight,position,normal,_cloth}=g.attributes
  const neck=body.skeleton.bones.findIndex(b=>b.name==='cervical')
  const head=body.skeleton.bones.findIndex(b=>b.name==='head')
  const all=Array.from({length:position.count},(_,i)=>i)
  const selected=new Set(all.filter(i=>skinIndex.getX(i)===neck&&_cloth.getX(i)===1))
  const ids=[...selected],rim=ids.slice(-18)
  assert.equal(ids.length,90)
  const rest=[position,normal,skinWeight,_cloth].map(a=>a.clone())
  const indices=g.index!.array.slice()
  // The actual skull triangles bound the upper loop on both sides.
  const surfaces:Triangle[]=[]
  const vertex=(k:number)=>new Vector3().fromBufferAttribute(position,k)
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(skinIndex.getX(a)===head&&_cloth.getX(a)===1&&position.getY(a)<1.675)
      surfaces.push(new Triangle(vertex(a),vertex(b),vertex(c)))
  }
  const measure=()=>{
    let gap=Infinity,outside=0
    const hit=new Vector3()
    for(const k of rim){
      const p=vertex(k)
      let inside=true
      for(const d of [-1,1]){
        const ray=new Ray(p,new Vector3(0,0,d))
        if(!surfaces.some(tr=>ray.intersectTriangle(tr.a,tr.b,tr.c,false,hit)))inside=false
      }
      if(!inside)outside++
      for(const tr of surfaces)gap=Math.min(gap,tr.closestPointToPoint(p,hit).distanceTo(p))
    }
    return {outside,gap}
  }
  const before=measure()
  const integrated=body.clone()
  integrated.geometry=g.clone()
  knuckles(integrated)
  fitNape(body)
  const after=measure()
  t.diagnostic(JSON.stringify({before,after,faces:surfaces.length}))
  assert.equal(after.outside,0)
  assert.ok(after.gap>.005)
  for(const k of rim){
    assert.equal(skinIndex.getY(k),head)
    assert.equal(skinWeight.getY(k),1)
  }
  for(const [j,k] of ids.entries()){
    const n=new Vector3().fromBufferAttribute(normal,k)
    const actual=integrated.geometry.attributes
    assert.ok(vertex(k).equals(new Vector3().fromBufferAttribute(actual.position,k)))
    assert.equal(actual.finger.getX(k),-3)
    assert.ok(Math.abs(n.length()-1)<1e-5)
    assert.ok(n.x*position.getX(k)+n.z*position.getZ(k)>.03)
    if(j>=18)assert.ok(position.getY(k)>position.getY(ids[j-18]))
    if(j%18===17){
      assert.ok(vertex(k).equals(vertex(ids[j-17])))
      assert.ok(n.equals(new Vector3().fromBufferAttribute(normal,ids[j-17])))
    }
  }
  for(const [j,a] of [position,normal,skinWeight,_cloth].entries()){
    for(const i of all)if(!selected.has(i)){
      for(let c=0;c<a.itemSize;c++)assert.equal(a.getComponent(i,c),rest[j].getComponent(i,c))
    }
  }
  const fixed=position.array.slice()
  fitNape(body)
  assert.deepEqual(position.array,fixed)
  assert.deepEqual(g.index!.array,indices)
})
