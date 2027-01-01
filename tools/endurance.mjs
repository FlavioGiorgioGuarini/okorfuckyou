// node tools/endurance.mjs /path/to/verified-fixtures [--quick]
// --quick exercises one full campaign and its gestural replay, never reports a soak pass.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { constants, appendFileSync, existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { preview } from 'vite'
import { chromium } from 'playwright'
import { photos } from './vision-fixtures.mjs'
import { installVirtualCamera } from './vision-journey.mjs'

const [directory,option] = process.argv.slice(2)
assert.ok(directory && (!option || option==='--quick'),'Usage: node tools/endurance.mjs <photo directory> [--quick]')
const quick=option==='--quick', runs=quick?1:21, target=quick?0:7200_000
const stamp=String(Date.now()), root=resolve('test-results/110',quick?'quick-'+stamp:'endurance-'+stamp)
const dist=join(root,'dist'), logFile=join(root,'run-'+stamp+'.jsonl')
const people=JSON.parse(await readFile('src/people.json','utf8'))
assert.equal(people.length,14)
const fixtures=await photos(directory,['two','yes2','no1'])
const routes=['Neutral','Pacifist','Genocide']
const now=()=>performance.now()
let started=0,run=0,decisions=0,replays=0,browser,server,page,watch
let closed=false, failure
const elapsed=()=>Math.round(started?now()-started:0)
function log(event,details={}){
  const row={time:new Date().toISOString(),elapsedMs:elapsed(),event,run,decisions,replays,...details}
  appendFileSync(logFile,JSON.stringify(row)+'\n')
  if(['start','campaign','failed','fatal','pass','quick-pass'].includes(event)) console.log(JSON.stringify(row))
}
const stopped=new Promise((_,reject)=>{
  failure=message=>{
    if(closed)return
    closed=true
    log('fatal',{message})
    reject(new Error(message))
  }
})
async function digest(dir){
  const h=createHash('sha256')
  for(const name of (await readdir(dir,{recursive:true,withFileTypes:true})).sort((a,b)=>a.parentPath.localeCompare(b.parentPath)||a.name.localeCompare(b.name))){
    assert.ok(!name.isSymbolicLink(),'Unexpected symlink in build')
    if(!name.isFile())continue
    const path=join(name.parentPath,name.name)
    h.update(path.slice(dir.length)).update('\0').update(await readFile(path))
  }
  return h.digest('hex')
}
await mkdir(root,{recursive:true})
const source=resolve(process.env.QA_DIST||'dist')
if(!existsSync(dist)) await cp(source,dist,{recursive:true,force:false,errorOnExist:true,mode:constants.COPYFILE_FICLONE})
const hash=await digest(dist)
assert.equal(hash,await digest(source),'Snapshot belongs to another build. Preserve it and choose a new output directory.')
const entry=(await readFile(join(dist,'index.html'),'utf8')).match(/<script[^>]+src="([^"]+)"/)?.[1]
assert.ok(entry?.startsWith('/okorfuckyou/assets/'))
log('start',{quick,runs,target,hash,entry,logFile:logFile.split('/').pop()})

