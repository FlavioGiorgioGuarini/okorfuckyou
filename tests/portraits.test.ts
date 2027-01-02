import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Mesh,type Object3D} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {activate,draw} from '../src/campaign'
import {reactionTiming} from '../src/reactions'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'

// Keep the actual binary geometry, skeleton and morphs. The browser review
// exercises image decoding. Node has no HTMLImageElement.
async function model(name:string){
  const buf=await readFile('public/art/'+name+'.glb')
  if(name.startsWith('v10/')||name.startsWith('v11/')||name.startsWith('v12/')){
    const end=20+buf.readUInt32LE(12)
    const gltf=JSON.parse(buf.toString('utf8',20,end))
    assert.equal(gltf.images.length,3)
    for(const i of gltf.images)assert.ok(Number.isInteger(i.bufferView)&&!i.uri)
    assert.ok(gltf.buffers.every((b:{uri?:string})=>!b.uri))
    delete gltf.images
    delete gltf.textures
    gltf.materials=gltf.materials.map(()=>({}))
    const json=JSON.stringify(gltf)
    assert.ok(Buffer.byteLength(json)<=end-20)
    buf.fill(32,20,end)
    buf.write(json,20)
  }
  return (await new GLTFLoader().parseAsync(Uint8Array.from(buf).buffer,'')).scene
}
function weight(root:Object3D,key:string){
  let value=-1
  root.traverse(o=>{
    if(o instanceof Mesh&&o.morphTargetDictionary?.[key]!==undefined){
      value=o.morphTargetInfluences![o.morphTargetDictionary[key]]
    }
  })
  assert.ok(value>=0&&value<=1,key+' '+value)
  return value
}
test('Lea, Matilde ed Ettore · le deformazioni dei GLB reagiscono al colpo e si azzerano al cambio di cast',async t=>{
  const [base,lea,matilde,letter,ettore]=await Promise.all(['v9/cast','v10/lea','v11/matilde','v10/lettera','v12/ettore'].map(model))
  const cast=new Cast(base),rail=new RailTravel(),cam=new PerspectiveCamera()
  const first=draw(0,0n)
  try{
    await cast.ready
    activate(first)
    cast.fitMatilde(letter,matilde,lea,ettore)
    for(const [slot,head] of [[0,lea],[7,matilde]] as const){
      const samples=[-.12,.06,.12,.27,.54,.91,1.05].map(dt=>{
        cast.draw(frame('result',slot,1<<slot,reactionTiming(slot,true)+dt),undefined,cam,rail)
        assert.equal(head.parent,cast.people[slot].joints.head.bone)
        assert.equal(head.visible,true)
        weight(head,'Blink')
        return weight(head,'Chin')
      })
      const delta=Math.max(...samples)-Math.min(...samples)
      assert.ok(delta>.12)
      // The face contracts at impact, then releases instead of freezing.
      assert.equal(weight(head,'Panic'),0)
      if(!slot){
        cast.draw(frame('result',slot,1<<slot,reactionTiming(slot,true)+.1),undefined,cam,rail)
        assert.ok(weight(lea,'Panic')>.4)
      }else{
        assert.equal(weight(letter,'Fold'),1)
        assert.equal(weight(matilde,'Slack'),1)
        assert.equal(weight(matilde,'Panic'),0)
        cast.draw(frame('result',slot,1<<slot,reactionTiming(slot,true)+.1),undefined,cam,rail)
        assert.equal(weight(matilde,'Slack'),0)
        assert.ok(weight(matilde,'Panic')>.4)
      }
      t.diagnostic(JSON.stringify({slot,delta}))
    }
    activate(['V007',...first.slice(1)])
    const jaw=new Set<number>()
    for(const dt of [-.1,.04,.16,.28,.7,1.05]){
      cast.draw(frame('result',0,1,reactionTiming(0,true)+dt),undefined,cam,rail)
      assert.equal(ettore.parent,cast.people[0].joints.head.bone)
      assert.ok(ettore.visible&&!lea.visible)
      jaw.add(weight(ettore,'Chin'))
      weight(ettore,'Blink')
    }
    assert.ok(jaw.size>=3)
    assert.equal(weight(ettore,'Slack'),1)
    assert.equal(weight(ettore,'Panic'),0)
    cast.draw(frame('result',0,0,reactionTiming(0,false)+.1),undefined,cam,rail)
    assert.equal(weight(ettore,'Slack'),0)
    const next=first.map(id=>id==='V092'?'V094':id==='V001'?'V002':id)
    activate(next)
    cast.draw(frame('play',7,0,1.05),undefined,cam,rail)
    assert.equal(lea.visible||matilde.visible||ettore.visible,false)
    assert.equal(cast.trauma.visible,false)
    activate(first)
    cast.draw(frame('play',7,0,1.05),undefined,cam,rail)
    assert.equal(matilde.visible,true)
    assert.equal(weight(letter,'Fold'),0)
  }finally{cast.release();activate(first)}
})
