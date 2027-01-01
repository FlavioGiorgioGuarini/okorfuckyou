// Private geometry QA. Cover the interval, including rotation, between
// consecutive 240 Hz poses of the real rig. All positions are in metres.
import {Matrix4,Quaternion,Vector3,type InstancedMesh} from 'three'
import {writeFile} from 'node:fs/promises'
import {actor,actorViews,frame} from './face-scan'
import {scanRig} from './rail-scan'
import {segment} from './rail-contact'

const path=Array.from({length:20},(_,i)=>{
  const a=Math.PI*((i%10)/9+(i<10?-.5:.5))
  return new Vector3((i<10?.322:-.322)+.41*Math.cos(a),.41*Math.sin(a),0)
})
const axis=[new Vector3(0,-.5,0),new Vector3(0,.5,0)]
const pose=()=>({p:new Vector3(),q:new Quaternion(),size:new Vector3()})
type Pose=ReturnType<typeof pose>
type State=ReturnType<typeof actor>
const item=(i:number)=>({
  id:i<28?'anello '+i:'perno '+(i-28),ring:i<28,cart:i<28?Math.floor(i/7):Math.floor((i-28)/5),
  from:pose(),to:pose(),at:pose(),dx:new Vector3(),omega:0,bound:0,velocity:0,radius:0,
  local:i<28?path:axis,vertices:(i<28?path:axis).map(()=>new Vector3()),time:-1
})
type Item=ReturnType<typeof item>
const scratch=new Vector3()
function prepare(c:Item){
  const a=c.from,b=c.to
  c.time=-1
  c.dx.subVectors(b.p,a.p)
  // Any centreline point on a ring is within .732 * pitch of its pivot.
  // A pin uses the Y axis. Its length is allowed to change in a swivel.
  const extent=c.ring?.732:.5
  c.bound=extent*(c.ring?Math.max(...a.size.toArray(),...b.size.toArray()):Math.max(a.size.y,b.size.y))
  c.radius=Math.max(a.size.x,b.size.x)*(c.ring?.093:1)
  c.omega=a.q.angleTo(b.q)
  c.velocity=c.bound*c.omega+extent*scratch.subVectors(a.size,b.size).length()
}
function place(c:Item,t:number){
  if(t===c.time)return
  c.time=t
  const {p,q,size}=c.at
  p.lerpVectors(c.from.p,c.to.p,t)
  size.lerpVectors(c.from.size,c.to.size,t)
  q.slerpQuaternions(c.from.q,c.to.q,t)
  for(let i=0;i<c.vertices.length;i++)
    c.vertices[i].copy(c.local[i]).multiply(size).applyQuaternion(q).add(p)
}
let subdivisions=0,blocks=0,examined=0
const relative=new Vector3()
function interval(a:Item,b:Item,lo=0,hi=1,depth=0):number{
  const time=.5*(lo+hi),width=.5*(hi-lo)
  // Subtract common translation, then bound the relative approach of
  // any two points on any two segments by the sum of their speed bounds.
  const speed=relative.subVectors(a.dx,b.dx).length()+a.velocity+b.velocity
  const limit=a.radius+b.radius+speed*width+.000005
  const outer=scratch.subVectors(a.from.p,b.from.p).addScaledVector(relative,time).length()-a.bound-b.bound-limit
  if(outer>.003){blocks++;return outer}
  examined++
  place(a,time);place(b,time)
  let min=Infinity
  const A=a.vertices,B=b.vertices
  for(let i=0;i<A.length;i++){
    const a0=A[i],a1=A[(i+1)%A.length]
    for(let j=0;j<(b.ring?B.length:1);j++)
      min=Math.min(min,segment(a0,a1,B[j],B[(j+1)%B.length]))
  }
  const lower=Math.sqrt(min)-limit
  if(lower>.001||depth===12)return lower
  subdivisions++
  return Math.min(interval(a,b,lo,time,depth+1),interval(a,b,time,hi,depth+1))
}

