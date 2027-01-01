import {chromium} from 'playwright'
import {preview} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {films} from '../public/sala/v130/catalogo.js'

const base=process.env.QA_BASE||'http://127.0.0.1:4497/okorfuckyou/'
const out='test-results/130/'+(process.env.QA_BASE?'internet':'locale')+'/'
await mkdir(out,{recursive:true})
const server=process.env.QA_BASE?null:await preview({preview:{port:4497,host:'127.0.0.1',strictPort:true}})
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},permissions:[]})
 page.setDefaultTimeout(45000)
 const requested=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',req=>{
  if(!req.url().startsWith(base)||req.method()!=='GET')errors.push(req.url())
  if(req.url().endsWith('.mp4'))requested.push(req.url())
 })
 page.on('response',resp=>{if(resp.status()>=400)errors.push([resp.status(),resp.url()])})
 await page.addInitScript(()=>{
   navigator.mediaDevices.getUserMedia=()=>{throw Error('Acquisizione inattesa')}
   window.ends=[]
   document.addEventListener('ended',e=>{
    const v=e.target
    const {droppedVideoFrames:d,totalVideoFrames:n}=v.getVideoPlaybackQuality()
    window.ends.push({file:v.currentSrc.split('/').pop(),w:v.videoWidth,h:v.videoHeight,s:v.currentTime,d,n})
   },true)
 })
 const snap=name=>page.screenshot({path:out+name+'.jpg',type:'jpeg',quality:88})
 const video=page.locator('#screen')
 async function gate(query){
   const resp=await page.goto(base+'sala/'+query)
   assert.equal(resp.status(),200)
   assert.ok(await page.isVisible('#gate'))
   assert.ok(!await page.isVisible('#hall'))
   await page.click('#admit')
   assert.equal(await page.locator('#reels button').count(),7)
   assert.equal(await video.evaluate(v=>v.paused),true)
 }
 await gate('?film=palms&q=4k#confronto')
 assert.equal(requested.length,0)
 await page.evaluate(async()=>{await Promise.all([...document.images].map(x=>x.decode()))})
 await page.locator('#confronto').scrollIntoViewIfNeeded()
 await snap('confronto')
 await page.click('#back')
 await page.click('#slow')
 await page.click('#hit')
 const target=films.find(f=>f.key==='palms').contact
 await page.waitForFunction(t=>{const v=document.querySelector('video');return !v.seeking&&v.currentTime>t&&v.readyState>=2},target)
 const state=await video.evaluate(v=>[v.currentTime,v.playbackRate,v.videoWidth,v.videoHeight])
 console.log('Impatto',target,state)
 assert.ok(state[0]-target<.65)
 assert.deepEqual(state.slice(1),[.25,3840,2160])
 await page.click('#start')
 await snap('sala')
 await page.click('#slow')
 await page.selectOption('#quality','hd')
 await page.waitForFunction(t=>{const v=document.querySelector('video');return v.videoWidth===1920&&!v.seeking&&Math.abs(v.currentTime-t)<.99},target)
 await page.locator('#level').fill('.22')
 assert.equal(await video.evaluate(v=>v.volume),.22)
 await page.click('#full')
 await page.waitForFunction(()=>!!document.fullscreenElement)
 await page.evaluate(()=>document.exitFullscreen())
 await page.setViewportSize({width:375,height:720})
 await page.evaluate(()=>scrollTo(0,0))
 await snap('telefono')
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.equal(await page.locator('header a').evaluate(a=>a.href),base)
 await page.setViewportSize({width:1280,height:800})
 for(const quality of ['hd','uhd']){
   await gate(quality==='hd'?'':'?q=4k')
   if(process.env.SHORT){
     for(const [i,f] of films.entries()){
       await page.locator('#reels button').nth(i).click()
       await page.waitForFunction(file=>{const v=document.querySelector('video');return v.currentSrc.endsWith(file)&&v.currentTime>.08},f.key+'-'+quality+'.mp4')
       assert.equal(await video.evaluate(v=>v.videoWidth),quality==='hd'?1920:3840)
     }
   }else{
     await page.click('#start')
     for(const [i,f]of films.entries()){
       await page.waitForFunction(i=>window.ends.length>i,i,{timeout:95000})
       const info=await page.evaluate(i=>window.ends[i],i)
       console.log(info.file,info.w,info.h,info.s,info.d,info.n)
       assert.equal(info.file,f.key+'-'+quality+'.mp4')
       assert.equal(info.w,quality==='hd'?1920:3840)
       assert.ok(info.n>0&&Math.abs(f.seconds-info.s)<.04)
     }
   }
 }
 assert.deepEqual(errors,[])
 console.log('Sala verificata',browser.version(),base,process.env.SHORT?'avvii':'sequenze complete')
}finally{await browser.close();await server?.close()}
