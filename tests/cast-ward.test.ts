import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,ShaderMaterial,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {AlmaBody} from '../src/art/almaBody'
import {glassPose} from '../src/art/almaPose'
import {wardPose,filterGrip,filterGripRadius} from '../src/art/castBay'
import {portraits} from '../src/art/castLight'
import {RailTravel} from '../src/art/placePlan'
import {frame} from '../tools/face-scan'

async function fromDisk(){
  const raw=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene)
  await cast.ready
  return cast
}

test('Una persona accanto al proprio strumento. Verdetto, appoggio, pausa e cambio di fase',async()=>{
  const cast=await fromDisk(),cam=new PerspectiveCamera(),rail=new RailTravel(),texture=new Texture()
  cast.derma(texture)
  try{
    assert.equal(new Set(portraits.map(p=>p.join('/'))).size,15)
    for(let i=0;i<14;i++){
      const actor=cast.people[i]
      const mat=actor.body.material as ShaderMaterial
      assert.equal(mat.uniforms.derma.value,texture)
      assert.equal(actor.body.skeleton.bones.length,18)
      const finger=actor.body.geometry.getAttribute('finger')
      for(let d=1;d<=5;d++){
        let n=0
        for(let j=0;j<finger.count;j++)if(finger.getX(j)===d)n++
        assert.equal(n,200)
      }
      const play=frame('play',i,i===1?1:0,3.8)
      const dead=frame('result',i,1<<i,1.9)
      const saved=frame('result',i,0,1.9)
      for(const s of [play,dead,saved]){
        cast.draw(s,undefined,cam,rail)
        assert.deepEqual(cast.people.filter(a=>a.frame.visible).map(a=>a.id),[i])
        cast.updateMatrixWorld(true)
        const bone=actor.joints.head.bone
        const first=bone.matrixWorld.toArray()
        assert.ok(first.every(Number.isFinite))
        cast.draw({...s,dt:0},undefined,cam,rail)
        cast.updateMatrixWorld(true)
        assert.deepEqual(bone.matrixWorld.toArray(),first)
        const pose=wardPose(s,-3.584)
        if(i===2&&s.phase==='play')assert.ok(pose.aerial!>0)
        if(i===3||i===11)assert.ok(pose.recline!< -1.14)
      }
      assert.notEqual(wardPose(saved,-3.584).dip,wardPose(dead,-3.584).dip)
    }
    cast.draw(frame('entry',0,0,2),undefined,cam,rail)
    assert.equal(cast.visible,false)
  }finally{cast.release();texture.dispose()}
})

test('Dario resta in presa mentre il tunnel si comprime, la piena libera le dita e il corpo cede',async()=>{
  const cast=await fromDisk(),actor=cast.people[1],g=actor.body.geometry
  const w=actor.body.skeleton.bones.indexOf(actor.joints.wristL.bone)
  const digits=Array.from({length:g.attributes.position.count},(_,i)=>i).filter(i=>g.attributes.skinIndex.getX(i)===w).slice(-500)
  const tip=new Vector3()
  try{
    for(let i=0;i<121;i++){
      const s=frame('play',1,1,1.35+i/10)
      const p=wardPose(s,-3.584*(.974+.026*Math.cos(i*.51)))
      const grip=filterGrip(s)
      assert.deepEqual(grip.toArray().map(x=>+x.toFixed(3)),[2.75,-.994,-4.88])
      actor.pose(p)
      actor.frame.updateMatrixWorld(true)
      assert.ok(actor.handle.distanceTo(grip)<.00001)
      const elbow=actor.joints.elbowL.p.clone().applyMatrix4(actor.frame.matrixWorld)
      const head=actor.joints.head.p.clone().applyMatrix4(actor.frame.matrixWorld)
      const wrist=actor.joints.wristL.p.clone().applyMatrix4(actor.frame.matrixWorld)
      assert.ok(elbow.x-head.x>.3&&elbow.distanceTo(head)>.71)
      assert.ok(wrist.clone().sub(elbow).angleTo(grip.clone().sub(wrist))<Math.PI/4)
      const nearest=Array(5).fill(Infinity)
      for(const [j,k] of digits.entries()){
        actor.body.getVertexPosition(k,tip).applyMatrix4(actor.frame.matrixWorld).sub(grip)
        const d=Math.floor(j/100)
        nearest[d]=Math.min(nearest[d],Math.hypot(tip.x,tip.y))
        assert.ok(Math.abs(tip.z)<.122)
      }
      assert.ok(nearest.every(r=>r>=filterGripRadius-.00001&&r<=filterGripRadius+.002))
    }
    const death=wardPose(frame('result',1,3,2.1),-3.584)
    const rescue=wardPose(frame('result',1,1,2.1),-3.584)
    assert.equal(death.hold,0)
    assert.ok(death.collapse!>.2&&rescue.collapse===0)
  }finally{cast.release()}
})

