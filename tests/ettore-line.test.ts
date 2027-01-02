import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BufferGeometry,Mesh,PerspectiveCamera,Ray,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {EttoreLine,handsetRelease} from '../src/art/ettoreLine'
import {witnessLens} from '../src/art/witnessLens'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

// Probe the actual bakelite shell from outside, not an axis-aligned box.
// The cable must enter the cap and stay fixed relative to it during the throw.
function checkSocket(g:BufferGeometry,socket:Vector3){
  const pos=g.attributes.position,index=g.index!
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
  const ray=new Ray(new Vector3(socket.x,socket.y,-.3),new Vector3(0,0,1))
  let surface=Infinity
  for(let i=0;i<index.count;i+=3){
    a.fromBufferAttribute(pos,index.getX(i))
    b.fromBufferAttribute(pos,index.getX(i+1))
    c.fromBufferAttribute(pos,index.getX(i+2))
    if(ray.intersectTriangle(a,b,c,false,hit))surface=Math.min(surface,hit.z)
  }
  const depth=socket.z-surface
  assert.ok(depth>=-1e-6&&depth<.013,'innesto del cavo in mm '+depth*1000)
}

test('Ettore · presa, tensione cervicale, rilascio, caduta e sgancio del cavo',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera(65,16/9,.055,41)
  await cast.ready
  const slots=draw(0,0n)
  slots[0]='V007'
  activate(slots)
  const actor=cast.people[0],v=new Vector3()
  let poses=0,onScreen=0,collarOnScreen=0,minBottom=Infinity,minLead=Infinity
  try{
    const cable=cast.getObjectByName('Ettore · cavo del centralino')
    assert.ok(cable instanceof EttoreLine)
    const line=cable
    const {position,normal}=line.geometry.attributes
    // Mean of each end ring of the final rendered tube, independent of its twist.
    const centre=(start:number)=>{
      const p=new Vector3()
      for(let i=0;i<7;i++)p.add(v.fromBufferAttribute(position,start+i))
      return p.multiplyScalar(1/7)
    }
    for(const reduced of [false,true])for(const dead of [true,false]){
      rail.width=rail.vertical=1-.052*(reduced?.18:1)
      // Raised side apron in corridor.ts, 14 mm above the nominal walking plane.
      const deck=-3.57*rail.vertical
      function drawAt(u:number){
        const s=frame('result',0,dead?1:0,reactionTiming(0,dead)+u)
        s.reduced=reduced
        cast.draw(s,undefined,cam,rail)
        const phone=cast.getObjectByName('phone')
        if(!(phone instanceof Mesh))throw Error('cornetta assente')
        assert.ok(phone.visible&&line.visible)
        assert.equal(phone.geometry,line.phone)
        phone.updateWorldMatrix(true,false)
        actor.frame.updateWorldMatrix(true,false)
        return {phone,s}
      }
      const snap=drawAt(.92).phone
      const at=snap.position.clone(),q=snap.quaternion.clone(),lead=position.array.slice()
      const origin=snap.worldToLocal(centre(0))
      checkSocket(line.phone,origin)
      const release=drawAt(handsetRelease-1e-6).phone.position.clone()
      assert.ok(drawAt(handsetRelease+1e-6).phone.position.distanceTo(release)<.0001)
      let floor=0,edge=Infinity
      for(let i=-31;i<=140;i++){
        const u=i*.01
        const {phone,s}=drawAt(u)
        const socket=centre(0)
        v.copy(origin).applyMatrix4(phone.matrixWorld)
        assert.ok(socket.distanceTo(v)<1e-6,'cavo separato dalla cornetta a '+u)
        const wrist=actor.joints.wristR,neck=actor.joints.cervical
        v.set(.034,-.082,.002).applyQuaternion(wrist.q).add(wrist.p).applyMatrix4(actor.frame.matrixWorld)
        if(u<handsetRelease)assert.ok(phone.position.distanceTo(v)<1e-6)
        if(u>.96)assert.ok(phone.position.distanceTo(v)>.08)
        const tail=centre(position.count-7)
        if(dead||u<-.04){
          const p=actor.frame.worldToLocal(tail).sub(neck.p).applyQuaternion(neck.q.clone().invert())
          assert.ok(Math.abs(p.y-.066)<1e-6,'cavo fuori dal colletto a '+u)
          const r=Math.hypot(p.x,p.z-.003)
          if(u<-.26)assert.ok(r>.072&&r<.079)
          if(dead&&u>.03)assert.ok(r>.055&&r<.062,'cavo allentato a '+u)
        }else if(u>1.27)assert.ok(Math.abs(tail.y-deck-.014)<1e-6,'estremità ancora sospesa')
        const pos=phone.geometry.attributes.position
        let bottom=Infinity
        for(let j=0;j<pos.count;j++){
          v.fromBufferAttribute(pos,j).applyMatrix4(phone.matrixWorld)
          bottom=Math.min(bottom,v.y-deck)
          if(v.y-deck<.0004)edge=Math.min(edge,v.x+3.34*rail.width,-2.15*rail.width-v.x)
        }
        let low=Infinity
        for(let j=0;j<position.count;j++){
          v.fromBufferAttribute(position,j)
          low=Math.min(low,v.y-deck)
          assert.ok(Number.isFinite(v.lengthSq())&&Math.abs(v.fromBufferAttribute(normal,j).lengthSq()-1)<1e-5)
        }
        minBottom=Math.min(minBottom,bottom)
        minLead=Math.min(minLead,low)
        assert.ok(bottom>=-1e-6&&low>=-1e-6,'sotto il pavimento a '+u+' cornetta '+bottom+' cavo '+low)
        if(bottom<.0004)floor++
        if(i===92){
          assert.ok(at.distanceTo(phone.position)<1e-6&&q.angleTo(phone.quaternion)<1e-6)
          assert.deepEqual(position.array,lead)
        }
        if(witnessLens(s,cam,actor)){
          cam.updateMatrixWorld(true)
          if(dead&&u>=-.25&&u<.19){
            v.set(0,.044,.065).applyQuaternion(neck.q).add(neck.p).applyMatrix4(actor.frame.matrixWorld).project(cam)
            assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,'colletto fuori campo a '+u+' '+v.toArray())
            collarOnScreen++
          }
          if(!dead&&u>=.88){
            v.copy(phone.position).project(cam)
            assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1)
            onScreen++
          }
        }
        poses++
      }
      assert.ok(edge>=0,'appoggio fuori dalla pedana di '+(-edge*1000)+' mm')
      assert.ok(floor>20,'cornetta ancora sospesa')
    }
    assert.ok(onScreen>0&&collarOnScreen>0)
    slots[0]='V004'
    activate(slots)
    cast.draw(frame('play',0,0,1.35),undefined,cam,rail)
    assert.equal(line.visible,false)
    assert.equal(actor.focusItem,undefined)
    t.diagnostic(JSON.stringify({poses,onScreen,collarOnScreen,minBottom,minLead}))
  }finally{cast.release();activate(draw(0,0n))}
})
