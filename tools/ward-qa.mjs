import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [label='current',group='first',widthText='960']=process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/i)
const dir='test-results/140/'+label
const width=Number(widthText),height=Math.round(width*9/16)
await mkdir(dir,{recursive:true})
const server=await createServer({base:'/okorfuckyou/',cacheDir:'node_modules/.ward',server:{hmr:false,watch:null,host:'127.0.0.1',port:4761,strictPort:true},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[],assets=new Set(),info={}
  page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon')){errors.push(m.text());console.error(m.text().slice(-890))}})
  await page.route('**/*',r=>{
    const url=new URL(r.request().url())
    if(url.pathname.endsWith('.glb'))assets.add(url.pathname)
    if((url.protocol.startsWith('http')&&url.hostname!=='127.0.0.1')||/\.(mp4|webm|mov)/.test(url.pathname)){errors.push(url.pathname);return r.abort()}
    return r.continue()
  })
  await page.goto('http://127.0.0.1:4761/okorfuckyou/tools/ward-inspect.html')
  await page.waitForFunction(()=>window.review!=null,null,{timeout:30000})
  const snap=async(name,spec={})=>{
    const {meta,data}=await page.evaluate(opts=>{
      const r=window.review,meta=r.expose({phase:'play',id:1,t:1.55,mask:1,subject:'scene',yaw:0,kind:null,mode:'normal',isolate:false,lift:0,zoom:1,glass:true,grade:1,...opts})
      return {meta,data:r.canvas.toDataURL('image/jpeg',.95).split(',')[1]}
    },spec)
    assert(data.length>2000,name)
    info[name]={spec,...meta}
    await writeFile(dir+'/'+name+'.jpg',Buffer.from(data,'base64'))
  }
  if(group==='first'||group==='full'){
    for(const mode of ['normal','clean','neutral'])await snap('dario-'+mode,{mode})
    for(const subject of ['neck','filter','actor','carriage','head'])for(const yaw of [0,47,145])await snap(subject+yaw,{subject,yaw,mode:'light'})
    for(const mask of [1,3])await snap('valve'+mask,{phase:'result',t:1.27,mask})
    for(const t of [.125,1.3,4.2])for(const yaw of [0,48])await snap('alma-'+t+'-'+yaw,{phase:'ending',t,mask:0,yaw,subject:yaw?'alma':'scene',glass:!yaw})
    for(const mask of [16382,8191,5461,10922])await snap('grate'+mask,{phase:'ending',t:8.3,mask})
    for(const t of [3.4,8.5,13.33])await snap('red'+t,{phase:'ending',t,mask:16383})
  }
  if(group==='rooms'||group==='full'){
    for(let id=0;id<14;id++){
      const tag=String(id+1).padStart(2,'0')
      await snap('ward'+tag,{id,mask:5461})
      for(const mask of [0,16383])for(const t of [.32,1.13,2.4])await snap('verdict'+tag+'-'+mask+'-'+t,{phase:'result',id,mask,t})
    }
  }
  if(group==='checks'||group==='full'){
    for(const mode of ['bones','normals','contact','bounds','wire'])await snap(mode,{mode})
    for(const [id,kind] of [[2,'bite'],[5,'eye']])for(const t of [-.21,.04,.3])await snap(kind+t,{phase:'scare',kind,id,mask:16383,t})
  }
  if(group==='timeline'||group==='full'){
    for(let id=0;id<14;id++)for(const t of [1.32,7.53,12.42])
      await snap('prologue-'+String(id+1).padStart(2,'0')+'-'+t,{phase:'intro',id,mask:0,t})
    for(const [kind,id,mask] of [['bite',2,7],['eye',5,63],['fall',8,511],['plate',11,4095],['palms',13,0],['double',13,8195],['reverse',13,16383]]){
      for(const [i,t] of [-.24,0,.066,.24].entries())await snap('hit-'+kind+i,{kind,id,mask,t})
    }
    for(const mask of [0,8195,16383])for(const [i,t] of [.47,1.76,4.81,6.37,9.81,12.72,15.25,17.1,19.5,23.41].entries())
      await snap('end-'+mask+'-'+i,{phase:'ending',id:13,t,mask})
    for(const subject of ['neck','filter','head','actor'])for(const yaw of [0,64,147,180])
      await snap('mesh-'+subject+'-'+yaw,{subject,yaw,isolate:true,mode:'light',zoom:1.13})
    for(const [id,kind] of [[2,'bite'],[5,'eye']])for(const grade of [.5,.67,1])await snap(kind+'-lod'+grade,{kind,id,mask:16383,grade,t:.062})
  }
  if(group.startsWith('['))for(const [i,spec] of JSON.parse(group).entries())await snap('view'+i,spec)
  await writeFile(dir+'/data.json',JSON.stringify({info,assets:[...assets],errors},null,1))
  console.log(Object.keys(info).length,Object.values(info)[0],Array.from(assets).filter(s=>s.includes('v6')))
  await page.evaluate(()=>window.review.close())
  assert.equal(errors.length,0,errors.join('\n').slice(-650))
}finally{await browser?.close();await server.close()}
