import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,stat} from 'node:fs/promises'
import {Mesh,SkinnedMesh,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {glassPose,performance} from '../src/art/almaPose.ts'

const load=async()=>{
  const data=await readFile(new URL('../public/art/v7/alma.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const skin=scene.getObjectByName('Alma_skin') as SkinnedMesh
  const inside=scene.getObjectByName('Alma_palate') as SkinnedMesh
  const pose=(t:number)=>{
    const a=performance(glassPose(t,16/9,false))
    skin.skeleton.bones[1].rotation.x=a.jaw
    for(const n of [skin,inside])for(const [key,w] of Object.entries(a.forms)){
      n.morphTargetInfluences![n.morphTargetDictionary![key]]=w
    }
    scene.updateMatrixWorld(true)
  }
  return {scene,skin,inside,pose,size:data.byteLength}
}

test('Alma · la nuova calotta porta lo scheletro senza duplicare le ciocche',async()=>{
  const {scene,size}=await load()
  const prior=await stat(new URL('../public/art/alma/alma.glb',import.meta.url))
  const scalp=scene.getObjectByName('Alma_hair') as SkinnedMesh
  assert.ok(size<.7*prior.size&&scalp.isSkinnedMesh)
  assert.ok(scalp.geometry.attributes.position.count<300)
  assert.deepEqual(scalp.skeleton.bones.map(b=>b.name),['Alma_head','Alma_jaw','Alma_locks'])
})

test('Alma · bordo interno e labbra restano solidali durante il grido e la parola',async()=>{
  const {skin,inside,pose}=await load()
  assert.ok(inside.isSkinnedMesh)
  const p=new Vector3(),q=new Vector3()
  const indices=new Map<string,number>()
  const key=(n:SkinnedMesh,i:number)=>p.fromBufferAttribute(n.geometry.attributes.position,i).toArray().join()
  for(let i=0;i<skin.geometry.attributes.position.count;i++)indices.set(key(skin,i),i)
  const lip:number[][]=[]
  for(let i=0;i<inside.geometry.attributes.position.count;i++){
    const j=indices.get(key(inside,i))
    if(j!==undefined)lip.push([i,j])
  }
  assert.equal(lip.length,70)
  let distance=0
  for(let frame=0;frame<=270;frame++){
    pose(frame/60)
    for(const [i,j] of lip){
      distance=Math.max(distance,inside.getVertexPosition(i,p).distanceTo(skin.getVertexPosition(j,q)))
    }
  }
  assert.ok(distance<1e-7,String(distance))
  console.log('Scarto labbra in mm',distance*1000)
})

test('Alma · cornea libera dai triangoli della pelle nelle chiusure e nelle espressioni',async()=>{
  const {scene,skin,pose}=await load()
  const index=skin.geometry.index!,p=new Vector3(),q=new Vector3(),triangle=new Triangle()
  const points=Array.from({length:skin.geometry.attributes.position.count},()=>new Vector3())
  for(const name of ['Alma_eye_L','Alma_eye_R']){
    const eye=scene.getObjectByName(name) as Mesh,center=eye.position
    eye.geometry.computeBoundingSphere()
    const radius=eye.geometry.boundingSphere!.radius
    const tris:number[]=[],local=new Set<number>()
    for(let i=0;i<index.count;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)]
      if(ids.some(j=>p.fromBufferAttribute(skin.geometry.attributes.position,j).distanceTo(center)<radius+.011)){
        tris.push(i)
        for(const j of ids)local.add(j)
      }
    }
    assert.ok(tris.length>500)
    let clearance=Infinity
    for(const t of [0,.38,.43,.475,.49,.517,.55,.584,.61,.73,1.08,1.105,1.137,1.184,1.3,1.53,1.77,2.26,2.90,2.94,3.04,3.65,4.2,6.31,9.42,11.37]){
      pose(t)
      for(const j of local)skin.getVertexPosition(j,points[j])
      for(const i of tris){
        triangle.set(points[index.getX(i)],points[index.getX(i+1)],points[index.getX(i+2)])
        triangle.closestPointToPoint(center,q)
        clearance=Math.min(clearance,q.distanceTo(center)-radius)
      }
    }
    console.log(name,tris.length,'triangoli, gioco minimo in mm',clearance*1000)
    assert.ok(clearance>0&&clearance<.0015)
  }
})
