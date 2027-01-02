import test from 'node:test'
import assert from 'node:assert/strict'
import {Director,CutSkip,legacyKey,memoryKey,reels} from '../src/director.ts'
import {resolve,people,memoryOf,catalogue} from '../src/story.ts'
import {draw,legacyIds,ordinal} from '../src/campaign.ts'
import {move} from '../src/art/prologue.ts'
import type {WorldState} from '../src/world.ts'
import type {Hand} from '../src/gesture.ts'

function store(){
  const data=new Map<string,string>()
  return {getItem:(key=memoryKey)=>data.get(key)??null,setItem:(key:string,s:string)=>{data.set(key,s)},removeItem:(key:string)=>{data.delete(key)}}
}
const history=(mask:number)=>people.map((p,i)=>resolve(i,p.yesSaves!==!!(mask&1<<i)?'yes':'no'))
function complete(d:Director,mask:number){
  const run=history(mask)
  for(const v of run.slice(d.history.length))assert.ok(d.record(v))
  assert.ok(d.finish(run))
}

test('Ripresa con stesso seme, stesso cast e risposte definitive. Una sola scrittura per corsa completa',()=>{
  const storage=store()
  const first=new Director(storage,42)
  assert.equal(first.begin().number,'1')
  assert.equal(first.begin().seen,false)
  first.watched()
  assert.equal(first.count,'0')
  const original=people.slice()
  const run=history(37)
  assert.equal(first.record({...run[0],personId:'V004'}),false)
  assert.equal(first.record({...run[0],answer:'open' as 'yes'}),false)
  assert.equal(first.record({...run[0],wardId:7}),false)
  assert.equal(first.record({...run[0],sutureId:0}),false)
  assert.equal(first.record(run[1]),false)
  for(const v of run.slice(0,8))assert.ok(first.record(v,'right'))
  assert.equal(first.record(run[7]),false)
  const d=new Director(storage,87)
  assert.equal(d.count,'0')
  assert.equal(d.begin().seen,true)
  assert.deepEqual(people,original)
  assert.deepEqual(d.history,run.slice(0,8))
  assert.throws(()=>d.finish(run.slice(1)))
  assert.throws(()=>d.finish(run.slice().reverse()))
  complete(d,37)
  assert.equal(d.finish(run),false)
  assert.equal(first.finish(run),false)
  assert.equal(d.begin().lastSide,'right')
  assert.equal(d.take.lastWin,'Neutral')
  assert.equal(d.count,'1')
  assert.equal(d.reset(),true)
  assert.equal(storage.getItem(),null)
  assert.equal(d.begin().seen,false)
  assert.equal(d.history.length,0)
})
test('Cento identità in otto partite, quindici regie e un secolo di ritorni dopo il primo',()=>{
  for(const seed of [0,42,4294967295]){
    const storage=store()
    let prev=-1
    const sums=catalogue.map(()=>0),seen=catalogue.map(()=>0),casts=new Set<string>()
    const variants=new Set<number>()
    for(let i=0;i<104;i++){
      const d=new Director(storage,seed), take=d.begin()
      assert.equal(take.number,String(i+1))
      if(i<15){assert.equal(take.id,i);assert.equal(take.variation,0)}
      else{assert.ok(take.seen);assert.notEqual(take.id,prev);variants.add(take.variation)}
      prev=take.id
      d.watched()
      const key=people.map(p=>p.id).join(',')
      assert.ok(!casts.has(key));casts.add(key)
      const mask=[0,32767,17,99][i%4]
      for(const p of people){
        const index=ordinal(p.id)
        assert.equal(memoryOf(p.id).deaths,sums[index])
        assert.equal(memoryOf(p.id).saves,seen[index]-sums[index])
        seen[index]++
        if(mask&1<<p.slot)sums[index]++
      }
      complete(d,mask)
      if(i===7)assert.ok(seen.every(Boolean))
      assert.equal(d.count,String(i+1))
    }
    assert.equal(variants.size,89)
    const state=JSON.parse(storage.getItem()!)
    assert.equal(state.runs,'104')
    assert.equal(state.recent.length,32)
    assert.equal(state.streak,'2')
    assert.equal(state.lost,99)
    assert.deepEqual(state.ends,['26','52','26'])
    assert.deepEqual(state.deaths,sums.map(String))
    assert.deepEqual(state.saves,sums.map((x,i)=>String(seen[i]-x)))
    assert.equal(state.transitions.map(Number).reduce((a:number,b:number)=>a+b),103)
    assert.ok(storage.getItem()!.length<3000)
  }
})
test('La prima formazione volontaria resta libera di ribaltare ogni attesa',()=>{
  const d=new Director(store(),22)
  for(const [i,mask] of [0,0,32767,32767,0].entries()){
    d.begin()
    const before=memoryOf('V100')
    assert.equal(before.last,[null,false,false,true,true][i])
    assert.equal(before.streak,[0,1,2,1,2][i])
    complete(d,mask)
    assert.deepEqual(memoryOf('V100'),before)
  }
  d.begin()
  assert.deepEqual(memoryOf('V100'),{last:false,saves:3,deaths:2,streak:1})
})
test('Estrazione locale deterministica, nessuna ripetizione al cambio di sacchetto',()=>{
  const slots=new Set<number>()
  for(const seed of [0,1,2,4294967295]){
    const wardrobes=Array.from({length:15},()=>[] as string[])
    for(let i=0;i<100;i++){
      const ids=draw(seed,BigInt(i))
      assert.equal(new Set(ids).size,15)
      assert.deepEqual(ids,draw(seed,BigInt(i)))
      assert.equal(ids[14],'V100')
      const tunnel=ids.findIndex(id=>ordinal(id)>=91)
      assert.ok(tunnel>=3&&tunnel<=11);slots.add(tunnel)
      for(const id of ids){
        const n=ordinal(id)
        if(n===99)continue
        const ward=n>=91?14:Math.floor(n/7)
        const list=wardrobes[ward],size=ward===14?8:7
        assert.notEqual(list.at(-1),id)
        list.push(id)
        if(list.length%size===0)assert.equal(new Set(list.slice(-size)).size,size)
      }
    }
  }
  assert.equal(slots.size,9)
})
test('Schede parallele e azzeramenti espliciti non possono sovrascrivere una scelta',()=>{
  const storage=store(),a=new Director(storage),b=new Director(storage)
  a.begin();b.begin()
  const run=history(0)
  assert.ok(a.record(run[0]))
  assert.equal(b.record(history(1)[0]),false)
  b.begin()
  assert.deepEqual(b.history,[run[0]])
  assert.ok(b.record(run[1]))
  assert.equal(a.record(history(2)[1]),false)
  b.reset()
  assert.equal(a.record(run[1]),false)
  assert.equal(storage.getItem(),null)
})
test('Un doppio incontro mobile invalida il ripristino senza sovrascrivere l’originale',()=>{
  const storage=store()
  new Director(storage).begin()
  const b=JSON.parse(storage.getItem()!)
  b.draft.ids[14]='V093'
  const source=JSON.stringify(b)
  storage.setItem(memoryKey,source)
  const d=new Director(storage)
  d.begin()
  assert.equal(d.persistent,false)
  assert.equal(d.hasMemory,true)
  assert.equal(people[14].id,'V100')
  complete(d,0)
  assert.equal(storage.getItem(),source)
  assert.ok(d.reset())
  assert.equal(storage.getItem(),null)
})
test('Migrazione dei quattordici nomi v1 con copia originale e dati individuali parziali',()=>{
  const storage=store()
  const original=JSON.stringify({
    version:1,runs:'2',lastShot:1,lost:1,seen:3,
    deaths:Array.from({length:14},(_,i)=>i===0?'1':'0'),
    saves:Array.from({length:14},(_,i)=>i===0?'1':'2'),
    ends:['1','1','0'],transitions:['0','1','0','0','0','0','0','0','0'],recent:'PN',streak:'1'
  })
  storage.setItem(legacyKey,original)
  const d=new Director(storage,19)
  assert.equal(d.begin().number,'3')
  assert.equal(d.take.previousSize,14)
  assert.equal(d.take.previousMask,1)
  assert.deepEqual(memoryOf('V001'),{saves:1,deaths:1,streak:1,last:true})
  assert.deepEqual(memoryOf('V100'),{saves:2,deaths:0,streak:2,last:false})
  assert.deepEqual(memoryOf('V092'),{saves:0,deaths:0,streak:0,last:null})
  assert.ok(people.slice(0,14).every(p=>!legacyIds.includes(p.id)))
  const offered=new Set<string>()
  for(let i=0;i<8;i++){
    d.begin()
    for(const p of people)offered.add(p.id)
    complete(d,i)
  }
  assert.equal(offered.size,100)
  assert.equal(storage.getItem(legacyKey),original)
  const again=new Director(storage)
  assert.equal(again.count,'10')
  again.reset()
  assert.equal(storage.getItem(),null)
  assert.equal(storage.getItem(legacyKey),null)
})
test('Dati corrotti, memoria non disponibile o quota piena · la campagna può proseguire',()=>{
  for(const s of ['{','null','"undefined"','{"runs":"99","lost":99999}','{"version":99}']){
    const d=new Director({getItem:()=>s,setItem(){throw Error()},removeItem(){throw Error()}})
    assert.equal(d.begin().id,0)
    d.watched()
    assert.equal(d.persistent,false)
    complete(d,32767)
    assert.equal(d.begin().lastWin,'Genocide')
    assert.equal(d.reset(),false)
  }
})
test('Ingresso, replay e 15 introduzioni · archi di camera distinti e continui con l’azione',()=>{
  const schedules=new Set()
  assert.equal(reels.length,15)
  for(const phase of ['entry','replay','intro']){
    const duration=phase==='entry'?6:phase==='intro'?14:4
    for(let id=0;id<(phase==='intro'?15:1);id++){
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
  assert.equal(schedules.size,17)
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
