import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera, Vector3, type ShaderMaterial} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {Turnstile,travelAt} from '../src/art/turnstile'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Tornelli · i due fermi scaricano il colpo soltanto alla morte e nello stesso istante del sangue',()=>{
  let last=0
  for(let f=-120;f<=240;f++){
    const u=f/120
    const saved=travelAt(u,false,false),lost=travelAt(u,true,false),soft=travelAt(u,true,true)
    assert.ok(saved>.11)
    assert.ok(lost>=0&&soft>=0)
    if(u<0){
      assert.ok(lost>0&&soft>0)
      assert.ok(soft<=lost)
    }
    if(f===0)assert.equal(lost+soft,0)
    if(f>0&&u<.38)assert.equal(soft,0)
    if(f>0&&u<.38)last=Math.max(last,lost)
    if(u>.75)assert.ok(lost>.21&&saved>.21)
  }
  assert.ok(last>.003&&last<.01)
})

// Section each animated skin triangle by the four edges of the actual
// pressure plate. Using vertices alone misses long faces on the collar.
function clip(poly:Vector3[],axis:'y'|'z',d:number,limit:number){
  const out:Vector3[]=[]
  let a=poly.at(-1)!
  for(const b of poly){
    const from=d*a[axis]-limit,to=d*b[axis]-limit
    if((from<=0)!==(to<=0))out.push(a.clone().lerp(b,from/(from-to)))
    if(to<=0)out.push(b)
    a=b
  }
  return out
}

test('Tornelli · sezione delle due piastre contro il collo animato, rilascio, pausa e cambio attore',async t=>{
  const data=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  await cast.ready
  const clamp=cast.getObjectByName('Tornelli · ganasce di Lea') as Turnstile
  const actor=cast.people[0],skin=actor.body,g=skin.geometry
  const points=new Map<number,Vector3>(),triangles:Vector3[][]=[]
  const attr=g.attributes.position
  const get=(i:number)=>{
    if(!points.has(i))points.set(i,new Vector3())
    return points.get(i)!
  }
  for(let i=0;i<g.index!.count;i+=3){
    const ids=[0,1,2].map(j=>g.index!.getX(i+j))
    if(ids.some(j=>attr.getY(j)>1.42))triangles.push(ids.map(get))
  }
  let least=Infinity,largest=-Infinity,samples=0
  try{
    for(const reduced of [true,false])for(const dead of [true,false])for(const delay of [0,4.6,17.1]){
      const marker=reactionTiming(0,dead)
      const ticks=dead?[-.371,-.16,...Array.from({length:90},(_,i)=>(i-17)/120),.62,.75,.9,1,1.31]:[-.33,0,.2,.39,.55,.72,1.1]
      for(const u of ticks){
        const s={...frame('result',0,dead?1:0,marker+u),reduced}
        s.time+=delay
        rail.vertical=reduced?.99:.948
        cast.draw(s,undefined,camera,rail)
        assert.ok(clamp.visible&&clamp.parent!.visible)
        const {left,right}=clamp
        assert.ok(left.drive.scale.x>0&&right.drive.scale.x>0)
        const wet=(left.head.material as ShaderMaterial).uniforms.stain.value
        if(reduced||!dead||u<=0)assert.equal(wet,0)
        else if(u>=.185)assert.equal(wet,1)
        for(const slide of [left,right]){
          // Each telescopic rod starts at the shoe and ends in the socket.
          const stroke=slide.drive.scale.x*.5
          assert.ok(Math.abs(slide.drive.position.x-stroke-slide.head.position.x-.157)<1e-8)
          assert.ok(Math.abs(slide.drive.position.x+stroke-.503)<1e-8)
        }
        const x0=-left.head.position.x,x1=right.head.position.x
        const local=left.position
        assert.deepEqual(right.position,local)
        for(const [i,p] of points)skin.getVertexPosition(i,p).multiply(actor.frame.scale).sub(local)
        let lo=Infinity,hi=-Infinity
        for(const tri of triangles){
          if(tri.every(p=>p.y<-.0145)||tri.every(p=>p.y>.0145)||
             tri.every(p=>p.z<-.04)||tri.every(p=>p.z>.04))continue
          let face=tri
          for(const d of [-1,1]){
            face=clip(face,'y',d,.0145)
            face=clip(face,'z',d,.04)
          }
          for(const p of face){lo=Math.min(lo,p.x);hi=Math.max(hi,p.x)}
        }
        const gap=Math.min(lo-x0,x1-hi)
        if(gap<0)assert.fail('Piastra nel collo a '+u+' di '+(-gap))
        if(dead&&u>=0&&u<=.38){
          assert.ok(Math.max(lo-x0,x1-hi)<.009,'Contatto assente a '+u)
          least=Math.min(least,gap)
          largest=Math.max(largest,lo-x0,x1-hi)
          samples+=2
        }
        if(!dead)assert.ok(gap>.055)
        if(u===0){
          cast.draw({...s,dt:0},undefined,camera,rail)
          assert.deepEqual([-left.head.position.x,right.head.position.x],[x0,x1])
        }
      }
    }
    cast.draw(frame('play',1,0,1),undefined,camera,rail)
    assert.ok(!clamp.parent!.visible)
    t.diagnostic(JSON.stringify({samples,least,largest}))
  }finally{cast.release()}
})
