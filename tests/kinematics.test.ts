import test from 'node:test'
import assert from 'node:assert/strict'
import {joint,reachAlma,step,approach,procession,walkContact} from '../src/art/kinematics.ts'
import {shot} from '../src/art/cinema.ts'
import {smooth,sub,type P} from '../src/art/ink.ts'
import type {WorldState} from '../src/world.ts'
const distance=(a:P,b:P)=>Math.hypot(...sub(a,b))
test('Pacifist · 1.440 fotogrammi, gomiti e mani in presa, sblocco del tornello',()=>{
  let grasp=0
  for(let f=0;f<1440;f++){
    const c=shot({phase:'ending',progress:f/1440,deaths:0,torn:[],hands:[],reduced:false} as unknown as WorldState)!
    if(c.gate<.005)continue
    const front=smooth((c.t-6.64)/1.31)*(1-smooth((c.t-12.31)/1.09))
    const x=.43+.68*(1-c.gate)
    for(const d of [-1,1]){
      const wrist:P=[d*.19,.027,.004]
      const {shoulder,hinge,end}=reachAlma(d,x*(1-front),c.hold,wrist)
      assert.ok(Math.abs(distance(shoulder,hinge)-.133)<1e-6)
      assert.ok(Math.abs(distance(hinge,end)-.128)<1e-6)
      if(c.hold===1){
        grasp++
        assert.ok(distance(end,[d*.232,.018,.037])<1e-6)
      }
    }
    const lever:P=[-x+.112+.112*Math.sin(2.28*c.latch),.098+.112*Math.cos(2.28*c.latch),.146]
    const arm=joint([-x+.068,.103,.056],lever,[-.31,-.92,.14],.114,.119)
    assert.ok(distance(lever,arm.end)<1e-6)
  }
  assert.ok(grasp>=200)
})
test('Il piede portante resta fermo a terra durante l’appoggio',()=>{
  for(const s of [-1,1]){
    for(let i=0;i<560;i++){
      const delta=i/1000
      const {depth,lift}=step((delta+(s===1?.5:0))*Math.PI*2,s)
      assert.ok(Math.abs(depth+.42*delta-.42*.28)<1e-6)
      assert.equal(lift,0)
    }
  }
})

test('Pianta ferma in proiezione ortografica e ombra ai piedi dei superstiti e del corridore',()=>{
  let contacts=0
  for(const edge of [.50,.667,.889,1.08])for(const calm of [false,true]){
    for(let i=-1;i<14;i++){
      const receding=i>=0
      const previous:(P|null)[]=[null,null]
      for(let f=1047;f<=1440;f++){
        const walk=receding?procession(f/60,i,edge,calm):approach(f/60,calm)
        for(const d of [-1,1]){
          const {hip,hinge,end,target,sole,floor,cycle}=walkContact(walk,d,receding,-.2)
          assert.ok(Math.abs(distance(hip,hinge)-.224*walk.h)<1e-6)
          assert.ok(Math.abs(distance(hinge,end)-.220*walk.h)<1e-6)
          assert.ok(distance(end,target)<1e-6,'Target fuori portata '+[edge,calm,i,f,d])
          const j=d<0?0:1
          if(cycle>=.56){previous[j]=null;continue}
          contacts++
          const planted=previous[j]??floor
          for(const k of [0,1]){
            assert.ok(Math.abs(sole[k]-floor[k])<1e-6)
            assert.ok(Math.abs(sole[k]-planted[k])<1e-6)
          }
          previous[j]=sole
        }
      }
    }
  }
  assert.ok(contacts>50000)
})
