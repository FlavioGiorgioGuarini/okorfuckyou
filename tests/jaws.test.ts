import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {Group,PerspectiveCamera,Quaternion,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {actor,frame,makeFace,poses,testSurface} from '../tools/face-scan'
import {Jaws} from '../src/art/jawsRig'
import {JawsLid} from '../src/art/jawsLid'
import {facePose,facialActions} from '../src/art/faceMotion'
import {grainTexture,Ink,pigment} from '../src/art/ink'
import type {WorldState} from '../src/world'

async function asset(){
  const raw=await readFile('public/art/v5/jaws.glb')
  const obj=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  return obj.scene
}

async function setup(level=1){
  const rig=await makeFace(level)
  const head=new Group()
  const jaws=new Jaws(false,asset())
  await jaws.ready
  assert.equal(jaws.visible,false)
  const mesh=jaws.getObjectByName('Fauci') as SkinnedMesh
  const camera=new PerspectiveCamera(65,16/9,.055,41)
  head.add(jaws,rig.root)
  head.scale.set(3.1,3.54,3.54)
  head.position.set(.03,-.21,-11.72)
  head.rotation.set(.16,.27,.11)
  const solve=(s:WorldState)=>{
    const pose=facePose(s)
    jaws.pose(s,pose)
    rig.apply(s,pose,facialActions(s,pose),new Vector3(0,0,3.5))
    jaws.apply(s,pose,rig)
    assert.ok(jaws.visible)
    head.updateMatrixWorld(true)
    camera.position.set(0,0,0)
    camera.quaternion.identity()
    camera.updateProjectionMatrix()
    jaws.frame(head,s,camera)
    return head.worldToLocal(camera.position.clone())
  }
  return {head,rig,jaws,mesh,camera,solve,release(){jaws.release();rig.release()}}
}

test('la frattura interessa un solo incisivo. Persiste attraverso il morso e scompare al replay',async()=>{
  const {rig,mesh,solve,release}=await setup()
  try{
    assert.deepEqual(mesh.skeleton.bones.map(b=>b.name),['Cranium','Jaw','TongueBase','TongueTip'])
    assert.deepEqual(mesh.morphTargetDictionary,{Fracture:0,Swallow:1})
    const {position,normal,uv,skinWeight,_surface:surface}=mesh.geometry.attributes
    let broken=0
    const damage=mesh.geometry.morphAttributes.position![0]
    const normalAt=new Vector3()
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(normalAt.fromBufferAttribute(normal,i).length()-1)<.0001)
      assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)-1)<.0001)
      assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1)
      if(!damage.getY(i))continue
      broken++
      assert.equal(surface.getX(i),0)
      assert.equal(surface.getW(i),2)
      assert.ok(position.getX(i)>0&&position.getX(i)<.115)
    }
    assert.ok(broken>12)
    for(const reduced of [true,false]){
      solve(actor('bite',2,7,-.003,reduced))
      assert.equal(mesh.morphTargetInfluences![0],0)
      for(const s of [actor('bite',2,7,0,reduced),actor('reverse',14,32767,0,reduced),
        ...[7.85,9.42,13.18,16.56].map(t=>({...frame('ending',14,32767,t),reduced}))]){
        solve(s)
        assert.equal(mesh.morphTargetInfluences![0],1)
        for(const name of ['Denti','Gengive','Lingua'])assert.equal(rig.root.getObjectByName(name)!.visible,false)
        const jaw=rig.skin.skeleton.getBoneByName('Jaw')!
        assert.ok(jaw.quaternion.angleTo(mesh.skeleton.getBoneByName('Jaw')!.quaternion)<.00001)
      }
      solve(frame('play',0,0,1.3))
      assert.equal(mesh.morphTargetInfluences![0],0)
    }
  }finally{release()}
})

