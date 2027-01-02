// Run after vite build against a local preview. Only getUserMedia is replaced.
// QA_BASE=<url> QA_VERSION=<chunk id> node tools/campaign-qa.mjs <fixture-directory> chrome [Pacifist|7A|7B|Genocide]
import {probe,verifyCues} from './cutscene-qa.mjs'
import {mkdir} from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import {activeRoster,asFifteen,checkPrompt,memory} from './roster-qa.mjs'
import { photos } from './vision-fixtures.mjs'
import { preview } from 'vite'
import { webkit, chromium } from 'playwright'
import assert from 'node:assert/strict'

// The isolated test context decodes hash-verified public photos only.
export function installVirtualCamera({fixtures,fps=24}) {
    Object.defineProperty(MediaDevices.prototype,'getUserMedia',{value:async options=>{
      console.log('Foto attive')
      if (options.audio !== false || !options.video) throw Error('Expected video only')
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const ctx = canvas.getContext('2d')
      const stream = canvas.captureStream(fps)
      const images = {}
      for(const [name,src] of Object.entries(fixtures)) {
        const img = new Image()
        img.src = src
        await img.decode()
        images[name] = img
      }
      const paint = (name,paired) => {
        ctx.fillStyle = '#aaa'
        ctx.fillRect(0,0,640,480)
        if (!name) return
        const both = name==='conflict' ? ['yes2','no1'] : paired ? [name,name] : [name]
        for (const [i,key] of both.entries()) {
          const img = images[key]
          ctx.save()
          ctx.translate(both.length===1 ? 320 : i ? 480 : 160,240)
          if (i) ctx.scale(-1,1)
          if (key==='two') ctx.drawImage(img,360,0,360,382,-91,-96,182,192)
          else {
            const f = Math.min((paired ? 310 : 560)/img.width,420/img.height)
            ctx.drawImage(img,-img.width*f/2,-img.height*f/2,img.width*f,img.height*f)
          }
          ctx.restore()
        }
      }
      // Test input only. Drawing the original 4000×3000 JPEG on every OK
      // can stall the main thread for 60 ms before the camera emits a frame.
      // Compose each pose at camera resolution once, before calibration.
      const prepared = new Map()
      for(const token of [...Object.keys(images),'conflict','']){
        for(const paired of [true,false]){
          paint(token,paired)
          prepared.set(token+paired,await createImageBitmap(canvas))
        }
      }
      window.pose=(name,paired=true)=>ctx.drawImage(prepared.get(name+paired),0,0)
      window.pose('two',true)
      const timer=setInterval(()=>{
        if(!stream.active){
          clearInterval(timer)
          for(const image of prepared.values())image.close()
          prepared.clear()
          return
        }
        ctx.fillRect(0,0,1,1)
      },Math.floor(1000/fps))
      return stream
    }})
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await journey()
async function journey(){
const route = process.argv[4] ?? 'Pacifist'
const masks={Pacifist:0,Neutral:asFifteen(5403),'7A':asFifteen(5403),'7B':asFifteen(10980),
  '8A':asFifteen(5403,true),'8B':asFifteen(10980,true),'1':1,'14':16383,'14B':32766,Genocide:32767}
assert.ok(Object.hasOwn(masks,route))
const mask=masks[route],win=mask===0?'Pacifist':mask===32767?'Genocide':'Neutral'
const images = await photos(process.argv[2],['two','yes2','no1','thumb','pointing_up','victory'])
const server = process.env.QA_BASE?null:await preview({ preview: { host:'127.0.0.1', port:4396, strictPort:true }, open:false })
const url = process.env.QA_BASE||'http://127.0.0.1:4396/okorfuckyou/'
const web = process.argv[3] === 'webkit'
let browser,page
const network = [], errors = []
const state = () => page.evaluate(()=>({
  phase:document.body.dataset.phase, chapter:document.querySelector('#chapter')?.innerText,
  hint:document.querySelector('#hint')?.innerText, counter:document.querySelector('#counter')?.innerText,
  hands:[document.querySelector('#handL')?.innerText,document.querySelector('#handR')?.innerText],
  error:document.querySelector('#error')?.innerText, scene:document.querySelector('#scene')?.textContent.slice(0,240)
}))
const phase = (name,timeout=14000) => page.waitForFunction(
  phase=>document.body.dataset.phase===phase,name,{timeout})
const pose = (name,paired=true) => page.evaluate(([n,p])=>window.pose(n,p),[name,paired])
try {
  browser = web ? await webkit.launch(process.env.VISION_WEBKIT ? {executablePath:process.env.VISION_WEBKIT} : {})
    : await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']})
  page = await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  page.context().on('request',req=>{
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin!==new URL(url).origin || req.method() !== 'GET')) {
      network.push({url:req.url().slice(0,80),method:req.method()})
    }
  })
  page.on('pageerror',err=>errors.push(err.message.slice(0,160)))
  page.on('console',msg=>{ if(msg.type()==='error' || msg.text()==='Foto attive') console.error(msg.text().slice(0,160)) })
  const source=process.env.QA_VERSION
  if(source)assert.match(source,/^[A-Za-z0-9_-]+$/)
  await mkdir('test-results/205',{recursive:true})
  const prefix='test-results/205/'+(server?'local-'+route:'live-'+route)+'-'+(source||Date.now())
  let workers=[],bad=[],calls=[]
  page.on('worker',worker=>workers.push(worker.url()))
  page.on('request',req=>calls.push(req.url()))
  page.on('response',resp=>{if(resp.status()>=400)bad.push([resp.url(),resp.status()])})
  await page.route('**/*',r=>{
    const u=r.request().url()
    if(/higgsfield|\.(mp4|mov|webm)(?:\?|$)/i.test(u)){bad.push('forbidden media');return r.abort()}
    return r.continue()
  })
  await page.addInitScript(probe)
  await page.addInitScript(()=>{
    const W=window.Worker
    const timings=[],submit=[]
    let pending=-1,total=0
    window.Worker=class extends W{
      constructor(...a){super(...a);this.addEventListener('message',e=>{
        if(e.data?.time>0 && Number.isFinite(e.data.duration)){
          const phase=document.body.dataset.phase
          if(['play','result','scare'].includes(phase))timings.push(e.data.duration)
          pending=phase==='play' && e.data.hands?.length?e.data.time:-1
        }
      })}
    }
    window.handUpdate=(phase)=>{
      if(['play','result','scare'].includes(phase))total++
      if(phase==='play' && pending>=0)submit.push(performance.now()-pending)
      pending=-1
    }
    window.handReport=()=>{
      const values=v=>{v.sort((a,b)=>a-b);return [.5,.95,.99].map(q=>+v[Math.floor(v.length*q)]?.toFixed(2))}
      return {total,count:timings.length,Hz:+(timings.length/window.metrics().seconds).toFixed(2),inference:values(timings),submission:submit.length,delay:values(submit)}
    }
  })
  await page.goto(url,{timeout:60000})
  const timing=await page.evaluate(()=>({navigationMs:performance.now(),responseMs:performance.getEntriesByType('navigation')[0].responseStart}))
  console.log('Load',JSON.stringify(timing))
  const js=await page.getAttribute('script[type=module][src]','src')
  console.log('Cold',js)
  if(source)assert.equal(js,'/okorfuckyou/assets/index-'+source+'.js')
  assert.equal(await page.locator('#admission .imprint use').getAttribute('href'),'./mark.svg#emblem')
  assert.equal(await page.locator('#door .logo use').getAttribute('href'),'./mark.svg#emblem')
  await page.waitForFunction(()=>document.querySelector('#units').textContent>=15&&document.querySelector('#admission .imprint use').getBBox().width>0,{}, {timeout:65000})
  await page.screenshot({path:prefix+'-caricamento.jpg',quality:92})
  await page.waitForFunction(()=>!document.querySelector('#enter')?.disabled,{}, {timeout:90000})
  console.log('Carico',Math.round(await page.evaluate(()=>performance.now())))
  assert.equal(workers.filter(w=>!w.includes('vial.worker')).length,1)
  assert.ok(workers.filter(w=>w.includes('vial.worker')).length<=1)
  await page.screenshot({path:prefix+'-cold.jpg',quality:90})
  assert.ok(!calls.some(x=>x.includes('/sala/')))
  console.log('GPU',await page.evaluate(()=>{const gl=document.querySelector('#world').getContext('webgl2');const ext=gl?.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable'}))
  await page.evaluate(()=>{Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>Promise.reject(new DOMException('Denied','NotAllowedError')),configurable:true})})
  await page.click('#enter')
  await page.getByText('RIPROVA',{exact:true}).waitFor()
  console.log('Denial', (await state()).error)
  await page.screenshot({path:prefix+'-denial.jpg',quality:86})
  await page.evaluate(()=>{delete navigator.mediaDevices.getUserMedia})
  await page.evaluate(()=>{
    // Count only the indexed full-screen quad on the default framebuffer.
    // Avoid synchronous readbacks and ignore rAF ticks skipped at low quality.
    const canvas = document.querySelector('#world')
    const gl = canvas.getContext('webgl2')
    const bind = gl.bindFramebuffer, draw = gl.drawElements
    let framebuffer = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
    const samples = [], widths = new Set(), sizes={}, finale=[], finalSizes={}
    const pt=[],pc=[]
    let tris=0,calls=0
    const arrays=gl.drawArrays, batches=gl.drawElementsInstanced, arrayBatches=gl.drawArraysInstanced
    gl.drawArrays=function(mode,first,len){
      calls++;if(mode===gl.TRIANGLES)tris+=len/3
      return arrays.call(this,mode,first,len)
    }
    gl.drawElementsInstanced=function(mode,len,type,offset,n){
      calls++;if(mode===gl.TRIANGLES)tris+=n*len/3
      return batches.call(this,mode,len,type,offset,n)
    }
    gl.drawArraysInstanced=function(mode,first,len,n){
      calls++;if(mode===gl.TRIANGLES)tris+=n*len/3
      return arrayBatches.call(this,mode,first,len,n)
    }
    window.diagnostics=()=>{
      const values=arr=>{
        const copy=arr.slice().sort((x,y)=>x-y)
        return [.5,.95,.99].map(q=>copy[Math.floor(copy.length*q)])
      }
      return {gameFrames:pt.length,triangles:values(pt),drawCalls:values(pc),usedHeapMiB:Math.round((performance.memory?.usedJSHeapSize??0)/1048576)}
    }
    let lastEnding=0
    let last = 0, slowest = 0
    gl.bindFramebuffer = function(target,fb) {
      if (target===gl.FRAMEBUFFER || target===gl.DRAW_FRAMEBUFFER) framebuffer=fb
      return bind.call(this,target,fb)
    }
    gl.drawElements = function(mode,count,type,offset) {
      calls++;if(mode===gl.TRIANGLES)tris+=count/3
      const result = draw.call(this,mode,count,type,offset)
      if (!framebuffer && mode===gl.TRIANGLES && count===6) {
        const phase = document.body.dataset.phase
        window.handUpdate(phase)
        if(phase==="play"||phase==="result"||phase==="scare"){pt.push(tris);pc.push(calls)}
        tris=0;calls=0
        if(phase==='ending'){
          const now=performance.now()
          if(lastEnding)finale.push(now-lastEnding)
          lastEnding=now
          const k=canvas.width+'x'+canvas.height
          finalSizes[k]=(finalSizes[k]||0)+1
        }
        // Include the consecutive draws between verdict and next dilemma.
        // Omitting the new attacks counted their entire duration as one frame.
        if (phase==='play' || phase==='result' || phase==='scare') {
          const now = performance.now()
          if (last) {
            samples.push(now-last)
            slowest=Math.max(slowest,now-last)
          }
          last = now
          widths.add(canvas.width)
          const k=canvas.width+'x'+canvas.height;sizes[k]=(sizes[k]||0)+1
        }
      }
      return result
    }
    window.endMetrics = () => {
      const n=finale.length,ms=finale.reduce((a,b)=>a+b,0)
      const sorted=finale.slice().sort((a,b)=>a-b)
      return {intervals:n,seconds:+(ms/1000).toFixed(2),fps:+(n*1000/ms).toFixed(2),sizes:finalSizes,
        ms:[.5,.95,.99].map(q=>+sorted[Math.floor(n*q)]?.toFixed(2))}
    }
    window.metrics = () => {
      const sorted = samples.slice().sort((a,b)=>a-b)
      const elapsed = samples.reduce((a,b)=>a+b,0)
      return {intervals:sorted.length,seconds:+(elapsed/1000).toFixed(2),fps:+(sorted.length*1000/elapsed).toFixed(2),
        medianMs:+sorted[Math.floor(sorted.length*.5)]?.toFixed(2),p99ms:+sorted[Math.floor(sorted.length*.99)]?.toFixed(2),sizes,
        p95ms:+sorted[Math.floor(sorted.length*.95)]?.toFixed(2),maxms:+slowest.toFixed(2),
        widths:[...widths],viewport:[innerWidth,innerHeight]}
    }
  })
  await page.evaluate(installVirtualCamera,{fixtures:images,fps:30})
  console.log('Browser',browser.version(),url)
  await page.waitForFunction(()=>!document.querySelector('#enter')?.disabled)
  assert.ok(await page.evaluate(()=>navigator.mediaDevices.getUserMedia.toString().includes('Foto attive')))
  await page.locator('#enter').click({timeout:20000})
  await phase('calibration')
  await phase('menu',25000)
  console.log('Calibrazione completata',await page.evaluate(()=>({preset:document.querySelector('#preset').value,load:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),models:performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.glb')).map(r=>[r.name.split('/').pop(),Math.round(r.responseEnd),r.transferSize])})))
  await pose('two')
  await page.waitForTimeout(900)
  await pose('yes2',false)
  await phase('intro')
  await pose('two')
  await phase('play',32000)
  const people=await activeRoster(page)
  const ids=people.map(p=>p.id)
  console.log('Formazione',route,mask,ids.join(' '))
  let testedConflict = false
  if (win==='Neutral'||win==='Pacifist') {
    for (const name of ['thumb','victory','pointing_up','']) {
      await pose(name,false)
      await page.waitForTimeout(1400)
      const probe = await state()
      assert.equal(probe.phase,'play')
      assert.equal(probe.counter.replace(/\s/g,''),'00SALVI/00MORTI')
      console.log('Nessuna scelta',name || 'segnale perso',probe.hands)
    }
  }
  for (const [i,person] of people.entries()) {
    await pose('two')
    await page.waitForTimeout(1000)
    const current = await state()
    assert.ok(current.scene.includes(person.name),current.scene)
    await checkPrompt(page,person)
    if(i===1||i===7||i===13||i===14)await page.screenshot({path:prefix+'-stage'+(i+1)+'.jpg',quality:89})
    if (person.pair && !testedConflict) {
      await pose('conflict')
      await page.waitForFunction(()=>['#handL','#handR'].map(id=>document.querySelector(id)?.innerText.trim()).sort().join('/')==='MEDIO/OK' && /discordanti|separa le mani/i.test(document.querySelector('#hint').textContent),null,{timeout:5000})
      console.log('Discordanza',await state())
      await page.waitForTimeout(1050)
      assert.equal((await state()).phase,'play')
      await pose('')
      await page.waitForTimeout(500)
      assert.equal((await memory(page)).draft.answers.length,i)
      await pose('two')
      await page.waitForTimeout(600)
      testedConflict = true
    }
    const save = !(mask&(1<<i))
    const yes = person.yesSaves === save
    await pose(yes ? 'yes2' : 'no1',person.pair)
    await phase('result')
    const result = await state()
    console.log(i+1,person.name,person.pair?'doppio':'singolo',yes?'SÌ':'NO',result.counter)
    assert.ok(result.scene.includes(save?person.alive:person.dead),result.scene)
    const verifyHold = i===0
    if (!verifyHold) await pose('two')
    if(server||win!=='Neutral'){
      const seconds=(save?[.47,.61,.52,.67,.53,.72,.48,.67,.56,.54,.58,.75,.68,.76,.62]:[.89,.87,.69,.76,.87,1.08,.74,1.31,.47,.82,.68,1.41,1.02,1.33,.81])[person.wardId]
      await page.waitForTimeout(1000*seconds+(save?764:426))
      await page.screenshot({path:prefix+'-result'+String(i).padStart(2,'0')+'.jpg',quality:90})
    }
    await phase(i===people.length-1 ? 'ending' : 'play',28000)
    if (verifyHold) {
      await page.waitForTimeout(1300)
      const held = await state()
      assert.equal(held.phase,'play')
      assert.equal(held.counter,result.counter)
      console.log('Nessuna ripetizione del gesto mantenuto',held.hint)
    }
  }
  const book=await memory(page)
  assert.equal(book.lost,mask)
  assert.equal(book.runs,'1')
  assert.deepEqual(book.previous,ids)
  assert.equal(book.draft,null)
  await page.waitForFunction(win=>document.querySelector('#scene').textContent.includes(win),win,{timeout:8000})
  const metrics = await page.evaluate(()=>window.metrics())
  console.log('Rendering',JSON.stringify(metrics))
  console.log('Tracking',JSON.stringify(await page.evaluate(()=>window.handReport())))
  console.log('Disegno',JSON.stringify(await page.evaluate(()=>window.diagnostics())))
  assert.ok(metrics.intervals>30)
  console.log('Finale',await state())
  await page.waitForTimeout(1370)
  await page.screenshot({path:prefix+'-ending.jpg',quality:90})
  await phase('replay',40000)
  await verifyCues(page,win,people,mask)
  console.log('Epilogo',JSON.stringify(await page.evaluate(()=>window.endMetrics())))
  await pose('two')
  await page.waitForTimeout(4100)
  await page.waitForFunction(()=>document.querySelector('#hint').textContent==='Scegli',null,{timeout:10000})
  await pose('yes2',false)
  await phase('intro',12000)
  const next=await activeRoster(page)
  assert.notDeepEqual(next.map(p=>p.id),ids)
  assert.equal((await memory(page)).draft.answers,'')
  assert.deepEqual(network,[])
  assert.deepEqual(errors,[])
  assert.ok(workers.length>0&&workers.every(w=>w.startsWith(url)||w.startsWith('blob:')))
  assert.ok(!calls.some(x=>x.includes('/sala/')))
  const assets=calls.filter(x=>x.includes('/art/v6/')||x.includes('/art/v7/')||x.includes('/art/v8/')||x.includes('/art/v9/'))
  assert.ok(assets.includes(url+'art/v7/alma.glb'))
  const models=[...new Set(calls.filter(s=>s.endsWith('.glb')))].sort()
  console.log('Modelli',JSON.stringify(models.map(s=>s.slice(url.length))))
  assert.equal(models.length,12)
  assert.ok(models.includes(url+'art/v12/ettore.glb'))
  assert.ok(assets.includes(url+'art/v9/cast.glb')&&!calls.includes(url+'art/cast.glb'))
  assert.ok(!calls.some(x=>x.endsWith('/art/alma/alma.glb')))
  console.log('Caricati',assets)
  for(const name of ['carter','fasce'])assert.ok(assets.includes(url+'art/v6/'+name+'.glb'))
  console.log('Replay', (await state()).phase, {network,errors,testedConflict,workers,bad})
  assert.deepEqual(bad,[])
} catch (error) {
  console.error(page && await state().catch(()=>({})),{network,errors})
  throw error
} finally {
  await browser?.close()
  await server?.close()
}
}
