import test,{ type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Tracker, type TrackingSample } from '../src/tracking'

type Sent = {time:number,epoch:number}
type Capture = (now:number, frame:{presentedFrames:number})=>Promise<void>

function rig(t:TestContext){
  let now=100, closed=0, capture:Capture
  const frames:number[]=[],times:number[]=[],errors:string[]=[],startup:string[]=[],samples:TrackingSample[]=[]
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
    loads=0
    prefersGpu?:boolean
    stopped=false
    onmessage?: (e:{data:object})=>void
    constructor(){workers.push(this)}
    postMessage(data:Sent & {base?:string,preferGpu?:boolean}) {
      if(data.base) { this.loads++;this.prefersGpu=data.preferGpu;assert.equal(data.base,document.baseURI) }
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
  const tracker=new Tracker((hands,time)=>{frames.push(hands.length);times.push(time)},e=>errors.push(e),s=>startup.push(s),s=>samples.push(s))
  return {tracker,workers,frames,times,errors,startup,samples,track,devices,stream,video,timers,bitmap,mock,document,
    closed:()=>closed,
    capture:(id:number,after=40)=>capture(now+=after,{presentedFrames:id}),
    delay:(ms:number)=>{now+=ms},
    timer:()=>[...timers.values()].forEach(f=>f()),
    async begin(videoFrame=false){await tracker.start();const worker=workers.at(-1)!;worker.reply({ready:true,videoFrame});return worker},
  }
}

test('preferenza GPU solo Chrome macOS desktop, modello reale scelto dal worker', async t=>{
  const r=rig(t)
  const mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
  const chrome=mac+'Chrome/149.0.0.0 Safari/537.36'
  const browsers:[string,number,boolean][]=[
    [chrome,0,true],[chrome,5,false],[chrome+' Mobile',0,false],[chrome+' Edg/149',0,false],
    [mac+'Version/27.0 Safari/605.1',0,false],['Windows NT 10.0 Chrome/149',0,false],
    ['Android 15 Chrome/149.0.0.0 Mobile',5,false],['X11 Linux Chrome/149',0,false],
  ]
  for (const [userAgent,maxTouchPoints,expected] of browsers) {
    r.mock('navigator',{userAgent,maxTouchPoints,mediaDevices:r.devices})
    const pending=r.tracker.prepare()
    const worker=r.workers.at(-1)!
    assert.equal(worker.prefersGpu,expected)
    worker.reply({ready:true,delegate:'CPU'})
    await pending
    assert.equal(r.samples.at(-1)?.delegate,'CPU')
    r.tracker.stop()
  }
  assert.equal(r.samples.length,browsers.length)
  assert.ok(r.samples.every(s=>s.kind==='ready'))
})

test('ogni acquisizione ha un solo esito, anche se cambia il motore o una risposta arriva due volte', async t=>{
  const r=rig(t)
  r.mock('VideoFrame',class {close(){}})
  const worker=await r.begin(true)
  await r.capture(1)
  await r.capture(1)
  await r.capture(2)
  await r.capture(3)
  const result={...worker.sent[0],hands:[],delegate:'GPU',duration:28}
  worker.reply(result)
  worker.reply(result)
  worker.reply({...worker.sent[1],hands:[],delegate:'CPU',dropped:true})
  await r.capture(4)
  worker.reply({...worker.sent[2],hands:[],delegate:'CPU',duration:55})
  await r.capture(5)
  await r.capture(6)
  r.tracker.stop()
  const got=(kind:TrackingSample['kind'])=>r.samples.filter(x=>x.kind===kind)
  assert.deepEqual(got('inference').map(x=>[x.time,x.delegate,x.duration,x.hands]),[
    [140,'GPU',28,[]],[300,'CPU',55,[]],
  ])
  assert.equal(got('ready').length,1)
  assert.equal(got('capture').length,6)
  assert.equal(got('drop').length,4)
  const outcomes=got('inference').concat(got('drop')).map(x=>x.time).sort((a,b)=>a-b)
  assert.deepEqual(outcomes,got('capture').map(x=>x.time))
})

test('prepara una sola volta il modello senza permessi, flusso video o acquisizione',async t=>{
  const r=rig(t)
  let requests=0,ready=0
  const get=r.devices.getUserMedia
  r.devices.getUserMedia=async constraints=>{requests++;return get(constraints)}
  const pending=[r.tracker.prepare(),r.tracker.prepare()].map(p=>p.then(()=>ready++))
  const worker=r.workers[0]
  assert.equal(worker.loads,1)
  await Promise.resolve()
  assert.equal(ready,0)
  worker.reply({ready:true,videoFrame:true})
  await Promise.all(pending)
  await r.tracker.prepare()
  assert.equal(ready,2)
  assert.equal(requests,0)
  assert.equal(r.video.srcObject,null)
  assert.equal(worker.sent.length,0)
  assert.deepEqual(r.startup,[])
  assert.equal(r.timers.size,0)
  await r.tracker.start()
  assert.equal(requests,1)
  assert.deepEqual(r.startup,['permission','stream','model','frames'])
  assert.equal(r.workers.length,1)
  assert.equal(worker.loads,1)
  await r.capture(1)
  worker.finish(worker.sent[0])
  assert.deepEqual(r.frames,[1])
  r.tracker.stop(true)
  assert.ok(worker.stopped)
  assert.equal(r.track.readyState,'ended')
})

test('il diniego conserva soltanto il modello mai esposto alla webcam',async t=>{
  const r=rig(t)
  const pending=r.tracker.prepare()
  const worker=r.workers[0]
  worker.reply({ready:true})
  await pending
  const get=r.devices.getUserMedia
  r.devices.getUserMedia=async()=>{throw new DOMException('','NotAllowedError')}
  await r.tracker.start()
  r.tracker.stop(true)
  assert.match(r.errors[0],/bloccata/)
  assert.equal(r.video.srcObject,null)
  assert.ok(!worker.stopped)
  assert.equal(worker.sent.length,0)
  r.devices.getUserMedia=get
  await r.tracker.start()
  assert.equal(r.workers.length,1)
  assert.equal(worker.loads,1)
  await r.capture(1)
  worker.finish(worker.sent[0])
  assert.deepEqual(r.frames,[1])
  r.tracker.stop()
  assert.ok(worker.stopped)
})

test('arresto, errore e scadenza chiudono il preriscaldamento e consentono un nuovo tentativo',async t=>{
  const r=rig(t)
  for(const reason of ['stop','error','timeout']){
    const pending=r.tracker.prepare()
    const worker=r.workers.at(-1)!
    if(reason==='stop') r.tracker.stop()
    if(reason==='error') worker.reply({failed:true})
    if(reason==='timeout') r.timer()
    await assert.rejects(pending,/Lettura delle mani/)
    assert.ok(worker.stopped)
    assert.equal(r.timers.size,0)
    assert.equal(r.video.srcObject,null)
    worker.reply({ready:true})
  }
  const pending=r.tracker.prepare()
  const worker=r.workers.at(-1)!
  worker.reply({ready:true})
  await pending
  r.tracker.stop()
  assert.ok(worker.stopped)
  assert.equal(r.timers.size,0)
})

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

test('dopo uno stallo, il controllo azzera il gesto senza perdere la prima immagine nuova',async t=>{
  const r=rig(t),worker=await r.begin()
  await r.capture(1)
  worker.finish(worker.sent[0])
  r.delay(190)
  await r.capture(2)
  r.delay(20)
  r.timer()
  assert.deepEqual(r.frames,[1,0])
  worker.finish(worker.sent[1])
  assert.deepEqual(r.frames,[1,0,1])
  assert.ok(r.times[0]<r.times[1] && r.times[1]<r.times[2])
  assert.equal(r.times[2],worker.sent[1].time)
  r.tracker.stop()
})

test('le risposte sempre in ritardo non tengono in vita una lettura inutilizzabile',async t=>{
  const r=rig(t),worker=await r.begin()
  for(let i=0;i<46;i++){
    await r.capture(i+1)
    r.delay(181)
    worker.finish(worker.sent[i])
    r.timer()
  }
  assert.equal(r.errors.length,1)
  assert.ok(!r.frames.includes(1))
  assert.equal(r.timers.size,0)
  assert.ok(worker.stopped)
})

test('VideoFrame richiede entrambe le estremità e al rilascio usa solo il campione più recente',async t=>{
  const r=rig(t)
  let copies=0,direct=0,closed=0
  r.mock('VideoFrame',class {constructor(){direct++} close(){closed++}})
  r.mock('createImageBitmap',async()=>{copies++;return r.bitmap()})
  const worker=await r.begin(true)
  await r.capture(1)
  await r.capture(2)
  await r.capture(3)
  assert.equal(direct,3)
  assert.equal(closed,1)
  assert.equal(worker.sent.length,1)
  assert.equal(copies,0)
  r.delay(12)
  worker.finish(worker.sent[0])
  assert.equal(worker.sent.length,2)
  assert.equal(worker.sent[1].time,worker.sent[0].time+80)
  await r.capture(2)
  assert.equal(direct,3)
  await r.capture(4)
  worker.reply({...worker.sent[1],hands:[],retryBitmap:true})
  assert.equal(closed,2)
  await r.capture(4)
  assert.equal(copies,0)
  await r.capture(5)
  worker.finish(worker.sent[2])
  assert.deepEqual(r.frames,[1,0,1])
  assert.equal(direct,4)
  assert.equal(copies,1)
  r.tracker.stop()
  r.track.readyState='live'
  await r.begin(false)
  await r.capture(6)
  assert.equal(copies,2)
  assert.equal(direct,4)
  r.tracker.stop()
})

test('nessun VideoFrame in attesa sopravvive a ritardi, pausa, cambio di formato o perdita del segnale',async t=>{
  const r=rig(t)
  let closed=0
  r.mock('VideoFrame',class {close(){closed++}})
  const worker=await r.begin(true)
  const interruptions=[
    ()=>r.delay(46),
    ()=>{r.tracker.pause(true);r.tracker.pause(false)},
    ()=>r.video.onresize!(),
    ()=>r.track.onmute!(),
    ()=>r.tracker.stop(),
  ]
  for (const [i,interrupt] of interruptions.entries()){
    await r.capture(i*2+1)
    await r.capture(i*2+2)
    interrupt()
    worker.finish(worker.sent[i])
    assert.equal(worker.sent.length,i+1)
    assert.equal(closed,i+1)
  }
  assert.equal(r.frames.filter(Boolean).length,1)
  assert.deepEqual(r.errors,[])
})

test('a 24 Hz con 53 ms di calcolo simulati evita il dimezzamento della cadenza',async t=>{
  const r=rig(t)
  let dropped=0
  r.mock('VideoFrame',class {close(){dropped++}})
  const worker=await r.begin(true)
  let now=0,index=0,nextAnswer=Infinity
  for(let id=1;id<=240;id++){
    const at=id*1000/24
    while(nextAnswer<=at){
      r.delay(nextAnswer-now)
      now=nextAnswer
      worker.finish(worker.sent[index++])
      nextAnswer=worker.sent.length>index?now+53:Infinity
    }
    await r.capture(id,at-now)
    now=at
    if(!Number.isFinite(nextAnswer)) nextAnswer=at+53
    assert.equal(worker.sent.length,index+1)
  }
  r.tracker.stop()
  assert.ok(r.frames.length>160)
  assert.equal(worker.sent.length+dropped,240)
  assert.ok(r.times.every((time,i)=>!i||time>r.times[i-1]))
  assert.ok(!r.frames.includes(0))
})

test('un VideoFrame non trasferibile viene chiuso e solo il fotogramma successivo usa la copia',async t=>{
  const r=rig(t)
  let closed=0,copies=0
  r.mock('VideoFrame',class {close(){closed++}})
  r.mock('createImageBitmap',async()=>{copies++;return r.bitmap()})
  const worker=await r.begin(true)
  const post=worker.postMessage.bind(worker)
  worker.postMessage=()=>{throw new Error('transfer')}
  await r.capture(1)
  assert.equal(closed,1)
  assert.equal(copies,0)
  assert.deepEqual(r.frames,[0])
  worker.postMessage=post
  await r.capture(2)
  assert.equal(copies,1)
  worker.finish(worker.sent[0])
  assert.deepEqual(r.frames,[0,1])
  assert.deepEqual(r.errors,[])
  r.tracker.stop()
})

test('GPU scarta uno slot vecchio invece di ritardare la prossima acquisizione',async t=>{
  const r=rig(t)
  let discarded=0
  r.mock('VideoFrame',class {close(){discarded++}})
  const worker=await r.begin(true)
  await r.capture(1)
  await r.capture(2,33)
  r.delay(21)
  worker.reply({...worker.sent[0],delegate:'GPU',hands:[]})
  assert.equal(worker.sent.length,1)
  assert.equal(discarded,1)
  await r.capture(3,12)
  await r.capture(4,33)
  r.delay(9)
  worker.reply({...worker.sent[1],delegate:'GPU',hands:[]})
  assert.equal(worker.sent.length,3)
  assert.equal(r.samples.filter(s=>s.kind==='drop').length,1)
  r.tracker.stop()
})
