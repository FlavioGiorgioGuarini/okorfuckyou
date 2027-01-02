// Standalone recovery QA. No game files are patched. An isolated Chrome context
// supplies a silent synthetic video track and fake tracker messages. The Vite
// modules, animation clock, renderer, WebGL loss and Web Audio remain real.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {testHands} from './paths.mjs'
import {activeRoster,checkPrompt,memory as readMemory} from './roster-qa.mjs'
import {probe} from './cutscene-qa.mjs'

// Optional, independent runs. Keep the existing pre-impact WebGL recovery
// scenario intact. Use --s3=contatto or --s3=uscita to isolate camera loss.
const edge=process.argv.find(arg=>arg.startsWith('--s3='))?.slice(5)
if(edge!==undefined)assert.ok(['contatto','uscita'].includes(edge),'Usa --s3=contatto o --s3=uscita')
const quick=Boolean(edge)||process.argv.includes('--solo-assalto')
const dir=resolve('test-results/202/'+(edge?'recovery-s3-'+edge:quick?'recovery-assalto':'recovery'))
const port=4629,base='http://127.0.0.1:'+port+'/okorfuckyou/'
const viewport={width:704,height:396}
// Boot now waits for all assets, their integrity checks, decode and shader
// warm-up. Keep the much shorter interaction deadlines once ENTRA is ready.
const bootTimeout=150000
const report={begin:new Date().toISOString(),base,viewport,quick,preset:'Leggera',targetFPS:30,
  edge,
  webgl:'WebGL 2, loss via WEBGL_lose_context',platform:process.platform,
  simulation:'Synthetic canvas video + testHands(true). No physical device or ML model. Permission timeout shortened to 700 ms on the first attempt only.',
  tests:[],errors:[]}

function syntheticPermission(originalTimer){
  // testHands shortens a 45s watchdog. Asset downloads now use that same
  // duration, so only shorten the very first camera prompt in calibration.
  window.setTimeout=(fn,n,...args)=>originalTimer(fn,
    n===45000&&!window.tracks.length&&document.body?.dataset.phase==='calibration'?700:n,...args)
  const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  window.permits=[]
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async config=>{
    window.permits.push({audio:config.audio,video:Boolean(config.video),time:performance.now(),
      triggeredIn:document.body.dataset.phase})
    if(window.denyOnce){
      window.denyOnce=false
      throw new DOMException('Denied in QA','NotAllowedError')
    }
    return capture(config)
  }})
}

