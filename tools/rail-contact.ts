import {Matrix4,Vector3,InstancedMesh} from 'three'
import {scanRig,rigFrames} from './rail-scan'
import {writeFile} from 'node:fs/promises'

const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const u=new Vector3(),v=new Vector3(),r=new Vector3()
// Squared distance between two finite segments including parallel rods.
export function segment(a:Vector3,b:Vector3,c:Vector3,d:Vector3){
  u.subVectors(b,a);v.subVectors(d,c);r.subVectors(a,c)
  const l=u.lengthSq(),m=v.lengthSq(),h=u.dot(v),p=u.dot(r),q=v.dot(r)
  const det=l*m-h*h
  let s=det<1e-14?0:clamp((h*q-p*m)/det)
  let t=(h*s+q)/m
  if(t<0){t=0;s=clamp(-p/l)}
  if(t>1){t=1;s=clamp((h-p)/l)}
  return r.addScaledVector(u,s).addScaledVector(v,-t).lengthSq()
}
export async function inspectRods(rate=30){
  const sim=await scanRig()
  const profile=Array.from({length:20},(_,i)=>{
    const a=Math.PI*((i%10)/9+(i<10?-.5:.5))
    return new Vector3((i<10?.322:-.322)+.41*Math.cos(a),.41*Math.sin(a),0)
  })
  const matrix=new Matrix4()
  const rods=Array.from({length:28},()=>profile.map(v=>v.clone()))
  const rows=new Map<string,{room:number,cart:number,position:number,clock:number,phase:string,margin:number,pair:string,penetration:number}>()
  let frames=0
  for(const s of rigFrames(rate)){
    const c=sim.pose(s)
    const child=sim.chains.children as InstancedMesh[]
    frames++
    for(let i=0;i<28;i++){
      child[0].getMatrixAt(i,matrix)
      profile.forEach((v,j)=>rods[i][j].copy(v).applyMatrix4(matrix))
    }
    for(let i=0;i<28;i++){
      const row=Math.floor(i/7)
      const get=(pair:string,m:number)=>{
        const id=s.stage+'-'+row+'-'+pair
        if(m<(rows.get(id)?.margin??Infinity))rows.set(id,{room:s.stage,cart:row,position:sim.rail.distance,clock:s.shotAge!,phase:s.event?.kind??s.phase,margin:m,pair,penetration:Math.max(0,-m)})
      }
      const a=rods[i]
      for(let j=i+1;j<28;j++){
        const gap=c[i].distanceTo(c[j])
        const k=Math.floor(j/7)
        const key=row===k?j===i+1?'inner':'free':'cross'
        if(gap>1.02){get(key,gap-.87);continue}
        let min=Infinity
        const b=rods[j]
        for(let l=0;l<20;l++)for(let m=0;m<20;m++)
          min=Math.min(min,segment(a[l],a[(l+1)%20],b[m],b[(m+1)%20]))
        get(key,Math.sqrt(min)-2*.093*.525)
      }
      if(i%7<3)continue
      const x=new Vector3(),y=new Vector3(),z=new Vector3()
      for(let slot=0;slot<5;slot++){
        child[7].getMatrixAt(row*5+slot,matrix)
        const radius=x.setFromMatrixColumn(matrix,0).length()
        const h=y.setFromMatrixColumn(matrix,1).length()
        const p=x.setFromMatrixPosition(matrix)
        const pa=z.copy(p).addScaledVector(y,-.5),pb=p.addScaledVector(y,.5)
        let gap=Infinity
        for(let k=0;k<20;k++)gap=Math.min(gap,segment(pa,pb,a[k],a[(k+1)%20]))
        get('pin'+slot+(i%7===6?'':'-free'),Math.sqrt(gap)-radius-.093*.525)
      }
    }
  }
  sim.release()
  return {frames,rows:[...rows.values()].sort((a,b)=>a.margin-b.margin)}
}

if(process.argv[1]?.endsWith('/rail-contact.ts')){
  const {frames,rows}=await inspectRods(Number(process.argv[2]??15))
  await writeFile(`test-results/120/rod-margins${process.env.RAIL_STRESS==='1'?'-stress':''}${process.env.RAIL_LOD?'-lod'+Number(process.env.RAIL_LOD):''}.json`,JSON.stringify({frames,rows},null,2))
  for(const pair of new Set(rows.map(a=>a.pair))){
    const m=rows.find(v=>v.pair===pair)!
    console.log(pair,m.margin.toFixed(5),m.phase,m.clock.toFixed(4),m.cart)
  }
  if(!rows.length||rows.some(r=>!(r.margin>=0)))process.exitCode=1
  console.log(frames,'poses',rows.filter(r=>r.margin<0).length,'conflicts')
}
