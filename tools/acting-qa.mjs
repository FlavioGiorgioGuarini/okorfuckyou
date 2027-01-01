// Local WebGL acting comparisons. No entry point, media permissions, audio or webcam.
// node tools/acting-qa.mjs                  current checkout
// OLD=1 node tools/acting-qa.mjs            old checkout at test-results/130/release120
// BOTH=1 OLD_ROOT=<dir> node tools/acting-qa.mjs   old first, current second
// Separate runs also create paired sheets if the other manifest matches the takes.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,readdir,stat,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const dir='test-results/130/acting',legacy=resolve(process.env.OLD_ROOT||'test-results/130/release120')
const versions=process.env.BOTH==='1'?['120','130']:[process.env.OLD==='1'?'120':'130']
const width=1024,height=576,port=4596,limit=34_950_000
const groups={intro:'Prologhi',alive:'Salvataggi',dead:'Morti'}
const {needle}=JSON.parse(await readFile('src/cues.json','utf8'))
assert.equal(needle.seconds.length,14)
const digest=b=>createHash('sha256').update(b).digest('hex')
const present=async path=>stat(path).catch(e=>{if(e.code!=='ENOENT')throw e})
await mkdir(dir,{recursive:true})
const sizes=new Map()
let used=0
for(const file of await readdir(dir,{recursive:true})){
  const s=await stat(dir+'/'+file)
  if(s.isFile()){sizes.set(file,s.size);used+=s.size}
}
async function save(name,data,cap){
  const bytes=Buffer.byteLength(data)
  assert.ok(bytes<=cap,name+' supera il limite individuale')
  used+=bytes-(sizes.get(name)??0)
  assert.ok(used<limit,'Cartella privata vicina a 35 MB. Nessun altro file scritto.')
  await writeFile(dir+'/'+name,data)
  sizes.set(name,bytes)
}
// One fixed sample near each shot's own directing beat. The other two keep
// a wide early/late view of the same 14-second sewing sequence.
const focus=[7.53,4.35,2.52,5.58,9.43,9.87,6.45,3.54,8.32,10.36,5.17,7.53,9.43,7.53]
const previous=[0,5461,0,16383,10922,8195,127,16383,3,4369,2184,5461,0,10922]
const jpegCap=93500,sheetCap=820000
let browser
async function take(version){
  const old=version==='120',root=old?legacy:resolve('.')
  const meta=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'))
  if(old)assert.equal(meta.version,'1.2.0','OLD_ROOT deve contenere il sorgente della 1.2.0')
  await mkdir(dir+'/'+version,{recursive:true})
  const server=await createServer({root,base:'/okorfuckyou/',configFile:false,mode:'production',
    cacheDir:resolve('node_modules/.acting'+version),
    server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null,
      fs:{allow:[root,resolve('node_modules')],deny:['**/.env*','**/.git/**','**/*.local.*']}},
    optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
  let page
  try{
    await server.listen()
    page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,permissions:[]})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,800))})
    await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:
      '<!doctype html><link rel="icon" href="data:,"><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'}))
    await page.goto('http://127.0.0.1:'+port+'/okorfuckyou/screen')
    const names=await page.evaluate(async({old,width,height,times,cap})=>{
      const {World}=await import('./src/world.ts')
      const {ledger,people,resolve}=await import('./src/story.ts')
      const {reactionFor,reactionPose,reactionTiming}=await import('./src/reactions.ts')
      const {reels}=await import('./src/director.ts')
      const canvas=document.querySelector('canvas'),world=new World(canvas)
      await world.ready
      if(!old)world.film(true,false)
      world.resize()
      if(canvas.width!==width||canvas.height!==height)throw Error('Dimensione reale '+canvas.width+' × '+canvas.height)
      function stitch(t){
        const n=times.filter(mark=>mark<=t).length
        const start=times[n-1]??0,end=times[n]??14,a=n?n-.30:0,b=n===14?14:n+.70
        return (a+(b-a)*Math.min(1,(t-start)/(end-start)))/14
      }
      world.renderer.info.autoReset=false
      window.dispose=()=>world.dispose()
      window.frame=({group,id,index,at,prior})=>{
        const intro=group==='intro',dead=group==='dead'
        const phase=intro?'intro':'result',stage=intro?0:id
        // Both outcomes have exactly the same history through the preceding person.
        const mask=(5461&((1<<id)-1))|(Number(dead)<<id)
        const history=people.slice(0,intro?0:id+1).map((p,i)=>resolve(i,p.yesSaves!==!!(mask&1<<i)?'yes':'no'))
        const campaign=id+1
        const mark=intro?at:reactionTiming(id,dead)
        const t=intro?at:[mark-.175,mark,mark+.655][index]
        const cue=intro?null:reactionFor(id,dead,people[id].pair,history,campaign)
        if(cue&&history.at(-1).dead!==dead)throw Error('Verdetto diverso dal piano richiesto')
        const pose={phase,stage,time:t+id*17+2.18,dt:1/60,hands:[],progress:intro?stitch(t):t/3.5,
          kick:.42+.32*Math.sin(t*14),bass:.31+.24*Math.cos(t*9),high:.48,beat:t*2.7,
          reduced:false,quality:1,shotAge:t,introId:id,variation:0,previousMask:prior,
          lastWin:intro&&id===0?null:prior===0?'Pacifist':prior===16383?'Genocide':'Neutral'}
        const data=ledger(history)
        const state={...data,...pose,reaction:cue?reactionPose(cue,t,false):undefined}
        world.renderer.info.reset()
        world.render(state)
        if(world.renderer.getContext().isContextLost())throw Error('Contesto grafico perso')
        const {triangles,calls}=world.renderer.info.render
        let image,quality
        for(quality of [.84,.76,.66,.54,.42,.3,.2]){
          image=canvas.toDataURL('image/jpeg',quality).split(',')[1]
          if(image&&image.length*3/4<=cap)break
        }
        return {image,quality,pose,seed:cue?.seed??campaign,mask:data.torn.reduce((bits,i)=>bits|1<<i,0),
          calls,triangles,glitch:state.reaction?.glitch??0,eye:world.camera.position.toArray()}
      }
      return {intro:reels.map(r=>r[0]),people:people.map(p=>p.name)}
    },{old,width,height,times:needle.seconds,cap:jpegCap})
    const rows=[]
    for(const group of Object.keys(groups)){
      for(let id=0;id<14;id++)for(let index=0;index<3;index++){
        const at=[1.63,focus[id],12.41][index]
        const options={group,id,index,at,prior:previous[id]}
        const {image,...stats}=await page.evaluate(p=>window.frame(p),options)
        assert.deepEqual(errors,[])
        const data=Buffer.from(image,'base64')
        assert.ok(data.length>2200&&stats.triangles>0,'Fotogramma vuoto')
        const file=version+'/'+group+'-'+String(id+1).padStart(2,'0')+'-'+(index+1)+'.jpg'
        await save(file,data,jpegCap)
        rows.push({file,group,id,index,title:group==='intro'?names.intro[id]:names.people[id],
          ...stats,bytes:data.length,sha256:digest(data)})
      }
      console.log(meta.version,group,42,'pose')
    }
    await page.evaluate(()=>window.dispose())
    assert.deepEqual(errors,[])
    const manifest={version:meta.version,width,height,profile:old?'originale':'Cinema senza grana',rows}
    await save(version+'/frames.json',JSON.stringify(manifest,null,2),500000)
    return manifest
  }finally{
    await page?.close()
    await server.close()
  }
}
// The proof page only decodes the captured JPEGs. One bitmap is resident at a time.
async function sheets(sets){
  const page=await browser.newPage({permissions:[]})
  try{
    const allowed=new Map(sets.flatMap(m=>m.rows.map(r=>[r.file,r.sha256])))
    await page.exposeFunction('jpeg',async file=>{
      assert.match(file,/^(120|130)\/(intro|alive|dead)-\d\d-[123]\.jpg$/)
      assert.ok(allowed.has(file))
      const data=await readFile(dir+'/'+file)
      assert.equal(digest(data),allowed.get(file),'Rifare i provini di '+file)
      return data.toString('base64')
    })
    for(const [group,title] of Object.entries(groups)){
      const rows=sets.map(s=>({version:s.version,rows:s.rows.filter(r=>r.group===group)}))
      for(const row of rows)assert.equal(row.rows.length,42)
      const photo=await page.evaluate(async({rows,title,cap})=>{
        const paired=rows.length===2,w=paired?288:320,h=w*9/16,top=63,left=154
        const canvas=document.createElement('canvas'),stride=h+26
        canvas.width=left+rows.length*(3*w+12)
        canvas.height=top+14*stride
        const ctx=canvas.getContext('2d',{alpha:false})
        ctx.fillStyle='#101010'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.imageSmoothingQuality='high'
        ctx.fillStyle='#f0f0f0'
        ctx.font='bold 19px sans-serif'
        ctx.fillText(title,13,35)
        for(const [side,set] of rows.entries()){
          const border=left+side*(3*w+12)
          ctx.font='bold 19px sans-serif'
          ctx.fillText('OK OR FUCK YOU   /   '+set.version+'     ·     1024 × 576',border,35)
          for(const row of set.rows){
            const x=border+row.index*w,y=top+row.id*stride
            const compressed=atob(await window.jpeg(row.file))
            const blob=new Blob([Uint8Array.from(compressed,c=>c.charCodeAt(0))],{type:'image/jpeg'})
            const bitmap=await createImageBitmap(blob)
            ctx.drawImage(bitmap,x,y,w-2,h)
            bitmap.close()
            ctx.font='14px monospace'
            ctx.fillStyle='#ddd'
            ctx.fillText(row.pose.shotAge.toFixed(3).replace('.',',')+' s',x,y+h+17)
            if(!side&&!row.index){
              ctx.font='bold 20px monospace'
              ctx.fillText(String(row.id+1).padStart(2,'0'),13,y+h/2-9)
              ctx.font='14px sans-serif'
              ctx.fillText(row.title,13,y+h/2+17,left-24)
            }
          }
        }
        for(const q of [.87,.79,.69,.58,.47,.35,.23]){
          const encoded=canvas.toDataURL('image/jpeg',q).split(',')[1]
          if(encoded&&encoded.length*3/4<=cap)return encoded
        }
        throw Error('Foglio oltre il budget JPEG')
      },{rows,title,cap:sheetCap})
      const prefix=sets.length===2?'compare-':sets[0].version==='1.2.0'?'120/':'130/'
      await save(prefix+group+'.jpg',Buffer.from(photo,'base64'),sheetCap)
    }
  }finally{await page.close()}
}

try{
  browser=await chromium.launch({channel:'chrome'})
  const sets={}
  for(const v of versions){
    sets[v]=await take(v)
    await sheets([sets[v]])
  }
  for(const v of ['120','130']){
    const file=dir+'/'+v+'/frames.json'
    if(!sets[v]&&await present(file))sets[v]=JSON.parse(await readFile(file,'utf8'))
  }
  if(sets['120']&&sets['130']){
    const identity=m=>m.rows.map(({group,id,index,pose,seed,mask})=>({group,id,index,pose,seed,mask}))
    assert.deepEqual(identity(sets['120']),identity(sets['130']),'Pose diverse. Ripetere con BOTH=1.')
    await sheets([sets['120'],sets['130']])
    console.log('126 coppie a parità di cronologia e clock, 3 confronti')
  }
  console.log(dir,used,'byte')
}finally{
  await browser?.close()
}
