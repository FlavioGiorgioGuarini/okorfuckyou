import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {LinearFilter,LinearMipmapLinearFilter} from 'three'
import {sclera} from '../src/art/sclera'

test('sclere • rami distinti, neri preservati e zona dell’iride libera',()=>{
  const map=sclera()
  const {width,height,data}=map.image
  assert.ok(data)
  assert.equal(width,2*height)
  assert.ok(map.generateMipmaps)
  assert.equal(map.magFilter,LinearFilter)
  assert.equal(map.minFilter,LinearMipmapLinearFilter)
  const half=height/2
  let distinct=0
  for(let eye=0;eye<2;eye++){
    let exposed=0,sum=0,vessels=0
    for(let y=0;y<height;y++)for(let x=0;x<height;x++){
      const i=4*(width*y+height*eye+x), value=data[i]
      const r2=((x+.5-half)**2+(y+.5-half)**2)/(half*half)
      if(value!==data[i+1]||value!==data[i+2]||data[i+3]!==255)assert.fail('pixel non monocromo o trasparente')
      if(r2<.222**2&&value<255)assert.fail('invasione del disco irideo')
      if(r2>1.45&&value!==0)assert.fail('nero sollevato agli angoli')
      if(r2>.22**2&&r2<.82**2&&Math.abs(y+.5-half)<.45*half){
        const reference=Math.min(255,268-203*r2)
        exposed++
        sum+=value
        if(value<reference*.7)vessels++
        if(eye&&Math.abs(value-data[i-height*4])>40)distinct++
      }
    }
    assert.ok(sum/exposed>193&&sum/exposed<213)
    assert.ok(vessels>exposed*.025&&vessels<exposed*.12)
  }
  assert.ok(distinct>height*height*.02)
  map.dispose()
})
