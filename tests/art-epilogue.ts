import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {InstancedMesh,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast,custodian,processionPose,survivors,witness,runner} from '../src/art/cast.ts'
import {gripRadius,fenceX,guideZ,Threshold} from '../src/art/castSet.ts'
import {attackLens} from '../src/art/attackLens.ts'
import {SiroMask} from '../src/art/siroMask.ts'
import {RailTravel} from '../src/art/placePlan.ts'
import { Aftermath } from '../src/art/aftermath.ts'
import { closureAt, recession, shot, type Closure } from '../src/art/cinema.ts'
import { Gloves } from '../src/art/gloves.ts'
import { grainTexture } from '../src/art/ink.ts'
import { gloveMask } from '../src/art/verdict.ts'
import { ledger, people, resolve } from '../src/story.ts'
import type { WorldState } from '../src/world.ts'

function state(deaths:number,second:number):WorldState {
  const run=people.map((p,i)=>resolve(i,p.yesSaves===(i<deaths)?'no':'yes'))
  return {
    ...ledger(run),phase:'ending',stage:14,progress:second/24,time:second,dt:1/60,
    hands:[],kick:.8,bass:.6,high:.3,beat:second*2.7,quality:1,reduced:false,
  }
}

test('I quattro tempi dei tre epiloghi seguono il clock e il richiamo del suono',()=>{
  const at=(d:number,sec:number)=>shot(state(d,sec))!
  assert.ok(at(0,3).breath>0)
  assert.equal(at(0,10).hold,1)
  assert.equal(at(0,15).gate,0)
  assert.equal(at(0,22).escape,1)
  assert.equal(at(7,3).mixed,true)
  assert.equal(at(7,10).turn,1)
  assert.equal(at(7,15).echo,1)
  assert.ok(at(7,22).narrow>0)
  assert.equal(at(15,3).inside,false)
  assert.equal(at(15,10).inside,true)
  assert.equal(at(15,15).bite,1)
  assert.equal(at(15,22).reverse,true)
  for(let recall=-1;recall<15;recall++) assert.equal(shot({...state(5,9),recall})?.active,recall)
})

test('La porcellana di Siro tocca il ferro in 7A, rimbalza e resta sul pavimento',()=>{
  const branch=(lost:number)=>shot({...state(7,7.65),torn:people.flatMap((_,i)=>lost>>i&1?[i]:[])})!
  assert.equal(branch(10779).almaAlive,true)
  assert.equal(branch(10779).siroMask,true)
  assert.equal(branch(21860).almaAlive,false)
  assert.equal(branch(21860).siroMask,false)
  const shell=new SiroMask(),point=new Vector3()
  const p=shell.geometry.getAttribute('position')
  const rail=fenceX+.049,deck=-3.12
  for(let f=-120;f<=365;f++){
    shell.drop(7.65+f/120,deck,rail,guideZ)
    if(!shell.visible){assert.ok(f<=-115);continue}
    shell.updateMatrix()
    let floor=Infinity,bar=Infinity
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(shell.matrix)
      floor=Math.min(floor,point.y-deck)
      bar=Math.min(bar,Math.hypot(point.y-deck-1.964,point.x-rail)-.043)
    }
    assert.ok(floor>=-1e-6&&bar>=-1e-6,'Attraversamento a '+f+'/120')
    if(f===0)assert.ok(bar<.0001)
    if(f===365)assert.ok(floor<.00001&&shell.rotation.x<-1.57)
  }
  shell.geometry.dispose()
  shell.material.dispose()
})

const palms:WorldState['hands']=[{gesture:'open',side:'left',points:[]},{gesture:'open',side:'right',points:[]}]
const closed:WorldState['hands']=palms.map(h=>({...h,gesture:'none'}))

