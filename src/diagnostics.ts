import type {TrackingSample} from './tracking'
import {cacheReport} from './asset'
import type {World} from './world'

const enabled=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).has('diagnosi')
const quantile=(a:number[],p:number)=>{
  if(!a.length)return null
  return +a.slice().sort((x,y)=>x-y)[Math.ceil(p*a.length)-1].toFixed(2)
}
const timing=(a:number[])=>[.5,.95,.99].map(q=>quantile(a,q))
function diagnostics(){
  const panel=document.createElement('pre')
  panel.className='instrument'
  panel.setAttribute('aria-label','Diagnostica locale')
  document.body.append(panel)
  let delegate='—',since=performance.now(),ready=0,frames=0,video=0,detected=0,dropped=0
  let pending=-1,last=0,labels:string[]=[],lastSummary=''
  const draws:number[]=[],inference:number[]=[],delay:number[]=[],work:number[]=[]
  const sample=(s:TrackingSample)=>{
    if(s.delegate)delegate=s.delegate
    if(s.kind==='capture')video++
    if(s.kind==='drop')dropped++
    if(s.kind==='inference'){
      detected++
      if(s.duration!==undefined)inference.push(s.duration)
      pending=s.hands?.length?s.time:-1
      labels=(s.hands??[]).map(h=>{
        const state=h.fist?'pugno':({none:'incerto',open:'aperta',yes:'OK',no:'medio'} as const)[h.gesture]
        const side=h.anatomy==='Left'?'S':h.anatomy==='Right'?'D':'?'
        const face=h.face==='palm'?'palmo':h.face==='back'?'dorso':'profilo'
        return side+' '+state+' '+face+(h.confidence===undefined?'':' '+Math.round(100*h.confidence)+'%')
      })
    }
  }
  function draw(world:World,start:number,drawn:boolean,tracked:boolean){
    const now=performance.now()
    if(drawn){
      frames++
      if(last)draws.push(now-last)
      work.push(now-start)
      last=now
      if(pending>=0&&tracked)delay.push(now-pending)
    }else last=0
    pending=-1
    const elapsed=(now-since)*.001
    if(elapsed<1)return
    const rate=(n:number)=>+(n/elapsed).toFixed(1)
    const snapshot={phase:document.body.dataset.phase,fps:rate(frames),camera:rate(video),tracking:rate(detected),
      drop:dropped,ms:timing(draws),cpu:timing(work),inference:timing(inference),delay:timing(delay),
      delegate,ready,detected:labels.length,...world.stats(),...cacheReport}
    // Numeric counters only. No landmarks or video are retained or transmitted.
    panel.dataset.stats=JSON.stringify(snapshot)
    lastSummary=[
      snapshot.resolution+' · '+snapshot.fps+' fps · '+delegate,
      'Camera '+snapshot.camera+' Hz · stime '+snapshot.tracking+' Hz · scarti '+dropped,
      'Inferenza '+(snapshot.inference[0]??'—')+' ms · al disegno '+(snapshot.delay[0]??'—')+' ms',
      'Frame p95 / p99  '+(snapshot.ms[1]??'—')+' / '+(snapshot.ms[2]??'—')+' ms',
      'Mani '+labels.length+' · confidenza del lato',
      ...labels,
      snapshot.calls+' disegni · '+snapshot.textures+' texture · '+snapshot.triangles+' triangoli',
      'Heap JS '+(snapshot.heapMB??'—')+' MB · shader '+snapshot.programs,
      'Avvio '+ready+' ms · cache '+cacheReport.hits+' · rete '+cacheReport.downloads,
    ].join('\n')
    panel.textContent=lastSummary
    video=detected=dropped=frames=0
    draws.length=work.length=delay.length=inference.length=0
    since=now
  }
  return {draw,sample,loaded(){ready=Math.round(performance.now())}}
}
export const diagnostic=enabled?diagnostics():undefined