// This code runs only in the isolated QA tab. Count the game's final quad on the
// default framebuffer, not callbacks or intermediate passes. Fixed-size histograms
// prevent the monitor itself from accumulating two hours of samples in memory.
function instrumentation(){
  class Metric {
    bins=new Uint32Array(4001)
    count=0; sum=0; max=0
    add(value){
      if(!Number.isFinite(value)||value<0)return
      this.bins[Math.min(4000,Math.ceil(value*20))]++
      this.count++;this.sum+=value;this.max=Math.max(this.max,value)
    }
    summarize(){
      if(!this.count)return {count:0}
      const q=p=>{
        let n=Math.ceil(this.count*p)
        for(let i=0;i<this.bins.length;i++) if((n-=this.bins[i])<=0)return +Math.min(this.max,i===4000?this.max:i/20).toFixed(2)
      }
      return {count:this.count,mean:+(this.sum/this.count).toFixed(2),p50:q(.5),p95:q(.95),p99:q(.99),max:+this.max.toFixed(2)}
    }
  }
  const all={}, round={}
  const add=(obj,part,ms,draws,tris,width)=>{
    const s=obj[part]??={metric:new Metric(),draws:0,tris:0,maxDraws:0,maxTris:0,widths:new Set()}
    s.metric.add(ms)
    s.draws+=draws;s.tris+=tris
    s.maxDraws=Math.max(s.maxDraws,draws);s.maxTris=Math.max(s.maxTris,tris)
    s.widths.add(width)
  }
  const summary=table=>Object.fromEntries(Object.entries(table).map(([k,s])=>[k,{
    frames:s.metric.count,fps:+(1000*s.metric.count/s.metric.sum).toFixed(2),frameMs:s.metric.summarize(),
    draws:+(s.draws/s.metric.count).toFixed(1),triangles:Math.round(s.tris/s.metric.count),
    maxDraws:s.maxDraws,maxTris:s.maxTris,widths:[...s.widths],
  }]))
  const gl=document.querySelector('#world').getContext('webgl2')
  let fb=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING),last=0,calls=0,tris=0
  let pendingAt,replies=0,firstReply,lastReply
  const toFrame=new Metric(),toReply=new Metric(),bind=gl.bindFramebuffer
  window.observeVision=workers=>{
    for(const w of workers)w.addEventListener('message',({data})=>{
      if(!Number.isFinite(data?.time))return
      pendingAt=data.time
      lastReply=performance.now();firstReply??=lastReply;replies++
      toReply.add(lastReply-pendingAt)
    })
    return workers.length
  }
  gl.bindFramebuffer=function(t,v){
    if(t===this.FRAMEBUFFER||t===this.DRAW_FRAMEBUFFER)fb=v
    return bind.call(this,t,v)
  }
  for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const fn=gl[name],indexed=name.startsWith('drawElements'),instanced=name.endsWith('Instanced')
    gl[name]=function(...args){
      const ret=fn.apply(this,args)
      const n=args[indexed?1:2],mode=args[0],copies=instanced?args.at(-1):1
      calls++
      if(mode===gl.TRIANGLES)tris+=copies*Math.floor(n/3)
      else if(mode===gl.TRIANGLE_STRIP||mode===gl.TRIANGLE_FAN)tris+=copies*Math.max(0,n-2)
      if(!fb && indexed && !instanced && mode===gl.TRIANGLES && n===6){
        const t=performance.now(),part=document.body.dataset.phase
        if(last){
          add(all,part,t-last,calls,tris,gl.drawingBufferWidth)
          add(round,part,t-last,calls,tris,gl.drawingBufferWidth)
        }
        if(pendingAt!==undefined && ['calibration','menu','play','result','replay'].includes(part))toFrame.add(t-pendingAt)
        pendingAt=undefined;calls=tris=0;last=t
      }
      return ret
    }
  }
  window.frameMetrics=scope=>{
    const frames=summary(scope==='round'?round:all)
    if(scope==='round')for(const key of Object.keys(round))delete round[key]
    return {frames,replyHz:replies>1?+((replies-1)*1000/(lastReply-firstReply)).toFixed(2):0,
      callbackToReplyMs:toReply.summarize(),callbackToFinalDrawMs:toFrame.summarize()}
  }
  const text=id=>document.getElementById(id)?.textContent||''
  const state=()=>({phase:document.body.dataset.phase,chapter:text('chapter'),counter:text('counter'),hint:text('hint'),
      reel:Number(document.body.dataset.reel),scene:text('scene'),error:text('error')})
  window.readState=state
  let intent=null,lastPhase=state().phase
  window.vote=(from,yes,pair)=>{
    const current=state()
    if(intent || current.phase!==from)throw Error('Vote outside expected phase '+from)
    intent={from,yes,chapter:current.chapter}
    window.pose(yes?'yes2':'no1',pair)
  }
  const alarm=reason=>console.error('QA-FAIL '+reason)
  new MutationObserver(()=>{
    const next=state()
    if(next.phase===lastPhase)return
    if(next.phase==='result'||next.phase==='intro'){
      const from=next.phase==='result'?'play':lastPhase
      if(!intent || intent.from!==from || lastPhase!==from)
        alarm('Unintended transition '+lastPhase+' -> '+next.phase+' '+next.chapter)
      else if(from==='play' && (intent.chapter!==next.chapter ||
        !next.scene.startsWith(intent.yes?'SÌ':'NO'))) alarm('Mismatched vote '+next.chapter)
      intent=null
    }
    if(next.phase==='entry' && lastPhase!=='entry')alarm('Unexpected return to entry '+next.error)
    lastPhase=next.phase
  }).observe(document.body,{attributes:true,attributeFilter:['data-phase']})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)alarm('Hidden tab during active test')})
  gl.canvas.addEventListener('webglcontextlost',()=>alarm('Lost WebGL context'))
}

