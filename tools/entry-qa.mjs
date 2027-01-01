// Local cold-start regression. No route or observer is present in the game bundle.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {relative} from 'node:path'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const label=process.argv[2]??'dopo',baseline=label==='prima'
assert.match(label,/^[a-z0-9-]+$/)
const delayMs=3500,port=4478,dir='test-results/130/avvio-'+label
await mkdir(dir,{recursive:true})
if(process.argv.includes('--report')){
  await report()
  process.exit(0)
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trimEnd()
const reference=baseline?'dc1c98b':git('rev-parse','--short','HEAD')
const source=new Map()
for(const path of git('ls-tree','-r','--name-only',reference,'src').split('\n')){
  if(!/\.(?:ts|css|json)$/.test(path))continue
  source.set(path,baseline?git('show',reference+':'+path):await readFile(path,'utf8'))
}
console.log('Sorgenti fissate in memoria',reference,source.size)
const sourceSHA=createHash('sha256').update(JSON.stringify([...source])).digest('hex')
const server=await createServer({cacheDir:'node_modules/.bench-rail',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null},
  plugins:[{name:'entry-observer',enforce:'pre',load(id){
    const path=relative(process.cwd(),id.split('?')[0])
    let text=source.get(path)
    if(!text)return null
    if(path==='src/main.ts'){
      assert.ok(text.includes('world.render(lastDraw)'))
      text=text.replace('world.render(lastDraw)','world.render(lastDraw)\n  window.__collect(world,lastDraw,loaded,enter,sound)')
    }
    return text
  }}]})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required','--mute-audio']})
  const page=await browser.newPage({viewport:{width:1280,height:720},permissions:[]})
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320))})
  await page.addInitScript(()=>{
    const samples=[],sounds=[],images={}
    const base=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      const ret=base.apply(this,args)
      if(this.cue?.startsWith('rail:'))sounds.push({frame:samples.length-1,when:performance.now(),at:args[0],cue:this.cue,asset:this.asset})
      return ret
    }
    window.__entry={samples,sounds,images}
    window.__collect=(w,s,loaded,button,sound)=>{
      if(s.phase!=='entry'||s.shotAge>5||samples.length>1000)return
      const {rail}=w.tunnel,ch=w.chains
      const cart=1,rollers=ch.children[4].instanceMatrix.array
      const plate=ch.children[1].instanceMatrix.array
      const studs=ch.children[2].instanceMatrix.array
      const start=cart*4*16
      const rot=Math.atan2(rollers[start+6],rollers[start+5])
      const bounds=button.getBoundingClientRect()
      const x=bounds.left+bounds.width/2,y=bounds.top+bounds.height/2
      const ready=!button.disabled&&button.contains(document.elementFromPoint(x,y))
      const hits=w.motion.hits.map(({cart,axle,ago})=>({cart,axle,ago}))
      const shot=s.shotAge
      // The bow of the key starts after the water plane and 206 scratches.
      // Measure one stable vertex of the metal ring in screen space.
      const keyY=shot<2.1&&w.contacts.visible?(1-w.camera.position.clone()
        .fromBufferAttribute(w.contacts.geometry.attributes.position,6*207)
        .project(w.close).y)*window.innerHeight/2:undefined
      const f={frame:samples.length,keyY,when:performance.now(),age:shot,time:s.time,dt:s.dt,ready,loaded,
        anchors:w.mask.anchors.length,visible:ch.visible,d:rail.distance,
        rot,studTwist:Math.atan2(studs[cart*96+1],studs[cart*96]),
        seat:ch.stops[cart]?.z-plate[cart*16+14],speed:w.motion.speed,ctx:sound.ctx?.state,beds:sound.carriage.beds.map(b=>b?.gain.gain.value),
        stud:[0,1,2].map(j=>studs[cart*96+12+j]-plate[cart*16+12+j]),hits}
      samples.push(f)
      let image
      const save=key=>{if(!images[key])images[key]=image??=w.renderer.domElement.toDataURL('image/jpeg',.955).split(',')[1]}
      if(f.frame===0)save('primo')
      if(!loaded&&f.dt===0&&f.frame>0)save('fermo')
      if(loaded)save('caricato')
      if(ch.visible&&samples.at(-2)?.visible)save('seguente')
      if(loaded&&shot>1.45)save('ripresa')
      if(Math.abs(f.studTwist)>.075)save('vibrazione-'+Number(shot>2.65))
      if(!loaded&&f.when-samples[0].when>=3000)save('attesa')
      if(ch.visible)save('attacco')
      for(const hit of hits)if(hit.cart===cart)save('asse-'+hit.axle)
      if(shot>4.33)save('uscita')
    }
  })
  await page.route(/\/art\/v3\/volto-\d+\.glb(?:\?.*)?$/,async route=>{
    const start=performance.now(),name=route.request().url().split('/').pop()
    await new Promise(resolve=>setTimeout(resolve,delayMs))
    requests.push({name,held:performance.now()-start})
    await route.continue()
  })
  await page.goto('http://127.0.0.1:'+port+'/okorfuckyou/',{waitUntil:'domcontentloaded'})
  console.log('Caricato',label)
  await page.waitForFunction(()=>window.__entry.images.uscita!==undefined,null,{timeout:30000})
  const {images,samples,sounds}=await page.evaluate(()=>window.__entry)
  for(const [name,bytes] of Object.entries(images))await writeFile(dir+'/'+name+'.jpg',Buffer.from(bytes,'base64'))
  await writeFile(dir+'/frames.json',JSON.stringify({reference,sourceSHA,requests,errors,samples,sounds}))
  console.log('Pose e colpi',samples.length,sounds.length,errors)
}finally{
  await browser?.close()
  await server.close()
}
await report()

