import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'
const out='test-results/201/portraits-'+Date.now()
await mkdir(out,{recursive:true})
const port=4493
const server=await createServer({cacheDir:'node_modules/.bench-props',
 server:{host:'127.0.0.1',port,strictPort:true,hmr:false},
 optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width:960,height:540},permissions:[]})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1250))})
  await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>'}))
  await page.goto('http://127.0.0.1:'+port+'/okorfuckyou/screen')
  await page.evaluate(async()=>{
    const {World}=await import('./src/world.ts')
    const {activate,draw,catalogue,people,wardOf}=await import('./src/campaign.ts')
    const {ledger,resolve}=await import('./src/story.ts')
    const {reactionFor,reactionPose,reactionTiming}=await import('./src/reactions.ts')
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    world.film(true,false)
    const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
    const width=416,height=234
    sheet.width=3*width
    sheet.height=5*height
    window.capture=([idx])=>{
      const id=catalogue[idx].id,first=draw(0,0n)
      const stage=first.findIndex(item=>wardOf(Number(item.slice(1))-1)===wardOf(idx))
      first[stage]=id
      activate(first)
      const images=[],pose=[]
      for(let j=0;j<3;j++){
        const dead=j===2
        const history=people.slice(0,stage+Number(j!==0)).map((p,i)=>resolve(i,p.yesSaves!==(i===stage&&dead)?'yes':'no'))
        const t=j===0?2.45:reactionTiming(stage,dead)+(dead?0.37:0.64)
        const r=j?reactionPose(reactionFor(stage,dead,people[stage].pair,history),t,false):undefined
        const s={...ledger(history),phase:j?'result':'play',stage,shotAge:t,hands:[],time:t+17*stage+2.18,dt:0,
          reduced:false,quality:1,bass:.21,kick:0,high:.35,beat:t*2.7,progress:t/3.5,previousMask:0,reaction:r,introId:0,variation:0}
        if(dead)for(const start of [0,.061,.17,.265]){
          const when=reactionTiming(stage,true)+start
          const reaction=reactionPose(reactionFor(stage,true,people[stage].pair,history),when,false)
          world.render({...s,shotAge:when,time:s.time-t+when,progress:when/3.5,reaction})
        }
        world.render(s)
        const cam=world.camera,cast=world.cast
        const actor=cast.people[stage]
        if(!actor.frame.visible)throw Error('Missing '+id)
        if(!j){
          // Extra three-quarter view on the waiting performer, light and materials in the real room.
          const lens=cam.clone()
          lens.fov=52;lens.updateProjectionMatrix()
          const {x,y,z}=actor.frame.position,d=Math.sign(x),prone=Math.abs(actor.frame.rotation.x)>.7
          const a=prone?[x+2.22,y+1.84,z+1.02]:[x-1.42*d,y+1.97,z+3.01]
          lens.position.set(...a)
          lens.lookAt(x,y+(prone?.38:1.55),z-(prone?1.32:0))
          world.renderer.setRenderTarget(world.target)
          world.renderer.clear();world.renderer.render(world.scene,lens)
          world.renderer.setRenderTarget(null);world.renderer.render(world.post,world.quad)
        }
        ctx.drawImage(canvas,j*width,(idx%5)*height,width,height)
        ctx.fillStyle='rgba(0,0,0,.8)';ctx.fillRect(j*width,(idx%5)*height,164,22)
        ctx.font='14px monospace';ctx.fillStyle='white'
        ctx.fillText(id+' '+people[stage].name+' '+['posa','vive','muore'][j],j*width+5,(idx%5)*height+16)
        images.push(canvas.toDataURL('image/jpeg',.91).split(',')[1])
        pose.push([t,cam.position.toArray(),actor.joints.head.p.toArray(),actor.body.material.uniforms.portrait.value,cast.keepsakes.held.name])
      }
      return {id,images,pose,group:Math.floor(idx/5)+1,sheet:idx%5===4?sheet.toDataURL('image/jpeg',.89).split(',')[1]:null}
    }
  })
  const stats=[]
  const start=1,end=100
  for(let i=start-1;i<end;i++){
    const {id,images,pose,group,sheet}=await page.evaluate(a=>window.capture(a),[i])
    const save=(path,data)=>writeFile(out+'/'+path+'.jpg',Buffer.from(data,'base64'))
    for(let j=0;j<images.length;j++)await save(id+'-'+['posa','vive','muore'][j],images[j])
    if(sheet){
      await save('sheet-'+String(group).padStart(2,'0'),sheet)
      console.log(group,id,pose[0].slice(3))
    }
    stats.push({id,pose})
    if(errors.length)throw Error(errors.slice(0,2).join(' '))
  }
  await writeFile(out+'/stats-'+start+'-'+end+'.json',JSON.stringify(stats))
}finally{
  await browser?.close()
  await server.close()
}
