// Local deterministic WebGL review. No permissions, audio or webcam.
// node tools/jaws-check.mjs [entry bite:0 -0.07 0 7.85 17.45 ...] [--cuts]
import {chromium,webkit} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='test-results/130/jaws'
await mkdir(dir,{recursive:true})
const args=process.argv.slice(2)
const width=args.includes('--cuts')?512:args.includes('--wide')?1024:768
const height=9*width/16
const server=await createServer({cacheDir:dir+'/cache',server:{host:'127.0.0.1',port:4918,strictPort:true,hmr:false},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js','three/addons/utils/SkeletonUtils.js']}})
let browser
try{
  await server.listen()
  browser=process.env.QA_ENGINE?await webkit.launch({executablePath:process.env.QA_ENGINE}):await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())){
    console.log(m.text().slice(0,1600));if(m.type()==='error')errors.push(m.text().slice(0,400))
  }})
  await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>'}))
  await page.goto('http://127.0.0.1:4918/okorfuckyou/screen')
  await page.evaluate(async ({reduced,review})=>{
    const {plan}=await import('./src/events.ts')
    const {World}=await import('./src/world.ts')
    const {ledger,people,resolve}=await import('./src/story.ts')
    const {recallTime}=await import('./src/sound/recall.ts')
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    world.film(true,false)
    const render=world.renderer
    render.info.autoReset=false
    const sampler=document.createElement('canvas')
    sampler.width=128;sampler.height=72
    const ctx=sampler.getContext('2d',{willReadFrequently:true})
    const sheet=document.createElement('canvas')
    sheet.width=1200;sheet.height=675
    const contact=sheet.getContext('2d')
    let previous
    window.sheet=()=>sheet.toDataURL('image/jpeg',.89).split(',')[1]
    window.dispose=()=>world.dispose()
    window.expose=({kind,t,n})=>{
      const stage=kind==='entry'?0:kind==='bite'?2:13
      const phase=kind==='entry'?'entry':kind==='bite'||t<0?'scare':'ending'
      const length=kind==='entry'?0:stage+1
      const history=people.slice(0,length).map((p,i)=>resolve(i,p.yesSaves?'no':'yes'))
      const data=ledger(history)
      const recall=phase==='ending'?people.findLastIndex((_,i)=>t>=recallTime(18,i)):-1
      const finale=length&&t<6?plan(history,'1',reduced).queue.find(c=>c.event?.kind===kind)?.event:null
      const event=finale?{...finale,age:finale.impact+t}:undefined
      if(phase==='scare'&&!event)throw Error('Assalto mancante '+kind)
      const s={...data,phase,event,recall,stage,time:t+22.18,dt:1/60,hands:[],progress:phase==='ending'?t/24:0,
        kick:.42+.32*Math.sin(t*14),bass:.31+.24*Math.cos(t*9),high:.48,beat:t*2.7,reduced,quality:1,shotAge:t,
        introId:0,lastWin:null,previousMask:0,variation:0}
      render.info.reset()
      world.render(s)
      const {triangles,calls}=render.info.render
      const local=world.mask.worldToLocal(world.camera.position.clone())
      const jaw=world.mask.jaws.openness
      let mad=0
      if(review){
        ctx.drawImage(canvas,0,0,128,72)
        const pixels=ctx.getImageData(0,0,128,72).data
        if(n)for(let i=0;i<pixels.length;i+=4)mad+=Math.abs(previous[i+1]-pixels[i+1])
        mad/=128*72
        previous=pixels
        contact.drawImage(canvas,(n%5)*240,Math.floor(n/5)*135,240,135)
      }
      return {image:canvas.toDataURL('image/jpeg',.91).split(',')[1],triangles,calls,
        local:local.toArray(),quaternion:world.camera.quaternion.toArray(),jaw,mad}
    }
  },{reduced:args.includes('--reduced'),review:args.includes('--cuts')})
  const cuts=[7.85,17.45]
  let times=args.filter(s=>!s.startsWith('--'))
  if(args.includes('--cuts'))times=[...cuts.flatMap(t=>Array.from({length:25},(_,j)=>(t+(j-12)/60).toFixed(6))),...times]
  if(!times.length)times=['entry','bite:0','bite:.06','0','2.1','6.7','7.85','9.14','10.88','12.36','13.5','16.55','17.45','18.17','20']
  const rows=[]
  for(const a of times){
    const kind=a.startsWith('entry')?'entry':a.startsWith('bite')?'bite':'reverse'
    const t=a==='entry'?5:Number(a.split(':').at(-1))
    assert.ok(isFinite(t))
    const {image,...stats}=await page.evaluate(opts=>window.expose(opts),{kind,t,n:rows.length%25})
    const data=Buffer.from(image,'base64')
    assert.ok(data.length>1000,'immagine vuota')
    assert.equal(errors.length,0,errors.join(' ').slice(0,900))
    const file=kind+'-'+t.toFixed(3)+'.jpg'
    await writeFile(dir+'/'+file,data)
    rows.push({file,t,...stats})
    if(args.includes('--cuts')&&rows.length<=50&&rows.length%25===0){
      const sheet=await page.evaluate(()=>window.sheet())
      await writeFile(dir+'/sheet-'+cuts[rows.length/25-1]+'.jpg',Buffer.from(sheet,'base64'))
    }
    if(!args.includes('--cuts'))console.log(file,stats.triangles,stats.calls,stats.jaw.toFixed(2),stats.local.map(x=>x.toFixed(3)).join(' '))
  }
  if(args.includes('--cuts')){
    for(const t of cuts){
      const samples=rows.slice(0,50).filter(row=>Math.abs(row.t-t)<.21)
      assert.equal(samples.length,25)
      const steps=samples.slice(1).map((row,i)=>Math.hypot(...row.local.map((v,k)=>v-samples[i].local[k])))
      const peak=Math.max(...samples.map(x=>x.mad))
      console.log(t,'s, max delta',Math.max(...steps).toFixed(5),'channel MAD peak',peak.toFixed(3),'at centre',samples[12].mad.toFixed(3))
      if(t<10)assert.ok(Math.max(...steps)<.015)
      else assert.ok(samples[12].mad<1,'Vista del taglio fra bocca e palpebra')
    }
    await writeFile(dir+'/cuts.json',JSON.stringify(rows,null,2))
  }
  await page.evaluate(()=>window.dispose())
}finally{
  await browser?.close()
  await server.close()
}
