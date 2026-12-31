import test from 'node:test'
import assert from 'node:assert/strict'
import {callback,epilogue,ledger,people,resolve,type Verdict} from '../src/story.ts'
test('16.384 percorsi · nomi, conseguenze, cicatrici, guanti e tre vittorie',()=>{
  const counts={Pacifist:0,Neutral:0,Genocide:0}
  const keys=['Lea','Dario','Nora','Ivo','Ada','Rami','Elia','Mina','Vera','Teo','Lia','Bruno','Siro','Alma']
  assert.deepEqual(people.map(p=>p.name),keys)
  for(let mask=0;mask<16384;mask++){
    const run:Verdict[]=[],lost:number[]=[]
    let cruelty=0
    for(let i=0;i<14;i++){
      assert.ok(callback(run).length>5)
      const answer=mask&(1<<i)?'yes':'no'
      const v=resolve(i,answer)
      const dead=(answer==='yes')!==[0,3,5,7,8,10,13].includes(i)
      assert.equal(v.dead,dead)
      if(dead){lost.push(i);cruelty+=people[i].cruelty}
      run.push(v)
      const l=ledger(run)
      assert.equal(l.cruelty,cruelty)
      assert.equal(l.deaths,lost.length)
      assert.equal(l.saves+l.deaths,i+1)
      assert.equal(l.blood,lost.length/14)
      if(i<13)assert.equal(l.win,null)
    }
    const l=ledger(run),end=epilogue(run)
    assert.deepEqual(l.torn,lost)
    assert.equal(end.memories.length,14)
    assert.equal(end.win,lost.length===0?'Pacifist':lost.length===14?'Genocide':'Neutral')
    counts[end.win]++
  }
  assert.deepEqual(counts,{Pacifist:1,Neutral:16382,Genocide:1})
})
