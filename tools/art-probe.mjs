/** Exercise the art subsystem in isolation without accessing any webcam. */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdtemp } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const folder = await mkdtemp(path.join(os.tmpdir(),'ok-art-'))
console.log(folder)
const server = await createServer({
  cacheDir:path.join(folder,"vite"),
  server:{host:'127.0.0.1',port:5438,strictPort:true},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']},
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({channel:'chrome',headless:true})
  const page = await browser.newPage({viewport:{width:1100,height:620}})
  const errors = []
  page.on('console',message => {
    if(message.type()==='error') errors.push(message.text())
    if(/error|warn/i.test(message.type())) console.log(message.text().slice(0,1600))
  })
  page.on('pageerror',err=>{errors.push(err.message); console.log(err.message)})
  await page.route('**/artprobe',route=>route.fulfill({
    status:200,contentType:'text/html',
    body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>',
  }))
  await page.goto('http://127.0.0.1:5438/okorfuckyou/artprobe')
  await page.evaluate(async () => {
    const {World} = await import('./src/world.ts')
    window.world = new World(document.querySelector('canvas'))
    await window.world.ready
    window.pose = gesture => !gesture ? [] : [-1,1].map(sign=>{
      const p=(x,y,z=0)=>({x:.5+sign*(.28+x),y,z})
      const points=[p(0,.84),p(-.08,.77),p(-.12,.70),p(-.15,.62),p(-.18,.54)]
      for (const [i,x] of [-.09,-.03,.03,.09].entries()) {
        const y=.53+Math.abs(i-1)*.025
        points.push(p(x,y),p(x,y-.12),p(x,y-.21),p(x,y-.28))
        if (gesture==='no' && i!==1) points.splice(points.length-2,2,p(x,y,-.04),p(x,y+.08,-.06))
      }
      if(gesture==='yes') points.splice(5,4,p(-.09,.55),p(-.11,.42),p(-.16,.45),p(-.18,.54))
      if(gesture==='no') points[4]=p(-.04,.60,-.04)
      return {gesture,side:sign===-1?'left':'right',points}
    })
  })
  async function frame(k,phase,progress,d,kick,name) {
    await page.evaluate(({k,phase,progress,d,kick}) => {
      const s={
        time:Math.PI+k,dt:.016,phase,stage:k,progress,deaths:d,saves:Math.max(0,k+Number(phase==='ending')-d),
        cruelty:d*2,torn:Array.from({length:d},(_,i)=>i),hands:[],
        kick,bass:.49,high:.35,beat:6.25,quality:1,reduced:false,
      }
      window.world.render(s)
    },{k,phase,progress,d,kick})
    if (name) await page.screenshot({path:path.join(folder,name+'.png')})
  }
  await frame(0,'entry',0,0,.4,'start')
  await frame(0,'intro',.46,0,.12,'intro')
  for(let k=0;k<14;k++) await frame(k,'play',0,k,.35,'phase'+k)
  await frame(13,'play',.65,0,.45,'saved')
  for(const d of [0,6,14]) await frame(13,'ending',.78,d,.55,'end'+d)
  // Read only generated WebGL pixels, never a camera or a browser screenshot of the user.
  for(const gesture of [null,'open','yes','no']) {
    const coverage = await page.evaluate(gesture=>{
      const hands=window.pose(gesture)
      const { foreground, gloves, near, renderer, target } = window.world
      window.world.aftermath.visible=window.world.prologue.visible=false
      const pixels = target.texture.type===1016 ? new Uint16Array(target.width*target.height*4) : new Uint8Array(target.width*target.height*4)
      return Array.from({length:15},(_,deaths)=>{
        gloves.draw({phase:gesture?'play':'replay',hands,reduced:true,time:0,dt:5,deaths},near.right*2)
        renderer.setRenderTarget(target)
        renderer.clear()
        renderer.render(foreground,near)
        renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels)
        const red=[0,0], mask=[0,0]
        for(let i=0;i<pixels.length;i+=4) {
          const side=+((i/4)%target.width >= target.width/2)
          if(pixels[i]>0) mask[side]++
          if(pixels[i]>pixels[i+1]) red[side]++
        }
        return red.map((v,i)=>Math.round(v/mask[i]*1000)/10)
      })
    },gesture)
    console.log('Blood coverage (%) per glove',gesture || 'idle',JSON.stringify(coverage))
    assert.deepEqual(coverage[0],[0,0])
    assert.deepEqual(coverage[14],[100,100])
    for(let i=1;i<=14;i++) for (const side of [0,1]) assert(coverage[i][side]>coverage[i-1][side])
    if(gesture) {
      await page.evaluate(gesture=>window.world.render({
        time:Math.PI,dt:5,phase:'play',stage:7,progress:0,deaths:5,saves:2,cruelty:11,
        torn:[0,1,3,5,6],hands:window.pose(gesture),kick:.73,bass:.49,high:.35,beat:6.25,quality:1,reduced:false,
      }),gesture)
      await page.screenshot({path:path.join(folder,gesture+'.png')})
    }
  }
  if (process.argv.includes('--bench')) {
    const report=await page.evaluate(async () => {
      const w=window.world, {renderer}=w, gl=renderer.getContext()
      const debug=gl.getExtension('WEBGL_debug_renderer_info')
      const adapter=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'Unknown'
      const mock={
        time:0,dt:1/60,phase:'play',stage:0,progress:0,deaths:0,saves:0,cruelty:0,
        torn:[],hands:window.pose('open'),kick:.6,bass:.57,high:.35,beat:6,quality:1,reduced:false,
      }
      renderer.info.autoReset=false
      const geometry=Array.from({length:14},(_,stage)=>{
        renderer.info.reset()
        w.render({...mock,stage,deaths:stage,cruelty:stage*2,torn:Array.from({length:stage},(_,i)=>i)})
        const {calls,triangles,points}=renderer.info.render
        return {stage,calls,triangles,points}
      })
      const heavy=geometry.reduce((a,b)=>a.triangles>b.triangles?a:b)
      const trials=[]
      for(const quality of [1,.5]){
        const stage=heavy.stage
        const frame={...mock,quality,stage,deaths:stage,cruelty:stage*2,torn:Array.from({length:stage},(_,i)=>i)}
        const intervals=[],costs=[]
        let prev=0
        for(let i=0;i<111;i++){
          const now=await new Promise(r=>requestAnimationFrame(r))
          const elapsed=now-prev
          prev=now
          frame.time=now*.001
          frame.dt=i===0?1/60:Math.min(.12,elapsed*.001)
          frame.kick=Math.max(0,Math.sin(now*.016))
          const start=performance.now()
          renderer.info.reset()
          w.render(frame)
          if(i>=21) {
            costs.push(performance.now()-start)
            intervals.push(elapsed)
          }
          if (i>29 && intervals.reduce((a,b)=>a+b)>6000) break
        }
        const sorted=xs=>[...xs].sort((a,b)=>a-b)
        const p=(xs,t)=>+sorted(xs)[Math.floor(xs.length*t)].toFixed(2)
        trials.push({resolution:[w.target.width,w.target.height],samples:intervals.length,
          fps:+(intervals.length*1000/intervals.reduce((a,b)=>a+b)).toFixed(1),
          rafMs:[p(intervals,.5),p(intervals,.95),p(intervals,.99)],renderSubmitMs:[p(costs,.5),p(costs,.95),p(costs,.99)]})
      }
      return {adapter,heavy,calls:geometry.map(x=>x.calls),trials}
    })
    console.log(JSON.stringify(report))
  }
  if(process.argv.includes('--costs')){
    const report=await page.evaluate((await import('./costs.mjs')).costs)
    await (await import('node:fs/promises')).writeFile('test-results/costs.json',JSON.stringify(report,null,2))
    console.log(JSON.stringify(report.report))
  }
  await page.evaluate(()=>window.world.dispose())
  if (errors.length) throw Error(errors.join('\n'))
  console.log('23 scene renders OK')
} finally {
  await browser?.close()
  await server.close()
}
