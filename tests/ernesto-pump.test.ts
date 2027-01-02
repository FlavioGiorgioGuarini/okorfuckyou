import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'
import {ErnestoPump} from '../src/art/ernestoPump'
import {witnessLens,witnessWindow} from '../src/art/witnessLens'

test('Ernesto · impugnatura della latta, tre fogli sulla condotta e ritorno dal filtro',async t=>{
  const ids=draw(0,0n)
  ids[1]='V012'
  activate(ids)
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),camera=new PerspectiveCamera(65,1.77,.055,41)
  try{
    await cast.ready
    const actor=cast.people[1],v=new Vector3()
    const rig=cast.getObjectByName('Ernesto · presa e filtro')
    assert.ok(rig instanceof ErnestoPump)
    const stats:Record<string,[number,number]>={}
    const check=(key:string,d:number,u:number)=>{
      if(!stats[key]||d<stats[key][0])stats[key]=[d,u]
    }
    let poses=0
    for(const reduced of [false,true])for(const dead of [true,false]){
      for(let n=-66;n<=173;n+=reduced?2:1){
        const u=n/120
        rail.vertical=.983+.017*Math.cos(n*.11)
        const s={...frame('result',1,dead?2:0,reactionTiming(1,dead)+u),reduced}
        cast.draw(s,undefined,camera,rail)
        const recipes=cast.getObjectByName('recipes')
        assert.ok(rig.visible&&recipes instanceof Mesh&&!recipes.visible)
        actor.frame.updateMatrixWorld(true)
        const grip:Vector3=rig.tin.position,step:number=rig.step.position.y
        for(const mesh of [actor.body,...actor.outfit]){
          for(let i=0;i<mesh.geometry.attributes.position.count;i++){
            mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).sub(rig.position)
            check('pavimento',v.y-step,u)
            check('tubo',Math.hypot(v.y-2.392,v.z-1.062)-.121,u)
            check('griglia',Math.max(Math.abs(v.y-2.503)-.01,Math.abs(v.z-1.062)-.184),u)
            check('presa',1.415-Math.hypot(v.x,v.z),u)
            v.sub(grip)
            if(Math.abs(v.z)>.4||Math.abs(v.x)>.38)continue
            const x=Math.abs(v.x)
            check('manico',Math.max(Math.hypot(v.z,v.y)-.020,x-.159),u)
            check('aste',Math.max(Math.abs(v.z)-.0185,Math.abs(x-.15)-.007,Math.abs(v.y+.101)-.0995),u)
            check('latta',Math.max(Math.abs(v.z)-.226,x-.196,Math.abs(v.y+.3405)-.1465),u)
          }
        }
        check('appoggio',Math.max(grip.y-3,.878-grip.z-.226),u)
        for(const card of rig.cards){
          if(!card.visible)continue
          const a=card.geometry.attributes.position
          for(let i=0;i<a.count;i++){
            v.fromBufferAttribute(a,i)
            check('carta',Math.max(Math.abs(v.y-2.503)-.01,Math.abs(v.z-1.062)-.184),u)
            check('feritoia',Math.max(Math.abs(v.x-.618)-.435,Math.abs(v.z-1.547)-.168,v.y-2.463),u)
          }
        }
        if(!dead){
          assert.ok(!rig.receipt.visible&&rig.cards.every(c=>c.visible))
          if(u>.49)assert.ok(Math.abs(grip.y-3)<.00001)
          if(u>.60&&u<1.07){
            const card:Mesh["geometry"]["attributes"][string]=rig.cards[2].geometry.attributes.position
            actor.body.getVertexPosition(11262,v).applyMatrix4(actor.body.matrixWorld).sub(rig.position)
            assert.ok(v.x>card.getX(16)&&v.x<card.getX(0))
            assert.ok(v.z>card.getZ(card.count-1)&&v.z<card.getZ(0))
            const gap:number=v.y-card.getY(card.count-1)
            check('contatto',gap,u)
            assert.ok(gap<.0002)
          }
          if(u>1.075){
            for(let i=1;i<3;i++)assert.ok(rig.cards[i].geometry.attributes.position.getX(0)<
              rig.cards[i-1].geometry.attributes.position.getX(16))
          }
        }else{
          if(u>.32){
            assert.ok(rig.cards.every(c=>!c.visible))
            actor.joints.head.bone.localToWorld(v.set(0,.153,.038))
            check('immersione',rig.surface.position.y-.13-(v.y-rig.position.y),u)
          }
          if(u>.55)assert.ok(rig.receipt.visible)
          if(u<=.503)assert.ok(!rig.receipt.visible)
          if(rig.receipt.visible){
            const a=rig.receipt.geometry.attributes.position
            for(let i=0;i<a.count;i++){
              v.fromBufferAttribute(a,i)
              if(v.y<2.463)check('uscita',.023-Math.abs(v.z-1.547),u)
            }
          }
        }
        if(witnessWindow(s))for(const ratio of [4/3,16/9,844/390]){
          camera.aspect=ratio
          assert.ok(witnessLens(s,camera,actor))
          camera.updateMatrixWorld(true)
          const page=dead&&u>.725
          if(dead&&u>.226&&!page)continue
          if(page)v.copy(rig.emitted)
          else actor.joints.head.bone.localToWorld(v.set(0,.12,.064))
          v.project(camera)
          check(page?'primo piano':'volto',1-Math.max(Math.abs(v.x),Math.abs(v.y)),u)
        }
        poses++
      }
    }
    t.diagnostic(JSON.stringify({poses,stats}))
    for(const [key,[d,u]] of Object.entries(stats))assert.ok(d>=-1e-6,key+' '+u+' '+d)
    assert.ok(stats.manico[0]<.006)
    cast.draw(frame('play',1,0,1.4),undefined,camera,rail)
    assert.equal(rig.surface.material.uniforms.flood.value,0)
    assert.equal(rig.mist.count,0)
    assert.ok(!rig.receipt.visible)
  }finally{cast.dispose()}
})
