import test,{ type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Tracker } from '../src/tracking'

type Sent = {time:number,epoch:number}
type Capture = (now:number, frame:{presentedFrames:number})=>Promise<void>

function rig(t:TestContext){
  let now=100, closed=0, capture:Capture
  const frames:number[]=[], errors:string[]=[],startup:string[]=[]
  const document={hidden:false,baseURI:'http://localhost/okorfuckyou/',createElement:()=>video}
  const track={
    muted:false,enabled:true,readyState:'live',
    onmute:null as (()=>void)|null,onunmute:null as (()=>void)|null,onended:null as (()=>void)|null,
    stop(){this.readyState='ended'},
  }
  const stream={active:true,getTracks:()=>[track],getVideoTracks:()=>[track]}
  const video={
    readyState:4,onresize:null as (()=>void)|null,srcObject:null as unknown,
    play:async()=>{},requestVideoFrameCallback:(f:Capture)=>{capture=f; return 1},cancelVideoFrameCallback:()=>{},
  }
  const devices = {getUserMedia:async (constraints:MediaStreamConstraints)=>{
    assert.equal(constraints.audio,false)
    return stream
  }}
  const timers = new Map<number,()=>void>()
  let token=1_000_000
  const schedule = (f:()=>void)=>{timers.set(++token,f);return token}
  const workers:MockWorker[]=[]
  class MockWorker {
    sent:Sent[]=[]
    stopped=false
    onmessage?: (e:{data:object})=>void
    constructor(){workers.push(this)}
    postMessage(data:Sent & {base?:string}) {
      if(data.base) assert.equal(data.base,document.baseURI)
      else this.sent.push(data)
    }
    reply(data:object){ this.onmessage?.({data}) }
    finish(message:Sent){
      this.reply({...message,hands:[{points:Array.from({length:21},(_,i)=>({x:.3,y:i/25,z:0})),side:'left',gesture:'yes'}]})
    }
    terminate(){this.stopped=true}
  }
  const bitmap=()=>({close:()=>closed++})
  const mock=(name:string,value:unknown)=>{
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(old) Object.defineProperty(globalThis,name,old); else Reflect.deleteProperty(globalThis,name)})
  }
  mock('performance',{now:()=>now})
  mock('window',{setInterval:schedule,setTimeout:schedule})
  mock('clearInterval',(id:number)=>timers.delete(id))
  mock('clearTimeout',(id:number)=>timers.delete(id))
  mock('document',document)
  mock('navigator',{mediaDevices:devices})
  mock('Worker',MockWorker)
  mock('OffscreenCanvas',class {})
  mock('createImageBitmap',async()=>bitmap())
  const tracker=new Tracker(hands=>frames.push(hands.length),e=>errors.push(e),s=>startup.push(s))
  return {tracker,workers,frames,errors,startup,track,devices,stream,video,timers,bitmap,mock,document,
    closed:()=>closed,
    capture:(id:number)=>capture(now+=40,{presentedFrames:id}),
    delay:(ms:number)=>{now+=ms},
    timer:()=>[...timers.values()].forEach(f=>f()),
    async begin(){await tracker.start();const worker=workers.at(-1)!;worker.reply({ready:true});return worker},
  }
}

test('solo un fotogramma alla volta, nessun credito a risposte duplicate o scadute',async t=>{
  const r=rig(t), worker=await r.begin()
  assert.deepEqual(r.startup,['permission','stream','model','frames'])
  await r.capture(1)
  await r.capture(2)
  assert.equal(worker.sent.length,1)
  worker.finish(worker.sent[0])
  await r.capture(1)
  assert.equal(worker.sent.length,1)
  await r.capture(3)
  worker.finish(worker.sent[0])
  await r.capture(4)
  assert.equal(worker.sent.length,2)
  r.delay(181)
  worker.finish(worker.sent[1])
  assert.deepEqual(r.frames,[1,0])
  r.tracker.stop()
  assert.equal(r.timers.size,0)
  assert.equal(r.track.readyState,'ended')
  assert.equal(r.video.srcObject,null)
  assert.ok(worker.stopped)
})

test('pausa, cambio di formato e interruzione invalidano inferenze già avviate', async t=>{
  const r=rig(t), worker=await r.begin()
  await r.capture(1)
  r.tracker.pause(true)
  await r.capture(2)
  r.tracker.pause(false)
  worker.finish(worker.sent[0])
  await r.capture(3)
  r.video.onresize!()
  worker.finish(worker.sent[1])
  await r.capture(4)
  r.track.muted=true
  r.track.onmute!()
  await r.capture(5)
  r.track.muted=false
  r.track.onunmute!()
  worker.finish(worker.sent[2])
  assert.equal(worker.sent.length,3)
  assert.ok(!r.frames.includes(1))
  await r.capture(6)
  worker.finish(worker.sent[3])
  assert.equal(r.frames.at(-1),1)
  r.track.onended!()
  worker.finish(worker.sent[3])
  assert.equal(r.frames.filter(Boolean).length,1)
  assert.match(r.errors[0],/interrotta/)
  assert.equal(r.timers.size,0)
})

test('l’ultima immagine prima della pausa viene rilasciata senza inviarla al worker',async t=>{
  const r=rig(t),worker=await r.begin()
  let complete!:()=>void
  r.mock('createImageBitmap',()=>new Promise(resolve=>{complete=()=>resolve(r.bitmap())}))
  const pending=r.capture(1)
  r.tracker.pause(true)
  r.tracker.pause(false)
  complete()
  await pending
  assert.equal(r.closed(),1)
  assert.equal(worker.sent.length,0)
  assert.deepEqual(r.errors,[])
  r.tracker.stop()
})

test('un permesso concesso dopo la scadenza chiude la traccia senza avviare il modello',async t=>{
  const r=rig(t)
  let allow!:()=>void
  r.devices.getUserMedia=()=>new Promise(resolve=>{allow=()=>resolve(r.stream)})
  const start=r.tracker.start()
  r.timer()
  allow()
  await start
  assert.match(r.errors[0],/non ha risposto/)
  assert.equal(r.track.readyState,'ended')
  assert.equal(r.workers.length,0)
  assert.equal(r.timers.size,0)
})

test('il controllo sul flusso non decide su un fermo video e sospende la scadenza in background',async t=>{
  const r=rig(t),worker=await r.begin()
  await r.capture(1)
  worker.finish(worker.sent[0])
  r.delay(181)
  r.timer()
  assert.deepEqual(r.frames,[1,0])
  r.document.hidden=true
  r.delay(15000)
  r.timer()
  await r.capture(2)
  assert.equal(worker.sent.length,1)
  assert.deepEqual(r.errors,[])
  r.document.hidden=false
  r.delay(10001)
  r.timer()
  assert.match(r.errors[0],/interrotta/)
  assert.equal(r.timers.size,0)
})

test('un controllo scaduto della sessione precedente non può disturbare una nuova acquisizione',async t=>{
  const r=rig(t),worker=await r.begin()
  const oldWatch=[...r.timers.values()][0]
  r.tracker.stop()
  r.track.readyState='live'
  const next=await r.begin()
  r.delay(300)
  await r.capture(1)
  oldWatch()
  worker.reply({failed:true})
  next.finish(next.sent[0])
  assert.deepEqual(r.frames,[1])
  assert.deepEqual(r.errors,[])
  r.tracker.stop()
})
