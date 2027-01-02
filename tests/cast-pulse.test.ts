import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {catalogue} from '../src/campaign'
import {Flow,stations} from '../src/art/flow'
import {part} from '../src/art/castScore'
import {rhythm,contraction} from '../src/art/castPulse'
import {injury} from '../src/art/trauma'

test('Cento reazioni riproducibili, due riprese sincronizzate con il corpo, nessuna contrazione tardiva',()=>{
  const keys=new Set<string>(),kinds=new Set<string>()
  for(const {id} of catalogue){
    kinds.add(part(id)[6])
    const r=rhythm(id)
    assert.equal(r,injury(id).beat)
    assert.deepEqual(r.jets.map(j=>j[0]),[0,1,2,5,8,9,11,12,13].map(i=>r.times[i]))
    assert.ok(r.times.every((n,i)=>i===0?n===0:n>r.times[i-1]))
    assert.ok(r.power.every(n=>n>0))
    assert.ok(r.first<r.second&&r.second<r.third)
    assert.equal(contraction(r,-.01),0)
    assert.equal(contraction(r,1),0)
    for(const t of [r.second,r.third]){
      const peak=contraction(r,t)
      assert.ok(peak>contraction(r,t-.025)&&peak>contraction(r,t+.025),id)
    }
    keys.add(r.times.join())
  }
  assert.equal(keys.size,100)
  assert.equal(kinds.size,16)
})

test('Tre cadenze di rendering e cento interpreti, la geometria dei getti segue il tempo audio',()=>{
  const flow=new Flow(),p=new Vector3()
  const g=flow.geometry,xyz=g.attributes.position
  const frames=new Map<number,Float32Array>()
  try{
    for(const {id} of catalogue){
      const {beat,pressure,breath,fan}=injury(id)
      frames.clear()
      for(const hz of [30,60,120]){
        flow.clearHistory()
        for(let i=0;i<=hz*1.5;i++){
          const t=i/hz
          p.set(.5-.6*t,1.52-t,.27+.31*t)
          flow.draw(t,p,-.37,.81,pressure,breath,0,.1,fan,beat)
          if(i%(hz/30))continue
          const n=g.drawRange.count
          assert.ok(n>=0&&n<=g.index!.count)
          if(t===1.5)assert.equal(n,0,id)
          const num=n/6/(stations-1)*stations*3
          assert.ok(Number.isInteger(num))
          const sample=frames.get(t)
          if(!sample)frames.set(t,new Float32Array(xyz.array.slice(0,num)))
          else{
            assert.equal(num,sample.length)
            for(let k=0;k<num;k+=19)assert.ok(Math.abs(sample[k]-xyz.array[k])<.00001,id)
          }
        }
      }
    }
  }finally{flow.dispose()}
})
