import {Matrix4,Vector3} from 'three'
import {scanRig,rigFrames} from './rail-scan'
import {writeFile} from 'node:fs/promises'
const sim=await scanRig()
const mesh=sim.rig.skin,attr=mesh.geometry.attributes.position
const idx=mesh.geometry.index!.array
const grid=156
const cell=(x:number)=>Math.floor((x+1.6)*grid)
const size=512
const depth=new Float32Array(size*size*2)
const inv=new Matrix4()
const points=Array.from({length:attr.count},()=>new Vector3())
const wanted=new Set<number>(),faces:number[]=[]
for(let i=0;i<idx.length;i+=3){
  if(Math.abs(attr.getX(idx[i]))<.37&&Math.abs(attr.getX(idx[i+1]))<.37&&Math.abs(attr.getX(idx[i+2]))<.37)continue
  faces.push(i)
  for(let j=0;j<3;j++)wanted.add(idx[i+j])
}
const test=new Vector3()
let frames=0,n=0
const worst=new Map<string,any>()
for(const s of rigFrames(Number(process.argv[2]??10))){
  sim.pose(s);frames++
  inv.copy(sim.head.matrixWorld).invert()
  depth.fill(0)
  for(const k of wanted)mesh.getVertexPosition(k,points[k])
  for(const i of faces){
    const a=points[idx[i]],b=points[idx[i+1]],c=points[idx[i+2]]
    const y0=cell(Math.min(a.y,b.y,c.y)),y1=cell(Math.max(a.y,b.y,c.y))
    const z0=cell(Math.min(a.z,b.z,c.z)),z1=cell(Math.max(a.z,b.z,c.z))
    const ab=b.y-a.y,ac=c.y-a.y,db=b.z-a.z,dc=c.z-a.z,det=ab*dc-ac*db
    if(Math.abs(det)<1e-10)continue
    for(let cy=y0;cy<=y1;cy++)for(let cz=z0;cz<=z1;cz++){
      const y=(cy+.5)/grid-1.6-a.y,z=(cz+.5)/grid-1.6-a.z
      const u=(y*dc-z*ac)/det,v=(ab*z-db*y)/det
      if(u<0||v<0||u+v>1)continue
      const x=a.x+u*(b.x-a.x)+v*(c.x-a.x),off=(x>0?size**2:0)+cy*size+cz
      depth[off]=Math.max(depth[off],Math.abs(x))
    }
  }
  for(const [j,row]of sim.samples.entries()){
    const k=Math.floor(j/7)
    for(const v of row){
      const p=test.copy(v).applyMatrix4(inv)
      const cy=cell(p.y),cz=cell(p.z)
      if(cy<0||cy>=size||cz<0||cz>=size)continue
      const edge=depth[(p.x>0?size**2:0)+cy*size+cz]
      if(!edge)continue
      n++
      const gap=(Math.abs(p.x)-edge)*sim.head.scale.x
      const key=k+'-'+(j%7)
      if(gap<(worst.get(key)?.gap??Infinity))worst.set(key,{key,gap,room:s.stage,state:s.event?.kind??s.phase,time:s.shotAge,xyz:p.toArray()})
    }
  }
}
const data=[...worst.values()].sort((a,b)=>a.gap-b.gap)
await writeFile(`test-results/120/skin-gap${process.env.RAIL_STRESS==='1'?'-stress':''}${process.env.RAIL_LOD?'-lod'+Number(process.env.RAIL_LOD):''}.json`,JSON.stringify({frames,n,data},null,2))
for(const row of data.slice(0,12))console.log(row.key,row.gap.toFixed(5),row.room,row.state,row.time.toFixed(3))
console.log(frames,'poses',n,'tested vertices')
if(data.some(row=>row.gap<0))process.exitCode=1
sim.release()
