import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Matrix4,Mesh,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activate,draw} from '../src/campaign'
import {Cast} from '../src/art/cast'
import {AdaGlass} from '../src/art/adaGlass'
import {RailTravel} from '../src/art/placePlan'
import {reactionTiming} from '../src/reactions'
import {frame} from '../tools/face-scan'

test('Ada · stanghetta, vetro, guarnizione, chiusura e pulizia nei due ordini dei reparti',async t=>{
  const raw=await readFile('public/art/v9/cast.glb')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const cast=new Cast(scene),rail=new RailTravel(),cam=new PerspectiveCamera()
  await cast.ready
  const v=new Vector3(),m=new Matrix4(),local=new Matrix4()
  let samples=0,wet=0,near=Infinity
  try{
    const panel=cast.getObjectByName('Ada · vetro della caldaia')
    assert.ok(panel instanceof AdaGlass)
    for(const early of [false,true]){
      const slots=draw(0,0n)
      if(early)slots.splice(3,0,...slots.splice(7,1))
      const stage=slots.indexOf('V029')
      activate(slots)
      rail.vertical=early?.89:1
      const {body,frame:root}=cast.people[stage],index=body.geometry.attributes.skinIndex
      const palm=(name:string)=>Array.from({length:index.count},(_,i)=>i)
        .filter(i=>body.skeleton.bones[index.getX(i)].name===name)
      const fingers=palm('wristR'),grasp=palm('wristL')
      assert.equal(grasp.length,635)
      assert.equal(fingers.length,635)
      cast.draw(frame('play',stage,0,1.3),undefined,cam,rail)
      const item=cast.getObjectByName('glasses')
      assert.ok(item instanceof Mesh&&item.visible&&panel.visible)
      const verts=item.geometry.attributes.position
      for(const dead of [true,false])for(const reduced of [false,true]){
        let last=Infinity,touched=0
        for(let i=-13;i<=202;i++){
          const u=i/120
          const s=frame('result',stage,dead?1<<stage:0,reactionTiming(stage,dead)+u)
          s.reduced=reduced
          cast.draw(s,undefined,cam,rail)
          assert.ok(item.visible&&panel.visible)
          samples++
          panel.updateWorldMatrix(true,false)
          item.updateWorldMatrix(true,false)
          local.copy(panel.matrixWorld).invert()
          m.multiplyMatrices(local,item.matrixWorld)
          let bottom=Infinity,front=-Infinity
          for(let k=0;k<verts.count;k++){
            v.fromBufferAttribute(verts,k).applyMatrix4(m)
            bottom=Math.min(bottom,v.y)
            front=Math.max(front,v.z)
          }
          assert.ok(bottom>=1.695&&front<=.84001,`vetro o guarnizione a ${u}`)
          if(u<.063||(!dead&&u>.88)){
            root.updateMatrixWorld(true)
            m.invert()
            let gap=Infinity
            for(const k of grasp){
              body.getVertexPosition(k,v).multiply(root.scale).applyMatrix4(m)
              gap=Math.min(gap,Math.max(Math.abs(v.x-.098)-.0025,Math.abs(v.y)-.003,Math.abs(v.z+.052)-.074))
            }
            assert.ok(gap>=0&&gap<.004,`impugnatura degli occhiali a ${u}`)
          }
          const uniforms:AdaGlass['glass']['material']['uniforms']=panel.glass.material.uniforms
          if(dead){
            if(u>.116)assert.ok(front>.83999)
            if(u>.15&&u<.732)assert.ok(bottom<last)
            last=bottom
            if(u>.83)assert.ok(bottom<1.6951)
            assert.equal(uniforms.wipe.value,0)
          }else{
            assert.equal(uniforms.trail.value,0)
            if(u>.61)assert.ok(panel.wheel.rotation.z<-.66)
            if(u>1.58)assert.equal(uniforms.wipe.value,1)
            if(u>.245&&u<.55){
              root.updateMatrixWorld(true)
              const a=panel.wheel.rotation.z,hub=panel.wheel.position
              let gap=Infinity
              for(const k of fingers){
                body.getVertexPosition(k,v).multiply(root.scale).sub(hub)
                const radial=Math.hypot(v.x-.139*Math.cos(a),v.y-.139*Math.sin(a))
                gap=Math.min(gap,Math.max(radial-.022,Math.abs(v.z+.159)-.0535))
              }
              assert.ok(gap>=0&&gap<.007,`presa della valvola a ${u}`)
            }
            if(u>.85&&u<1.56){
              root.updateMatrixWorld(true)
              let closest=Infinity
              for(const k of fingers){
                body.getVertexPosition(k,v).multiply(root.scale)
                closest=Math.min(closest,.84-v.z)
              }
              assert.ok(closest>=0&&closest<.003,`mano sul vetro a ${u}`)
              near=Math.min(near,closest)
            }
          }
          const pool:Cast['trauma']=cast.trauma
          if(!dead||reduced||u<0)assert.ok(!pool.visible)
          if(!pool.visible)continue
          for(let k=0;k<pool.count;k++){
            pool.getMatrixAt(k,m)
            m.premultiply(local)
            const a=m.elements
            if(Math.abs(a[12])>.71||a[13]<1.695||a[13]>3.185)continue
            const extent=Math.hypot(a[2],a[6],a[10])
            assert.ok(a[14]+extent<=.84001,`goccia oltre il vetro a ${u}`)
            if(a[14]>.836&&extent<.003)touched++
          }
        }
        if(dead&&!reduced)assert.ok(touched>0)
        wet+=touched
      }
      cast.draw(frame('play',stage+1,0,1.1),undefined,cam,rail)
      assert.ok(!panel.visible)
    }
    t.diagnostic(`${samples} fotogrammi, ${wet} contatti goccia/fotogramma, distanza minima dito-vetro ${(1000*near).toFixed(2)} mm`)
  }finally{cast.dispose()}
})
