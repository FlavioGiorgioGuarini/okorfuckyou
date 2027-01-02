// Congela la build collaudata e conserva gli asset richiesti dalle sessioni già aperte.
import {createHash} from 'node:crypto'
import {readFile,readdir,writeFile,lstat,mkdir} from 'node:fs/promises'
import {dirname} from 'node:path'
import assert from 'node:assert/strict'
const home='https://flaviogiorgioguarini.github.io/okorfuckyou/'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const allowed=/^(?:index\.html|mark\.svg|(?:art|sound|vision|assets|licenses)\/(?:v[0-9]+\/)?(?:[\w.-]+\.(?:glb|png|js|css|flac|woff2?|task|wasm|txt)|LICENSE|NOTICE))$/
const version=JSON.parse(await readFile('package.json')).version
const gallery=['bite','eye','fall','plate','palms','double','reverse']
const required=new Set(['art/v12/ettore.glb','art/v11/matilde.glb','art/v10/lea.glb','art/v10/matilde.glb','art/v10/lettera.glb','art/alma/alma.glb','art/alma/alma-derma.webp','art/cast.glb',
 'art/v7/alma.glb','art/v8/cast.glb','art/v9/cast.glb','art/v6/carter.glb','art/v6/fasce.glb',
 'art/v5/derma-2048.png','art/v5/jaws.glb','sala/index.html',
 ...['sala.css','sala.js','catalogo.js',...gallery.flatMap(key=>
   ['-prima.jpg','-dopo.jpg','-hd.mp4','-uhd.mp4'].map(suffix=>key+suffix))].map(file=>'sala/v130/'+file)])
const current={}
for(const path of (await readdir('dist',{recursive:true})).sort()){
 const stat=await lstat('dist/'+path)
 if(stat.isDirectory())continue
 assert(stat.isFile()&&(allowed.test(path)||required.has(path)),'File inatteso '+path)
 assert(stat.size>0&&stat.size<99000000,'Dimensioni inattese '+path)
 const data=await readFile('dist/'+path)
 if(path.startsWith('sala/')&&/\.(?:html|css|js)$/.test(path))
   assert.doesNotMatch(data.toString('utf8'),/https?:\/\/|localhost|\/Users\/|test-results|file:\/\/|getUserMedia|mediaDevices/i)
 current[path]=digest(data)
}
// The 1.3 candidate did not deploy. Keep its gallery verbatim and never
// request its unpublished entry bundle from the active Pages deployment.
const archive=JSON.parse(await readFile('releases/candidates/1.3.0.json'))
for(const [path,hash] of Object.entries(archive)){
 if(!path.startsWith('assets/')&&path!=='index.html')assert.equal(current[path],hash,path+' changed')
}
for(const path of required)assert.ok(current[path],'File mancante '+path)
for(const [folder,n] of [['v1',19],['v2',28],['v3',82]]){
  for(let i=0;i<n;++i)assert.ok(current['sound/'+folder+'/'+String(i).padStart(2,'0')+'.flac'])
}
assert.equal(Object.keys(current).filter(path=>path.endsWith('.flac')).length,129)
assert.ok(current['vision/v1/hand_landmarker.task']&&current['art/maschera.glb'])
for(const folder of ['v2','v3'])for(const level of [0,1,2])
  assert.ok(current['art/'+folder+'/volto-'+level+'.glb'])
const index=await readFile('dist/index.html','utf8')
assert.ok(index.includes('src="/okorfuckyou/assets/'))
assert.doesNotMatch(index,/https?:\/\/|localhost|\/Users\//)
const lock='releases/'+version+'.json'
if(process.argv.includes('--freeze')){
 assert(!process.env.CI)
 await writeFile(lock,JSON.stringify(current,null,2)+'\n',{flag:'wx'})
}
assert.deepEqual(current,JSON.parse(await readFile(lock)),'La build differisce dalla versione collaudata')
for(const file of await readdir('releases')){
 if(file===version+'.json'||!file.endsWith('.json'))continue
 const past=JSON.parse(await readFile('releases/'+file))
 for(const [path,sha] of Object.entries(past)){
   if(path==='index.html'||path.startsWith('sala/'))continue
   assert(allowed.test(path)||required.has(path))
   if(!current[path]){
     // Only fetch content-addressed bundles from our own last deploy, never arbitrary URLs.
     assert(path.startsWith('assets/'),'Manca una risorsa permanente '+path)
     const response=await fetch(home+path,{redirect:'error',signal:AbortSignal.timeout(20000)})
     assert(response.ok)
     const bytes=new Uint8Array(await response.arrayBuffer())
     assert.equal(digest(bytes),sha)
     await mkdir(dirname('dist/'+path),{recursive:true})
     await writeFile('dist/'+path,bytes,{flag:'wx'})
     current[path]=sha
   }
   assert.equal(current[path],sha,'Usa un nuovo percorso per '+path)
 }
}
console.log('Versione',version,'·',Object.keys(current).length,'file verificati')
