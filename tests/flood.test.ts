import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {filterGrip} from '../src/art/castBay'
import {reactionTiming} from '../src/reactions'
import {witnessLens} from '../src/art/witnessLens'
import {frame} from '../tools/face-scan'

test('Dario · la piena arriva sul colpo, la schiuma ricade, il lembo rimane al filtro',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(55,16/9,.05,30)
  await cast.ready
  const actor=cast.people[1],flood=cast.flood,cut=reactionTiming(1,true)
  const p=new Vector3(),v=new Vector3()
  const {spray,sleeve,surge}=flood
  const at=(u:number,reduced=false,mask=2)=>{
    const s=frame('result',1,mask,cut+u)
    s.reduced=reduced
    cast.draw(s,undefined,cam,rail)
    actor.frame.updateMatrixWorld(true)
    return s
  }
  try{
    at(-.21)
    assert.ok(!flood.visible)
    let peak=0,clearance=2,ferrule=1,bracket=1
    const previous=new Vector3()
    for(let i=-16;i<=254;i++){
      const s=at(i/100)
      assert.ok(flood.visible&&sleeve.visible)
      const pos=sleeve.geometry.attributes.position
      const mount=filterGrip(s)
      for(let j=0;j<pos.count;j++){
        p.fromBufferAttribute(pos,j).sub(mount)
        // The entire cotton strip, including its loose ends, clears
        // the two steel discs and the larger end of the bracket.
        ferrule=Math.min(ferrule,Math.hypot(p.x,p.y))
        if(p.y>0)bracket=Math.min(bracket,Math.abs(p.x)-.032)
        if(j<15)assert.ok(Math.abs(p.x)<1e-6&&Math.abs(p.y+.049)<1e-6&&Math.abs(p.z+.136)<.014)
      }
      // The centre of the frayed edge follows the actual skinned cuff
      // until the pin tears out, then clears the retreating arm.
      p.fromBufferAttribute(pos,307)
      actor.body.getVertexPosition(11963,v).applyMatrix4(actor.frame.matrixWorld)
      if(i<=10)assert.ok(p.distanceTo(v)<.0005)
      if(i>=19&&i<50)assert.ok(p.distanceTo(v)>.12)
      p.sub(mount)
      if(i>-16)assert.ok(p.distanceTo(previous)<.043)
      previous.copy(p)
      if(i===17)assert.ok(p.x<-.22)
      if(i===53)assert.ok(p.x>.05)
      if(i===170){
        assert.ok(Math.abs(p.x)<.01&&p.y<-.34)
        const hem=Array.from({length:15},(_,j)=>pos.getY(300+j))
        assert.ok(Math.max(...hem)-Math.min(...hem)>.04)
        const dye=sleeve.geometry.attributes.tint
        assert.ok(dye.getZ(307)>.5&&dye.getZ(7)<0)
      }
      if(i<0)assert.equal(spray.count,0)
      if(i>=50)assert.ok(!surge.visible)
      if(i>=130)assert.equal(spray.count,0)
      peak=Math.max(peak,spray.count)
      for(let j=0;j<spray.count;j++){
        p.fromArray(spray.instanceMatrix.array,16*j+12)
        const length=v.fromArray(spray.instanceMatrix.array,16*j+4).length()
        assert.ok(Number.isFinite(p.length())&&length>0&&p.y-length>=-3.584*rail.vertical)
      }
      if(!surge.visible||!witnessLens(s,cam,actor))continue
      cam.updateMatrixWorld(true)
      const head=actor.joints.head.bone.localToWorld(v.set(0,.086,.061)).project(cam)
      const wave=surge.geometry.attributes.position
      for(let j=0;j<wave.count;j++){
        p.fromBufferAttribute(wave,j).project(cam)
        const distance=Math.hypot((p.x-head.x)*cam.aspect,p.y-head.y)
        clearance=Math.min(clearance,distance)
      }
    }
    assert.ok(clearance>.48)
    assert.ok(ferrule>=.049-1e-6&&bracket>.015)
    assert.ok(peak>=130&&peak<=180)
    at(.17,true)
    assert.ok(flood.visible&&surge.visible&&!spray.visible)
    at(.17,false,0)
    assert.ok(!flood.visible)
    at(.16)
    const repeat=spray.instanceMatrix.array.slice(0,spray.count*16)
    at(.16)
    assert.deepEqual(spray.instanceMatrix.array.slice(0,spray.count*16),repeat)
    at(-.01)
    assert.equal(spray.count,0)
    cast.draw(frame('play',1,0,1.64),undefined,cam,rail)
    assert.ok(!flood.visible)
    cast.draw(frame('result',2,4,1.06),undefined,cam,rail)
    assert.ok(!flood.visible)
    t.diagnostic(JSON.stringify({peak,minSeparationNDC:clearance,ferrule,bracket}))
  }finally{cast.release()}
})
