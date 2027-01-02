import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Ray,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {activate,draw} from '../src/campaign'
import {letterCut,LetterInsert} from '../src/art/lastLetter'
import {Cast} from '../src/art/cast'
import {witnessWindow,witnessLens} from '../src/art/witnessLens'
import {reactionTiming} from '../src/reactions'
import {people} from '../src/campaign'
import {RailTravel} from '../src/art/placePlan'
import {servicePose} from '../src/art/places'

async function build(){
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene)
  await cast.ready
  return cast
}

test('30 raccordi dopo la sutura, nessun cambio con effetti ridotti o durante la scelta',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  const p=new Vector3()
  let frames=0,worst=0,top=-1,bottom=1
  try{
    for(let i=0;i<15;i++)for(const history of [0,32767]){
      let first=-1,last=-1,span=0
      for(let j=0;j<=420;j++){
        const s=frame('result',i,history,j/120)
        assert.ok(!witnessWindow({...s,reduced:true})&&!witnessWindow({...s,phase:'play'}))
        if(!witnessWindow(s))continue
        assert.equal(s.reaction!.glitch,0)
        if(first<0)first=j
        last=j;span++
        rail.vertical=.974+.026*Math.cos(j*.05)
        cast.draw(s,undefined,cam,rail)
        const actor=cast.people[i]
        for(const ratio of [4/3,16/9,844/390]){
          cam.aspect=ratio
          assert.ok(witnessLens(s,cam,actor))
          cam.updateMatrixWorld(true)
          // Lia's final eyeline motivates a pan down to the tag and boot.
          // Through the pan keep the actual moving item in the picture.
          if(people[i].id==='V071'&&history&&j/120>reactionTiming(i,true)+.255){
            const item=cast.getObjectByName('tag')!
            p.copy(item.position).project(cam)
            assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1,'Lia '+ratio+' '+j+' '+p.toArray())
            frames++
            continue
          }
          if(people[i].id==='V092'&&history&&j/120>=reactionTiming(i,true)+letterCut){
            const leaf=cast.getObjectByName('Matilde · foglio manoscritto')
            assert.ok(leaf instanceof LetterInsert&&leaf.visible)
            const a=leaf.geometry.attributes.position
            for(let k=0;k<a.count;k+=2){
              p.fromBufferAttribute(a,k).project(cam)
              assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1,'Lettera '+ratio+' '+j+' '+p.toArray())
            }
            frames++
            continue
          }
          const b=actor.joints.head.bone
          for(const y of [.04,.114,.216]){
            b.localToWorld(p.set(0,y,.098))
            p.project(cam)
            assert.ok(p.z<1&&p.z>0)
            worst=Math.max(worst,Math.abs(p.x))
            top=Math.max(top,p.y)
            bottom=Math.min(bottom,p.y)
          }
          frames++
        }
      }
      assert.equal(last-first+1,span)
      assert.ok(first>0&&last<300&&span>=59,i+' '+history)
    }
    t.diagnostic(JSON.stringify({frames,worst,top,bottom}))
    assert.ok(worst<.68&&top<.97&&bottom>-.24)
  }finally{cast.release()}
})

test('Condotta · montatura e naso fuori dalla mensola durante il rilascio del filtro',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  let min=Infinity,checks=0,worst=''
  try{
    const actor=cast.people[1],point=new Vector3()
    for(const history of [1,3])for(const reduced of [true,false])for(let i=0;i<=303;i++){
      const s={...frame('result',1,history,i/120),reduced}
      rail.vertical=.974+.026*Math.cos(.047*i)
      cast.draw(s,undefined,cam,rail)
      const bearing=servicePose(s)
      const head=actor.joints.head.bone
      // Front arch of the welding glasses and nose in head coordinates.
      for(const [x,y,z] of [[-.058,.16,.09],[0,.17,.104],[.058,.16,.09],[0,.082,.122],[0,.18,.07],[.082,.14,.08],[.074,.12,.064]]){
        head.localToWorld(point.set(x,y,z))
        const dist=Math.hypot(
          Math.max(0,Math.abs(point.x-(bearing.x+.08*.74))-.914*.74),
          Math.max(0,Math.abs(point.y-(bearing.y-.866))-.012),
          Math.max(0,Math.abs(point.z-(bearing.z-.386))-.311))
        if(dist<min){min=dist;worst=history+' '+i+' '+reduced}
        checks++
      }
    }
    t.diagnostic(JSON.stringify({min,checks,worst}))
    assert.ok(min>.03)
  }finally{cast.release()}
})

