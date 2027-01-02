import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {SamiraShaft} from '../src/art/samiraShaft'
import {witnessWindow,witnessLens} from '../src/art/witnessLens'
import {RailTravel,lanes} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Samira · appoggi sui pioli, colpo sulla parete e arresto del getto',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  await cast.ready
  const ids=draw(0,0n)
  ids[0]='V004'
  activate(ids)
  const actor=cast.people[0],v=new Vector3()
  let poses=0,projections=0,wall=Infinity,clear=Infinity,hard=Infinity,closest=Infinity
  try{
    const shaft=cast.getObjectByName('Samira · vano di servizio')
    assert.ok(shaft instanceof SamiraShaft)
    const {concrete,step,print,water,jet,smear}=shaft
    const seam=jet.geometry.parameters.radialSegments
    const lip=new Vector3(-3.402,2.284,-4.112),edge=new Vector3()
    const front=concrete.geometry.attributes.position.getZ(0)
    step.geometry.computeBoundingBox()
    const railGap=step.geometry.boundingBox!.min.x-lanes[0].hiX
    assert.ok(railGap>.07)
    for(const reduced of [true,false])for(const dead of [true,false]){
      rail.vertical=reduced?.89:1
      const floor=-3.584*rail.vertical
      let nearest=Infinity,hit=Infinity,trace=0
      const supports=new Set<number>()
      for(let f=-45;f<=220;f++){
        const u=f/120,s=frame('result',0,dead?1:0,reactionTiming(0,dead)+u)
        s.reduced=reduced
        cast.draw(s,undefined,cam,rail)
        assert.ok(shaft.visible)
        const badge=cast.getObjectByName('badge')
        assert.ok(badge instanceof Mesh&&badge.visible)
        assert.equal(smear.visible,dead&&!reduced&&u>.007)
        if(smear.visible){
          assert.ok(smear.scale.y>=trace&&smear.scale.y<=1)
          trace=smear.scale.y
        }
        assert.equal(jet.visible,dead&&u>-.362&&u<.361)
        if(jet.visible){
          const {position,color}=jet.geometry.attributes
          assert.equal(color.itemSize,4)
          assert.ok(jet.material.transparent&&!jet.material.depthWrite)
          for(let j=0;j<position.count;j+=seam+1){
            v.fromBufferAttribute(position,j)
            edge.fromBufferAttribute(position,j+seam)
            assert.ok(v.distanceTo(edge)<1e-6,'Giuntura del getto aperta')
            assert.ok(color.getW(j)>0&&color.getW(j)<.75)
          }
          if(u<.167)assert.ok(v.distanceTo(lip)<.112,'Acqua fuori dall’ugello')
          if(u>-.206){
            const tip=v.set(0,0,0)
            for(let j=0;j<seam;j++)tip.add(edge.fromBufferAttribute(position,j))
            assert.ok(Math.abs(tip.z/seam-badge.position.z-.048)<.023,'Getto troppo lungo o corto')
          }
        }
        if(!dead||u<-.362||u>.94)assert.ok(!water.visible&&!water.count)
        if(dead&&u>-.205&&u<.163)assert.ok(water.count>=84)
        if(!dead||reduced||u<0)assert.ok(!print.visible&&!print.count)
        if(dead&&!reduced&&u>.28)assert.ok(print.visible&&print.count>=104)
        assert.ok(water.count<=water.instanceMatrix.count&&print.count<=print.instanceMatrix.count)
        actor.frame.updateMatrixWorld(true)
        let contact=false
        for(const m of [actor.body,...actor.outfit]){
          const a=m.geometry.attributes.position
          for(let j=0;j<a.count;j++){
            m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld)
            const x=v.x,y=v.y-floor,z=v.z
            if(z-front<nearest){nearest=z-front;hit=u}
            // Independently bound both side rail assemblies and the nozzle.
            // Neither should come into contact with a sleeve or ankle.
            hard=Math.min(hard,
              Math.max(Math.abs(x+3.46)-.223,-4.195-z,z+3.317),
              Math.max(Math.abs(Math.abs(x+2.815)-.542)-.045,y-1.312,-5.588-z,z+4.517))
            const level=z>=-5.052?.444:z>=-5.597?.222:0
            const gap=y-level
            clear=Math.min(clear,gap)
            if(gap>.00001)continue
            // A point directly over the slot between two bars does not
            // count as support. Require an ankle vertex on a steel strip.
            const pitch=(z+5.597)*12/.545
            if(level&&Math.abs(pitch-Math.floor(pitch)-.5)>.385)continue
            if(!m.skeleton.bones[m.geometry.attributes.skinIndex.getX(j)].name.startsWith('ankle'))continue
            contact=true
            supports.add(level)
          }
        }
        assert.ok(contact,'Appoggio perso a '+u)
        if(witnessWindow(s))for(const ratio of [4/3,16/9,844/390]){
          cam.aspect=ratio
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          const b=actor.joints.head.bone
          for(const y of [.04,.114,.216]){
            b.localToWorld(v.set(0,y,.098)).project(cam)
            assert.ok(v.z<1&&v.z>0&&Math.abs(v.x)<.68&&v.y>-.24&&v.y<.97)
          }
          if(!dead&&u<.61)for(const key of ['ankleR','ankleL']){
            actor.joints[key].bone.localToWorld(v.set(0,-.093,0)).project(cam)
            assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1)
          }
          projections++
        }
        closest=Math.min(closest,nearest)
        poses++
      }
      if(dead){
        assert.ok(Math.abs(hit)<.012&&nearest>.0009&&nearest<.003,'Colpo '+hit+' / '+nearest)
        wall=Math.min(wall,nearest)
      }else{
        assert.ok(nearest>.31)
        assert.deepEqual([...supports],[0,.222,.444])
      }
    }
    assert.ok(hard>.02&&clear>-.000001&&closest>=0)
    ids[0]='V001'
    activate(ids)
    cast.draw(frame('play',0,0,1.39),undefined,cam,rail)
    assert.ok(!shaft.visible)
    t.diagnostic(JSON.stringify({poses,projections,wall,clear,hard,railGap}))
  }finally{cast.release();activate(draw(0,0n))}
})
