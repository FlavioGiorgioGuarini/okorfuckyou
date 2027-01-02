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

// Match the bind-space adjustments from castLight. The forearm includes
// its elbow dart, cuff and palm base, but excludes the finger articulation.
function surface(mesh:SkinnedMesh,layer:3|15|'sleeves'){
  const {position,normal,_cloth,skinIndex,finger}=mesh.geometry.attributes
  const index=mesh.geometry.index!.array
  const u=(mesh.material as ShaderMaterial).uniforms
  const profile=u.silhouette.value
  const points:Vector3[]=[]
  const tail=new Vector3()
  for(let i=0;i<position.count;i++){
    const material=_cloth.getX(i)
    if(position.getY(i)>1.19)continue
    if(layer==='sleeves'){
      const joint=mesh.skeleton.bones[skinIndex.getX(i)].name
      if(!(joint.startsWith('elbow')||joint.startsWith('wrist'))||finger.getX(i)>.5)continue
    }else if(material!==layer)continue
    const p=new Vector3().fromBufferAttribute(position,i)
    const {x,y,z}=p
    if(layer==='sleeves'){
      const deltas=mesh.geometry.morphAttributes.position!
      for(let j=0;j<deltas.length;j++)p.addScaledVector(tail.fromBufferAttribute(deltas[j],i),mesh.morphTargetInfluences![j])
    }
    if(y>=.808&&material!==1){
      const girth=bell((y-1.144)/.21)*profile.x
      if(material===2&&profile.y>.5){
        const lining=bell(x/.179)*smooth(y,.85,.96)
        p.z*=1-.136*lining
        p.x*=1-.049*lining
      }
      p.z+=z*girth*.186
      p.x*=1+.069*girth
      p.y-=smooth(Math.abs(x),.15,.256)*bell((y-1.422)/.092)*(.012+.006*profile.x)
      const gather=Math.sin(97*y+18*x+26*z+u.identity.value)*bell((y-1.082)/.107)
      const crease=Math.sin(155*y+60*x-48*z)*bell((y-1.36)/.086)
      const seam=z>=.08?smooth(Math.abs(x),.007,.026):1
      let wrinkle=.0048*gather+.0038*crease
      if(u.gauntlet.value>.5&&u.gauntlet.value<3.5&&finger.getY(i)<-.5){
        wrinkle+=.0026*(bell((y-1.066)/.009)+bell((y-.889)/.005))+.0015*(1-smooth(y,1.058,1.076))
      }
      p.addScaledVector(tail.fromBufferAttribute(normal,i),wrinkle*seam)
    }
    if(layer===15){
      const hem=(1-smooth(y,.59,.955))*smooth(y,.27,.58)
      p.z+=hem*(.022*profile.w+.017*profile.z*(2*smooth(x,-.016,.016)-1))
      p.x+=.011*hem*profile.z
    }
    points[i]=mesh.applyBoneTransform(i,p)
  }
  const faces=[]
  for(let i=0;i<index.length;i+=3){
    const a=points[index[i]],b=points[index[i+1]],c=points[index[i+2]]
    if(a&&b&&c)faces.push({a,b,c,box:new Box3().setFromPoints([a,b,c]),rest:position.getY(index[i])})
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

function clear(cloth:Face[],limbs:Face[],label:string){
  // Sweep along the lateral axis. The other sleeve and most of the far
  // half of the gown can be skipped entirely when the arms swing apart.
  cloth.sort((a,b)=>a.box.min.x-b.box.min.x)
  for(const a of limbs)for(const b of cloth){
    if(b.box.min.x>a.box.max.x)break
    if(a.box.intersectsBox(b.box)&&(cuts(a,b)||cuts(b,a)))assert.fail(label)
  }
}

test('Camici bianchi · cosce e maniche libere dall’orlo durante il cedimento',async t=>{
  const glb=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
  const cast=new Cast(scene),cam=new PerspectiveCamera(),rail=new RailTravel()
  await cast.ready
  let samples=0,sleeves=0
  try{
    for(const id of ['V022','V028','V039','V055','V057','V059','V063','V084']){
      const ids=draw(0,0n)
      const slot=ids.findIndex(key=>wardOf(ordinal(key))===wardOf(ordinal(id)))
      ids[slot]=id
      activate(ids)
      const actor=cast.people[slot]
      const frames=id==='V028'||id==='V055'||id==='V057'||id==='V059'?90:18
      for(const reduced of frames===90?[false,true]:[false])for(let f=reduced?26:0;f<=frames;f+=reduced?2:1){
        const dt=1.5*f/frames
        cast.draw({...frame('result',slot,1<<slot,reactionTiming(slot,true)+dt),reduced},undefined,cam,rail)
        actor.frame.updateMatrixWorld(true)
        const cloth=surface(actor.outfit[0],15)
        const label=id+' +'+Math.round(1000*dt)+' ms'+(reduced?' ridotto':'')
        clear(cloth,surface(actor.body,3),label+' coscia')
        if(frames===90&&f>=26){
          const hem=cloth.filter(t=>t.rest<1)
          assert.ok(hem.length>100)
          clear(hem,surface(actor.body,'sleeves'),label+' manica')
          sleeves++
        }
        samples++
      }
    }
    t.diagnostic(samples+' pose cosce/camice, '+sleeves+' pose maniche/orlo')
  }finally{cast.release();activate(draw(0,0n))}
})