async function observeWorld(){
  const [{World},{attackAt}]=await Promise.all([import('./src/world.ts'),import('./src/art/attack.ts')])
  const draw=World.prototype.render
  const gl=document.querySelector('#world').getContext('webgl2')
  const lose=gl.getExtension('WEBGL_lose_context')
  const data=window.recovery={events:[],segments:[],phases:[],frames:0,lossAvailable:Boolean(lose),
    pending:false,lost:false,restored:false,postRestoreFrames:0,disconnect:false}
  window.recoverContext=()=>lose?.restoreContext()
  const rnd=v=>+v.toFixed(5)
  function log(name,extra={}){
    data.events.push({name,now:performance.now(),audio:window.testClock?.currentTime,...extra})
  }
  const element=document.querySelector('#world')
  element.addEventListener('webglcontextlost',()=>{log('webglcontextlost');data.lost=true})
  element.addEventListener('webglcontextrestored',()=>{log('webglcontextrestored');data.restored=true})
  const observer=new MutationObserver(()=>{
    const {phase,scare}=document.body.dataset
    if(phase!==data.phases.at(-1)?.phase)data.phases.push({phase,scare,time:performance.now()})
  })
  observer.observe(document.body,{attributes:true,attributeFilter:['data-phase']})
  World.prototype.render=function(state){
    const value=draw.call(this,state)
    const now=performance.now()
    const {phase,stage,deaths,shotAge,event:e}=state
    data.frames++
    if(phase==='scare'){
      const at=rnd(e.age)
      const marker={at,key:e.key,kind:e.kind,reduced:e.reduced,deaths,stage,impact:rnd(e.impact)}
      if(!data.lastPhaseScare)log('scare-start',marker)
      if(!data.contact&&e.age>=e.impact){data.contact=true;log('contact',marker)}
      if(data.pending&&e.kind==='bite'&&e.age>=.063){
        data.pending=false
        if(lose){
          queueMicrotask(()=>{log('lose-request',marker);lose.loseContext()})
        }else data.restored=true
      }
      // Restore may include a warm-up draw behind the pause overlay. Log it
      // separately. Stop the synthetic camera only once playback has resumed.
      if(data.restored&&!data.warmed&&document.querySelector('#graphics').hidden===false){
        log('warm-draw',marker)
        data.warmed=true
      }
      if(data.restored&&!data.disconnect&&!data.pending&&document.querySelector('#graphics').hidden&&window.testClock?.state==='running'){
        if(++data.postRestoreFrames===1)log('post-restore',marker)
        if(data.postRestoreFrames===2){
          data.disconnect=true
          setTimeout(()=>{
            log('disconnect-request',marker)
            const track=window.tracks.at(-1)
            track.stop()
            // stop() called by the owner does not dispatch the device-ended
            // signal. Supply the same event a detached camera would produce.
            track.dispatchEvent(new Event('ended'))
          },0)
        }
      }
    }
    data.lastPhaseScare=phase==='scare'
    const sample=data.active
    if(!sample||sample.phase!==phase)return value
    const a=state.strike??attackAt(state)
    const ms=sample.last===undefined?0:now-sample.last
    if(ms>0)sample.intervals.push(ms)
    sample.last=now
    sample.firstAge??=shotAge
    sample.lastAge=shotAge
    sample.count++
    if(e)sample.cued++
    if(a.drive>.001||a.taut>.5||a.rattle!==0)sample.rushes++
    sample.drive=Math.max(a.drive,sample.drive)
    sample.strength=Math.max(a.strength,sample.strength)
    sample.taut=Math.max(a.taut,sample.taut)
    sample.nearest=Math.max(sample.nearest,this.mask.position.z)
    if(a.drive<-.02)sample.preparations++
    if(sample.deaths!==deaths||sample.stage!==stage)sample.choices++
    return value
  }
  window.beginHold=(phase)=>{
    const data=window.recovery
    data.segments.push(data.active={phase,at:performance.now(),count:0,cued:0,rushes:0,drive:0,
      strength:0,taut:0,nearest:-Infinity,preparations:0,intervals:[],deaths:0,stage:0,choices:0})
  }
  window.finishHold=()=>{
    const sample=window.recovery.active
    window.recovery.active=null
    const {at,last,intervals,...rest}=sample
    const times=intervals.slice().sort((a,b)=>a-b)
    const seconds=(last-at)/1000
    return {...rest,seconds:rnd(seconds),elapsed:rnd(sample.lastAge-sample.firstAge),
      fps:rnd(1000*times.length/(intervals.reduce((x,y)=>x+y,0))),
      p95ms:rnd(times[Math.floor(.95*times.length)]),maxms:rnd(times.at(-1))}
  }
}

