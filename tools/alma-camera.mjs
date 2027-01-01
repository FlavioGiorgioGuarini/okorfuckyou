import {createServer} from 'vite'
import {chromium} from 'playwright'
import {writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const dir=resolve('test-results/130/alma')
const base='http://127.0.0.1:4634/okorfuckyou/'
const server=await createServer({server:{host:'127.0.0.1',port:4634,strictPort:true,hmr:false,watch:null,open:false}})
await server.listen()
let browser
try{
  const face=process.argv.includes('--head')
  const clip=process.argv.includes('--close')
  const browserName=process.env.QA_ENGINE_NAME??'chrome'
  browser=await chromium.launch({channel:browserName,headless:true})
  const page=await browser.newPage({viewport:{width:768,height:432},permissions:[]})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-1100))})
  await page.route(base+'alma',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>body{margin:0}</style><canvas width=768 height=432></canvas>'}))
  await mkdir(dir,{recursive:true})
  await page.goto(base+'alma')
  await page.evaluate(async({face,clip})=>{
    const T=await import('./node_modules/three/build/three.module.js')
    const {grainTexture}=await import('./src/art/ink.ts')
    const {glassPose}=await import('./src/art/almaPose.ts')
    const model=face?new (await import('./src/art/almaRig.ts')).AlmaRig():new (await import('./src/art/alma.ts')).Alma(grainTexture())
    await model.ready
    const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true})
    const scene=new T.Scene(),eye=new T.PerspectiveCamera(53.130102,16/9,.02,16)
    renderer.setClearColor(0x454545)
    scene.add(model)
    const near=new T.OrthographicCamera(-1,1,.5,-.5,.1,100),front=new T.Scene()
    near.position.z=2
    const gloves=new (await import('./src/art/gloves.ts')).Gloves(grainTexture())
    const {shot}=await import('./src/art/cinema.ts')
    if(!face)front.add(gloves,model.grip)
    renderer.autoClear=false
    window.portrait=(t,angle=0,aspect=16/9,portrait=false,headOnly=face)=>{
      const s=t<0?{phase:'scare',event:{kind:'palms',age:t+2.26,impact:2.26,rush:.118,duration:2.26,final:true,reduced:false},reduced:false}:{phase:'ending',deaths:0,progress:t/24,reduced:false}
      const pose=glassPose(t,aspect,false)
      if(face)model.draw(pose)
      else{
        const play={...s,time:t,hands:[],dt:1/60,deaths:0}
        gloves.draw(play,aspect,shot(play))
        model.draw(play,aspect,gloves.cuffs)
        if(headOnly){model.children[0].visible=false;model.children[2].visible=false}
      }
      eye.aspect=aspect
      eye.zoom=clip||portrait?1.13:1
      eye.updateProjectionMatrix()
      const a=angle*Math.PI/180
      const target=new T.Vector3(pose.faceX,pose.faceY,pose.glassZ-.56)
      if(angle){
        eye.position.set(1.61*Math.sin(a),0,1.61*Math.cos(a)).add(target)
        eye.lookAt(target)
      }else{
        eye.position.set(0,0,1)
        eye.lookAt(0,0,0)
      }
      const h=clip||portrait?832:432
      renderer.setSize(Math.round(h*aspect),h)
      renderer.clear()
      renderer.render(scene,eye)
      const n=renderer.info.render.triangles
      if(t>=8.28&&!face){
        near.left=-aspect/2;near.right=aspect/2;near.updateProjectionMatrix()
        renderer.clearDepth()
        renderer.render(front,near)
      }
      return [canvas.toDataURL('image/jpeg',.962).split(',')[1],n]
    }
  },{face,clip})
  let max=0
  const heads=[[0,0],[.5,0],[1.1,0],[1.84,0],[2.67,0],[0,42],[.4,88],[2.9,-51]]
  const queue=clip?[[0,0],[1.81,0]]:face?heads:
    [[-.04,0],[0,0],[.096,0],[.37,0],[.92,0],[1.73,0],[2.5,0],[3.57,0],[5.3,0],[6.49,0],[6.51,0],[8.7,0],[0,23],[.19,-34],[0,0,1.33],[.094,0,1.12,true],[1.81,0,1.12,true],[2.5,81],[2.1,-58],[9.18,0],[9.5,0],[10.49,0,1.52,true],[11.52,0],[12.3,0]]
  for(const [i,[t,angle,aspect,portrait]] of queue.entries()){
    const [data,n]=await page.evaluate(([t,a,asp,portrait])=>window.portrait(t,a,asp??16/9,portrait),[t,angle,aspect,portrait])
    max=Math.max(n,max)
    assert.deepEqual(errors,[])
    const filename=(face?'testa':'scena')+(clip?'-zoom':'')+'-'+String(i).padStart(2,'0')+'.jpg'
    await writeFile(dir+'/'+filename,Buffer.from(data,'base64'))
  }
  if(!clip&&!face&&process.argv.includes('--both')){
    for(const [i,pair] of heads.entries()){
      const [data]=await page.evaluate(([t,a])=>window.portrait(t,a,16/9,false,true),pair)
      assert.deepEqual(errors,[])
      await writeFile(dir+'/testa-'+String(i).padStart(2,'0')+'.jpg',Buffer.from(data,'base64'))
    }
  }
  console.log('Massimo triangoli campionato',max)
}finally{await browser?.close();await server.close()}
