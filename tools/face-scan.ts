/** Numerical front view of the skinned head. Counts oral or eye vertices protruding
 * through solid facial skin. Exclude anatomical openings and the rolled inner lip. */
import { readFile } from 'node:fs/promises'
import { SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { facePose, facialActions } from '../src/art/faceMotion'
import { FacialRig } from '../src/art/faceRig'
import { ledger, people, resolve } from '../src/story'
import { reactionFor, reactionPose,reactionTiming } from '../src/reactions'
import { plan,type Kind } from '../src/events'
import type {WorldState} from '../src/world'

export async function makeFace(level:number){
  const buf=await readFile('public/art/v3/volto-'+level+'.glb')
  const obj=await new GLTFLoader().parseAsync(Uint8Array.from(buf).buffer,'')
  return new FacialRig(obj.scene,null)
}

export function frame(phase:WorldState['phase'],i:number,mask:number,t:number):WorldState{
  const count=phase==='play'?i:phase==='result'?i+1:phase==='ending'||phase==='replay'?15:0
  const history=people.slice(0,count).map((p,j)=>resolve(j,p.yesSaves!==!!(mask&1<<j)?'yes':'no'))
  const reaction=phase!=='result'?undefined:reactionPose(reactionFor(i,history[i].dead,people[i].pair,history),t,false)
  return {...ledger(history),phase,stage:i,shotAge:t,hands:[],time:t+i*17+2.18,dt:1/60,reduced:false,
    quality:1,bass:.31+.24*Math.cos(t*9),kick:.42+.32*Math.sin(t*14),high:.48,beat:t*2.7,
    progress:t/(phase==='ending'?24:phase==='intro'?14:3.5),reaction,introId:i,previousMask:mask}
}

export function animate(rig:FacialRig,s:WorldState){
  const p=facePose(s),actions=facialActions(s,p)
  rig.apply(s,p,actions,new Vector3(0,0,3.54))
  return {p,actions}
}

const points=(mesh:SkinnedMesh)=>Array.from({length:mesh.geometry.attributes.position.count},
  (_,i)=>mesh.getVertexPosition(i,new Vector3()))
const size=512, centre=size/2
const ix=(x:number)=>Math.round(centre+x*centre)

export function testSurface(rig:FacialRig){
  const skin=rig.skin,idx=skin.geometry.index!.array,pos=points(skin)
  const wall=new Set<number>(skin.userData.zones.cavity)
  const depth=new Float32Array(size*size)
  for(let i=0;i<idx.length;i+=3){
    if(wall.has(idx[i])||wall.has(idx[i+1])||wall.has(idx[i+2]))continue
    const a=pos[idx[i]],b=pos[idx[i+1]],c=pos[idx[i+2]]
    if(a.z<0||b.z<0||c.z<0||a.y>.51)continue
    const x0=ix(Math.min(a.x,b.x,c.x)),x1=ix(Math.max(a.x,b.x,c.x))
    const y0=ix(Math.min(a.y,b.y,c.y)),y1=ix(Math.max(a.y,b.y,c.y))
    const ab=b.clone().sub(a),ac=c.clone().sub(a),den=ab.x*ac.y-ab.y*ac.x
    if(Math.abs(den)<1e-8)continue
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
      const ax=x/centre-1-a.x,ay=y/centre-1-a.y
      const u=(ax*ac.y-ay*ac.x)/den,v=(ay*ab.x-ax*ab.y)/den
      if(u<0||v<0||u+v>1)continue
      const z=a.z+u*ab.z+v*ac.z
      depth[x+y*size]=Math.max(z,depth[x+y*size])
    }
  }
  const metrics:Record<string,{count:number,depth1000:number,at:string}>={}
  function check(name:string,points:Vector3[]){
    let count=0,max=.004,at=''
    for(const v of points){
      const cover=depth[ix(v.x)+size*ix(v.y)]
      if(!cover||v.z<=cover+.004)continue
      count++
      if(v.z-cover>max){max=v.z-cover;at=v.toArray().map(n=>n.toFixed(2)).join(' ')}
    }
    if(count)metrics[name]={count,depth1000:Math.round(max*1e3),at}
  }
  check('Cavita',[...wall].map(i=>pos[i]))
  for(const name of ['Bulbi','Pupille','Iridi','Denti','Gengive','Lingua'])
    check(name,points(rig.root.getObjectByName(name) as SkinnedMesh))
  return metrics
}

export const actorViews:readonly [Kind,number,number][]=[
  ['bite',2,7],['eye',5,63],['fall',8,511],['plate',11,4095],
  ['empty',14,32767],['palms',14,0],['double',14,10779],['double',14,21860],['reverse',14,32767],
]
export function actor(kind:Kind,index:number,mask:number,delta:number,reduced=false){
  const base=frame('result',index,mask,3.5)
  const history=people.slice(0,index+1).map((person,i)=>resolve(i,
    person.yesSaves!==!!(mask&1<<i)?'yes':'no'))
  const cue=plan(history,'volto',reduced).queue.find(c=>c.event?.kind===kind)?.event
  if(!cue)throw Error('Manca il raccordo '+kind)
  const age=Math.max(0,cue.impact+delta)
  const s:WorldState={...base,phase:'scare',time:base.time+age,shotAge:age,reduced,progress:age/cue.duration,
    reaction:undefined,event:{...cue,age}}
  return s
}

export function poses(){
  const examples:WorldState[]=[]
  for(let i=0;i<15;i++){
    for(const mask of [0,32767]){
      for(const t of [.4,.69,.97,1.3,1.89,2.38])
        examples.push(frame('result',i,mask,t))
    }
    for(const t of [1,7,10])examples.push(frame('intro',i,121,t))
    examples.push(frame('play',i,0,.2),frame('play',i,32767,3),
      frame('ending',i,i%2?32767:0,i))
  }
  for(const [kind,index,mask] of actorViews)for(const reduced of [false,true]){
    for(const delta of [-.2,-.1,-.033,0,.033,.1,.25,.6])examples.push(actor(kind,index,mask,delta,reduced))
  }
  for(let i=0;i<15;i++){
    for(const mask of [0,32767,21845,10922]){
      const marker=reactionTiming(i,!!(mask&1<<i))
      for(const dt of [-.109,0,.141,.49])examples.push(frame('result',i,mask,marker+dt))
    }
  }
  return examples
}
if(process.argv[1]?.endsWith('face-scan.ts')){
  const rig=await makeFace(Number(process.argv[2]||0))
  const examples=process.argv.includes('--all')?poses():[frame('entry',0,0,6.6),frame('result',14,0,1.09),
    frame('result',14,32767,.97),frame('ending',14,32767,6.8),frame('ending',14,0,13),
    frame('play',0,0,4),frame('intro',7,0,5),frame('play',14,16383,3)]
  let failures=0
  for(const s of examples){
    animate(rig,s)
    const result=testSurface(rig)
    let crossed=false
    for(const [a,b] of [['Upper','Lower'],['EyeHighL','EyeLowL'],['EyeHighR','EyeLowR']]){
      const high=rig.curve(a),low=rig.curve(b)
      for(let j=1;j<low.length-1;j++)if(high[j][1]<low[j][1])crossed=true
    }
    if(Object.keys(result).length||crossed){
      console.log(s.phase,s.stage,s.deaths,s.shotAge,{crossed},result)
      failures++
    }
  }
  console.log({lod:rig.skin.userData.lod,frames:examples.length,failures})
  if(failures)process.exitCode=1
  rig.release()
}
