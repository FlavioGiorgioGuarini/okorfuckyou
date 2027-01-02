import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Group,InstancedMesh,Matrix4,Mesh,PerspectiveCamera,Vector3} from 'three'
import {Chains,shackle} from '../src/art/chains'
import {attackAt} from '../src/art/attack'
import type {Ink} from '../src/art/ink'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {LetterInsert,letterCut} from '../src/art/lastLetter'
import {witnessLens,witnessWindow} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame,makeFace} from '../tools/face-scan'

// Retain the original geometry, initial pose and all morph targets. Node
// cannot decode the embedded textures, so omit only their references.
async function model(path:string){
  const buf=await readFile('public/art/'+path+'.glb')
  const end=20+buf.readUInt32LE(12)
  const json=JSON.parse(buf.toString('utf8',20,end))
  delete json.images
  delete json.textures
  json.materials=json.materials.map(()=>({}))
  buf.fill(32,20,end)
  buf.write(JSON.stringify(json),20)
  return (await new GLTFLoader().parseAsync(Uint8Array.from(buf).buffer,'')).scene
}

test('Matilde · il foglio raggiunge il piano e resta leggibile nelle nove posizioni del tunnel',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,1.77,.055,41)
  const p=new Vector3()
  let gap=Infinity,seen=0,width=Infinity,checks=0,worst=0
  try{
    await cast.ready
    cast.fitMatilde(await model('v10/lettera'))
    const insert=cast.getObjectByName('Matilde · foglio manoscritto')
    assert.ok(insert instanceof LetterInsert)
    for(let i=3;i<=11;i++){
      const ids=draw(0,0n)
      ids.splice(7,1)
      ids.splice(i,0,'V092')
      activate(ids)
      const offer=frame('result',i,0,reactionTiming(i,false)+.87)
      cast.draw(offer,undefined,camera,rail)
      assert.ok(!insert.visible)
      for(const reduced of [true,false]){
        let readings=0
        for(let j=25;j<=157;j++){
          const u=j/120,s={...frame('result',i,1<<i,reactionTiming(i,true)+u),reduced}
          rail.vertical=.973+.027*Math.cos(j*.05)
          cast.draw(s,undefined,camera,rail)
          if(u<.497)assert.ok(!insert.visible)
          if(u<.53)continue
          assert.ok(insert.visible)
          const {position:a}=insert.geometry.attributes
          const item=cast.getObjectByName('letter')!
          const back=item.quaternion.clone().invert()
          let clearance=Infinity
          for(let k=0;k<a.count;k++){
            p.fromBufferAttribute(a,k)
            clearance=Math.min(clearance,p.y+3.584*rail.vertical)
            p.sub(item.position).applyQuaternion(back)
            worst=Math.max(worst,p.y+.099)
          }
          gap=Math.min(gap,clearance)
          assert.ok(clearance>=0)
          if(u>=1.05)assert.ok(clearance<.001)
          checks++
          if(!witnessWindow(s)||u<letterCut)continue
          for(const ratio of [4/3,16/9,844/390]){
            camera.aspect=ratio
            assert.ok(witnessLens(s,camera,cast.people[i]))
            camera.updateMatrixWorld(true)
            let l=Infinity,r=-Infinity
            for(let k=0;k<a.count;k++){
              p.fromBufferAttribute(a,k).project(camera)
              assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1)
              l=Math.min(l,p.x);r=Math.max(r,p.x)
            }
            width=Math.min(width,(r-l)*.5)
            if(u>.84)readings++
            seen++
          }
        }
        if(!reduced)assert.ok(readings>=70)
      }
    }
    t.diagnostic(JSON.stringify({gap,seen,checks,width,worst}))
    assert.ok(width>.18)
    cast.draw(frame('play',3,0,1.4),undefined,camera,rail)
    assert.ok(!insert.visible)
  }finally{cast.release();activate(draw(0,0n))}
})

test('Matilde · le maglie proiettate lasciano libero il profilo nei due controcampi',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,1,.055,41)
  const chains=new Chains(),head=new Group(),rig=await makeFace(1)
  const noop=()=>{}
  const pins=[0,1,2,3].map(i=>shackle(rig,i,{tube:noop,disc:noop,line:noop} as unknown as Ink))
  const links=chains.children[0] as InstancedMesh
  links.geometry.computeBoundingBox()
  const vp=new Matrix4(),element=new Matrix4(),screen=new Matrix4()
  const link=new Box3(),profile=new Box3()
  // Region covering both ears and the eyes in head bone space. Project
  // conservative boxes for each link, including the thickness of the bar.
  const ears=new Box3(new Vector3(-.112,.042,-.092),new Vector3(.112,.208,.092))
  let gap=Infinity,checks=0
  try{
    await cast.ready
    head.position.z=-13
    for(let i=3;i<=11;i++){
      const ids=draw(0,0n)
      ids.splice(7,1)
      ids.splice(i,0,'V092')
      activate(ids)
      for(const dead of [true,false])for(let n=0;n<56;n++){
        const u=(dead?-.339:.515)+n/60
        const s=frame('result',i,dead?(1<<(i+1))-1:0,reactionTiming(i,dead)+u)
        const r=3.68+.12*Math.sin(s.time*3)
        head.scale.set(r*.904,r,r)
        head.rotation.y=.05*Math.cos(s.time)
        chains.update(head,pins,attackAt(s),s.time,s,rail)
        cast.draw(s,undefined,camera,rail)
        const actor=cast.people[i]
        for(const ratio of [4/3,16/9,844/390]){
          camera.aspect=ratio
          assert.ok(witnessLens(s,camera,actor))
          camera.updateMatrixWorld(true)
          vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
          profile.copy(ears).applyMatrix4(screen.multiplyMatrices(vp,actor.joints.head.bone.matrixWorld))
          for(let k=0;k<links.count;k++){
            links.getMatrixAt(k,element)
            link.copy(links.geometry.boundingBox!).applyMatrix4(screen.multiplyMatrices(vp,element))
            gap=Math.min(gap,Math.max(profile.min.x-link.max.x,link.min.x-profile.max.x,
              profile.min.y-link.max.y,link.min.y-profile.max.y))
            checks++
          }
        }
      }
    }
    t.diagnostic(JSON.stringify({gap,checks}))
    assert.ok(checks>65000&&gap>.035)
  }finally{cast.release();chains.release();rig.release();activate(draw(0,0n))}
})