// Inspect the game's own event cursor and the post-gain PCM from each bite.
// The analyser's output is silent, and never reads the camera or a microphone.
async function observeEdge(edge){
  const [{World},{Sound},{Sequence}]=await Promise.all([
    import('./src/world.ts'),import('./src/audio.ts'),import('./src/events.ts')
  ])
  const d=window.recovery.edge={mode:edge,frames:[],consumed:[],audio:[],choices:[]}
  const sample=Sequence.prototype.sample
  let cursor
  Sequence.prototype.sample=function(age){
    const key=this.event?.key
    const was=this.consumed.has(key)
    const value=sample.call(this,age)
    if(value?.kind==='bite'){
      cursor=this.age
      if(!was&&this.consumed.has(key))d.consumed.push({key,age:value.age})
      // change('scare', true) restores the cursor before the next game tick.
      if(d.request&&!d.resume)d.resume={key,cursor,age:value.age,raw:age}
    }
    return value
  }
  const event=Sound.prototype.event
  const seen=new WeakSet()
  Sound.prototype.event=function(frame){
    const value=event.call(this,frame)
    if(frame.kind!=='bite')return value
    for(const [source,gain] of this.voices){
      if(source.cue!=='impact:bite'||seen.has(source))continue
      seen.add(source)
      const ctx=source.context,meter=ctx.createAnalyser(),mute=ctx.createGain()
      meter.fftSize=8192
      mute.gain.value=0
      gain.connect(meter).connect(mute).connect(ctx.destination)
      const pcm=new Float32Array(meter.fftSize)
      const row={key:frame.key,asset:source.asset,peak:0,ended:false}
      d.audio.push(row)
      function read(){
        if(ctx.state!=='running')return
        meter.getFloatTimeDomainData(pcm)
        for(let i=0;i<pcm.length;i++)row.peak=Math.max(row.peak,Math.abs(pcm[i]))
        if(row.peak>.001)row.detectedAt??=ctx.currentTime
      }
      const timer=setInterval(read,22)
      source.addEventListener('ended',()=>{
        read()
        clearInterval(timer)
        row.ended=true
        row.endAt=ctx.currentTime
        gain.disconnect(meter)
        meter.disconnect()
        mute.disconnect()
      },{once:true})
    }
    return value
  }
  const draw=World.prototype.render
  World.prototype.render=function(state){
    const value=draw.call(this,state)
    const {phase,event:e,stage,deaths,time}=state
    if(phase==='result'&&d.choices.at(-1)?.stage!==stage)d.choices.push({stage,deaths})
    if(phase!=='scare'||e?.kind!=='bite')return value
    const row={key:e.key,age:e.age,cursor,raw:state.shotAge,impact:e.impact,time,stage,deaths,
      audio:window.testClock.currentTime,frame:window.recovery.frames}
    d.frames.push(row)
    if(d.request){
      if(!d.firstDraw){
        d.firstDraw=row
        // Hold two valid votes through the end of S3. Neither hand releases
        // at the start of the next question until the test explicitly says so.
        window.mode=['yes','yes']
      }
    }else if(edge==='contatto'?e.age===e.impact:e.age>=e.impact+.39){
      d.request=row
      // Microtask after the completed draw, before any subsequent frame.
      queueMicrotask(()=>{
        const track=window.tracks.at(-1)
        track.stop()
        track.dispatchEvent(new Event('ended'))
      })
    }
    return value
  }
}

const snap=page=>page.evaluate(()=>({
  phase:document.body.dataset.phase,chapter:document.querySelector('#chapter').textContent,
  notice:document.querySelector('#error').textContent,action:document.querySelector('#enter').textContent.trim(),
  blocked:document.querySelector('#enter').disabled,counter:document.querySelector('#counter').textContent,
  hint:document.querySelector('#hint').textContent,workers:window.workers,tracks:window.tracks.map(t=>t.readyState),
  loading:!document.querySelector('#admission').hidden,retry:!document.querySelector('#retry').hidden,
  procedure:document.querySelector('#procedure').textContent,instruction:document.querySelector('#instruction').textContent,
  progress:Number(document.querySelector('#measure').getAttribute('aria-valuenow')),
  state:window.testClock?.state,audio:window.testClock?.currentTime,
  dimensions:[document.querySelector('#world').width,document.querySelector('#world').height],
  frames:window.recovery?.frames,permits:window.permits,events:window.recovery?.events,phases:window.recovery?.phases,
  memory:localStorage.getItem('okorfuckyou.corse.v2')
}))
const show=(page,hands)=>page.evaluate(list=>window.mode=list,hands)
const phase=(page,expected,timeout=14000)=>page.waitForFunction(value=>document.body.dataset.phase===value,expected,{timeout})
const capture=(page,file)=>page.screenshot({path:dir+'/'+file+'.jpg',type:'jpeg',quality:90,timeout:8500})
const save=()=>writeFile(dir+'/recupero.json',JSON.stringify(report,null,2))
async function check(name,details){
  report.tests.push({name,ok:true,at:new Date().toISOString(),...details})
  console.log('OK',name)
  await save()
}
const release=async page=>{
  await show(page,['open','open'])
  await page.waitForFunction(()=>['Scegli','Fai lo stesso gesto con entrambe le mani'].includes(document.querySelector('#hint').textContent))
}
const stopped=(record)=>{
  assert.equal(record.workers,0)
  assert.ok(record.tracks.length>0&&record.tracks.every(t=>t==='ended'))
  assert.ok(record.permits.every(v=>v.audio===false&&v.video&&v.triggeredIn==='calibration'))
}

