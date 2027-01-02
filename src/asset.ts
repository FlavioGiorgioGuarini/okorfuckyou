// Cache only immutable public assets by content. No navigation interception,
// device data, camera frames, permissions, cookies or per-player records.
const pending=new Map<string,Promise<ArrayBuffer>>()
export const cacheReport={hits:0,downloads:0,rejected:0,retries:0,bytes:0}
let store:Promise<Cache|undefined>|undefined

async function verified(bytes:ArrayBuffer,expected:string){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')===expected
}

async function obtain(url:string,expected:string,request:typeof fetch,signal?:AbortSignal){
  let cache:Cache|undefined
  const key=url+'?revision='+expected
  try{
    store??=caches.open('okorfuckyou-resources-v1').catch(()=>undefined)
    cache=await store
    const saved=await cache?.match(key)
    if(saved){
      const bytes=await saved.arrayBuffer()
      if(await verified(bytes,expected)){cacheReport.hits++;return bytes}
      cacheReport.rejected++
      await cache?.delete(key)
    }
  }catch{cache=undefined}
  for(let n=0;;n++){
    signal?.throwIfAborted()
    const control=new AbortController()
    const abort=()=>control.abort()
    signal?.addEventListener('abort',abort,{once:true})
    const timeout=setTimeout(abort,45000)
    try{
      const response=await request(url,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
        cache:n||cacheReport.rejected?'reload':'default',signal:control.signal})
      if(!response.ok)throw Error('HTTP '+response.status)
      const bytes=await response.arrayBuffer()
      if(!await verified(bytes,expected))throw Error('Risorsa incompleta')
      cacheReport.downloads++
      cacheReport.bytes+=bytes.byteLength
      try{await cache?.put(key,new Response(bytes))}catch{/* Storage optional, including private windows. */}
      return bytes
    }catch(error){
      if(signal?.aborted||n===2)throw error
      cacheReport.retries++
    }finally{
      clearTimeout(timeout)
      signal?.removeEventListener('abort',abort)
    }
  }
}

export function assetBytes(path:string,signal?:AbortSignal,request:typeof fetch=fetch){
  const url=new URL(path,globalThis.location.href)
  const base=new URL(import.meta.env.BASE_URL,globalThis.location.origin).href
  const digest=(import.meta.env.WARD_DIGESTS as Record<string,string>)[url.href.slice(base.length)]
  if(!url.href.startsWith(base)||!digest)throw Error('Risorsa di gioco sconosciuta')
  let pendingAsset=pending.get(url.href)
  if(!pendingAsset){
    pendingAsset=obtain(url.href,digest,request,signal).finally(()=>pending.delete(url.href))
    pending.set(url.href,pendingAsset)
  }
  return pendingAsset
}

export async function sceneAsset(loader:import('three/addons/loaders/GLTFLoader.js').GLTFLoader,path:string){
  // The GLBs are self-contained. Separate parsers own their animated rigs.
  return loader.parseAsync(await assetBytes(path),path.slice(0,path.lastIndexOf('/')+1))
}

export async function textureAsset(loader:import('three').TextureLoader,path:string,
  decode?:(bytes:Blob)=>Promise<import('three').Texture|undefined>){
  const bytes=new Blob([await assetBytes(path)],{type:'image/webp'})
  const map=await decode?.(bytes)
  if(map)return map
  const url=URL.createObjectURL(bytes)
  try{return await loader.loadAsync(url)}finally{URL.revokeObjectURL(url)}
}
