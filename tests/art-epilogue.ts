import test from 'node:test'
import assert from 'node:assert/strict'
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
    ...ledger(run),phase:'ending',stage:13,progress:second/24,time:second,dt:1/60,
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
  assert.equal(at(14,3).inside,false)
  assert.equal(at(14,10).inside,true)
  assert.equal(at(14,15).bite,1)
  assert.equal(at(14,22).reverse,true)
  for(let recall=-1;recall<14;recall++) assert.equal(shot({...state(5,9),recall})?.active,recall)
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
  for(const deaths of [0,14])assert.equal(closureAt(pose,{...current,deaths}),undefined)
})

test('Geometrie finite in 15 esiti e due modalità, tinta dei guanti conservata fino al replay',()=>{
  const grain=grainTexture(), gloves=new Gloves(grain), foreground=new Aftermath(grain,gloves)
  for(let deaths=0;deaths<=14;deaths++) for(const reduced of [false,true]) {
    const aspect=reduced ? 568/260 : 880/500
    for(const t of [0,3,7.85,10,12.67,15,17.45,18.3,22,23.99]) {
      const current={...state(deaths,t),reduced}
      const cut=shot(current)
      gloves.draw(current,aspect,cut)
      foreground.draw(current,cut,aspect)
      assert.equal(gloves.material.uniforms.gore.value,gloveMask(deaths))
      assert.equal(foreground.visible,true)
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
