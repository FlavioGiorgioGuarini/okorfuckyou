import { chromium,webkit,firefox } from 'playwright'
import { preview } from 'vite'
import { readFile,mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const engine=process.argv[2]||'chrome'
const browserType=({chrome:chromium,webkit,firefox})[engine]
const target=process.argv[3]||'ui'
const group=process.env.QA_OUTPUT||''
assert.ok(/^[A-Za-z0-9-]*$/.test(group))
const output='test-results/'+(group?group+'/':'')+engine
await mkdir(output,{recursive:true})
const online=process.env.QA_BASE
const server=online?null:await preview({preview:{port:4488,host:'127.0.0.1',strictPort:true}})
const url=online||'http://127.0.0.1:4488/okorfuckyou/'
const args=process.env.QA_SOFTWARE==='1'&&engine==='chrome'?['--use-angle=swiftshader']:[]
const browser=await browserType.launch({headless:true,args,...(engine==='chrome'?{channel:'chrome'}:{executablePath:process.env.QA_ENGINE})})
const errors=[]
async function pageFor(opts={}){
 const page=await browser.newPage({viewport:{width:1280,height:720},...opts})
 page.on('pageerror',e=>errors.push(e.message))
 // Emscripten sends this initialization notice to stderr when warming MediaPipe.
 page.on('console',m=>{if(m.type()==='error'&&m.text()!=='INFO: Created TensorFlow Lite XNNPACK delegate for CPU.')errors.push(m.text().slice(0,200))})
 page.on('request',req=>{
  if(req.method()!=='GET'||(!req.url().startsWith(url)&&!req.url().startsWith('blob:')&&!req.url().startsWith('data:')))errors.push('Richiesta inattesa '+req.method()+' '+req.url().slice(0,100))
 })
 page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
 page.setDefaultTimeout(15000)
 return page
}
const load=async page=>{
 const t=performance.now()
 await page.goto(url)
 await page.locator('#enter:enabled').waitFor({state:'attached',timeout:60000})
 await page.evaluate(()=>document.fonts.ready)
 console.log('ENTRA e caratteri pronti, ms',Math.round(performance.now()-t))
 await page.waitForTimeout(380)
}
const phase=(page,p)=>page.locator('body[data-phase='+p+']').waitFor({timeout:p==='replay'?34000:p==='play'?24000:p==='ending'?22000:15000})
// Allow the Windows software compositor to complete PNG readback.
const shot=async(page,id)=>page.screenshot({path:output+'/'+id+'.png',timeout:process.platform==='win32'?18000:8000})
async function ui(){
 const page=await pageFor({hasTouch:true})
 await load(page)
 await page.locator('#mixer summary').click()
 for(const id of ['master','music','effects']){
   const slider=page.locator('#'+id)
   await slider.press('Home')
   assert.equal(await slider.inputValue(),'0')
   await slider.press('End')
   assert.equal(await slider.inputValue(),'100')
 }
 await page.locator('#mixer summary').click()
 for(const [width,height] of [[1280,720],[844,390],[667,375],[568,320],[568,260],[667,280],[780,316],[320,568],[375,667],[390,844],[430,932],[1024,768]]){
  await page.setViewportSize({width,height})
  // Viewport changes arrive before the first resize handler on a CPU renderer.
  // Wait for that paint, and still assert the actual orientation overlay below.
  await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const layout=await page.evaluate(()=>{
   const box=id=>document.querySelector(id).getBoundingClientRect()
   return {rotate:!document.querySelector('#rotate').hidden,button:box('#enter').height,
   left:box('#door').left,top:box('#door').top,end:box('#door').bottom,head:box('header').bottom,logo:box('.logo').width,overflow:document.documentElement.scrollWidth>innerWidth}
  })
  console.log(width,height,layout)
  await shot(page,'entry-'+width+'x'+height)
  if(layout.rotate!==(height>width)||layout.overflow||(!layout.rotate&&(layout.button<44||layout.top<layout.head||layout.end>height)))errors.push('layout '+width)
 }
 await page.evaluate(()=>Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError')}}))
 await page.click('#enter')
 await page.getByText('RIPROVA',{exact:true}).waitFor()
 assert.match(await page.textContent('#error'),/Consenti/)
 await shot(page,'denied')
 await page.waitForTimeout(6000)
 await page.setViewportSize({width:1280,height:720})
 await page.waitForTimeout(300)
 await shot(page,'after-denial')
 await page.close()
}
try{
 console.log(engine,browser.version(),target)
 if(target==='ui') await ui()
 else await (await import('./paths.mjs')).paths({pageFor,phase,shot,load},target==='all'?undefined:target==='menu'?[]:[target])
 if(errors.length)throw Error(JSON.stringify(errors.slice(0,8)))
}finally{await browser.close();await server?.httpServer.close()}
