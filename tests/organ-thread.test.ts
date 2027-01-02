import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {OrganThread} from '../src/art/organThread'
import {witnessLens} from '../src/art/witnessLens'
import {servicePose} from '../src/art/places'
import {RailTravel} from '../src/art/placePlan'
import {activate,draw} from '../src/campaign'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Mina · verricello ancorato, filo sulla pelle, strappo a tempo e due estremi liberi solo se vive',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const slots=draw(0,0n),stage=slots.indexOf('V050')
  activate(slots)
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  try{
    const actor=cast.people[stage],body=actor.body
    const thread=cast.getObjectByName('Filo di Mina')
    assert.ok(thread instanceof OrganThread)
    const {lower,upper,drive}=thread
    const point=new Vector3(),line=new Vector3(),view=new Vector3()
    let projections=0,minGap=Infinity,maxGap=0,loose=0,samples=0
    const skin:number[]=[]
    for(let i=0;i<body.geometry.attributes.position.count;i++){
      const bone=body.skeleton.bones[body.geometry.attributes.skinIndex.getX(i)].name
      if(bone!=='cervical'&&body.geometry.attributes.position.getY(i)>1.01)skin.push(i)
    }
    const play=frame('play',stage,0,2.1)
    cast.draw(play,undefined,camera,rail)
    const before=lower.points.map(v=>v.clone())
    for(const dead of [true,false]){
      for(let tick=-44;tick<=172;tick++){
        const age=tick/120
        const s=frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+age)
        cast.draw(s,undefined,camera,rail)
        assert.ok(thread.visible)
        const socket=servicePose(s)
        assert.ok(Math.abs(drive.position.z+drive.scale.z-(socket.z-.09))<1e-8)
        actor.frame.updateMatrixWorld(true)
        const a=lower.points[0],b=upper.points[0],lo=lower.points.at(-1)!,hi=upper.points.at(-1)!
        if(dead||age<=.52){
          body.getVertexPosition(8366,point).applyMatrix4(body.matrixWorld)
          maxGap=Math.max(maxGap,point.distanceTo(a))
        }
        if(dead||age<=0){
          assert.ok(lo.distanceTo(hi)<1e-8)
          const slack=line.copy(a).lerp(b,.5).distanceTo(lo)
          if(age<-.25)loose=Math.max(loose,slack)
          if(tick===0)assert.ok(slack<1e-7)
        }else if(age>.16){
          assert.ok(lo.distanceTo(hi)>.34)
          if(age>1.3)assert.ok(lower.points.every(v=>Math.abs(v.y+3.584*rail.vertical-.014)<.001))
        }
        if(tick%6===0){
          for(const j of skin){
            body.getVertexPosition(j,point).applyMatrix4(body.matrixWorld)
            if(point.x>-2.73||point.z>-5.44)continue
            for(const knot of lower.points)minGap=Math.min(minGap,knot.distanceTo(point))
          }
          samples++
        }
        for(const ratio of [4/3,16/9,844/390]){
          camera.aspect=ratio
          if(!witnessLens(s,camera,actor))continue
          camera.updateMatrixWorld(true)
          view.copy(dead?lo:hi).project(camera)
          assert.ok(Math.abs(view.x)<.99&&Math.abs(view.y)<.99&&Math.abs(view.z)<1)
          projections++
        }
      }
    }
    t.diagnostic(JSON.stringify({maxGap,minGap,projections,samples,loose}))
    assert.ok(maxGap<1e-6&&minGap>.012&&projections>450&&loose>.03)
    cast.draw(frame('play',stage+1,0,1.66),undefined,camera,rail)
    assert.ok(!thread.visible)
    cast.draw(play,undefined,camera,rail)
    assert.deepEqual(lower.points,before)
  }finally{cast.release()}
})
