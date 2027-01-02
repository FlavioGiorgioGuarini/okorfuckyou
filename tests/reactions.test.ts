import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { people,resolve,type Verdict } from '../src/story.ts'
import { performances,reactionFor,reactionPose } from '../src/reactions.ts'
import { rescueVoice } from '../src/sound/rescue.ts'

test('32.768 percorsi · 491.520 transizioni derivate dal verdetto',()=>{
  let count=0
  const states=new Set<number>()
  for(let mask=0;mask<32768;mask++) {
    const history:Verdict[]=[]
    let deaths=0,cruelty=0,streak=0
    for(const [index,p] of people.entries()) {
      const current=resolve(index,mask & (1<<index) ? 'yes':'no')
      streak=history.at(-1)?.dead===current.dead ? streak+1 : 1
      history.push(current)
      if(current.dead){deaths++;cruelty+=p.cruelty}
      const r=reactionFor(index,current.dead,p.pair,history)
      const pose=reactionPose(r,.71,false)
      assert.equal(r.deaths,deaths)
      assert.equal(r.cruelty,cruelty)
      assert.equal(r.streak,streak)
      assert.equal(r.pair,p.pair)
      assert.equal(pose.smile>0,current.dead)
      assert.equal(pose.grief>0,!current.dead)
      assert.ok(3.35/r.rate<3.5)
      states.add(r.key)
      count++
    }
  }
  assert.equal(count,491520)
  assert.equal(states.size,28)
})

test('30 prestazioni per formazione, 28 basi, vincoli cinematici, doppio gesto, modalità ridotta e durata',()=>{
  const keys=new Set<string>(), envelopes=new Set<string>(), fallback=new Set<string>()
  const signed=['asymmetry','pitch','roll','yaw','tremor']
  for(const [index,p] of people.entries()) for(const dead of [false,true]) {
    const history:Verdict[]=[{index,dead,answer:'yes'}]
    const r=reactionFor(index,dead,p.pair,history)
    assert.deepEqual(r,reactionFor(index,dead,p.pair,[{index,dead,answer:'no'}]))
    const stronger=reactionFor(index,dead,true,history)
    const single=reactionFor(index,dead,false,history)
    assert.ok(stronger.intensity>single.intensity && stronger.gain>single.gain)
    const curve=r.performance
    const end=curve.syllables.at(-1)!
    assert.equal(end[0]+end[1]>2.5,p.pair)
    const file=readFileSync('public/sound/v2/'+String(r.key).padStart(2,'0')+'.flac')
    assert.equal(file.subarray(0,4).toString(),'fLaC')
    const info=file.readBigUInt64BE(18)
    assert.equal(Number(info>>44n),32000)
    assert.equal(Number((info>>41n)&7n)+1,2)
    assert.equal(Number(info&((1n<<36n)-1n)),107200)
    keys.add(createHash('sha256').update(file).digest('hex'))
    const rescue=rescueVoice(r)
    assert.ok(rescue.every(x=>Number.isFinite(x)&&Math.abs(x)<.9))
    fallback.add(createHash('sha256').update(rescue).digest('hex'))
    let maxGlitch=0
    const path=[]
    for(let i=0;i<=420;i++) {
      const pose=reactionPose(r,i/120,false)
      const reduced=reactionPose(r,i/120,true)
      assert.equal(reduced.glitch,0)
      maxGlitch=Math.max(maxGlitch,pose.glitch)
      path.push([pose.jaw,pose.voice,pose.pitch,pose.grief,pose.smile])
      for(const [key,value] of Object.entries(pose)) {
        if(typeof value!=='number'||key==='seconds'||key==='index') continue
        assert.ok(value<1.00001&&value>=(signed.includes(key)?-1:0),r.key+' '+key+' '+value)
      }
    }
    assert.equal(maxGlitch>.9,!dead)
    envelopes.add(createHash('sha256').update(JSON.stringify(path)).digest('hex'))
    assert.equal(reactionPose(r,3.5,false).amount,0)
  }
  assert.equal(keys.size,28)
  assert.equal(envelopes.size,30)
  assert.equal(fallback.size,30)
  assert.equal(new Set(performances.map(x=>x.title)).size,28)
})

test('ordine e memoria cambiano la recitazione, lasciando intatto il verdetto',()=>{
  const route=(a:boolean,b:boolean):Verdict[]=>[a,b,true].map((dead,index)=>({index,dead,answer:'no'}))
  const first=reactionFor(2,true,false,route(true,false),1)
  const second=reactionFor(2,true,false,route(false,true),1)
  const later=reactionFor(2,true,false,route(true,false),17)
  assert.equal(first.deaths,second.deaths)
  assert.equal(first.key,later.key)
  assert.notEqual(first.side,second.side)
  assert.notEqual(first.rate,later.rate)
  assert.deepEqual(people.flatMap((p,i)=>p.pair?[i]:[]),[3,6,10,13,14])
})
