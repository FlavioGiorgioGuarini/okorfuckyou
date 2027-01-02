import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {type BufferAttribute,Matrix4,InstancedMesh,Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {draw,activate} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {GuidoBooth,boothFront,lastKnock} from '../src/art/guidoBooth'
import {witnessWindow,witnessLens} from '../src/art/witnessLens'

test('Guido · valzer, colpo sulla lastra, immersione, apertura e passaggio oltre la soglia',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  const ids=draw(0,0n)
  ids[0]='V005'
  activate(ids)
  try{
    await cast.ready
    const actor=cast.people[0],mesh=actor.body,g=mesh.geometry
    const booth=cast.getObjectByName('Guido · garitta sommersa')
    assert.ok(booth instanceof GuidoBooth)
    const pane=booth.getObjectByName('Garitta · vetro')
    const bubbles=booth.getObjectByName('Guido · ultima espirazione')
    assert.ok(pane instanceof Mesh&&bubbles instanceof InstancedMesh)
    const v=new Vector3(),centre=new Vector3()
    const {position,skinIndex,finger}=g.attributes
    const ringFinger=[]
    const knuckle=mesh.skeleton.bones.indexOf(actor.joints.wristL.bone)
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==knuckle||finger.getX(i)!==2)continue
      if([4,5].includes(Math.round(finger.getY(i)*9)))ringFinger.push(i)
    }
    assert.equal(ringFinger.length,20)
    const m=new Matrix4()
    let dye=0,beadGap=Infinity,cloudGap=Infinity
    let gap=Infinity,bandOffset=0,poses=0,projections=0,boot=Infinity,shard=Infinity
    for(const reduced of [false,true])for(const mode of ['wait','lost','saved']){
      const dead=mode==='lost',wait=mode==='wait'
      let hits=0,contact=false,air=0,passed=false,broken=false,submerged=false
      for(let j=wait?0:-20;j<=(wait?160:153);j++){
        const u=wait?j/40:j/100
        const s=frame(wait?'play':'result',0,dead?1:0,wait?1+u:reactionTiming(0,dead)+u)
        s.reduced=reduced
        rail.vertical=.975+.025*Math.cos(j*.069)
        cast.draw(s,undefined,cam,rail)
        const ring=cast.getObjectByName('ring')
        assert.ok(ring instanceof Mesh&&ring.visible)
        actor.frame.updateMatrixWorld(true)
        assert.ok(Math.abs(booth.position.y+3.57*rail.vertical)<1e-6)
        const front:number=booth.position.z
        assert.equal(front,boothFront)
        centre.setScalar(0)
        // The finger is entirely on its measured clenched morph.
        for(const i of ringFinger)centre.add(mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld))
        bandOffset=Math.max(bandOffset,centre.multiplyScalar(1/ringFinger.length).distanceTo(ring.position))
        const pts=ring.geometry.attributes.position
        let min=Infinity
        for(let i=0;i<pts.count;i++){
          v.fromBufferAttribute(pts,i).multiply(ring.scale).applyQuaternion(ring.quaternion).add(ring.position)
          min=Math.min(min,front-v.z)
        }
        if(pane.visible){
          assert.ok(min>=-1e-6)
          if(min<1e-6&&!contact)hits++
          contact=min<1e-6
          if(dead&&j===Math.round(lastKnock*100))assert.ok(contact)
          if(dead&&u>.725)assert.ok(min>.11)
          const a=pane.geometry.getAttribute("position") as BufferAttribute
          for(let i=0;i<a.count;i++){
            const dz:number=a.getZ(i)
            assert.ok(dz>=0&&a.getY(i)>.0269)
            if(dz<.04)assert.ok(Math.abs(a.getX(i))<.89501)
            if(dz>.1)broken=true
            shard=Math.min(shard,-5.01-front-dz)
          }
          if(dead||wait)assert.ok(!broken)
          const mouth=actor.joints.head.bone.localToWorld(v.set(0,.073,.12))
          if(mouth.y<booth.position.y+pane.material.uniforms.level.value-.27)submerged=true
        }
        const drops=cast.trauma
        const cloud=drops.plume
        if(reduced||!dead||u<0)assert.equal(cloud.count,0)
        if(drops.visible){
          for(let i=0;i<drops.count;i++){
            drops.getMatrixAt(i,m)
            const a=m.elements
            // Include the long axis of the streaks as well as their centre.
            const extent=Math.abs(a[6])+1.3*(Math.abs(a[2])+Math.abs(a[10]))
            beadGap=Math.min(beadGap,front-a[14]-extent)
          }
          for(let i=0;i<cloud.count;i++){
            cloud.getMatrixAt(i,m)
            const a=m.elements
            cloudGap=Math.min(cloudGap,front-a[14]-a[10],
              .895-Math.abs(a[12]-booth.position.x)-a[0],
              booth.position.y+pane.material.uniforms.level.value-a[13]-a[5])
            dye++
          }
        }
        air=Math.max(air,bubbles.count)
        if(!wait&&!dead&&u>1.3&&actor.frame.position.z>front)passed=true
        if(witnessWindow(s))for(const aspect of [4/3,16/9,844/390]){
          cam.aspect=aspect
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          const a=v.copy(ring.position).project(cam)
          assert.ok(Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z))<1)
          const h=actor.joints.head.bone.localToWorld(v.set(0,.122,.098)).project(cam)
          assert.ok(Math.max(Math.abs(h.x),Math.abs(h.y),Math.abs(h.z))<1)
          projections++
        }
        if(j%5===0||j===56)for(let i=0;i<position.count;i++){
          mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
          if(pane.visible)gap=Math.min(gap,front-v.z)
          const dz=Math.max(0,front-.081-v.z,v.z-front-.021)
          const dy=Math.max(0,v.y-booth.position.y-.027,booth.position.y-v.y)
          boot=Math.min(boot,Math.hypot(dy,dz))
        }
        poses++
      }
      if(wait)assert.equal(hits,3)
      else if(dead)assert.ok(submerged&&air>8&&hits===1&&pane.visible)
      else assert.ok(passed&&broken&&!pane.visible)
    }
    t.diagnostic(JSON.stringify({gap,shard,boot,bandOffset,poses,projections,beadGap,cloudGap,dye}))
    assert.ok(dye>1000&&beadGap>0&&cloudGap>0)
    assert.ok(gap>.003&&shard>.3&&boot>.009&&bandOffset<.00001)
    activate(draw(0,0n))
    cast.draw(frame('play',0,0,1.3),undefined,cam,rail)
    assert.ok(!booth.visible)
  }finally{cast.release();activate(draw(0,0n))}
})