async function hold(page,expected){
  await phase(page,expected)
  const before=await snap(page)
  await page.evaluate(observed=>window.beginHold(observed),expected)
  await page.waitForFunction(()=>{
    const d=window.recovery.active
    return d.last-d.at>45010&&d.lastAge-d.firstAge>=45
  },undefined,{timeout:85000,polling:230})
  const summary=await page.evaluate(()=>window.finishHold())
  const after=await snap(page)
  const marks=await page.evaluate(()=>window.takeImpactMarks().marks.filter(m=>m.cue.startsWith('impact:')))
  assert.equal(after.phase,expected)
  assert.equal(summary.cued+summary.rushes+summary.choices+marks.length,0)
  assert.equal(before.counter,after.counter)
  assert.equal(before.memory,after.memory)
  if(expected==='entry')assert.equal(after.permits.length,0)
  if(expected==='play'||expected==='entry')assert.ok(summary.preparations>0)
  await capture(page,'attesa-'+expected)
  await check('45 s '+expected,{summary,after})
}

async function open(browser,name,blocked=false){
  const ctx=await browser.newContext({hasTouch:true,viewport,permissions:[],serviceWorkers:'block'})
  const page=await ctx.newPage()
  page.setDefaultTimeout(10500)
  const faults=[],missing=[],glbs=[[],[],[]]
  let attempt=0
  let releaseModels
  const gate=new Promise(res=>{releaseModels=res})
  page.on('pageerror',err=>faults.push('pageerror '+err.message.slice(0,320)))
  page.on('response',resp=>{
    if(resp.status()>=400)missing.push({asset:new URL(resp.url()).pathname,status:resp.status()})
  })
  page.on('console',msg=>{
    if(msg.type()==='error'){
      const message=msg.text().slice(-460)
      if(!blocked||!/(404|Modello del volto non disponibile)/.test(message))faults.push(message)
    }
  })
  await page.route('**/*',async route=>{
    const url=route.request().url()
    if(url.startsWith('data:')||url.startsWith('blob:'))return route.continue()
    if(!url.startsWith(base)||route.request().method()!=='GET'){
      faults.push('Unexpected request '+new URL(url).pathname)
      return route.abort()
    }
    const model=blocked&&url.match(/\/art\/v3\/volto-([012])\.glb(?:\?|$)/)
    if(model){
      const lod=Number(model[1]),deny=attempt===0||(attempt===1&&lod===2)
      glbs[attempt].push({lod,deny})
      if(attempt===0)await gate
      if(deny)return route.fulfill({status:404,body:'Intentional model failure'})
    }
    return route.continue()
  })
  await page.addInitScript({content:'(()=>{('+probe.toString()+')();const timer=window.setTimeout.bind(window);('+
    testHands.toString()+')(true);('+syntheticPermission.toString()+')(timer)})()'})
  await page.goto(base,{waitUntil:'domcontentloaded'})
  if(!blocked){
    await page.locator('#enter:enabled').waitFor({timeout:bootTimeout})
    await page.evaluate(observeWorld)
    if(edge)await page.evaluate(observeEdge,edge)
    await page.waitForFunction(()=>window.recovery.frames>1)
    await page.locator('#mixer summary').click()
    await page.selectOption('#preset','0.5')
    await page.locator('#mixer summary').click()
  }
  const retry=async()=>{
    attempt++
    await Promise.all([page.waitForEvent('domcontentloaded'),page.click('#retry')])
  }
  return {page,glbs,missing,retry,releaseModels,close:async()=>{
    report[name]={faults,missing}
    await ctx.close()
    assert.deepEqual(faults,[])
    if(!blocked)assert.deepEqual(missing,[])
  }}
}

async function late(page){
  await page.click('#enter')
  await page.getByText('RIPROVA',{exact:true}).waitFor()
  await page.waitForFunction(()=>window.tracks[0]?.readyState==='ended')
  const result=await snap(page)
  stopped(result)
  assert.match(result.notice,/non ha risposto/i)
  await check('Permesso tardivo, traccia chiusa',{result})
}

