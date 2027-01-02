import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {GiulioShutter} from '../src/art/giulioShutter'
import {witnessLens} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Giulio · la serranda prende il dorso, la moneta lascia il casco, rotola e si corica',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  const slots=draw(0,0n)
  slots[0]='V003'
  activate(slots)
  const actor=cast.people[0],v=new Vector3()
  let poses=0,onScreen=0,minGap=Infinity,worst=1
  try{
    const panel=cast.getObjectByName('Giulio · serranda dei corrieri')
    assert.ok(panel instanceof GiulioShutter)
    for(const reduced of [false,true])for(const dead of [true,false]){
      rail.vertical=reduced?.89:1
      const deck=-3.584*rail.vertical
      function drawAt(u:number){
        const s=frame('result',0,dead?1:0,reactionTiming(0,dead)+u)
        s.reduced=reduced
        cast.draw(s,undefined,cam,rail)
        const coin=cast.getObjectByName('coin')
        if(!(coin instanceof Mesh))throw Error('moneta assente')
        assert.ok(coin.visible&&panel?.visible)
        coin.updateWorldMatrix(true,false)
        actor.frame.updateMatrixWorld(true)
        panel.updateMatrixWorld(true)
        return {coin,s}
      }
      const seek=drawAt(.83).coin
      const snapshot=seek.position.clone(),orientation=seek.quaternion.clone()
      let ground=0,stopped=false,shoulder=Infinity
      for(let i=-38;i<=176;i++){
        const u=i*.01
        const {coin,s}=drawAt(u)
        const edge:Vector3=panel.leaf.position
        const at=v.copy(coin.position).applyMatrix4(panel.cap.matrixWorld.clone().invert())
        const loose=at.distanceTo(new Vector3(.018,.215,.15035))
        if(!dead||u<.084)assert.ok(loose<1e-6)
        if(dead&&u>.15)assert.ok(loose>.03)
        if(i===83){
          assert.ok(snapshot.distanceTo(coin.position)<1e-6)
          assert.ok(orientation.angleTo(coin.quaternion)<1e-6)
        }
        let bottom=Infinity
        const pos=coin.geometry.attributes.position
        for(let k=0;k<pos.count;k++){
          v.fromBufferAttribute(pos,k).applyMatrix4(coin.matrixWorld)
          bottom=Math.min(bottom,v.y-deck)
        }
        if(dead&&bottom<.0004)ground++
        if(dead&&i===176)stopped=bottom<.0004&&coin.position.y-deck<.006
        worst=Math.min(worst,bottom)
        assert.ok(bottom>-.000001,'pavimento '+u+' '+bottom)
        if(witnessLens(s,cam,actor)){
          cam.updateMatrixWorld(true)
          v.copy(coin.position).project(cam)
          assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y))<.96,'moneta in campo '+u+' '+v.toArray())
          onScreen++
        }
        const helmet=panel.cap.geometry.attributes.position
        for(let k=0;k<helmet.count;k++){
          v.fromBufferAttribute(helmet,k).applyMatrix4(panel.cap.matrixWorld)
          assert.ok(Math.max(v.y<edge.y?edge.y-v.y:0,v.z-edge.z)>.008,'elmetto '+u)
        }
        // Independent scan of all shoulder, sleeve and finger vertices
        // through shutter descent, until the lower edge settles.
        if(!reduced&&i>=-19&&i<=62&&i%2===0){
          for(const mesh of [actor.body,...actor.outfit]){
            const verts=mesh.geometry.attributes.position
            for(let k=0;k<verts.count;k++){
              mesh.getVertexPosition(k,v).applyMatrix4(mesh.matrixWorld)
              const gap=Math.max(edge.y-v.y,v.z-edge.z)
              minGap=Math.min(minGap,gap)
              if(dead&&u>=0&&u<.1)shoulder=Math.min(shoulder,gap)
              assert.ok(gap>=0,'serranda '+u+' '+gap)
              assert.ok(v.distanceToSquared(coin.position)>.044**2,'abito e moneta '+u)
            }
          }
        }
        poses++
      }
      if(dead){
        assert.ok(ground>=71&&stopped)
        if(!reduced)assert.ok(shoulder<.03)
      }else assert.equal(ground,0)
    }
    activate(draw(0,0n))
    cast.draw(frame('play',0,0,1.35),undefined,cam,rail)
    assert.equal(panel.visible,false)
    t.diagnostic(JSON.stringify({poses,onScreen,minGap,worst}))
  }finally{cast.release();activate(draw(0,0n))}
})
