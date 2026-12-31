import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FramePacer} from '../src/pacing'

test('Alla qualità minima punta a 30 fps anche con cadenze non multiple di 30',()=>{
  for(const hz of [18,24,30,36,40,45,50,59.94,60,72,75,90,120,144]){
    const p=new FramePacer()
    let frames=0
    for(let i=0;i<20*hz;i++)if(p.admit(i*1000/hz,true))frames++
    assert.ok(Math.abs(frames/20-Math.min(hz,30))<.1,hz+' Hz, '+frames/20+' fps')
  }
})

test('Nessuna raffica dopo uno stallo e nessun ritardo al ripristino',()=>{
  const p=new FramePacer()
  assert.ok(p.admit(1000,true))
  assert.ok(p.admit(2300,true))
  assert.equal(p.admit(2308,true),false)
  p.reset()
  assert.ok(p.admit(2316,true))
  for(let i=1;i<=12;i++)assert.ok(p.admit(2316+8*i,false))
  assert.ok(p.admit(2420,true))
})
