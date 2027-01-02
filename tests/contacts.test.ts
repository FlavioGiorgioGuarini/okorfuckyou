import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Matrix4,Mesh,PerspectiveCamera,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {Cast} from '../src/art/cast'
import {part} from '../src/art/castScore'
import {RailTravel} from '../src/art/placePlan'
import {activate,draw} from '../src/campaign'
import {reactionTiming} from '../src/reactions'

// Independent reconstruction of the fingerVolume shader. getVertexPosition
// alone misses the thumb's lead and the curved intermediate phalanges.
const lengths=[.064,.079,.086,.079]
function handVertex(body:SkinnedMesh,i:number,v:Vector3){
  const {finger,position,uv}=body.geometry.attributes,n=finger.getX(i)
  if(n<.5)return body.getVertexPosition(i,v)
  v.fromBufferAttribute(position,i)
  const d=Math.sign(v.x),grip=d>0?1:0,f=body.morphTargetInfluences![grip]
  const m=body.geometry.morphAttributes.position![grip]
  const offset=n>4.5?-.14:.09-.027*n
  const close=Math.min(1,Math.max(0,f+4*f*(1-f)*(.023-offset-.056*finger.getY(i))))
  v.x+=close*m.getX(i)
  v.y+=close*m.getY(i)
  v.z+=close*m.getZ(i)
  if(n<4.5){
    const t=uv.getY(i),length=lengths[n-1],sweep=.51+2.59*close
    const arc=(length+(.0775-length)*close)/sweep
    const phase=t*sweep,base=d*(.225+(Math.cos(.51*t)-1)*length/.51)
    const radius=(position.getX(i)-base)/Math.cos(.51*t)
    const web=Math.max(0,1-t/.143)
    const x=d*(.225-.002*close+(Math.cos(phase)-1)*arc)+radius*Math.cos(phase)
    const y=.766-Math.sin(phase)*(arc+d*radius)+.009*web*web*(3-2*web)
    const a=Math.max(0,(close-.71)/.29),mix=a*a*(3-2*a)
    v.x=x+(v.x-x)*mix
    v.y=y+(v.y-y)*mix
  }
  return body.applyBoneTransform(i,v)
}

test('Pagine · due polsi, presa, rilascio, caduta indipendente dalle mani',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera()
  await cast.ready
  const v=new Vector3(),local=new Matrix4()
  const ids=[2,4,11,12,14,16,20,21,25,28,36,37,42,43,45,46,47,49,56,60,71,73,74,75,77,78,84,87,88,95,96,98]
  const groups=Array.from({length:8},(_,i)=>draw(0,BigInt(i)))
  let samples=0,clearance=Infinity
  try{
    for(const n of ids){
      const id='V'+String(n).padStart(3,'0')
      const slots=groups.find(g=>g.includes(id))!,stage=slots.indexOf(id)
      activate(slots)
      const body=cast.people[stage].body,index=body.geometry.attributes.skinIndex
      const hands=Array.from({length:index.count},(_,i)=>i)
        .filter(i=>body.skeleton.bones[index.getX(i)].name.startsWith('wrist'))
      assert.equal(hands.length,1270)
      for(const mode of ['wait','saved','dead','reduced']){
        const dead=mode==='dead'||mode==='reduced',reduced=mode==='reduced'
        const rate=dead?(n===87||n===77?120:60):mode==='wait'?2:12
        let last=Infinity
        const start=dead?-2:0
        const end=mode==='wait'?10:dead?rate:18
        for(let f=start;f<=end;f++){
          const s=mode==='wait'?frame('play',stage,0,1+f/rate):
            frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+f/rate)
          s.reduced=reduced
          cast.draw(s,undefined,cam,rail)
          const page=cast.getObjectByName(part(id)[3])
          assert.ok(page instanceof Mesh)
          body.parent!.updateMatrixWorld(true)
          page.updateWorldMatrix(true,false)
          local.copy(page.matrixWorld).invert().multiply(body.matrixWorld)
          const {min,max}=page.geometry.boundingBox!
          let gap=Infinity
          for(const i of hands){
            handVertex(body,i,v).applyMatrix4(local)
            gap=Math.min(gap,Math.max(min.x-v.x,v.x-max.x,min.y-v.y,v.y-max.y,min.z-v.z,v.z-max.z))
          }
          assert.ok(gap>0,id+' '+mode+' '+f+'/'+rate+' · margine '+gap)
          clearance=Math.min(clearance,gap)
          samples++
          if(dead&&f/rate>.2&&n!==25&&n!==78){
            // After the longest release the hand cannot raise the paper again.
            if(page.position.y>-3.4)assert.ok(page.position.y<=last+1e-6,id+' · risalita')
            last=page.position.y
          }
          if(dead&&f===rate/4&&(n===77||n===87)){
            // Same impact, different arm pose. Also seek directly into the
            // fall with a cold release cache and no preceding hand sample.
            const pos=page.position.clone(),q=page.quaternion.clone()
            for(const step of [{...s,time:s.time+1.6},{...s,introId:s.introId!+1}]){
              cast.draw(step,undefined,cam,rail)
              assert.ok(page.position.distanceTo(pos)<1e-7,id+' · distacco')
              assert.ok(page.quaternion.angleTo(q)<1e-6,id+' · rotazione')
            }
          }
        }
      }
    }
    t.diagnostic(JSON.stringify({people:ids.length,samples,clearance}))
  }finally{cast.release();activate(draw(0,0n))}
})
