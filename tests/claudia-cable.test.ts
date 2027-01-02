import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {InstancedMesh,Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'
import {ClaudiaCable} from '../src/art/claudiaCable'
import {witnessLens,witnessWindow} from '../src/art/witnessLens'

test('Claudia · il cavo si apre prima della discesa, il palmo libera la staffa e la mensola riceve i piedi',async t=>{
  const ids=draw(0,0n)
  ids[1]='V011'
  activate(ids)
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,1.77,.055,41)
  try{
    await cast.ready
    const actor=cast.people[1],v=new Vector3()
    const bed=cast.getObjectByName('Claudia · cavo del trituratore')
    assert.ok(bed instanceof ClaudiaCable)
    const flakes=bed.getObjectByName('Foglia battuta')
    assert.ok(flakes instanceof InstancedMesh)
    const foil=cast.getObjectByName('foil') as Mesh|undefined
    const stats:Record<string,[number,number]>={}
    const check=(key:string,d:number,u:number)=>{
      if(!stats[key]||d<stats[key][0])stats[key]=[d,u]
    }
    const a=bed.blade.geometry.attributes.position
    let r=0
    for(let i=0;i<a.count;i++)r=Math.max(r,Math.hypot(a.getY(i),a.getZ(i)))
    assert.ok(r>.332&&r<.33301)
    let poses=0
    for(const reduced of [false,true])for(const dead of [true,false]){
      for(let n=-92;n<=147;n+=reduced?2:1){
        const u=n/120
        rail.vertical=.983+.017*Math.cos(n*.11)
        const s={...frame('result',1,dead?2:0,reactionTiming(1,dead)+u),reduced}
        cast.draw(s,undefined,camera,rail)
        assert.ok(bed.visible&&!foil?.visible)
        actor.frame.updateMatrixWorld(true)
        const grip:Vector3=bed.yoke.position,q:Vector3=bed.shelf.position
        const m=bed.blade.position,b=bed.back.position
        let toe=Infinity
        for(const mesh of [actor.body,...actor.outfit]){
          for(let i=0;i<mesh.geometry.attributes.position.count;i++){
            mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).sub(bed.position)
            check('pavimento',v.y,u)
            if(Math.abs(v.y-m.y)<.45){
              check('anteriore',Math.hypot(v.y-m.y,v.z-m.z)-r,u)
              check('posteriore',Math.hypot(v.y-b.y,v.z-b.z)-r,u)
            }
            toe=Math.min(toe,Math.max(v.y-q.y,Math.abs(v.x-q.x)-.875,Math.abs(v.z-q.z-.194)-.822))
            v.sub(grip)
            if(Math.abs(v.z)>.19||Math.abs(v.x)>.096)continue
            const z=Math.abs(v.z)
            if(Math.abs(v.y)<.083){
              check('presa',Math.max(Math.hypot(v.x,v.y)-.0199,z-.169),u)
              check('rondelle',Math.max(Math.hypot(v.x,v.y)-.039,Math.abs(z-.151)-.0125),u)
            }
            if(v.y>.28||v.y<-.028)continue
            check('staffa',Math.max(Math.hypot(v.x,z-.151)-.017,Math.abs(v.y-.115)-.115),u)
          }
        }
        check('mensola',toe,u)
        if(!dead&&u>.193)assert.ok(toe<.0001)
        if(dead&&u>.764){
          assert.equal(flakes.count,39)
          assert.ok(Math.abs(grip.y-.039-2.468)<.0005)
        }
        if(!dead)assert.equal(flakes.count,12)
        if(witnessWindow(s))for(const ratio of [4/3,16/9,844/390]){
          camera.aspect=ratio
          assert.ok(witnessLens(s,camera,actor))
          camera.updateMatrixWorld(true)
          actor.joints.head.bone.localToWorld(v.set(0,.135,.077)).project(camera)
          check('sguardo',1-Math.max(Math.abs(v.x),Math.abs(v.y)),u)
          if(!dead){
            v.copy(actor.focusItem!).project(camera)
            check('foglia',1-Math.max(Math.abs(v.x),Math.abs(v.y)),u)
          }
        }
        poses++
      }
    }
    t.diagnostic(JSON.stringify({poses,stats}))
    for(const [key,[d,u]] of Object.entries(stats))assert.ok(d>=-1e-6,key+' '+u+' '+d)
    assert.ok(stats.anteriore[0]<.05&&stats.posteriore[0]<.05)
    assert.ok(stats.presa[0]<.006)
    // Seek back across a death. Metal, cable, shelf and foil must reset.
    cast.draw(frame('play',1,0,1.4),undefined,camera,rail)
    const c=bed.blade.geometry.attributes.color
    for(let i=0;i<c.count;i++)assert.equal(c.getX(i),c.getY(i))
    assert.equal(flakes.count,12)
    assert.ok(bed.shelf.position.x<-1.7)
  }finally{cast.dispose()}
})