test('La conta raccorda apertura, chiusura e perdita delle mani allo stesso tempo a 30 e 60 Hz',()=>{
  const sweep=(fps:number)=>{
    const ref=state(7,21),poses:number[]=[]
    let closure:Closure|undefined
    for(let i=0;i<3*fps;i++){
      const t=21+i/fps
      const hands=t<21.1?palms:t<21.7?closed:t<22.3?[]:t<22.5?palms:t<23?closed:palms
      const current={...ref,progress:t/24,dt:1/fps,hands}
      closure=closureAt(closure,current)!
      const cut=shot(current,closure)!
      assert.equal(closureAt(closure,current),closure)
      assert.deepEqual(shot(current,closure),cut)
      assert.ok(Math.abs((.15-recession(cut))/.16-cut.narrow)<1e-12)
      if(i)assert.ok(Math.abs(cut.narrow-poses[i-1])<3/fps)
      poses.push(cut.narrow)
    }
    return poses
  }
  const slow=sweep(30),fast=sweep(60)
  slow.forEach((v,i)=>assert.ok(Math.abs(v-fast[i*2])<1e-12))
  assert.equal(slow[3],.43)
  assert.ok(Math.abs(slow[9]-.715)<1e-12)
  assert.equal(slow[15],1)
  assert.ok(Math.abs(slow[36]-shot(state(7,22.2))!.narrow)<1e-12)
  assert.equal(slow.at(-1),.43)
})

test('La conta sospende la curva durante ripristino e calibrazione e la azzera alla corsa successiva',()=>{
  const start=closureAt(undefined,{...state(1,21),hands:palms})
  const closing=closureAt(start,{...state(1,21.1),hands:closed})
  const current={...state(1,21.3),hands:closed}
  const pose=closureAt(closing,current)!
  assert.ok(Math.abs(pose.bend-.5)<1e-12)
  for(const phase of ['entry','calibration','ending'] as const){
    assert.equal(closureAt(pose,{...current,hands:[],phase,dt:0}),pose)
  }
  const resumed=closureAt(pose,{...state(1,21.4),hands:closed})!
  assert.ok(Math.abs(resumed.bend-.84375)<1e-12)
  assert.equal(shot({...current,reduced:true},pose)!.narrow,.42)
  for(const phase of ['replay','intro','play'] as const){
    assert.equal(closureAt(pose,{...current,phase,dt:0}),undefined)
  }
  for(const deaths of [0,15])assert.equal(closureAt(pose,{...current,deaths}),undefined)
})

test('Geometrie finite in 16 esiti e due modalità, tinta dei guanti conservata fino al replay',()=>{
  const grain=grainTexture(), gloves=new Gloves(grain), foreground=new Aftermath(grain,gloves)
  for(let deaths=0;deaths<=15;deaths++) for(const reduced of [false,true]) {
    const aspect=reduced ? 568/260 : 880/500
    for(const t of [0,3,7.85,10,12.67,15,17.45,18.3,22,23.99]) {
      const current={...state(deaths,t),reduced}
      const cut=shot(current)
      gloves.draw(current,aspect,cut)
      foreground.draw(current,cut,aspect)
      assert.equal(gloves.material.uniforms.gore.value,gloveMask(deaths))
      assert.equal(foreground.visible,deaths===0&&t>20.4)
      const n=foreground.geometry.drawRange.count
      assert.equal(n%3,0)
      const xyz=foreground.geometry.getAttribute('position').array
      assert.ok(n*3<=xyz.length)
      for(let j=0;j<n*3;j++) if(!Number.isFinite(xyz[j])) assert.fail('Vertice non finito')
    }
    const replay={...state(deaths,24),phase:'replay' as const,reduced}
    assert.equal(shot(replay),undefined)
    gloves.draw(replay,aspect)
    foreground.draw(replay,undefined,aspect)
    assert.equal(foreground.visible,false)
    assert.equal(gloves.visible,true)
    assert.equal(gloves.material.uniforms.gore.value,gloveMask(deaths))
  }
})
async function loadWard(){
  const data=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const cast=new Cast(scene)
  await cast.ready
  return cast
}

