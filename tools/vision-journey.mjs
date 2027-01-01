// Run after vite build against a local preview. Only getUserMedia is replaced.
// node tools/vision-journey.mjs <fixture-directory> [webkit|chrome] [Pacifist|Neutral|Genocide]
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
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
      window.pose = (name,paired) => {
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
      window.pose('two',true)
      const timer=setInterval(()=>{
        if(!stream.active){clearInterval(timer);return}
        ctx.fillRect(0,0,1,1)
      },Math.floor(1000/fps))
      return stream
    }})
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await journey()
async function journey(){
const route = process.argv[4] ?? 'Pacifist'
assert.ok(['Pacifist','Neutral','Genocide'].includes(route))
const people = JSON.parse(await readFile('src/people.json','utf8'))
const images = await photos(process.argv[2],['two','yes2','no1','thumb','pointing_up','victory'])
const server = await preview({ preview: { host:'127.0.0.1', port:4396, strictPort:true }, open:false })
const url = server.resolvedUrls.local[0]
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
  page = await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1})
  page.context().on('request',req=>{
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin!==new URL(url).origin || req.method() !== 'GET')) {
      network.push({url:req.url().slice(0,80),method:req.method()})
    }
  })
  page.on('pageerror',err=>errors.push(err.message.slice(0,160)))
  page.on('console',msg=>{ if(msg.type()==='error' || msg.text()==='Foto attive') console.error(msg.text().slice(0,160)) })
  await page.goto(url)
  await page.evaluate(()=>{
    // Count only the indexed full-screen quad on the default framebuffer.
    // Avoid synchronous readbacks and ignore rAF ticks skipped at low quality.
    const canvas = document.querySelector('#world')
    const gl = canvas.getContext('webgl2')
    const bind = gl.bindFramebuffer, draw = gl.drawElements
    let framebuffer = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
    const samples = [], widths = new Set()
    let last = 0, slowest = 0
    gl.bindFramebuffer = function(target,fb) {
      if (target===gl.FRAMEBUFFER || target===gl.DRAW_FRAMEBUFFER) framebuffer=fb
      return bind.call(this,target,fb)
    }
    gl.drawElements = function(mode,count,type,offset) {
      const result = draw.call(this,mode,count,type,offset)
      if (!framebuffer && mode===gl.TRIANGLES && count===6) {
        const phase = document.body.dataset.phase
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
        }
      }
      return result
    }
    window.metrics = () => {
      const sorted = samples.slice().sort((a,b)=>a-b)
      const elapsed = samples.reduce((a,b)=>a+b,0)
      return {intervals:sorted.length,seconds:+(elapsed/1000).toFixed(2),fps:+(sorted.length*1000/elapsed).toFixed(2),
        p95ms:+sorted[Math.floor(sorted.length*.95)]?.toFixed(2),maxms:+slowest.toFixed(2),
        widths:[...widths],viewport:[innerWidth,innerHeight]}
    }
  })
  await page.evaluate(installVirtualCamera,{fixtures:images})
  console.log('Browser',browser.version(),url)
  await page.waitForFunction(()=>!document.querySelector('#enter')?.disabled)
  assert.ok(await page.evaluate(()=>navigator.mediaDevices.getUserMedia.toString().includes('Foto attive')))
  await page.locator('#enter').click({timeout:20000})
  await phase('calibration')
  await phase('menu',25000)
  console.log('Calibrazione completata')
  await pose('two')
  await page.waitForTimeout(900)
  await pose('yes2',false)
  await phase('intro')
  await pose('two')
  await phase('play',32000)
  let testedConflict = false
  if (route==='Neutral') {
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
    if (person.pair && !testedConflict) {
      await pose('conflict')
      await page.waitForFunction(()=>document.querySelector('#hint').textContent.includes('discordanti'),null,{timeout:5000})
      await page.waitForTimeout(1050)
      assert.equal((await state()).phase,'play')
      await pose('')
      await page.waitForTimeout(500)
      testedConflict = true
    }
    const save = route === 'Pacifist' || (route === 'Neutral' && i%2===0)
    const yes = person.yesSaves === save
    await pose(yes ? 'yes2' : 'no1',person.pair)
    await phase('result')
    const result = await state()
    console.log(i+1,person.name,person.pair?'doppio':'singolo',yes?'SÌ':'NO',result.counter)
    assert.ok(result.scene.includes(save?person.alive:person.dead),result.scene)
    const verifyHold = route==='Neutral' && i===0
    if (!verifyHold) await pose('two')
    await phase(i===people.length-1 ? 'ending' : 'play')
    if (verifyHold) {
      await page.waitForTimeout(1300)
      const held = await state()
      assert.equal(held.phase,'play')
      assert.equal(held.counter,result.counter)
      console.log('Nessuna ripetizione del gesto mantenuto',held.hint)
    }
  }
  await page.waitForFunction(win=>document.querySelector('#scene').textContent.includes(win),route,{timeout:8000})
  const metrics = await page.evaluate(()=>window.metrics())
  console.log('Rendering',JSON.stringify(metrics))
  assert.ok(metrics.intervals>30)
  console.log('Finale',await state())
  await phase('replay',40000)
  await pose('two')
  await page.waitForTimeout(4100)
  await page.waitForFunction(()=>document.querySelector('#hint').textContent==='Scegli',null,{timeout:10000})
  await pose('yes2',false)
  await page.waitForFunction(()=>['intro','play','menu','calibration'].includes(document.body.dataset.phase),null,{timeout:9000})
  assert.deepEqual(network,[])
  assert.deepEqual(errors,[])
  console.log('Replay', (await state()).phase, {network,errors,testedConflict})
} catch (error) {
  console.error(page && await state().catch(()=>({})),{network,errors})
  throw error
} finally {
  await browser?.close()
  await server.close()
}
}
