import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw,people} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {ramp,type Player} from '../src/art/castMotion'
import {sealIndex,sealThumb} from '../src/art/castWrists'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

// Mirror the right-hand skin shader in the paper’s frame of reference.
// getVertexPosition alone cannot see the pressure applied by fingerVolume.
function pads(actor:Player){
  const {position,skinIndex,uv,finger}=actor.body.geometry.attributes
  const wrist=actor.joints.wristR
  const w=actor.body.skeleton.bones.indexOf(wrist.bone)
  const indices=Array.from({length:skinIndex.count},(_,i)=>i).filter(i=>skinIndex.getX(i)===w)
  const v=new Vector3(),p=new Vector3()
  assert.equal(indices.length,635)
  return (letter:Mesh)=>{
    const grip=(actor.body.material as ShaderMaterial).uniforms.letterGrip.value
    const apply=Math.max(0,Math.min(1,grip-4)),loose=Math.max(0,Math.min(1,6-grip))
    actor.frame.updateMatrixWorld(true)
    letter.updateMatrixWorld(true)
    const inverse=letter.matrixWorld.clone().invert().multiply(actor.frame.matrixWorld)
    const points=[]
    for(const i of indices){
      const t=uv.getY(i),f=finger.getX(i)
      actor.body.getVertexPosition(i,v)
      if(f&&apply){
        p.fromBufferAttribute(position,i)
        const angle=.51*t
        const len=[.064,.079,.086,.079][f-1]
        const r=f===5?(p.x+.225-.044*t)/Math.cos(.78):(p.x+.225+len*(Math.cos(angle)-1)/.51)/Math.cos(angle)
        if(f>=4){
          const j=Math.round(finger.getY(i)*9)
          const [x,y,dx,dy]=f===5?sealThumb[j]:sealIndex[j]
          const clear=f===5?.007*ramp(t,.04,.57):-.006*ramp(t,0,.24)
          p.x=-.232+x+clear*loose+dx*r
          p.y=.848-y-dy*r
          if(f===5)p.z+=.011*ramp(t,0,.55)-.021*Math.sin(t*2.35)-.010+.010*(1-t)**4
        }else p.x=-.225+.006*t+r
        p.set(p.x+.232,p.y-.848,p.z-.015).applyQuaternion(wrist.q).add(wrist.p)
        v.lerp(p,apply)
      }
      v.applyMatrix4(inverse)
      const gap=Math.max(Math.abs(v.x)-.16,Math.abs(v.y)-.099,Math.abs(v.z)-.005)
      points.push({f,i,x:v.x,y:v.y,z:v.z,gap,r:Math.hypot(v.x,v.y+.00537)})
    }
    return points
  }
}

