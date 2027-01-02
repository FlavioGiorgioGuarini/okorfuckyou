import {Group,Matrix4,Quaternion,Vector3,Vector4,InstancedMesh} from 'three'
import {Mask} from '../src/art/mask'
import {roomAt} from '../src/art/route'
import {RailTravel} from '../src/art/placePlan'
import {Chains,shackle} from '../src/art/chains'
import {attackAt} from '../src/art/attack'
import {actor,actorViews,frame,makeFace} from './face-scan'
import type {WorldState} from '../src/world'
import {recession,shot} from '../src/art/cinema'

export async function scanRig(){
  const rig=await makeFace(Number(process.env.RAIL_LOD??1))
  const noop=()=>{}
  const anchors:number[][]=[]
  const head=Object.assign(new Group(),{
    rigs:[rig],inverse:new Quaternion(),gravity:new Vector3(),target:new Vector3(),
    materials:{wounds:noop,glitch:{value:new Vector4()}},
    tissues:{mesh:{},draw(){for(let k=0;k<4;k++)anchors[k]=shackle(rig,k,{tube:noop,disc:noop,line:noop} as any)}}
  })
  const chains=new Chains(),rail=new RailTravel()
  const transform=new Matrix4()
  const links=chains.children[0] as InstancedMesh
  const p=links.geometry.attributes.position
  const samples=Array.from({length:28},()=>Array.from({length:p.count},()=>new Vector3()))
  return {chains,rail,samples,rig,head,pose(s:WorldState){
    Mask.prototype.draw.call(head,s)
    const cut=shot(s)
    if(cut)head.scale.multiplyScalar(1-recession(cut))
    if(s.phase==='play'&&process.env.RAIL_MOBILE==='1')head.scale.multiplyScalar(.75)
    rail.advance(s.dt,s.phase==='play'?5.86+s.stage*.24:1.63,1,1)
    chains.update(head,anchors as any,attackAt(s),s.time,s,rail)
    const list:Vector3[]=[]
    for(let i=0;i<links.count;i++){
      links.getMatrixAt(i,transform)
      for(let j=0;j<p.count;j++)samples[i][j].fromBufferAttribute(p,j).applyMatrix4(transform)
      list.push(new Vector3().setFromMatrixPosition(transform))
    }
    return list
  },release(){chains.release();rig.release()}}
}

export function* rigFrames(rate=30){
  if(process.env.RAIL_STRESS==='1'){
    // Extra runs place the thresholds later, vary the tempo and restore a
    // different lane phase. Deliberately cover both sides and peak bass.
    for(let i=0;i<actorViews.length;i++){
      const [kind,,m]=actorViews[i]
      const mask=i<5?((1<<(3*i+3))-1)<<(12-3*i):kind==='double'&&(m&16384)?32766:m
      for(let j=0;j<320;j++){
        const s=actor(kind,14,mask,(j%80)/40-1.11,j>=240)
        s.event={...s.event!,direction:j%2?1:-1}
        s.bass=j%3?1:0
        s.time=j*.613
        s.dt=[.15,.016,.20,.033][j%4]
        yield s
      }
    }
    for(let i=0;i<15;i++){
      for(let j=0;j<80;j++){
        const s=frame(j%4===0?'play':'result',i,(j*2389)%32768,3.5*j/80)
        s.time+=j*.178
        s.bass=j%3?1:0
        yield s
      }
    }
    for(const mask of [0,16383,32767])for(let i=0;i<144;i++){
      const s=frame('ending',14,mask,i/6)
      s.bass=1
      s.time+=i*.735
      yield s
    }
    return
  }
  for(const [kind,id,mask] of actorViews){
    const base=actor(kind,id,mask,0).event!
    for(let j=0;j<=Math.ceil((base.final?base.impact:base.duration)*rate);j++)
      yield actor(kind,id,mask,j/rate-base.impact)
  }
  for(let i=0;i<15;i++){
    yield frame('play',i,0,1.21)
    for(const t of [.6,1.58,2.52])for(const mask of [0,32767])yield frame('result',i,mask,t)
    for(const t of [0,3.8,7.2,12])yield frame('intro',i,8199,t)
  }
  for(const mask of [0,3,8199,32767])for(let i=0;i<90;i++)yield frame('ending',14,mask,i/4)
  if(process.env.RAIL_SWEEP==='1'){
    // Small aspect adaptation, every outcome, eight-metre repeats, entry,
    // a held question, paused/reversed footage and the approach to replay.
    for(const phase of ['entry','menu','play','replay'] as const){
      for(let j=0;j<175;j++){
        const s=frame(phase,j%15,8195,j*.313)
        s.dt=[.1,.2,.012,0,1/30,1/60][j%6]
        yield s
      }
    }
    for(let i=0;i<15;i++){
      for(let j=0;j<48;j++){
        yield frame('intro',i,0,14*j/48)
        for(const m of [0,32767])yield frame('result',i,m,3.5*j/48)
      }
    }
    for(const [kind,id,mask]of actorViews)for(const reduced of [true,false]){
      for(let j=-54;j<=36;j++){
        const s=actor(kind,id,mask,j/240,reduced)
        s.dt=1/240
        yield s
      }
    }
  }
}

if(process.argv[1]?.endsWith('/rail-scan.ts')){
  const scan=await scanRig()
  const stats:Record<string,{gap:number,where:string}>={}
  let frames=0
  for(const s of rigFrames()){
    const data=scan.pose(s)
    frames++
    for(let k=0;k<4;k++){
      const side=k%2?1:-1, up=k<2?1:-1
      const x=4.67*side,y=k<2?2.68:-1.56
      const end=scan.chains.stops[k]
      const middle=data[k*7]
      const check=(id:string,v:number,j:number)=>{
        if(!stats[id]||stats[id].gap>v)stats[id]={gap:v,where:[s.event?.kind??s.phase,s.stage,s.shotAge?.toFixed(3),k,j].join(' ')}
      }
      check('error',-data[k*7+6].distanceTo(end),6)
      check('span',middle.distanceTo(end),0)
      for(let j=0;j<7;j++){
        for(const v of scan.samples[k*7+j]){
          const ax=Math.abs(v.x-x),ay=up*(v.y-y),az=v.z-(end.z-.76)
          check('lane', Math.min(5.12-Math.abs(v.x),v.y+2.97,(roomAt(s.stage)<8?3.5:3.85)-v.y,-7.5-v.z),j)
          check('track',Math.max(ax-.27,.605-ay),j)
          check('wheel',Math.max(ax-.41,.168-ay,az-.451,-.877-az),j)
          check('frame',Math.max(ax-.372,-ay,ay-.12,az-.322,-.748-az),j)
          check('plate',Math.max(Math.abs(v.x-end.x)-.185,Math.abs(v.y-end.y)-.23,az,-.32-az),j)
          if(j!==0&&j!==6)check('open',Math.max(ax-.41,-ay-.45,ay-.6,az-.451,-.877-az),j)
        }
      }
    }
  }
  console.log({frames,stats})
  for(const [name,{gap}] of Object.entries(stats)){
    if(!(gap>=(name==='error'?-1e-5:0)))process.exitCode=1
  }
  scan.release()
}
