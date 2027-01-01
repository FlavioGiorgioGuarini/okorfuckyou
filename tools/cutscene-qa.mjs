import assert from 'node:assert/strict'
import {tsImport} from 'tsx/esm/api'
const {foley}=await tsImport('../src/sound/foley.ts',import.meta.url)
const {recallTime}=await tsImport('../src/sound/recall.ts',import.meta.url)

// Inspect game-generated sound buffers only. No audio, camera or gesture recording.
export function probe(){
  const start=AudioBufferSourceNode.prototype.start
  let context
  const sounds=[],labels=[],frames=[]
  const gl=WebGL2RenderingContext.prototype
  const bind=gl.bindFramebuffer, draw=gl.drawElements
  let output=null
  gl.bindFramebuffer=function(target,buffer){
    if(target===this.FRAMEBUFFER||target===this.DRAW_FRAMEBUFFER)output=buffer
    return bind.call(this,target,buffer)
  }
  gl.drawElements=function(mode,n,...args){
    const result=draw.call(this,mode,n,...args)
    if(!output&&n===6&&mode===this.TRIANGLES&&document.body?.dataset.phase==='ending'){
      frames.push({time:performance.now(),width:this.drawingBufferWidth})
    }
    return result
  }
  AudioBufferSourceNode.prototype.start=function(at,...args){
    const result=start.call(this,at,...args)
    window.testClock=this.context
    if(document.body.dataset.phase==='ending'){
      context=this.context
      const buffer=this.buffer
      sounds.push({at,loop:this.loop,rate:buffer.sampleRate,duration:buffer.duration,
        signature:this.loop?[]:Array.from(buffer.getChannelData(0).subarray(90,122))})
    }
    return result
  }
  const observer=new MutationObserver(()=>{
    const row=document.querySelector('li[aria-current]')
    if(!row||!context)return
    const name=row.firstElementChild.textContent
    if(name!==labels.at(-1)?.name)labels.push({name,at:context.currentTime,dead:row.classList.contains('lost')})
  })
  observer.observe(document,{subtree:true,attributes:true,attributeFilter:['aria-current']})
  window.takeCues=()=>({sounds:sounds.splice(0),labels:labels.splice(0),frames:frames.splice(0)})
}

export async function verifyCues(page,win,people){
  const {sounds,labels,frames}=await page.evaluate(()=>window.takeCues())
  assert.ok(frames.length>30,win+' rendering')
  const intervals=frames.slice(1).map((f,i)=>f.time-frames[i].time).sort((a,b)=>a-b)
  const fps=1000*intervals.length/(frames.at(-1).time-frames[0].time)
  console.log(win,'rendering del finale',{frames:frames.length,fps:fps.toFixed(2),p95:intervals[Math.floor(.95*intervals.length)].toFixed(1),widths:[...new Set(frames.map(f=>f.width))]})
  const loops=sounds.filter(s=>s.loop),sfx=sounds.filter(s=>!s.loop)
  assert.equal(loops.length,1,win+' musica finale')
  assert.equal(labels.length,14,win+' nomi')
  assert.equal(sfx.length,14,win+' richiami')
  const track=16+['Pacifist','Neutral','Genocide'].indexOf(win)
  let maxSkew=0,maxDelay=0
  for(const [i,p] of people.entries()){
    const sound=sfx[i],label=labels[i]
    const dead=win==='Genocide'||(win==='Neutral'&&i%2===0)
    assert.equal(label.name,(p.yesSaves!==dead?'SÌ':'NO')+' · '+p.name)
    assert.equal(label.dead,dead)
    const expected=foley(dead?'echo':'save',i,sound.rate)
    assert.equal(sound.signature.length,32)
    assert.ok(sound.signature.every((s,k)=>Math.abs(s-expected[k+90])<.00001),'Timbro diverso per '+p.name)
    if(i>0)assert.ok(sound.at>=sfx[i-1].at+sfx[i-1].duration,'Richiami sovrapposti')
    maxSkew=Math.max(maxSkew,Math.abs(label.at-sound.at))
    maxDelay=Math.max(maxDelay,Math.abs(sound.at-loops[0].at-recallTime(track,i)))
  }
  console.log(win,'14/14 timbri e nomi, massimo scarto in ms',{label:Math.round(maxSkew*1000),grid:Math.round(maxDelay*1000)})
  assert.ok(maxSkew<.12&&maxDelay<.08,'Richiami fuori tempo')
}
