import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {Vector3,type BufferGeometry} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Cast} from '../src/art/cast'
import {costume} from '../src/art/castMotion'
import {role} from '../src/art/castIdentity'
import {wardPose} from '../src/art/castBay'
import {people} from '../src/story'
import {frame} from '../tools/face-scan'

async function fromDisk(){
  const raw=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene)
  await cast.ready
  return cast
}

test('Cast v9 · canali finiti anche senza il materiale del gioco',async()=>{
  const raw=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene,parser}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const readers=await parser.getDependencies('accessor')
  for(const [index,accessor] of readers.entries()){
    if(!accessor.array.every(Number.isFinite))assert.fail('Accessore '+index)
    const {min,max}=parser.json.accessors[index]
    for(const bounds of [min,max])if(bounds)assert.ok(bounds.every(Number.isFinite))
  }
  const main=scene.getObjectByName('Ward')
  assert.ok(main&&'geometry' in main)
  const attrs=(main.geometry as BufferGeometry).attributes
  assert.ok(attrs._cloth&&attrs.color&&attrs._cloth.count===attrs.color.count)
  assert.ok(attrs.color.array.every(c=>c>=0&&c<=1))
})

test('Condotta · normali delle due lenti continue, ciocche trattenute sotto il bordo della fascia',async()=>{
  const cast=await fromDisk()
  try{
    const g=cast.people[1].outfit[0].geometry
    const {_cloth,position,normal}=g.attributes
    let seams=0,under=0
    const p=new Vector3(),n=new Vector3()
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      if(_cloth.getX(i)===13){
        n.fromBufferAttribute(normal,i)
        assert.ok(Math.abs(n.length()-1)<1e-5)
        if(Math.abs(Math.abs(p.x)-.044)<1e-6&&p.z>.1179){
          assert.ok(Math.abs(n.x)<1e-5&&n.z>.999)
          seams++
        }
      }
      if(_cloth.getX(i)===5){
        const a=Math.atan2(p.x/.089,(p.z-.004)/.107)
        const h=1.703+.026*Math.cos(a)+.0024*Math.sin(a*3)-.001*Math.sin(a*4)
        if(Math.abs(p.y-h)<.021){
          // Allow for the innermost edge of the polygonal belt.
          assert.ok(Math.hypot(p.x/.089,(p.z-.004)/.107)<Math.cos(Math.PI/26))
          under++
        }
      }
    }
    assert.equal(seams,4)
    assert.ok(under>40)
  }finally{cast.release()}
})

// Compare the actual silhouette of the clothes in bind space. Exclude
// body scale, identity, texture, colour, lighting, name and gait.
function section(g:BufferGeometry,back:boolean){
  const pos=g.attributes.position
  const edge=Array.from({length:44},()=>[100,-100])
  const p=new Vector3()
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i)
    if(back&&p.z>=0)continue
    const j=Math.floor((p.y-.56)*32)
    if(!edge[j])continue
    const k=Math.round((back?p.x:p.z)*64)
    edge[j][0]=Math.min(k,edge[j][0])
    edge[j][1]=Math.max(k,edge[j][1])
  }
  return edge.flat().join(',')
}

test('quattordici sagome di profilo e di spalle, in coordinate del rig e senza colore',async t=>{
  const cast=await fromDisk(),side=new Set<string>(),back=new Set<string>()
  let vertices=0,triangles=0,bytes=0
  try{
    for(const [id,p] of cast.people.entries()){
      const layer=p.outfit[0],g=layer.geometry
      assert.equal(layer.skeleton,p.body.skeleton)
      assert.equal(layer.material,p.body.material)
      assert.equal(layer.name,'Abito_'+role[costume(id)][0])
      assert.ok(g.index&&g.index.count%3===0)
      for(const attr of Object.values(g.attributes)){
        assert.equal(attr.count,g.attributes.position.count)
        assert.ok(attr.array.every(Number.isFinite))
        bytes+=attr.array.byteLength
      }
      bytes+=g.index.array.byteLength
      vertices+=g.attributes.position.count
      triangles+=g.index.count/3
      for(let j=0;j<g.attributes.skinWeight.count;j++){
        const w=g.attributes.skinWeight
        assert.ok(Math.abs(w.getX(j)+w.getY(j)-1)<1e-6)
        assert.ok(g.attributes.skinIndex.getX(j)<layer.skeleton.bones.length)
        assert.ok(g.attributes.skinIndex.getY(j)<layer.skeleton.bones.length)
      }
      assert.ok(g.index.array.every(k=>k>=0&&k<g.attributes.position.count))
      if(id===9||id===14){
        const thigh=[p.joints.thighL.bone,p.joints.thighR.bone]
        for(const limb of thigh){
          const joint=layer.skeleton.bones.indexOf(limb)
          const weights=g.attributes.skinWeight
          const sewn=Array.from({length:weights.count},(_,j)=>j)
            .filter(j=>g.attributes.skinIndex.getY(j)===joint&&weights.getY(j)>.25)
          assert.ok(sewn.length>20,'Orlo senza appoggio sulla coscia '+limb.name)
          assert.ok(sewn.every(j=>g.attributes.position.getY(j)<.943))
        }
      }
      if(id<15){
        assert.equal(people[id].name,role[costume(id)][0])
        side.add(section(g,false))
        back.add(section(g,true))
      }
    }
    assert.equal(side.size,15)
    assert.equal(back.size,15)
    t.diagnostic(JSON.stringify({vertices,triangles,bytes}))
  }finally{cast.release()}
})

test('in reparto gli accessori articolati seguono gli adulti e restano fuori dalle corsie',async t=>{
  const cast=await fromDisk(),v=new Vector3()
  let gap=Infinity,sampled=0
  try{
    for(const [id,p] of cast.people.slice(0,15).entries()){
      for(const outcome of ['play','live','dead'])for(const age of [.41,1.036,1.684,2.1,2.517,2.91]){
        const s=frame(outcome==='play'?'play':'result',id,outcome==='dead'?1<<id:0,age)
        p.pose(wardPose(s,-3.584))
        p.frame.updateMatrixWorld(true)
        for(const mesh of p.outfit){
          for(let k=0;k<mesh.geometry.attributes.position.count;k++){
            mesh.getVertexPosition(k,v).applyMatrix4(p.frame.matrixWorld)
            if(!Number.isFinite(v.x+v.y+v.z))assert.fail(role[id][0])
            gap=Math.min(gap,3.76-Math.abs(v.x))
            sampled++
          }
        }
      }
    }
    t.diagnostic(JSON.stringify({sampled,gap}))
    assert.ok(gap>.15)
  }finally{cast.release()}
})
