// Private QA. Only the game canvas and the game's own master bus enter
// MediaRecorder. No real camera, microphone, system audio or media uploads.
import {preview} from 'vite'
import {chromium} from 'playwright'
import {readFile,mkdir,writeFile,appendFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {testHands} from './paths.mjs'
import {probe} from './cutscene-qa.mjs'
const win=process.argv[2]||'Neutral'
const opening=win==='Apertura'
const gallery=win==='Condotta'
const mask={Condotta:1,Apertura:0,Genocide:16383,Pacifist:0,Neutral:8195}[win]
assert.notEqual(mask,undefined)
const root=(process.env.FILM_DIR||'test-results/130/cinema')+'/'+win
assert.match(root,/^test-results\/130\/[\w/-]+$/)
const settings={
  width:Number(process.env.FILM_WIDTH||(gallery?1512:1024)),height:Number(process.env.FILM_HEIGHT||(gallery?868:576)),
  dpr:Number(process.env.FILM_DPR||1),fps:Number(process.env.FILM_FPS||60),
  rate:Number(process.env.FILM_RATE||(gallery?14000000:6600000)),preset:process.env.FILM_PROFILE||'cinema'
}
const {width,height,dpr,fps,rate,preset}=settings
assert.ok(width>=512&&height>=288&&dpr>0&&dpr<=4&&fps>=20&&fps<=120&&rate>=1000000)
assert.ok(['cinema','1','0.75','0.5'].includes(preset))
await mkdir(root,{recursive:true})
const people=JSON.parse(await readFile('src/people.json','utf8'))
const url='http://127.0.0.1:4491/okorfuckyou/'
const server=await preview({build:{outDir:process.env.FILM_DIST||'dist'},preview:{host:'127.0.0.1',port:4491,strictPort:true}})
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
const page=await browser.newPage({viewport:{width,height},hasTouch:false,deviceScaleFactor:dpr})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
page.on('request',req=>{
  if(req.method()!=='GET'||(!req.url().startsWith(url)&&!req.url().startsWith('blob:')&&!req.url().startsWith('data:'))) errors.push('rete esterna')
})
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
let part=0
await page.exposeFunction('savePart',async bytes=>{
  const data=Buffer.from(bytes,'base64')
  if(!part)assert.equal(data.subarray(0,4).toString('hex'),'1a45dfa3','Manca intestazione WebM')
  if(part++)await appendFile(root+'/game.webm',data)
  else await writeFile(root+'/game.webm',data)
})
if(!opening)await page.addInitScript(testHands,true)
await page.addInitScript(probe)
await page.addInitScript(({fps,rate})=>{
  const connect=AudioNode.prototype.connect
  let audio,ctx
  AudioNode.prototype.connect=function(node,...args){
    const val=connect.call(this,node,...args)
    if(!audio&&this instanceof AnalyserNode&&node===this.context.destination){
      ctx=this.context
      audio=ctx.createMediaStreamDestination()
      connect.call(this,audio)
    }
    return val
  }
  window.movie=()=>{
    if(!audio||ctx.state!=='running')throw Error('Master non disponibile')
    const canvas=document.getElementById('world')
    const data=canvas.captureStream(fps)
    data.addTrack(audio.stream.getAudioTracks()[0])
    const recorder=new MediaRecorder(data,{mimeType:'video/webm;codecs=vp8,opus',
      videoBitsPerSecond:rate,audioBitsPerSecond:192000})
    const stamps=[]
    const observer=new MutationObserver(()=>{
      const now=performance.now()
      const {phase,contact,scare}=document.body.dataset
      stamps.push({now,audio:ctx.currentTime,phase,contact,scare})
    })
    observer.observe(document.body,{attributes:true,attributeFilter:['data-phase','data-contact','data-scare']})
    let promise=Promise.resolve()
    recorder.ondataavailable=ev=>{
      if(!ev.data.size)return
      promise=promise.then(()=>new Promise(resolve=>{
        const r=new FileReader()
        r.onload=()=>resolve(window.savePart(r.result.split(',').at(-1)))
        r.readAsDataURL(ev.data)
      }))
    }
    const audioStart=ctx.currentTime,start=performance.now()
    window.cast=[]
    recorder.start(1500)
    window.finishMovie=async()=>{
      const stop=performance.now(),audioStop=ctx.currentTime
      await new Promise(resolve=>{recorder.onstop=resolve;recorder.stop()})
      await promise
      observer.disconnect()
      data.getTracks().forEach(t=>t.stop())
      return {audioStart,start,audioStop,stop,stamps,cast:window.cast,...window.takeImpactMarks(),...window.takeCues()}
    }
  }
},{fps,rate})
// A private, local rehearsal log. The page above either uses testHands or
// stays on the title. No access to production streams or to the actual camera.
if(process.env.FILM_SCORE==='1'){
  const score=[]
  await page.exposeFunction('roll',chunk=>{score.push(...chunk)})
  await page.addInitScript(()=>{
    const samples=[]
    window.takeState=(s,w)=>{
      if(!window.testClock)return
      const {eye,...pose}=s
      samples.push([window.testClock.currentTime,w.canvas.width,w.canvas.height,pose])
      if(samples.length>=90)void window.roll(samples.splice(0))
    }
    window.drain=()=>window.roll(samples.splice(0))
  })
  await page.route(url+'assets/index-*.js',async route=>{
    const response=await route.fetch()
    const src=await response.text()
    const patched=src.replace(/(previousMask:[\w$]+\.take\.previousMask\},)([\w$]+)\.render\(([\w$]+)\)/,
      '$1window.takeState($3,$2),$2.render($3)')
    assert.notEqual(src,patched,'Nessun punto di osservazione')
    await route.fulfill({response,body:patched})
  })
  page.on('close',()=>{})
  globalThis.closeScore=async()=>{
    await page.evaluate(()=>window.drain())
    assert.ok(score.length>160)
    await writeFile(root+'/score.json',JSON.stringify(score))
    console.log('Pose e clock del gioco',score.length)
  }
}
const phase=v=>page.locator('body[data-phase='+v+']').waitFor({timeout:34000})
const palms=async()=>{
  await page.evaluate(()=>window.mode=['open','open'])
  await page.waitForFunction(()=>['Scegli','Fai lo stesso gesto con entrambe le mani'].includes(document.querySelector('#hint').textContent))
}
const pose=(g,pair=false)=>page.evaluate(([g,pair])=>window.mode=[g,pair?g:'open'],[g,pair])
const shot=id=>page.screenshot({path:root+'/'+id+'.jpg',quality:94})
try{
  await page.goto(url)
  await page.locator('#enter:enabled').waitFor()
  if(await page.inputValue('#preset')!==preset)await page.selectOption('#preset',preset,{force:true})
  await writeFile(root+'/settings.json',JSON.stringify(settings))
  if(opening){
    await page.waitForFunction(()=>window.testClock?.state==='running')
    await page.evaluate(()=>window.movie())
    await page.waitForTimeout(11900)
    const data=await page.evaluate(()=>window.finishMovie())
    const build=await page.locator('script[type="module"][src]').first().getAttribute('src')
    await writeFile(root+'/telemetry.json',JSON.stringify({...data,win,errors,build,browser:browser.version()}))
    const joints=data.marks.filter(m=>m.cue.startsWith('rail:joint:'))
    console.log(build,joints.slice(0,8).map(m=>[m.cue,m.asset,(m.at-data.audioStart).toFixed(4)]))
    assert.ok(joints.length>=8&&joints.every(m=>/^v3\/5[234]$/.test(m.asset)))
    assert.deepEqual(joints.slice(0,8).map(m=>m.cue).sort(),[0,1,2,3].flatMap(i=>['rail:joint:'+i+':0','rail:joint:'+i+':1']))
    assert.equal(data.marks.filter(x=>x.cue.startsWith('impact:')).length,0)
    assert.deepEqual(errors,[])
  }else await runGame()
}catch(err){
  console.error(errors.slice(0,6),await page.evaluate(()=>[document.body.dataset.phase,document.getElementById('hint').textContent,document.getElementById('error').textContent]))
  await shot('failed')
  throw err
}finally{
  try{await globalThis.closeScore?.()}finally{await browser.close()}
  await server.httpServer.close()
}