test('Il ferro inquadra il colpo della maschera e lascia visibili le labbra di Alma alla seconda svolta',async()=>{
  const cast=await loadWard(), rail=new RailTravel()
  const grille=cast.children.find(o=>o instanceof Threshold)!
  const mouth=new Vector3(),v=new Vector3()
  const actor=cast.people[14],p=actor.body.geometry.attributes.position
  const samples=Array.from({length:p.count},(_,i)=>i).filter(i=>
    Math.abs(p.getX(i))<.02&&Math.abs(p.getY(i)-1.60)<.01&&p.getZ(i)>.08)
  assert.ok(samples.length>0)
  for(const t of [7.65,20.25,20.75,21.25,21.75,22.25,22.75]){
    const torn=people.flatMap((_,i)=>10779>>i&1?[i]:[])
    const s={...state(7,t),torn}
    for(const reduced of [true,false])for(const scale of [.887,1]){
      s.reduced=reduced
      rail.vertical=scale
      const cam=new PerspectiveCamera(65,1,.055,41)
      cam.projectionMatrix.elements[9]=-.334+.114*t/24
      attackLens(s,cam)
      cam.projectionMatrix.elements[9]-=.102
      cam.updateMatrixWorld()
      cast.draw(s,shot(s),cam,rail)
      cast.updateMatrixWorld(true)
      assert.ok(actor.frame.visible)
      mouth.set(0,0,0)
      for(const i of samples)mouth.add(actor.body.getVertexPosition(i,v))
      mouth.divideScalar(samples.length).applyMatrix4(actor.body.matrixWorld)
      const ray=new Raycaster(cam.position,v.copy(mouth).normalize(),0,mouth.length())
      assert.equal(ray.intersectObject(grille,true).length,0,'Labbra dietro la sbarra a '+t)
      mouth.project(cam)
      assert.ok(Math.abs(mouth.x)<.8&&Math.abs(mouth.y)<.8)
      if(t===7.65){
        const mask=grille.children.find(c=>c instanceof SiroMask)!
        assert.ok(mask.visible)
        v.copy(mask.position).project(cam)
        assert.ok(Math.abs(v.x)<.8&&Math.abs(v.y)<.8)
      }
    }
  }
  cast.release()
})

test('7A e 7B mantengono le stesse matrici dall’attesa del doppio fino al replay',()=>{
  const paths=[10779,21860].map(mask=>{
    const torn=people.flatMap((_,i)=>mask>>i&1?[i]:[])
    return {...state(7,0),torn}
  })
  const camera=new PerspectiveCamera(65,1.67,.055,41)
  for(const reduced of [true,false])for(let f=-145;f<=1440;f++){
    const t=f/60
    const [a,b]=paths.map(s=>{
      camera.updateProjectionMatrix()
      camera.position.set(0,0,0)
      camera.rotation.set(0,0,0)
      attackLens({...s,phase:t<0?'scare':'ending',progress:Math.max(t/24,0),reduced,
        event:t>=6?undefined:{kind:'double',age:2.42+t,impact:2.42,rush:.145,duration:2.42,
          final:true,stage:14,reduced,seed:1,direction:1,deaths:7,key:'neutral',almaAlive:!s.torn.includes(14)}
      },camera)
      camera.updateMatrixWorld()
      return [...camera.projectionMatrix.elements,...camera.matrixWorldInverse.elements]
    })
    assert.deepEqual(a,b)
  }
})

test('I 32.768 registri determinano esattamente il cast. Due gruppi di otto cambiano prospettiva e vestiario',()=>{
  for(let mask=0;mask<32768;mask++) {
    const dead=people.flatMap((_,i)=>mask&(1<<i)?[i]:[])
    const live=survivors(dead)
    assert.equal(live.length+dead.length,15)
    assert.ok(live.every(i=>!(mask&(1<<i))))
  }
  const odd=survivors([0,2,4,6,8,10,12]),even=survivors([1,3,5,7,9,11,13])
  const poses=(ids:number[])=>ids.map((id,i)=>witness(id,i,ids.length,6.97,-3.584,4))
  assert.notDeepEqual(poses(odd),poses(even))
  for(const [a,b,c] of [poses(odd),poses(even)]){
    assert.ok(a.touch!>.5&&a.z>b.z+1&&b.z>c.z+1)
    assert.ok(b.look<-.4)
    assert.ok(c.x>2.42&&c.z< -11.24)
  }
  assert.ok(witness(14,0,1,8.5,-3.584,0).look>.7)
})

