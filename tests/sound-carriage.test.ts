import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Carriage} from '../src/sound/carriage.ts'
import {prelude,recordings,recordId,scoreImpact} from '../src/sound/impact.ts'
import {railEvents,type RailMotion} from '../src/art/rail.ts'
import {plan} from '../src/events.ts'
import {Sound} from '../src/audio.ts'

test('82 missaggi FLAC a 44,1 kHz, stereo 24 bit, nessuna traccia vuota o duplicata',()=>{
  assert.equal(recordings.length,54)
  const pcm=new Set<string>()
  for(let id=0;id<82;id++){
    const file=readFileSync('public/sound/v3/'+String(id).padStart(2,'0')+'.flac')
    assert.equal(file.subarray(0,4).toString(),'fLaC')
    assert.equal(file[4]&127,0)
    const bits=file.readUInt32BE(18)
    assert.equal(bits>>>12,44100)
    assert.equal(((bits>>>9)&7)+1,2)
    assert.equal(((bits>>>4)&31)+1,24)
    assert.ok(file.readUInt32BE(22)>4410)
    pcm.add(file.subarray(26,42).toString('hex'))
    if(id>=28)assert.equal(recordId(recordings[id-28]),id)
  }
  assert.equal(pcm.size,82)
})

test('apertura, nessun colpo arretrato allo sblocco e nessun attacco automatico',()=>{
  const sound=new Sound()
  const cues:string[]=[]
  const ctx={state:'suspended',currentTime:0}
  Object.assign(sound,{ctx,soundAt(c:{tag:string}){if(ctx.state==='running')cues.push(c.tag)}})
  assert.deepEqual(prelude.filter(c=>c.tag.startsWith('knock')).map(c=>c.at),[1.24,2.45])
  for(let i=0;i<60*56;i++){
    const age=i/60
    ctx.currentTime=age
    sound.omen('entry',age,false)
    if(i===90){
      ctx.state='running'
      sound.entry(false)
    }
  }
  assert.deepEqual(cues.filter(t=>t.startsWith('knock')),['knock:2'])
  assert.equal(cues.filter(t=>t==='hesitation').length,3)
  assert.ok(cues.every(x=>!x.startsWith('impact:')))
})

test('tre colpi e cinque fermi unici, anche sulla scelta 15',()=>{
  for(const deaths of [0,3,6,9,12,14,15])for(const reduced of [true,false]){
    const path=Array.from({length:15},(_,index)=>({index,answer:'no' as const,dead:index>=15-deaths}))
    const events=plan(path,'epilogo',reduced).queue.flatMap(c=>c.event?[c.event]:[])
    const s=new Sound(),ctx={currentTime:2,state:'running',suspend:async()=>{},resume:async()=>{}}
    const cues:{at:number,tag:string}[]=[]
    Object.assign(s,{ctx,transition(){},soundAt(c:{at:number,tag:string}){cues.push(c)}})
    for(const frame of events){
      const before=cues.length
      s.event(frame)
      s.pause(true)
      s.event(frame)
      s.pause(false)
      for(let j=0;j<90;j++)s.event({...frame,age:j/60})
      const row=cues.slice(before)
      assert.deepEqual(row,scoreImpact(frame))
      if(frame.kind==='calm'){assert.equal(row.length,0);continue}
      const hits=row.filter(c=>c.tag.startsWith('impact:'))
      assert.equal(hits.length,1)
      assert.equal(hits[0].at,frame.impact)
      if(frame.final){
        assert.deepEqual(row.filter(c=>c.tag.startsWith('knock:')).map(c=>c.at),
          [frame.impact-1.72,frame.impact-.98])
      }
    }
  }
})

test('stallo grafico prima del doppio, resta un solo impatto sul clock del mix',()=>{
  const path=Array.from({length:15},(_,index)=>({index,answer:'no' as const,dead:index===2}))
  const frame=plan(path,'stallo',false).queue[1].event!
  assert.equal(frame.kind,'double')
  const s=new Sound(),ctx={currentTime:7,state:'running'}
  const cues:string[]=[]
  Object.assign(s,{ctx,transition(){},soundAt(c:{tag:string}){cues.push(c.tag)}})
  s.event(frame)
  for(const time of [1.32,1.35,1.4,frame.impact]){
    ctx.currentTime=7+time
    const age=s.eventTime(frame.kind,time-1.12)
    assert.ok(Math.abs(age-time)<1e-6)
    s.event({...frame,age})
  }
  assert.equal(Reflect.get(s,'seam').omit,false)
  assert.equal(cues.filter(t=>t==='impact:double').length,1)
  ctx.currentTime=7+frame.impact
  assert.ok(s.eventTime(frame.kind,frame.impact-1.12+.25)>frame.impact)
  assert.equal(Reflect.get(s,'seam').omit,true)
})

