import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast.ts'
import {Ventilation} from '../src/art/castBreather.ts'
import {RailTravel} from '../src/art/placePlan.ts'
import {frame} from '../tools/face-scan.ts'

test('Ivo · circuito chiuso, pinze, raccordo in bocca e sangue legato al verdetto',async t=>{
  const raw=await readFile(new URL('../public/art/v8/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera()
  await cast.ready
  try{
    const hose=cast.getObjectByName('Circuito_Ivo')
    assert.ok(hose instanceof Ventilation)
    const {position:p,color}=hose.geometry.attributes
    const idx=hose.geometry.index!.array
    const edges=new Map<string,number>(),sides=12,rings=98
    for(let i=0;i<idx.length;i+=3){
      if(idx[i]>=rings*sides)continue
      for(let j=0;j<3;j++){
        const a=idx[i+j],b=idx[i+(j+1)%3]
        assert.ok(b<rings*sides&&a!==b)
        const key=Math.min(a,b)+'-'+Math.max(a,b)
        edges.set(key,(edges.get(key)??0)+1)
      }
    }
    assert.equal(edges.size,3*(rings*sides-2))
    for(const n of edges.values())assert.equal(n,2)
    const actor=cast.people[3]
    const wrist=actor.body.skeleton.bones.indexOf(actor.joints.wristR.bone)
    const sk=actor.body.geometry.attributes.skinIndex
    const right=Array.from({length:sk.count},(_,i)=>i).filter(i=>sk.getX(i)===wrist)
    assert.ok(right.length>=500)
    const fingers=right.map(()=>new Vector3())
    const vector=new Vector3(),prev=new Vector3(),center=new Vector3(),dir=new Vector3()
    let near=10,time='',shortest=Infinity,visits=0
    for(const reduced of [false,true])for(const mask of [0,8]){
      for(let frameNo=0;frameNo<320;frameNo++){
        const s=frame('result',3,mask,frameNo/120)
        s.reduced=reduced
        rail.vertical=.979+.021*Math.cos(frameNo*.81)
        cast.draw(s,undefined,cam,rail)
        assert.ok(hose.visible)
        assert.equal(hose.parent!.children.filter(n=>n.visible).length,3)
        visits++
        actor.frame.updateMatrixWorld(true)
        // Probe the hand against bounding spheres around the bellows.
        // Leave extra space for the moving steel clamps.
        right.forEach((g,k)=>actor.body.getVertexPosition(g,fingers[k])
          .applyMatrix4(actor.frame.matrixWorld).sub(hose.position))
        for(let i=0;i<rings;i++){
          center.set(0,0,0)
          for(let j=0;j<sides;j++)center.add(vector.fromBufferAttribute(p,i*sides+j))
          center.divideScalar(sides)
          let r=0
          for(let k=0;k<sides;k++)r=Math.max(r,vector.fromBufferAttribute(p,i*sides+k).distanceTo(center))
          for(const pt of fingers){
            const d=pt.distanceTo(center)-r
            if(d<near){near=d;time=[frameNo/120,mask,reduced,i].join(' ')}
          }
          if(i){
            dir.copy(center).sub(prev).normalize()
            for(let j=0;j<sides;j++){
              const end=vector.fromBufferAttribute(p,i*sides+j).dot(dir)
              shortest=Math.min(shortest,end-vector.fromBufferAttribute(p,(i-1)*sides+j).dot(dir))
            }
          }
          prev.copy(center)
        }
        // The last ring is inset in the oral slit and aligned to the skull.
        const h=actor.joints.head
        center.add(hose.position).sub(actor.frame.position)
          .applyQuaternion(actor.frame.quaternion.clone().invert()).divide(actor.frame.scale)
          .sub(h.p).applyQuaternion(h.q.clone().invert())
        assert.ok(Math.abs(center.x)<.001&&Math.abs(center.y-.037)<.001)
        assert.ok(center.z>.089&&center.z<.091)
        if(frameNo===319){
          const k=70*sides
          assert.equal(color.getX(k)>color.getY(k),mask===8)
        }
      }
    }
    assert.ok(shortest>.00185)
    assert.ok(near>.06,time)
    t.diagnostic(JSON.stringify({near,time,rings,edges:edges.size,shortest,visits}))
  }finally{cast.release()}
})