// Preserve the actual envelope triangles and texture coordinates. Only
// strip embedded images which the Node glTF loader cannot decode.
async function envelope(){
  const raw=await readFile('public/art/v10/lettera.glb')
  const end=20+raw.readUInt32LE(12)
  const json=JSON.parse(raw.toString('utf8',20,end))
  delete json.images
  delete json.textures
  json.materials=json.materials.map(()=>({}))
  raw.fill(32,20,end)
  raw.write(JSON.stringify(json),20)
  return (await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')).scene
}
type Point={x:number,y:number,z:number}
type Face={a:Point,b:Point,c:Point,x0:number,x1:number,y0:number,y1:number}
function face(a:Point,b:Point,c:Point){
  return {a,b,c,x0:Math.min(a.x,b.x,c.x),x1:Math.max(a.x,b.x,c.x),y0:Math.min(a.y,b.y,c.y),y1:Math.max(a.y,b.y,c.y)}
}
function height(p:Point,{a,b,c}:Face){
  const u=b.x-a.x,v=b.y-a.y,r=c.x-a.x,t=c.y-a.y
  const dx=p.x-a.x,dy=p.y-a.y
  const det=u*t-v*r
  if(Math.abs(det)<1e-14)return
  const f=(t*dx-r*dy)/det,g=(u*dy-v*dx)/det
  if(f>=0&&g>=0&&f+g<=1)return a.z+f*(b.z-a.z)+g*(c.z-a.z)
}
// Over the shared projection of two triangles, depth separation is affine.
// Check the projected vertices and each edge crossing, not just fingertips.
function clearance(a:Face,b:Face,sign:number){
  let minimum=Infinity
  const first=[a.a,a.b,a.c],second=[b.a,b.b,b.c]
  for(let i=0;i<3;i++){
    const p=first[i],q=second[i]
    const z1=height(p,b),z2=height(q,a)
    if(z1!==undefined)minimum=Math.min(minimum,sign*(p.z-z1))
    if(z2!==undefined)minimum=Math.min(minimum,sign*(z2-q.z))
    const e=first[(i+1)%3]
    for(let j=0;j<3;j++){
      const s=second[j],end=second[(j+1)%3]
      const x=e.x-p.x,y=e.y-p.y,u=end.x-s.x,v=end.y-s.y
      const d=x*v-y*u
      if(Math.abs(d)<1e-14)continue
      const t=((s.x-p.x)*v-(s.y-p.y)*u)/d
      if(t<0||t>1)continue
      const f=((s.x-p.x)*y-(s.y-p.y)*x)/d
      if(f>=0&&f<=1)minimum=Math.min(minimum,sign*(p.z+t*(e.z-p.z)-s.z-f*(end.z-s.z)))
    }
  }
  return minimum
}
const cell=(x:number)=>Math.max(0,Math.min(33,17+Math.floor(x*100)))
function wax(stock:Mesh,pulse:number){
  const {position:p}=stock.geometry.attributes
  const vertices=Array.from({length:p.count},(_,i)=>{
    const a=stock.getVertexPosition(i,new Vector3())
    const s=pulse*(1-ramp(Math.hypot(a.x,a.y+.004),.015,.032))
    a.x+=a.x*.15*s
    a.y+=(a.y+.004)*.15*s
    a.z+=.0031*s
    return a.add(stock.parent!.position).multiply(stock.parent!.parent!.scale)
  })
  const ix=stock.geometry.index!.array
  const bins:Face[][]=Array.from({length:34},()=>[])
  for(let i=0;i<ix.length;i+=3){
    const tri=face(vertices[ix[i]],vertices[ix[i+1]],vertices[ix[i+2]])
    for(let k=cell(tri.x0);k<=cell(tri.x1);k++)bins[k].push(tri)
  }
  return bins
}
function contacts(pts:ReturnType<ReturnType<typeof pads>>,actor:Player,surface:Face[][]){
  const table=new Map(pts.map(p=>[p.i,p] as const))
  const ix=actor.body.geometry.index!.array
  const gaps=Array<number>(6).fill(Infinity)
  for(let i=0;i<ix.length;i+=3){
    const a=table.get(ix[i]),b=table.get(ix[i+1]),c=table.get(ix[i+2])
    if(!a||!b||!c)continue
    const finger=face(a,b,c)
    if(finger.y1<-.099)continue
    for(let k=cell(finger.x0);k<=cell(finger.x1);k++)for(const stock of surface[k]){
      if(finger.x0>stock.x1||finger.x1<stock.x0||finger.y0>stock.y1||finger.y1<stock.y0)continue
      const gap=clearance(finger,stock,a.f===5?1:-1)
      gaps[a.f]=Math.min(gaps[a.f],gap)
    }
  }
  return gaps
}

test('Matilde · il pollice e l’indice sentono il battito sui due lati della ceralacca',async t=>{
  activate(draw(0,0n))
  const slot=people.findIndex(v=>v.id==='V092')
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  try{
    await cast.ready
    const env=await envelope()
    cast.fitMatilde(env)
    const stock=env.getObjectByName('Lettera')
    assert.ok(stock instanceof Mesh)
    const actor=cast.people[slot],check=pads(actor)
    const cue=reactionTiming(slot,false)
    const flat=wax(stock,0)
    for(const reduced of [false,true]){
      let poses=0,worst=0,farthest=0,nearest=Infinity,peak=0,bend=0
      const wrist=actor.joints.wristR,elbow=actor.joints.elbowR
      const previous=wrist.q.clone()
      for(let f=0;f<=288;f++){
        const u=f/120
        if(f>150&&f%4)continue
        const s=frame('result',slot,0,cue+u)
        if(reduced)s.time+=.29
        cast.draw({...s,reduced},undefined,camera,rail)
        const token=cast.getObjectByName('letter')
        assert.ok(token instanceof Mesh&&env.parent!.visible)
        const points=check(token)
        const angle=new Vector3(0,-1,0).applyQuaternion(wrist.q).angleTo(wrist.p.clone().sub(elbow.p))
        bend=Math.max(bend,angle)
        if(f>0&&f<=150)worst=Math.max(worst,previous.angleTo(wrist.q))
        previous.copy(wrist.q)
        poses++
        if(u<.74){
          assert.ok(points.every(x=>x.gap>.005))
          continue
        }
        // The visual pulse expands the actual GLB in the vertex shader.
        const age=(s.time+.17)%.85
        const pulse=ramp(age,0,.078)*(1-ramp(age,.115,.31))*(reduced?.32:1)
        const gaps=contacts(points,actor,pulse?wax(stock,pulse):flat)
        assert.ok(Math.min(...gaps)>0,`intersezione a ${u} s, ${gaps}`)
        assert.ok(Math.min(...gaps.slice(0,4))>.005)
        if(u<1.24)continue
        peak=Math.max(peak,pulse)
        for(const digit of [4,5]){
          const side=digit===5?1:-1
          assert.ok(points.some(x=>x.f===digit&&x.r<.009&&x.z*side>0&&x.z*side<.008))
          nearest=Math.min(nearest,gaps[digit])
          farthest=Math.max(farthest,gaps[digit])
        }
      }
      t.diagnostic(JSON.stringify({reduced,poses,nearest,farthest,peak,worst,bend}))
      assert.ok(peak>(reduced?.3:.96))
      assert.ok(farthest<.0004)
      assert.ok(bend<1.13&&worst<.13)
      // No hold on replay or after a direct seek into the fatal branch.
      for(const dead of [true,false]){
        const s=frame(dead?'result':'play',slot,dead?1<<slot:0,1.66)
        cast.draw({...s,reduced},undefined,camera,rail)
        assert.ok((actor.body.material as ShaderMaterial).uniforms.letterGrip.value<=3)
      }
    }
  }finally{cast.release();activate(draw(0,0n))}
})
