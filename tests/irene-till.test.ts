import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

import {WardSupports} from '../src/art/castSupport'
import {IreneTill} from '../src/art/ireneTill'
import {witnessLens,witnessWindow} from '../src/art/witnessLens'
test('Irene · il ponte libera le pale e le cinque monete arrivano sulla griglia senza tagliare il banco',async t=>{
  const ids=draw(0,0n)
  ids[0]='V006'
  activate(ids)
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,1.77,.055,41)
  try{
  await cast.ready
  const actor=cast.people[0],v=new Vector3()
  const bed=cast.getObjectByName('Irene · banco ribaltabile')
  assert.ok(bed instanceof IreneTill)
  const supports=cast.children.find(c=>c instanceof WardSupports)
  assert.ok(supports)
  const teeth=bed.rotor.geometry.attributes.position
  let longest=0
  for(let i=0;i<teeth.count;i++)longest=Math.max(longest,Math.hypot(teeth.getY(i),teeth.getZ(i)))
  assert.ok(longest>.328&&longest<=.331)
  const stats:Record<string,[number,number,number]>={}
  const trace=(key:string,d:number,u:number,dead:boolean)=>{if(!stats[key]||d<stats[key][0])stats[key]=[d,u,+dead]}
  for (const reduced of [false,true])for(const dead of [true,false])for(let n=-60;n<=154;n+=reduced?2:1){
  const u=n/120
  rail.vertical=.974+.026*Math.cos(n*.03)
  const deck=-3.57*rail.vertical
  const s={...frame('result',0,+dead,reactionTiming(0,dead)+u),reduced}
  cast.draw(s,undefined,camera,rail)
  assert.equal(supports.visible,false)
  const coin=cast.getObjectByName('coin')! as Mesh
  actor.frame.updateMatrixWorld(true)
  const {rotor,shutter}:IreneTill=bed
  const b=shutter.position
  const flip=shutter.quaternion.clone().invert()
  const tray=(v:Vector3)=>{v.sub(b).applyQuaternion(flip);return Math.max(Math.abs(v.x)-.623,Math.abs(v.z-.446)-.446,Math.abs(v.y+.05)-.05)}
  const gap=(v:Vector3)=>Math.max(Math.abs(v.x-rotor.position.x)-.512,Math.hypot(v.y-rotor.position.y,v.z-rotor.position.z)-.331)
  for (const mesh of [actor.body,...actor.outfit]){
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      trace('drum',gap(v),u,dead)
      trace('plate',tray(v),u,dead)
    }
  }
  if(dead&&n===0)assert.ok(rotor.position.z>-4.85,'il rotore deve essere in presa al contatto')
  trace('axisFront',-(rotor.position.z+4.85),u,dead)
  for(let i=0;i<5;i++){
   const c=i===4?coin:bed.loose[i]
   c.updateMatrixWorld(true)
   const a=c.geometry.attributes.position
   const active=dead&&u>1.17
   for(let j=0;j<a.count;j++){
      v.fromBufferAttribute(a,j).applyMatrix4(c.matrixWorld)
      if(active)trace('rest',v.y-deck-.51,u,dead)
      trace('change',gap(v),u,dead)
      trace('till',tray(v),u,dead)
   }
  }
  for(const ratio of [4/3,16/9,844/390])if(witnessWindow(s)){
    camera.aspect=ratio
    witnessLens(s,camera,actor)
    camera.updateMatrixWorld(true)
    v.copy(coin.position).project(camera)
    if(u>=(dead?.557:.721))trace('focus',1-Math.max(Math.abs(v.x),Math.abs(v.y)),u,dead)
    else{
     for(let h of [.04,.114,.216]){
      actor.joints.head.bone.localToWorld(v.set(0,h,.098)).project(camera)
      trace('eyes',1-Math.max(Math.abs(v.x),Math.abs(v.y)),u,dead)
     }
    }
  }
  }
  t.diagnostic(JSON.stringify(stats))
  for(const key of ['drum','plate','change','till','rest','eyes','focus']){
    assert.ok(stats[key][0]>=0,key+' '+stats[key])
  }
  assert.ok(stats.axisFront[0]>-.33)
  assert.ok(stats.axisFront[0]<-.125)
  assert.ok(stats.drum[0]<.014)
  assert.ok(stats.rest[0]<.001)
  cast.draw(frame('play',1,0,1.3),undefined,camera,rail)
  assert.ok(!bed.visible)
  }finally{cast.release();activate(draw(0,0n))}
})
