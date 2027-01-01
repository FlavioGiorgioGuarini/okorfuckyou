// Private inspection without camera/video permissions. One browser, no exposed route.
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'
const out='test-results/130/cast'
await mkdir(out,{recursive:true})
const port=4478
const server=await createServer({cacheDir:'node_modules/.bench-rail',
 server:{host:'127.0.0.1',port,strictPort:true,hmr:false},
 optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
const frames={opening:[0x1555,0],grip:[0,6.52],turn:[0,7.44],clear:[0,9.73],beyond:[0,19.94],grate:[0x1555,6.97],
  other:[0x2aaa,6.97],crowd:[1,8.35],solo:[0x3ffe,7.4],exit:[0,22.03],wait:[16383,18.64],rush:[16383,23.08],dash:[16383,23.95],
  fingers:[0,6.78,1],post:[0,7.29,2],ankle:[0x2aaa,6.96,3],bars:[0x1555,6.48,4]}
const checks=process.argv.slice(2)
let browser
try {
  await server.listen()
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width:1024,height:576},permissions:[]})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,900))})
  await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>'}))
  await page.goto('http://127.0.0.1:'+port+'/okorfuckyou/screen')
  await page.evaluate(async()=>{
    const {World}=await import('./src/world.ts')
    const {ledger,people,resolve}=await import('./src/story.ts')
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    world.film(true,false)
    world.resize()
    window.capture=([mask,t,angle])=>{
      const history=people.map((p,j)=>resolve(j,p.yesSaves!==!!(mask&1<<j)?'yes':'no'))
      const s={...ledger(history),phase:'ending',stage:13,shotAge:t,hands:[],time:t+223.18,dt:0,
        reduced:false,quality:1,bass:.21,kick:0,high:.35,beat:t*2.7,progress:t/24,previousMask:mask}
      world.render(s)
      const cam=world.camera,cast=world.cast
      if(angle){
        const lens=cam.clone(),deck=-3.584*world.tunnel.rail.vertical
        lens.fov=angle===1?32:angle===3?39:44
        lens.updateProjectionMatrix()
        const xyz=angle===1?[-2.08,deck+2.42,-4.23]:angle===2?[-.03,deck+2.51,-4.56]:angle===3?[-.523,deck+.66,-4.031]:[-.416,deck+2.344,-2.163]
        lens.position.set(...xyz)
        const center=angle===1?[-2.169,deck+2.18,-5.561]:angle===2?[-2.49,deck+1.86,-5.77]:angle===3?[-2.46,deck+.44,-4.87]:[-2.819,deck+2.048,-5.31]
        lens.lookAt(...center)
        world.renderer.clear()
        world.renderer.render(world.scene,lens)
      }
      const actor=cast.people.find(a=>a.frame.visible)
      return {image:canvas.toDataURL('image/jpeg',.91).split(',')[1],cam:cam.position.toArray().map(x=>x.toFixed(2)),xyz:actor?.frame.position.toArray(),visible:cast.people.filter(a=>a.frame.visible).map(a=>a.id)}
    }
  })
  for(const name of checks.length?checks:Object.keys(frames)){
    const {image,...stats}=await page.evaluate(a=>window.capture(a),frames[name])
    await writeFile(out+'/'+name+'.jpg',Buffer.from(image,'base64'))
    console.log(name,JSON.stringify(stats))
    if(errors.length)throw Error(errors.slice(0,2).join(' '))
  }
}finally{
  await browser?.close()
  await server.close()
}