test('Personaggi in prospettiva, scarpe e scheletro validi, distinzione tra vivi e corridore, replay senza interpreti',async()=>{
  const cast=await loadWard(), rail=new RailTravel(),camera=new PerspectiveCamera(65,1.77,.05,45)
  camera.position.z=-8.72
  const p=new Vector3()
  let instances=0
  cast.traverse(o=>{
    if(o instanceof InstancedMesh){
      assert.ok(o.instanceColor,'attributo colore disponibile anche prima del primo passo')
      instances++
    }
  })
  assert.equal(instances,11) // seven original batches, shaft spray and print, bubbles and pigment
  assert.equal(cast.trauma.visible,false)
  for(let deaths=0;deaths<=15;deaths++)for(const t of [0,6.3,7.36,9.78,15.77,18.75,22.72,23.98]){
    const s=state(deaths,t),cut=shot(s)
    cast.draw(s,cut,camera,rail)
    if(!cast.visible)continue
    cast.updateMatrixWorld(true)
    const actors=cast.people.filter(a=>a.frame.visible)
    if(deaths===15)assert.deepEqual(actors.map(a=>a.id),[15])
    if(deaths===14&&t===7.36)assert.deepEqual(actors.map(a=>a.id),[14])
    for(const a of actors){
      assert.ok(!s.torn.includes(a.id))
      assert.equal(a.body.skeleton.bones.length,18)
      assert.equal(a.body.morphTargetInfluences?.length,5)
      const g=a.body.geometry
      for(let j=0;j<g.attributes.position.count;j+=237){
        a.body.getVertexPosition(j,p)
        assert.ok(Number.isFinite(p.lengthSq()))
      }
    }
  }
  cast.draw(state(5,24),undefined,camera,rail)
  assert.equal(cast.visible,false)
  cast.release()
})