// Time the original worker handler in this test context only. A capture listener
// cannot bracket DedicatedWorkerGlobalScope.onmessage reliably in Chrome. The
// frame path is synchronous: detectForVideo, classification, dispatch and close.
// The only awaited branch is model startup, already complete at this point.
async function monitorVision(cdp){
  const w=page.workers().find(worker=>worker.url().includes('vision.worker-'))
  assert.ok(w,'Missing vision worker')
  await w.evaluate(()=>{
    let count=0,first,last,total=0,max=0
    const handle=self.onmessage, bins=new Uint32Array(4001)
    if(typeof handle!=='function') throw Error('Vision handler not ready')
    self.onmessage=function(event){
      if(!event.data?.frame)return handle.call(this,event)
      const start=performance.now()
      try { return handle.call(this,event) }
      finally {
        last=performance.now()
        const d=last-start
        first??=start;total+=d;count++;max=Math.max(max,d)
        bins[Math.min(4000,Math.ceil(d*20))]++
      }
    }
    self.workerMetrics=()=>{
      const q=p=>{
        let left=Math.ceil(count*p)
        for(let i=0;i<bins.length;i++)if((left-=bins[i])<=0)return +Math.min(max,i===4000?max:i/20).toFixed(2)
      }
      return {count,hz:count>1?+((count-1)*1000/(last-first)).toFixed(2):0,
        meanMs:count?+(total/count).toFixed(2):0,p50:q(.5),p95:q(.95),p99:q(.99),max:+max.toFixed(2)}
    }
  })
  try {
    const {result}=await cdp.send('Runtime.evaluate',{expression:'Worker.prototype',objectGroup:'measurement'})
    const {objects}=await cdp.send('Runtime.queryObjects',{prototypeObjectId:result.objectId,objectGroup:'measurement'})
    const attached=await cdp.send('Runtime.callFunctionOn',{objectId:objects.objectId,
      functionDeclaration:'function(){return window.observeVision(this)}',returnByValue:true})
    assert.equal(attached.result.value,1,'Expected a single worker')
  } finally { await cdp.send('Runtime.releaseObjectGroup',{objectGroup:'measurement'}) }
  return ()=>w.evaluate(()=>self.workerMetrics())
}

async function resources(cdp,chrome){
  const [perf,dom,proc]=await Promise.all([
    cdp.send('Performance.getMetrics'),cdp.send('Memory.getDOMCounters'),chrome.send('SystemInfo.getProcessInfo')])
  const m=Object.fromEntries(perf.metrics.map(x=>[x.name,x.value]))
  const processes=proc.processInfo.filter(p=>p.id>0)
  const rss={}
  if(process.platform!=='win32') {
    try {
      const rows=execFileSync('ps',['-p',processes.map(p=>p.id).join(','),'-o','pid=,rss='],{encoding:'utf8',timeout:1500})
      for(const row of rows.trim().split('\n')){
        const [pid,kib]=row.trim().split(/\s+/).map(Number)
        if(pid&&Number.isFinite(kib))rss[pid]=kib
      }
    } catch { /* RSS is optional on constrained hosts. */ }
  }
  const byType={}
  for(const p of processes){
    const type=byType[p.type]??={count:0,cpuSeconds:0,rssKiB:null}
    type.count++;type.cpuSeconds=+(type.cpuSeconds+p.cpuTime).toFixed(2)
    if(rss[p.id])type.rssKiB=(type.rssKiB??0)+rss[p.id]
  }
  return {jsHeapUsed:m.JSHeapUsedSize,jsHeapTotal:m.JSHeapTotalSize,taskSeconds:m.TaskDuration,dom,byType}
}

