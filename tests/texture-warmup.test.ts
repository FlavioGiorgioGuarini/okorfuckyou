import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {
  DataTexture,DepthTexture,FramebufferTexture,Group,Mesh,MeshStandardMaterial,
  ShaderMaterial,Texture,WebGLRenderTarget,
} from 'three'
import {decodeMap,prepareBatches,staticMaps} from '../src/textureWarmup'

function install(t:TestContext,name:string,value:unknown){
  const old=Object.getOwnPropertyDescriptor(globalThis,name)
  Object.defineProperty(globalThis,name,{value,configurable:true})
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,name,old)
    else Reflect.deleteProperty(globalThis,name)
  })
}

test('warm static textures once across hidden actors, material slots and uniforms',()=>{
  const scene=new Group(),metal=new DataTexture(),skin=new DataTexture(),grain=new DataTexture()
  const target=new WebGLRenderTarget(1,1)
  const iron=new MeshStandardMaterial({roughnessMap:metal,metalnessMap:metal})
  const shader=new ShaderMaterial({uniforms:{grain:{value:grain},pass:{value:target.texture}}})
  const actor=new Mesh(undefined,[iron,shader])
  actor.visible=false
  scene.add(actor,new Mesh(undefined,iron))
  const maps=staticMaps([scene],[skin,skin,undefined,new Texture(),new DepthTexture(1,1),new FramebufferTexture()])
  assert.deepEqual([...maps],[skin,metal,grain])
})

test('decode compressed bytes directly, preserve GLTF orientation and release on dispose',async t=>{
  let released=0,turns=0
  const blob=new Blob(['texture'])
  const bitmap={close:()=>released++}
  const calls:unknown[]=[]
  install(t,'scheduler',{yield:async()=>{turns++}})
  install(t,'createImageBitmap',async(image:unknown,opt:ImageBitmapOptions)=>{
    calls.push(image,opt)
    if(image!==blob)throw Error('unsupported')
    return bitmap
  })
  const map=await decodeMap(blob)
  assert.ok(map)
  assert.equal(turns,1)
  assert.deepEqual(calls,[blob,{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'none'}])
  assert.equal(map.flipY,false)
  assert.equal(map.image,bitmap)
  assert.equal(map.version,1)
  assert.equal(released,0)
  map.dispose()
  map.dispose()
  assert.equal(released,1)
  assert.equal(await decodeMap(new Blob()),undefined)
})

test('GPU warmup yields between expensive calls and stops if the world closes',async t=>{
  let time=0,turns=0
  install(t,'performance',{now:()=>time})
  install(t,'scheduler',{yield:async()=>{turns++}})
  const work:number[]=[]
  await prepareBatches([3,5,7,9],ms=>{work.push(ms);time+=ms},()=>turns===2)
  assert.deepEqual(work,[3,5,7])
  assert.equal(turns,2)
  await assert.rejects(prepareBatches([3],()=>{throw Error('driver')},()=>false),/driver/)
})

test('a failed parallel load can close the props halfway through assembly',async t=>{
  const {Keepsakes}=await import('../src/art/castProps')
  let time=0,turns=0
  install(t,'performance',{now:()=>time+=7})
  let props:InstanceType<typeof Keepsakes>
  install(t,'scheduler',{yield:async()=>{
    if(++turns===6)props.dispose()
  }})
  props=new Keepsakes()
  await props.ready
  assert.equal(turns,6)
  assert.equal(props.children.length,0)
  assert.equal(props.irene,undefined)
})
