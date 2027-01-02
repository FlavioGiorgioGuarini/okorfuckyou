import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame} from '../tools/face-scan'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {witnessLens} from '../src/art/witnessLens'
import {activate,draw} from '../src/campaign'
import {reactionTiming} from '../src/reactions'

test('Elia · pagina girata in campo, sottolineatura al verdetto e goccia a piombo',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  const pick=(id:string)=>{
    const ids=Array.from({length:8},(_,i)=>draw(0,BigInt(i))).find(ids=>ids.includes(id))!
    activate(ids)
    return ids.indexOf(id)
  }
  try{
    const stage=pick('V043')
    const pose=(dead:boolean,time:number,reduced=false,slot=stage)=>{
      const s=frame('result',slot,dead?1<<slot:0,reactionTiming(slot,dead)+time)
      s.reduced=reduced
      cast.draw(s,undefined,camera,rail)
      const book=cast.getObjectByName('register')
      assert.ok(book instanceof Mesh)
      book.updateWorldMatrix(true,true)
      return {book,s}
    }
    const {book}=pose(false,0)
    const paper=book.getObjectByName('Foglio censurato')
    const line=book.getObjectByName('Sottolineatura')
    const drop=book.getObjectByName('Goccia sul taglio')
    const stream=book.getObjectByName('Filo sul taglio')
    assert.ok(paper instanceof Mesh&&line instanceof Mesh&&stream instanceof Mesh&&drop instanceof Mesh)
    const cover=book.geometry,points=paper.geometry.attributes.position
    let frames=0,drips=0,turnHeight=0
    for(let i=62;i<=168;i++){
      const {s}=pose(false,i/120)
      assert.ok(witnessLens(s,camera,cast.people[stage]))
      camera.updateMatrixWorld(true)
      for(const x of [-.123,.123])for(const y of [-.1135,.1135]){
        const p=book.localToWorld(new Vector3(x,y,.007)).project(camera)
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1)
      }
      for(let j=0;j<points.count;j++){
        turnHeight=Math.max(turnHeight,points.getZ(j))
        assert.ok(points.getZ(j)>.0069)
        if(i>113)assert.ok(points.getX(j)<.001,'Il foglio copre ancora il nome')
      }
      assert.ok(!line.visible&&!drop.visible)
      frames++
    }
    assert.ok(turnHeight>.104)
    for(const reduced of [false,true]){
      let drawn=0
      const fall:Vector3[]=[]
      for(let i=0;i<75;i++){
        pose(true,i/120,reduced)
        if(i<8)assert.ok(!line.visible)
        if(line.visible){
          const count:number=line.geometry.drawRange.count
          assert.ok(count>=drawn)
          drawn=count
        }
        if(!drop.visible)continue
        const top:Vector3=drop.localToWorld(new Vector3(0,1,0))
        const tip:Vector3=drop.localToWorld(new Vector3(0,-1,0))
        const centre:Vector3=drop.getWorldPosition(new Vector3())
        if(stream.visible){
          const root=book.localToWorld(new Vector3(.009,-.113,.00645))
          assert.ok(root.distanceTo(stream.localToWorld(new Vector3(0,.5,0)))<1e-6)
          if(i<37)assert.ok(centre.distanceTo(stream.localToWorld(new Vector3(0,-.5,0)))<1e-6)
        }
        if(i>=37)fall.push(centre)
        assert.ok(tip.y<top.y&&tip.y>-3.584)
        assert.ok(Math.hypot(top.x-tip.x,top.z-tip.z)<1e-6)
        drips++
      }
      assert.equal(drawn,line.geometry.index!.count)
      assert.ok(fall.length>15)
      for(let i=2;i<fall.length;i++){
        const acceleration=fall[i].clone().add(fall[i-2]).addScaledVector(fall[i-1],-2).multiplyScalar(120**2)
        assert.ok(acceleration.distanceTo(new Vector3(0,-9.81,0))<1e-5)
      }
    }
    assert.ok(drips>50)
    pose(false,0)
    assert.ok(!drop.visible&&!line.visible)
    const other=pose(true,.23,false,pick('V087'))
    assert.notEqual(other.book.geometry,cover)
    assert.equal(paper.parent!.visible,false)
    t.diagnostic(JSON.stringify({frames,drips,turnHeight}))
  }finally{cast.release();activate(draw(0,0n))}
})
