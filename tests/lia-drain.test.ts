import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {witnessLens} from '../src/art/witnessLens'
import {LiaDrain,mortuaryDate} from '../src/art/liaDrain'
import {frame} from '../tools/face-scan'

test('Lia · data locale italiana, incluso il passaggio di anno e il periodo estivo',()=>{
  assert.equal(mortuaryDate(new Date('2026-12-31T23:10:00Z')),'01/01/2027')
  assert.equal(mortuaryDate(new Date('2027-07-14T22:30:00Z')),'15/07/2027')
})

test('Lia · spinta della pompa, rilascio, vortice e contatto sul puntale',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  const sceneBox=new Box3(),v=new Vector3()
  let poses=0,frames=0,plateGap=Infinity
  try{
    const rig=cast.getObjectByName('Lia · camera di aspirazione')
    assert.ok(rig instanceof LiaDrain)
    for(const early of [false,true]){
      const slots=draw(0,0n)
      if(early)slots.splice(11,0,...slots.splice(7,1))
      const stage=slots.indexOf('V071')
      activate(slots)
      rail.vertical=early?.91:1
      const actor=cast.people[stage]
      for(const dead of [true,false])for(const reduced of [false,true]){
        let last:Vector3|undefined,turn=0,contact=0,prevAngle=0
        for(let i=0;i<176;i++){
          const u=i/120
          const s=frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+u)
          s.reduced=reduced
          cast.draw(s,undefined,cam,rail)
          assert.ok(rig.visible)
          const page=cast.getObjectByName('tag')
          assert.ok(page instanceof Mesh&&page.visible&&page.geometry===rig.tag)
          assert.ok(dead||(!rig.shoe.visible&&!rig.current.visible))
          poses++
          if(i%6===0){
            actor.frame.updateMatrixWorld(true)
            const gap:number=sceneBox.setFromObject(actor.frame,true).min.z-rig.plate.position.z
            assert.ok(gap>=.00399,'griglia sulla schiena')
            if(dead&&u>.032){
              plateGap=Math.min(plateGap,gap)
              assert.ok(gap<.005)
            }else if(!dead)assert.ok(gap>.31)
          }
          if(dead&&u>.21&&last)assert.ok(page.position.distanceTo(last)<.104,'salto del cartellino')
          last??=new Vector3()
          last.copy(page.position)
          if(!reduced&&u>(dead?.05:.52)&&u<1.36){
            assert.ok(witnessLens(s,cam,actor))
            cam.updateMatrixWorld()
            page.updateWorldMatrix(true,false)
            for(const x of [-.081,.081])for(const y of [-.096,.096]){
              v.set(x,y,0).applyMatrix4(page.matrixWorld).project(cam)
              assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,'cartellino fuori quadro a '+u)
            }
            frames++
          }
          if(dead&&u>=.7&&u<1.04){
            assert.ok(rig.current.visible)
            v.subVectors(page.position,rig.current.position)
            const a=Math.atan2(v.z,v.x)
            if(u>.701)turn+=Math.atan2(Math.sin(a-prevAngle),Math.cos(a-prevAngle))
            prevAngle=a
          }
          if(dead&&u>1.013){
            assert.ok(rig.shoe.visible)
            page.updateWorldMatrix(true,false)
            const box=sceneBox.copy(rig.tag.boundingBox!).applyMatrix4(page.matrixWorld)
            if(box.max.z>rig.shoe.position.z-.225)
              assert.ok(box.min.y>=rig.shoe.position.y+.177-1e-6,'attraversamento della tomaia')
            if(u>=1.23){
              assert.ok(Math.abs(box.min.y-rig.shoe.position.y-.177)<1e-6)
              assert.ok(box.max.x-rig.shoe.position.x<.108&&rig.shoe.position.x-box.min.x<.108)
              assert.ok(box.max.z-rig.shoe.position.z<.113&&rig.shoe.position.z-box.min.z<.113)
              contact++
            }
          }
        }
        if(dead){assert.ok(turn>6.28);assert.ok(contact>=26)}
      }
    }
    t.diagnostic(JSON.stringify({poses,frames,plateGap}))
  }finally{cast.release();activate(draw(0,0n))}
})
