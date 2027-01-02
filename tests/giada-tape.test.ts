import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,InstancedMesh,Matrix4,Mesh,PerspectiveCamera,Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {draw,activate} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {GiadaTape,pipe,tapeLevel} from '../src/art/giadaTape'
import {witnessLens} from '../src/art/witnessLens'
import {pipeBeats} from '../src/sound/witness'

test('Giada · paratia, due colpi sul tubo, corrente esaurita o cuffie riemerse',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const ids=draw(0,0n)
  ids[1]='V013'
  activate(ids)
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  try{
    await cast.ready
    const actor=cast.people[1],body=actor.body
    const set=cast.getObjectByName('Giada · paratia')
    assert.ok(set instanceof GiadaTape)
    const water=set.getObjectByName('Giada · condotta')
    const gate=set.getObjectByName('Giada · saracinesca')
    const cans=set.getObjectByName('Giada · cuffie')
    const power=set.getObjectByName('Giada · livello batteria')
    const air=set.getObjectByName('Giada · espirazione')
    assert.ok(water instanceof Mesh&&gate instanceof Mesh&&cans instanceof Group)
    assert.ok(air instanceof InstancedMesh&&power instanceof InstancedMesh)
    const pads=[0,1].map(i=>cans.getObjectByName('Giada · padiglione '+i)!)
    const bones=body.skeleton.bones,fist=bones.indexOf(actor.joints.wristL.bone)
    const knuckles:number[]=[],bone=bones.indexOf(actor.joints.head.bone)
    const {position,skinIndex}=body.geometry.attributes
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===fist)knuckles.push(i)
    const m=new Matrix4(),v=new Vector3(),p=new Vector3(),q=new Quaternion()
    const toEar=pads.map(()=>new Matrix4())
    let poses=0,maxAir=0,projections=0,plate=Infinity,tube=Infinity,ears=Infinity,avoid=Infinity
    let cover=Infinity,floor=Infinity
    const steps=Array.from({length:167},(_,i)=>(i-24)/100)
    steps.push(.044,...pipeBeats)
    steps.sort((a,b)=>a-b)
    for(const reduced of [false,true])for(const dead of [true,false]){
      let beats=0,energy=12,previous=false
      for(const u of steps){
        const s=frame('result',1,dead?2:0,reactionTiming(1,dead)+u)
        s.reduced=reduced
        rail.vertical=.975+.025*Math.cos(u*6.9)
        cast.draw(s,undefined,cam,rail)
        assert.ok(set.visible&&actor.frame.visible)
        actor.frame.updateMatrixWorld(true)
        set.updateMatrixWorld(true)
        const level:number=water.material.uniforms.level.value
        if(dead){
          assert.equal(power.count,12)
          assert.equal(gate.position.y,0)
          assert.ok(Math.abs(level-tapeLevel(u))<1e-6)
          maxAir=Math.max(maxAir,air.count)
          if(u>=.875){
            assert.ok(Math.abs(cans.position.y-level)<.034)
            for(const pad of pads){
              v.set(0,0,1).applyQuaternion(pad.getWorldQuaternion(q))
              assert.ok(v.z>.88)
            }
          }
        }else{
          assert.ok(power.count<=energy)
          energy=power.count
          if(u>=.41)assert.ok(gate.position.y>2.95)
          if(u>=1.26)assert.ok(!power.visible&&power.count===0)
          v.set(0,.096,-.016).applyQuaternion(actor.joints.head.q)
            .add(actor.joints.head.p).multiply(actor.frame.scale).add(actor.frame.position)
          assert.ok(v.sub(set.position).distanceTo(cans.position)<1e-6)
        }
        for(let i=0;i<air.count;i++){
          air.getMatrixAt(i,m)
          assert.ok(m.elements[13]+m.elements[5]<level-.035)
          assert.ok(m.elements[14]+m.elements[10]<0)
        }
        let contact=Infinity,pane=Infinity
        for(const i of knuckles){
          body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld).sub(set.position)
          contact=Math.min(contact,Math.hypot(v.x-pipe.x,v.z-pipe.z)-pipe.r)
          pane=Math.min(pane,-v.z)
        }
        if(!dead){
          if(pipeBeats.some(hit=>hit===u))assert.ok(contact>0&&contact<.0001)
          if(contact<.0001&&!previous)beats++
          previous=contact<.0001
        }else if(u===.044)assert.ok(pane>0&&pane<.0001)
        plate=Math.min(plate,pane)
        tube=Math.min(tube,contact)
        if(poses%5===0){
          pads.forEach((pad,i)=>toEar[i].copy(pad.matrixWorld).invert())
          for(let i=0;i<position.count;i++){
            body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld)
            if(skinIndex.getX(i)===bone)for(const inv of toEar){
              p.copy(v).applyMatrix4(inv)
              ears=Math.min(ears,Math.max(Math.hypot(p.x,p.y)-.055,-.04-p.z,p.z-.038))
            }
            v.sub(set.position)
            floor=Math.min(floor,v.y)
            const rise=gate.position.y
            cover=Math.min(cover,Math.max(rise+.013-v.y,v.y-rise-.161,-.107-v.z,v.z+.004))
            tube=Math.min(tube,Math.hypot(v.x-pipe.x,v.z-pipe.z)-pipe.r)
          }
        }
        if(!reduced&&u>=-.19&&u<=(dead?1.06:1.26)){
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          for(const part of cans.children){
            assert.ok(part instanceof Mesh)
            const points=part.geometry.attributes.position
            for(let i=0;i<points.count;i+=4){
              v.fromBufferAttribute(points,i).applyMatrix4(part.matrixWorld)
              avoid=Math.min(avoid,Math.hypot(v.x-set.position.x-pipe.x,v.z-set.position.z-pipe.z)-pipe.r)
              v.project(cam)
              assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1)
            }
          }
          projections++
        }
        poses++
      }
      assert.equal(beats,dead?0:2)
      // The fixed pads from the shared wardrobe must not remain on her head.
      const g=actor.outfit[0].geometry
      const {skinIndex:skin,_cloth:material}=g.attributes
      for(let i=0;i<g.index!.count;i++){
        const k=g.index!.getX(i)
        if(skin.getX(k)===bone)assert.ok(![6,16].includes(material.getX(k)))
      }
    }
    t.diagnostic(JSON.stringify({poses,projections,maxAir,plate,tube,ears,cover,avoid,floor}))
    assert.ok(maxAir>8&&plate>0&&tube>0&&ears>0&&cover>.026&&avoid>.11&&floor>-.000001)
    activate(draw(0,0n))
    cast.draw(frame('play',1,0,1.3),undefined,cam,rail)
    assert.ok(!set.visible)
  }finally{cast.release();activate(draw(0,0n))}
})
