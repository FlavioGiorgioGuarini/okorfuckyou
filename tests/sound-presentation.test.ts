import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Sound} from '../src/audio.ts'
import {CutClock,recallTime} from '../src/sound/recall.ts'
import {Presentation} from '../src/sound/presentation.ts'

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
function joined(track=17){
  const at=17.42
  const ctx={state:'running',currentTime:at-.016,suspend:async()=>{},resume:async()=>{}}
  const emitted:{name:string,index:number,onset:number}[]=[]
  const sound=new Sound()
  const link={track,at,joined:false,omit:false}
  const shot={sounding:true,booked:true}
  Object.assign(sound,{ctx,shot,seam:link,wanted:track,pending:{track,start:at},
    oneShot(name:string,index:number,onset:number){emitted.push({name,index,onset})}})
  sound.play(track)
  return {sound,at,ctx,emitted,link,shot}
}

test('GPU lenta. Uno stallo da 575 ms non sposta di 375 ms i richiami già in battuta',()=>{
  const bounded=new CutClock()
  bounded.update(0,true,0)
  close(.575-bounded.update(.2,true,.575),.375)
  for(const track of [16,17,18]){
    const {at,sound,ctx,emitted}=joined(track)
    const lost=Array.from({length:15},(_,n)=>n).filter(i=>track===18||track===17&&i%2===0)
    // The nearest visual frame can precede sample zero by a few milliseconds.
    close(sound.cinematic(0,lost),0)
    assert.equal(emitted.length,1)
    close(emitted[0].onset,at+recallTime(track,0))
    let raw=0,age=0
    const steps=[.575,.086,.092,.183,.098,.067,.088,.078,.132,.093,.076,.094]
    for(let i=0;age<24;i++){
      const gap=steps[i%steps.length]
      age=Math.min(24,age+gap)
      raw+=Math.min(.2,gap)
      ctx.currentTime=at+age
      close(sound.cinematic(raw,lost),age)
      close(sound.recallPosition()!,age)
    }
    assert.equal(emitted.length,15)
    for(const [index,cue] of emitted.entries()){
      assert.equal(cue.index,index)
      assert.equal(cue.name,lost.includes(index)?'echo':'save')
      close(cue.onset,at+recallTime(track,index))
    }
    sound.skipCut()
    assert.equal(sound.recallPosition(),undefined)
  }
})

test('Pacifist. Tutti i quattordici campioni pronti sono prenotati prima del primo disegno lento',()=>{
  const {sound,ctx,at,emitted}=joined(16)
  Object.assign(sound,{recorded:new Map(Array.from({length:14},(_,i)=>['object'+i,{}]))})
  sound.cinematic(0,[])
  assert.equal(emitted.length,15)
  ctx.currentTime=at+2.6
  close(sound.cinematic(.2,[]),2.6)
  assert.equal(emitted.length,15)
  for(const [index,cue] of emitted.entries())close(cue.onset,at+recallTime(16,index))
  Reflect.get(sound,'cancelRecall').call(sound)
  assert.equal(Reflect.get(sound,'cut').nextCue,2)
})

test('Pausa esplicita, sospensione esterna, salto e clock assente non riattivano vecchi nomi',()=>{
  const {at,ctx,sound,emitted}=joined()
  sound.cinematic(0,[0])
  ctx.currentTime=at+.73
  sound.cinematic(.2,[0])
  assert.equal(emitted.length,2)
  sound.pause(true)
  assert.equal(sound.recallPosition(),undefined)
  close(sound.cinematic(.2,[0]),.73)
  sound.pause(false)
  ctx.currentTime+=.02
  close(sound.cinematic(.22,[0]),.75)
  assert.equal(emitted.length,2)
  // OS interruption cancels the future source, never the one already heard.
  ctx.state='interrupted'
  Reflect.get(sound,'cancelRecall').call(sound)
  Reflect.get(sound,'abandonBooking').call(sound)
  close(sound.cinematic(.31,[0]),.84)
  assert.equal(Reflect.get(sound,'cut').nextCue,1)
  assert.equal(sound.recallPosition(),undefined)
  ctx.state='running'
  ctx.currentTime=at+7.82
  close(sound.cinematic(.42,[0]),.95)
  assert.equal(sound.recallPosition(),undefined)
  sound.skipCut()
  assert.equal(Reflect.get(sound,'cut').nextCue,15)
  const silent=joined()
  silent.link.omit=true
  close(silent.sound.cinematic(.2,[]),.2)
  assert.equal(silent.sound.recallPosition(),undefined)
})