async function missingModels(browser){
  const job=await open(browser,'models',true)
  const {page,glbs,missing,retry,releaseModels}=job
  const admission=async()=>{
    const state=await snap(page)
    assert.equal(state.phase,'entry')
    assert.deepEqual(state.permits,[])
    assert.deepEqual(state.tracks,[])
    assert.equal(state.memory,null)
    assert.equal(state.action,state.blocked?'CARICAMENTO':'ENTRA')
    assert.equal(state.loading,state.blocked)
    assert.equal(state.progress===100,!state.blocked)
    return state
  }
  const interrupted=async()=>{
    await page.locator('#retry').waitFor({state:'visible',timeout:bootTimeout})
    const state=await admission()
    assert.ok(state.blocked&&state.retry)
    assert.equal(state.procedure,'Caricamento interrotto')
    assert.match(state.instruction,/riprova/i)
    assert.equal(state.workers,0)
    return state
  }
  const cachedModels=()=>page.evaluate(async()=>{
    const cache=await caches.open('okorfuckyou-resources-v1')
    return (await cache.keys()).flatMap(req=>{
      const url=new URL(req.url),lod=url.pathname.match(/\/art\/v3\/volto-([012])\.glb$/)
      return lod&&url.searchParams.has('revision')?[Number(lod[1])]:[]
    }).sort()
  })
  try{
    await page.waitForFunction(()=>window.workers===1,undefined,{timeout:bootTimeout})
    const before=await admission()
    assert.ok(before.blocked&&!before.retry)
    releaseModels()
    const after=await interrupted()
    assert.deepEqual(glbs[0].map(r=>r.lod).sort(),[0,0,0,1,1,1,2,2,2])
    assert.deepEqual(await cachedModels(),[])
    await page.waitForTimeout(410)
    assert.equal((await admission()).progress,after.progress)
    await capture(page,'avvio-senza-modelli')
    await check('Tre GLB mancanti prima di ENTRA, nessuna richiesta alla webcam',{before,after,assets:glbs[0]})

    // Restore two levels. A usable high-detail face must not mask a
    // missing low-detail model or advance the loader to 100%.
    await retry()
    const partial=await interrupted()
    assert.deepEqual(glbs[1].map(r=>r.lod).sort(),[0,1,2,2,2])
    const cached=await cachedModels()
    assert.deepEqual(cached,[0,1])
    assert.equal(missing.length,12)
    assert.ok(missing.every(r=>r.status===404&&/\/art\/v3\/volto-[012]\.glb$/.test(r.asset)))
    await capture(page,'avvio-modello-mancante')
    await check('Un solo GLB ancora assente, due livelli verificati in cache',{partial,cached,assets:glbs[1]})

    await retry()
    await page.locator('#enter:enabled').waitFor({timeout:bootTimeout})
    const restored=await admission()
    assert.ok(!restored.blocked&&!restored.retry)
    assert.equal(restored.workers,1)
    assert.equal(restored.procedure,'Tutto pronto')
    assert.equal(missing.length,12)
    assert.deepEqual(glbs[2],[{lod:2,deny:false}])
    assert.deepEqual(await cachedModels(),[0,1,2])
    await capture(page,'avvio-ripristinato')
    await check('Recupero selettivo del solo GLB mancante prima di ENTRA',{restored,assets:glbs[2]})
  }finally{releaseModels();await job.close()}
}

async function pausePartial(page){
  await release(page)
  await show(page,['yes'])
  await page.waitForFunction(()=>document.querySelector('#hint').textContent.includes('mantieni'))
  const before=await snap(page)
  await page.setViewportSize({width:396,height:704})
  await page.locator('#rotate').waitFor()
  await page.waitForFunction(()=>window.testClock?.state==='suspended')
  const frozen=await snap(page)
  await page.waitForTimeout(610)
  const delayed=await snap(page)
  assert.equal(delayed.audio,frozen.audio)
  assert.equal(delayed.frames,frozen.frames)
  await page.setViewportSize(viewport)
  await page.locator('#rotate').waitFor({state:'hidden'})
  await page.waitForFunction(()=>window.testClock.state==='running')
  await page.waitForTimeout(830)
  const after=await snap(page)
  assert.equal(after.phase,'play')
  assert.equal(after.counter,before.counter)
  assert.match(after.hint,/Riapri/)
  assert.equal(after.memory,before.memory)
  await check('Rotazione a voto parziale, gesto trattenuto respinto',{before,frozen,after})
}

