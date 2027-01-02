// Fresh, isolated browser profile. No webcam, remote origin or user storage.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {preview} from 'vite'
const server=await preview({preview:{host:'127.0.0.1',port:4417,strictPort:true},open:false})
const browser=await chromium.launch({channel:'chrome'})
const base=server.resolvedUrls.local[0]
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    window.audit={video:0,decode:0,steps:[],calls:0}
    const proto=OfflineAudioContext.prototype,decode=proto.decodeAudioData
    proto.decodeAudioData=async function(...args){
      const clip=await decode.call(this,...args)
      if(clip.duration>0)window.audit.decode++
      return clip
    }
    const draw=WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements=function(...args){
      if(this.canvas.id==='world')window.audit.calls++
      return draw.call(this,...args)
    }
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      window.audit.video++
      throw new DOMException('Denied','NotAllowedError')
    }})
    new MutationObserver(changes=>{
      for(const row of changes)if(row.target.id==='measure')
        window.audit.steps.push(Number(row.target.getAttribute('aria-valuenow')))
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-valuenow']})
  })
  let urls=[],release,first=true
  const pause=new Promise(r=>release=r)
  await page.route('**/*',async r=>{
    const url=r.request().url()
    if(url.startsWith('blob:')||url.startsWith('data:'))return r.continue()
    assert.ok(url.startsWith(base),url)
    assert.equal(r.request().method(),'GET')
    if(/\/sala\/|\.(mp4|mov|webm)$/.test(url))throw Error('Media storico')
    if(/\.(flac|glb|webp|png|task|wasm)$/.test(url))urls.push(url.slice(base.length))
    if(first&&url.endsWith('sound/v3/81.flac'))await pause
    return r.continue()
  })
  const check=async label=>{
    await page.waitForFunction(()=>!document.querySelector('#enter').disabled||!document.querySelector('#retry').hidden,null,{timeout:75000})
    const data=await page.evaluate(()=>({...window.audit,ms:Math.round(performance.now()),failed:!document.querySelector('#retry').hidden}))
    assert.equal(data.failed,false)
    assert.equal(await page.locator('.vialrig canvas').count(),0)
    assert.equal(data.video,0)
    assert.ok(data.decode>=23)
    assert.ok(data.calls>0)
    assert.equal(data.steps.at(-1),100)
    assert.ok(data.steps.every((n,i)=>n>=0&&n<=100&&(!i||n>=data.steps[i-1])))
    console.log(label,JSON.stringify({ms:data.ms,decodes:data.decode,downloads:urls.length,draws:data.calls}))
  }
  await page.goto(base)
  await page.waitForFunction(()=>document.querySelector('#instruction').textContent.includes('91 / 92'),null,{timeout:60000})
  // A slow file holds the liquid level, but must not stop the 3D scene.
  const gauge=page.locator('.vialrig canvas[data-live]')
  await gauge.waitFor({state:'visible',timeout:45000})
  const frames=Number(await gauge.getAttribute('data-live'))
  await page.waitForFunction(n=>Number(document.querySelector('.vialrig canvas')?.dataset.live)>n,
    frames,{timeout:10000})
  assert.equal(await page.evaluate(()=>window.audit.video),0)
  const emblem=page.locator('#admission .imprint use')
  assert.equal(await emblem.getAttribute('href'),'./mark.svg#emblem')
  assert.equal(await emblem.getAttribute('href'),await page.locator('#door .logo use').getAttribute('href'))
  for (const [width,height] of [[1280,800],[844,390],[390,844],[1280,800]]) {
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=>document.querySelector('#admission .imprint use').getBBox().width>0)
    const logo=await emblem.boundingBox()
    const vial=await page.locator('#glassFallback').evaluate(node=>node.getBoundingClientRect().toJSON())
    assert.ok(logo&&logo.width>80&&logo.y>=0&&logo.y+logo.height<=height)
    assert.ok(vial&&logo.x>=0&&logo.x+logo.width<=vial.x,'Logo separato dalla provetta')
  }
  const blocked=await page.evaluate(()=>[Number(document.querySelector('#units').textContent),document.querySelector('#enter').disabled,window.audit.video])
  assert.ok(blocked[0]<100&&blocked[1]&&!blocked[2])
  console.log('Ultimo FLAC in sospeso',blocked)
  first=false
  release()
  await check('Primo avvio')
  assert.equal(new Set(urls).size,urls.length)
  assert.equal(urls.filter(u=>u.endsWith('.glb')).length,12)
  assert.equal(urls.length,108)
  assert.equal(await page.locator('#seams i').count(),15)
  assert.equal(await page.evaluate(()=>localStorage.getItem('okorfuckyou.corse.v2')),null)
  assert.equal(urls.filter(u=>u.endsWith('.flac')).length,92)
  assert.ok(urls.every(u=>!u.includes('sound/v2/')))
  assert.equal(await page.locator('.instrument').count(),0)
  urls=[]
  await page.reload()
  await check('Cache calda')
  assert.deepEqual(urls,[])
  const previous=await page.evaluate(async()=>{
    const cache=await caches.open('okorfuckyou-resources-v1')
    const keys=await cache.keys()
    const file=pattern=>keys.find(k=>k.url.includes(pattern))
    const invalid=file('sound/v3/81.flac')
    await cache.put(invalid,new Response('damaged'))
    await cache.delete(file('art/v3/volto-0.glb'))
    // A previous revision, kept for active players, must not satisfy the new key.
    const asset=file('art/v5/jaws.glb')
    const old=asset.url.replace(/revision=.+/,'revision=previous')
    await cache.put(old,await cache.match(asset))
    await cache.delete(asset)
    return old
  })
  await page.goto(base+'?diagnosi')
  await check('Revisione simulata, un file corrotto e uno mancante')
  assert.deepEqual(urls.sort(),['art/v3/volto-0.glb','art/v5/jaws.glb','sound/v3/81.flac'])
  assert.ok(await page.evaluate(async old=>!!await (await caches.open('okorfuckyou-resources-v1')).match(old),previous))
  await page.locator('.instrument[data-stats]').waitFor()
  assert.equal(await page.evaluate(()=>window.audit.video),0)
  await page.click('#enter')
  await page.getByText('RIPROVA',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>window.audit.video),1)
  assert.deepEqual(errors,[])
  console.log('Permesso negato correttamente, precedente revisione intatta')
  // Only one model disappears. Keep valid content, stop below 100% and
  // prove that recovery does not trigger a camera request or download the rest.
  await page.evaluate(async()=>{
    const cache=await caches.open('okorfuckyou-resources-v1')
    await cache.delete((await cache.keys()).find(k=>k.url.includes('art/v3/volto-0.glb')))
  })
  const oneFile='**/art/v3/volto-0.glb'
  let attempts=0
  await page.route(oneFile,r=>{attempts++;return r.fulfill({status:503,body:'Riprova'})})
  urls=[]
  await page.reload()
  await page.locator('#retry').waitFor({state:'visible',timeout:45000})
  assert.ok(attempts>=2)
  assert.ok(await page.evaluate(()=>!window.audit.video&&document.querySelector('#enter').disabled&&
    Number(document.querySelector('#units').textContent)<100&&!window.audit.steps.includes(100)))
  await page.unroute(oneFile)
  await Promise.all([page.waitForEvent('domcontentloaded'),page.click('#retry')])
  await check('Ripristino dopo errore del modello')
  assert.deepEqual(urls,['art/v3/volto-0.glb'])
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
