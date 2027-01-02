import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBasicMaterial,SkinnedMesh} from 'three'
import {tailored} from '../src/art/castIdentity'

test('Matilde · spalle, risvolti e collo della divisa condividono la stessa armatura',async t=>{
  const data=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const body=scene.getObjectByName('Ward')
  assert.ok(body instanceof SkinnedMesh)
  const mat=new MeshBasicMaterial()
  const layer=tailored(15,body.skeleton,mat,body.bindMatrix)
  const g=layer.geometry,index=g.index!
  const {position:p,finger,skinIndex,skinWeight,_cloth}=g.attributes
  const shoulder=new Set<string>()
  let outer=0,seams=0,lining=0,buttons=0
  for(let i=0;i<p.count;i++){
    const layer=finger.getY(i),cloth=_cloth.getX(i)
    if(layer<2)continue
    assert.ok(Number.isFinite(p.getZ(i)))
    assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6)
    const a:string=body.skeleton.bones[skinIndex.getX(i)].name
    const b:string=body.skeleton.bones[skinIndex.getY(i)].name
    if(layer===3){
      assert.equal(a,'ribcage')
      assert.equal(b,'cervical')
      if(skinWeight.getY(i)>.7)lining++
    }else if(cloth===11){
      if(p.getY(i)>1.34&&skinWeight.getY(i)>.85)shoulder.add(b)
      outer++
    }else if(cloth===12)seams++
    else if(cloth===6)buttons++
  }
  assert.deepEqual([...shoulder].sort(),['clavicleL','clavicleR'])
  assert.ok(outer>1400&&lining>40&&buttons>400&&seams>190)
  assert.ok(index.count/3<=10000)
  t.diagnostic(JSON.stringify({outer,lining,buttons,seams,triangles:index.count/3}))
  g.dispose()
  mat.dispose()
})
