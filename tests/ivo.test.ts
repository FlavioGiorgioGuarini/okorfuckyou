import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {Ventilation} from '../src/art/castBreather'
import {RailTravel} from '../src/art/placePlan'
import {activate,draw} from '../src/campaign'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

// Recover each press plane from the actual ring. Check the steel stop,
// the moving pads and the hose vertices, independently of the animation.
function measure(hose:Ventilation,first:boolean){
  const p=hose.geometry.attributes.position
  const ring=(first?30:57)*12
  const read=(i:number)=>new Vector3().fromBufferAttribute(p,ring+i)
  const origin=read(0).lerp(read(6),.5)
  const side=read(first?3:0).sub(origin).normalize()
  const up=read(first?6:3).sub(origin)
  const radius=up.length()
  const axis=side.clone().cross(up.normalize()).normalize()
  const v=new Vector3()
  let gap=Infinity
  for(let i=98*12;i<p.count;i++){
    v.fromBufferAttribute(p,i).sub(origin)
    if(Math.abs(v.dot(axis))<.011&&Math.abs(v.dot(side))<.029)
      gap=Math.min(gap,Math.abs(v.dot(up)))
  }
  for(let i=ring-7*12;i<ring+8*12;i++){
    v.fromBufferAttribute(p,i).sub(origin)
    if(Math.abs(v.dot(axis))<.011)assert.ok(Math.abs(v.dot(up))<=gap+.00001)
  }
  const free=read(-9*12).distanceTo(read(-9*12+6))*.5
  assert.ok(Math.abs(Math.min(gap,free)-radius)<.00001)
  return gap
}

test('Ivo · due strette distinte, battuta sul mantice e arresto del riflusso',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera()
  await cast.ready
  const ids=draw(0,0n)
  try{
    const hose=cast.getObjectByName('Circuito_Ivo')
    assert.ok(hose instanceof Ventilation)
    const {color}=hose.geometry.attributes
    const red=(i:number)=>color.getX(i*12)>color.getY(i*12)
    let checks=0
    const mobile=ids.slice()
    mobile.splice(3,0,...mobile.splice(7,1))
    for(const order of [ids,mobile]){
      activate(order)
      const slot=order.indexOf('V022')
      for(const reduced of [false,true])for(const mode of ['death','play','rescue']){
        const dead=mode==='death',cut=reactionTiming(slot,dead)
        const phase=mode==='play'?'play':'result'
        for(let i=-50;i<=65;i++){
          const age=i/100
          const s=frame(phase,slot,dead?1<<slot:0,(mode==='play'?1.5:cut)+age)
          s.reduced=reduced
          cast.draw(s,undefined,cam,rail)
          assert.ok(hose.visible&&hose.parent!.visible)
          assert.equal(hose.geometry.drawRange.count,hose.geometry.index!.count)
          const gapA=measure(hose,true),gapB=measure(hose,false)
          if(!dead||i<=-39)assert.ok(gapA>.0239)
          if(!dead||i<=-14)assert.ok(gapB>.0239)
          if(dead&&i>=-25)assert.ok(gapA<.0031)
          if(dead&&i>=0)assert.ok(gapB<.0031)
          assert.ok(!red(33)&&!red(56)&&!red(57))
          if(i===65)assert.equal(red(58),dead)
          if(!dead||i<=0)assert.ok(!red(81))
          checks++
        }
      }
    }
    const rosa=ids.slice()
    rosa[3]='V023'
    activate(rosa)
    cast.draw(frame('result',3,8,1.42),undefined,cam,rail)
    assert.ok(hose.visible&&!red(81))
    assert.ok(hose.geometry.drawRange.count<hose.geometry.index!.count)
    t.diagnostic(JSON.stringify({checks}))
  }finally{cast.release();activate(ids)}
})