test('Nora · la fune termina nella presa e si separa alla recisione',async()=>{
  const cast=await fromDisk(),cam=new PerspectiveCamera(),rail=new RailTravel()
  const actor=cast.people[2],g=actor.body.geometry,tip=new Vector3()
  const w=actor.body.skeleton.bones.indexOf(actor.joints.wristL.bone)
  const digits=Array.from({length:g.attributes.position.count},(_,i)=>i).filter(i=>g.attributes.skinIndex.getX(i)===w).slice(-500)
  try{
    for(let i=0;i<61;i++){
      const s=frame('play',2,1,.84+i*.12)
      rail.vertical=.974+.026*Math.cos(i)
      cast.draw(s,undefined,cam,rail)
      cast.updateMatrixWorld(true)
      const p=wardPose(s,-3.584*rail.vertical)
      assert.ok(p.target&&actor.handle.distanceTo(p.target)<1e-5)
      const elbow=actor.joints.elbowL.p.clone().applyMatrix4(actor.frame.matrixWorld)
      const wrist=actor.joints.wristL.p.clone().applyMatrix4(actor.frame.matrixWorld)
      assert.ok(wrist.clone().sub(elbow).angleTo(p.target.clone().sub(wrist))<Math.PI/6)
      const nearest=Array(5).fill(Infinity)
      for(const [j,k] of digits.entries()){
        actor.body.getVertexPosition(k,tip).applyMatrix4(actor.frame.matrixWorld).sub(p.target!)
        const d=Math.floor(j/100)
        nearest[d]=Math.min(nearest[d],Math.hypot(tip.x,tip.y))
      }
      assert.ok(nearest.every(r=>r>=.02548&&r<.0277))
    }
    for(let i=0;i<136;i++){
      const s=frame('result',2,0,.52+i/120)
      const p=wardPose(s,-3.584*(.974+.026*Math.cos(i*.51)))
      actor.pose(p)
      assert.equal(p.hold,1)
      assert.ok(actor.handle.distanceTo(p.target!)<1e-5)
    }
    const fall=wardPose(frame('result',2,5,1.52),-3.584)
    assert.equal(fall.hold,0)
    assert.equal(fall.aerial,0)
  }finally{cast.release()}
})

test('Alma · gli unici bordi aperti delle braccia sono i due innesti alle spalle',()=>{
  const body=new AlmaBody()
  // Skip the neck, robe, collar and six buttons in the submitted triangle
  // stream. Exact float triplets expose any split palm, cuff or elbow.
  const first=6*(44*23+128*51+12*82+6*14*7)
  try{
    for(const t of [0,.16,2.1,8.35,9.76,12.85]){
      body.draw(glassPose(t,16/9,false))
      const g=body.geometry,raw=g.attributes.position
      const nodes=new Map<string,number>(),edges=new Map<number,number>()
      function vertex(i:number){
        const key=[raw.getX(i),raw.getY(i),raw.getZ(i)].join(',')
        if(!nodes.has(key))nodes.set(key,nodes.size)
        return nodes.get(key)!
      }
      for(let i=first;i<g.drawRange.count;i+=3){
        const tri=[vertex(i),vertex(i+1),vertex(i+2)]
        for(let j=0;j<3;j++){
          const a=tri[j],b=tri[(j+1)%3]
          const key=Math.min(a,b)*65536+Math.max(a,b)
          edges.set(key,(edges.get(key)??0)+1)
        }
      }
      let open=0
      for(const n of edges.values()){
        if(n===1)open++
        else assert.equal(n,2)
      }
      assert.equal(open,2*42)
    }
  }finally{
    body.geometry.dispose()
    body.material.dispose()
    body.grip.material.dispose()
  }
})

test('Maniche · uno strato solidale al gomito al posto dei cilindri rigidi',async()=>{
  const cast=await fromDisk()
  try{
    for(const [id,material] of [[1,1],[4,2],[11,3],[6,4]]){
      const actor=cast.people[id],body=actor.body
      const {finger,skinIndex}=body.geometry.attributes
      const costume=actor.outfit[0].geometry.attributes.skinIndex
      assert.equal((body.material as ShaderMaterial).uniforms.gauntlet.value,material)
      for(const side of ['L','R']){
        const bone=body.skeleton.bones.findIndex(b=>b.name==='elbow'+side)
        let count=0
        for(let i=0;i<skinIndex.count;i++)if(skinIndex.getX(i)===bone){
          assert.equal(finger.getY(i),-1)
          count++
        }
        assert.ok(count>200)
        for(let i=0;i<costume.count;i++)assert.notEqual(costume.getX(i),bone)
      }
    }
  }finally{cast.release()}
})

test('Obitorio · le due maniche restano fra le sponde e sopra il fondo in entrambe le reazioni',async t=>{
  const cast=await fromDisk(),actor=cast.people[11],v=new Vector3()
  const body=actor.body,skin=body.geometry.attributes.skinIndex
  const indices=Array.from({length:skin.count},(_,k)=>k)
    .filter(k=>/^(upper|elbow|wrist)/.test(body.skeleton.bones[skin.getX(k)].name))
  // Same rest coordinates as the travelling tray in castSupport. Extend
  // the top edge down to the deck and reserve space for cloth wrinkles.
  let side=Infinity,bed=Infinity,count=0
  try{
    for(const mode of [0,1,2])for(let f=0;f<=210;f++){
      const s=frame(mode?'result':'play',11,mode===2?16383:0,f/60)
      actor.pose(wardPose(s,-3.584))
      actor.frame.updateMatrixWorld(true)
      for(const k of indices){
        body.getVertexPosition(k,v)
        side=Math.min(side,.289-Math.abs(v.x))
        bed=Math.min(bed,v.z+.0825)
        count++
      }
    }
    t.diagnostic(JSON.stringify({count,side,bed}))
    assert.ok(count>1e6&&side>.017&&bed>.05)
  }finally{cast.release()}
})