function analyse(run){
  const {samples,sounds,requests,errors}=run
  const crossing=[]
  for(const sample of samples)for(const hit of sample.hits)if(hit.cart===1){
    const fired=sounds.filter(s=>s.cue==='rail:joint:1:'+hit.axle)
    const near=samples.filter(s=>s.age>=sample.age&&s.age<sample.age+.26)
    const span=xs=>Math.max(...xs)-Math.min(...xs)
    const peak=near.reduce((best,s)=>Math.abs(s.studTwist)>Math.abs(best.studTwist)?s:best,near[0])
    crossing.push({frame:sample.frame,age:sample.age,axle:hit.axle,visible:sample.visible&&sample.anchors===4,
      studPeakDeg:peak.studTwist===undefined?undefined:Math.abs(peak.studTwist)*180/Math.PI,
      seatMm:sample.seat===undefined?undefined:span(near.map(s=>s.seat))*1000,
      distance:sample.d,ago:hit.ago,sources:fired.map(s=>s.asset),matching:fired.length===1&&fired[0].frame===sample.frame})
  }
  const stopped=samples.filter((s,i)=>i&&!s.loaded&&s.age===samples[i-1].age)
  const sum=fn=>stopped.reduce((v,s)=>v+fn(s,samples[s.frame-1]),0)
  const distance=sum((s,p)=>Math.abs(s.d-p.d))
  const rotation=sum((s,p)=>Math.abs(Math.atan2(Math.sin(s.rot-p.rot),Math.cos(s.rot-p.rot))))
  const rolling=s=>Math.max(0,...s.beds.filter(Number.isFinite))
  const firstAnchor=samples.findIndex(s=>s.visible),n=firstAnchor
  // Include cold frames that are still held, then measure the first three
  // actual advances. A zero-delta warmup cannot satisfy the movement check.
  const resume=samples.findIndex((s,i)=>i>=n&&i>0&&s.age>samples[i-1].age)
  const gap=n>0?samples.slice(n,Math.max(n+5,resume+4)).map((s,i)=>({
    frame:s.frame,realMs:s.when-samples[n+i-1].when,
    elapsed:s.age-samples[n+i-1].age,travel:s.d-samples[n+i-1].d,
    keyPx:s.keyY===undefined?undefined:Math.abs(s.keyY-samples[n+i-1].keyY)
  })):[]
  const result={
    requests,errors,frames:samples.length,firstAnchor,gap,
    movement:gap.filter(g=>g.elapsed>0).slice(0,3),
    readyFrames:samples.filter(s=>s.ready).length,activeAudio:samples.filter(s=>s.ctx==='running').length,
    freeze:{frames:stopped.length,age:stopped[0]?.age,elapsed:sum((s,p)=>s.when-p.when),
      distance,rotation,crossings:sum(s=>s.hits.length),maxBedGain:Math.max(0,...stopped.map(rolling)),
      lastBedGain:stopped.length?rolling(stopped.at(-1)):0},
    crossing,allCrossings:samples.flatMap(s=>s.hits).length,
    allJointSources:sounds.filter(s=>s.cue.startsWith('rail:joint:')).length,
  }
  return result
}
function verify(result,baseline){
  const {errors,requests,frames,readyFrames,freeze,crossing}=result
  assert.deepEqual(errors,[])
  assert.equal(new Set(requests.map(g=>g.name)).size,3)
  assert.ok(requests.every(g=>g.held>=delayMs-8))
  assert.equal(readyFrames,frames)
  assert.ok(freeze.frames>0)
  assert.deepEqual(crossing.map(s=>s.axle),[0,1])
  assert.equal(result.allCrossings,8)
  if(result.activeAudio){
    assert.equal(result.allJointSources,8)
    assert.ok(crossing.every(s=>s.matching&&s.sources[0].startsWith('v3/')))
  }
  if(baseline){
    assert.ok(crossing.every(s=>!s.visible))
    assert.ok(freeze.distance>.1&&freeze.rotation>.2)
  }else{
    assert.ok(crossing.every(s=>s.visible))
    assert.ok(freeze.distance<1e-6&&freeze.rotation<1e-6)
    assert.equal(freeze.crossings,0)
    assert.equal(result.movement.length,3)
    assert.ok(result.movement.every(g=>g.elapsed<.051&&g.travel<.083&&g.keyPx>0&&g.keyPx<52),JSON.stringify(result.gap))
    assert.ok(crossing.every(s=>s.studPeakDeg>0&&s.seatMm>5))
    assert.ok(freeze.lastBedGain<.0005)
  }
}
async function report(){
  const capture=JSON.parse(await readFile(dir+'/frames.json','utf8'))
  const result=analyse(capture)
  await writeFile(dir+'/misure.json',JSON.stringify(result,null,2))
  console.log(JSON.stringify(result))
  if(label==='dopo')await compare()
  verify(result,baseline)
}

