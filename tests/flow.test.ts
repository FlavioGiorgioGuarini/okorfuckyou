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
