import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Sound} from '../src/audio.ts'
import {plan} from '../src/events.ts'
import {recallFrame,recallTime} from '../src/sound/recall.ts'
import {Presentation} from '../src/sound/presentation.ts'

function rehearsal(mask:number,available=14){
  const sound=new Sound()
  const history=Array.from({length:15},(_,index)=>({index,answer:'no' as const,dead:!!(mask&(1<<index))}))
  const lost=history.filter(p=>p.dead).map(p=>p.index)
  const frame=plan(history,'freeze',false).queue.find(c=>c.event?.final)!.event!
  const track=mask===0?16:mask===32767?18:17
  const onsets:{name:string,i:number,at:number}[]=[]
  const cancelled:string[]=[]
  const ctx={
    state:'running',currentTime:7,
    createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(node:unknown){return node}}),
    createStereoPanner:()=>({pan:{value:0},connect(){}}),
    createBufferSource:()=>({
      cue:'',
      start(at:number){
        if(!this.cue.startsWith('foley:'))return
        const [,name,index]=this.cue.split(':')
        onsets.push({name,i:Number(index),at})
      },
      stop(){cancelled.push(this.cue)},
      playbackRate:{value:1},connect(node:unknown){return node}
    }),
    suspend:async()=>{},resume:async()=>{}
  }
  Object.assign(sound,{
    ctx,recorded:new Map(Array.from({length:available},(_,i)=>['object'+i,{}])),
    transition(key:number){Reflect.set(sound,'wanted',key)},soundAt(){},shapeBed(){}
  })
  sound.event(frame,lost)
  const start=ctx.currentTime+frame.impact
  Reflect.get(sound,'schedule').call(sound,track,{duration:10})
  return {sound,frame,track,lost,ctx,start,onsets,cancelled}
}

test('Primo disegno oltre la prima sillaba · tutti i ricordi restano sul campione del finale',()=>{
  for(const mask of [5461,0,16383,32767,8195]){
    const {ctx,start,sound,frame,track,lost,onsets}=rehearsal(mask)
    // The slow compositor returns only 240 ms AFTER contact.
    ctx.currentTime=start+.24
    sound.eventTime(frame.kind,frame.impact+.24)
    sound.play(track)
    sound.cinematic(0,lost)
    assert.equal(onsets.length,15)
    sound.cinematic(.24,lost)
    assert.equal(onsets.length,15)
    for(const [i,row] of onsets.entries()){
      assert.equal(row.name,lost.includes(i)?'echo':'save')
      assert.equal(row.i,i)
      assert.equal(row.at,start+recallTime(track,i))
    }
  }
})

test('Pacifist · un rAF in ritardo di 259 ms non trascina il contatto e il primo nome',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {ctx,start,sound,frame,track,lost,onsets}=rehearsal(0)
  const view=new Presentation()
  // SwiftShader. A 121 ms median interval, then no rAF until 259.37 ms
  // after the impact. The first object sounds at 111.94 ms, 147.43 ms
  // before that late frame. Web Audio and the task queue keep running.
  for(let i=1;i<=16;i++)view.measure(i*121.4,i*121.4+33)
  const contacts:number[]=[]
  const draw=()=>{
    const age=sound.eventTime(frame.kind,frame.impact+ctx.currentTime-start)
    if(age<frame.impact){
      view.yieldToImpact(ctx.currentTime*1000,frame.impact-age,draw)
      return
    }
    contacts.push(ctx.currentTime)
    view.release()
    sound.play(track)
    sound.cinematic(0,lost)
  }
  ctx.currentTime=start-.14
  draw()
  ctx.currentTime=start-.01
  t.mock.timers.tick(130)
  assert.equal(contacts.length,0)
  ctx.currentTime=start+.006
  t.mock.timers.tick(16)
  ctx.currentTime=onsets[0].at
  const at=sound.recallPosition()
  assert.ok(at!==undefined,'Il trasporto deve essere già passato al finale')
  assert.equal(recallFrame(track,at,view.lead,-1,-1).next,0)
  ctx.currentTime=start+.25937
  t.mock.timers.tick(254)
  assert.deepEqual(contacts,[start+.006])
  assert.equal(onsets.length,15)
  for(const [i,row] of onsets.entries())assert.equal(row.at,start+recallTime(track,i))
})

test('Un caricamento parziale rinvia solo i campioni mancanti. Pausa e ripresa non li duplicano',()=>{
  const {ctx,start,sound,track,lost,onsets}=rehearsal(5461,4)
  assert.deepEqual(onsets.map(o=>o.i),[0,1,2,3])
  sound.pause(true)
  sound.pause(false)
  ctx.currentTime=start
  sound.play(track)
  Object.assign(sound,{recorded:new Map(Array.from({length:14},(_,i)=>i).map(i=>['object'+i,{}]))})
  for(let i=0;i<24*30;i++){
    ctx.currentTime=start+i/30
    sound.cinematic(i/30,lost)
  }
  assert.equal(onsets.length,15)
  for(const [i,row] of onsets.entries())assert.equal(row.at,start+recallTime(track,i))
})

test('Un salto durante la rincorsa ferma ogni oggetto prenotato e la musica finale',()=>{
  const {sound,track,lost,onsets,cancelled}=rehearsal(5461)
  assert.equal(onsets.length,15)
  sound.skipCut()
  assert.deepEqual(cancelled,['loop:'+track,...onsets.map(row=>'foley:'+row.name+':'+row.i)])
  sound.cinematic(1,lost)
  assert.equal(onsets.length,15)
})

test('Un fotogramma lento può attraversare la scheda e il suo primo nome insieme',()=>{
  const ready=recallFrame(16,5.988,.073,0,3)
  assert.deepEqual(ready,{card:1,from:4,to:8,next:4})
  // A shorter estimate on the timer callback cannot undo the prediction.
  assert.deepEqual(recallFrame(16,5.99,.001,ready.card,ready.next),ready)
  assert.equal(recallFrame(18,.045,.066,0,-1).next,0)
  assert.equal(recallFrame(18,.052,0,0,0).next,0)
})

test('Nomi in ordine anche con tempi di presentazione irregolari a cavallo dei sei secondi',()=>{
  for(const track of [16,17,18]){
    let card=-1,shown=-1
    const names:number[]=[]
    for(let i=0,ms=0;ms<24000;i++,ms+=[94,168,25,142,98,57,84,55][i%8]){
      const lead=[.073,.022,.054,.041][i%4]
      const frame=recallFrame(track,ms/1000,lead,card,shown)
      assert.ok(frame.card>=card)
      if(frame.next>=0&&frame.next!==shown)names.push(frame.next)
      card=frame.card
      shown=frame.next
    }
    assert.deepEqual(names,Array.from({length:15},(_,i)=>i))
  }
})
