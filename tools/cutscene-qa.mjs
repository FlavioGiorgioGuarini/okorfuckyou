import assert from 'node:assert/strict'
import {tsImport} from 'tsx/esm/api'
const {recordId}=await tsImport('../src/sound/impact.ts',import.meta.url)
const {recallTime}=await tsImport('../src/sound/recall.ts',import.meta.url)

// Inspect game-generated sound buffers only. No audio, camera or gesture recording.
export function probe(){
  const start=AudioBufferSourceNode.prototype.start
  const issued=new WeakMap()
  const stop=AudioBufferSourceNode.prototype.stop
  AudioBufferSourceNode.prototype.stop=function(at,...args){
    const row=issued.get(this)
    if(row)row.stop=at??this.context.currentTime
    return stop.call(this,at,...args)
  }
  let context
  const sounds=[],labels=[],frames=[],marks=[],poses=[]
  const gl=WebGL2RenderingContext.prototype
  const bind=gl.bindFramebuffer, draw=gl.drawElements
  let output=null
  gl.bindFramebuffer=function(target,buffer){
    if(target===this.FRAMEBUFFER||target===this.DRAW_FRAMEBUFFER)output=buffer
    return bind.call(this,target,buffer)
  }
  gl.drawElements=function(mode,n,...args){
    const result=draw.call(this,mode,n,...args)
    if(!output&&n===6&&mode===this.TRIANGLES){
      const state=document.body?.dataset
      if(state?.phase==='ending')frames.push({time:performance.now(),width:this.drawingBufferWidth})
      if(state?.scare&&(state.phase==='scare'||state.phase==='ending')){
        poses.push({kind:state.scare,contact:state.contact,phase:state.phase,time:performance.now(),
          audio:window.testClock?.currentTime,width:this.drawingBufferWidth,height:this.drawingBufferHeight})
      }
    }
    return result
  }
  AudioBufferSourceNode.prototype.start=function(at,...args){
    const result=start.call(this,at,...args)
    window.testClock=this.context
    const state=document.body.dataset
    if(this.cue){
      const row={cue:this.cue,asset:this.asset,at,time:performance.now(),audio:this.context.currentTime,phase:state.phase,kind:state.scare}
      issued.set(this,row)
      marks.push(row)
    }
    // The final loop can reserve its objects during the lead-in. Measure
    // actual scheduled onsets, including a reservation before frame zero.
    const arrival=state.phase==='scare'&&['palms','double','reverse'].includes(state.scare)
    if(/^loop:1[678]$/.test(this.cue)||((state.phase==='ending'||arrival)&&/^foley:(echo|save):/.test(this.cue))){
      context=this.context
      const buffer=this.buffer
      const row=issued.get(this)
      sounds.push(Object.assign(row,{loop:this.loop,rate:buffer.sampleRate,duration:buffer.duration/this.playbackRate.value}))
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
  window.takeImpactMarks=()=>({marks:marks.slice(),poses:poses.slice()})
}

export async function verifyCues(page,win,people,mask=win==='Genocide'?32767:win==='Neutral'?21845:0){
  const {sounds,labels,frames}=await page.evaluate(()=>window.takeCues())
  assert.ok(frames.length>30,win+' rendering')
  const intervals=frames.slice(1).map((f,i)=>f.time-frames[i].time).sort((a,b)=>a-b)
  const fps=1000*intervals.length/(frames.at(-1).time-frames[0].time)
  console.log(win,'rendering del finale',{frames:frames.length,fps:fps.toFixed(2),p95:intervals[Math.floor(.95*intervals.length)].toFixed(1),widths:[...new Set(frames.map(f=>f.width))]})
  const loops=sounds.filter(s=>s.loop),sfx=sounds.filter(s=>!s.loop)
  assert.equal(loops.length,1,win+' musica finale')
  assert.equal(labels.length,15,win+' nomi')
  assert.equal(sfx.length,15,win+' richiami '+sfx.map(s=>s.cue).join(' '))
  const track=16+['Pacifist','Neutral','Genocide'].indexOf(win)
  const {marks,poses}=await page.evaluate(()=>window.takeImpactMarks())
  const hits=marks.filter(m=>m.cue.startsWith('impact:'))
  const route=['palms','double','reverse'][track-16]
  const count=Math.floor(people.filter(p=>mask&(1<<p.slot)).length/3)
  const expectedHits=[...['bite','eye','fall','plate','empty'].slice(0,count),route]
  const actual=hits.slice(hits.length-expectedHits.length)
  assert.deepEqual(actual.map(h=>h.cue),expectedHits.map(k=>'impact:'+k))
  assert.equal(loops[0].at,actual.at(-1).at,'Il campione zero deve coincidere con il contatto finale')
  for(const h of actual){
    assert.equal(h.asset,'v3/'+recordId(h.kind==='empty'?'glass':h.cue.slice(7)),'Contatto senza registrazione')
    const contact=poses.find(p=>p.kind===h.kind&&p.contact===h.kind&&p.time>=h.time)
    assert.ok(contact,'Nessuna posa di contatto '+h.kind)
    assert.ok(h.stop===undefined||h.stop>h.at,'Impatto cancellato '+h.kind)
    const span=[h.time,...poses.filter(p=>p.kind===h.kind&&p.time>=h.time&&p.time<=contact.time).map(p=>p.time)]
    const worst=Math.max(...span.slice(1).map((t,i)=>t-span[i]))
    const error=(contact.audio-h.at)*1000
    const local=poses.filter(p=>p.kind===h.kind&&Math.abs(p.time-contact.time)<320)
    const gaps=local.slice(1).map((p,i)=>p.time-local[i].time).sort((a,b)=>a-b)
    console.log(win,h.kind,'marcatore → disegno WebGL, ms',{
      preparazioneMax:+worst.toFixed(2),delta:+error.toFixed(2),mediano:+gaps[Math.floor(gaps.length/2)]?.toFixed(2),
      massimo:+gaps.at(-1)?.toFixed(2),oltreUnFrame:error>gaps[Math.floor(gaps.length/2)]
    })
  }
  let maxSkew=0,maxDelay=0,latest
  for(const [i,p] of people.entries()){
    const sound=sfx[i],label=labels[i]
    const dead=Boolean(mask&(1<<i))
    assert.equal(label.name,(p.yesSaves!==dead?'SÌ':'NO')+' · '+p.name)
    assert.equal(label.dead,dead)
    assert.ok(sound.stop===undefined||sound.stop>sound.at,'Richiamo cancellato '+p.name)
    assert.equal(sound.asset,'v3/'+recordId('object'+(p.wardId===14?6:p.wardId)),'Timbro diverso per '+p.name)
    assert.equal(sound.cue,'foley:'+(dead?'echo:':'save:')+i)
    if(i>0)assert.ok(sound.at>=sfx[i-1].at+sfx[i-1].duration,'Richiami sovrapposti')
    const skew=label.at-sound.at
    if(Math.abs(skew)>maxSkew){
      latest={name:p.name,deltaMs:+(1000*skew).toFixed(2)}
      maxSkew=Math.abs(skew)
    }
    maxDelay=Math.max(maxDelay,Math.abs(sound.at-loops[0].at-recallTime(track,i)))
  }
  console.log(win,'15/15 timbri e nomi, massimo scarto in ms',{label:Math.round(maxSkew*1000),grid:Math.round(maxDelay*1000),latest})
  assert.ok(maxSkew<.12&&maxDelay<.08,'Richiami fuori tempo')
}
