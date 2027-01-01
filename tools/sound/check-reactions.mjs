// Meter the actual game mixes in memory. No input devices or live output.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const folder='test-results/130/audio/'
mkdirSync(folder,{recursive:true})
const dev=await createServer({server:{host:'127.0.0.1',port:4817},cacheDir:folder+'cache',logLevel:'error'})
await dev.listen()
try {
  const browser=await chromium.launch({channel:existsSync('/Applications/Google Chrome.app')?'chrome':undefined,args:['--mute-audio']})
  try {
    const p=await browser.newPage()
    const issues=[]
    p.on('pageerror',e=>issues.push(e.message))
    await p.route('**/voice-check',r=>r.fulfill({contentType:'text/html',body:'<p>Verifica Web Audio locale</p>'}))
    await p.exposeFunction('meter', b64=>{
      const r=spawnSync('ffmpeg',['-hide_banner','-nostats','-f','f32le','-ar','48000','-ac','2','-i','pipe:0',
        '-filter_complex','ebur128=peak=true','-f','null','-'],{input:Buffer.from(b64,'base64'),maxBuffer:1048576})
      assert.equal(r.status,0)
      const m=r.stderr.toString().match(/Summary:[\s\S]*?I:\s*([-.\d]+) LUFS[\s\S]*?Peak:\s*([-inf.\d]+) dBFS/)
      return {lufs:+m[1],truePeak:m[2]==='-inf'?-Infinity:+m[2]}
    })
    await p.goto(dev.resolvedUrls.local[0]+'voice-check')
    await p.evaluate(async()=>{
      const { Sound }=await import('/okorfuckyou/src/audio.ts')
      const { reactionFor,reactionPose }=await import('/okorfuckyou/src/reactions.ts')
      const { people }=await import('/okorfuckyou/src/story.ts')
      const { secondsPerBeat }=await import('/okorfuckyou/src/sound/timing.ts')
      // Compare the actual decoded vocal envelope with the same curve sent to the rig.
      function compare(buffer, reaction) {
        const a=buffer.getChannelData(0), b=buffer.getChannelData(1)
        const bins=new Float32Array(3350), power=new Float32Array(3350)
        for(let i=0;i<3350;i++) for(let j=48*i;j<48*(i+1);j++) bins[i]+=a[j]**2+b[j]**2
        for(let i=12;i<3338;i++){
          let sum=0
          for(let j=i-12;j<=i+12;j++) sum+=bins[j]
          power[i]=Math.sqrt(sum/2400)
        }
        const pose=Float32Array.from(power,(_,i)=>reactionPose(reaction,(i+.5)/1000/reaction.rate,false).voice)
        let lag=0,best=-1
        for(let shift=-125;shift<=125;shift++){
          let aa=0,bb=0,ab=0
          for(let i=125;i<3225;i++){
            const x=power[i+shift],y=pose[i]
            aa+=x*x;bb+=y*y;ab+=x*y
          }
          const cosine=ab/Math.sqrt(aa*bb)
          if(cosine>best){best=cosine;lag=shift}
        }
        return {envelopeLagMs:lag/reaction.rate,cosine:best}
      }
      window.render=async ({key,mode})=>{
        const index=key>>1,dead=Boolean(key%2),track=index+2
        const history=Array.from({length:index+1},(_,i)=>({index:i,answer:'no',dead:i===index ? dead : i%2===0}))
        const r=reactionFor(index,dead,people[index].pair,history,1+index)
        const offline=new OfflineAudioContext(2,Math.ceil(48000*4.25),48000)
        let now=0
        const context=new Proxy(offline,{get(t,k){
          if(k==='currentTime') return now
          if(k==='state')return 'running'
          if(k==='resume'||k==='close'||k==='suspend')return ()=>Promise.resolve()
          const value=Reflect.get(t,k)
          return typeof value==='function'?value.bind(t):value
        }})
        const s=new Sound(), original=window.AudioContext
        s.preheat=()=>{} // isolate the chapter, without loading the opening's rail beds
        if(mode==='muted')s.mix(0,1,1)
        if(mode==='solo')s.mix(1,0,1)
        if(mode==='score')s.mix(1,1,0)
        if(mode==='reduced')s.mix(1,1,1,true)
        window.AudioContext=function(){return context}
        try{
          s.wanted=track
          await s.unlock()
        } finally {window.AudioContext=original}
        clearInterval(s.clock)
        const limit=performance.now()+8000
        while(!s.pending || s.vocals.size<2 || !s.recorded.has('object'+index)||!s.recorded.has(dead?'crack':'splice')) {
          if(performance.now()>limit) throw Error('Caricamento '+key+' non riuscito')
          await new Promise(resolve=>setTimeout(resolve,4))
        }
        const master=s.vocals.get(key)
        const envelopes=compare(master,r)
        now=.036+secondsPerBeat(track)
        s.advance(now)
        const base=now
        if(mode==='fallback')s.vocals.clear()
        if(mode==='fade')s.mix(0,1,1)
        const events=[]
        const fire=s.oneShot.bind(s)
        s.oneShot=(...args)=>{events.push(args[0]);fire(...args)}
        s.react(r)
        s.react(r) // simulate the same frame callback after interruption
        const cue=s.reaction.start
        const voice=[...s.voices.keys()].find(src=>src.buffer?.duration>3)
        if(!voice || (mode!=='fallback'&&(voice.buffer!==master||voice.buffer.numberOfChannels!==2))) throw Error('Voce errata')
        let maxClock=0
        for(let i=0;i<211;i++){
          now=base+i/60
          const elapsed=s.resultTime(i/60)
          maxClock=Math.max(maxClock,Math.abs(elapsed-Math.max(0,now-cue)))
          s.remember()
        }
        const mix=await offline.startRendering()
        const L=mix.getChannelData(0),R=mix.getChannelData(1)
        const samples=new Float32Array(2*L.length)
        let peak=0
        for(let j=0;j<L.length;j++){
          samples[2*j]=L[j]; samples[2*j+1]=R[j]
          if(j>48000*(mode==='fade'?base+.25:0))peak=Math.max(peak,Math.abs(L[j]),Math.abs(R[j]))
        }
        const url=await new Promise(resolve=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(reader.result)
          reader.readAsDataURL(new Blob([samples.buffer]))
        })
        const meter=mode==='muted'&&peak===0 ? {lufs:null,truePeak:-Infinity} : await window.meter(url.split(',')[1])
        s.dispose()
        return {key,mode,dead,pair:r.pair,events,peak,clockErrorMs:1000*maxClock,leadMs:1000*(cue-base),...meter,...envelopes}
      }
    })
    const rows=[]
    for(let key=0;key<28;key++)rows.push(await p.evaluate(key=>window.render({key,mode:'mix'}),key))
    for(const mode of ['fallback','solo','score','muted','reduced','fade'])for(const key of [0,7,26,27]){
      rows.push(await p.evaluate(x=>window.render(x),{key,mode}))
    }
    const summary={browser:browser.version(),count:rows.length,issues,
      peak:Math.max(...rows.map(x=>x.peak)),maxTruePeak:Math.max(...rows.map(x=>x.truePeak)),
      maxClockErrorMs:Math.max(...rows.map(x=>x.clockErrorMs)),
      maxAbsoluteEnvelopeLagMs:Math.max(...rows.map(x=>Math.abs(x.envelopeLagMs))),
      minCosine:Math.min(...rows.map(x=>x.cosine))}
    writeFileSync(folder+'reactions.json',JSON.stringify({summary,rows},null,2))
    console.log(summary)
    for(const x of rows) {
      assert.deepEqual(x.events,x.dead?['echo','death']:['rescue'])
      assert.ok(x.clockErrorMs<1 && x.leadMs<33 && Math.abs(x.envelopeLagMs)<=33)
      assert.ok(x.peak<1 && x.truePeak<0)
      if(x.mode==='muted'||x.mode==='fade')assert.ok(x.peak<.00001)
    }
    assert.equal(issues.length,0)
  } finally {await browser.close()}
} finally {await dev.close()}
