// Inspect the actual WebGL output without a camera or a debug endpoint in production.
// node tools/nightmare.mjs [label] [--film] [--low]
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const label=process.argv[2]||'render'
assert.match(label,/^[a-z0-9-]+$/i)
const dir='test-results/130/'+label
const low=process.argv.includes('--low')
const film=process.argv.includes('--film')
const width=film?960:1280,height=film?540:720
await mkdir(dir,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.nightmare',server:{host:'127.0.0.1',port:4387,strictPort:true},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
let browser,encoder
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())){
    console.log(m.text().slice(0,1700));if(m.type()==='error')errors.push(m.text().slice(0,400))
  }})
  await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>'}))
  await page.goto('http://127.0.0.1:4387/okorfuckyou/screen')
  await page.evaluate(async low=>{
    const {plan}=await import('./src/events.ts')
    const {World}=await import('./src/world.ts')
    const {ledger,people,resolve}=await import('./src/story.ts')
    const {reactionFor,reactionPose}=await import('./src/reactions.ts')
    const {recallTime}=await import('./src/sound/recall.ts')
    const {needle}=await import('./src/cues.json')
    function needleAt(t){
      const i=needle.seconds.filter(when=>when<=t).length
      const start=needle.seconds[i-1]??0,end=needle.seconds[i]??14
      const a=i?i-.30:0,b=i===14?14:i+.70
      return (a+(b-a)*Math.min(1,(t-start)/(end-start)))/14
    }
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    const render=world.renderer
    render.info.autoReset=false
    window.dispose=()=>world.dispose()
    window.expose=({phase,t,id=0,mask=0,variation=0,close=false,reduced=false,delta=1/60})=>{
      const stage=phase==='ending'||phase==='replay'?13:phase==='intro'?0:id
      const length=['ending','replay'].includes(phase)?14:phase==='result'?id+1:phase==='play'?id:0
      const history=people.slice(0,length).map((p,i)=>resolve(i,p.yesSaves!==!!(mask&1<<i)?'yes':'no'))
      const data=ledger(history)
      const cue=phase==='result'?reactionFor(id,history[id].dead,people[id].pair,history):null
      const time=t+id*17+2.18
      const track=mask===0?16:mask===16383?18:17
      const recall=phase==='ending'?people.findLastIndex((_,i)=>t>=recallTime(track,i)):-1
      const finale=phase==='ending'&&t<6?plan(history,'1',reduced).queue.find(c=>c.event?.final)?.event:null
      const event=finale?{...finale,age:finale.impact+t}:undefined
      const s={...data,phase,event,recall,stage,time,dt:delta,hands:[],progress:phase==='intro'?needleAt(t):phase==='ending'?t/24:phase==='result'?t/3.5:0,
        kick:.42+.32*Math.sin(t*14),bass:.31+.24*Math.cos(t*9),high:.48,beat:t*2.7,reduced,quality:low?.5:1,shotAge:t,
        introId:phase==='intro'?id:0,lastWin:mask===0?'Pacifist':mask===16383?'Genocide':'Neutral',previousMask:mask,
        variation,reaction:cue?reactionPose(cue,t,reduced):undefined}
      render.info.reset()
      world.camera.zoom=close?1.52:1
      world.camera.updateProjectionMatrix()
      world.render(s)
      const {triangles,calls}=render.info.render
      return {image:canvas.toDataURL('image/jpeg',.965).split(',')[1],triangles,calls,glitch:s.reaction?.glitch||0}
    }
  },low)
  const rows=[]
  async function capture(name,phase,t,id,mask,more={}){
    const {image,...stats}=await page.evaluate(opts=>window.expose(opts),{phase,t,id,mask,...more})
    const data=Buffer.from(image,'base64')
    assert.ok(data.length>2200,name+' immagine vuota')
    assert.equal(errors.length,0,errors.join(' ').slice(0,900))
    if(name){
      await writeFile(dir+'/'+name+'.jpg',data)
      rows.push({name,phase,t,id,mask,...stats})
    }else if(!encoder.stdin.write(data))await once(encoder.stdin,'drain')
  }
  if(!film){
    await capture('entrata','entry',2.52)
    await capture('maschera','entry',6.6)
    await capture('ritorno','replay',1.71,0,11845)
    for(let i=0;i<14;i++){
      const n=String(i+1).padStart(2,'0')
      const s=[6.7,3.8,1.52,4.2,8.35,9.72,7.23,3.39,7.3,8.24,5.75,7.1,7.12,10.05][i]
      await capture('intro-'+n,'intro',s,i,5563)
      await capture('tunnel-'+n,'play',4,i,16383)
      await capture('salva-'+n,'result',.79,i,0)
      await capture('morte-'+n,'result',.95,i,16383)
    }
    await capture('variante','intro',7.9,13,1570,{variation:.73})
    await capture('occhi','entry',7,0,0,{close:true})
    await capture('ago','intro',6.97,0,0,{close:true})
    await capture('lamento','result',1.09,13,0,{close:true})
    await capture('risata','result',.97,13,16383,{close:true})
    await capture('calma','result',.53,13,0,{reduced:true})
    for(const t of [.29,.36,.44,.53,.62,.7,.83])await capture('glitch-'+t,'result',t,9,23)
    for(const [name,mask] of [['Pacifist',0],['Neutral',5871],['Genocide',16383]]){
      for(const t of [2.4,6.8,7.4,8.4,9.65,11,12.35,13.21,15.2,17.9,19.5,21.5,23.75])
        await capture(name+'-'+t,'ending',t,13,mask)
    }
    console.log('Intervallo triangoli',Math.min(...rows.map(x=>x.triangles)),Math.max(...rows.map(x=>x.triangles)),'draw',Math.max(...rows.map(x=>x.calls)))
    console.log('Fotogrammi',rows.length,'glitch max',Math.max(...rows.map(x=>x.glitch)))
    assert.ok(rows.some(x=>x.glitch>0))
    assert.ok(rows.every(x=>x.calls>1&&x.triangles>100))
    await writeFile(dir+'/frames.json',JSON.stringify(rows,null,2))
  }else{
    const fps=24
    encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','-',
      '-an','-vcodec','libx264','-preset','veryfast','-threads','2','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',dir+'/regia.mp4'],{stdio:['pipe','ignore','inherit']})
    for(const [phase,id,mask,duration] of [['entry',0,0,6],['intro',0,0,14],['result',3,0,3.5],['result',6,127,3.5],['ending',13,0,24],['ending',13,5871,24],['ending',13,16383,24],['replay',0,16383,4]]){
      for(let f=0;f<duration*fps;f++)await capture('',phase,f/fps,id,mask,{delta:1/fps})
      console.log(phase,id,mask,duration)
    }
    encoder.stdin.end()
    assert.equal((await once(encoder,'close'))[0],0)
  }
  await page.evaluate(()=>window.dispose())
  assert.deepEqual(errors,[])
}finally{
  encoder?.stdin?.end()
  await browser?.close()
  await server.close()
}
