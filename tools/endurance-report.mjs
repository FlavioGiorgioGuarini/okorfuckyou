import {readFile,readdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {join} from 'node:path'
async function latest(){
  const dir='test-results/110'
  const name=(await readdir(dir)).filter(n=>/^endurance-\d+$/.test(n)).sort().at(-1)
  return join(dir,name||'endurance')
}
const root=process.argv[2]||await latest()
const names=(await readdir(root)).filter(name=>/^run-\d+\.jsonl$/.test(name)).sort()
const log=names.at(-1)
assert.ok(log)
const rows=(await readFile(join(root,log),'utf8')).trim().split('\n').map(line=>JSON.parse(line))
const select=event=>rows.filter(r=>r.event===event)
const [start]=select('start'), [browser]=select('browser'), last=rows.at(-1)
const campaigns=select('campaign'), votes=select('decision'), inspection=select('resources')
assert.ok(inspection.length,'Nessuna misura ancora disponibile')
const {frames,workerMs,callbackToReplyMs,callbackToFinalDrawMs,replyHz}=last.event==='pass'?last:inspection.at(-1)
const failures=select('failed').concat(select('fatal'))
const complete=last.event==='pass'&&!failures.length
if(complete){
  assert.ok(last.elapsedMs>=7200000)
  assert.equal(last.hash,start.hash)
  assert.equal(last.replays,20)
  assert.equal(campaigns.length,21)
  assert.equal(votes.length,294)
  for(const [i,row] of votes.entries()){
    assert.equal(row.run,Math.floor(i/14)+1)
    assert.equal(row.stage,i%14+1)
  }
}
const rnd=x=>Math.round(x*100)/100
const stats=values=>{
  const xs=values.filter(x=>Number.isFinite(x)).sort((a,b)=>a-b)
  return [0,.5,.95,.99,1].map(q=>rnd(xs[Math.round((xs.length-1)*q)]))
}
const trend=inspection.map(r=>({
  min:rnd(r.elapsedMs/60000),jsMiB:rnd(r.jsHeapUsed/1048576),nodes:r.dom.nodes,
  listeners:r.dom.jsEventListeners,rendererMiB:rnd(r.byType.renderer.rssKiB/1024),
  gpuMiB:rnd(r.byType.GPU.rssKiB/1024),
  rendererSec:r.byType.renderer.cpuSeconds,gpuSec:r.byType.GPU.cpuSeconds,
  workerP95:r.workerMs.p95,playP95:r.frames.play?.frameMs.p95
}))
const span=(rows,key)=>stats(rows.map(s=>s[key]))
const memory=Object.fromEntries(['jsMiB','rendererMiB','gpuMiB','nodes','listeners'].map(k=>[k,{
  sampleRange:span(trend,k),warm:span(trend.slice(5,15),k)[1],last:span(trend.slice(-10),k)[1]
}]))
const cpuShare=k=>rnd(100*(trend.at(-1)[k]-trend[0][k])/(last.elapsedMs/1000))
const status=complete?'pass':failures.length?'failed':'running'
const test={status,start:start.time,last:last.time,elapsedMinutes:rnd(last.elapsedMs/60000),hash:start.hash,entry:start.entry,chrome:browser.version,
  runs:campaigns.length,replays:last.replays,decisions:votes.length,failures:failures.length,
  intros:select('intro').map(x=>x.reel+1),
  wins:campaigns.map(x=>x.win),frames,workerMs,callbackToReplyMs,callbackToFinalDrawMs,replyHz,
  memory,profileSamples:trend.length,rendererPctOneCore:cpuShare('rendererSec'),gpuProcessPctOneCore:cpuShare('gpuSec'),
  correction:'CPU dei processi di Chrome in percentuale di un core. Il processo GPU non misura il carico della GPU.',
  samples:trend}
await writeFile(join(root,'profile.json'),JSON.stringify(test,null,2))
console.log(JSON.stringify({...test,samples:undefined}))
if(failures.length)process.exitCode=1
