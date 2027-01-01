// Soundtrack for tools/nightmare.mjs --film. This does not open the game or
// request input devices. The live Web Audio output is replaced with an offline
// buffer before Sound is unlocked. Generated samples stay in local processes.
import assert from 'node:assert/strict'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const output='test-results/sound-review'
const temp=output+'/regia-'+process.pid+'.wav'
const rate=48000
const scenes=[
  ['entry',0,0,6,0],['intro',0,0,14,1],
  ['result',3,0,3.5,5],['result',6,127,3.5,8],
  ['ending',13,0,24,16],['ending',13,5871,24,17],['ending',13,16383,24,18],
  ['replay',0,16383,4,18]
]
const length=scenes.reduce((n,x)=>n+x[3],0)
assert.equal(length,103)
await mkdir(output,{recursive:true})
const dev=await createServer({cacheDir:output+'/preview-cache',server:{host:'127.0.0.1',port:4819},logLevel:'error'})
let browser,encoder
try {
  await dev.listen()
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error')errors.push(msg.text())})
  await page.route('**/preview-local',r=>r.fulfill({contentType:'text/html',body:'<p>Regia, mix offline</p>'}))
  encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','f32le','-ar',String(rate),'-ac','2','-i','pipe:0',
    '-af','afade=t=out:st=102.88:d=0.12','-c:a','pcm_s24le','-map_metadata','-1',temp],{stdio:['pipe','ignore','inherit']})
  const finished=once(encoder,'close')
  await page.exposeFunction('pcm',async data=>{
    if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain')
  })
  await page.goto(dev.resolvedUrls.local[0]+'preview-local')
  const result=await page.evaluate(async({scenes,length,rate})=>{
    const { Sound }=await import('/okorfuckyou/src/audio.ts')
    const { people,resolve,ledger }=await import('/okorfuckyou/src/story.ts')
    const { reactionFor }=await import('/okorfuckyou/src/reactions.ts')
    const { needle }=await import('/okorfuckyou/src/cues.json')
    const context=new OfflineAudioContext(2,length*rate,rate)
    let now=0
    const clock=new Proxy(context,{get(t,k){
      if(k==='currentTime')return now
      if(k==='state')return 'running'
      if(k==='resume'||k==='close')return ()=>Promise.resolve()
      const v=Reflect.get(t,k)
      return typeof v==='function' ? v.bind(t) : v
    }})
    const cutlist=[]
    const s=new Sound()
    s.mix(.86,.94,1)
    // Only the music transport changes. At each edit, place the next downbeat
    // exactly on the first frame and reuse the short game crossfade.
    const schedule=s.schedule.bind(s)
    s.schedule=(track,buffer)=>{
      const before=s.current
      const edit=now
      s.current=undefined
      now=edit-.036
      schedule(track,buffer)
      now=edit
      if (before) {
        before.gain.gain.setValueAtTime(.77,edit)
        before.gain.gain.linearRampToValueAtTime(0,edit+.055)
        before.source.stop(edit+.06)
      }
      s.advance(edit+1e-6)
    }
    const original=window.AudioContext
    window.AudioContext=function(){return clock}
    try{await s.unlock()}finally{window.AudioContext=original}
    clearInterval(s.clock)
    const waitFor=async ok=>{
      const limit=performance.now()+12000
      while(!ok()) {
        if(performance.now()>limit)throw Error('Master non disponibile a '+now+' s')
        await new Promise(resolve=>setTimeout(resolve,5))
      }
    }
    let base=0
    for(const [phase,id,mask,duration,track] of scenes) {
      now=base
      if(s.wanted!==track)s.play(track)
      await waitFor(()=>s.current?.track===track)
      const history=people.slice(0,phase==='result'?id+1:14).map((person,i)=>
        resolve(i,person.yesSaves!==!!(mask&1<<i)?'yes':'no'))
      const {torn}=ledger(history)
      const row={phase,base,duration,mask,track}
      if(phase==='entry'||phase==='replay')s.entry(phase==='replay')
      if(phase==='intro')s.intro(1,duration)
      if(phase==='result'){
        const r=reactionFor(id,history[id].dead,people[id].pair,history)
        await waitFor(()=>s.vocals.has(r.key))
        s.react(r)
        row.voice=r.key
        row.onset=s.reaction.start
        row.person=people[id].name
      }
      if(phase==='intro'||phase==='ending') {
        let stitch=0
        for(let frame=0;frame<duration*120;frame++){
          const t=frame/120
          now=base+t
          const age=s.cinematic(t,torn)
          if(phase==='intro'){
            while(stitch<needle.seconds.length&&age>=needle.seconds[stitch])s.effect('stitch',stitch++)
          }
        }
        row.events=phase==='intro'?stitch:s.cut.nextCue
        if(row.events!==14)throw Error('Richiami incompleti')
      }
      cutlist.push(row)
      base+=duration
    }
    const mix=await context.startRendering()
    const l=mix.getChannelData(0),r=mix.getChannelData(1)
    let peak=0
    for(let i=0;i<l.length;i+=rate){
      const size=Math.min(l.length-i,rate)
      const chunk=new Float32Array(size*2)
      for(let j=0;j<size;j++){
        chunk[2*j]=l[i+j];chunk[2*j+1]=r[i+j]
        peak=Math.max(peak,Math.abs(l[i+j]),Math.abs(r[i+j]))
      }
      const data=await new Promise(resolve=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.readAsDataURL(new Blob([chunk.buffer]))
      })
      await window.pcm(data.split(',')[1])
    }
    s.dispose()
    return {cutlist,peak,channels:mix.numberOfChannels,frames:mix.length}
  },{scenes,length,rate})
  encoder.stdin.end()
  assert.equal((await finished)[0],0)
  assert.deepEqual(errors,[])
  assert.equal(result.frames,rate*length)
  assert.ok(result.peak>0 && result.peak<1)
  assert.deepEqual(result.cutlist.filter(x=>x.phase==='result').map(x=>x.voice),[6,13])
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=duration_ts,sample_rate,channels,codec_name,duration','-of','json',temp],{encoding:'utf8'})
  assert.equal(probe.status,0)
  const [stream]=JSON.parse(probe.stdout).streams
  assert.equal(stream.duration_ts,result.frames)
  assert.equal(stream.channels,2)
  assert.equal(Number(stream.sample_rate),rate)
  const verify=spawnSync('ffmpeg',['-hide_banner','-nostats','-i',temp,'-af',
    'silencedetect=n=-70dB:d=0.10,ebur128=peak=true','-f','null','-'],{encoding:'utf8',maxBuffer:1048576})
  assert.equal(verify.status,0)
  const meter=verify.stderr.match(/Summary:[\s\S]*?I:\s*([-.\d]+) LUFS[\s\S]*?Peak:\s*([-.\d]+) dBFS/)
  assert.ok(meter)
  assert.ok(+meter[2]<0)
  const silences=verify.stderr.split('\n').filter(line=>/silence_(start|end)/.test(line))
  const report={browser:browser.version(),stream,...result,lufs:+meter[1],truePeak:+meter[2],silences}
  await rename(temp,output+'/regia.wav')
  await writeFile(output+'/regia.json',JSON.stringify(report,null,2)+'\n')
  console.log(report)
} finally {
  encoder?.stdin?.end()
  await browser?.close()
  await dev.close()
}
