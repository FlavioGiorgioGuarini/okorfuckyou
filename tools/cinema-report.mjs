// Telemetry from the three uninterrupted browser captures made by film.mjs.
// The cuts are at the outside boundaries only. The original VP8 and Opus stay in game.webm.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const root='test-results/130/cinema'
const num=n=>+n.toFixed(3)
const json=async path=>JSON.parse(await readFile(path,'utf8'))
const verify=process.argv.includes('--verify')
const clips=process.argv.includes('--clips')||verify
const out=process.argv[2]?.startsWith('-')?undefined:process.argv[2]
const data=[]
function stats(frames){
  const t=frames.slice(1).map((v,i)=>v.time-frames[i].time).sort((a,b)=>a-b)
  assert.ok(t.length>0)
  const pt=q=>num(t[Math.floor(q*(t.length-1))])
  return {frames:frames.length,avg:num(t.length*1000/(frames.at(-1).time-frames[0].time)),
    medianFps:num(1000/pt(.5)),p95:pt(.95),p99:pt(.99),worst:pt(1),widths:[...new Set(frames.map(f=>f.width))]}
}
await mkdir(root+'/clips',{recursive:true})
for(const win of out?[out]:['Genocide','Neutral','Pacifist']){
  const folder=root+'/'+win
  const d=await json(folder+'/telemetry.json')
  assert.equal(d.errors.length,0)
  const s=d.stamps
  const ledger=d.labels.map(x=>+x.dead)
  assert.equal(ledger.length,14)
  assert.equal(ledger.reduce((v,n,i)=>v+n*2**i,0),d.mask)
  const hits=d.marks.filter(x=>x.cue.startsWith('impact:'))
  const end=s.find(x=>x.phase==='ending')
  const replay=s.find(x=>x.phase==='replay')
  const start=d.start
  const result={win,build:d.build,mask:d.mask,browser:d.browser,duration:num((d.stop-start)/1000),
    capturedSourceCount:d.marks.length,synthetic:d.marks.filter(x=>x.asset?.includes('model')).length,
    ending:{...stats(d.frames),duration:num((replay.now-end.now)/1000)},shots:[]}
  assert.ok(d.build)
  const live=(await readFile('dist/index.html','utf8')).match(/src="\/okorfuckyou\/(assets\/index-[\w-]+\.js)"/)?.[1]
  assert.ok(live)
  if(!d.build.endsWith('/'+live)){
    // A stylesheet change can rename Vite's entry chunk. A different
    // renderer requires new captures even if the package version is unchanged.
    const {createHash}=await import('node:crypto')
    const captured=await json('test-results/130/registrazione.json')
    assert.equal(createHash('sha256').update(await readFile('dist/'+live)).digest('hex'),
      captured[d.build.replace('/okorfuckyou/','')])
    for(const [path,digest]of Object.entries(captured)){
      if(!path.startsWith('art/')&&!path.startsWith('sound/'))continue
      assert.equal(createHash('sha256').update(await readFile('dist/'+path)).digest('hex'),digest)
    }
  }
  assert.equal(d.sounds.find(f=>f.loop).at,hits.at(-1).at)
  assert.ok(Math.abs(result.ending.duration-24)<.07)
  await writeFile(folder+'/sorgenti.json',JSON.stringify(Object.fromEntries(
    [...new Set(d.marks.map(x=>x.cue))].map(cue=>[cue,[...new Set(d.marks.filter(x=>x.cue===cue).map(x=>x.asset))]])),null,2))
  for(const h of hits){
    const pts=d.poses.filter(p=>p.kind===h.kind)
    const p=pts.find(p=>p.contact===h.kind)
    const near=pts.filter(v=>Math.abs(p.time-v.time)<320)
    const metric=stats(near)
    const offset=num((p.audio-h.at)*1000)
    const final=h===hits.at(-1)
    const reaction=s.filter(x=>x.phase==='result'&&x.now<p.time).at(-1)
    const a=num(Math.max(0,(reaction.now-start)/1000-.4))
    const b=num(((final?replay.now:s.find(x=>(x.phase==='play'||x.scare==='calm')&&x.now>p.time).now)-start)/1000+.48)
    const contact=num((p.time-start)/1000)
    const publish=win!=='Neutral'||final
    const name=publish?h.kind:null
    const event={name,kind:h.kind,asset:h.asset,at:num(h.at),drawn:num(p.audio),a,b,contact,offset,
      withinFrame:Math.abs(offset)<=1000/60,metric}
    result.shots.push(event)
    console.log(win,h.kind,h.asset,'sync',offset,'ms, worst',metric.worst,'ms',a,contact,b)
    if(!name||!clips)continue
    const path=root+'/clips/'+name+'.mp4'
    if(!verify)execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-threads','2','-i',folder+'/game.webm','-ss',String(a),
      '-t',String(num(b-a)),'-map','0:v:0','-map','0:a:0','-fps_mode','vfr','-c:v','libx264','-threads','2','-crf','17',
      '-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','256k','-movflags','+faststart',path])
    const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,duration,start_time,width,height,channels,sample_rate,nb_frames','-of','json',path])).streams
    const [v,snd]=streams
    assert.ok(v.nb_frames>90&&snd.channels===2&&Number(snd.sample_rate)===48000)
    assert.ok(Math.abs(snd.duration-v.duration)<.11&&Math.abs(Number(v.duration)-(b-a))<.12)
    event.streams=streams
  }
  console.log('Epilogo',win,result.ending,'riserva',result.synthetic)
  data.push(result)
}
if(!out)await writeFile(root+(clips?'/clips/risultati.json':'/misure.json'),JSON.stringify(data,null,2))
