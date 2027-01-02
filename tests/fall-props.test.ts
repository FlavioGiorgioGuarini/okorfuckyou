import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,catalogue,draw,wardOf} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {wardPose} from '../src/art/castBay'
import {part} from '../src/art/castScore'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Distacco dal rig, salto al fotogramma, appoggio e rotolamento della maschera di Siro',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera()
  await cast.ready
  const deck=-3.584*rail.vertical
  let contacts=0
  try{
    for(const id of ['V002','V008','V018','V085']){
      const ids=draw(0,0n)
      const room=wardOf(catalogue.findIndex(v=>v.id===id))
      const slot=ids.findIndex(key=>wardOf(Number(key.slice(1))-1)===room)
      ids[slot]=id
      activate(ids)
      const actor=cast.people[slot],token=part(id)[3]
      const capture=(u:number,lost=true)=>{
        const s=frame('result',slot,lost?1<<slot:0,reactionTiming(slot,lost)+u)
        cast.draw(s,undefined,camera,rail)
        const item=cast.getObjectByName(token)
        assert.ok(item instanceof Mesh)
        const at=item.position.clone(),q=item.quaternion.clone()
        const rig=[...actor.joints.head.q.toArray(),...actor.joints.wristR.p.toArray(),...actor.joints.wristL.p.toArray()]
        actor.pose(wardPose(s,deck))
        assert.deepEqual(rig,[...actor.joints.head.q.toArray(),...actor.joints.wristR.p.toArray(),...actor.joints.wristL.p.toArray()])
        const pos=item.geometry.attributes.position
        const v=new Vector3()
        let bottom=Infinity
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).multiply(item.scale).applyQuaternion(q)
          bottom=Math.min(bottom,v.y+at.y-(id==='V002'?-3.57*rail.vertical:deck))
        }
        assert.ok(bottom>-.000001,id+' '+u+' '+bottom)
        return {at,q,bottom}
      }
      const seek=capture(.94)
      capture(.1,false)
      let prev:Quaternion|undefined
      for(let f=0;f<=94;f++){
        const snap=capture(f*.01)
        if(f===94){
          assert.ok(seek.at.distanceTo(snap.at)<.000001,id)
          assert.ok(seek.q.angleTo(snap.q)<.000001,id)
        }
        if(prev&&f>21)assert.ok(prev.angleTo(snap.q)<.16,id+' '+f)
        prev=snap.q
      }
      const rest=capture(1.71)
      assert.ok(Math.abs(rest.bottom)<.00001,id+' '+rest.bottom)
      const still=capture(1.89)
      assert.ok(still.at.distanceTo(rest.at)<.000001)
      assert.ok(still.q.angleTo(rest.q)<.000001)
      contacts++
      if(id==='V085'){
        const release=capture(.04),impact=capture(.76),rebound=capture(.84)
        assert.ok(impact.at.z>release.at.z+.45)
        assert.ok(rest.at.z>impact.at.z+.15)
        assert.ok(rebound.bottom>impact.bottom+.01)
        assert.ok(impact.q.angleTo(rest.q)>1)
        const saved=capture(1.7,false)
        assert.ok(saved.at.y>deck+.75)
      }
    }
    t.diagnostic(JSON.stringify({contacts}))
  }finally{cast.release();activate(draw(0,0n))}
})
