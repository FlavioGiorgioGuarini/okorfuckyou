import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.ts'
import { reactionFor } from '../src/reactions.ts'

function interrupted(t:TestContext) {
  const events:{at:number,offset:number,stop?:number}[]=[]
  const ctx=Object.assign(new EventTarget(),{
    state:'suspended',currentTime:7,sampleRate:24000,
    close:async()=>{}, suspend:async()=>{}, resume:async()=>{},
    createBufferSource(){
      const item:{at:number,offset:number,stop?:number}={at:0,offset:0}
      return {
        playbackRate:{value:0},connect:(x:unknown)=>x,
        start(at:number,offset=0){item.at=at;item.offset=offset;events.push(item)},
        stop(at:number){item.stop=at}
      }
    },
    createStereoPanner:()=>({pan:{value:0},connect:()=>{}}),
    createGain:()=>({gain:{value:1,setValueAtTime(){},linearRampToValueAtTime(){}},connect:(x:unknown)=>x}),
    createBuffer:()=>({copyToChannel(){}})
  })
  const s=new Sound()
  const reaction=reactionFor(3,true,true,[{index:3,answer:'no',dead:true}])
  Object.assign(s,{ctx,wanted:5,queue(){},prepareVoices(){},vocals:new Map([[reaction.key,{}]])})
  const wake=()=>{
    ctx.state='running'
    ctx.dispatchEvent(new Event('statechange'))
  }
  t.after(()=>s.dispose())
  return {s,ctx,events,reaction,wake}
}

test('nessun accumulo di punti o conferme sul clock audio interrotto', t=>{
  const {s,ctx,events,wake}=interrupted(t)
  ctx.state='interrupted'
  for(let i=0;i<15;i++)s.effect('stitch',i)
  s.effect('confirm',0)
  wake()
  assert.equal(events.length,0)
  s.effect('stitch',14)
  assert.equal(events.length,1)
})

test('ripresa asincrona dopo il verdetto, una sola voce già allineata al frame',t=>{
  const {s,events,reaction,wake}=interrupted(t)
  s.pause(true)
  s.pause(false)
  s.react(reaction)
  assert.equal(s.resultTime(.04),.04)
  assert.equal(events.length,0)
  wake()
  wake()
  s.react(reaction)
  assert.equal(events.length,3) // conseguenza, firma della vittima, voce
  assert.ok(Math.abs(events[2].offset-.052*reaction.rate)<1e-8)
  assert.equal(s.resultTime(.09),.09)
  assert.equal(Reflect.get(s,'cancelWake'),undefined)
})

test('nessun attacco obsoleto dopo scadenza, pausa, salto, nuova fase o chiusura',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  for(const action of ['timeout','pause','skip','play','dispose']) {
    const {s,events,reaction,wake}=interrupted(t)
    s.react(reaction)
    if(action==='timeout')t.mock.timers.tick(81)
    if(action==='pause'){s.pause(true);s.pause(false)}
    if(action==='skip')s.skipCut()
    if(action==='play')s.play(6)
    if(action==='dispose')s.dispose()
    wake()
    assert.equal(events.length,0,action)
    assert.equal(Reflect.get(s,'cancelWake'),undefined)
  }
})

test('salto nei 30 ms prima della firma, annullamento immediato e coda attiva sfumata',t=>{
  const {s,ctx,events,wake}=interrupted(t)
  wake()
  s.effect('death',3)
  assert.equal(events.length,2)
  ctx.currentTime=events[1].at-.01
  s.skipCut()
  assert.equal(events[1].stop,ctx.currentTime)
  assert.equal(events[0].stop,ctx.currentTime+.03)
  assert.equal(Reflect.get(s,'voices').size,0)
})
