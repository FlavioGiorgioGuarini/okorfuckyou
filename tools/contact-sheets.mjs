// Inspect the actual WebGL output without a camera or a debug endpoint in production.
// node tools/contact-sheets.mjs <label> [all|angles|soft|quick|rooms|entry|ending] [--low]
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const label=process.argv[2]||'render'
assert.match(label,/^[a-z0-9-]+$/i)
const dir='test-results/120/'+label
const low=process.argv.includes('--low')
const film=process.argv.includes('--film')
const width=film?960:1280,height=film?540:720
await mkdir(dir,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.knocks',server:{host:'127.0.0.1',port:4476,strictPort:true},
  optimizeDeps:{include:['three','three/addons/loaders/GLTFLoader.js']}})
let browser,encoder
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome'})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())){
    console.log(m.text().slice(0,1700));if(m.type()==='error')errors.push(m.text().slice(0,400))
  }})
  await page.route('**/screen',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas>'}))
  await page.goto('http://127.0.0.1:4476/okorfuckyou/screen')
  await page.evaluate(async low=>{
    const {plan}=await import('./src/events.ts')
    const {World}=await import('./src/world.ts')
    const {ledger,people,resolve}=await import('./src/story.ts')
    const {reactionFor,reactionPose}=await import('./src/reactions.ts')
    const {recallTime}=await import('./src/sound/recall.ts')
    const {needle}=await import('./src/cues.json')
    function needleAt(t){
      const i=needle.seconds.filter(when=>when<=t).length
      const start=needle.seconds[i-1]??0,end=needle.seconds[i]??14
      const a=i?i-.30:0,b=i===14?14:i+.70
      return (a+(b-a)*Math.min(1,(t-start)/(end-start)))/14
    }
    const canvas=document.querySelector('canvas'),world=new World(canvas)
    await world.ready
    const render=world.renderer
    render.info.autoReset=false
    window.dispose=()=>world.dispose()
    window.expose=({phase,t,kind,parallax=0,grade,unlit=false,id=0,mask=0,variation=0,close=false,reduced=false,delta=1/60})=>{
      if(kind)phase='scare'
      const stage=phase==='ending'||phase==='replay'?13:phase==='intro'?0:id
      const length=['ending','replay'].includes(phase)?14:phase==='result'||phase==='scare'?id+1:phase==='play'?id:0
      const history=people.slice(0,length).map((p,i)=>resolve(i,p.yesSaves!==!!(mask&1<<i)?'yes':'no'))
      const data=ledger(history)
      let event
      if(kind||phase==='ending'&&t<6){
        const shot=plan(history,'1',reduced).queue.find(c=>kind?c.event?.kind===kind:c.event?.final)
        if(!shot)throw Error(kind+' assente in '+JSON.stringify(history))
        const base=shot.event
        event={...base,age:Math.max(0,base.impact+t)}
        if(base.final&&t>=0)phase='ending'
        if(phase==='scare')t=event.age
      }
      const cue=phase==='result'?reactionFor(id,history[id].dead,people[id].pair,history):null
      const time=t+id*17+2.18
      const track=mask===0?16:mask===16383?18:17
      const recall=phase==='ending'?people.findLastIndex((_,i)=>t>=recallTime(track,i)):-1
      const s={...data,phase,recall,stage,event,time:event?event.age+7:time,dt:delta,hands:[],progress:phase==='intro'?needleAt(t):phase==='ending'?t/24:phase==='result'?t/3.5:0,
        kick:.42+.32*Math.sin(t*14),bass:.31+.24*Math.cos(t*9),high:.48,beat:t*2.7,reduced,quality:grade??(low?.5:1),shotAge:t,
        introId:phase==='intro'?id:0,lastWin:mask===0?'Pacifist':mask===16383?'Genocide':'Neutral',previousMask:mask,
        variation,reaction:cue?reactionPose(cue,t,reduced):undefined}
      render.info.reset()
      world.camera.zoom=close?1.52:1
      world.camera.updateProjectionMatrix()
      world.mask.locked=world.double.locked=undefined
      const previous=world.renderer.render
      world.renderer.render=function(scene,camera){
        if(scene===world.scene&&parallax){
          if(Math.abs(parallax)===1)camera.position.x+=parallax*1.6
          else camera.position.y+=parallax*.45
        }
        if(unlit&&scene===world.post)return
        if(unlit&&scene===world.scene)this.setRenderTarget(null)
        previous.call(this,scene,camera)
      }
      world.render(s)
      world.renderer.render=previous
      const {triangles,calls}=render.info.render
      const lod=world.mask.current?.skin.userData.lod
      return {image:canvas.toDataURL('image/jpeg',.965).split(',')[1],triangles,calls,lod,glitch:s.reaction?.glitch||0}
    }
  },low)
  const rows=[]
  async function capture(name,phase,t,id,mask,more={}){
    const {image,...stats}=await page.evaluate(opts=>window.expose(opts),{phase,t,id,mask,...more})
    const data=Buffer.from(image,'base64')
    assert.ok(data.length>2200,name+' immagine vuota')
    if(more.grade)assert.equal(Number(stats.lod),[1,.62,.5].indexOf(more.grade),name)
    assert.equal(errors.length,0,errors.join(' ').slice(0,900))
    if(name){
      await writeFile(dir+'/'+name+'.jpg',data)
      rows.push({name,phase,t,id,mask,...stats})
    }else if(!encoder.stdin.write(data))await once(encoder.stdin,'drain')
  }

  const suite=process.argv[3]||'all'
  const kinds=['bite','eye','fall','plate','palms','double','reverse']
  const counts=[3,6,9,12,0,3,14]
  for(let i=0;i<7;i++){
    const kind=kinds[i],mask=i===5?8195:(1<<counts[i])-1,stage=i<4?counts[i]-1:13
    if(!['all','angles','soft','quick',kind].includes(suite))continue
    for(const t of (suite==='quick'?[-.4,0,.25]:[-.2,-.1,-.033,0,.033,.1,.25,.6]))
      await capture(kind+'-'+String(t),'scare',t,stage,mask,{kind,reduced:suite==='soft'})
    if(suite==='angles')for(const [g,grade] of [1,.62,.5].entries())for(const parallax of [-2,-1,1,2])
      await capture(kind+'-v'+g+'-'+parallax,'scare',0,stage,mask,{kind,parallax,grade})
    if(suite==='angles')await capture(kind+'-raw','scare',0,stage,mask,{kind,unlit:true})
  }
  if(['all','quick','rooms','entry'].includes(suite)){
    if(suite!=='rooms')for(const t of [.44,1.24,2.25,2.54,3.83,5.25,6.6,8.22])
      await capture('door-'+t,'entry',t,0,0)
    if(suite!=='entry')for(let j=0;j<14;j++)await capture('room-'+String(j+1).padStart(2,'0'),'play',4,j,16383)
  }
  if(['all','ending'].includes(suite))for(const mask of [0,1,5461,10922,8191,16383]){
    for(const t of [.72,2.9,5.8,7.9,10.2,12.4,15,17,19.5,23.4])
      await capture('end-'+mask+'-'+t,'ending',t,13,mask)
  }
  console.log('fotogrammi',rows.length,'triangoli max',Math.max(...rows.map(x=>x.triangles)))
  await writeFile(dir+'/frames.json',JSON.stringify(rows,null,2))
  await page.evaluate(()=>window.dispose())
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