async function compare(){
  const page=['<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>OK OR FUCK YOU · Avvio con modello 3D ritardato</title>',
    '<style>body{background:#111;color:#eee;font:1rem/1.5 system-ui;max-width:1450px;padding:3vw;margin:auto}h1,h2,h3{line-height:1.04}h1{font-size:clamp(2rem,4vw,5rem);letter-spacing:-.05em}h2{font-size:1.8rem}p{max-width:80ch;color:#ccc}a{color:inherit}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.4rem}figure{margin:.5rem 0 1.5rem}figcaption{font-size:.92rem;color:#ddd}img,svg{width:100%;display:block}small{font:normal .85rem monospace;text-transform:uppercase;letter-spacing:.1em;color:#bbb}footer{margin-top:2rem;border-top:1px solid #444}strong{color:white}@media(max-width:780px){main{grid-template-columns:1fr}}</style>',
    '<small>OK OR FUCK YOU · Nightmare Edition · Controllo dell’ingresso</small>',
    '<h1>Due assi sul primo giunto</h1>',
    '<p>Chrome su macOS con il caricamento dei tre modelli del volto ritardato di 3,5 secondi. Il profilo temporaneo consente la riproduzione automatica. La prova non attiva la webcam. Le immagini mostrano il solo rendering 3D. A ogni fotogramma il controllo sul pulsante ENTRA verifica che sia abilitato e raggiungibile al centro.</p><main>']
  const num=(n,d=3)=>n.toFixed(d).replace('.',',')
  for(const name of ['prima','dopo']){
    const sub='avvio-'+name
    const capture=JSON.parse(await readFile('test-results/130/'+sub+'/frames.json','utf8'))
    const m=analyse(capture),f=m.freeze
    const title=name==='prima'?'Prima · dc1c98b':'Dopo · correzione locale'
    const rel=m.crossing.filter(c=>c.visible).length
    page.push('<article><h2>'+title+'</h2>',
      '<p><strong>'+rel+' passaggi visibili su 2.</strong> ENTRA raggiungibile in '+m.readyFrames+' fotogrammi su '+m.frames+'.</p>',
      '<p>Nei '+f.frames+' fotogrammi di fermo a '+num(f.age)+' s la guida percorre '+num(f.distance,5)+' m e la ruota gira di '+num(f.rotation,5)+' radianti. Durante il fermo si contano '+f.crossings+' attraversamenti sui quattro carrelli.</p>')
    for(const c of m.crossing){
      const path=sub+'/asse-'+c.axle+'.jpg'
      const sound=c.sources.length?c.sources.join(', ')+' · '+(c.matching?'avvio nello stesso fotogramma':'verificare la sincronia'):'audio non avviato'
      page.push('<h3>Asse '+(c.axle+1)+' · '+num(c.age)+' s</h3>',
        '<figure><a href="'+path+'"><img alt="Passaggio del carrello superiore destro" src="'+path+'"></a>',
        '<figcaption>Fotogramma '+c.frame+' · '+(c.visible?'agganciato':'gruppo nascosto')+'<br>'+sound+'</figcaption></figure>')
    }
    if(name==='dopo'){
      const gap=Math.max(...m.gap.map(s=>s.realMs))
      const step=Math.max(...m.gap.map(s=>s.elapsed))
      const [limit,travel]=[Math.max(...m.movement.map(s=>s.keyPx)),Math.max(...m.movement.map(s=>s.travel))]
      page.push('<p>Rotazione massima del bullone nei due passaggi '+m.crossing.map(s=>num(s.studPeakDeg,2)+'°').join(' e ')+'. Corsa dell’occhiello '+m.crossing.map(s=>num(s.seatMm,2)+' mm').join(' e ')+'.</p>',
        '<p>All’uscita dal fermo, massimo intervallo tra due render '+num(gap,1)+' ms. Avanzamento massimo del tempo di scena '+num(step*1000,1)+' ms. La cattura di immagini aggiunge lavoro al browser.</p>',
        '<p>Nei tre passi all’uscita dal fermo, spostamento massimo dell’anello della chiave '+num(limit,1)+' px su 720 e della guida '+num(travel,4)+' m. Il controllo segnala spostamenti di almeno 52 px o 0,083 m.</p>',
        ...(await readFile('test-results/130/avvio-intermedia/misure.json','utf8').then(()=>['<p><a href="avvio-intermedia/attacco.jpg">Primo tentativo di correzione</a> · <a href="avvio-intermedia/ripresa.jpg">Salto di 150 ms al passo successivo</a> · <a href="avvio-intermedia/misure.json">Dati intermedi</a></p>']).catch(()=>[])),
        '<p><a href="'+sub+'/primo.jpg">Inizio</a> · <a href="'+sub+'/fermo.jpg">Fermo</a> · <a href="'+sub+'/attacco.jpg">Primo aggancio</a> · <a href="'+sub+'/seguente.jpg">Passo successivo</a> · <a href="'+sub+'/ripresa.jpg">Ripresa</a></p>')
    }
    page.push('<p>Web Audio attivo in '+m.activeAudio+' fotogrammi. Le quattro guide producono '+m.allCrossings+' attraversamenti e '+m.allJointSources+' avvii di campioni di giunto.</p>',
      '<a href="'+sub+'/misure.json">Misure</a> · <a href="'+sub+'/frames.json">Fotogrammi e sorgenti audio</a></article>')
  }
  page.push('</main><footer><p>Le misure sono riferite al tempo del gioco. Il numero dei fotogrammi parte da zero. Le sorgenti effettive sono rilevate alla chiamata di avvio in Web Audio. Chrome ha l’uscita silenziata per la prova. La misura riguarda la sincronia software e lascia aperte latenza fisica e resa all’ascolto.</p></footer></html>')
  await writeFile('test-results/130/avvio-report.html',page.join('\n'))
}