async function runGame(){
  if(win==='Genocide')await page.waitForTimeout(6200)
  await page.click('#enter')
  await page.getByText('RIPROVA',{exact:true}).waitFor()
  await page.waitForFunction(()=>window.tracks[0]?.readyState==='ended')
  await page.click('#enter')
  await phase('menu')
  await palms()
  await pose('yes')
  await phase('intro')
  await pose('open',true)
  // Capture both extreme routes in full, including the first dilemma.
  if(win!=='Neutral'&&!gallery)await page.evaluate(()=>window.movie())
  console.log(browser.version(),win,mask)
  for(const [i,p]of people.entries()){
    await phase('play')
    await palms()
    if(gallery&&i===1){
      await page.evaluate(()=>window.movie())
      await page.waitForTimeout(10400)
    }
    if(i===1||i===2||i===11)await shot('fase-'+(i+1))
    if(gallery&&i===2){
      await page.waitForTimeout(7200)
      await phase('play')
      const data=await page.evaluate(()=>window.finishMovie())
      const build=await page.locator('script[type="module"][src]').first().getAttribute('src')
      await writeFile(root+'/telemetry.json',JSON.stringify({...data,win,errors,build,browser:browser.version()}))
      const fired=data.marks.filter(m=>m.time>data.start&&m.time<data.stop)
      const joints=fired.filter(m=>m.cue.startsWith('rail:joint:'))
      const passes=Array.from({length:4},(_,cart)=>[0,1].map(axle=>joints.filter(m=>m.cue==='rail:joint:'+cart+':'+axle).length))
      console.log(build,'Condotta e Ascensore',(data.stop-data.start)/1000,'s',passes,'passaggi',joints.length)
      assert.ok(passes.flat().every(n=>n>10))
      assert.ok(joints.every(m=>/^v3\/5[234]$/.test(m.asset)))
      assert.equal(fired.filter(x=>x.cue.startsWith('impact:')).length,0)
      assert.deepEqual(data.stamps.map(m=>m.phase),['result','play'])
      assert.deepEqual(errors,[])
      return
    }
    if(win==='Neutral'&&i===12)await page.evaluate(()=>window.movie())
    const kill=!!(mask&1<<i)
    await pose(p.yesSaves!==kill?'yes':'no',p.pair)
    await phase('result')
    assert.ok((await page.textContent('#scene')).includes(kill?p.dead:p.alive))
    console.log(win,i+1,p.name,kill?'muore':'vive')
    await pose('open',true)
  }
  await phase('ending')
  // During the final narrowing record one gesture, a complete tracking
  // dropout and the return of both neutral palms. Never change the clock.
  if(win==='Neutral')await page.evaluate(()=>{
    for(const [ms,hands]of [[19500,['no']],[21100,[]],[22400,['open','open']]]){
      setTimeout(()=>{
        if(document.body.dataset.phase!=='ending')return
        window.mode=hands
        window.cast.push({hands,time:performance.now(),at:window.testClock.currentTime})
      },ms)
    }
  })
  for(const i of [1,2,3,4]){
    await page.locator('#scene small').filter({hasText:i+' di 4'}).waitFor()
    await page.waitForTimeout(1600)
    await shot('parte-'+i)
  }
  await phase('replay')
  await page.waitForTimeout(4450)
  const data=await page.evaluate(()=>window.finishMovie())
  const build=await page.locator('script[type="module"][src]').first().getAttribute('src')
  await writeFile(root+'/telemetry.json',JSON.stringify({...data,mask,win,errors,build,browser:browser.version()}))
  console.log('Build',build,'sintesi di riserva',data.marks.filter(x=>x.asset?.startsWith('model:')).length)
  const expected=win==='Genocide'?['bite','eye','fall','plate','reverse']:win==='Neutral'?['bite','double']:['palms']
  const order=data.stamps.filter(x=>x.contact).map(x=>x.contact).filter((x,i,a)=>a[i-1]!==x)
  assert.deepEqual(order,expected)
  const hits=data.marks.filter(x=>x.cue.startsWith('impact:'))
  assert.deepEqual(hits.map(x=>x.cue.slice(7)),expected)
  assert.ok(hits.every(x=>x.asset.startsWith('v3/')&&(x.stop===undefined||x.stop>x.at)))
  if(win==='Neutral')assert.deepEqual(data.cast.map(event=>event.hands.length),[1,0,2])
  assert.equal(data.labels.length,14)
  assert.equal(data.sounds.filter(x=>x.loop).length,1)
  assert.equal(data.sounds.filter(x=>!x.loop).length,14)
  if(win==='Neutral')assert.ok(data.stamps.some(x=>x.scare==='calm'))
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('okorfuckyou.corse.v1')).lost),mask)
  await palms()
  await pose('no')
  await phase('entry')
  assert.deepEqual(errors,[])
  console.log('Concluso',win,part,'blocchi',order,(data.stop-data.start)/1000,'s')
}
