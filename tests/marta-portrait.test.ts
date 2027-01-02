import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Marta · denti, passaggio al colletto, indicazione della sposa e scivolamento sotto la porta',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  await cast.ready
  const ids=draw(0,0n)
  ids[0]='V002'
  activate(ids)
  const deck=-3.584*rail.vertical,a=cast.people[0]
  const at=(u:number,dead:boolean,reduced:boolean)=>{
    const state=frame('result',0,dead?1:0,reactionTiming(0,dead)+u)
    state.reduced=reduced
    cast.draw(state,undefined,camera,rail)
    const page=cast.getObjectByName('portrait')
    const door=cast.getObjectByName('Porta della guardiola')
    const press=cast.getObjectByName('Controsoffitto mobile')
    assert.ok(page instanceof Mesh&&door instanceof Mesh&&press instanceof Mesh)
    return {page,door,press}
  }
  let under=0,poses=0
  try{
    for(const quiet of [true,false]){
      const mouth=at(-.12,true,quiet)
      const lip=a.joints.head.bone.localToWorld(new Vector3(-.003,.036,.085))
      const nick=mouth.page.worldToLocal(lip)
      assert.ok(Math.abs(nick.y-.064)<.002&&Math.abs(nick.x)<.001)
      const high=at(-.46,true,quiet).press.position.y
      const start=at(.01,true,quiet).door.position.x
      const last=at(1.44,true,quiet)
      const landing=last.page.position.clone()
      assert.ok(high-last.press.position.y>1)
      const from=at(.313,false,quiet).page.position.x
      const to=at(.558,false,quiet).page.position.x
      assert.ok(from-to>.045)
      const held=at(1.21,false,quiet)
      assert.ok(start-held.door.position.x>1.7)
      const finger=a.joints.wristR.bone.localToWorld(new Vector3(.047,-.143,.029))
      const point=held.page.worldToLocal(finger)
      assert.ok(point.x<-.018&&point.x>-.056&&Math.abs(point.y)<.022&&point.z>0&&point.z<.055)
      const corner=new Vector3()
      for(let f=0;f<=188;f++){
        const {page,door}=at(f/120,true,quiet)
        const box=page.geometry.boundingBox!
        let crossed=false
        for(let i=0;i<8;i++){
          corner.set(i&1?box.min.x:box.max.x,i&2?box.min.y:box.max.y,i&4?box.min.z:box.max.z)
          corner.multiply(page.scale).applyQuaternion(page.quaternion).add(page.position)
          assert.ok(corner.y>=-3.57*rail.vertical-.000001)
          if(Math.abs(corner.z-door.position.z)<.06){
            assert.ok(corner.y<deck+.075)
            crossed=true
          }
        }
        if(crossed)under++
        poses++
      }
      const rest=at(1.69,true,quiet)
      assert.ok(rest.page.position.distanceTo(landing)<.000001)
      assert.ok(landing.z>rest.door.position.z+.31)
      // The visible wet apron in the first ward covers the walkway.
      // Check the underside of the actual curled print on a moving deck.
      for(const compression of [.948,.972,.996,1]){
        rail.advance(1/60,5.86,compression,compression)
        const {page}=at(1.69,true,quiet)
        const v=page.geometry.getAttribute('position')
        let low=Infinity
        for(let i=0;i<v.count;i++){
          corner.fromBufferAttribute(v,i).multiply(page.scale).applyQuaternion(page.quaternion).add(page.position)
          low=Math.min(low,corner.y)
        }
        assert.ok(Math.abs(low+3.57*rail.vertical)<.000001)
        assert.equal(page.position.z,landing.z)
      }
    }
    assert.ok(under>=12)
    t.diagnostic(JSON.stringify({poses,under}))
  }finally{cast.release();activate(draw(0,0n))}
})
