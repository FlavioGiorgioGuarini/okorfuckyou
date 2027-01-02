// node tools/soak-report.mjs test-results/202/post/<serie>.jsonl
// No landmark coordinates, images, microphone or network are needed.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const file=process.argv[2]
assert.ok(file?.endsWith('.jsonl'),'Indica il file .jsonl della prova')
const read=async f=>(await readFile(f,'utf8')).trim().split('\n').map(s=>JSON.parse(s))
const log=await read(file)
const samples=await read(file.slice(0,-6)+'-campioni.jsonl')
const phases=new Set(['intro','play','result','scare','ending','replay'])
// The 1.6.8 baseline predated the explicit restart marker. Only
// fall back to its first navigation after the initial three runs.
const split=log.findIndex(r=>r.restart)
const firstRestart=split>=0?split:log.findIndex(r=>r.t>200&&r.phase==='entry')
assert.ok(firstRestart>0&&samples[0].i===0,'Campagne incomplete')
const active=log.slice(0,firstRestart).filter(r=>phases.has(r.phase))
const restarts=log.slice(firstRestart).filter(r=>r.phase==='play')
const motion=samples[0].records.filter(a=>phases.has(a[2]))
const percentile=(v,p=.5)=>{
  const sorted=v.filter(Number.isFinite).sort((a,b)=>a-b)
  return sorted.length?+sorted[Math.ceil(p*sorted.length)-1].toFixed(2):null
}
const dist=v=>[.5,.95,.99].map(p=>percentile(v,p))
const median=(r,key)=>percentile(r.map(x=>x[key]))
const timing=(r,key)=>[0,1,2].map(i=>percentile(r.map(x=>x[key]?.[i])))
const peak=(r,key)=>r.length?Math.max(...r.map(x=>x[key]??0)):null
function stats(r){
  const sizes={}
  for(const s of r)sizes[s.resolution]=(sizes[s.resolution]||0)+1
  return {secondsSampled:r.length,renderFPS:median(r,'fps'),videoHz:median(r,'camera'),
    handsHz:median(r,'tracking'),drops:r.reduce((s,x)=>s+x.drop,0),sizes,
    frameMs:timing(r,'ms'),mainMs:timing(r,'cpu'),submissionMs:timing(r,'delay'),
    inferenceMs:timing(r,'inference'),heapPeakMiB:peak(r,'heapMB'),drawsMax:peak(r,'calls'),
    trianglesMax:peak(r,'triangles'),texturesMax:peak(r,'textures')}
}
const warm=log.filter(r=>r.phase&&r.ready>0)
const measured={
  reportedThroughSec:log.at(-1).t,restarts:samples.length-1,firstReadyMs:warm[0]?.ready,
  active:stats(active),afterRestart:stats(restarts),
  explanation:'Timing arrays are medians of one-second p50/p95/p99 windows. Raw arrays pool individual worker messages. Submission stops at render on the CPU, not the physical display.',
  raw:{samples:motion.length,inferenceMs:dist(motion.map(x=>x[0])),
    deliveryMs:dist(motion.map(x=>x[1])),over100ms:motion.filter(x=>x[1]>100).length},
  longTasksOver100ms:log.filter(r=>r.long>100&&phases.has(r.where)),
}
console.log(JSON.stringify(measured,null,2))
