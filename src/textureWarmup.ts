import {Texture, type Material, type Object3D} from 'three'

/** Give input, painting and the progress gauge a turn between expensive
 * uploads. An animation frame can stop indefinitely in a background tab. */
export function yieldTask():Promise<void>{
  const scheduler=(globalThis as {scheduler?:{yield?:()=>Promise<void>}}).scheduler
  return scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0))
}

/** Include invisible actors and shader maps. Exclude the render targets
 * and textures whose storage is owned by a later pass. A shared texture
 * is initialized once, even when it fills several material slots. */
export function staticMaps(groups:readonly Object3D[],extra:readonly (Texture|undefined)[]){
  const maps=new Set<Texture>(),seen=new Set<Material>()
  function collect(value:unknown){
    if(value instanceof Texture&&value.image&&!value.isRenderTargetTexture&&
      !('isDepthTexture' in value)&&!('isVideoTexture' in value)&&!('isFramebufferTexture' in value))
      maps.add(value)
  }
  function visit(m:Material){
    if(seen.has(m))return
    seen.add(m)
    for(const value of Object.values(m))collect(value)
    if('uniforms' in m)for(const u of Object.values(m.uniforms as Record<string,{value:unknown}>))collect(u.value)
  }
  for(const tex of extra)collect(tex)
  for(const group of groups)group.traverse(node=>{
    if(!('material' in node))return
    const material=node.material as Material|Material[]
    if(Array.isArray(material))material.forEach(visit)
    else if(material)visit(material)
  })
  return maps
}

/** Decode the compressed bytes directly. Converting a loaded <img> to a
 * bitmap can block Chromium's main thread for the entire image decode.
 * The GLTF maps and Alma's dermis are unflipped, straight alpha. */
export async function decodeMap(bytes:Blob){
  if(typeof createImageBitmap!=='function')return
  await yieldTask()
  let bitmap:ImageBitmap
  try{
    bitmap=await createImageBitmap(bytes,{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'none'})
  }catch{return} // The caller retains the original image-loader fallback.
  const tex=new Texture(bitmap)
  tex.flipY=false
  tex.needsUpdate=true
  // Keep the decoded data for WebGL restoration, until the owner releases it.
  function release(){
    tex.removeEventListener('dispose',release)
    bitmap.close()
  }
  tex.addEventListener('dispose',release)
  return tex
}

export async function prepareBatches<T>(items:Iterable<T>,prepare:(item:T)=>void,closed:()=>boolean){
  let start=performance.now()
  for(const item of items){
    if(closed())return
    prepare(item)
    if(performance.now()-start>=6){
      await yieldTask()
      start=performance.now()
    }
  }
}
