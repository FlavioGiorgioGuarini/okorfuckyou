import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {Flow} from '../src/art/flow'

test('Getti · seguono il corpo solo alla sorgente, si separano e si esauriscono a 30/60/120 Hz',()=>{
  const flow=new Flow(),g=flow.geometry,site=new Vector3(),avg=new Vector3(),v=new Vector3()
  const ring=(first:number)=>{
    avg.setScalar(0)
    for(let i=first;i<first+7;i++)avg.add(v.fromBufferAttribute(g.attributes.position,i))
    return avg.divideScalar(7)
  }
  try{
    for(const hz of [30,60,120]){
      flow.clearHistory()
      assert.equal(g.drawRange.count,0)
      for(let i=0;i<=1.5*hz;i++){
        const t=i/hz
        site.set(hz/100+t,1.7-t*.5,.33-t)
        flow.draw(t,site,0,1,1,false,0)
        const count:number=g.drawRange.count
        assert.ok(count>=0&&count<=g.index!.count)
        if(t===.1){
          assert.ok(count>0)
          assert.ok(ring(0).distanceTo(site)<.00001)
          const head=ring(20*7),angle=1
          assert.ok(Math.abs(head.x-(hz/100+.38*Math.sin(angle)))<.00001)
          assert.ok(Math.abs(head.z-(.33+.38*Math.cos(angle)))<.00001)
        }
      }
      assert.equal(g.drawRange.count,0)
      for(const attr of [g.attributes.position,g.attributes.normal])assert.ok(attr.array.every(Number.isFinite))
    }
  }finally{flow.dispose()}
})

test('Un cambio di direzione dopo il distacco modifica solo il getto nuovo',()=>{
  const moving=new Flow(),fixed=new Flow(),origin=new Vector3(1,1.3,1)
  try{
    for(const f of [moving,fixed])f.draw(0,origin,0,1,1,false,0)
    moving.draw(.1,origin,1.5,1,1,false,0,.38)
    fixed.draw(.1,origin,0,1,1,false,0)
    const a=new Vector3(),b=new Vector3()
    const delta=(i:number)=>a.fromBufferAttribute(moving.geometry.attributes.position,i)
      .distanceTo(b.fromBufferAttribute(fixed.geometry.attributes.position,i))
    assert.ok(delta(20*7)<.00001)
    assert.ok(delta(8*7)>.024)
  }finally{moving.dispose();fixed.dispose()}
})
