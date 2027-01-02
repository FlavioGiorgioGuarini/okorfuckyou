import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,ShaderMaterial,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,catalogue,draw,people} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {fitFeatures} from '../src/art/castFeatures'
import {RailTravel} from '../src/art/placePlan'
import {frame} from '../tools/face-scan'

test('Fisionomie · profili distinti, limiti anatomici e azzeramento per i ritratti diretti',()=>{
  const faces=new Set<string>(),out=new Vector4()
  for(const entry of catalogue){
    const preset=fitFeatures(out,entry.id)
    assert.equal(preset,out)
    if(['V001','V092','V100'].includes(entry.id)){
      assert.deepEqual(out.toArray(),[0,0,0,0])
      continue
    }
    const {x:opening,y:tilt,z:brow,w:cheek}=out
    assert.ok(opening>=.86&&opening<=1.2)
    assert.ok(Math.abs(tilt)<1&&Math.abs(cheek)<1)
    assert.ok(brow>=.2&&brow<1)
    faces.add(out.toArray().map(n=>n.toFixed(2)).join('/'))
  }
  assert.equal(faces.size,97)
  assert.deepEqual(fitFeatures(out).toArray(),[0,0,0,0])
})

test('Fisionomie · otto formazioni sullo stesso materiale, senza ricompilare o ereditare tratti',async()=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera()
  await cast.ready
  const before=cast.people.map(p=>{
    const m=p.body.material as ShaderMaterial
    return {m,version:m.version,profile:m.uniforms.features.value}
  })
  const seen=new Set<string>()
  try{
    for(let i=0n;i<8n;i++){
      activate(draw(220,i))
      cast.draw(frame('play',1,0,1.48),undefined,cam,rail)
      for(const {slot,id} of people){
        const {m,version,profile}=before[slot]
        assert.equal(cast.people[slot].body.material,m)
        assert.equal(m.version,version)
        assert.equal(m.uniforms.features.value,profile)
        assert.ok(profile.equals(fitFeatures(new Vector4(),id)),id)
        seen.add(id)
      }
    }
    assert.equal(seen.size,100)
  }finally{cast.release();activate(draw(0,0n))}
})
