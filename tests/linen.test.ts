import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Linen} from '../src/art/castLinen'

test('Stoffa · orlo chiuso, deformazione ripetibile e pieghe senza inversioni durante il volo',()=>{
  const cloth=new Linen()
  try{
    const index=cloth.getIndex()!
    const edges=new Set<string>()
    for(let i=0;i<index.count;i+=3){
      for(let j=0;j<3;j++){
        const a=index.getX(i+j),b=index.getX(i+(j+1)%3)
        const key=a+'-'+b
        assert.ok(!edges.has(key))
        edges.add(key)
      }
    }
    for(const key of edges)assert.ok(edges.has(key.split('-').reverse().join('-')))
    const p=cloth.getAttribute('position')
    const start=p.array.slice()
    const plane=p.count/2
    for(const motion of [.32,1]){
      for(let f=0;f<=120;f++){
        cloth.flex(f/120,motion)
        // The front remains a single-valued surface over xy. The rear
        // uses the same sampling grid at a fixed depth behind the front.
        for(let j=0;j<index.count;j+=3){
          const a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2)
          if(a>=plane||b>=plane||c>=plane)continue
          const area=(p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-
            (p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a))
          assert.ok(area>0)
        }
        for(let i=0;i<plane;i++){
          assert.ok(p.getZ(i)-p.getZ(i+plane)>.003)
          assert.ok(Number.isFinite(p.getY(i)))
          assert.ok(Number.isFinite(p.getX(i)))
        }
      }
      assert.notDeepEqual(p.array,start)
      cloth.flex(0,motion)
      assert.deepEqual(p.array,start)
    }
  }finally{cloth.dispose()}
})
