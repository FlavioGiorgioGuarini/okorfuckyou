// Local rehearsals from tools/film.mjs. Only the game engine creates frames.
// No screen, browser, microphone or camera is captured by this exporter.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {readFile,mkdir,writeFile,stat,unlink} from 'node:fs/promises'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const env=process.env
const root='test-results/130',legacy=env.OLD==='1'
const output=root+'/'+(env.REEL||(legacy?'old':'masters'))
assert.match(output,/^test-results\/130\/[\w-]+$/)
const fps=+(env.FPS||24),height=+(env.HEIGHT||2160),width=height*16/9
const seconds=+(env.LIMIT||0), probes=env.PROBES==='1'
const selections=process.argv.slice(2)
const shots={entry:'Apertura',bite:'Genocide',eye:'Genocide',fall:'Genocide',plate:'Genocide',palms:'Pacifist',double:'Neutral',reverse:'Genocide'}
const all=selections.length?selections:Object.keys(shots)
const server=await createServer({root:resolve(legacy?root+'/release120':'.'),base:'/okorfuckyou/',configFile:false,mode:'production',
 cacheDir:resolve('node_modules/.master'+(legacy?'120':'130')),server:{host:'127.0.0.1',port:4592,fs:{allow:[resolve(legacy?root+'/release120':'.'),resolve('node_modules')],deny:['**/.env*','**/.git/**','**/*.local.*']},strictPort:true,hmr:false,watch:null},
 optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
let browser,ff
await mkdir(output,{recursive:true})
try {
 await server.listen()
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(String(e).slice(0,350))})
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,670))}})
 await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'}))
 await page.goto('http://127.0.0.1:4592/okorfuckyou/screen')
 await page.exposeFunction('save',async bytes=>{
   if(!ff.stdin.write(Buffer.from(bytes,'base64')))await once(ff.stdin,'drain')
 })
 await page.evaluate(async({legacy,grain})=>{
   const {World}=await import('./src/world.ts')
   const {reactionFor,reactionPose}=await import('./src/reactions.ts')
   const {people,resolve}=await import('./src/story.ts')
   const canvas=document.querySelector('canvas'),world=new World(canvas)
   await world.ready
   if(!legacy)world.film(true,grain)
   window.stopReel=()=>world.dispose()
   window.perform=async({score,clock,start,n,fps,bitrate,marks,legacy})=>{
     let cursor=0,count=0,error=null,out=Promise.resolve()
     const config={codec:canvas.width>1920?'avc1.640033':'avc1.64002a',width:canvas.width,height:canvas.height,
       bitrate,framerate:fps,latencyMode:'realtime',avc:{format:'annexb'}}
     let enc
     if(!marks){
       if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('Profilo video assente')
       enc=new VideoEncoder({error:e=>{error=e},output:chunk=>{
          const b=new Uint8Array(chunk.byteLength)
          chunk.copyTo(b)
          let binary=''
          for(let i=0;i<b.length;i+=24576)binary+=String.fromCharCode(...b.subarray(i,i+24576))
          out=out.then(()=>window.save(btoa(binary)))
          count++
       }})
       enc.configure(config)
     }
     function draw(at,dt){
       while(cursor<score.length-2&&score[cursor+1][0]<=at)cursor++
       const [a,,,source]=score[cursor], [b,,,next]=score[cursor+1]
       const k=Math.max(0,Math.min(1,(at-a)/(b-a||1)))
       const s={...source,dt,quality:1}
       for(const key of ['kick','bass','beat','high'])s[key]+=k*(next[key]-s[key])
       s.time=source.time+at-a
       s.shotAge=Math.max(0,source.shotAge+at-a)
       if(s.event){
         if(s.event.impact===null)s.event={...s.event,impact:Infinity}
         const eventAt=s.event.kind==='calm'?s.event.age+at-a:s.event.impact+(s.event.kind===clock.name?at-clock.clock:s.event.age-s.event.impact+at-a)
         s.event={...s.event,age:Math.max(0,eventAt)}
         if(s.phase==='scare')s.progress=s.event.age/s.event.duration
       }
       if(s.phase==='ending'||s.event?.final&&at>=clock.clock){
         s.phase='ending';s.shotAge=Math.max(0,at-clock.clock)
         s.progress=s.shotAge/24
       }
       if(s.phase==='result'){
         const h=people.slice(0,s.stage+1).map((p,i)=>resolve(i,p.yesSaves!==s.torn.includes(i)?'yes':'no'))
         s.reaction=reactionPose(reactionFor(s.stage,h.at(-1).dead,people[s.stage].pair,h),s.shotAge,s.reduced)
         s.progress=s.shotAge/3.5
       }
       world.render(s)
     }
     const stills=[]
     for(let i=0;i<(marks?.length??n);i++){
       const at=marks?marks[i]+clock.clock:start+i/fps
       draw(at,1/fps)
       if(canvas.width!==config.width||canvas.height!==config.height||world.target.width!==canvas.width||world.target.height!==canvas.height)throw Error('Dimensione variabile nel master')
       if(marks){
         stills.push(canvas.toDataURL('image/jpeg',.974).slice(23))
       }else{
         const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
         enc.encode(frame,{keyFrame:i%fps===0})
         frame.close()
         if(error)throw error
         while(enc.encodeQueueSize>3)await new Promise(r=>setTimeout(r,3))
         if(i%8===7)await out
       }
     }
     if(enc){await enc.flush();await out;enc.close()}
     return {count,config,stills}
   }
 },{legacy,grain:env.CLEAN!=='1'})
 for(const name of all){
    assert.ok(Object.hasOwn(shots,name))
    const dir=root+'/cinema/'+shots[name]
    const json=async path=>JSON.parse(await readFile(dir+'/'+path+'.json','utf8'))
    const clock=(await json('alignment'))[name]
    const meta=await json('telemetry')
    const rows=await json('score')
    const opening=name==='entry'
    const result=rows.find(([at,,,s])=>s.phase==='result'&&s.stage===(name==='double'?13:rows.find(([,,,s])=>s.event?.kind===name)?.[3].stage))
    const anchor=opening?meta.audioStart:clock.clock
    const contact=opening?0:Math.ceil((anchor-result[0]+.39)*fps)/fps
    const final=['palms','reverse','double'].includes(name)
    const duration=opening?11.5:final?contact+24:contact+(name==='plate'?1.64:1.55)
    const n=Math.ceil((seconds||duration)*fps)
    const start=anchor-contact
    const marks=probes?(opening?[.04,1.52,2.1,2.55,3.35,4.71,6.45].map(x=>x+anchor-clock.clock):
      [-.51,-.14,-.0417,0,.0417,.125,.4,.86,...(final?[1.54,3.1,5.51,7.8,7.85,9.43,11.02,12.55,13.3,15.7,17.4,17.45,17.61,18.3,20,22.4,23.89]:[])]):null
    const score=rows.filter(([t])=>t>=start-.32&&t<start+duration+.25)
    const bitrate=+(env.RATE||(height===2160?17600000:height>=1080?6700000:3600000))
    let finish
    if(!probes){
      const offset=opening?0:clock.source-contact
      assert.ok(offset>=0&&contact>=0&&clock.strength>.25)
      const media=output+'/'+name+'-mux.mp4'
      ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','1','-framerate',String(fps),'-f','h264','-i','pipe:0',
        '-ss',String(offset),'-i',dir+'/game.webm','-map','0:v','-map','1:a','-c:v','copy','-video_track_timescale',String(fps*1000),
        '-c:a','aac','-b:a','224k','-af','afade=t=out:st='+((n/fps)-.12)+':d=0.12','-t',String(n/fps),'-movflags','+faststart',media],{stdio:['pipe','ignore','inherit']})
      finish=once(ff,'exit')
    }
    const started=Date.now()
    const {count,config,stills}=await page.evaluate(opts=>window.perform(opts),{score,clock,start,n,fps,bitrate,marks,legacy})
    assert.equal(config.width,width)
    assert.equal(config.height,height)
    if(probes){
       for(const [i,data]of stills.entries())await writeFile(output+'/'+name+'-'+marks[i].toFixed(3)+'.jpg',Buffer.from(data,'base64'))
    }else{
       ff.stdin.end()
       assert.equal((await finish)[0],0)
       ff=null
       assert.equal(count,n)
       const file=output+'/'+name+'.mp4'
       // The raw Annex-B stream can reset timestamps at an IDR. Re-clock
       // the MP4 track, keeping every encoded sample and the original mix.
       const tmp=output+'/'+name+'-mux.mp4'
       execFileSync('ffmpeg',['-v','error','-y','-i',tmp,'-map','0','-c','copy','-bsf:v',
          'setts=pts=N*1000:dts=N*1000:duration=1000','-video_track_timescale',String(fps*1000),'-movflags','+faststart',file])
       const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,nb_frames,duration,sample_rate,avg_frame_rate','-of','json',file])).streams
       assert.equal(+streams[0].nb_frames,n)
       assert.equal(streams[0].width,width)
       assert.equal(streams[0].avg_frame_rate,fps+'/1')
       assert.ok(streams.every(s=>Math.abs(+s.duration-n/fps)<.025),'Durata tracce incoerente')
       assert.equal(streams[1].codec_name,'aac')
       await unlink(tmp)
       const result={name,contact,frames:n,fps,seconds:n/fps,streams,bytes:(await stat(file)).size,source:meta.build}
       await writeFile(output+'/'+name+'.json',JSON.stringify(result,null,2))
    }
    console.log(name,config.width,config.height,count||stills.length,'immagini',((Date.now()-started)/1000).toFixed(2),'s di produzione',contact)
    assert.equal(errors.length,0)
 }
 await page.evaluate(()=>window.stopReel())
}finally{if(ff)ff.stdin.destroy();await browser?.close();await server.close()}