const phase=(name,timeout=16000)=>page.waitForFunction(
  phase=>document.body.dataset.phase===phase,name,{timeout,polling:70})
const state=()=>page.evaluate(()=>window.readState())
const exposePalms=()=>page.evaluate(()=>window.pose('two',true))
async function release(){
  await exposePalms()
  await page.waitForFunction(()=>['Scegli','Fai lo stesso gesto con entrambe le mani'].includes(window.readState().hint),
    null,{timeout:15000,polling:80})
}
async function vote(from,yes,pair=false){
  await page.evaluate(([from,yes,pair])=>window.vote(from,yes,pair),[from,yes,pair])
  await phase(from==='play'?'result':yes?'intro':'entry')
  await exposePalms()
}

// Redistribute the remaining real time after every result. Include the fixed
// parts of each later campaign, then enforce the minimum before the last vote.
function readingTime(){
  if(quick)return 750
  const remaining=14*runs-decisions, laterRuns=runs-run
  const fixed=remaining*4250+(laterRuns+1)*24800+laterRuns*20000
  const share=(target+5000-elapsed()-fixed)/remaining
  return Math.max(850,Math.ceil(share),remaining===1?target+500-elapsed()-27500:0)
}

async function play(){
  const cdp=await page.context().newCDPSession(page)
  const chrome=await browser.newBrowserCDPSession()
  await cdp.send('Performance.enable')
  await page.goto(server.resolvedUrls.local[0])
  assert.equal(await page.locator('script[type=module]').first().getAttribute('src'),entry)
  await page.waitForFunction(()=>!document.querySelector('#enter')?.disabled,null,{timeout:30000})
  await page.evaluate(instrumentation)
  await page.evaluate(installVirtualCamera,{fixtures,fps:30})
  assert.ok(await page.evaluate(()=>navigator.mediaDevices.getUserMedia.toString().includes('Foto attive')))
  await page.locator('#enter').click()
  await phase('menu',35000)
  await release()
  started=now()
  const worker=await monitorVision(cdp)
  const metrics=async scope=>({
    ...await page.evaluate(scope=>window.frameMetrics(scope),scope),
    workerMs:await worker(),
  })
  let sampling=false
  const sample=async()=>{
    if(sampling||closed)return
    sampling=true
    try {
      const usage=await resources(cdp,chrome)
      log('resources',{...usage,...await metrics('total')})
    } finally {sampling=false}
  }
  watch=setInterval(()=>sample().catch(e=>failure(e.message)),60000)
  await sample()
  const endings=[0,0,0]
  let previous=-1
  for(run=1;run<=runs;run++){
    const win=routes[(run-1)%routes.length], begin=elapsed()
    await vote(run===1?'menu':'replay',true)
    if(run>1)replays++
    const intro=await state()
    assert.ok(Number.isInteger(intro.reel) && intro.reel>=0 && intro.reel<14)
    if(run<=14)assert.equal(intro.reel,run-1)
    else assert.notEqual(intro.reel,previous)
    previous=intro.reel
    log('intro',{reel:intro.reel,win})
    await phase('play',32000)
    let deaths=0,mask=0
    for(const [i,p] of people.entries()){
      await release()
      const current=await state()
      assert.equal(current.phase,'play')
      assert.ok(current.scene.includes(p.name),'Unexpected encounter '+current.chapter)
      assert.equal(Number(current.chapter.slice(0,2)),i+1)
      const save=win==='Pacifist'||(win==='Neutral'&&(run+i)%2===1)
      const yes=p.yesSaves===save
      const wait=readingTime()
      if(i===(run-1)%14) await page.screenshot({path:join(root,'game-'+stamp+'-'+run+'.jpg'),type:'jpeg',quality:89})
      await page.waitForTimeout(wait)
      const before=await state()
      assert.equal(before.phase,'play','Involuntary decision during hold')
      assert.equal(before.chapter,current.chapter)
      assert.equal(before.counter,current.counter)
      const at=elapsed()
      await vote('play',yes,p.pair)
      const verdict=await state()
      const latency=elapsed()-at
      if(!save){deaths++;mask|=1<<i}
      decisions++
      assert.ok(verdict.scene.includes(save?p.alive:p.dead),'Wrong story result for '+p.name)
      assert.equal(verdict.counter.replace(/\s/g,''),String(i+1-deaths).padStart(2,'0')+'SALVI/'+String(deaths).padStart(2,'0')+'MORTI')
      log('decision',{stage:i+1,pair:p.pair,dead:!save,deaths,readingMs:wait,gestureToVerdictMs:latency})
      await phase(i===13?'ending':'play')
    }
    await page.waitForFunction(win=>window.readState().scene.includes(win),win,{timeout:10000})
    const memory=await page.evaluate(()=>{
      const {runs,ends,lastShot,lost,seen}=JSON.parse(localStorage.getItem('okorfuckyou.corse.v1'))
      return {runs,ends,lastShot,lost,seen}
    })
    endings[['Pacifist','Neutral','Genocide'].indexOf(win)]++
    assert.equal(memory.runs,String(run))
    assert.equal(memory.lastShot,intro.reel)
    assert.equal(memory.lost,mask)
    assert.deepEqual(memory.ends,endings.map(String))
    if(run>=14)assert.equal(memory.seen,16383)
    await phase('replay',42000)
    await page.waitForTimeout(4100)
    await release()
    log('campaign',{win,deaths,durationMs:elapsed()-begin,...await metrics('round')})
  }
  run=runs
  if(quick){
    await vote('replay',true)
    replays++
    assert.equal((await state()).reel,1)
  }
  clearInterval(watch)
  assert.equal(decisions,14*runs)
  assert.equal(replays,quick?1:20)
  assert.ok(elapsed()>=target)
  assert.equal(await digest(dist),hash,'Snapshot changed during test')
  const complete=await metrics('total')
  assert.ok(complete.workerMs.count>0 && complete.workerMs.p50>0 && complete.frames.play.frames>0, 'Missing worker or render timing')
  log(quick?'quick-pass':'pass',{hash,...complete,resources:await resources(cdp,chrome)})
}

try {
  server=await preview({configFile:false,root,base:'/okorfuckyou/',
    preview:{host:'127.0.0.1',port:4398,strictPort:true,open:false}})
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
  page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1})
  log('browser',{version:browser.version(),viewport:[960,540],camera:'verified public canvas 640x480 at requested 30 FPS'})
  page.on('crash',()=>failure('Renderer crash'))
  page.on('pageerror',err=>failure('Script error '+err.message.slice(0,150)))
  page.on('console',msg=>{if(msg.text().startsWith('QA-FAIL '))failure(msg.text())})
  page.context().on('request',req=>{
    if(/^https?:/.test(req.url())&&(!req.url().startsWith(server.resolvedUrls.local[0])||req.method()!=='GET'))failure('Unexpected network request')
  })
  page.on('response',response=>{if(response.status()>=400)failure('HTTP '+response.status())})
  await Promise.race([play(),stopped])
} catch(error) {
  log('failed',{message:error.message.slice(0,250),phase:page&&!page.isClosed()?await state().then(s=>s.phase).catch(()=>null):null})
  throw error
} finally {
  closed=true
  clearInterval(watch)
  await browser?.close()
  await server?.close()
}
