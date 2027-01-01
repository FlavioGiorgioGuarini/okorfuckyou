// Private visual QA. No game inputs or permission requests. The diagnostic
// camera samples the actual renderer, rig, light and verdict. No exported mode.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'

const task=process.argv[2]??'smoke'
const dir=resolve('test-results/130/volto')
const tracker=[],errors=[],rows=[]
const size=task==='movie'?520:task==='uv'?900:task==='angles'?420:640
const base='http://127.0.0.1:4627/okorfuckyou/'
const ports={host:'127.0.0.1',port:4627,strictPort:true,hmr:false,watch:null,open:false}
const server=await createServer({server:ports,plugins:[{
  name:'qa-derma',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/art/faceMaterial.ts'))return code.replace('function skinResolution(){','function skinResolution(){ if(window.uvQA)return window.uvQA;')
    if(id.endsWith('/src/art/mask.ts'))return code.replace('export function faceLod(s:WorldState) {','export function faceLod(s:WorldState) {if(window.lodQA!==undefined)return window.lodQA;')
  }
}]})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:task==='alma'?1152:size,height:size},permissions:[]})
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,3200))})
page.on('request',req=>{if(req.method()!=='GET'||(!req.url().startsWith(base)&&!req.url().startsWith('blob:')&&!req.url().startsWith('data:'))) errors.push(req.method()+' '+req.url().slice(0,130))})
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
await page.route(base+'qa',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'}))
await page.route(base+'art/v4/derma-2048.png',route=>route.fulfill({contentType:'image/png',path:dir+'/derma-2048.png'}))
async function open(uv=1024){
  await page.goto(base+'qa')
  const result=await page.evaluate(async uv=>{
    window.uvQA=uv
    const [{World},{ledger,resolve,people},{reactionFor,reactionPose,reactionTiming},{plan}]=await Promise.all([
      import('./src/world.ts'),import('./src/story.ts'),import('./src/reactions.ts'),import('./src/events.ts')])
    const canvas=document.querySelector('canvas'),now=performance.now()
    const W=new World(canvas)
    await W.ready
    if(W.mask.materials.dermis.uniform.value.image.width!==uv)throw Error('Mappa non caricata '+uv)
    const ready=performance.now()-now
    const material=W.mask.materials
    const renderer=W.renderer
    const panel=document.createElement('canvas'),ctx=panel.getContext('2d',{alpha:false})
    panel.width=canvas.width;panel.height=canvas.height
    const view=new (W.camera.constructor)(canvas.width===900?31:54,1,.05,60)
    const state=({phase='result',index=0,dead=false,mask=0,t=0,reduced=false,attack=false,lod=0})=>{
      const history=people.slice(0,index+1).map((p,j)=>resolve(j,p.yesSaves!==(index===j?dead:!!(mask&1<<j))?'yes':'no'))
      const cue=reactionFor(index,dead,people[index].pair,history,1)
      const reaction=phase==='result'?reactionPose(cue,t,reduced):undefined
      const events=attack?plan(history,'volto',reduced).queue:[]
      const event=attack?events.find(c=>c.event?.kind===attack)?.event:undefined
      if(attack&&!event)throw Error('Evento assente '+attack)
      const age=event&&phase==='scare'?Math.max(0,event.impact+t):t
      return {...ledger(history),phase,stage:index,age,shotAge:age,hands:[],time:age+1.733,dt:1/60,reduced,
        quality:1,bass:.25,kick:.43,high:.35,beat:age*2.7,progress:age/(phase==='ending'?24:event?.duration||3.5),reaction,
        event:event?{...event,age:phase==='ending'?event.impact+t:age}:undefined,variation:.357,introId:0,previousMask:0}
    }
    function draw(opts){
      const {az=0,el=0,lod=0,post=true,full=false,background=null}=opts
      window.lodQA=lod
      const s=state(opts)
      W.mask.locked=undefined
      W.render(s)
      if(!full){
        const m=W.mask
        if(m.current.skin.userData.lod!==lod)throw Error('Livello errato')
        const d=canvas.width===900?10.3:11.79
        const a=az*Math.PI/180,b=el*Math.PI/180
        view.position.copy(m.position)
        view.position.x+=d*Math.sin(a)*Math.cos(b)
        view.position.y+=d*Math.sin(b)
        view.position.z+=d*Math.cos(a)*Math.cos(b)
        view.lookAt(m.position)
        m.look(view.position)
        if(background!==null){
          W.tunnel.visible=false
          renderer.setClearColor(background,1)
        }
        renderer.setRenderTarget(post?W.target:null)
        renderer.clear()
        renderer.render(W.scene,view)
        if(post){
          W.uniforms.center.value.set(.5,.5)
          W.uniforms.focus.value=0
          W.uniforms.iris.value=0
          renderer.setRenderTarget(null)
          renderer.render(W.post,W.quad)
        }
        if(background!==null){
          W.tunnel.visible=true
          renderer.setClearColor(0,1)
        }
      }
      return s
    }
    window.picture=(opts,format='image/jpeg')=>{
      const s=draw(opts)
      ctx.drawImage(canvas,0,0)
      return {data:panel.toDataURL(format,.94).split(',')[1],phase:s.phase,age:s.shotAge,lod:W.mask.current.skin.userData.lod,
        deaths:s.deaths,pressure:s.reaction?.glitch,triangles:renderer.info.render.triangles}
    }
    window.pair=(index,t,mask)=>{
      if(panel.width!==canvas.width*2){
        panel.width=canvas.width*2
        panel.height=canvas.height+100
      }
      ctx.fillStyle='#0a0a0b'
      ctx.fillRect(0,0,panel.width,panel.height)
      for(const dead of [false,true]){
        draw({index,t,dead,mask})
        ctx.drawImage(canvas,Number(dead)*canvas.width,64)
        ctx.fillStyle='#fff'
        ctx.font='bold 20px monospace'
        ctx.fillText(dead?'MUORE':'VIVE',Number(dead)*canvas.width+20,canvas.height+89)
      }
      ctx.fillStyle='#fff'
      ctx.font='bold 22px monospace'
      ctx.fillText(String(index+1).padStart(2,'0')+' / '+people[index].name.toUpperCase()+'     '+people[index].place.toUpperCase(),20,40)
      ctx.font='17px monospace'
      ctx.fillText(t.toFixed(2)+' s     3.50 s',panel.width-200,40)
      ctx.fillRect(0,61,panel.width*t/3.5,2)
      return panel.toDataURL('image/jpeg',.91).split(',')[1]
    }
    window.closeQA=()=>W.dispose()
    const warm=performance.now()
    draw({index:3,dead:false,mask:3,t:.67})
    const first=performance.now()-warm
    const map=performance.getEntriesByType('resource').find(r=>r.name.endsWith('derma-'+uv+'.png'))
    return {uv,ready,first,fetch:map?.duration,bytes:map?.decodedBodySize,device:renderer.getContext().getParameter(renderer.getContext().VERSION),width:canvas.width}
  },uv)
  tracker.push(result)
  console.log(result)
  assert.deepEqual(errors,[])
}
async function shot(name,opts,png=false){
 const {data,...result}=await page.evaluate(([opts,png])=>window.picture(opts,png?'image/png':'image/jpeg'),[opts,png])
 await writeFile(dir+'/'+name+(png?'.png':'.jpg'),Buffer.from(data,'base64'))
 rows.push({name,opts,result})
 if(errors.length)assert.deepEqual(errors,[])
}
const peak=[.523,.926,.674,.873,.578,.732,.729,.787,.591,.876,.774,1.255,.544,.884,.727,1.455,.607,.681,.599,.854,.637,.733,.806,1.491,.748,1.069,.826,1.418]
const people=JSON.parse(await readFile('src/people.json'))
const reference=0b010011010101
try{
 await mkdir(dir,{recursive:true})
 if(task==='uv'){
   for(const size of [512,1024,2048]){
     await open(size)
     for(const [index,dead,t] of [[0,false,2.77],[7,true,2.31]]){
       const mask=index===0?0:reference
       await shot('derma-'+size+'-'+index,{index,t,dead,mask,post:true},true)
       await shot('raw-'+size+'-'+index,{index,t,dead,mask,post:false},true)
     }
     await page.evaluate(()=>window.closeQA())
   }
 }else{
   await open()
   if(task==='alma'){
     for(const [i,t] of [-.65,-.06,-.00001,.41,1.35,2.4,3.8,5.1,6.49,6.51,7.53,8.35,9.5,10.75,11.93,12.58,13.2,14.4,15.2,16.9,17.42,18.3,20,23.2].entries()){
       await shot('vetro-'+String(i).padStart(2,'0'),{index:13,dead:false,mask:0,t,phase:t<0?'scare':'ending',attack:t<6?'palms':false,full:true})
     }
   }else if(task==='board'){
     for(const [index,person] of people.entries())for(const dead of [false,true]){
       const id=index*2+Number(dead)
       const t=peak[id]
       await shot('pose-'+String(id).padStart(2,'0'),{index,dead,t,mask:reference})
     }
   }else if(task==='angles'){
     const shots=[['bite',2,3,true],['eye',5,31,true],['fall',8,255,true],['plate',11,2047,true],['palms',13,0,false],['double',13,reference,true],['reverse',13,8191,true]]
     for(const [attack,index,mask,dead] of shots){
       for(const lod of [0,1,2])for(const [az,el,background] of [[-36,0,0x151515],[39,0,0xdadae0],[0,29,0x111111],[0,-31,0xbfbfbf]]){
         await shot([attack,lod,az,el].join('_'),{phase:'scare',attack,index,mask,dead,lod,az,el,t:0,background,post:el===0})
       }
     }
   }else if(task==='movie'){
     const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','image2pipe','-c:v','mjpeg','-framerate','30','-i','-','-filter_threads','1','-an','-vcodec','libx264','-preset','veryfast','-threads','1','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart',dir+'/film-local.tmp.mp4'],{stdio:['pipe','ignore','inherit']})
     const done=once(ff,'exit')
     for(let i=0;i<14;i++){
       for(let n=0;n<105;n++){
         const data=await page.evaluate(([i,n,mask])=>window.pair(i,n/30,mask),[i,n,reference])
         if(!ff.stdin.write(Buffer.from(data,'base64')))await once(ff.stdin,'drain')
       }
       console.log('Coppia',i+1,people[i].name)
       assert.deepEqual(errors,[])
     }
     ff.stdin.end()
     assert.equal((await done)[0],0)
     await rename(dir+'/film-local.tmp.mp4',dir+'/Interpretazioni.mp4')
   }else{
     await shot('riposo',{index:0,t:2.99})
     await shot('trazione',{index:0,t:.53})
     await shot('emorragia',{index:13,dead:true,mask:16383,t:1.75})
     await shot('occhio',{phase:'scare',attack:'eye',index:5,mask:31,dead:true,t:0})
     await shot('sollievo',{index:13,mask:8191,dead:false,t:.82})
     await shot('riparazione',{index:13,mask:8191,dead:false,reduced:true,t:.82})
   }
   await page.evaluate(()=>window.closeQA())
 }
 assert.deepEqual(errors,[])
 console.log('Controlli completati',task,rows.length,'fotogrammi fissi',browser.version())
}finally{
 await writeFile(dir+'/'+task+'.json',JSON.stringify({browser:browser.version(),base,tracker,rows,errors},null,2))
 await browser.close()
 await server.close()
}
