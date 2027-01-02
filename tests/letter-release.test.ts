import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Line3,Mesh,PerspectiveCamera,ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw,people} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {ramp,type Player} from '../src/art/castMotion'
import {letterThumb,openThumb} from '../src/art/castWrists'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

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

// getVertexPosition alone misses the five digit adjustments in fingerVolume.
// Reconstruct those offsets in bind space until the limp blend starts.
function pads(actor:Player){
  const {position,skinIndex,uv,finger}=actor.body.geometry.attributes
  const wrist=actor.joints.wristL
  const w=actor.body.skeleton.bones.indexOf(wrist.bone)
  const indices=Array.from({length:skinIndex.count},(_,i)=>i).filter(i=>skinIndex.getX(i)===w)
  const v=new Vector3()
  assert.equal(indices.length,635)
  return (letter:Mesh)=>{
    const lose=(actor.body.material as ShaderMaterial).uniforms.letterGrip.value-1
    assert.ok(lose>=0&&lose<=1)
    actor.frame.updateMatrixWorld(true)
    letter.updateMatrixWorld(true)
    const inverse=letter.matrixWorld.clone().invert().multiply(actor.frame.matrixWorld)
    const gaps=Array<number>(6).fill(Infinity)
    for(const i of indices){
      const t=uv.getY(i),f=finger.getX(i)
      v.fromBufferAttribute(position,i)
      if(!f)actor.body.getVertexPosition(i,v)
      else{
        if(f===5){
          const r=(v.x-.225+.044*t)/Math.cos(.78)
          const j=Math.round(finger.getY(i)*9),a=letterThumb[j],b=openThumb[j]
          const k=ramp(lose,.04*t,.90+.1*t)
          const [x,y,dx,dy]=a.map((l,i)=>l+(b[i]-l)*k),d=Math.hypot(dx,dy)
          v.x=.232-x+dx/d*r
          v.y=.848-y+dy/d*r
          v.z+=-.021*Math.sin(t*2.35)+.011*Math.sin(t*2.67)+(.015*k-.008)*t*t
        }else{
          const len=[.064,.079,.086,.079][f-1]
          const r=(v.x-.225-len*(Math.cos(.51*t)-1)/.51)/Math.cos(.51*t)
          const reach=ramp(f,2,4),fan=ramp(lose,.01+.13*reach,.78+.22*reach)
          v.x=.225-(.009+.0046*reach-.012*fan)*ramp(t,.08,.72)+r-.010*t*t*t*fan
          v.y+=.005*fan*reach*t
          v.z+=.006*(f-2.5)*fan*t*t
        }
        v.set(v.x-.232,v.y-.848,v.z-.015).applyQuaternion(wrist.q).add(wrist.p)
      }
      v.applyMatrix4(inverse)
      gaps[f]=Math.min(gaps[f],Math.max(Math.abs(v.x)-.16,Math.abs(v.y)-.099,Math.abs(v.z)-.005))
    }
    return gaps
  }
}

// At full collapse the fingertips must pass outside the thigh and shin.
function legClearance(actor:Player,side:'R'|'L'){
  const {skinIndex}=actor.body.geometry.attributes
  const joint=(name:string)=>actor.joints[name+side]
  const bone=actor.body.skeleton.bones.indexOf(joint('wrist').bone)
  const indices=Array.from({length:skinIndex.count},(_,i)=>i).filter(i=>skinIndex.getX(i)===bone)
  const thigh=new Line3(joint('thigh').p,joint('knee').p)
  const shin=new Line3(joint('knee').p,joint('ankle').p)
  const p=new Vector3(),v=new Vector3()
  return ()=>{
    actor.frame.updateMatrixWorld(true)
    let gap=Infinity
    for(const i of indices){
      actor.body.getVertexPosition(i,p)
      gap=Math.min(gap,thigh.closestPointToPoint(p,true,v).distanceTo(p),shin.closestPointToPoint(p,true,v).distanceTo(p))
    }
    return gap
  }
}

test('Matilde · presa, scivolamento fra i polpastrelli e appoggio della busta piegata',async t=>{
  activate(draw(0,0n))
  const slot=people.findIndex(v=>v.id==='V092')
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const letter=await model('v10/lettera')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  try{
    await cast.ready
    cast.fitMatilde(letter)
    const check=pads(cast.people[slot])
    const left=legClearance(cast.people[slot],'L'),right=legClearance(cast.people[slot],'R')
    const sheet=letter.parent!
    const size=new Box3().setFromObject(sheet,true).getSize(new Vector3())
    assert.ok(size.distanceTo(new Vector3(.32,.198,.01))<.000001)
    for(const reduced of [false,true]){
      const pose=(u:number,dead=true)=>{
        const s=frame('result',slot,dead?1<<slot:0,reactionTiming(slot,dead)+u)
        cast.draw({...s,reduced},undefined,camera,rail)
        const token=cast.getObjectByName('letter')
        assert.ok(token instanceof Mesh)
        assert.ok(sheet.visible&&sheet.position.equals(token.position))
        assert.ok(sheet.quaternion.equals(token.quaternion))
        return token
      }
      const instant=pose(.39)
      instant.updateMatrix()
      const seek=instant.matrix.clone()
      const saved=check(pose(.48,false))
      assert.ok(saved[4]<.001&&saved[5]<.001)
      let minimum=Infinity
      for(let f=0;f<=190;f++){
        const gaps=check(pose(.002*f))
        minimum=Math.min(minimum,...gaps)
        if(f<=67)assert.ok(gaps[4]<.002&&gaps[5]<.003)
        if(f>100)assert.ok(Math.min(...gaps)>.002)
      }
      assert.ok(minimum>0)
      const release=pose(.134).position.clone()
      const falling=pose(.39)
      assert.ok(falling.position.y<release.y-.31)
      falling.updateMatrix()
      assert.ok(falling.matrix.elements.every((v,i)=>Math.abs(v-seek.elements[i])<.000001))
      let nearestAxis=Infinity
      for(let f=77;f<=144;f++){
        pose(f*.01)
        nearestAxis=Math.min(nearestAxis,left(),right())
      }
      assert.ok(nearestAxis>.12)
      pose(1.11)
      const rest=sheet.position.clone()
      pose(1.57)
      assert.ok(sheet.position.distanceTo(rest)<.000001)
      const floorGap=new Box3().setFromObject(sheet,true).min.y+3.584*rail.vertical
      assert.ok(floorGap>=0&&floorGap<.0001)
      t.diagnostic(JSON.stringify({reduced,minimum,floorGap,nearestAxis}))
    }
  }finally{cast.release();activate(draw(0,0n))}
})
