// Run after Pages deployment. Verify only named, hashed assets from the release ledger.
import {readFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {strictEqual,ok} from 'node:assert'
const base='https://flaviogiorgioguarini.github.io/okorfuckyou/'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const version=JSON.parse(await readFile('package.json')).version
const release=JSON.parse(await readFile('releases/'+version+'.json'))
const complete={...release}
let older=0,files=0,bytes=0
for(const name of (await readdir('releases')).sort()){
  if(!name.endsWith('.json')||name===version+'.json')continue
  const previous=JSON.parse(await readFile('releases/'+name))
  for(const [path,hash] of Object.entries(previous)){
    if(path==='index.html'||path.startsWith('sala/'))continue
    if(complete[path])strictEqual(complete[path],hash,path+' changed')
    else complete[path]=hash
    older++
  }
}
async function get(name){
  ok(/^[a-zA-Z0-9._/-]+$/.test(name)&&!name.startsWith('/')&&!name.includes('..'))
  const url=base+(name==='index.html'?'':name)
  const response=await fetch(url,{signal:AbortSignal.timeout(60000),redirect:'error',cache:'no-store'})
  strictEqual(response.status,200,name)
  const body=new Uint8Array(await response.arrayBuffer())
  const type=response.headers.get('content-type')
  if(name.endsWith('.mp4'))ok(type.includes('video/mp4'),name)
  if(name.endsWith('.html'))ok(type.includes('text/html'),name)
  if(name.endsWith('.wasm'))ok(type.includes('application/wasm'))
  if(name.endsWith('.js'))ok(type.includes('javascript'))
  if(name==='index.html'||!release[name])console.log(name,response.status,type,digest(body))
  strictEqual(digest(body),complete[name],name+' digest')
  bytes+=body.length
  files++
}
const pending=Object.keys(complete).filter(k=>k!=='index.html')
async function check(){
  while(pending.length)await get(pending.shift())
}
await get('index.html')
await check()
strictEqual(files,Object.keys(complete).length)
console.log({version,files,archiveEntries:older,retainedBundles:files-Object.keys(release).length,bytes})
