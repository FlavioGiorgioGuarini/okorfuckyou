import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import {wax} from '../src/art/jawsWet'

test('smalto e mucosa • rilievo neutro a distanza, tessuto continuo sui bordi',()=>{
  const material=wax()
  const map=material.uniforms.pores.value
  const {width:w,height:h,data}=map.image
  assert.ok(map.generateMipmaps)
  assert.equal(map.minFilter,LinearMipmapLinearFilter)
  assert.equal(map.wrapS,RepeatWrapping)
  assert.equal(map.wrapT,RepeatWrapping)
  const n=w*h
  for(let c=0;c<4;c++){
    let sum=0,square=0,steps=0,seam=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=4*(y*w+x)+c, v=data[i]
      const dx=Math.abs(v-data[x===w-1?i-4*(w-1):i+4])
      const dy=Math.abs(v-data[y===h-1?i-4*w*(h-1):i+4*w])
      sum+=v
      square+=v*v
      steps+=dx+dy
      if(x===w-1)seam+=dx
      if(y===h-1)seam+=dy
    }
    const mean=sum/n, deviation=Math.sqrt(square/n-mean*mean)
    const gradient=steps/(2*n)
    assert.ok(deviation>15,'il canale deve mantenere dettaglio')
    assert.ok(seam/(w+h)<1.4*gradient,'salto di intensità sui bordi')
    if(c<2)assert.ok(Math.abs(mean-127.5)<.5,'normale inclinata nel mip terminale')
    if(c===3)assert.ok(gradient<.45*deviation,'rumore discontinuo nella pigmentazione')
  }
  map.dispose()
  material.dispose()
})