export async function sweep(rate=240,opening=false){
  subdivisions=blocks=examined=0
  const sim=await scanRig()
  const parts=Array.from({length:48},(_,i)=>item(i))
  const matrix=new Matrix4()
  const [rings,,,,,,,pins]=sim.chains.children as InstancedMesh[]
  const data=new Map<string,{room:number,phase:string,cart:number,position:number,start:number,end:number,
    pair:string,kind:string,lower:number,reduced:boolean}>()
  let steps=0,pairs=0,refined=0
  function evaluate(s:State,previous?:State,depth=0){
    // Solve the actual linkage again on short arcs. A long straight chord
    // between pin centres can cut through a bend the linkage never takes.
    const dt=s.dt
    // Opening runs forwards only, so the real axle crossings and the
    // delayed take-up of play reach the solver exactly once per sample.
    sim.pose(opening?s:{...s,dt:0})
    for(const c of parts){
      const temp=c.from;c.from=c.to;c.to=temp
      const i=parts.indexOf(c)
      if(c.ring)rings.getMatrixAt(i,matrix)
      else pins.getMatrixAt(i-28,matrix)
      matrix.decompose(c.to.p,c.to.q,c.to.size)
      c.to.q.normalize()
      if(previous)prepare(c)
    }
    if(!previous)return
    if(!opening&&depth<12&&parts.some(c=>c.dx.length()>.012||c.velocity>.012)){
      for(const c of parts){const temp=c.from;c.from=c.to;c.to=temp}
      const e=s.event!,age=(s.shotAge!+previous.shotAge!)/2
      const mid={...s,time:s.time+age-s.shotAge!,progress:age/e.duration,shotAge:age,
        dt:age-previous.shotAge!,event:{...e,age}}
      refined++
      evaluate(mid,previous,depth+1)
      evaluate({...s,dt:s.shotAge!-age},mid,depth+1)
      return
    }
    if(!opening)sim.rail.advance(dt,1.63,1,1)
    steps++
    for(let i=0;i<28;i++)for(let j=i+1;j<48;j++){
      const a=parts[i],b=parts[j]
      const lower=interval(a,b)
      if(!Number.isFinite(lower))throw Error('Intervallo non finito')
      pairs++
      const kind=b.ring?(a.cart!==b.cart?'incrocio':j===i+1?'adiacenti':'libere'):'anello e perno'
      const phase=s.event?.kind??s.phase
      const key=[phase,s.reduced,a.cart,kind].join('-')
      if(lower<(data.get(key)?.lower??Infinity))data.set(key,{
        room:s.stage,cart:a.cart,phase,reduced:s.reduced,position:sim.rail.distance,
        start:previous.shotAge!,end:s.shotAge!,kind,pair:a.id+' / '+b.id,lower
      })
    }
  }
  try{
    if(opening){
      let previous:State|undefined
      const hits=new Set<string>()
      for(let i=0;i<=rate*5;i++){
        const age=i/rate
        const s={...frame('entry',0,0,age),time:age,dt:i?1/rate:0}
        evaluate(s,previous)
        for(const h of sim.chains.motion.hits){
          const id=h.cart+'-'+h.axle
          if(hits.has(id))throw Error('Doppia battuta '+id)
          hits.add(id)
        }
        previous=s
      }
      if(hits.size!==8)throw Error('Passaggio incompleto')
    }else for(const [kind,id,mask] of actorViews)for(const reduced of [false,true]){
      const e=actor(kind,id,mask,0,reduced).event!
      let previous:State|undefined
      for(let i=0;i<=Math.ceil(e.duration*rate);i++){
        const s=actor(kind,id,mask,Math.min(e.duration,i/rate)-e.impact,reduced)
        s.dt=previous?s.shotAge!-previous.shotAge!:0
        evaluate(s,previous)
        previous=s
      }
    }
    return {rate,steps,pairs,blocks,examined,subdivisions,refined,rows:[...data.values()].sort((a,b)=>a.lower-b.lower)}
  } finally {sim.release()}
}
if(process.argv[1]?.endsWith('/rail-sweep.ts')){
  const opening=process.argv.includes('--entry')
  const report=await sweep(opening?480:240,opening)
  const dest='test-results/140/sweep-intervals'+(opening?'-entry':'')+(process.env.RAIL_LOD?'-lod'+Number(process.env.RAIL_LOD):'')+'.json'
  await writeFile(dest,JSON.stringify(report,null,2))
  const {rows,...stats}=report
  const conflicts=rows.filter(v=>!(v.lower>0))
  console.log(stats,'min',rows[0],'non verificati',conflicts.length)
  if(conflicts.length||!rows.length)process.exitCode=1
}
