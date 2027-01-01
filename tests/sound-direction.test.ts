import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.ts'
import { reactionFor } from '../src/reactions.ts'
import { introduction, threshold } from '../src/sound/direction.ts'
import { foley } from '../src/sound/foley.ts'

test('ingresso, replay e 14 introduzioni hanno partiture proprie e memoria verificabile',()=>{
  const unique=new Set<string>()
  for(const replay of [false,true]) {
    const points=threshold(replay)
    for(const [at,name,index] of points)
      assert.ok(at+foley(name,index,24000).length/24000 <= (replay?4:6))
    unique.add(JSON.stringify(points))
  }
  for(let n=1;n<=14;n++){
    const points=introduction(n,14,[3,7,10])
    assert.ok(points.every(([t],i)=>t>0&&t<14&&(!i||t>=points[i-1][0])))
    unique.add(JSON.stringify(points))
  }
  assert.equal(unique.size,16)
  assert.deepEqual(introduction(9,14,[3,7,10]).map(x=>[x[1],x[2]]),[['echo',3],['echo',7],['echo',10]])
  assert.ok(introduction(9,14,[]).every(x=>x[1]==='save'))
  assert.equal(introduction(13,14,[]).length,1)
})

test('salto, pausa e ripresa non ripetono gli eventi dell’introduzione',()=>{
  const events:string[]=[]
  const ctx={currentTime:0,state:'running',suspend:async()=>{},resume:async()=>{}}
  const sound=new Sound()
  Object.assign(sound,{ctx, current:{track:1,start:0},wanted:1,
    oneShot(name:string,id:number){events.push(name+id)}})
  sound.intro(9,14,[0,4,13])
  ctx.currentTime=1.6
  sound.cinematic(1.6,[])
  sound.pause(true)
  sound.cinematic(1.6,[])
  sound.pause(false)
  sound.cinematic(1.6,[])
  assert.deepEqual(events,['echo0'])
  sound.skipCut()
  ctx.currentTime=5.28
  sound.cinematic(5.28,[])
  assert.deepEqual(events,['echo0'])
  sound.intro(13)
  for(let i=0;i<14;i++) sound.effect('stitch',i)
  assert.deepEqual(events,['echo0','stitch13'])
})

test('la reazione grafica continua senza uscita sonora e riparte pulita',()=>{
  const sound=new Sound()
  const reaction=reactionFor(3,true,true,[{index:3,dead:true,answer:'no'}])
  sound.play(5)
  sound.react(reaction)
  assert.equal(sound.resultTime(.63),.63)
  sound.react(reaction)
  sound.pause(true)
  assert.equal(sound.resultTime(1.45),.63)
  sound.pause(false)
  assert.equal(sound.resultTime(1.6),1.6)
  assert.equal(Reflect.get(sound,'lost').size,1)
  sound.play(0)
  assert.equal(Reflect.get(sound,'lost').size,0)
  assert.equal(Reflect.get(sound,'reaction'),undefined)
})
