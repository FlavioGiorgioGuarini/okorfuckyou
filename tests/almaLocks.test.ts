import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {SkinnedMesh,Vector3} from 'three'
import {wetLocks} from '../src/art/almaLocks'

test('Alma · ciocche volumetriche sullo scheletro originale, punte mobili e radici ferme',async()=>{
  const data=await readFile(new URL('../public/art/alma/alma.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const hair=scene.getObjectByName('Alma_hair') as SkinnedMesh
  const prior=hair.geometry
  const g=wetLocks()
  assert.ok(hair.isSkinnedMesh)
  assert.ok(g.index&&g.index.count<prior.index!.count)
  assert.ok(g.attributes.position.count<prior.attributes.position.count)
  assert.deepEqual(hair.skeleton.bones.map(b=>b.name),['Alma_head','Alma_jaw','Alma_locks'])
  const {position,normal,direction,skinWeight,lock}=g.attributes
  const p=new Vector3()
  let tip=-1,root=-1
  const follicles=new Set<number>()
  for(let i=0;i<position.count;i++){
    assert.ok(p.fromBufferAttribute(position,i).length()<.263)
    assert.ok(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-5)
    assert.ok(Math.abs(p.fromBufferAttribute(direction,i).length()-1)<1e-5)
    assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-5)
    if(lock.getZ(i)<0)continue
    follicles.add(lock.getZ(i))
    if(skinWeight.getY(i)>.81&&position.getY(i)<-.13)tip=i
    if(lock.getY(i)===0&&skinWeight.getY(i)===0)root=i
  }
  assert.ok(follicles.size>240)
  assert.ok(tip>=0&&root>=0)
  hair.geometry=g
  scene.updateMatrixWorld(true)
  const pin=hair.getVertexPosition(root,new Vector3()),end=hair.getVertexPosition(tip,new Vector3())
  hair.skeleton.bones[2].rotation.set(-.07,.04,.05)
  scene.updateMatrixWorld(true)
  assert.ok(hair.getVertexPosition(root,p).distanceTo(pin)<1e-7)
  assert.ok(hair.getVertexPosition(tip,p).distanceTo(end)>.005)
  console.log(follicles.size+' ciocche, '+position.count+' vertici, '+g.index.count/3+' triangoli, prima '+prior.index!.count/3)
  g.dispose()
  prior.dispose()
  hair.skeleton.dispose()
})
