import {createServer} from 'vite'
import {chromium} from 'playwright'
import {writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const dir=resolve('test-results/130/volto')
const base='http://127.0.0.1:4627/okorfuckyou/'
const server=await createServer({server:{host:'127.0.0.1',port:4627,strictPort:true,hmr:false,watch:null,open:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:960,height:540},permissions:[]})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-1100))})
await page.route(base+'qa',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>body{margin:0}</style><canvas width=960 height=540></canvas>'}))
try{
  await mkdir(dir,{recursive:true})
  await page.goto(base+'qa')
  await page.evaluate(async()=>{
    const [T,{Alma},{grainTexture}]=await Promise.all([import('./node_modules/three/build/three.module.js'),import('./src/art/alma.ts'),import('./src/art/ink.ts')])
    const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas})
    const scene=new T.Scene(),eye=new T.PerspectiveCamera(53.130102,16/9,.02,9)
    renderer.outputColorSpace=T.LinearSRGBColorSpace
    renderer.setClearColor(0x5c5c5c)
    eye.position.z=1
    const A=new Alma(grainTexture())
    scene.add(A)
    window.portrait=(t,reduced=false,aspect=16/9)=>{
      const s=t<0?{phase:'scare',event:{kind:'palms',age:t+2.26,impact:2.26},reduced}:{phase:'ending',deaths:0,progress:t/24,reduced}
      A.draw(s,aspect)
      eye.aspect=aspect
      eye.updateProjectionMatrix()
      renderer.setSize(Math.round(540*aspect),540)
      renderer.render(scene,eye)
      return [canvas.toDataURL('image/jpeg',.962).split(',')[1],renderer.info.render.triangles]
    }
  })
  let max=0
  for(const [i,t] of [-.65,-.06,0,.41,1.35,2.4,3.8,5.1,6.49,6.51,7.53,8.35].entries()){
    const [data,n]=await page.evaluate(t=>window.portrait(t),t)
    max=Math.max(n,max)
    assert.deepEqual(errors,[])
    await writeFile(dir+'/alma-'+String(i).padStart(2,'0')+'.jpg',Buffer.from(data,'base64'))
  }
  console.log('Massimo triangoli campionato',max)
}finally{await browser.close();await server.close()}
