import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
 const dir="dist"
  const server=await preview({build:{outDir:dir},preview:{host:'127.0.0.1',port:4497,strictPort:true}})
  try{
   const page=await browser.newPage({viewport:{width:960,height:540}})
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   await page.addInitScript(()=>{
    const real=window.requestAnimationFrame.bind(window)
    let step=0,now=0
    const frames=[]
    window.requestAnimationFrame=callback=>real(t=>{
      if(!now)now=t
      now+=++step<=520?25:1000/60
      return callback(now)
    })
    window.check=()=>({step,frames})
    const gl=WebGL2RenderingContext.prototype
    const bind=gl.bindFramebuffer, draw=gl.drawElements
    let fb
    gl.bindFramebuffer=function(target,b){
      if(target===this.FRAMEBUFFER||target===this.DRAW_FRAMEBUFFER)fb=b
      return bind.call(this,target,b)
    }
    gl.drawElements=function(mode,n,...args){
      if(!fb&&n===6&&mode===this.TRIANGLES)frames.push([step,now,this.drawingBufferWidth])
      return draw.call(this,mode,n,...args)
    }
   })
   await page.goto(server.resolvedUrls.local[0])
   await page.waitForFunction(()=>window.check().step>=1200,null,{polling:250,timeout:50000})
   const {frames}=await page.evaluate(()=>window.check())
   const during=frames.filter(([n])=>n>=365&&n<=520)
   const fps=(during.length-1)*1000/(during.at(-1)[1]-during[0][1])
   const width=frames.at(-1)[2]
   const bundle=await page.locator('script[type=module]').getAttribute('src')
   console.log({bundle,fps,count:during.length,width,errors})
   assert.deepEqual(errors,[])
   assert.ok(during.every(x=>x[2]===480))
   assert.ok(Math.abs(fps-30)<.4)
   assert.ok(width>480)
   await page.close()
  } finally {await server.close()}
}finally{await browser.close()}
