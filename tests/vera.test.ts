import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {VeraNeedle} from '../src/art/vera'
import {Cast} from '../src/art/cast'
import {injury} from '../src/art/trauma'
import {witnessLens} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {activate,draw} from '../src/campaign'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Vera · la cruna si riempie solo dopo il colpo, a braccio bloccato la punta scrive sul vassoio',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const slots=draw(0,0n),stage=slots.indexOf('V057')
  activate(slots)
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  try{
    const actor=cast.people[stage],body=actor.body
    const machine=cast.getObjectByName('Cruna di Vera')
    assert.ok(machine instanceof VeraNeedle)
    const {needle,tray,brake,bead,silk}=machine
    const arm=machine.getObjectByName('Braccio')!
    const site=injury('V057')
    const axis=new Vector3(),view=new Vector3(),rest=new Vector3(),a=new Vector3(),delta=new Vector3()
    const hand:number[]=[]
    for(let i=0;i<body.geometry.attributes.position.count;i++){
      const bone=body.skeleton.bones[body.geometry.attributes.skinIndex.getX(i)]
      if(/^(wrist|elbow|upper)/.test(bone.name))hand.push(i)
    }
    let checks=0,clearance=Infinity,grip=Infinity,cycles=0
    cast.draw(frame('play',stage,0,2),undefined,cam,rail)
    assert.ok(machine.visible&&silk.visible&&!bead.visible)
    const origin=needle.position.clone()
    for(const dead of [false,true]){
      for(let tick=-36;tick<=177;tick++){
        const age=tick/120
        const s=frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+age)
        cast.draw(s,undefined,cam,rail)
        assert.ok(machine.visible)
        axis.set(0,1,0).applyQuaternion(needle.quaternion)
        const rib=actor.joints.ribcage,f=actor.frame
        rest.set(site.x,site.y-1.14,site.z).applyQuaternion(rib.q).add(rib.p)
          .multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
        const depth=delta.subVectors(rest,needle.position).dot(axis)
        if(dead){
          if(tick===0)assert.ok(Math.abs(depth)<1e-8)
          if(age>.09&&age<.157)assert.ok(depth>.2)
          if(age<.172)assert.ok(!bead.visible)
          if(age>.5){
            assert.ok(bead.visible)
            assert.ok(delta.copy(needle.position).addScaledVector(axis,.226).distanceTo(bead.position)<1e-8)
          }
        }else{
          assert.ok(!bead.visible)
          assert.ok(depth<-.038)
          if(age>1){
            const cord=silk.geometry.attributes.position
            const loose=delta.fromBufferAttribute(cord,cord.count-1)
            assert.ok(loose.distanceTo(needle.position)>.12)
            const radius=delta.subVectors(needle.position,tray.position)
            assert.ok(Math.abs(radius.y)<1e-8)
            assert.ok(Math.abs(radius.length()-.058)<1e-8)
            cycles+=Number(radius.x>0)
          }
        }
        f.updateMatrixWorld(true)
        for(const i of hand){
          body.getVertexPosition(i,a).applyMatrix4(body.matrixWorld)
          const axial=delta.subVectors(a,needle.position).dot(axis)
          if(axial>=0&&axial<=.42){
            const r=axial<.184?.013:axial<.295?.029:.046
            clearance=Math.min(clearance,delta.addScaledVector(axis,-axial).length()-r)
          }
          const along=delta.subVectors(a,arm.position).dot(arm.up)
          if(along>=0&&along<=arm.scale.y)clearance=Math.min(clearance,delta.addScaledVector(arm.up,-along).length()-.034)
          if(Math.abs(a.y-tray.position.y)<.028)clearance=Math.min(clearance,Math.hypot(a.x-tray.position.x,a.z-tray.position.z)-.166)
          const z=Math.abs(a.z+5.47-brake.position.z+.0275)
          if(z<.1485){
            const margin=Math.hypot(a.x-3.541,a.y+3.584*rail.vertical-2.38)-.021
            grip=Math.min(grip,margin)
          }
        }
        for(const ratio of [4/3,16/9,844/390]){
          cam.aspect=ratio
          if(!witnessLens(s,cam,actor))continue
          cam.updateMatrixWorld(true)
          view.copy(needle.position)
          if(dead&&bead.visible)view.copy(bead.position)
          view.project(cam)
          assert.ok(Math.max(Math.abs(view.x),Math.abs(view.y))<.97&&Math.abs(view.z)<1)
          checks++
        }
      }
    }
    t.diagnostic(JSON.stringify({checks,grip,clearance,cycles}))
    assert.ok(checks>650&&grip>0&&grip<.005&&clearance>.01&&cycles>4&&cycles<54)
    cast.draw({...frame('result',stage,1<<stage,1.31),reduced:true},undefined,cam,rail)
    assert.ok(!bead.visible)
    cast.draw(frame('play',stage+1,0,2),undefined,cam,rail)
    assert.ok(!machine.visible)
    cast.draw(frame('play',stage,0,2),undefined,cam,rail)
    assert.ok(machine.visible&&silk.visible&&!bead.visible&&needle.position.distanceTo(origin)<1e-8)
  }finally{cast.release()}
})
