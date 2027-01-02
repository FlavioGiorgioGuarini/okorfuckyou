import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {InstancedMesh,Matrix4,Mesh,PerspectiveCamera,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {draw,activate} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {ValerioWell,wellLevel} from '../src/art/valerioWell'
import {witnessLens} from '../src/art/witnessLens'

test('Valerio · incisione a contatto, immersione, verricello e fede spinta con l’indice',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const ids=draw(0,0n)
  ids[1]='V010'
  activate(ids)
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  try{
    await cast.ready
    const actor=cast.people[1],mesh=actor.body,g=mesh.geometry
    const w=cast.getObjectByName('Valerio · pozzetto')
    assert.ok(w instanceof ValerioWell)
    const water=w.getObjectByName('Valerio · acqua')
    const air=w.getObjectByName('Valerio · ultime bolle')
    const cage=w.getObjectByName('Valerio · pedana')
    const drum=w.getObjectByName('Valerio · verricello')
    const cut=w.getObjectByName('Valerio · ultima incisione')
    assert.ok(water instanceof Mesh&&air instanceof InstancedMesh&&cut instanceof Mesh&&cage&&drum)
    const {position,skinIndex,finger}=g.attributes
    const wrist=mesh.skeleton.bones.indexOf(actor.joints.wristR.bone)
    const pad=new Map<number,Vector3>(),tri:Triangle[]=[]
    for(let i=0;i<position.count;i++)
      if(skinIndex.getX(i)===wrist&&finger.getX(i)===4)pad.set(i,new Vector3())
    const index=g.index!
    for(let i=0;i<index.count;i+=3){
      const a=pad.get(index.getX(i)),b=pad.get(index.getX(i+1)),c=pad.get(index.getX(i+2))
      if(a&&b&&c)tri.push(new Triangle(a,b,c))
    }
    const m=new Matrix4(),point=new Vector3(),v=new Vector3()
    let poses=0,maxAir=0,pressed=0,score=0,passed=false,clearance=Infinity,floor=Infinity
    let minGap=Infinity,maxGap=0
    for(const reduced of [false,true])for(const dead of [true,false]){
      for(let j=-20;j<=143;j++){
        const u=j/100,s=frame('result',1,dead?2:0,reactionTiming(1,dead)+u)
        s.reduced=reduced
        rail.vertical=.975+.025*Math.cos(j*.069)
        cast.draw(s,undefined,cam,rail)
        const ring=cast.getObjectByName('ring')
        assert.ok(ring instanceof Mesh&&ring.visible&&w.visible)
        actor.frame.updateMatrixWorld(true)
        const brass=ring.geometry.attributes.position
        const level:number=water.material.uniforms.level.value
        if(dead){
          assert.ok(Math.abs(level-wellLevel(u))<1e-6&&water.visible)
          assert.ok(Math.abs(cage.position.y-.075)<1e-6)
          assert.equal(cut.visible,u>.025)
          maxAir=Math.max(maxAir,air.count)
          for(let i=0;i<air.count;i++){
            air.getMatrixAt(i,m)
            assert.ok(m.elements[13]+m.elements[5]<level-.05)
            assert.ok(m.elements[14]+m.elements[10]<0)
          }
          if(u>=.025&&u<=.39){
            let gap=Infinity
            for(let i=0;i<brass.count;i++){
              v.fromBufferAttribute(brass,i).multiply(ring.scale).applyQuaternion(ring.quaternion).add(ring.position)
              gap=Math.min(gap,w.position.z-v.z)
            }
            assert.ok(gap>=0&&gap<.00003)
            assert.ok(cut.geometry.drawRange.count>=score)
            score=cut.geometry.drawRange.count
            if(j===39){
              assert.equal(score,768)
              v.fromBufferAttribute(cut.geometry.attributes.position,193).add(w.position)
              assert.ok(Math.hypot(v.x-ring.position.x,v.y-ring.position.y)<.00003)
            }
          }
        }else{
          score=0
          assert.ok(!cut.visible&&!air.visible)
          if(j>=68){
            assert.ok(!water.visible&&Math.abs(level-.191)<1e-6)
            assert.ok(Math.abs(cage.position.y-.456)<1e-6)
            assert.ok(Math.abs(drum.rotation.z+.381/.167)<1e-6)
          }
          if(u>=.9&&u<=1.21){
            const inv=ring.quaternion.clone().invert()
            for(const [i,p] of pad)mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld)
              .sub(ring.position).applyQuaternion(inv).divideScalar(ring.scale.x)
            let nearest=Infinity
            for(let i=0;i<brass.count;i++){
              v.fromBufferAttribute(brass,i)
              if(v.y>-.005)continue
              for(const face of tri)nearest=Math.min(nearest,face.closestPointToPoint(v,point).distanceTo(v))
            }
            minGap=Math.min(minGap,nearest*ring.scale.x)
            maxGap=Math.max(maxGap,nearest*ring.scale.x)
            pressed++
          }
        }
        if(reduced)assert.equal(witnessLens(s,cam,actor),false)
        else if(dead&&j>=3&&j<=39||!dead&&j>=90&&j<=121){
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          v.copy(ring.position).project(cam)
          assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1)
        }
        if(j%5===0)for(let i=0;i<position.count;i++){
          mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).sub(w.position)
          if(water.visible)clearance=Math.min(clearance,-v.z)
          floor=Math.min(floor,v.y-(v.z>0?.456:cage.position.y))
          if(!dead&&v.y<.56&&v.z>0)passed=true
        }
        poses++
      }
    }
    t.diagnostic(JSON.stringify({poses,pressed,maxAir,clearance,floor,passed,minGap,maxGap}))
    assert.ok(maxAir>8&&passed&&clearance>.003&&floor>-.000001)
    assert.ok(pressed>60&&minGap>.00002&&maxGap<.00032)
    activate(draw(0,0n))
    cast.draw(frame('play',1,0,1.3),undefined,cam,rail)
    assert.ok(!w.visible)
  }finally{cast.release();activate(draw(0,0n))}
})