async function interruptedAttack(page){
  const people=await activeRoster(page)
  for(const [index,p] of people.slice(0,3).entries()){
    await phase(page,'play')
    await checkPrompt(page,p)
    await release(page)
    if(index===2)await page.evaluate(()=>window.recovery.pending=true)
    const vote=p.yesSaves?'no':'yes'
    await show(page,p.pair?[vote,vote]:[vote,'open'])
    await phase(page,'result')
    assert.ok((await page.textContent('#scene')).includes(p.dead))
    assert.ok((await page.textContent('#counter')).includes('0'+(index+1)+' MORTI'))
  }
  const available=await page.evaluate(()=>window.recovery.lossAvailable)
  if(available){
    await page.locator('#graphics').waitFor()
    await page.waitForFunction(()=>window.testClock.state==='suspended')
    const before=await snap(page)
    assert.equal(before.phase,'scare')
    await page.waitForTimeout(813)
    const after=await snap(page)
    assert.equal(after.frames,before.frames)
    assert.equal(after.audio,before.audio)
    await capture(page,'interruzione-webgl')
    await page.evaluate(()=>window.recoverContext())
    await page.locator('#graphics').waitFor({state:'hidden'})
    await check('Perdita del contesto WebGL prima del morso e ripristino',{before,after})
  }else throw Error('WEBGL_lose_context non disponibile')
  await page.getByText('RIPROVA',{exact:true}).waitFor()
  await page.waitForFunction(()=>window.testClock.state==='suspended')
  const frozen=await snap(page)
  stopped(frozen)
  assert.ok(frozen.events.some(e=>e.name==='post-restore'))
  const request=frozen.events.find(e=>e.name==='disconnect-request')
  assert.ok(request)
  assert.ok(request.at<request.impact)
  await page.waitForTimeout(744)
  assert.equal((await snap(page)).audio,frozen.audio)
  await capture(page,'webcam-interrotta')
  await page.check('#calm')
  await show(page,['open','open'])
  await page.click('#enter')
  await page.waitForFunction(()=>window.recovery.events.filter(e=>e.name==='scare-start').length===2)
  await page.waitForFunction(()=>window.recovery.contact)
  await phase(page,'play')
  await page.waitForTimeout(245)
  const restored=await snap(page)
  const {marks,poses}=await page.evaluate(()=>window.takeImpactMarks())
  const attacks=marks.filter(e=>e.cue.startsWith('impact:'))
  const impacts=restored.events.filter(e=>e.name==='contact')
  const starts=restored.events.filter(e=>e.name==='scare-start')
  const bite=poses.find(v=>v.contact==='bite')
  assert.equal(impacts.length,1)
  assert.equal(starts.length,2)
  assert.equal(starts[0].key,starts[1].key)
  assert.ok(starts[1].reduced)
  assert.equal(starts[0].reduced,false)
  assert.ok(starts[1].at>=request.at-.055&&starts[1].at<=request.at+.16)
  assert.equal(impacts[0].kind,'bite')
  assert.equal(impacts[0].key,request.key)
  assert.equal(impacts[0].deaths,3)
  assert.ok(bite)
  assert.equal(restored.memory,frozen.memory)
  assert.deepEqual(attacks.map(a=>a.cue),['impact:bite'])
  assert.match(restored.counter,/03 MORTI/)
  assert.match(restored.chapter,/04 \/ 15/)
  assert.equal(restored.workers,1)
  assert.equal(restored.tracks.filter(t=>t==='live').length,1)
  const post=restored.events.find(e=>e.name==='post-restore')
  const restoredGL=restored.events.find(e=>e.name==='webglcontextrestored')
  const delta=(bite.audio-attacks[0].at)*1000
  report.sync={
    toleranceMs:1000/report.targetFPS,
    clock:'Web Audio currentTime sampled at WebGL draw, not physical monitor or speaker latency',
    restoreToFirstDrawMs:post.now-restoredGL.now,
    audioAdvanceToFirstDrawMs:1000*(post.audio-restoredGL.audio),
    expectedAudio:attacks[0].at,
    contactAudio:bite.audio,
    offsetMs:delta,
    ok:Math.abs(delta)<=1000/report.targetFPS
  }
  console.log('Ripresa WebGL',report.sync)
  await capture(page,'ripresa-quarta-persona')
  await check('Disconnessione e nuova calibrazione nello stesso assalto. Un solo contatto e un solo suono prenotato',
    {frozen,restored,attacks,firstContact:bite,poseAudioOffsetMs:(bite.audio-attacks[0].at)*1000})
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  await page.waitForFunction(()=>window.testClock.state==='suspended')
  const end=await snap(page)
  stopped(end)
  await check('pagehide simulato, nessuna traccia o worker rimasti attivi',{end})
  assert.ok(report.sync.ok,'Contatto fuori sincronia dopo il ripristino. Scarto '+delta.toFixed(2)+' ms, tolleranza '+report.sync.toleranceMs.toFixed(2)+' ms')
  await check('Morso entro un fotogramma dal transiente audio dopo il ripristino',{sync:report.sync})
}

