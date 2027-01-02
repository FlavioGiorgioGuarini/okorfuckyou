import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,catalogue,draw,people,wardOf} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {wardPose} from '../src/art/castBay'
import {part} from '../src/art/castScore'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

async function build(){
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene)
  await cast.ready
  return cast
}

test('Cento identità su un unico cast, due esiti visivamente distinti e ripetibili',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera()
  const faces=new Set<string>(),takes=new Set<string>(),tokens=new Set<string>()
  const seen=new Set<string>()
  try{
    for(let n=0n;n<8n;n++){
      activate(draw(220,n))
      for(const {id,slot} of people){
        if(seen.has(id))continue
        const actor=cast.people[slot]
        const mat=actor.body.material as ShaderMaterial
        for(const lost of [false,true]){
          const take:number[]=[]
          for(const age of [.12,.38,.72,1.08]){
            const s=frame('result',slot,lost?1<<slot:0,reactionTiming(slot,lost)+age)
            cast.draw(s,undefined,cam,rail)
            const keeper=cast.getObjectByName('Oggetti dei testimoni')
            assert.ok(keeper?.visible)
            const token=part(id)[3]
            // The foil, prescriptions and tile now have several articulated
            // parts. The shared handheld placeholder must stay hidden.
            const assembly={V011:'Claudia · cavo del trituratore',V012:'Ernesto · presa e filtro',
              V014:'Youssef · ceramica votiva'}[id]
            const held=keeper.getObjectByName(token)
            if(assembly){
              assert.ok(keeper.getObjectByName(assembly)?.visible,id+' '+assembly)
              assert.ok(held&&!held.visible,id+' doppio oggetto')
              const detail=id==='V011'?'Foglia battuta':id==='V014'?'Piastrella · bassorilievo':'Portaricette'
              assert.ok(keeper.getObjectByName(detail)?.visible,id+' '+token)
              if(id==='V012')assert.equal(keeper.getObjectByName('La tua grafia')?.visible,lost&&age>.51)
            }else assert.ok(held?.visible,id+' '+token)
            tokens.add(token)
            assert.ok(actor.frame.visible)
            const joint=actor.joints.head
            const pose=[...joint.q.toArray(),...joint.p.toArray(),...actor.joints.wristR.p.toArray()]
            assert.ok(pose.every(Number.isFinite))
            take.push(...pose)
            cast.draw({...s,dt:0},undefined,cam,rail)
            assert.deepEqual([...joint.q.toArray(),...joint.p.toArray(),...actor.joints.wristR.p.toArray()],pose)
          }
          takes.add(take.map(v=>v.toFixed(5)).join('/'))
        }
        seen.add(id)
        faces.add(mat.uniforms.form.value.toArray().map((n:number)=>n.toFixed(4)).join('/'))
      }
    }
    t.diagnostic(JSON.stringify({actors:seen.size,props:tokens.size,faces:faces.size,performances:takes.size}))
    assert.equal(faces.size,100)
    assert.equal(seen.size,catalogue.length)
    assert.equal(takes.size,200)
    assert.ok(tokens.size>=60)
    const ids=draw(0,0n)
    activate(ids)
    const s=frame('result',7,0,reactionTiming(7,false)+.08)
    const p=wardPose(s,-3.584)
    activate(ids,catalogue.map(()=>({saves:0,deaths:2,last:true,streak:2})))
    assert.notEqual(wardPose(s,-3.584).look,p.look)
  }finally{cast.release();activate(draw(0,0n))}
})

test('Matilde · il bordo resta nella pinza fino al distacco, la mano opposta libera la busta',async t=>{
  activate(draw(0,0n))
  const slot=people.findIndex(v=>v.id==='V092')
  const cast=await build(),actor=cast.people[slot],rail=new RailTravel(),cam=new PerspectiveCamera()
  const v=new Vector3()
  const g=actor.body.geometry
  const w=actor.body.skeleton.bones.indexOf(actor.joints.wristR.bone)
  const indices=Array.from({length:g.attributes.skinIndex.count},(_,i)=>i)
    .filter(i=>g.attributes.skinIndex.getX(i)===w&&g.attributes.finger.getX(i)>0)
  assert.equal(indices.length,500)
  let sync=0,worst=0,clearance=Infinity
  try{
    for(const mode of [0,1,2])for(let f=0;f<=120;f++){
      const u=f/120-.2
      const time=mode?reactionTiming(slot,mode===2)+u:1+f/8
      const s=frame(mode?'result':'play',slot,mode===2?32767:0,time)
      cast.draw(s,undefined,cam,rail)
      actor.frame.updateMatrixWorld(true)
      const letter=cast.getObjectByName('letter')
      assert.ok(letter instanceof Mesh)
      if(mode!==2||u<=.37){
        worst=Math.max(worst,actor.joints.wristL.p.distanceTo(actor.letterWrist))
        sync++
      }
      letter.updateMatrixWorld(true)
      const inverse=letter.matrixWorld.clone().invert().multiply(actor.frame.matrixWorld)
      for(const i of indices){
        actor.body.getVertexPosition(i,v).applyMatrix4(inverse)
        clearance=Math.min(clearance,Math.max(Math.abs(v.x)-.16,Math.abs(v.y)-.099,Math.abs(v.z)-.005))
      }
    }
    t.diagnostic(JSON.stringify({sync,worst,clearance}))
    assert.ok(worst<.00001)
    assert.ok(clearance>.004)
  }finally{cast.release()}
})


