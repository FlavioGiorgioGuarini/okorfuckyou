import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {InstancedMesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {LiveWire} from '../src/art/liveWire'
import {RailTravel} from '../src/art/placePlan'
import {witnessLens} from '../src/art/witnessLens'
import {servicePose} from '../src/art/places'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Teo · presa sui cinque polpastrelli, rilascio del cavo, scarica e luci del reparto',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const slots=draw(0,0n),stage=slots.indexOf('V064')
  activate(slots)
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  try{
    const wire=cast.getObjectByName('Teo · quadro sotto tensione')
    assert.ok(wire instanceof LiveWire)
    const actor=cast.people[stage],body=actor.body
    const index=body.geometry.attributes.skinIndex
    const wrist=body.skeleton.bones.indexOf(actor.joints.wristL.bone)
    const vertices=Array.from({length:index.count},(_,i)=>i).filter(i=>index.getX(i)===wrist)
    assert.equal(vertices.length,635)
    const v=new Vector3()
    let clearance=Infinity,shots=0,arc=0,maxSparks=0
    cast.draw(frame('play',stage,0,1.3),undefined,cam,rail)
    assert.ok(wire.visible&&!wire.energised&&wire.sparks===0)
    const closed=wire.tip.clone()
    for(const reduced of [false,true])for(const lost of [false,true]){
      let previous=0
      for(let j=-14;j<=113;j++){
        const u=j/120
        const s=frame('result',stage,lost?1<<stage:0,reactionTiming(stage,lost)+u)
        s.reduced=reduced
        rail.vertical=.95+.05*Math.cos(j*.41)
        cast.draw(s,undefined,cam,rail)
        assert.ok(wire.visible)
        for(const batch of wire.children){
          assert.ok(batch instanceof InstancedMesh)
          assert.ok(batch.count<=batch.instanceMatrix.count)
          if(batch===wire.children[1]&&(reduced||!lost||u<0))assert.equal(batch.count,wire.burning?16:4)
        }
        if(lost||u<-.061)assert.ok(!wire.burning)
        if(!lost&&u>.01){
          const match=cast.getObjectByName('match')!
          assert.ok(wire.burning)
          assert.ok(wire.wick.distanceTo(v.set(0,.122,0).applyQuaternion(match.quaternion).add(match.position))<1e-8)
        }
        const socket=servicePose(s)
        assert.ok(wire.socket.distanceTo(v.set(socket.x-.38*socket.sx,socket.y-.37,socket.z+.096))<1e-8)
        assert.equal(wire.energised,lost&&u>=0&&u<.248)
        if(!lost||reduced||u<0||u>.55)assert.equal(wire.sparks,0)
        if(!lost)assert.equal(wire.lamps,0)
        assert.ok(wire.lamps>=previous&&wire.lamps<=previous+1)
        previous=wire.lamps
        maxSparks=Math.max(maxSparks,wire.sparks)
        if(!reduced&&wire.energised){
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          v.copy(wire.arcRoot).project(cam)
          assert.ok(Math.abs(v.x)<.95&&Math.abs(v.y)<.95&&Math.abs(v.z)<1)
          arc++
        }
        actor.frame.updateMatrixWorld(true)
        const pads=Array(5).fill(Infinity)
        for(const [k,i] of vertices.entries()){
          body.getVertexPosition(i,v).applyMatrix4(actor.frame.matrixWorld).sub(wire.tip)
          const gap=Math.max(-v.z,v.z-.233,Math.hypot(v.x,v.y)-wire.conductorRadius)
          clearance=Math.min(clearance,gap)
          if(k>=135){
            const pad=Math.floor((k-135)/100)
            pads[pad]=Math.min(pads[pad],gap)
          }
        }
        if(u<=0||wire.energised){
          assert.ok(wire.tip.distanceTo(closed)<1e-8)
          assert.ok(pads.every(gap=>gap>=0&&gap<.0025))
        }
        if(u>.6)assert.ok(pads.every(gap=>gap>.1))
        shots++
      }
      assert.equal(previous,lost?4:0)
    }
    assert.ok(clearance>=0&&arc>0&&maxSparks>0)
    cast.draw(frame('play',stage-1,0,1.3),undefined,cam,rail)
    assert.ok(!wire.visible)
    t.diagnostic(JSON.stringify({shots,arc,maxSparks,clearance}))
  }finally{cast.release()}
})
