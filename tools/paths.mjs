import {activeRoster,checkPrompt,memory as readMemory} from './roster-qa.mjs'
import assert from 'node:assert/strict'
import {tsImport} from 'tsx/esm/api'
import {probe,verifyCues} from './cutscene-qa.mjs'

// Input e orologio sostituiti esclusivamente nel browser di collaudo.
export async function paths({pageFor,phase,shot,load},wins=['Neutral','Genocide','Pacifist']){
 const cuts=process.env.QA_CUTS==='1'
 if(cuts)assert.equal(process.env.QA_REALTIME,'1','Pause checks require the regular clock')
 // Hosted runners rasterize WebGL in software. Use the actual lightweight
 // preset for gameplay there. The UI test still covers all 12 viewport sizes.
 const software=process.env.QA_SOFTWARE==='1'
 const landscape=software?{width:667,height:375}:{width:1100,height:620}
 // Limit pixel fill on the CPU-only VM. Keep CSS layout, timing assertions,
 // gesture thresholds, audio clock and every scene intact.
 const page=await pageFor({hasTouch:true,viewport:landscape,deviceScaleFactor:software?.5:1})
 await page.addInitScript(probe)
 // Both menu and full runs need a video source independent of canvas
 // repaints. Keep the real capture pipeline and its freshness limit.
 const {MAX_GAP}=await tsImport('../src/gesture.ts',import.meta.url)
 await page.addInitScript(({software,limit})=>{
   window.rawTestCamera=software
   window.cameraLimit=limit
 },{software,limit:MAX_GAP})
 await page.addInitScript(testHands,process.env.QA_REALTIME==='1')
 // On CPU-only runners the game and the I420 camera compete for the same
 // compositor. Leave a frame free for video delivery between draws while
 // awaiting a vote. Keep native timestamps, the video callback, MAX_GAP
 // and the hold windows intact. Full rate resumes on the first result.
 if(software&&process.env.QA_REALTIME==='1'){
   console.log('SwiftShader · attesa voto a massimo 8 FPS, webcam I420 a 25 Hz, orologio reale')
   await page.addInitScript(paceSoftwareDraws)
 }
 await load(page)
 if(cuts||software||process.env.QA_LIGHT==='1'){
   if(!software||cuts)await page.check('#calm')
   await page.locator('#mixer summary').click()
   await page.selectOption('#preset','0.5')
   await page.locator('#mixer summary').click()
 }
 const interrupt=async name=>{
   const size=page.viewportSize()
   const snapshot=()=>page.evaluate(()=>({
     phase:document.body.dataset.phase,counter:document.querySelector('#counter').textContent,
     chapter:document.querySelector('#chapter').textContent,ms:window.testClock.currentTime*1000,
     memory:localStorage.getItem('okorfuckyou.corse.v2')
   }))
   await page.waitForFunction(()=>window.testClock?.state==='running')
   const start=await snapshot()
   assert.equal(start.phase,name)
   await page.setViewportSize({width:390,height:844})
   await page.locator('#rotate').waitFor()
   await page.waitForFunction(()=>window.testClock.state==='suspended')
   const frozen=await snapshot()
   await page.waitForTimeout(1370)
   assert.deepEqual(await snapshot(),frozen)
   await page.setViewportSize(size)
   await page.locator('#rotate').waitFor({state:'hidden'})
   await page.waitForFunction(ms=>window.testClock.state==='running'&&window.testClock.currentTime*1000>ms+80,frozen.ms)
   const after=await snapshot()
   assert.equal(after.phase,name)
   assert.equal(after.memory,start.memory)
   console.log(name,'pausa di 1370 ms a clock sospeso e ripresa audio senza avanzamento della cronologia')
 }
 const captureState=()=>page.evaluate(()=>[window.workers,...window.tracks.map(t=>t.readyState)])
 await page.click('#enter')
 await page.getByText('RIPROVA',{exact:true}).waitFor()
 await page.waitForFunction(()=>window.tracks[0]?.readyState==='ended')
 assert.deepEqual(await captureState(),[0,'ended'])
 await page.click('#enter')
 try{
   await phase(page,'menu')
 }catch(error){
   console.error('Avvio menu',await page.evaluate(()=>({
     phase:document.body.dataset.phase,
     notice:document.querySelector('#error').textContent,
     hint:document.querySelector('#hint').textContent,
     workers:window.workers,tracks:window.tracks.map(t=>[t.readyState,t.muted]),
     width:document.querySelector('#world').width,camera:window.cameraCounts
   })))
   throw error
 }
 assert.deepEqual(await captureState(),[1,'ended','live'])
 const show=(gestures,label)=>page.evaluate(([list,id])=>{
   window.mode=list
   window.startAttempt(id)
 },[gestures,label])
 const report=async()=>console.log('Video simulato · tempi per gesto in ms',await page.evaluate(()=>window.cameraCounts))
 const release=async()=>{
   await show(['open','open'])
   await page.waitForFunction(()=>['Scegli','Fai lo stesso gesto con entrambe le mani'].includes(document.querySelector('#hint').textContent))
 }
 const memory=()=>readMemory(page)
 const check=async name=>{
   const layout=await page.evaluate(()=>{
     const r=id=>document.querySelector(id).getBoundingClientRect()
     return {gap:r('#guide').top-r('#scene').bottom,top:r('#scene').top-r('header').bottom,inside:r('#action').left>=0&&document.querySelector('#action').scrollWidth<=innerWidth}
   })
   if(layout.gap<-.5||layout.top<0||!layout.inside)throw Error(name+JSON.stringify(layout))
 }
 try{
   if(!wins.length){
     await show(['yes','no'])
     await page.locator('#hint').filter({hasText:/Gesti discordanti|Gesto incerto|Mani sovrapposte|separa le mani/}).waitFor()
     console.log('Discordanza bloccata',await page.textContent('#hint'))
     await page.waitForTimeout(900)
     assert.equal(await page.getAttribute('body','data-phase'),'menu')
     assert.equal(await memory(),null)
     await show([])
     await page.getByText('Mani fuori campo',{exact:true}).waitFor()
     await release()
     await show(['no','open'],'Uscita menu')
     await phase(page,'entry')
     if(software)await report()
     assert.deepEqual(await captureState(),[0,'ended','ended'])
     console.log('Menu con input simulato. Consenso tardivo, calibrazione, discordanza, perdita del segnale e uscita con stream chiuso.')
     return
   }
   for(const [round,win] of wins.entries()){
     let dead=0
     if(round)await release()
     await show(['yes','open'],win+' · ingresso')
     await phase(page,'intro')
     assert.equal(await page.getAttribute('body','data-reel'),String(round))
     assert.equal((await memory())?.runs??'0',String(round))
     assert.match(await page.textContent('#chapter'),/SUTURA\s*\/\s*00/)
     await show(['open','open'])
     if(!round){await page.waitForTimeout(1000);await shot(page,'intro')}
     if(cuts)await interrupt('intro')
     const people=await activeRoster(page)
     const ids=people.map(p=>p.id)
     console.log(win,'formazione congelata',ids.join(' '))
     for(const [i,p] of people.entries()){
       await phase(page,'play')
       await release()
       await checkPrompt(page,p)
       if(!round&&i===0){
        await show(['yes','no']);await page.waitForTimeout(800)
        await show([]);await page.waitForTimeout(700)
        await phase(page,'play')
        await release()
        await shot(page,'first')
       }
       if(!round&&i===1){
         // Interrupt a partial vote. Keep the last confirmed fate and discard this vote.
         const tally=await page.textContent('#counter')
         await show(['yes','open'])
         await page.waitForFunction(()=>document.querySelector('#hint').textContent.includes('mantieni'))
         await page.evaluate(()=>window.tracks.at(-1).dispatchEvent(new Event('ended')))
         await phase(page,'entry')
         assert.deepEqual(await captureState(),[0,'ended','ended'])
         await show(['open','open'])
         await page.click('#enter')
         await phase(page,'play')
         assert.deepEqual(await captureState(),[1,'ended','ended','live'])
         assert.equal(await page.textContent('#counter'),tally)
         await checkPrompt(page,p)
         await release()
       }
       if(!round&&i===2){
         const tally=await page.textContent('#counter')
         await show(['yes','open'])
         await page.waitForFunction(()=>document.querySelector('#hint').textContent.includes('mantieni'))
         const supported=await page.evaluate(()=>{
           const gl=document.querySelector('#world').getContext('webgl2')
           window.loss=gl.getExtension('WEBGL_lose_context')
           window.loss?.loseContext()
           return Boolean(window.loss)
         })
         if(supported){
           await page.locator('#graphics').waitFor()
           await page.waitForTimeout(730)
           await phase(page,'play')
           await page.setViewportSize({width:390,height:844})
           await page.locator('#rotate').waitFor()
           await page.evaluate(()=>window.loss.restoreContext())
           await page.locator('#graphics').waitFor({state:'hidden'})
           await page.waitForTimeout(540)
           await page.setViewportSize(landscape)
           await page.locator('#rotate').waitFor({state:'hidden'})
           // On a software renderer, the first WebGL frame can delay the
           // video callback. Check the release guard *with the hand back*.
           const held=()=>document.querySelector('#handL').textContent==='OK' &&
             document.querySelector('#handR').textContent==='APERTO' &&
             document.querySelector('#hint').textContent.includes('Riapri')
           await page.waitForFunction(held)
           await page.waitForTimeout(730)
           await page.waitForFunction(held)
           await phase(page,'play')
           assert.equal(await page.textContent('#counter'),tally)
           assert.deepEqual(await captureState(),[1,'ended','ended','live'])
           await shot(page,'restored')
           console.log('WebGL ripristinato in verticale. Conferma interrotta, richiesta riapertura, stessa webcam e stesso conteggio.')
         }else console.log('Estensione WEBGL_lose_context assente')
         await release()
       }
       if(!round&&p.wardId===3){
        await show(['yes']);await page.waitForTimeout(850)
        await phase(page,'play')
        await page.setViewportSize({width:390,height:844})
        await page.locator('#rotate').waitFor()
        await show(['yes','yes'])
        await page.waitForTimeout(950)
        await phase(page,'play')
        await page.setViewportSize({width:568,height:260})
        await release()
        await shot(page,'pair-mobile')
       }
       if(!round&&i===8)await page.setViewportSize({width:844,height:390})
       if(i===14 && win==='Genocide'){
         for(const [width,height] of [[568,260],[568,320],[667,375],[844,390]]){
           await page.setViewportSize({width,height})
           await page.waitForTimeout(130)
           await check('Gola '+width+'x'+height)
           await shot(page,'gola-'+width+'x'+height)
         }
       }
       await check(win+' '+i)
       const kill=win==='Genocide'||(win==='Neutral'&&i%2===0)
       const v=p.yesSaves!==kill?'yes':'no'
       if(kill)dead++
       await show(p.pair?[v,v]:[v,'open'],win+' · '+(i+1)+' · '+p.name)
       await phase(page,'result')
       if(i<14){
         const {draft}=await memory()
         assert.deepEqual(draft.ids,ids)
         assert.equal(draft.answers.length,i+1)
         assert.equal(draft.answers.at(-1),v==='yes'?'Y':'N')
       }
       assert.ok((await page.textContent('#scene')).includes(kill?p.dead:p.alive))
       assert.ok((await page.textContent('#counter')).includes(String(dead).padStart(2,'0')+' MORTI'))
       if(!round&&i===9)await shot(page,'result')
       if(cuts&&i===9)await interrupt('result')
     }
     await phase(page,'ending')
     const stored=await memory()
     assert.equal(stored.runs,String(round+1))
     assert.equal(stored.lastShot,round)
     assert.equal(stored.seen,(1<<(round+1))-1)
     assert.equal(stored.lost,win==='Pacifist'?0:win==='Genocide'?32767:21845)
     assert.equal(stored.draft,null)
     assert.deepEqual(stored.previous,ids)
     await page.getByText('Vittoria · '+win,{exact:false}).first().waitFor()
     for(const [i,j] of [1,2,3,4].entries()){
       await page.locator('#scene small').filter({hasText:j+' di 4'}).waitFor()
       await page.waitForTimeout(1400)
       await shot(page,'ending-'+win+(i?'-'+j:''))
       if(cuts&&i===1)await interrupt('ending')
     }
     await phase(page,'replay')
     await verifyCues(page,win,people)
     if(cuts)await interrupt('replay')
     await page.waitForTimeout(800)
     await phase(page,'replay')
     await check('replay')
     console.log(win,dead,'morti, confermato il blocco prima del rilascio')
     await page.setViewportSize(landscape)
   }
   await release()
   await show(['no','open'],'Uscita replay')
   await phase(page,'entry')
   if(software)await report()
   assert.deepEqual(await captureState(),[0,'ended','ended','ended'])
   assert.equal((await memory()).runs,String(wins.length))
   // The document load event precedes the fresh WebGL context, worker and
   // shader warm-up. Wait for the same admission gate as on the first visit.
   const reboot=performance.now()
   await page.reload()
   assert.equal((await memory()).runs,String(wins.length))
   await page.waitForFunction(()=>document.querySelector('#admission[hidden]')&&
     document.querySelector('#enter:enabled')||document.querySelector('#retry:not([hidden])'),null,{timeout:60000})
   assert.equal(await page.isVisible('#retry'),false,await page.textContent('#instruction'))
   assert.equal(await page.isVisible('#admission'),false)
   assert.equal(await page.isEnabled('#enter'),true)
   assert.equal((await memory()).runs,String(wins.length))
   console.log('Riavvio pronto dopo',Math.round(performance.now()-reboot),'ms')
   await page.click('#forget')
   assert.equal(await page.textContent('#forget'),'Confermi?')
   assert.equal((await memory()).runs,String(wins.length))
   await page.click('#forget')
   await page.waitForFunction(()=>!localStorage.getItem('okorfuckyou.corse.v2'))
   assert.equal(await memory(),null)
   console.log('Memoria invariata dopo reload, doppia conferma e cancellazione riuscite.')
 }catch(e){
   await shot(page,'failed')
   console.error(await page.evaluate(()=>({
     phase:document.body.dataset.phase,
     hint:document.querySelector('#hint').textContent,
     scene:document.querySelector('#scene').textContent,
     error:document.querySelector('#error').textContent,
     tracks:window.tracks.map(t=>[t.readyState,t.muted]),workers:window.workers,
     current:window.cameraCounts.current,
     camera:window.cameraCounts
   })))
   throw e
 }finally{await page.close()}
}

