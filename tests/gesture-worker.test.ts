import test from 'node:test'
import assert from 'node:assert/strict'
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

// Exercise the real worker message handler. Replace only the decoder,
// canvas and inference driver, so no camera, network or GPU is needed.
for (const failure of ['init','warm','live'] as const) {
  test('worker video · recupero CPU dopo errore GPU '+failure,async t=>{
    const calls:string[]=[],replies:Record<string,unknown>[]=[]
    const base='https://localhost/okorfuckyou/'
    const scope={
      location:{origin:new URL(base).origin},
      postMessage:(msg:Record<string,unknown>)=>replies.push(msg),
      onmessage:async(_event:{data:object})=>{},
    }
    const replace=(target:object,key:string,value:unknown)=>{
      const old=Object.getOwnPropertyDescriptor(target,key)
      Object.defineProperty(target,key,{value,writable:true,configurable:true})
      t.after(()=>{if(old)Object.defineProperty(target,key,old);else Reflect.deleteProperty(target,key)})
    }
    replace(globalThis,'self',scope)
    replace(globalThis,'fetch',async()=>{throw Error('network')})
    replace(globalThis,'OffscreenCanvas',class {
      constructor(readonly width:number,readonly height:number){}
      getContext(){return {fillRect:()=>{}}}
      transferToImageBitmap(){
        return {width:this.width,height:this.height,close:()=>calls.push('blank closed')}
      }
    })
    replace(FilesetResolver,'forVisionTasks',async()=>({}))
    replace(HandLandmarker,'createFromOptions',async (_files:unknown,{baseOptions:{delegate}}:{baseOptions:{delegate:string}})=>{
      calls.push(delegate)
      if(delegate==='GPU'&&failure==='init')throw Error('driver')
      return {
        close:()=>calls.push(delegate+' released'),
        detectForVideo(image:{width:number,height:number},time:number) {
          calls.push([delegate,time,image.width,image.height].join('/'))
          if(delegate==='GPU'&&(failure==='warm'||time>0))throw Error('context')
          return {landmarks:[],handedness:[]}
        },
      }
    })
    await import('../src/vision.worker.ts?failure='+failure)
    const send=(data:object)=>scope.onmessage({data})
    await send({base,preferGpu:true})
    // The stub supplies no files. Each constructed candidate reports the
    // warm-up milestone. Only a successful warm-up may claim readiness.
    assert.deepEqual(replies.slice(0,-1),failure==='warm'
      ?[{preparation:.8},{preparation:.8}]:[{preparation:.8}])
    assert.equal(replies.at(-1)?.ready,true)
    assert.equal(replies.at(-1)?.delegate,failure==='live'?'GPU':'CPU')
    if(failure==='live'){
      const frame={width:320,height:240,close:()=>calls.push('failed frame closed')}
      await send({frame,time:41,epoch:1})
      assert.deepEqual(replies.at(-1),{hands:[],time:41,epoch:1,delegate:'CPU',dropped:true})
      assert.ok(calls.includes('failed frame closed'))
      assert.ok(!calls.includes('CPU/41/320/240'))
    }
    assert.ok(calls.includes('CPU/0/640/480'))
    assert.equal(calls.filter(s=>s==='blank closed').length,failure==='init'?1:2)
    if(failure!=='init')assert.ok(calls.includes('GPU released'))
    const frame={width:320,height:240,close:()=>calls.push('frame closed')}
    await send({frame,time:82,epoch:1})
    const result=replies.at(-1)!
    assert.equal(result.delegate,'CPU')
    assert.equal(result.time,82)
    assert.deepEqual(result.hands,[])
    assert.ok(Number.isFinite(result.duration))
    assert.equal(calls.at(-1),'frame closed')
  })
}
