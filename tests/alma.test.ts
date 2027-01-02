import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {glassPose,performance} from '../src/art/almaPose.ts'
import {cuffLoad,palm,AlmaBody} from '../src/art/almaBody.ts'
import {shot} from '../src/art/cinema.ts'
import type {P} from '../src/art/ink.ts'

test('Alma · asset riproducibile, peso su ossa, UV, normali e cinque forme lette dal GLB',async()=>{
  const buffer=await readFile(new URL('../public/art/v7/alma.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(buffer).buffer,'')
  const face=scene.getObjectByName('Alma_skin') as SkinnedMesh
  assert.ok(face.isSkinnedMesh)
  assert.deepEqual(face.skeleton.bones.map(b=>b.name),['Alma_head','Alma_jaw','Alma_locks'])
  assert.deepEqual(Object.keys(face.morphTargetDictionary!),['Terror','Blink_L','Blink_R','Recognise','Speak'])
  assert.equal(scene.getObjectByName('Alma_eye_L')!.position.x,-scene.getObjectByName('Alma_eye_R')!.position.x)
  assert.ok(face.userData.channel.length>40)
  const v=new Vector3()
  scene.traverse(n=>{
    if(!(n instanceof Mesh))return
    const {position,normal,uv,skinWeight}=n.geometry.attributes
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<.00001,n.name)
      assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1)
      if(skinWeight){
        const w=skinWeight
        assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<.00002)
      }
    }
  })
  for(const name of Object.keys(face.morphTargetDictionary!)){
    const i=face.morphTargetDictionary![name]
    const positions=face.geometry.morphAttributes.position![i]
    let max=0
    for(let j=0;j<positions.count;j++)max=Math.max(max,v.fromBufferAttribute(positions,j).length())
    assert.ok(max>.0005&&max<.016,name)
  }
  for(const t of [0,.49,1.1,1.77,3.8]){
    const a=performance(glassPose(t,16/9,false))
    face.skeleton.bones[1].rotation.x=a.jaw
    face.skeleton.bones[2].rotation.x=-a.hair
    for(const [name,w] of Object.entries(a.forms))face.morphTargetInfluences![face.morphTargetDictionary![name]]=w
    scene.updateMatrixWorld(true)
    for(const [i] of face.userData.channel)assert.ok(face.getVertexPosition(i,v).z>0)
  }
})

test('Alma · occhi verso la lente, abbassamento delle palpebre e rilascio del mento prima della parola',()=>{
  const act=(t:number)=>performance(glassPose(t,16/9,false))
  assert.ok(act(0).gazeX>.17)
  assert.ok(Math.abs(act(.93).gazeX)<.01)
  assert.ok(act(.49).forms.Blink_L>act(.49).forms.Blink_R)
  assert.ok(act(.49).jaw>.20)
  assert.ok(act(1.7).jaw<.10)
  assert.ok(act(1.77).forms.Speak>.7)
  assert.ok(act(3.7).forms.Recognise>.65)
  assert.ok(act(0).hair!==act(.1).hair)
})

test('Alma · dai palmi al polso senza taglio, presa proiettata soltanto a vetro aperto',()=>{
  const aspect=16/9,body=new AlmaBody()
  const cuffs:P[]=[[-.19,.027,.004],[.19,.027,.004]]
  let last:Float32Array|undefined
  for(const t of [6.4999,6.5001,7.53,8.35,8.8,9.5,10,11.19,12,12.95]){
    const pose=glassPose(t,aspect,false)
    const cut=shot({phase:'ending',progress:t/24,deaths:0,torn:[],hands:[],reduced:false})!
    assert.ok(Math.abs(cut.hold-cuffLoad(t))<1e-10)
    body.draw(pose,cuffs)
    const g=body.geometry
    assert.ok(body.visible)
    const xyz=g.attributes.position
    assert.ok(g.drawRange.count<=xyz.count)
    if(t<6.51){
      const samples=xyz.array.slice(0,g.drawRange.count*3) as Float32Array
      if(last){
        assert.equal(last.length,samples.length)
        for(let i=0;i<samples.length;i++)assert.ok(Math.abs(samples[i]-last[i])<.001)
      }
      last=samples
    }
    if(t<=8.35)assert.ok(!body.grip.visible)
    if(t>=9.5&&t<=11.19){
      assert.ok(body.grip.visible)
      for(const d of [-1,1]){
        const wrist=cuffs[d<0?0:1],hand=palm(pose,d,wrist)
        for(let i=0;i<4;i++){
          const [x,y,z]=hand.finger(i,.81).p
          assert.ok(Math.abs(x/(1-z)-wrist[0])<.06)
          assert.ok(Math.abs(y/(1-z)-wrist[1])<.08)
        }
      }
    }
  }
  body.geometry.dispose()
  body.material.dispose()
  body.grip.material.dispose()
})

test('Alma · tallone della mano sinistra, destra e solo poi i polpastrelli sul vetro',()=>{
  const body=new AlmaBody()
  function imprint(t:number){
    const c=glassPose(t,16/9,false)
    body.draw(c)
    const g=body.geometry
    const xyz=g.attributes.position
    const count=[[0,0],[0,0]]
    for(let i=0;i<g.drawRange.count;i++){
      if(xyz.getZ(i)<c.glassZ-.0008)continue
      const side=Number(xyz.getX(i)>0)
      count[side][Number(xyz.getY(i)>.164)]++
    }
    return count.map(([heel,tips])=>[heel>0,tips>0])
  }
  assert.deepEqual(imprint(-.024),[[false,false],[false,false]])
  assert.deepEqual(imprint(-.018),[[true,false],[false,false]])
  assert.deepEqual(imprint(0),[[true,false],[true,false]])
  assert.deepEqual(imprint(.057),[[true,false],[true,false]])
  assert.deepEqual(imprint(.111),[[true,true],[true,true]])
  assert.deepEqual(imprint(3.8),[[false,false],[false,false]])
  body.geometry.dispose()
  body.material.dispose()
  body.grip.material.dispose()
})
