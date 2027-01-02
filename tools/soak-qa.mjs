// Run after vite build against a local preview. Only getUserMedia is replaced.
// QA_VERSION=<chunk id> node tools/soak-qa.mjs <fixture-directory> chrome
import {activeRoster,asFifteen,checkPrompt,memory} from './roster-qa.mjs'
import { pathToFileURL } from 'node:url'
import { photos } from './vision-fixtures.mjs'
import { preview } from 'vite'
import { webkit, chromium } from 'playwright'
import assert from 'node:assert/strict'

import {installVirtualCamera} from './campaign-qa.mjs'
import {mkdir} from 'node:fs/promises'

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await journey()
async function journey(){
const images = await photos(process.argv[2],['two','yes2','no1','thumb','pointing_up','victory'])
const server = process.env.QA_BASE?null:await preview({ preview: { host:'127.0.0.1', port:4483, strictPort:true }, open:false })
const url = process.env.QA_BASE||'http://127.0.0.1:4483/okorfuckyou/'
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
    : await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']})
  page = await browser.newPage({viewport:{width:1512,height:949},deviceScaleFactor:2})
  page.context().on('request',req=>{
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin!==new URL(url).origin || req.method() !== 'GET')) {
      network.push({url:req.url().slice(0,80),method:req.method()})
    }
  })
  page.on('pageerror',err=>errors.push(err.message.slice(0,160)))
  page.on('console',msg=>{ if(msg.type()==='error' || msg.text()==='Foto attive') console.error(msg.text().slice(0,160)) })
  const source=process.env.QA_VERSION
  assert.ok(source,'QA_VERSION richiesta')
  let workers=[],bad=[],calls=[]
  page.on('worker',worker=>workers.push(worker.url()))
  page.on('request',req=>calls.push(req.url()))
  page.on('response',resp=>{if(resp.status()>=400)bad.push([resp.url(),resp.status()])})
  // No interception, so the HTTP cache and Cache Storage behave as in production.
  page.on('request',req=>{
    if(/higgsfield|\.(mp4|mov|webm)(?:\?|$)/i.test(req.url()))bad.push('forbidden media')
  })


  const {appendFileSync}=await import('node:fs')
  const start=Date.now(), clock=()=>Math.round((Date.now()-start)/1000)
  const log=(...a)=>console.log(clock(),...a)
  const label=process.env.SERIE||'tenuta-'+Date.now()
  assert.match(label,/^[a-zA-Z0-9_-]+$/)
  await mkdir('test-results/202/post',{recursive:true})
  const name='test-results/202/post/'+label
  const seconds=1802
  const {existsSync}=await import('node:fs')
  assert.ok(!existsSync(name+'.jsonl'),'Scegli una SERIE distinta per preservare la prova precedente')
  await page.exposeFunction('stats',record=>appendFileSync(name+'.jsonl',JSON.stringify({t:clock(),...record})+'\n'))
  await page.addInitScript(installVirtualCamera,{fixtures:images,fps:30})
  await page.addInitScript(()=>{
    const observer=new MutationObserver(changes=>{
      for(const row of changes)if(row.attributeName==='data-stats'){
        window.stats(JSON.parse(row.target.dataset.stats))
      }
    })
    observer.observe(document,{subtree:true,attributes:true,attributeFilter:['data-stats']})
    const W=window.Worker
    window.Worker=class extends W{
      constructor(...args){
        super(...args)
        this.addEventListener('message',e=>{
          if(Number.isFinite(e.data.duration)){
            window.inference.push([e.data.duration,performance.now()-e.data.time,document.body.dataset.phase,e.data.hands?.length??0])
          }
        })
      }
    }
    window.inference=[]
    if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(l=>l.getEntries().forEach(e=>{
      window.stats({long:Math.round(e.duration),where:document.body?.dataset.phase,at:Math.round(e.startTime)})
    })).observe({type:'longtask'})
  })
  const load=async(label)=>{
    const from=calls.length
    await page.goto(url+'?diagnosi',{timeout:60000})
    await page.waitForFunction(()=>!document.querySelector('#enter')?.disabled||!document.querySelector('#retry').hidden,null,{timeout:65000})
    if(await page.isVisible('#retry'))throw Error(await page.innerText('#admission'))
    const ready=await page.evaluate(()=>[Math.round(performance.now()), +document.querySelector('#units').textContent,document.querySelector('script[type=module]').src.split('/').pop()])
    log('Avvio',label,ready,'GET asset',calls.slice(from).filter(s=>/\.(glb|flac|png|wasm|task|webp)$/.test(s)).length)
    assert.equal(ready[1],100)
    assert.equal(ready[2],'index-'+source+'.js')
    const assets=calls.slice(from).filter(s=>/\.(glb|flac|png|wasm|task|webp)$/.test(s))
    assert.equal(assets.length,label?0:107)
    assert.equal(workers.filter(w=>w.includes('vision.worker-')).length,label+1)
    assert.equal(workers.filter(w=>w.includes('vial.worker-')).length,label+1)
    assert.equal(workers.length,2*(label+1))
    assert.equal(await page.locator('.vialrig canvas').count(),0)
    await page.click('#enter')
    await phase('menu',30000)
    await pose('two')
    log('Menu',label)
  }
  async function waitPose(name,paired,goal){
    await pose(name,paired)
    try{await phase(goal,6500)}catch(e){
      log('Tentativo non riuscito',await state())
      await pose('two');await page.waitForTimeout(1400)
      await pose(name,paired);await phase(goal,16000)
    }
  }
  await load(0)
  await page.waitForTimeout(6000)
  await page.screenshot({path:name+'-menu.jpg',quality:85,scale:'css'})
  for(const [arc,mask] of [['Pacifist',0],['7A',asFifteen(5403)],['7B',asFifteen(10980)],['Genocide',32767]]){
    const win=arc.startsWith('7')?'Neutral':arc
    const prev=await memory(page)
    assert.ok(!prev?.draft,'Presente una partita incompleta')
    await waitPose('yes2',false,'intro')
    await pose('two');await phase('play',36000)
    const people=await activeRoster(page)
    const ids=people.map(p=>p.id)
    log('Formazione',arc,ids.join(' '))
    for(const [i,p] of people.entries()){
      await checkPrompt(page,p)
      await pose('two')
      await page.waitForTimeout(1450)
      const save=!(mask&(1<<i))
      if(i===2){
        await pose('conflict');await page.waitForTimeout(1050)
        assert.equal((await state()).phase,'play')
        await pose('two');await page.waitForTimeout(650)
      }
      const yes=p.yesSaves===save
      await waitPose(yes?'yes2':'no1',p.pair,'result')
      const result=await state()
      assert.ok(result.scene.includes(save?p.alive:p.dead),result.scene)
      log(arc,i+1,result.counter)
      await pose('two')
      await phase(i===14?'ending':'play',28000)
    }
    const book=await memory(page)
    assert.equal(book.lost,mask)
    assert.equal(book.draft,null)
    assert.equal(+book.runs,Number(prev?.runs??0)+1)
    assert.deepEqual(book.previous,ids)
    await page.waitForFunction(win=>document.querySelector('#scene').textContent.includes(win),win,{timeout:10000})
    await phase('replay',39000)
    await pose('two')
    await page.waitForTimeout(5200)
    await page.screenshot({path:name+'-'+arc+'.jpg',quality:80,scale:'css'})
    log('Replay',arc,(await state()).hint)
  }
  async function report(i){
    const records=await page.evaluate(()=>window.inference)
    appendFileSync(name+'-campioni.jsonl',JSON.stringify({i,records})+'\n')
  }
  await report(0)
  let stable
  appendFileSync(name+'.jsonl',JSON.stringify({t:clock(),restart:true})+'\n')
  for(let i=1;i<=10;i++){
    await load(i)
    await page.waitForTimeout(1300)
    if(i===1){
      await pose('');await page.waitForTimeout(1050)
      await pose('two');await page.waitForTimeout(1250)
      await page.setViewportSize({width:880,height:516})
      await page.waitForTimeout(450);await page.setViewportSize({width:1512,height:949})
      await page.waitForTimeout(800)
    }
    await waitPose('yes2',false,'intro')
    await pose('two')
    await phase('play',38000)
    const fresh=await activeRoster(page)
    const roster=fresh.map(p=>p.id)
    stable??=roster
    assert.deepEqual(roster,stable)
    await checkPrompt(page,fresh[0])
    const remaining=seconds-clock()
    if(remaining>0){
      const till=clock()+Math.max(3,Math.floor(remaining/(11-i))-16)
      let n=0
      while(clock()<till){
        await pose(['two','thumb','victory','pointing_up','','two'][n++%6])
        await page.waitForTimeout(4500)
        assert.equal((await state()).phase,'play')
      }
    }
    const book=await memory(page)
    assert.equal(book.draft.answers,'')
    assert.equal(book.runs,'4')
    assert.deepEqual(book.ends,['1','2','1'])
    await report(i)
    log('Riavvio',i,'OK')
  }
  if(seconds>clock())await page.waitForTimeout(1000*(seconds-clock()+1))
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);assert.deepEqual(bad,[])
  log('FINE',Date.now()-start,workers.length)
} catch (error) {
  console.error(page && await state().catch(()=>({})),{network,errors})
  throw error
} finally {
  await browser?.close()
  await server?.close()
}
}
