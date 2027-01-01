import {writeFile,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
const {min,max,exp}=Math, sq=x=>x*x, bell=x=>exp(-x*x)
const clamp=x=>max(0,min(1,x)),lerp=(a,b,t)=>a+(b-a)*t
const ease=x=>sq(clamp(x))*(3-2*clamp(x))
// State at the start of the original shared map, independent of geometry.
let seed=774420461
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const directory='test-results/alma'
await mkdir(directory,{recursive:true})
// Bake pore slope XY, subtle diffuse/roughness pigment in B, all linear.
// Generated after the geometry so the colour channels remain unambiguous in
// Blender as well. A single shared 2K map avoids a second colour transform.
const w=2048
const field=new Float32Array(w*w)
for(const [size,weight] of [[64,5.3],[15,3.8],[5,4.7],[2,5.3],[1,6.6]]){
  const k=Math.ceil(w/size)+1
  const grid=Float32Array.from({length:k*k},()=>random()-.5)
  for(let y=0;y<w;y++){
    const i=Math.floor(y/size),v=ease(y/size-i)
    for(let x=0;x<w;x++){
      const j=Math.floor(x/size),u=ease(x/size-j),m=i*k+j
      field[y*w+x]+=weight*lerp(lerp(grid[m],grid[m+1],u),lerp(grid[m+k],grid[m+k+1],u),v)
    }
  }
}
for(let j=0;j<62000;j++){
  const x=6+Math.floor(random()*(w-12)),y=6+Math.floor(random()*(w-12)),r=.43+1.4*random()
  for(let i=-3;i<=3;i++)for(let k=-3;k<=3;k++)field[(y+i)*w+x+k]-=17*bell(k/r)*bell(i/(r*1.35))
}
const bytes2=Buffer.alloc(w*w*3)
for(let i=0;i<w*w;i++){
  const tone=field[i]
  bytes2[i*3]=clamp(.5+(tone-field[(i+1)%(w*w)])*.018)*255
  bytes2[i*3+1]=clamp(.5+(tone-field[(i+w)%(w*w)])*.018)*255
  bytes2[i*3+2]=clamp(.64+tone*.014)*255
}
const ppm=Buffer.concat([Buffer.from('P6\n'+w+' '+w+'\n255\n'),bytes2])
const {mkdtemp,unlink,rmdir}=await import('node:fs/promises')
const scratch=await mkdtemp(directory+'/alma-')
const source=scratch+'/alma.ppm'
await writeFile(source,ppm)
const encoded=spawnSync('cwebp',['-quiet','-q','83',source,'-o',directory+'/alma-derma.webp'])
await unlink(source)
await rmdir(scratch)
if(encoded.status)throw Error(encoded.stderr)