export function paceSoftwareDraws(){
  const frame=window.requestAnimationFrame.bind(window)
  const cancel=window.cancelAnimationFrame.bind(window)
  const pending=new Map()
  window.requestAnimationFrame=callback=>{
    if(document.body?.dataset.phase!=='play')return frame(callback)
    const due=performance.now()+125
    const id=frame(function present(time){
      if(document.body?.dataset.phase==='play'&&time<due){
        pending.set(id,frame(present))
        return
      }
      pending.delete(id)
      callback.call(window,time)
    })
    pending.set(id,id)
    return id
  }
  window.cancelAnimationFrame=id=>{
    cancel(pending.get(id)??id)
    pending.delete(id)
  }
}

export function testHands(realtime){
   if(!realtime){
     const real=window.requestAnimationFrame.bind(window)
     let offset=0
     window.requestAnimationFrame=cb=>real(time=>{
       // Only speed up the result panels. Keep intro, ending and capture in real time.
       if(document.body?.dataset.phase==='result')offset+=75
       cb(time+offset)
     })
   }
   const counts=window.cameraCounts={sent:0,posted:0,maxGap:0,backpressure:0,choices:{}}
   let lastFrame=0,attempt
   const metrics=()=>({samples:0,maxDelay:0,maxGap:0,late:0,gaps:0,bestSpan:0})
   // A response describes timing only. Decisions are still made exclusively
   // by the game's tracker and Gate. Do not mix the next phase or a held
   // replay pose into the timing of the actual choice.
   window.startAttempt=label=>{
     const gesture=window.mode.join('+')||'none'
     const phase=document.body.dataset.phase
     const row=counts.current={label,gesture,phase,...metrics(),posted:0}
     const total=label?(counts.choices[gesture]??=metrics()):undefined
     attempt={row,total,last:undefined,since:undefined}
   }
   function returned(sample,time){
     const {row,total}=sample
     const delay=performance.now()-time
     const gap=time-(sample.last??time)
     const late=delay>window.cameraLimit
     const broken=gap>window.cameraLimit
     sample.last=time
     if(late)sample.since=undefined
     else if(broken||sample.since===undefined)sample.since=time
     for(const m of total?[row,total]:[row]){
       m.samples++
       m.maxDelay=Math.max(m.maxDelay,Math.round(delay))
       m.maxGap=Math.max(m.maxGap,Math.round(gap))
       if(late)m.late++
       if(broken)m.gaps++
       m.bestSpan=Math.max(m.bestSpan,Math.round(time-(sample.since??time)))
     }
   }
   function camera(){
     counts.source=window.rawTestCamera?'I420 25 fps':'canvas 25 fps'
     counts.limitMs=window.cameraLimit
     if(window.rawTestCamera){
       const track=new MediaStreamTrackGenerator({kind:'video'})
       const writer=track.writable.getWriter()
       const data=new Uint8Array(640*480*3/2).fill(128)
       const tick=setInterval(async()=>{
         if(track.readyState!=='live'){clearInterval(tick);return}
         if(!writer.desiredSize){counts.backpressure++;return}
         data.fill(32+(counts.sent++%180),0,640)
         const frame=new VideoFrame(data,{format:'I420',codedWidth:640,codedHeight:480,
           timestamp:Math.round(performance.now()*1000)})
         try{await writer.write(frame)}catch(e){if(track.readyState==='live')throw e}
         finally{frame.close()}
       },40)
       return new MediaStream([track])
     }
     const canvas=document.createElement('canvas')
     canvas.width=640;canvas.height=480
     const c=canvas.getContext('2d')
     const stream=canvas.captureStream(25)
     const tick=setInterval(()=>{
       if(!stream.active){clearInterval(tick);return}
       c.fillStyle=counts.sent++%2?'#111':'#222'
       c.fillRect(0,0,640,1)
     },35)
     return stream
   }
   const delay=window.setTimeout.bind(window)
   // Speed up only the explicit permission watchdog. Give its late result a real video track.
   // Only the deliberately late first permission should time out quickly.
   // The next two calls need the real deadline while the video starts.
   window.setTimeout=(fn,n,...args)=>delay(fn,n===45000&&!window.tracks.length&&document.body?.dataset.phase==='calibration'?700:n,...args)
   window.tracks=[]
   Object.defineProperty(MediaDevices.prototype,'getUserMedia',{value:async config=>{
     if(config.audio!==false)throw Error('audio requested')
     const source=camera()
     window.tracks.push(source.getVideoTracks()[0])
     if(window.tracks.length===1)await new Promise(r=>delay(r,1000))
     return source
   }})
   window.mode=['open','open']
   window.workers=0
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
   const RealWorker=window.Worker
   window.Worker=class {
     constructor(url,options){
       if(options?.name==='prelievo')return new RealWorker(url,options)
       window.workers++
     }
     postMessage({base,frame,time,epoch}) {
       if(frame){
         counts.posted++
         if(lastFrame)counts.maxGap=Math.max(counts.maxGap,Math.round(time-lastFrame))
         lastFrame=time
         frame.close()
       }
       const sample=frame&&attempt?.row.phase===document.body?.dataset.phase?attempt:undefined
       if(sample)sample.row.posted++
       const data=base?{ready:true}:{time,epoch,hands:window.mode.map((g,i)=>pose(g,i?'right':'left'))}
       setTimeout(()=>{
         if(sample)returned(sample,time)
         this.onmessage?.({data})
       },2)
     }
     terminate(){window.workers--}
   }
}