test('La priorità di acquisizione interviene solo con pressione, si esaurisce e non modifica il tempo audio',()=>{
  const view=new Presentation()
  for(let i=1;i<=35;i++)view.measure(i*33.333,i*33.333+4)
  assert.ok(view.lead>.015&&view.lead<.022)
  view.sample(1200,1212,true)
  assert.equal(view.yieldToCamera(1213),false)
  view.measure(1220,1360)
  assert.ok(view.yieldToCamera(1362),'Una risposta tardiva non può impedire il primo campione fresco')
  view.sample(1320,1365,true)
  assert.ok(view.yieldToCamera(1367))
  for(let at=1400;at<1980;at+=40){
    view.sample(at,at+13,true)
    assert.ok(view.yieldToCamera(at+14))
  }
  assert.equal(view.yieldToCamera(2003),false)
  view.release()
  assert.equal(view.yieldToCamera(2004),false)
  for(let i=1;i<32;i++)view.measure(2010+i*151,2010+i*151+136)
  assert.ok(view.lead<=.073)
  view.reset()
  assert.equal(view.lead,0)
  assert.equal(view.yieldToCamera(7000),false)
})

test('un campione scaduto non riattiva il lavoro 3D nel mezzo della finestra di ripresa',()=>{
  const view=new Presentation()
  view.measure(100,260)
  view.sample(250,280,true)
  view.sample(470,470,false)
  assert.ok(view.yieldToCamera(476))
  assert.ok(view.yieldToCamera(810))
  assert.ok(!view.yieldToCamera(1071))
  view.sample(1300,1310,true)
  view.release()
  assert.ok(!view.yieldToCamera(1350))
})

test('Richiami · lascia libero il thread solo davanti a un nome vicino su GPU lenta',()=>{
  const view=new Presentation()
  for(let i=1;i<=60;i++)view.measure(i*33.333,i*33.333+7)
  assert.ok(!view.yieldToCaption(2010,10,.016))
  for(let i=1;i<20;i++)view.measure(2010+i*110,2083+i*110)
  const lead=view.lead
  assert.ok(!view.yieldToCaption(4200,10,.16))
  assert.ok(!view.yieldToCaption(4201,-1,.052))
  assert.ok(view.yieldToCaption(4202,10,.091))
  assert.ok(view.yieldToCaption(4250,10,.043))
  assert.ok(!view.yieldToCaption(4294,10,-.001))
  assert.ok(!view.yieldToCaption(4320,10,.023),'Un clock fermo deve liberare il disegno')
  assert.equal(view.lead,lead)
  assert.ok(view.yieldToCaption(5900,11,.091))
  view.reset()
  assert.ok(!view.yieldToCaption(5901,11,.016))
})

test('Pacifist · coda grafica prima del contatto, mai sul contatto o su una GPU a 30 Hz',()=>{
  const view=new Presentation()
  for(let i=1;i<=35;i++)view.measure(i*33.33,i*33.33+9)
  assert.ok(!view.yieldToImpact(1200,.023))
  for(let i=1;i<=10;i++)view.measure(1200+i*151,1200+i*151+58)
  view.measure(2987,3032)
  assert.ok(!view.yieldToImpact(3050,.25))
  assert.ok(view.yieldToImpact(3050,.19))
  assert.ok(view.yieldToImpact(3180,.06))
  assert.ok(!view.yieldToImpact(3240,0))
  assert.ok(!view.yieldToImpact(3261,.03))
  assert.ok(!view.yieldToImpact(3280,-.02))
  view.release()
  assert.ok(view.yieldToImpact(3400,.075))
  view.reset()
  assert.ok(!view.yieldToImpact(3500,.075))
})

test('Contatto finale · il disegno ordinario, il cambio di scena e la pausa cancellano ogni risveglio',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const view=new Presentation()
  let wakes=0
  const draw=()=>{wakes++}
  for(let i=1;i<=35;i++)view.measure(i*33.33,i*33.33+9)
  assert.ok(!view.yieldToImpact(1200,.023,draw))
  t.mock.timers.tick(100)
  assert.equal(wakes,0)
  for(let i=1;i<=16;i++)view.measure(1200+i*131,1200+i*131+42)
  for(const stop of ['release','reset'] as const){
    assert.ok(view.yieldToImpact(3400,.1,draw))
    view[stop]()
    t.mock.timers.tick(300)
    assert.equal(wakes,0)
  }
})

test('Contatto finale · se il clock audio si ferma non si accumulano timer o disegni sospesi',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const view=new Presentation()
  for(let i=1;i<=12;i++)view.measure(i*120,i*120+62)
  let wakes=0
  const draw=()=>{wakes++}
  for(let i=0;i<80;i++){
    const now=1500+4*i
    const held=view.yieldToImpact(now,.008,draw)
    if(i===0)assert.ok(held)
    if(i>52)assert.ok(!held)
    t.mock.timers.tick(4)
  }
  assert.ok(wakes>0&&wakes<=4)
  const snapshot=wakes
  t.mock.timers.tick(1000)
  assert.equal(wakes,snapshot)
})

test('Mani a 10 Hz e disegno fluido. La conferma non congela il 3D per 790 ms',()=>{
  const view=new Presentation()
  for(let i=1;i<=180;i++){
    const now=i*1000/60
    view.measure(now,now+4)
    if(i%6===0)view.sample(now-98,now,true)
    assert.equal(view.yieldToCamera(now+5),false)
  }
})