test('Obitorio · la manica e le dita di Bruno lasciano visibile lo sguardo al rientro del cassetto',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  const actor=cast.people[12],body=actor.body,g=body.geometry
  const indices=g.index!,bones=g.attributes.skinIndex
  const arm=new Set(body.skeleton.bones.flatMap((b,i)=>/^(upper|elbow|wrist)/.test(b.name)?[i]:[]))
  const ids=new Map<number,Vector3>(),faces:Vector3[][]=[]
  const ray=new Ray(),target=new Vector3(),hit=new Vector3()
  let count=0
  try{
    for(let i=0;i<indices.count;i+=3){
      const tri=[indices.getX(i),indices.getX(i+1),indices.getX(i+2)]
      if(!tri.some(k=>arm.has(bones.getX(k))))continue
      for(const k of tri)if(!ids.has(k))ids.set(k,new Vector3())
      faces.push(tri.map(k=>ids.get(k)!))
    }
    assert.ok(faces.length>1000)
    for(let i=0;i<420;i++){
      const s=frame('result',12,32767,i/120)
      if(!witnessWindow(s))continue
      cast.draw(s,undefined,cam,rail)
      assert.ok(witnessLens(s,cam,actor))
      for(const [k,v] of ids)body.localToWorld(body.getVertexPosition(k,v))
      for(const x of [-.03,0,.03]){
        actor.joints.head.bone.localToWorld(target.set(x,.114,.098))
        ray.origin.copy(cam.position)
        ray.lookAt(target)
        const depth=ray.origin.distanceToSquared(target)
        const covered=faces.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)&&ray.origin.distanceToSquared(hit)<depth)
        assert.ok(!covered,'Bruno, posa '+i+' occhio '+x)
        count++
      }
    }
    assert.ok(count>=177)
    t.diagnostic(JSON.stringify({rays:count,triangles:faces.length}))
  }finally{cast.release()}
})

test('Obitorio · in piedi oltre il cassetto, visuale libera per gli altri sei testimoni',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  const target=new Vector3()
  let gap=Infinity,rays=0
  try{
    for(let n=79;n<=84;n++){
      const ids=draw(0,0n)
      ids[12]='V0'+n
      activate(ids)
      const actor=cast.people[12]
      for(const mask of [0,32767])for(let f=0;f<=140;f++){
        const s=frame('result',12,mask,f/60)
        if(!witnessWindow(s))continue
        cast.draw(s,undefined,cam,rail)
        assert.ok(witnessLens(s,cam,actor))
        const b=servicePose(s)
        // The entire bank of drawers, including the moving front,
        // stays to the left of the sightline at its rearmost edge.
        for(const x of [-.055,0,.055]){
          actor.joints.head.bone.localToWorld(target.set(x,.114,.098))
          const t=Math.min(1,(cam.position.z-b.z+.39)/(cam.position.z-target.z))
          const pass=cam.position.x+t*(target.x-cam.position.x)
          gap=Math.min(gap,pass-(b.x+.693*.74))
          rays++
        }
      }
    }
    t.diagnostic(JSON.stringify({gap,rays}))
    assert.ok(rays>1000&&gap>.04)
  }finally{cast.release();activate(draw(0,0n))}
})