test('Beatrice e Omar · libro e fibbia oltre la sponda, senza passare attraverso i pazienti',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera()
  try{
    for(const id of ['V025','V026']){
      const ids=draw(0,0n)
      ids[3]=id
      activate(ids)
      const actor=cast.people[3]
      const g=actor.body.geometry,p=g.attributes.position
      const v=new Vector3()
      for(let mode=0;mode<3;mode++){
        let clearance=Infinity
        for(let i=0;i<32;i++){
          const time=mode?reactionTiming(3,mode===2)-.1+i*.054:1+i*.21
          const s=frame(mode?'result':'play',3,mode===2?32767:0,time)
          cast.draw(s,undefined,cam,rail)
          actor.frame.updateMatrixWorld(true)
          const token=cast.getObjectByName(part(id)[3]) as Mesh
          token.updateMatrixWorld(true)
          const inv=token.matrixWorld.clone().invert().multiply(actor.frame.matrixWorld)
          const {min,max}=token.geometry.boundingBox!
          for(let j=0;j<p.count;j++){
            if(p.getY(j)<.7)continue
            actor.body.getVertexPosition(j,v).applyMatrix4(inv)
            const dist=Math.max(min.x-v.x,v.x-max.x,min.y-v.y,v.y-max.y,min.z-v.z,v.z-max.z)
            clearance=Math.min(clearance,dist)
          }
        }
        assert.ok(clearance>.001,id+' '+mode+' '+clearance)
        t.diagnostic(JSON.stringify({id,mode,clearance}))
      }
    }
  }finally{cast.release();activate(draw(0,0n))}
})

test('Cento vite · le braccia non si invertono sul torace, le mani restano distinte',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera()
  let poses=0,elbow=Infinity,gap=Infinity
  try{
    for(const [index,{id}] of catalogue.entries()){
      const slots=draw(0,0n)
      const stage=slots.findIndex(code=>wardOf(Number(code.slice(1))-1)===wardOf(index))
      slots[stage]=id
      activate(slots)
      const b=cast.people[stage].joints
      for(const dead of [true,false])for(let i=-6;i<=50;i++){
        const s=frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+i/30)
        cast.draw(s,undefined,cam,rail)
        const center=(b.upperL.p.x+b.upperR.p.x)/2
        const reach=Math.min(b.elbowL.p.x-center,center-b.elbowR.p.x)
        const width=b.wristR.p.distanceTo(b.wristL.p)
        assert.ok(reach>.1,id+' gomito '+i+' '+reach)
        assert.ok(width>.103,id+' polsi '+i+' '+width)
        gap=Math.min(gap,width)
        elbow=Math.min(elbow,reach)
        poses++
      }
    }
    t.diagnostic(JSON.stringify({poses,elbow,gap}))
  }finally{cast.release();activate(draw(0,0n))}
})

test('Cento vite · rilascio continuo di presa e carico a 60 Hz nei due esiti',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera()
  const joints=['elbowL','elbowR','wristL','wristR']
  const prior=joints.map(()=>new Vector3()),v=new Vector3()
  let poses=0,maxElbow=0,maxWrist=0
  try{
    for(const [index,{id}] of catalogue.entries()){
      const slots=draw(0,0n)
      const stage=slots.findIndex(code=>wardOf(Number(code.slice(1))-1)===wardOf(index))
      slots[stage]=id
      activate(slots)
      const actor=cast.people[stage]
      for(const reduced of [false,true])for(const dead of [true,false])for(let i=-9;i<=87;i++){
        const s=frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+i/60)
        cast.draw({...s,reduced},undefined,cam,rail)
        assert.ok(actor.frame.visible)
        actor.frame.updateMatrix()
        for(let k=0;k<joints.length;k++){
          v.copy(actor.joints[joints[k]].p).applyMatrix4(actor.frame.matrix)
          const distance=i===-9?0:prior[k].distanceTo(v)
          // Peak displacement in scene metres per 1/60 s. Before the new
          // cable hand-off Teo's wrist travelled .238 m in a single frame.
          assert.ok(distance<(k<2?.13:.14),id+' '+joints[k]+' '+i+' '+distance+(reduced?' ridotto':''))
          if(k<2)maxElbow=Math.max(maxElbow,distance)
          else maxWrist=Math.max(maxWrist,distance)
          prior[k].copy(v)
        }
        poses++
      }
    }
    t.diagnostic(JSON.stringify({poses,maxWrist,maxElbow}))
  }finally{cast.release();activate(draw(0,0n))}
})