test('camera solidale al cranio, passaggio libero nell’arcata e raccordo immerso nella battuta di palpebra',async()=>{
  const {head,mesh,camera,solve,release}=await setup()
  const skin=mesh.geometry.attributes._surface
  const pt=new Vector3()
  const noise=grainTexture(),lid=new JawsLid(noise)
  const ink=new Ink(pigment(noise,'INK'),42500)
  try{
    for(const reduced of [false,true]){
      const shot=(t:number)=>({...frame('ending',14,32767,t),reduced})
      let prev:Vector3|undefined,rotation:Quaternion|undefined
      for(let j=-12;j<=12;j++){
        const s=shot(7.85+j/60)
        const local=solve(s)
        if(prev)assert.ok(local.distanceTo(prev)<.009)
        if(rotation)assert.ok(camera.quaternion.angleTo(rotation)<.02)
        prev=local
        rotation=camera.quaternion.clone()
        // The entire near plane fits inside this sphere, even at 21:9.
        let min=Infinity
        for(let i=0;i<skin.count;i++){
          if(skin.getX(i)===6)continue
          mesh.getVertexPosition(i,pt)
          min=Math.min(min,pt.distanceTo(local))
        }
        assert.ok(min>.045,'distance='+min+' t='+s.shotAge)
      }
      for(let j=-12;j<=12;j++){
        const t=17.45+j/60,s=shot(t)
        solve(s)
        ink.clearInk()
        lid.draw(ink,s,camera.aspect)
        ink.finish()
        assert.ok(lid.visible)
        if(Math.abs(j)<=1)assert.equal(lid.material.uniforms.gap.value,0)
        if(j===0){
          const ref=head.position.clone().add(new Vector3(.073*Math.sin(t*1.25),-.12,2.36))
          assert.ok(camera.position.distanceTo(ref)<.00001)
          assert.ok(Math.abs(camera.projectionMatrix.elements[5]-1/Math.tan(65*Math.PI/360))<.0001)
        }
      }
      const s=shot(13.16)
      const first=solve(s)
      solve(shot(16.6))
      assert.ok(solve({...s,dt:0}).distanceTo(first)<.00001)
    }
  }finally{
    release()
    noise.dispose()
    ink.geometry.dispose()
    ink.material.dispose()
    lid.geometry.dispose()
    lid.material.dispose()
  }
})

test('le arcate e il vestibolo restano dietro la pelle a tutti i LOD',async()=>{
  const samples=[
    frame('entry',0,0,8.22),frame('play',0,0,1.3),frame('result',14,0,2.1),
    actor('bite',2,7,.01),actor('bite',2,7,-.14),
    ...[.15,1.3,6.7,7.85,13.16].map(t=>frame('ending',14,32767,t)),
  ]
  if(process.env.JAWS_FULL_SCAN==='1')samples.push(...poses())
  for(const level of [0,1,2]){
    const {rig,mesh,solve,release}=await setup(level)
    try{
      solve(samples[0])
      // Reuse the production collision test under its expected surface name.
      // This substitution is local to this disposable, CPU-only rig.
      rig.root.getObjectByName('Denti')!.name='Old'
      mesh.name='Denti'
      rig.root.add(mesh)
      for(const s of samples){
        solve(s)
        const hit=testSurface(rig)
        assert.ok(!hit.Denti&&!hit.Cavita,JSON.stringify({level,phase:s.phase,t:s.shotAge,hit}))
      }
    }finally{release()}
  }
})

test('la cavità orale si restringe verso la nuca e non perfora gli angoli della mandibola',async()=>{
  for(const level of [0,1,2]){
    const {rig,solve,release}=await setup(level)
    try{
      solve(frame('play',1,1,1.55))
      const pos=rig.skin.geometry.attributes.position
      const inner=rig.skin.userData.zones.cavity as number[]
      assert.ok(inner.length>50)
      for(const i of inner){
        const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)
        assert.ok(z>=-.429+.64*x*x+.29*Math.max(0,-y-.46),'parete posteriore esposta al livello '+level)
      }
    }finally{release()}
  }
})
