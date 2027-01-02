import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan,Sequence,type EventFrame} from '../src/events'
import {resolve,ledger,epilogue,type Verdict} from '../src/story'
import {stitch,expression,gloveMask} from '../src/art/verdict'
import {attackAt,reflectionAt,reflects} from '../src/art/attack'
import {shot} from '../src/art/cinema'
import {people} from '../src/story'
import {frame} from '../tools/face-scan'

// Hand-checked against the fifteen dilemmas. No people.json or planner calls
// on the expected side. Bits describe yes/no, not lives lost.
const saveByYes='100101001101001'
const holes=[6,10,4,13,1,8,12,3,11,5,0,9,2,14,7]
const attack=['bite','eye','fall','plate','empty']
test('32.768 percorsi · polarità indipendenti, decisioni, firme, soglie, raccordi e guanti',()=>{
  let lives=0,lost=0,both=0,stays=0
  const hits=[0,0,0,0,0],routes=[0,0,0],histogram=[0,0,0,0,0,0]
  assert.deepEqual(stitch,holes)
  for(let n=0;n<32768;n++){
    const run:Verdict[]=[],expected:string[]=[],actual:string[]=[],keys=new Set<string>()
    let k=0,tears=0,scares=0,paint=0
    for(let i=0;i<15;i++){
      const yes=(n>>i&1)===1,dead=yes!==(saveByYes[i]==='1')
      const v=resolve(i,yes?'yes':'no')
      assert.equal(v.dead,dead)
      run.push(v)
      if(dead){k++;lost++;tears|=1<<holes[i]}else lives++
      const data=ledger(run),reading=expression(data),blood=gloveMask(data.deaths)
      assert.equal(reading.cuts,tears)
      assert.equal(data.saves,i+1-k)
      assert.equal(data.deaths,k)
      assert.ok(k===0?blood===0:k===15?blood===1:blood>0&&blood<1)
      assert.equal(blood>paint,dead);paint=blood
      const threshold=k>0&&k%3===0
      expected.push(i+'/result')
      if(threshold&&dead){
        hits[k/3-1]++
        expected.push(i+'/'+attack[k/3-1])
      }
      if(i===14){
        const route=k===0?0:k<15?1:2
        routes[route]++
        if(threshold){
          if(dead){both++;expected.push('14/calm')}
          else stays++
        }
        expected.push('14/'+['palms','double','reverse'][route],'14/ending','14/replay')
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
  assert.deepEqual({lives,lost,hits,routes,both,stays,histogram},{lives:245760,lost:245760,hits:[32647,27824,9949,576,1],
    routes:[1,32766,1],both:5461,stays:5460,histogram:[121,4823,17875,9373,575,1]})
  assert.equal(histogram.reduce((a,n,i)=>a+n*(i+1),0),103765)
})
test('Alma può portare a ogni soglia, o salvarsi senza ripeterla. La storia non muta',()=>{
  for(const k of [3,6,9,12,15]){
    for(const died of [true,false]){
      if(!died&&k===15)continue
      const history=frame('result',14,0,1)
      const rows=saveByYes.split('').map((code,i)=>resolve(i,(code==='1')!==(i===14?died:i<k-Number(died))?'yes':'no'))
      const script=plan(rows,'1',false)
      rows.length=0
      assert.equal(script.history.length,15)
      assert.equal(script.win,k===15?'Genocide':'Neutral')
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
      assert.equal(last.kind,k===15?'reverse':'double')
      assert.equal(last.almaAlive,!died)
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
  for(let i=0;i<15;i++){
    const rows=Array.from({length:i+1},(_,j)=>resolve(j,saveByYes[j]==='1'?'no':'yes'))
    const program=(soft:boolean)=>plan(rows,'842',soft).queue.map(row=>{
      if(soft&&row.event){
        const e:EventFrame={...row.event,age:row.event.impact+.032}
        const pose=attackAt({...frame('result',i,32767,.8),event:e,reduced:true})
        assert.equal(pose.rattle,0)
        assert.ok(Math.abs(pose.drive)<.2)
      }
      return [row.key,row.duration]
    })
    assert.deepEqual(program(true),program(false))
  }
})

test('7A e 7B reinseriscono Matilde senza spostare Alma né restituire la vita alle vittime',()=>{
  const casts=[
    [5403,'Nora Rami Elia Matilde Mina Teo Bruno Alma','Siro'],
    [10980,'Lea Dario Ivo Ada Matilde Vera Lia Siro','Alma'],
  ] as const
  for(const [old,names,last] of casts)for(const letterLost of [false,true]){
    const torn=(old&127)|((old&~127)<<1)|(letterLost?128:0)
    const run=people.map((p,i)=>resolve(i,p.yesSaves!==!!(torn&(1<<i))?'yes':'no'))
    assert.deepEqual(run.filter(v=>!v.dead).map(v=>people[v.index].name),names.split(' ').filter(name=>name!=='Matilde'||!letterLost))
    assert.equal(people[run.filter(v=>v.dead).at(-1)!.index].name,last)
    const {queue,deaths}=plan(run,'ritorno',false)
    const finish=queue.find(c=>c.event?.final)!.event!
    assert.equal(deaths,letterLost?8:7)
    assert.equal(finish.almaAlive,last==='Siro')
    const s={...frame('ending',14,torn,7.65),...ledger(run)}
    const cut=shot(s)!
    assert.equal(cut.almaAlive,last==='Siro')
    assert.equal(cut.siroMask,last==='Siro')
  }
})

test('Il posto vuoto si volta in profondità e lascia il tempo alla condensa prima del morso finale',()=>{
  const victims=people.map((p,i)=>resolve(i,p.yesSaves?'no':'yes'))
  const queue=plan(victims,'15',false).queue
  const e=queue[1].event!
  assert.equal(e.kind,'empty')
  assert.equal(queue[2].event?.kind,'calm')
  assert.equal(queue[3].event?.kind,'reverse')
  assert.ok(reflects({event:e},undefined))
  assert.ok(!reflects({event:queue[2].event},undefined))
  for(const reduced of [true,false]){
    const pose=(age:number)=>reflectionAt({...e,reduced,age})
    const behind=pose(e.impact-1.06),front=pose(e.impact)
    assert.equal(Math.abs(behind.yaw),Math.PI)
    assert.ok(Math.abs(front.yaw)<.01)
    assert.ok(front.z>behind.z)
    assert.ok(pose(e.duration).y< -5)
    for(let i=0;i<180;i++){
      const p=pose(i*e.duration/180)
      assert.ok(p.z+p.radius<-.75)
      assert.ok(Math.abs(p.yaw-pose((i+1)*e.duration/180).yaw)<.4)
    }
  }
})
