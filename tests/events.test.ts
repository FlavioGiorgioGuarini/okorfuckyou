import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan,Sequence,type EventFrame} from '../src/events'
import {resolve,ledger,epilogue,type Verdict} from '../src/story'
import {stitch,expression,gloveMask} from '../src/art/verdict'
import {attackAt} from '../src/art/attack'
import {frame} from '../tools/face-scan'

// Hand-checked against the fourteen dilemmas. No people.json or planner calls
// on the expected side. Bits describe yes/no, not lives lost.
const saveByYes='10010101101001'
const holes=[6,9,4,12,1,7,11,3,10,5,0,8,2,13]
const attack=['bite','eye','fall','plate']
test('16.384 percorsi · polarità indipendenti, decisioni, firme, soglie, raccordi e guanti',()=>{
  let lives=0,lost=0,both=0,stays=0
  const hits=[0,0,0,0],routes=[0,0,0],histogram=[0,0,0,0,0]
  assert.deepEqual(stitch,holes)
  for(let n=0;n<16384;n++){
    const run:Verdict[]=[],expected:string[]=[],actual:string[]=[],keys=new Set<string>()
    let k=0,tears=0,scares=0,paint=0
    for(let i=0;i<14;i++){
      const yes=(n>>i&1)===1,dead=yes!==(saveByYes[i]==='1')
      const v=resolve(i,yes?'yes':'no')
      assert.equal(v.dead,dead)
      run.push(v)
      if(dead){k++;lost++;tears|=1<<holes[i]}else lives++
      const data=ledger(run),reading=expression(data),blood=gloveMask(data.deaths)
      assert.equal(reading.cuts,tears)
      assert.equal(data.saves,i+1-k)
      assert.equal(data.deaths,k)
      assert.ok(k===0?blood===0:k===14?blood===1:blood>0&&blood<1)
      assert.equal(blood>paint,dead);paint=blood
      const threshold=k>0&&k%3===0
      expected.push(i+'/result')
      if(threshold&&dead){
        hits[k/3-1]++
        expected.push(i+'/'+attack[k/3-1])
      }
      if(i===13){
        const route=k===0?0:k<14?1:2
        routes[route]++
        if(threshold){
          if(dead){both++;expected.push('13/calm')}
          else stays++
        }
        expected.push('13/'+['palms','double','reverse'][route],'13/ending','13/replay')
        assert.equal(epilogue(run).win,['Pacifist','Neutral','Genocide'][route])
      }else expected.push(i+'/play')
      const p=plan(run,String(n),false)
      for(const row of p.queue){
        assert.ok(!keys.has(row.key));keys.add(row.key)
        actual.push(i+'/'+(row.event?.kind??row.phase))
        if(row.event&&row.event.kind!=='calm')scares++
        if(row.phase==='result')assert.equal(row.duration,3.5)
        if(row.phase==='ending')assert.equal(row.duration,24)
        if(row.phase==='replay')assert.equal(row.duration,4)
      }
    }
    assert.deepEqual(actual,expected)
    assert.equal(scares,1+Math.floor(k/3))
    histogram[scares-1]++
  }
  assert.deepEqual({lives,lost,hits,routes,both,stays,histogram},{lives:114688,lost:114688,hits:[16278,12911,3473,106],
    routes:[1,16382,1],both:2730,stays:2730,histogram:[106,3367,9438,3367,106]})
  console.log({lives,lost,hits,routes,both,stays,histogram})
})
test('Alma può portare a ogni soglia, o salvarsi senza ripeterla. La storia non muta',()=>{
  for(const k of [3,6,9,12]){
    for(const died of [true,false]){
      const history=frame('result',13,0,1)
      const rows=saveByYes.split('').map((code,i)=>resolve(i,(code==='1')!==(i===13?died:i<k-Number(died))?'yes':'no'))
      const script=plan(rows,'1',false)
      rows.length=0
      assert.equal(script.history.length,14)
      assert.equal(script.win,'Neutral')
      const seq=new Sequence(script)
      assert.equal(seq.now.phase,'result')
      if(died){
        const e=seq.advance()!.event!
        assert.equal(e.kind,attack[k/3-1])
        seq.sample(e.impact-.031)
        assert.equal(seq.consumed.size,0)
        const contact=seq.sample(e.impact+.096)!
        assert.equal(contact.age,e.impact)
        for(let i=0;i<3;i++)seq.sample(e.impact+.096)
        assert.equal(seq.consumed.size,1)
        assert.ok(attackAt({...history,event:contact}).taut>.9)
        const calm=seq.advance()!
        assert.equal(calm.event?.kind,'calm')
        assert.ok(calm.duration>=1.1&&calm.duration<=1.7)
      }
      const last=seq.advance()!.event!
      assert.equal(last.kind,'double')
      assert.equal(last.impact,last.duration)
      const impact=seq.sample(last.impact+.06)!
      assert.equal(seq.advance()!.phase,'ending')
      assert.deepEqual(seq.tail(0),impact)
      assert.equal(seq.consumed.size,died?2:1)
      assert.equal(seq.advance()!.phase,'replay')
    }
  }
})
test('ridotti e normale conservano tutte le chiavi e la durata, senza urti in ridotti',()=>{
  for(let i=0;i<14;i++){
    const rows=Array.from({length:i+1},(_,j)=>resolve(j,saveByYes[j]==='1'?'no':'yes'))
    const program=(soft:boolean)=>plan(rows,'842',soft).queue.map(row=>{
      if(soft&&row.event){
        const e:EventFrame={...row.event,age:row.event.impact+.032}
        const pose=attackAt({...frame('result',i,16383,.8),event:e,reduced:true})
        assert.equal(pose.rattle,0)
        assert.ok(Math.abs(pose.drive)<.2)
      }
      return [row.key,row.duration]
    })
    assert.deepEqual(program(true),program(false))
  }
})
