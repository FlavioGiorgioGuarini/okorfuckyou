// Local decode and transport test. Browser's output stays muted and no
// capture device or user permission is involved. Run serially on macOS.
import {chromium,webkit,firefox} from 'playwright'
import {createServer} from 'vite'
import {writeFile,mkdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'

const output='test-results/120/audio'
await mkdir(output,{recursive:true})
const vite=await createServer({server:{host:'127.0.0.1',port:4895,strictPort:true,hmr:false},
  cacheDir:output+'/cache-live',logLevel:'error'})
const engines={chrome:chromium,webkit,firefox}
const stress=process.argv.includes('--stress')
try{
  await vite.listen()
  const origin=vite.resolvedUrls.local[0]
  for(const name of (process.argv.length>2?process.argv.slice(2).filter(s=>!s.startsWith('--')):['chrome'])){
    const live=name==='chrome'
    const options=live?{channel:'chrome',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']}:{}
    const browser=await engines[name].launch({headless:true,...options,executablePath:process.env.QA_ENGINE})
    try{
      const page=await browser.newPage({permissions:[]})
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      page.on('request',req=>{
        if(!req.url().startsWith('http://127.0.0.1:4895/')||req.method()!=='GET')errors.push(req.url().slice(0,128))
      })
      await page.route('**/laboratorio',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><title>Decodifica</title>'}))
      await page.goto(origin+'laboratorio')
      const decode=await page.evaluate(async()=>{
        const a=new OfflineAudioContext(2,128,44100),clips=[]
        for(let i=0;i<82;i++){
          const res=await fetch('/okorfuckyou/sound/v3/'+String(i).padStart(2,'0')+'.flac')
          if(!res.ok)throw Error('HTTP '+i)
          const b=await a.decodeAudioData(await res.arrayBuffer())
          let peak=0,maxStep=0,join=0,energy=0
          for(let c=0;c<b.numberOfChannels;c++){
            const data=b.getChannelData(c)
            for(let j=1;j<b.length;j++){
              peak=Math.max(peak,Math.abs(data[j]))
              energy+=data[j]**2
              maxStep=Math.max(maxStep,Math.abs(data[j]-data[j-1]))
            }
            join=Math.max(join,Math.abs(data[0]-data[b.length-1]))
          }
          if(b.numberOfChannels!==2||b.sampleRate!==44100||!(peak>0&&peak<1)||!energy)throw Error('Formato o decodifica '+i)
          if((i===50||i===51)&&join>=maxStep*.15)throw Error('Giunzione udibile '+i)
          clips.push({i,rate:b.sampleRate,frames:b.length,channels:b.numberOfChannels,peak,maxStep,join})
        }
        return clips
      })
      const transport=live?await page.evaluate(async stress=>{
        const {Sound}=await import('/okorfuckyou/src/audio.ts')
        const {plan}=await import('/okorfuckyou/src/events.ts')
        const {reactionFor}=await import('/okorfuckyou/src/reactions.ts')
        const {people,resolve}=await import('/okorfuckyou/src/story.ts')
        const sleep=ms=>new Promise(r=>setTimeout(r,ms))
        async function wait(f){
          const limit=performance.now()+8000
          while(!f()){
            if(performance.now()>limit)throw Error('Timeout '+f)
            await sleep(12)
          }
        }
        const marks=[],usage=[]
        const real=AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start=function(at,...args){
          marks.push({cue:this.cue,asset:this.asset,at,now:this.context.currentTime})
          return real.call(this,at,...args)
        }
        const s=new Sound(),AC=window.AudioContext
        window.AudioContext=function(){return new AC({latencyHint:'interactive',sampleRate:stress?96000:48000,sinkId:{type:'none'}})}
        try{await s.unlock()}finally{window.AudioContext=AC}
        const ctx=s.ctx
        const memory=async label=>{
          const pcm=new Set()
          const add=b=>{if(b)pcm.add(b)}
          for(const b of await Promise.all([...s.buffers.values()]))add(b)
          for(const map of [s.sfx,s.recorded,s.vocals])for(const b of map.values())add(b)
          for(const b of [s.current,s.pending])add(b?.source.buffer)
          for(const source of s.voices.keys())add(source.buffer)
          usage.push({label,rate:ctx.sampleRate,buffers:pcm.size,recorded:s.recorded.size,emergency:s.sfx.size,
            tracks:[...s.buffers.keys()],voices:s.vocals.size,
            bytes:[...pcm].reduce((z,b)=>z+b.length*b.numberOfChannels*4,0)})
        }
        await wait(()=>ctx.state==='running'&&!s.loading.size&&!s.pendingMixes.size&&s.pending)
        s.entry(false)
        await memory('entry')
        const history=[]
        s.play(1)
        s.intro(1)
        await wait(()=>!s.vocalRequests.size&&!s.loading.size)
        s.skipCut()
        for(let i=0;i<14;i++){
          s.play(i+2)
          await wait(()=>!s.vocalRequests.size&&!s.loading.size&&!s.pendingMixes.size)
          await memory('stage-'+(i+1))
          history.push(resolve(i,people[i].yesSaves!==stress?'yes':'no'))
          s.react(reactionFor(i,stress,people[i].pair,history,1))
          await sleep(24)
        }
        await memory('verdict')
        const event=plan(history,'wake-live',false).queue.find(c=>c.event?.final).event
        await ctx.suspend()
        s.event(event)
        const book=marks.length
        await sleep(850)
        await ctx.resume()
        s.event({...event,age:s.eventTime(event.kind,.85)})
        const track=stress?18:16
        await wait(()=>s.pending?.track===track)
        const origin=ctx.currentTime-.85
        await sleep(80)
        s.pause(true)
        await wait(()=>ctx.state==='suspended')
        const stop=ctx.currentTime,count=marks.length
        await sleep(350)
        const pause={frozenMs:(ctx.currentTime-stop)*1000,emissions:marks.length-count}
        s.pause(false)
        await wait(()=>ctx.state==='running')
        while(ctx.currentTime-origin<event.impact+.04){
          const age=s.eventTime(event.kind,ctx.currentTime-origin)
          s.event({...event,age})
          await sleep(10)
        }
        s.play(track)
        s.cinematic(0,[...s.lost])
        await memory('ending')
        const course=marks.slice(book)
        const status={marks,usage,pause,course,maxPcmBytes:Math.max(...usage.map(v=>v.bytes)),
          output:ctx.sinkId?.type??'muted',fallbacks:marks.filter(v=>v.asset?.startsWith('model:')).length}
        s.dispose()
        return status
      },stress):undefined
      await writeFile(output+'/decode-'+name+(stress?'-stress':'')+'.json',JSON.stringify({name,browser:browser.version(),decode,transport,errors},null,2))
      assert.deepEqual(errors,[])
      assert.equal(decode.length,82)
      if(live){
        assert.equal(transport.pause.frozenMs,0)
        assert.equal(transport.pause.emissions,0)
        assert.equal(transport.fallbacks,0)
        const c=transport.course
        assert.deepEqual(c.filter(v=>v.cue.startsWith('knock:')).map(v=>v.cue),['knock:2'])
        const impact=c.filter(v=>v.cue===(stress?'impact:reverse':'impact:palms')),track=c.filter(v=>v.cue===(stress?'loop:18':'loop:16'))
        assert.equal(impact.length,1)
        assert.equal(track.length,1)
        assert.equal(impact[0].at,track[0].at)
      }
      console.log(name,browser.version(),decode.length,transport?.pause??'',transport?.maxPcmBytes??'')
    } finally {await browser.close()}
  }
} finally {await vite.close()}
