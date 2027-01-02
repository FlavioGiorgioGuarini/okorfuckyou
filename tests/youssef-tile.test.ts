import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Mesh,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {YoussefTile} from '../src/art/youssefTile'
import {mortuaryDate} from '../src/art/liaDrain'
import {witnessWindow,witnessLens} from '../src/art/witnessLens'
import {RailTravel,lanes} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Youssef · palpebre sotto il dito, caduta della ceramica e data di Roma',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  await cast.ready
  const ids=draw(0,0n)
  ids[1]='V014'
  activate(ids)
  const actor=cast.people[1],v=new Vector3()
  let poses=0,projections=0,deckGap=Infinity,wallGap=Infinity,armGap=Infinity
  let nearest=Infinity,farthest=0,touches=0,wristDot=1
  const down=new Vector3(),ray=new Raycaster()
  ray.ray.direction.set(0,0,-1)
  try{
    const tile=cast.getObjectByName('Youssef · ceramica votiva')
    assert.ok(tile instanceof YoussefTile)
    const {wall,slab,portrait}=tile
    const seal=slab.getObjectByName(mortuaryDate(new Date()))
    assert.ok(seal instanceof Mesh)
    assert.equal(mortuaryDate(new Date('2027-01-01T23:01:00Z')),'02/01/2027')
    assert.equal(mortuaryDate(new Date('2027-07-14T22:01:00Z')),'15/07/2027')
    assert.ok(portrait.geometry.attributes.position.count>5000)
    const far=Math.min(...lanes.filter(l=>l.side>0).map(l=>l.loX))
    const b=actor.joints
    for(const reduced of [true,false])for(const dead of [true,false]){
      rail.vertical=reduced?.89:1
      for(let f=-24;f<=137;f++){
        const u=f/90,s=frame('result',1,dead?2:0,reactionTiming(1,dead)+u)
        s.reduced=reduced
        cast.draw(s,undefined,cam,rail)
        assert.ok(tile.visible)
        assert.ok(wall.geometry.boundingBox!.max.x+tile.position.x<far)
        actor.frame.updateMatrixWorld(true)
        tile.updateMatrixWorld(true)
        const lid=portrait.morphTargetInfluences![0]
        if(dead||u<.324)assert.equal(lid,0)
        else if(u>.663)assert.equal(lid,1)
        const forearm=v.copy(b.wristL.p).sub(b.elbowL.p).normalize()
        wristDot=Math.min(wristDot,forearm.dot(down.set(0,-1,0).applyQuaternion(b.wristL.q)))
        if(dead){
          const inv=slab.matrixWorld.clone().invert()
          if(u>=.945){
            assert.ok(Math.abs(slab.position.y+2.438-.061)<1e-6)
            assert.ok(v.set(0,0,-1).applyQuaternion(slab.quaternion).y>.99999)
          }
          if(u>0&&u<.945)for(const m of [slab,portrait,seal]){
            const a=m.geometry.attributes.position
            for(let j=0;j<a.count;j++){
              v.fromBufferAttribute(a,j).applyMatrix4(m.matrixWorld).sub(tile.position)
              deckGap=Math.min(deckGap,v.y+2.438)
              if(v.x>.315||Math.abs(v.y)>.315)wallGap=Math.min(wallGap,v.z-.025)
            }
          }
          if(u>.19&&u<.62)for(const m of [actor.body,...actor.outfit]){
            for(let i=0;i<m.geometry.attributes.position.count;i++){
              m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).applyMatrix4(inv)
              const distance=Math.max(Math.abs(v.x)-.302,Math.abs(v.y)-.302,Math.abs(v.z)-.061)
              armGap=Math.min(armGap,distance)
            }
          }
        }else if(u>=.268&&u<=.88){
          // Query the live skinned vertex and raycast the actual closing mould.
          actor.body.getVertexPosition(12947,v).applyMatrix4(actor.body.matrixWorld)
          ray.ray.origin.copy(v)
          ray.ray.origin.z+=.1
          const hit=ray.intersectObject(portrait,false)[0]
          assert.ok(hit)
          nearest=Math.min(nearest,hit.distance-.1)
          farthest=Math.max(farthest,hit.distance-.1)
          touches++
        }
        if(witnessWindow(s))for(const ratio of [4/3,16/9,844/390]){
          cam.aspect=ratio
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          const back=dead&&u>.55
          for(const d of [-1,1])for(const h of [-1,1]){
            v.set(d*(back?.26:.17),h*(back?.045:.15),back?-.043:.045)
              .applyMatrix4(slab.matrixWorld).project(cam)
            assert.ok(Math.abs(v.x)<.94&&Math.abs(v.y)<.8&&v.z>0&&v.z<1)
          }
          if(!dead||u<.37){
            const eye=b.head.bone.localToWorld(v.set(0,.122,.091)).project(cam)
            assert.ok(Math.abs(eye.x)<.9&&Math.abs(eye.y)<.86&&eye.z>0&&eye.z<1)
          }
          projections++
        }
        poses++
      }
    }
    t.diagnostic(JSON.stringify({poses,projections,deckGap,wallGap,armGap,nearest,farthest,touches,wristDot}))
    assert.ok(deckGap>=-1e-6&&wallGap>0&&armGap>0)
    assert.ok(touches>=100&&nearest>=0&&farthest<.0004)
    assert.ok(wristDot>.12)
    ids[1]='V008'
    activate(ids)
    cast.draw(frame('play',1,0,1.42),undefined,cam,rail)
    assert.ok(!tile.visible)
  }finally{cast.release();activate(draw(0,0n))}
})
