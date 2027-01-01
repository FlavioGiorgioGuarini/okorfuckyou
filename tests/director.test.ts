import test from 'node:test'
import assert from 'node:assert/strict'
import {Director,CutSkip,memoryKey,reels} from '../src/director.ts'
import {resolve,people} from '../src/story.ts'
import {move} from '../src/art/prologue.ts'
import type {WorldState} from '../src/world.ts'
import type {Hand} from '../src/gesture.ts'

function store(){
  let data:string|null=null
  return {getItem:()=>data,setItem:(key:string,s:string)=>{assert.equal(key,memoryKey);data=s},removeItem:()=>{data=null}}
}
const history=(mask:number)=>people.map((p,i)=>resolve(i,p.yesSaves!==!!(mask&1<<i)?'yes':'no'))
test('Memoria narrativa · una sola scrittura di campagna, anche dopo ricarica o ripresa',()=>{
  const storage=store()
  const first=new Director(storage)
  assert.equal(first.begin().number,'1')
  assert.equal(first.begin().seen,false)
  assert.equal(storage.getItem(),null)
  first.watched()
  assert.equal(first.count,'0')
  const d=new Director(storage)
  assert.equal(d.count,'0')
  assert.equal(d.begin().seen,true)
  assert.throws(()=>d.finish(history(0).slice(1)))
  assert.throws(()=>d.finish(history(0).reverse()))
  assert.ok(d.finish(history(0)))
  assert.equal(d.finish(history(16383)),false)
  assert.equal(first.finish(history(16383)),false)
  const another=new Director(storage)
  assert.equal(another.begin().lastWin,'Pacifist')
  assert.equal(another.count,'1')
  assert.equal(another.reset(),true)
  assert.equal(storage.getItem(),null)
  assert.equal(another.begin().seen,false)
})
test('14 regie, ultimo finale, conteggio per persona, successioni e 1.010 variazioni senza limite a 14',()=>{
  const storage=store()
  const variants=new Set<number>()
  const sums=people.map(()=>0)
  let prev=-1
  for(let i=0;i<1024;i++){
    const d=new Director(storage), take=d.begin()
    assert.equal(take.number,String(i+1))
    if(i<14){assert.equal(take.id,i);assert.equal(take.variation,0)}
    else{assert.ok(take.seen);assert.notEqual(take.id,prev);variants.add(take.variation)}
    prev=take.id
    d.watched()
    const result=history([0,16383,17,99][i%4])
    for(const v of result)if(v.dead)sums[v.index]++
    d.finish(result)
    assert.equal(d.count,String(i+1))
  }
  assert.ok(variants.size>1000)
  const state=JSON.parse(storage.getItem()!)
  assert.equal(state.runs,'1024')
  assert.equal(state.recent.length,32)
  assert.equal(state.streak,'2')
  assert.equal(state.lost,99)
  assert.deepEqual(state.ends,['256','512','256'])
  assert.deepEqual(state.deaths,sums.map(String))
  assert.deepEqual(state.saves,sums.map(x=>String(1024-x)))
  assert.equal(state.transitions.map(Number).reduce((a:number,b:number)=>a+b),1023)
  assert.ok(storage.getItem()!.length<1024)
})
test('Dati corrotti, memoria non disponibile o quota piena · la campagna può proseguire',()=>{
  for(const s of ['{','null','"undefined"','{"runs":"99","lost":99999}','{"version":99}']){
    const d=new Director({getItem:()=>s,setItem(){throw Error()},removeItem(){throw Error()}})
    assert.equal(d.begin().id,0)
    d.watched()
    assert.equal(d.persistent,false)
    d.finish(history(16383))
    assert.equal(d.begin().lastWin,'Genocide')
    assert.equal(d.reset(),false)
  }
})
test('Ingresso, replay e 14 introduzioni · archi di camera distinti e continui con l’azione',()=>{
  const schedules=new Set()
  assert.equal(reels.length,14)
  for(const phase of ['entry','replay','intro']){
    const duration=phase==='entry'?6:phase==='intro'?14:4
    for(let id=0;id<(phase==='intro'?14:1);id++){
      const path:number[][]=[]
      for(let f=0;f<=duration*60;f++){
        const s={phase,shotAge:f/60,introId:id,reduced:false} as WorldState
        const camera=Object.values(move(s))
        assert.ok(camera.every(Number.isFinite))
        if(f)assert.ok(camera.every((v,i)=>Math.abs(v-path[f-1][i])<.135))
        if(f===duration*60)assert.ok(camera.every(v=>Math.abs(v)<.00001))
        path.push(camera)
      }
      schedules.add(JSON.stringify(path))
    }
  }
  assert.equal(schedules.size,16)
})
test('Skip separato dal voto · due palmi, due medi alti, interruzione e fotogrammi non validi',()=>{
  const skip=new CutSkip()
  const hands=(gesture:Hand['gesture'],y=.4):Hand[]=>['left','right'].map(side=>({
    side:side as Hand['side'],gesture,points:Array.from({length:21},()=>({x:.3,y,z:0}))}))
  let now=0
  const send=(g:Hand[],frames:number)=>Array.from({length:frames},()=>skip.feed(g,now+=40))
  assert.equal(Math.max(...send(hands('no'),45)),0)
  send(hands('open'),11)
  assert.equal(Math.max(...send(hands('no',.6),45)),0)
  send(hands('no'),20)
  assert.equal(skip.feed([],now+=40),0)
  assert.equal(Math.max(...send(hands('no'),45)),0)
  send(hands('open'),11)
  const invalid=hands('no')
  invalid[0].points.pop()
  assert.equal(skip.feed(invalid,now+=40),0)
  send(hands('open'),11)
  assert.equal(send(hands('no'),36).at(-1),1)
})