async function interruptedEdge(page){
  const inspect=()=>page.evaluate(()=>window.recovery.edge)
  const people=await activeRoster(page)
  for(const [index,p] of people.slice(0,3).entries()){
    await phase(page,'play')
    await checkPrompt(page,p)
    await release(page)
    const vote=p.yesSaves?'no':'yes'
    await show(page,p.pair?[vote,vote]:[vote,'open'])
    await phase(page,'result')
    assert.ok((await page.textContent('#scene')).includes(p.dead))
    assert.match(await page.textContent('#counter'),new RegExp('0'+(index+1)+' MORTI'))
  }
  const third=await snap(page)
  const {draft}=await readMemory(page)
  assert.equal(draft.answers.length,3)
  assert.deepEqual(draft.ids,people.map(p=>p.id))
  await page.getByText('RIPROVA',{exact:true}).waitFor()
  await page.waitForFunction(()=>window.testClock.state==='suspended')
  const frozen=await snap(page),initial=await inspect()
  const {request}=initial
  assert.ok(request)
  assert.equal(frozen.phase,'entry')
  stopped(frozen)
  assert.deepEqual(initial.frames.at(-1),request)
  if(edge==='contatto')assert.equal(request.age,request.impact)
  else assert.ok(request.age>=request.impact+.39&&request.age<request.impact+1.06)
  assert.equal(request.stage,2)
  assert.equal(request.deaths,3)
  await page.waitForTimeout(800)
  const held=await snap(page)
  assert.equal(held.audio,frozen.audio)
  assert.equal(held.memory,third.memory)
  // The retry overlay may render, but the attack cursor must stay frozen.
  assert.deepEqual((await inspect()).frames,initial.frames)
  await capture(page,'webcam-sospesa')
  await show(page,['yes','yes'])
  await page.click('#enter')
  await phase(page,'calibration')
  await page.waitForFunction(()=>document.querySelector('#hint').textContent.includes('Mostra entrambi i palmi'))
  await page.waitForTimeout(860)
  const guarded=await snap(page)
  assert.equal(guarded.phase,'calibration')
  assert.equal(guarded.audio,frozen.audio)
  assert.deepEqual((await inspect()).frames,initial.frames)
  await show(page,['open','open'])
  await page.waitForFunction(()=>Boolean(window.recovery.edge.firstDraw))
  await phase(page,'play')
  // Longer than the hardest vote. Two YES hands alone must never vote here.
  await page.waitForTimeout(1030)
  const locked=await snap(page)
  assert.equal(locked.phase,'play')
  assert.match(locked.hint,/Riapri/)
  assert.equal(locked.state,'running')
  assert.equal(locked.workers,1)
  assert.equal(locked.tracks.filter(t=>t==='live').length,1)
  assert.equal(locked.permits.length,frozen.permits.length+1)
  assert.equal(locked.memory,third.memory)
  assert.match(locked.chapter,/04 \/ 15/)
  assert.match(locked.counter,/03 MORTI/)
  await capture(page,'voto-trattenuto')
  await release(page)
  const ready=await snap(page)
  assert.equal(ready.phase,'play')
  assert.equal(ready.counter,locked.counter)
  assert.equal(ready.memory,third.memory)
  const audit=await inspect()
  const {marks,poses}=await page.evaluate(()=>window.takeImpactMarks())
  const hits=marks.filter(e=>e.cue.startsWith('impact:'))
  const contacts=poses.filter(p=>p.contact==='bite')
  await writeFile(dir+'/s3.json',JSON.stringify({audit,hits,contacts},null,2))
  const {resume,firstDraw}=audit
  assert.equal(resume.key,request.key)
  assert.equal(resume.cursor,request.cursor,'Cursore cambiato durante la pausa')
  assert.ok(Math.abs(resume.age-request.age)<1e-6,'Posa non conservata alla ricalibrazione')
  assert.equal(resume.raw,request.raw)
  assert.ok(firstDraw.age>=request.age-1e-6&&firstDraw.age-request.age<=.14)
  assert.ok(audit.frames.every((f,i)=>f.stage===2&&f.deaths===3&&f.key===request.key&&
    (i===0||f.age>=audit.frames[i-1].age-1e-6)))
  assert.equal(ready.events.filter(e=>e.name==='scare-start').length,2)
  assert.equal(ready.phases.filter(p=>p.phase==='result').length,3)
  assert.deepEqual(audit.choices,[0,1,2].map(stage=>({stage,deaths:stage+1})))
  assert.deepEqual(audit.consumed,[{key:request.key,age:request.impact}])
  assert.ok(contacts.length>0)
  assert.deepEqual(hits.map(h=>h.cue),['impact:bite'])
  assert.ok(hits[0].stop===undefined||hits[0].stop>hits[0].at)
  assert.equal(audit.audio.length,1)
  const emission=audit.audio[0]
  assert.ok(emission.ended&&emission.peak>.001&&emission.detectedAt>=hits[0].at)
  assert.equal(emission.key,request.key)
  assert.equal(emission.asset,hits[0].asset)
  assert.ok(!emission.asset.startsWith('model:'))
  await check('S3 '+edge+' · posa ferma, un solo impatto misurato e riapertura dei palmi',
    {request,resume,firstDraw,emission,trigger:hits[0],choices:audit.choices,
      pauseAdvanceMs:1000*(guarded.audio-frozen.audio),fourth:{locked:locked.hint,released:ready.hint}})
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  await page.waitForFunction(()=>window.testClock.state==='suspended')
  stopped(await snap(page))
}

