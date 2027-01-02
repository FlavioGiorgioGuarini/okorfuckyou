import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {Box3,Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {Cast} from '../src/art/cast'
import {part} from '../src/art/castScore'
import {witnessLens} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {activate,draw,catalogue,wardOf} from '../src/campaign'
import {reactionTiming} from '../src/reactions'

test('Fascicoli e biglietti · la mano lascia cadere la pagina prima della reazione del volto',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  let gap=Infinity,shots=0
  try{
    const ids=['V020','V028','V030','V033','V045','V047','V049','V084','V095','V096','V098']
    for(const id of ids){
      const slots=draw(0,0n)
      const idx=catalogue.findIndex(person=>person.id===id)
      const stage=slots.findIndex(key=>wardOf(Number(key.slice(1))-1)===wardOf(idx))
      slots[stage]=id
      activate(slots)
      const actor=cast.people[stage],eye=new Vector3()
      const box=new Box3()
      for(let f=0;f<=48;f++){
        const s=frame('result',stage,1<<stage,reactionTiming(stage,true)+f/120)
        cast.draw(s,undefined,camera,rail)
        const paper=cast.getObjectByName(part(id)[3])
        assert.ok(paper instanceof Mesh)
        if(!witnessLens(s,camera,actor))continue
        camera.updateMatrixWorld(true)
        paper.updateWorldMatrix(true,false)
        box.copy(paper.geometry.boundingBox!).applyMatrix4(paper.matrixWorld)
          .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
        actor.joints.head.bone.localToWorld(eye.set(0,.115,.098)).project(camera)
        const space=eye.y-box.max.y
        gap=Math.min(gap,space)
        assert.ok(space>.015,id+' a '+f+' · margine '+space)
        shots++
      }
    }
    t.diagnostic(JSON.stringify({gap,shots}))
    assert.equal(shots,ids.length*49)
  }finally{cast.release();activate(draw(0,0n))}
})
