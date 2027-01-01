import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.ts'
import { chainRate, restraintImpact } from '../src/sound/restraint.ts'

test('catene in tensione, attacco immediato e decadimento stereo finito',()=>{
  const [left,right]=restraintImpact()
  assert.equal(left.length,chainRate*1.14)
  assert.equal(left.length,right.length)
  const energy=(pcm:Float32Array)=>pcm.reduce((s,x)=>s+x*x,0)
  for(const pcm of [left,right]) {
    assert.equal(pcm[0],0)
    assert.equal(Math.abs(pcm[pcm.length-1]),0)
    assert.ok(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=.79))
    const rms=(a:number,b:number)=>{
      const part=pcm.subarray(a*chainRate,b*chainRate)
      return Math.sqrt(energy(part)/part.length)
    }
    assert.ok(rms(0,.01)>.1)
    assert.ok(rms(0,.12)>rms(.12,.34))
    assert.ok(rms(.12,.34)>rms(.34,.6))
    assert.ok(rms(.34,.6)>rms(.6,1))
    assert.ok(rms(1,1.14)<.0001)
  }
  const dot=left.reduce((s,x,i)=>s+x*right[i],0)
  const correlation=dot/Math.sqrt(energy(left)*energy(right))
  assert.ok(correlation>.25&&correlation<.995)
})

test('catena sul bus effetti, una sorgente alla volta, salti e sospensioni sicuri',()=>{
  const sound=new Sound()
  const heard:{at:number,gain:number,stop?:number,end:()=>void}[]=[]
  let cached=0,level=0
  const effects={gain:{setTargetAtTime(value:number){level=value}}}
  const ctx={
    state:'running',currentTime:3.1,
    createBuffer(channels:number,length:number,rate:number) {
      assert.equal(channels,2)
      assert.equal(rate,chainRate)
      cached++
      return {copyToChannel(pcm:Float32Array){assert.equal(pcm.length,length)}}
    },
    createGain:()=>({gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){}},
      connect:(bus:unknown)=>assert.equal(bus,effects)}),
    createBufferSource() {
      const current={at:0,gain:0,stop:undefined as number|undefined,end:()=>{}}
      const source={
        playbackRate:{value:0},onended:()=>{},
        connect(gain:{gain:{value:number}}){current.gain=gain.gain.value;return gain},
        start(at:number){current.at=at;current.end=source.onended;heard.push(current)},
        stop(at:number){current.stop=at}
      }
      return source
    },
    suspend:async()=>{},resume:async()=>{}
  }
  sound.chain(1)
  Object.assign(sound,{ctx,effects})
  for(const x of [0,-1,Number.NaN,Infinity])sound.chain(x)
  assert.equal(heard.length,0)
  sound.mix(1,1,.4,true)
  assert.equal(level,.4*.68)
  sound.chain(.25)
  for(let i=0;i<120;i++)sound.chain(1)
  assert.equal(heard.length,1)
  assert.equal(heard[0].at,3.1)
  heard[0].end()
  sound.pause(true)
  sound.chain(1)
  sound.pause(false)
  ctx.state='interrupted'
  sound.chain(1)
  assert.equal(heard.length,1)
  ctx.state='running'
  ctx.currentTime=5
  sound.chain(2)
  assert.equal(heard[1].gain,2*heard[0].gain)
  assert.ok(heard[1].gain<=.6)
  ctx.currentTime=5.1
  sound.skipCut()
  assert.equal(heard[1].stop,ctx.currentTime+.03)
  sound.chain(1)
  heard[1].end()
  sound.chain(1)
  assert.equal(heard.length,3)
  assert.equal(cached,1)
  assert.equal(Reflect.get(sound,'voices').size,1)
  heard[2].end()
  assert.equal(Reflect.get(sound,'voices').size,0)
})
