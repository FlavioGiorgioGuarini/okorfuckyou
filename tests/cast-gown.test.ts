import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,MathUtils,PerspectiveCamera,Ray,ShaderMaterial,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw,ordinal,wardOf} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

const smooth=MathUtils.smoothstep,bell=(x:number)=>Math.exp(-x*x)

// Keep the bind-space adjustments from castLight for the lower gown and
// trousers. Neither material has facial, hand or breathing morph deltas.
function surface(mesh:SkinnedMesh,layer:3|15){
  const {position,normal,_cloth}=mesh.geometry.attributes
  const index=mesh.geometry.index!.array
  const u=(mesh.material as ShaderMaterial).uniforms
  const profile=u.silhouette.value
  const points=new Map<number,Vector3>()
  const tail=new Vector3()
  for(let i=0;i<position.count;i++){
    if(_cloth.getX(i)!==layer||position.getY(i)>1.19)continue
    const p=new Vector3().fromBufferAttribute(position,i)
    const {x,y,z}=p
    if(y>=.808){
      const girth=bell((y-1.144)/.21)*profile.x
      p.z+=z*girth*.186
      p.x*=1+.069*girth
      p.y-=smooth(Math.abs(x),.15,.256)*bell((y-1.422)/.092)*(.012+.006*profile.x)
      const gather=Math.sin(97*y+18*x+26*z+u.identity.value)*bell((y-1.082)/.107)
      const crease=Math.sin(155*y+60*x-48*z)*bell((y-1.36)/.086)
      const seam=z>=.08?smooth(Math.abs(x),.007,.026):1
      p.addScaledVector(tail.fromBufferAttribute(normal,i),(.0048*gather+.0038*crease)*seam)
    }
    if(layer===15){
      const hem=(1-smooth(y,.59,.955))*smooth(y,.27,.58)
      p.z+=hem*(.022*profile.w+.017*profile.z*(2*smooth(x,-.016,.016)-1))
      p.x+=.011*hem*profile.z
    }
    points.set(i,mesh.applyBoneTransform(i,p))
  }
  const faces=[]
  for(let i=0;i<index.length;i+=3){
    const a=points.get(index[i]),b=points.get(index[i+1]),c=points.get(index[i+2])
    if(a&&b&&c)faces.push({a,b,c,box:new Box3().setFromPoints([a,b,c])})
  }
  assert.ok(faces.length>100,'Superficie non campionata')
  return faces
}

type Face=ReturnType<typeof surface>[number]
const ray=new Ray(),hit=new Vector3()
function crosses(a:Vector3,b:Vector3,t:Face){
  ray.origin.copy(a)
  ray.direction.subVectors(b,a).normalize()
  return ray.intersectTriangle(t.a,t.b,t.c,false,hit)&&hit.distanceToSquared(a)<b.distanceToSquared(a)
}
function cuts(s:Face,t:Face){
  return crosses(s.a,s.b,t)||crosses(s.b,s.c,t)||crosses(s.c,s.a,t)
}

test('Camici bianchi · le cosce non tagliano il tessuto durante il cedimento',async t=>{
  const glb=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
  const cast=new Cast(scene),cam=new PerspectiveCamera(),rail=new RailTravel()
  await cast.ready
  let samples=0
  try{
    for(const id of ['V022','V028','V039','V055','V057','V059','V063','V084']){
      const ids=draw(0,0n)
      const slot=ids.findIndex(key=>wardOf(ordinal(key))===wardOf(ordinal(id)))
      ids[slot]=id
      activate(ids)
      const actor=cast.people[slot]
      const frames=id==='V028'||id==='V055'||id==='V057'||id==='V059'?90:18
      for(let f=0;f<=frames;f++){
        const dt=1.5*f/frames
        cast.draw(frame('result',slot,1<<slot,reactionTiming(slot,true)+dt),undefined,cam,rail)
        actor.frame.updateMatrixWorld(true)
        const legs=surface(actor.body,3),cloth=surface(actor.outfit[0],15)
        for(const a of cloth)for(const b of legs){
          if(a.box.intersectsBox(b.box)&&(cuts(a,b)||cuts(b,a)))assert.fail(id+' +'+Math.round(1000*dt)+' ms')
        }
        samples++
      }
    }
    t.diagnostic(samples+' pose, nessun incrocio cosce/camice')
  }finally{cast.release();activate(draw(0,0n))}
})
