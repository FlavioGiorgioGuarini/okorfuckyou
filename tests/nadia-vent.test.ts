import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {NadiaVent} from '../src/art/nadiaVent'
import {witnessWindow,witnessLens} from '../src/art/witnessLens'
import {RailTravel,lanes} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Nadia · appoggi sulla griglia, impronta della treccia e fascetta spezzata',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  await cast.ready
  const ids=draw(0,0n)
  ids[1]='V009'
  activate(ids)
  const actor=cast.people[1],v=new Vector3()
  let poses=0,projections=0,deckGap=Infinity,wall=Infinity,grid=Infinity,hairGap=Infinity,bandGap=Infinity,clasp=0
  try{
    const vent=cast.getObjectByName('Nadia · condotta di ritorno')
    assert.ok(vent instanceof NadiaVent)
    const {hair,pipe,casing,steam}=vent
    const radius=pipe.wall.geometry.parameters.radiusTop
    casing.geometry.computeBoundingBox()
    assert.ok(casing.geometry.boundingBox!.max.x+2.236<Math.min(...lanes.filter(l=>l.side>0).map(l=>l.loX)))
    for(const reduced of [true,false])for(const dead of [true,false]){
      rail.vertical=reduced?.89:1
      let touched=false,height=Infinity
      for(let f=-19;f<=135;f++){
        const u=f/90,s=frame('result',1,dead?2:0,reactionTiming(1,dead)+u)
        s.reduced=reduced
        cast.draw(s,undefined,cam,rail)
        assert.ok(vent.visible)
        const band=cast.getObjectByName('lace')
        assert.ok(band instanceof Mesh&&band.visible)
        assert.equal(pipe.printed.value>0,dead&&u>.463)
        assert.equal(steam.visible,dead&&u>-.07&&u<1.064)
        if(steam.visible)assert.ok(steam.count>0&&steam.count<=steam.instanceMatrix.count)
        if(dead&&u>.24)assert.equal(pipe.fogged.value,1)
        if(!dead&&u>.901)assert.equal(band.geometry.parameters.arc,1.77*Math.PI)
        const y0=vent.position.y
        if(!dead&&u>1.17)height=Math.min(height,band.position.y-y0)
        band.updateMatrixWorld(true)
        const edge=band.geometry.attributes.position
        for(let j=0;j<edge.count;j++){
          band.getVertexPosition(j,v).applyMatrix4(band.matrixWorld).sub(vent.position)
          bandGap=Math.min(bandGap,Math.hypot(v.x-pipe.wall.position.x,v.z-pipe.wall.position.z)-radius,v.y)
        }
        if(u<-.11){
          const w=actor.joints.wristL
          const pad=v.set(-.031,-.102,.003).applyQuaternion(w.q).add(w.p)
            .multiply(actor.frame.scale).add(actor.frame.position)
          clasp=Math.max(clasp,pad.distanceTo(band.position))
        }
        const point=hair.geometry.attributes.position
        for(let j=0;j<point.count;j+=2){
          v.fromBufferAttribute(point,j)
          const gap=Math.hypot(v.x-pipe.wall.position.x,v.z-pipe.wall.position.z)-radius
          hairGap=Math.min(hairGap,gap)
          if(u>.21&&u<.44&&gap<.009)touched=true
        }
        actor.frame.updateMatrixWorld(true)
        if(f%3===0)for(const m of [actor.body,...actor.outfit]){
          const a=m.geometry.attributes.position
          for(let j=0;j<a.count;j++){
            m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld).sub(vent.position)
            deckGap=Math.min(deckGap,v.y)
            const separation=Math.hypot(v.x-pipe.wall.position.x,v.z-pipe.wall.position.z)-radius
            wall=Math.min(wall,separation)
            if(v.z<-.119)grid=Math.min(grid,1.08-Math.hypot(v.x,v.y-.962))
          }
        }
        if(witnessWindow(s))for(const ratio of [4/3,16/9,844/390]){
          cam.aspect=ratio
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          const eye=actor.joints.head.bone.localToWorld(v.set(0,.122,.091)).project(cam)
          assert.ok(eye.z<1&&eye.z>0&&Math.abs(eye.x)<.91&&Math.abs(eye.y)<.98,'Occhi fuori campo a '+u+' '+eye.toArray())
          projections++
        }
        poses++
      }
      assert.equal(touched,dead)
      if(!dead)assert.ok(height>.004&&height<.022)
    }
    t.diagnostic(JSON.stringify({poses,projections,deckGap,wall,grid,hairGap,bandGap,clasp}))
    assert.ok(deckGap>=-.000001&&wall>0&&grid>0&&hairGap>0&&bandGap>=0&&clasp<.001)
    ids[1]='V008'
    activate(ids)
    cast.draw(frame('play',1,0,1.42),undefined,cam,rail)
    assert.ok(!vent.visible)
  }finally{cast.release();activate(draw(0,0n))}
})
