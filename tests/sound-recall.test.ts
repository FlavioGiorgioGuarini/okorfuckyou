import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.ts'
import { CutClock, recallTime } from '../src/sound/recall.ts'
import { secondsPerBeat } from '../src/sound/timing.ts'

const close = (x:number,y:number) => assert.ok(Math.abs(x-y)<1e-8, x+' ≠ '+y)

test('ogni richiamo cade su un sedicesimo nella sua scheda e termina prima del successivo',()=>{
  for(const track of [16,17,18]) {
    const grid = secondsPerBeat(track)/4
    let previousEnd = 0
    for(let i=0;i<15;i++) {
      const start = recallTime(track,i)
      const card = i<4 ? 0 : i<8 ? 1 : i<12 ? 2 : 3
      close(start/grid,Math.round(start/grid))
      assert.equal(Math.floor(start/6),card)
      assert.ok(start>previousEnd)
      previousEnd = start+1.30
      assert.ok(previousEnd < 6*(card+1))
    }
  }
  assert.throws(()=>recallTime(1,0),RangeError)
  assert.throws(()=>recallTime(16,15),RangeError)
})

test('attesa massima di 1,8 s, clock audio in ritardo, interrotto o assente',()=>{
  const delayed = new CutClock()
  close(delayed.update(1.79,true),0)
  close(delayed.update(1.85,true),.05)
  close(delayed.update(2.4,true,.1),.6)
  close(delayed.update(2.5,true,18),.7)
  const lost = new CutClock()
  close(lost.update(.8,true,.2),.2)
  close(lost.update(.9,true,.3),.3)
  close(lost.update(1,false),.4)
  close(lost.update(1.1,true,3.8),.5)
  const stalled = new CutClock()
  close(stalled.update(.3,true,0),0)
  close(stalled.update(.51,true,0),.21)
  close(stalled.update(.75,true,5),.45)
  const silent = new Sound()
  silent.play(1)
  close(silent.cinematic(.3,[]),.3)
  close(silent.cinematic(14,[]),14)
})

function fixture(track:number) {
  const events:{name:string,index:number,at:number}[]=[]
  const sound = new Sound()
  const ctx = {currentTime:7,state:'running',suspend:async()=>{},resume:async()=>{}}
  Object.assign(sound,{
    ctx, queue(){},
    oneShot(name:string,index:number,at:number){events.push({name,index,at})},
  })
  const start = 7.65
  sound.play(track)
  const activate = () => Object.assign(sound,{current:{track,start,seconds:secondsPerBeat(track)}})
  return {sound,ctx,events,start,activate}
}

test('quindici richiami allineati a ciascun finale, senza doppi echi nel replay',()=>{
  for(const track of [16,17,18]) {
    const {sound,ctx,events,start,activate}=fixture(track)
    const lost = Array.from({length:15},(_,i)=>i).filter(i=>track===18 || track===17 && i%3===0)
    Object.assign(sound,{lost:new Set(lost)})
    for(let frame=0;frame<28*30;frame++) {
      const age = frame/30
      ctx.currentTime=7+age
      if(frame===20)activate()
      if(age<24.65)close(sound.cinematic(age,lost),Math.max(0,age-.65))
      Reflect.get(sound,'remember').call(sound)
    }
    assert.equal(events.length,15)
    events.forEach(({name,index,at},i)=>{
      assert.equal(i,index)
      assert.equal(name,lost.includes(i)?'echo':'save')
      close(at,start+recallTime(track,i))
    })
    sound.play(0)
    sound.play(1)
    close(sound.cinematic(.2,[]),0)
    assert.equal(Reflect.get(sound,'lost').size,0)
    assert.equal(events.length,15)
  }
})

test('una pausa ferma il clock, la ripresa non ripete gli eventi già suonati',()=>{
  const {sound,ctx,events,start,activate}=fixture(17)
  activate()
  ctx.currentTime=start+.02
  close(sound.cinematic(.67,[0]),.02)
  assert.equal(events.length,1)
  sound.pause(true)
  close(sound.cinematic(.67,[0]),.02)
  sound.pause(false)
  ctx.currentTime=start+.07
  close(sound.cinematic(.72,[0]),.07)
  assert.equal(events.length,1)
  ctx.currentTime=start+recallTime(17,5)-.02
  close(sound.cinematic(ctx.currentTime-7,[0]),recallTime(17,5)-.02)
  assert.deepEqual(events.map(x=>x.index),[0,5])
  sound.play(0)
  sound.play(0)
  sound.play(1)
  assert.equal(Reflect.get(sound,'cut').nextCue,0)
})

test('inizio e fine del filmato sfumano i richiami precedenti',()=>{
  const {sound,ctx}=fixture(15)
  const stops:number[]=[]
  const source={stop:(time:number)=>stops.push(time)}
  const gain={gain:{value:.2,setValueAtTime(){},linearRampToValueAtTime(){}}}
  const playing=Reflect.get(sound,'voices')
  playing.set(source,gain)
  sound.play(18)
  close(stops[0],ctx.currentTime+.03)
  assert.equal(playing.size,0)
  ctx.currentTime+=.5
  playing.set(source,gain)
  sound.play(0)
  close(stops[1],ctx.currentTime+.03)
  assert.equal(playing.size,0)
})
