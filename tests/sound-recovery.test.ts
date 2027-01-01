import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { Sound } from '../src/audio.ts'

const ok = () => new Response(new Uint8Array([0x66]))
const fail = (status: number) => new Response(null, {status})
type Load = (track:number, attempt:number, signal:AbortSignal) => Response | Promise<Response>

// The browser test covers native audio. This fixture advances network time without
// a device, sleeps, or an external server. Transport scheduling itself is real.
function fixture(t:TestContext, load:Load) {
  t.mock.timers.enable({apis:['setTimeout']})
  const calls = new Map<number,number>()
  t.mock.method(globalThis,'fetch',async (url:string, init:RequestInit) => {
    if(url.includes('/sound/v3/')) return ok()
    const track = Number(url.match(/(\d+)\.flac$/)![1])
    const attempt = 1+(calls.get(track)??0)
    calls.set(track,attempt)
    return load(track,attempt,init.signal!)
  })
  t.mock.method(console,'warn',()=>{})
  const stopped:number[] = []
  const ctx = {
    currentTime:0,
    decodeAudioData:async()=>({duration:30}),
    suspend:async()=>{}, resume:async()=>{}, close:async()=>{},
    createBufferSource:()=>({
      connect:(gain:unknown)=>gain, playbackRate:{value:0},
      start:()=>{}, stop:(when=0)=>stopped.push(when)
    }),
    createGain:()=>({
      connect:()=>{}, gain:{setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}}
    }),
  }
  const sound = new Sound()
  Object.assign(sound,{ctx})
  t.after(()=>sound.dispose())
  const tick = async (ms=0) => {
    t.mock.timers.tick(ms)
    await setImmediate()
  }
  return {sound, ctx, tick, calls, stopped, pending:()=>Reflect.get(sound,'pending')?.track}
}

test('503, pausa e ripresa, due retry e un solo cambio', async t=>{
  const {sound,calls,tick,pending}=fixture(t,(i,n)=>i===1 && n<=2 ? fail(503) : ok())
  sound.play(1)
  await tick()
  sound.pause(true)
  await tick(1200)
  assert.equal(calls.get(1),1)
  sound.pause(false)
  await tick()
  assert.equal(calls.get(1),2)
  await tick(2199)
  assert.equal(pending(),undefined)
  await tick(1)
  assert.equal(pending(),1)
  assert.equal(calls.get(1),3)
  assert.equal(calls.get(2),1)
})

test('una richiesta ferma viene interrotta prima del retry',async t=>{
  let aborted=0
  const {sound,calls,tick,pending}=fixture(t,(i,n,signal)=>{
    if (i!==2 || n>1) return ok()
    return new Promise<Response>((_,reject)=>{
      signal.addEventListener('abort',()=>{aborted++;reject(signal.reason)})
    })
  })
  sound.play(2)
  sound.play(2)
  await tick(11999)
  assert.equal(aborted,0)
  assert.equal(calls.get(2),1)
  await tick(1)
  assert.equal(aborted,1)
  await tick(800)
  assert.equal(calls.get(2),2)
  assert.equal(pending(),2)
})

test('una risposta lenta ma attiva mantiene lo stesso download',async t=>{
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const {sound,calls,tick,pending}=fixture(t,i=>i===3
    ? new Response(new ReadableStream({start(c){controller=c}})) : ok())
  sound.play(3)
  await tick()
  for(let n=0;n<3;n++) {
    await tick(9500)
    controller.enqueue(new Uint8Array([n]))
    await tick()
  }
  controller.close()
  await tick()
  assert.equal(pending(),3)
  assert.equal(calls.get(3),1)
})

test('cambio annullato e retry obsoleto non interrompono la scena attiva',async t=>{
  const {sound,calls,ctx,stopped,tick,pending}=fixture(t,i=>i===4 ? fail(503) : ok())
  sound.play(0)
  await tick()
  ctx.currentTime=.25
  sound.play(1)
  await tick()
  assert.equal(pending(),1)
  sound.play(4)
  await tick()
  assert.equal(pending(),undefined)
  assert.deepEqual(stopped,[0])
  sound.play(8)
  await tick()
  await tick(4000)
  assert.equal(calls.get(4),1)
  assert.equal(pending(),8)
})

test('limite dei retry, errori permanenti e chiusura',async t=>{
  const {sound,calls,tick,pending}=fixture(t,i=>fail(i===1 ? 404 : 503))
  sound.play(1)
  await tick()
  await tick(5000)
  assert.equal(calls.get(1),1)
  sound.play(2)
  await tick()
  for (const ms of [800,2200,5000]) await tick(ms)
  assert.equal(calls.get(2),3)
  sound.play(3)
  await tick()
  sound.dispose()
  await tick(5000)
  assert.equal(calls.get(3),1)
  assert.equal(pending(),undefined)
})

test('risposta interrotta dopo gli header, poi chiusura durante il nuovo caricamento', async t=>{
  let cancelled=0
  const {sound,calls,tick,pending}=fixture(t,()=>new Response(new ReadableStream({
    start(c){c.enqueue(new Uint8Array([0x66]))},
    cancel(){cancelled++}
  })))
  sound.play(4)
  await tick()
  await tick(12000)
  assert.equal(cancelled,1)
  await tick(800)
  assert.equal(calls.get(4),2)
  sound.dispose()
  await tick()
  assert.equal(cancelled,2)
  await tick(15000)
  assert.equal(calls.get(4),2)
  assert.equal(pending(),undefined)
})