async function actual(browser){
  const job=await open(browser,'recovery')
  const {page}=job
  try{
    if(!quick)await hold(page,'entry')
    await late(page)
    if(!quick){
      await page.evaluate(()=>window.denyOnce=true)
      await page.click('#enter')
      await page.locator('#error').getByText(/Webcam bloccata/).waitFor()
      const denied=await snap(page)
      assert.equal(denied.phase,'entry')
      assert.equal(denied.tracks.length,1)
      stopped(denied)
      await check('Diniego simulato, RIPROVA disponibile',{denied})
      await page.click('#enter')
      await phase(page,'menu')
      await release(page)
      await hold(page,'menu')
      await show(page,['yes','no'])
      await page.locator('#hint').filter({hasText:/Gesti discordanti|Gesto incerto|Mani sovrapposte|separa le mani/}).waitFor()
      console.log('Discordanza bloccata',await page.textContent('#hint'))
      await page.waitForTimeout(815)
      await show(page,[])
      await page.getByText('Mani fuori campo',{exact:true}).waitFor()
      assert.equal((await snap(page)).phase,'menu')
      await release(page)
      await show(page,['no','open'])
      await phase(page,'entry')
      const exit=await snap(page)
      stopped(exit)
      await check('Gesti discordanti, perdita delle mani e uscita dal menu',{exit})
    }
    await show(page,['open','open'])
    await page.click('#enter')
    await phase(page,'menu')
    await release(page)
    await show(page,['yes','open'])
    await phase(page,'intro')
    await show(page,['open','open'])
    await phase(page,'play',25500)
    await release(page)
    if(!quick){
      await hold(page,'play')
      await pausePartial(page)
    }
    if(edge)await interruptedEdge(page)
    else await interruptedAttack(page)
  }finally{await job.close()}
}

await mkdir(dir,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null,open:false},
  logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',headless:true})
  report.browser=browser.version()
  for(const scenario of (quick?[actual]:[missingModels,actual])){
    try{await scenario(browser)}
    catch(e){
      console.error(scenario.name,e.message)
      report.errors.push({scenario:scenario.name,message:e.message.slice(0,650),location:e.stack?.split('\n').find(row=>row.includes('recovery-qa'))?.split('recovery-qa.mjs').pop()})
      process.exitCode=1
    }
    await save()
  }
}finally{
  await browser?.close()
  await server.close()
  report.end=new Date().toISOString()
  await save()
}
