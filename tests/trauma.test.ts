import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {Matrix4, PerspectiveCamera, type ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {Cast} from '../src/art/cast'
import {injury} from '../src/art/trauma'
import {witnessLens} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {activate,draw,catalogue,wardOf} from '../src/campaign'
import {reactionTiming} from '../src/reactions'

test('Sangue vincolato al corpo, distacco, soglia e pulizia in ogni cambio di interprete',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  const drops=cast.trauma,m=new Matrix4()
  let shots=0,views=0,least=Infinity
  try{
    for(const [index,person] of catalogue.entries()){
      const slots=draw(0,0n)
      const stage=slots.findIndex(id=>wardOf(Number(id.slice(1))-1)===wardOf(index))
      slots[stage]=person.id
      activate(slots)
      const actor=cast.people[stage],u=(actor.body.material as ShaderMaterial).uniforms
      const origin=injury(person.id)
      assert.ok(actor.joints[origin.joint])
      const p=new Vector3(),projected=new Vector3()
      const seen=[0,0,0]
      for(const dt of [-.04,.001,.04,.16,.29,.45,.65,.89]){
        const s=frame('result',stage,1<<stage,reactionTiming(stage,true)+dt)
        cast.draw(s,undefined,camera,rail)
        assert.equal(drops.visible,dt>0,person.id)
        if(dt<0)continue
        assert.ok(u.stainAge.value>0)
        const cue=u.finalReflex.value
        assert.ok([cue.x,cue.y,cue.z].every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
        if(dt===.29)assert.ok(cue.x+cue.y+Math.abs(cue.z)>0,person.id)
        assert.ok(drops.count>0&&drops.count<=252)
        for(let i=0;i<drops.count;i++){
          drops.getMatrixAt(i,m)
          assert.ok(m.elements.every(Number.isFinite))
          assert.ok(m.elements[13]>=-3.584*rail.vertical-.001,person.id)
          shots++
        }
        // Check the actual articulated pose and the visible portion of the
        // detached spray. Depth occlusion is checked in the contact sheets.
        if(dt>=.16&&dt<=.45){
          for(const [k,ratio] of [4/3,16/9,844/390].entries()){
            camera.aspect=ratio
            assert.ok(witnessLens(s,camera,actor))
            camera.updateMatrixWorld(true)
            let onScreen=0
            for(let i=0;i<drops.count;i++){
              drops.getMatrixAt(i,m)
              projected.setFromMatrixPosition(m).project(camera)
              if(Math.abs(projected.x)<.97&&Math.abs(projected.y)<.97&&Math.abs(projected.z)<1)onScreen++
            }
            seen[k]=Math.max(seen[k],onScreen)
            views++
          }
        }
        drops.getMatrixAt(0,m)
        if(dt===.001)p.setFromMatrixPosition(m)
        if(dt===.16)assert.ok(p.distanceTo(new Vector3().setFromMatrixPosition(m))>.045,person.id)
      }
      least=Math.min(least,...seen)
      // At least the equivalent of one full pulse must land inside
      // each of the three frames at one of the sampled moments.
      assert.ok(seen.every(n=>n>=18),person.id+' '+seen)
      // After the second surge, low-speed drops should have hit
      // the actual floor. Check the footprint again after spreading.
      const footprints=new Map<number,number>()
      let expanded=0
      for(const dt of [1.01,1.22]){
        cast.draw(frame('result',stage,1<<stage,reactionTiming(stage,true)+dt),undefined,camera,rail)
        for(let i=0;i<drops.count;i++){
          drops.getMatrixAt(i,m)
          const b=m.elements
          if(Math.abs(b[5]-.0024)>1e-7||Math.abs(b[4])+Math.abs(b[6])>1e-7)continue
          const apron=wardOf(Number(person.id.slice(1))-1)===0&&b[12]>-3.34*rail.width&&b[12]<-2.15*rail.width
          const gap=b[13]-(apron?-3.57:-3.584)*rail.vertical
          assert.ok(gap>=.00249&&gap<.00411,person.id+' traccia '+gap)
          const diameter=2*Math.hypot(b[0],b[2])
          if(dt===1.01)footprints.set(i,diameter)
          else if(diameter>(footprints.get(i)??Infinity)+.0001)expanded++
        }
      }
      assert.ok(footprints.size>0&&expanded>0,person.id+' pozze')
      const soft=frame('result',stage,1<<stage,reactionTiming(stage,true)+.46)
      cast.draw({...soft,reduced:true},undefined,camera,rail)
      assert.equal(drops.visible,false)
      assert.equal(drops.flow.geometry.drawRange.count,0)
      assert.ok(u.stainAge.value>0)
      cast.draw(frame('result',stage,0,reactionTiming(stage,false)+.466),undefined,camera,rail)
      assert.equal(drops.visible,false)
      assert.equal(drops.flow.geometry.drawRange.count,0)
      assert.equal(u.stainAge.value,-1)
      assert.equal(u.finalReflex.value.lengthSq(),0)
      assert.equal(u.surge.value,0)
      cast.draw(frame('play',stage,0,.4),undefined,camera,rail)
      assert.equal(drops.visible,false)
      assert.equal(drops.flow.geometry.drawRange.count,0)
    }
    t.diagnostic(JSON.stringify({people:catalogue.length,shots,views,least}))
  }finally{cast.release()}
})
