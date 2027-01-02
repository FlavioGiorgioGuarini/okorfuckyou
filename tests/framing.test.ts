import test from 'node:test'
import assert from 'node:assert/strict'
import {LobbyFraming} from '../src/art/framing.ts'
import {facePose} from '../src/art/faceMotion.ts'
import type {WorldState} from '../src/world.ts'

test('Passaggio continuo da ENTRA al centro anche quando la calibrazione è immediata',()=>{
  for(const hz of [30,60,120]){
    const lens=new LobbyFraming()
    let last=lens.advance({phase:'entry',dt:0,reduced:false},true)
    assert.equal(last,1)
    for(let i=1;i<=hz;i++){
      const phase=i<hz/5?'calibration':i<hz*.67?'menu':'intro'
      const next=lens.advance({phase,dt:1/hz,reduced:false},true)
      assert.ok(next<=last&&last-next<1.8/hz)
      if(i===hz/2)assert.ok(next>.2&&next<.5)
      last=next
    }
    assert.equal(last,0)
    assert.equal(lens.advance({phase:'entry',dt:1/hz,reduced:true},true),1)
    assert.equal(lens.advance({phase:'calibration',dt:1/hz,reduced:true},true),0)
  }
  assert.equal(new LobbyFraming().advance({phase:'play',dt:.01,reduced:false},true),0)
})

test('Un volto vivo anche senza mani. Posa e labbra raccordate quando inizia la sutura',()=>{
  const pose=(phase:WorldState['phase'],time:number)=>facePose({phase,time,dt:1/60,reduced:false,
    shotAge:phase==='intro'?0:7,stage:0,progress:0,kick:0,bass:0,high:0,beat:0,
    introId:0,quality:1,torn:[],deaths:0,saves:0,cruelty:0,recall:0,hands:[]})
  const yaw:number[]=[]
  for(let i=0;i<360;i++){
    const t=i/60
    const a=pose('menu',t),b=pose('intro',t)
    yaw.push(a.yaw)
    for(const k of ['jaw','yaw','roll','pitch','lobby'] as const)assert.ok(Math.abs(a[k]-b[k])<.001,k)
  }
  assert.ok(Math.max(...yaw)-Math.min(...yaw)>.04)
})
