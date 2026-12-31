import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Input e orologio sostituiti esclusivamente nel browser di collaudo.
export async function paths({pageFor,phase,shot,load},wins=['Neutral','Genocide','Pacifist']){
 const people=JSON.parse(await readFile('src/people.json','utf8'))
 const page=await pageFor({hasTouch:true,viewport:{width:1100,height:620}})
 await page.addInitScript(()=>{
   const real=window.requestAnimationFrame.bind(window)
   let epoch=0
   window.requestAnimationFrame=cb=>real(time=>{
     if(cb.name==='capture')return cb(time)
     if(time>epoch)epoch=time
     epoch+=95
     cb(epoch)
   })
   const canvas=document.createElement('canvas')
   canvas.width=640;canvas.height=480
   const c=canvas.getContext('2d')
   const source=canvas.captureStream(25)
   const refresh=setInterval(()=>c.fillRect(0,0,1,1),35)
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async config=>{
     if(config.audio!==false)throw Error('audio requested')
     return source
   }})
   window.mode=['open','open']
   function pose(gesture,side){
     const x=side==='left'?.22:.78
     const p=(dx,y)=>({x:x+dx*(side==='left'?1:-1),y,z:0})
     const points=[p(0,.84),p(-.08,.77),p(-.12,.70),p(-.15,.62),p(-.18,.54)]
     for(const [i,dx] of [-.09,-.03,.03,.09].entries()){
       const y=.53+Math.abs(i-1)*.025
       points.push(p(dx,y),p(dx,y-.12),p(dx,y-.21),p(dx,y-.28))
       if(gesture==='no'&&i!==1)points.splice(points.length-2,2,p(dx,y),p(dx,y+.08))
     }
     if(gesture==='yes')points.splice(5,4,p(-.09,.55),p(-.11,.42),p(-.16,.45),p(-.18,.54))
     if(gesture==='no')points[4]=p(-.04,.60)
     return {gesture,side,points}
   }
   window.Worker=class {
     postMessage({base,frame,time,epoch}) {
       frame?.close()
       const data=base?{ready:true}:{time,epoch,hands:window.mode.map((g,i)=>pose(g,i?'right':'left'))}
       setTimeout(()=>this.onmessage?.({data}),2)
     }
     terminate(){clearInterval(refresh)}
   }
 })
 await load(page)
 await page.click('#enter')
 await phase(page,'menu')
 const show=gestures=>page.evaluate(list=>window.mode=list,gestures)
 const release=async()=>{
   await show(['open','open'])
   await page.waitForFunction(()=>['Scegli','Fai lo stesso gesto con entrambe le mani'].includes(document.querySelector('#hint').textContent))
 }
 const check=async name=>{
   const layout=await page.evaluate(()=>{
     const r=id=>document.querySelector(id).getBoundingClientRect()
     return {gap:r('#guide').top-r('#scene').bottom,top:r('#scene').top-r('header').bottom,inside:r('#action').left>=0&&document.querySelector('#action').scrollWidth<=innerWidth}
   })
   if(layout.gap<-.5||layout.top<0||!layout.inside)throw Error(name+JSON.stringify(layout))
 }
 try{
   for(const [round,win] of wins.entries()){
     let dead=0
     if(round)await release()
     await show(['yes','open'])
     await phase(page,'intro')
     await show(['open','open'])
     if(!round){await page.waitForTimeout(1000);await shot(page,'intro')}
     for(const [i,p] of people.entries()){
       await phase(page,'play')
       await release()
       assert.ok((await page.textContent('#scene')).includes(p.ask))
       if(!round&&i===0){
        await show(['yes','no']);await page.waitForTimeout(800)
        await show([]);await page.waitForTimeout(700)
        await phase(page,'play')
        await release()
        await shot(page,'first')
       }
       if(!round&&i===3){
        await show(['yes']);await page.waitForTimeout(850)
        await phase(page,'play')
        await page.setViewportSize({width:390,height:844})
        await page.locator('#rotate').waitFor()
        await show(['yes','yes'])
        await page.waitForTimeout(950)
        await phase(page,'play')
        await page.setViewportSize({width:568,height:320})
        await release()
        await shot(page,'pair-mobile')
       }
       if(!round&&i===8)await page.setViewportSize({width:844,height:390})
       await check(win+' '+i)
       const kill=win==='Genocide'||(win==='Neutral'&&i%2===0)
       const v=p.yesSaves!==kill?'yes':'no'
       if(kill)dead++
       await show(p.pair?[v,v]:[v,'open'])
       await phase(page,'result')
       assert.ok((await page.textContent('#scene')).includes(kill?p.dead:p.alive))
       assert.ok((await page.textContent('#counter')).includes(String(dead).padStart(2,'0')+' MORTI'))
       if(!round&&i===9)await shot(page,'result')
     }
     await phase(page,'ending')
     await page.getByText('Vittoria · '+win,{exact:false}).first().waitFor()
     await shot(page,'ending-'+win)
     await phase(page,'replay')
     await page.waitForTimeout(800)
     await phase(page,'replay')
     await check('replay')
     console.log(win,dead,'morti, confermato il blocco prima del rilascio')
     await page.setViewportSize({width:1100,height:620})
   }
   await release()
   await show(['no','open'])
   await phase(page,'entry')
 }catch(e){
   await shot(page,'failed')
   console.error(await page.evaluate(()=>[document.body.dataset.phase,...['hint','scene','error'].map(id=>document.getElementById(id).textContent)]))
   throw e
 }finally{await page.close()}
}