test('Lea tiene il perno per tutta la corsa e scarica il peso prima della presa di Alma',async()=>{
  const cast=await loadWard(),lea=cast.people[0]
  const foot=new Vector3(),tip=new Vector3()
  const geo=lea.body.geometry
  const wrist=lea.body.skeleton.bones.indexOf(lea.joints.wristL.bone)
  const grasp=Array.from({length:geo.attributes.position.count},(_,i)=>i)
    .filter(i=>geo.attributes.skinIndex.getX(i)===wrist)
  // The loft uses ten cross sections of ten vertices for each curled digit.
  const digits=grasp.slice(-500)
  assert.equal(digits.length,500)
  let worst=0,slip=0
  for(let i=0;i<91;i++){
    const t=6.28+i/60,p=custodian(t,-4.42)
    lea.pose(p)
    worst=Math.max(worst,lea.handle.distanceTo(p.target!))
    lea.frame.updateMatrixWorld(true)
    const nearest=Array(5).fill(Infinity)
    for(const [j,k] of digits.entries()){
      lea.body.getVertexPosition(k,tip).applyMatrix4(lea.frame.matrixWorld).sub(p.target!)
      const finger=Math.floor(j/100)
      const distance=Math.hypot(tip.x,tip.y)
      nearest[finger]=Math.min(nearest[finger],distance)
      assert.ok(tip.z>-.11&&tip.z<.123,'falange oltre la rondella')
    }
    assert.ok(nearest.every(r=>r>=gripRadius-.0001&&r<=gripRadius+.004),'spazio attorno alla presa '+nearest)
    if(i===0)foot.copy(lea.feet[1])
    else slip=Math.max(slip,foot.distanceTo(lea.feet[1]))
    assert.equal(shot(state(0,t))!.hold,0)
  }
  assert.ok(worst<.002,'separazione dal perno '+worst)
  assert.ok(slip<.002,'scivolamento '+slip)
  assert.equal(shot(state(0,8.35))!.latch,1)
  assert.equal(shot(state(0,8.35))!.hold,0)
  assert.ok(shot(state(0,8.51))!.hold>0)
  const wait=runner(18.47,-3.72,-8.72),push=runner(19.51,-3.72,-8.72),rush=runner(23.95,-3.72,-8.72)
  assert.ok(wait.shift!<0&&push.shift!>0&&rush.z<push.z-4)
  cast.release()
})
test('Le suole skinnate restano a terra, la mano tocca la grata e il piede di appoggio non arretra',async()=>{
  const cast=await loadWard()
  const ankle=new Vector3()
  let slip=0,float=0,dip=0,touch=0
  for(const id of [0,1,6,11,14,15]){
    const actor=cast.people[id],rest=actor.body.geometry.attributes.position
    const soles=[[],[]] as [number[],number[]]
    for(let i=0;i<rest.count;i++)if(rest.getY(i)<.008)soles[rest.getX(i)<0?0:1].push(i)
    assert.ok(soles.every(a=>a.length>=12))
    const last:[Vector3|null,Vector3|null]=[null,null]
    const from=id===15?17.45:3
    for(let j=0;j<=198;j++){
      const t=from+j/30
      const pose=id===15?runner(t,-3.72,-8.72):witness(id,0,id===0?1:7,t,-3.584,5)
      actor.pose(pose)
      actor.frame.updateMatrixWorld(true)
      if(pose.touch===1){
        assert.ok(actor.handle.distanceTo(pose.target!)<.001)
        touch++
      }
      let ground=Infinity
      for(let d=0;d<2;d++){
        for(const i of soles[d]){
          actor.body.getVertexPosition(i,ankle)
          ground=Math.min(ground,ankle.y*actor.height)
        }
        if(actor.pressure[d]!==1){last[d]=null;continue}
        const pos=actor.feet[d].clone().applyMatrix4(actor.frame.matrixWorld)
        if(last[d])slip=Math.max(slip,pos.distanceTo(last[d]!))
        last[d]=pos
      }
      float=Math.max(float,ground)
      dip=Math.min(dip,ground)
    }
  }
  assert.ok(touch>150)
  assert.ok(float<.001&&dip>-.001,'appoggio verticale '+JSON.stringify({float,dip}))
  assert.ok(slip<.002,'deriva sul piano '+slip)
  cast.release()
})
test('Le traiettorie mantengono lo spazio del busto anche dopo uno scambio di superstiti',()=>{
  let pairs=0
  // Identity and queue rank determine motion. Enumerating all compatible
  // rank pairs covers every ledger without evaluating 32,768 full movies.
  for(let f=0;f<=480;f++){
    const t=f/20
    const poses=[]
    for(let i=0;i<14;i++)for(let id=i;id<15;id++){
      const p=witness(id,i,14,t,-3.584,5)
      if(p.opacity>.12&&p.z> -16&&p.z<-.6)poses.push({id,i,...p})
    }
    const crowd=people.map((_,id)=>({id,i:id,...processionPose(id,t,-4.41)}))
      .filter(p=>p.opacity>.12&&p.z> -16)
    for(const frame of [poses,crowd])for(let a=1;a<frame.length;a++)for(let b=0;b<a;b++){
      const p=frame[a],q=frame[b]
      if(q.i>=p.i||p.id-q.id<p.i-q.i)continue
      const d=Math.hypot((p.x-q.x)/.889,(p.z-q.z)/.612)
      if(d<1)assert.fail('Margine busti a '+t+' s fra '+p.id+' e '+q.id+' pari a '+d)
      pairs++
    }
  }
  assert.ok(pairs>180000)
})
