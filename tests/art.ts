import test from 'node:test'
import assert from 'node:assert/strict'
import {ledger,resolve,type Verdict} from '../src/story.ts'
import {expression,gloveMask,stitch} from '../src/art/verdict.ts'
import {Gloves} from '../src/art/gloves.ts'
import {grainTexture} from '../src/art/ink.ts'

test('16.384 percorsi · stato della sutura, deformazioni e uniform WebGL dei guanti',()=>{
  const noise=grainTexture(), gloves=new Gloves(noise)
  const masks=Array.from({length:15},(_,deaths)=>{
    gloves.draw({deaths,phase:'play',time:0,dt:.02,reduced:false,hands:[]},16/9)
    assert.ok(gloves.geometry.drawRange.count>0)
    return Number(gloves.material.uniforms.gore.value)
  })
  gloves.geometry.dispose()
  gloves.material.dispose()
  noise.dispose()
  assert.equal(masks[0],0)
  assert.equal(masks[14],1)
  for(let i=1;i<=14;i++) assert.ok(masks[i]>masks[i-1])
  assert.deepEqual([...stitch].sort((a,b)=>a-b),Array.from({length:14},(_,i)=>i))
  const seen=new Set<number>()
  for(let bits=0;bits<16384;bits++){
    const run:Verdict[]=[]
    let last=expression(ledger(run)), lost=0, expected=0
    for(let i=0;i<14;i++){
      const v=resolve(i,(bits & (1<<i))?'yes':'no')
      run.push(v)
      const l=ledger(run)
      const current=expression(l)
      if(v.dead){
        lost++
        expected|=1<<stitch[i]
        assert.ok(current.curve>last.curve && current.width>last.width)
      } else {
        assert.ok(current.curve<last.curve && current.width<last.width)
      }
      assert.equal(current.cuts,expected)
      assert.equal(gloveMask(l.deaths),masks[lost])
      last=current
    }
    seen.add(last.cuts)
  }
  assert.equal(seen.size,16384)
})
