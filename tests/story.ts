import test from 'node:test'
import assert from 'node:assert/strict'
import {callback,catalogue,epilogue,ledger,people,resolve,STITCHES,type Verdict} from '../src/story.ts'
import {activate,draw} from '../src/campaign.ts'
import {plan} from '../src/events.ts'

test('Cento storie distinte, 200 conseguenze, due risposte libere in ogni reparto',()=>{
  const results=new Set<string>(),seen=new Set<string>()
  for(let n=0n;n<8n;n++){
    activate(draw(911,n))
    for(const p of people){
      const yes=resolve(p.slot,'yes'),no=resolve(p.slot,'no')
      assert.equal(yes.dead,!p.yesSaves)
      assert.notEqual(yes.dead,no.dead)
      assert.equal(p.pair,[3,6,9,12,13].includes(p.wardId))
      assert.ok(p.surname&&p.role&&p.lead&&p.ask.endsWith('?')&&p.motif)
      for(const row of [yes,no]){
        assert.equal(row.personId,p.id)
        assert.equal(row.wardId,p.wardId)
        assert.equal(row.sutureId,STITCHES[p.slot])
        results.add(row.dead?p.dead:p.alive)
      }
      seen.add(p.id)
    }
  }
  assert.equal(results.size,200)
  assert.equal(seen.size,100)
  assert.equal(catalogue.length,100)
  assert.equal(new Set(catalogue.map(p=>p.ask)).size,100)
  for(const i of [-1,.5,15,NaN])assert.throws(()=>resolve(i,'no'))
  assert.throws(()=>resolve(7,'open' as 'yes'))
})

// These answer polarities are copied from the written cards, independently
// of the roster and event planner. Each formation has its own full tally.
const casts=[
  ['Lea Dario Nora Ivo Ada Rami Elia Matilde Mina Vera Teo Lia Bruno Siro Alma','100101001101001'],
  ['Irene Ernesto Paolo Arturo Amina Caterina Nino Cecilia Basilio Fatima Anita Dora Corrado Enrico Alma','010011010111111']
] as const
for(const [n,[names,life]] of casts.entries()){
  test('32.768 percorsi · cast '+(n+1)+' · conseguenze, cicatrici, guanti e vittorie',()=>{
    activate(draw(42,BigInt(n)))
    const counts={Pacifist:0,Neutral:0,Genocide:0}
    assert.deepEqual(people.map(p=>p.name),names.split(' '))
    let decisions=0,scares=0,combined=0
    for(let mask=0;mask<32768;mask++){
      const run:Verdict[]=[],lost:number[]=[]
      let cruelty=0
      for(let i=0;i<15;i++){
        assert.ok(callback(run).length>5)
        const answer=mask&(1<<i)?'yes':'no'
        const v=resolve(i,answer)
        const dead=(answer==='yes')!==(life[i]==='1')
        assert.equal(v.dead,dead)
        if(dead){lost.push(i);cruelty+=people[i].cruelty}
        run.push(v)
        const l=ledger(run)
        assert.equal(l.cruelty,cruelty)
        assert.equal(l.deaths,lost.length)
        assert.equal(l.saves+l.deaths,i+1)
        assert.equal(l.blood,lost.length/15)
        if(i<14)assert.equal(l.win,null)
        decisions++
        const ordered=['result']
        const threshold=dead&&lost.length%3===0
        if(threshold)ordered.push(['bite','eye','fall','plate','empty'][lost.length/3-1])
        if(i===14){
          if(threshold){ordered.push('calm');combined++}
          ordered.push(lost.length===0?'palms':lost.length===15?'reverse':'double','ending','replay')
        }else ordered.push('play')
        const {queue}=plan(run,'1',false)
        assert.equal(queue.length,ordered.length)
        for(let j=0;j<queue.length;j++){
          const cue=queue[j]
          assert.equal(cue.event?.kind??cue.phase,ordered[j])
          if(cue.phase==='scare'&&cue.event?.kind!=='calm')scares++
        }
      }
      const l=ledger(run),end=epilogue(run)
      assert.deepEqual(l.torn,lost)
      assert.equal(end.memories.length,15)
      assert.equal(end.win,lost.length===0?'Pacifist':lost.length===15?'Genocide':'Neutral')
      counts[end.win]++
    }
    assert.deepEqual(counts,{Pacifist:1,Neutral:32766,Genocide:1})
    assert.deepEqual({decisions,scares,combined},{decisions:491520,scares:103765,combined:5461})
  })
}
