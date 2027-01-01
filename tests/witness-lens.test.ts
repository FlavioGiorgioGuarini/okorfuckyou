import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {Cast} from '../src/art/cast'
import {witnessWindow,witnessLens} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {servicePose} from '../src/art/places'

async function build(){
  const raw=await readFile('public/art/v8/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene)
  await cast.ready
  return cast
}

test('28 raccordi dopo la sutura, nessun cambio con effetti ridotti o durante la scelta',async t=>{
  const cast=await build(),rail=new RailTravel(),cam=new PerspectiveCamera(65,1.77,.055,41)
  const p=new Vector3()
  let frames=0,worst=0,top=-1,bottom=1
  try{
    for(let i=0;i<14;i++)for(const history of [0,16383]){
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