type Hit={name:string,tag:string,pan:number}
test('avvio sospeso, recupera una sola volta i colpi ancora futuri e la musica al contatto',()=>{
  const end=Array.from({length:15},(_,index)=>({index,answer:'no' as const,dead:false}))
  const frame=plan(end,'sospeso',false).queue[1].event!
  for(const wake of [.20,.56,1.58,2.31]){
    const sound=new Sound(),ctx={currentTime:7,state:'suspended'}
    const cues:string[]=[],starts:number[]=[]
    Object.assign(sound,{ctx,transition(){
      const seam=Reflect.get(sound,'seam')
      if(!seam.omit)starts.push(seam.at)
    },soundAt(c:{tag:string}){cues.push(c.tag)}})
    sound.event(frame)
    assert.deepEqual(cues,[])
    assert.deepEqual(starts,[])
    ctx.state='running'
    for(const age of [wake,wake+.015,wake+.025]){
      ctx.currentTime=7+age-wake
      sound.event({...frame,age:sound.eventTime(frame.kind,age)})
    }
    const expected=scoreImpact(frame).filter(c=>c.at>=wake).map(c=>c.tag)
    assert.deepEqual(cues,expected)
    if(wake>=frame.impact)assert.deepEqual(starts,[])
    else {
      assert.equal(starts.length,1)
      assert.ok(Math.abs(starts[0]-(7+frame.impact-wake))<.00001)
    }
  }
})

function roll(seed:number,steps:number[]){
  const carriage=new Carriage(),played:Hit[]=[]
  const ctx={currentTime:0}
  const tick=(m:RailMotion)=>carriage.update({...m,seed},ctx.currentTime,x=>played.push(x),false)
  let distance=0,total=0
  for(const dt of steps){
    const previous=distance
    ctx.currentTime+=dt
    distance+=dt*6
    const m=railEvents({distance,previous,dt,speed:6})
    total+=m.hits.length
    tick(m)
    tick(m)
  }
  const motion={speed:0,pan:.82,rattle:0,strain:.9,bolt:false,stop:false,hits:[]}
  for(let i=0;i<50;i++){
    ctx.currentTime+=.02
    tick({...motion,bolt:i===4,stop:i===12,phase:'scare'})
  }
  assert.equal(played.filter(x=>x.tag==='rail:bolt').length,1)
  assert.equal(played.filter(x=>x.tag==='rail:stop').length,0)
  assert.equal(played.filter(x=>x.tag==='rail:tension').length,1)
  const joints=played.filter(x=>x.tag.startsWith('rail:joint:'))
  assert.equal(joints.length,total)
  assert.ok(joints.every((v,i)=>!i||v.name!==joints[i-1].name))
  return joints.map(({name,tag,pan})=>({name,tag,pan}))
}

test('ciascun asse suona una volta anche saltando 200 ms, varianti riproducibili dal seed',()=>{
  const normal=Array(480).fill(1/60),coarse=Array(240).fill(1/30)
  const stalled=Array.from({length:20},()=>[.12,.08,.2]).flat()
  const a=roll(.02,normal)
  assert.equal(a.length,48)
  assert.deepEqual(roll(.02,coarse),a)
  assert.deepEqual(roll(.02,stalled),a)
  assert.notDeepEqual(roll(.32,normal),a)
})

test('il fermo è già nel campione del contatto, le ruote invece continuano a girare',()=>{
  const c=new Carriage(),ctx={currentTime:0},hits:Hit[]=[]
  for(let i=0;i<18;i++){
    const m:RailMotion={speed:5,phase:'scare',pan:1,bolt:false,stop:i===5,rattle:i<2?0:1,
      strain:i%2,contactIn:.083-i/60,seed:4,hits:i===5?[{side:1,axle:1,ago:.002,cart:2}]:[]}
    ctx.currentTime=i/60
    c.update(m,ctx.currentTime,x=>hits.push(x),false)
  }
  assert.deepEqual(hits.map(x=>x.tag),['rail:start','rail:joint:2:1'])
})

test('nessun rumore di rotaia in attesa, neppure con carrelli in corsa e perdita di fotogrammi',()=>{
  const sound=new Sound(),ctx={currentTime:0,state:'running'},sounds:Hit[]=[]
  Object.assign(sound,{ctx,effects:{},soundAt(c:Hit){sounds.push(c)}})
  for(const phase of ['entry','calibration','menu','intro','play','result','ending','replay'] as const){
    for(let i=0;i<60*60;i++){
      ctx.currentTime+=i%17===0?.19:1/60
      sound.rail({phase,speed:i%2?7:0,strain:i%2,pan:.85,rattle:1,bolt:i%60===0,stop:i%90===0,
        hits:[{side:1,axle:0,cart:1,ago:.016}]})
    }
  }
  assert.deepEqual(sounds,[])
})

test('in un assalto un solo giunto e un solo strappo anche con molte oscillazioni, poi si riarma',()=>{
  const c=new Carriage(),played:Hit[]=[]
  const capture=(s:Hit)=>played.push(s)
  const m:RailMotion={phase:'play',speed:6,strain:0,pan:1,rattle:1,bolt:false,stop:false,
    hits:Array.from({length:8},(_,i)=>({cart:i>>1,side:i%2?1:-1,axle:i%2,ago:.031}))}
  for(let i=0;i<2;i++){
    c.update(m,i*4,capture,false)
    for(let f=1;f<180;f++)c.update({...m,phase:'scare',strain:f%2},i*4+f/60,capture,false)
  }
  assert.deepEqual(played.map(hit=>hit.tag),['rail:joint:0:0','rail:tension','rail:joint:0:0','rail:tension'])
})
