// node tests/sound-mix.mjs. Audio routing only, in Chromium's OfflineAudioContext.
// Captures no device, plays nothing through speakers and uses only local files.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {strict as assert} from 'node:assert'

const dst='test-results/120/audio'
await mkdir(dst,{recursive:true})
const vite=await createServer({server:{host:'127.0.0.1',port:4897,strictPort:true,hmr:false},
  cacheDir:dst+'/cache',logLevel:'error'})
const rows=[]
let browser
try{
  await vite.listen()
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
  const page=await browser.newPage({permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{
    if(!req.url().startsWith('http://127.0.0.1:4897/')||req.method()!=='GET')errors.push(req.url().slice(0,128))
  })
  await page.route('**/laboratorio',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Mix</title>'}))
  await page.goto(vite.resolvedUrls.local[0]+'laboratorio')
  await page.exposeFunction('measure',encoded=>{
    const f=spawnSync('ffmpeg',['-hide_banner','-nostats','-threads','1','-filter_threads','1','-f','f32le',
      '-ar','48000','-ac','2','-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],
      {input:Buffer.from(encoded,'base64'),maxBuffer:1048576})
    assert.equal(f.status,0)
    const m=f.stderr.toString().match(/Summary:[\s\S]*?I:\s*([-.\d]+) LUFS[\s\S]*?Peak:\s*([-inf.\d]+) dBFS/)
    assert.ok(m)
    return {lufs:+m[1],truePeak:m[2]==='-inf'?null:+m[2]}
  })
  await page.evaluate(async()=>{
    const { Sound }=await import('/okorfuckyou/src/audio.ts')
    const { reactionFor }=await import('/okorfuckyou/src/reactions.ts')
    const { plan }=await import('/okorfuckyou/src/events.ts')
    const { people }=await import('/okorfuckyou/src/story.ts')
    const { recordings,recordId }=await import('/okorfuckyou/src/sound/impact.ts')
    const sr=48000,master=new Map()
    const samples=async (v,index)=>{
      const decoder=new OfflineAudioContext(2,128,sr)
      const r=await fetch('/okorfuckyou/sound/v'+v+'/'+String(index).padStart(2,'0')+'.flac')
      if(!r.ok)throw Error('Master assente '+index)
      return decoder.decodeAudioData(await r.arrayBuffer())
    }
    for(const i of [15,16,17,18])master.set(i,await samples(1,i))
    const records=new Map()
    for(const n of recordings)records.set(n,await samples(3,recordId(n)))
    const history=Array.from({length:14},(_,index)=>({index,answer:'no',dead:true}))
    const events=[]
    for(const count of [3,6,9,12]){
      events.push(plan(history.slice(0,count),'mix-'+count,false).queue[1].event)
    }
    for(const count of [0,7,14]){
      const path=history.map(q=>({...q,dead:q.index<count}))
      events.push(plan(path,'mix-'+count,false).queue.find(e=>e.event?.final).event)
    }
    window.mix=async ({key,mode})=>{
      const contact=key<7, reduced=mode==='reduced', muted=mode==='muted'
      const e=contact&&{...events[key],reduced}
      const index=(key-7)>>1
      const duration=contact?4.7:4.08,origin=.46
      const offline=new OfflineAudioContext(2,Math.ceil(sr*duration),sr)
      let now=0,state='running'
      const context=new Proxy(offline,{get(t,k){
        if(k==='currentTime')return now
        if(k==='state')return state
        if(k==='resume'||k==='close'||k==='suspend')return ()=>Promise.resolve()
        const value=Reflect.get(t,k)
        return typeof value==='function'?value.bind(t):value
      }})
      const start=AudioBufferSourceNode.prototype.start
      const cues=[]
      AudioBufferSourceNode.prototype.start=function(at,...args){
        const pcm=this.buffer.getChannelData(0)
        const onset=pcm.findIndex(v=>Math.abs(v)>.017)
        cues.push({at,cue:this.cue,asset:this.asset,onsetMs:1000*onset/(this.buffer.sampleRate*this.playbackRate.value)})
        return start.call(this,at,...args)
      }
      const sound=new Sound(),AC=window.AudioContext
      const stage=contact?15:index+2
      const chapter=contact?master.get(stage):await samples(1,stage)
      const vocal=contact?undefined:await samples(3,key-7)
      const pending=mode==='late'
      let complete
      const late=new Promise(resolve=>complete=resolve)
      sound.preheat=()=>{}
      sound.prime=()=>{}
      sound.recorded=records
      sound.prepareVoices=()=>{}
      sound.read=i=>i===stage?Promise.resolve(chapter):pending&&i>=16?late:Promise.resolve(master.get(i))
      sound.mix(muted?0:1,mode==='isolated'?0:1,mode==='score'?0:1,reduced)
      sound.wanted=stage
      window.AudioContext=function(){return context}
      try{await sound.unlock()}finally{window.AudioContext=AC}
      clearInterval(sound.clock)
      now=origin
      sound.levels()
      if(contact){
        if(mode==='wake'||mode==='silent-open')state='suspended'
        sound.event({...e,age:0})
        await Promise.resolve()
        for(let i=1;i<Math.round(4.09*60);i++){
          const t=i/60
          now=origin+t
          const touch=Math.abs(t-e.impact)<1/120
          sound.rail({speed:1.75,hits:i%37===1?[{cart:i%4,axle:i%2,side:i%2?1:-1,ago:.003}]:[],
            strain:Math.max(0,1-Math.abs(t-e.impact)*6),rattle:.23,pan:.28,seed:4,
            phase:t>=e.impact&&e.final?'ending':'scare',contactIn:e.impact-t,stop:touch,bolt:e.kind==='plate'&&Math.abs(t-e.impact+.19)<1/120})
          if((mode==='blocked'&&t>=.21&&t<e.impact+.3)||(mode==='wake'&&t<.85)||(mode==='silent-open'&&t<=e.impact+.15))state='suspended'
          else state='running'
          if(t<e.duration+1/60){
            const age=sound.eventTime(e.kind,t)
            sound.event({...e,age})
            if(mode==='wake')await Promise.resolve()
            if(t>=e.duration&&e.final)sound.play(16+key-4)
          }
          if(e.final&&t>=e.duration){
            const elapsed=t-e.duration
            const clock=sound.cinematic(elapsed,[])
            if(clock+1e-5<elapsed)throw Error('Epilogo in attesa '+e.kind)
            if(pending&&elapsed>.21){
              complete(master.get(16+key-4))
              await Promise.resolve()
            }
          }
        }
      }else{
        const dead=Boolean((key-7)%2)
        const h=history.slice(0,index+1).map(v=>({...v,dead:v.index===index?dead:v.index%2===0}))
        const performance=reactionFor(index,dead,people[index].pair,h,index+1)
        sound.vocals.set(key-7,vocal)
        sound.react(performance)
      }
      AudioBufferSourceNode.prototype.start=start
      const buffer=await offline.startRendering()
      const left=buffer.getChannelData(0),right=buffer.getChannelData(1)
      const stereo=new Float32Array(buffer.length*2)
      let peak=0,power=0,mono=0,small=0,bass=0,treble=0
      for(let i=0;i<buffer.length;i++){
        const l=left[i],r=right[i]
        stereo[2*i]=l;stereo[2*i+1]=r
        peak=Math.max(peak,Math.abs(l),Math.abs(r))
        power+=.5*(l*l+r*r)
        mono+=.25*(l+r)**2
        // A limited mono-band proxy, not a measured phone response.
        bass+=.0233*(.5*(l+r)-bass)
        treble+=.59*(.5*(l+r)-treble)
        small+=(treble-bass)**2
      }
      const bytes=new Uint8Array(stereo.buffer)
      let encoded=''
      for(let i=0;i<bytes.length;i+=0x4000)encoded+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
      const report=await window.measure(btoa(encoded))
      const attack=e?.impact+origin
      const windows=[]
      if(e)for(const [a,b] of [[-.25,-.025],[0,.033],[.033,.18],[.18,.45],[.45,.95]]){
        let sum=0,count=0
        for(let i=Math.round((attack+a)*sr);i<Math.round((attack+b)*sr);i++){
          sum+=.5*(left[i]**2+right[i]**2)
          count++
        }
        windows.push(+Math.sqrt(sum/count).toFixed(5))
      }
      return {id:e?.kind??'voice-'+(key-7),mode,...report,peak,windows,
        mono:power?Math.sqrt(mono/power):null,small:power?Math.sqrt(small/power):null,cues,attack:e?attack:undefined}
    }
  })
  const jobs=[]
  for(let key=0;key<7;key++)
    for(const mode of ['mix','reduced','muted','isolated','score',...(key>=4?['late','blocked','wake','silent-open']:[])])jobs.push({key,mode})
  for(let key=7;key<35;key++)jobs.push({key,mode:'mix'})
  for(const job of jobs){
    const row=await page.evaluate(job=>window.mix(job),job)
    rows.push(row)
    if(job.mode==='mix'&&job.key<7)console.log(row.id,row.truePeak,row.lufs,row.windows)
    assert.ok(row.peak<1,JSON.stringify(row))
    if(job.mode==='muted'){
      assert.equal(row.peak,0)
      assert.equal(row.truePeak,null)
      continue
    }
    assert.ok(row.truePeak!==null&&row.truePeak<=-1)
    assert.ok(row.mono>.55)
    assert.ok(row.small>.09)
    assert.deepEqual(row.cues.filter(c=>!c.asset||c.asset.startsWith('model:')),[])
    if(job.key<7){
      const impacts=row.cues.filter(v=>v.cue?.startsWith('impact:'))
      if(job.mode==='silent-open'){
        assert.deepEqual(impacts,[])
        assert.ok(!row.cues.some(v=>/^loop:1[678]$|^knock:/.test(v.cue)))
        continue
      }
      if(job.mode==='wake'){
        assert.deepEqual(row.cues.filter(v=>v.cue?.startsWith('knock:')).map(v=>v.cue),['knock:2'])
      }
      assert.equal(impacts.length,1)
      assert.equal(impacts[0].asset,'v3/'+(28+job.key))
      assert.ok(impacts[0].onsetMs>=0&&impacts[0].onsetMs<1000/60)
      assert.ok(Math.abs(impacts[0].at-row.attack)<1/48000)
      assert.deepEqual(row.cues.filter(c=>/^rail:(tension|link|stop)$/.test(c.cue)
        && row.attack-c.at<.096 && row.attack-c.at>-.22),[])
      if(job.key>=4){
        const loops=row.cues.filter(v=>/^loop:1[678]$/.test(v.cue))
        if(job.mode==='late')assert.equal(loops.length,0)
        else{
          assert.equal(loops.length,1)
          assert.equal(loops[0].at,impacts[0].at)
        }
      }
      if(job.mode==='isolated')assert.ok(row.windows[1]>0&&row.windows[2]>0)
    }
  }
  assert.deepEqual(errors,[])
  const profile=mode=>rows.filter(r=>r.attack&&r.mode===mode)
  const worst=Math.max(...rows.map(r=>r.truePeak??-Infinity))
  const quietest=Math.min(...profile('mix').map(r=>r.lufs))
  console.log({profiles:rows.length,worst,quietest})
  await writeFile(dst+'/mix.json',JSON.stringify({browser:browser.version(),rows,worst,quietest,errors},null,2))
}finally{await browser?.close();await vite.close()}
