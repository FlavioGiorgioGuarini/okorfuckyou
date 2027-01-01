import test from 'node:test'
import assert from 'node:assert/strict'
import {ShaderLib,SkinnedMesh,Vector3,type WebGLProgramParametersWithUniforms,type WebGLRenderer} from 'three'
import {actor,animate,frame,makeFace} from '../tools/face-scan.ts'
import {innerMargin} from '../src/art/faceAnatomy.ts'
import {FacialMaterials} from '../src/art/faceMaterial.ts'
import {facePose} from '../src/art/faceMotion.ts'
import {tornThread,ligament} from '../src/art/faceThread.ts'
import {archLoad} from '../src/art/jawsWet.ts'
import {reactionTiming} from '../src/reactions.ts'
import {stitch} from '../src/art/verdict.ts'

const radius=([x,y,z]:number[])=>Math.hypot(Math.abs(x)-.338,y-.203,z-.468)

test('Occhio nella sede, palpebre sul bulbo e sguardo bloccato alla grata nei tre LOD',async()=>{
  for(const level of [0,1,2]){
    const rig=await makeFace(level)
    try{
      const cover=rig.root.getObjectByName('Cornee') as SkinnedMesh
      assert.ok(cover.isSkinnedMesh)
      const depth=(name:string)=>{
        const mesh=rig.root.getObjectByName(name) as SkinnedMesh
        const pos=mesh.geometry.attributes.position
        const distance=Array.from({length:pos.count},(_,i)=>pos.getZ(i))
        return [Math.min(...distance),Math.max(...distance)]
      }
      const iris=depth('Iridi'),pupil=depth('Pupille'),cap=depth('Cornee')
      assert.ok(pupil[1]-pupil[0]>.005&&iris[1]-iris[0]>.005,'Coppa pupillare e stroma')
      assert.ok(cap[1]>iris[1]+.006&&cap[1]>pupil[1]+.006,'Voltina separata dalla pupilla')
      const target=new Vector3(.82,.36,2.4)
      for(const dt of [-.19,0,.08,.41,.81]){
        const {p}=animate(rig,actor('eye',5,63,dt))
        rig.retarget(target)
        if(dt<.5){
          const bone=rig.skin.skeleton.getBoneByName('Eye_R')!
          const axis=new Vector3(0,0,1).applyQuaternion(bone.quaternion)
          assert.ok(axis.dot(target.clone().sub(bone.position).normalize())>.9999)
          assert.equal(p.fixation,1)
        }
        for(const tag of ['L','R']){
          const open=1-rig.skin.morphTargetInfluences![rig.skin.morphTargetDictionary!['AU43_Blink_'+tag]]
          const low=rig.curve('EyeLow'+tag),high=rig.curve('EyeHigh'+tag)
          for(let j=1;j<low.length-1;j++){
            const t=j/(low.length-1)
            const a=innerMargin(high[j],true,t,open),b=innerMargin(low[j],false,t,open)
            assert.ok(a[1]>=b[1])
            for(const q of [a,b])assert.ok(radius(q)>.2214&&radius(q)<.227)
          }
        }
      }
    }finally{rig.release()}
  }
})

test('Tiro, cedimento e ritardo muscolare rimangono identici dopo pausa o salto',async()=>{
  const rig=await makeFace(1)
  try{
    const before=facePose(frame('entry',0,0,3.126))
    assert.ok(before.act.pin[0]>0&&before.tissue.tendon[0]===0)
    const after=facePose(frame('entry',0,0,3.201))
    assert.ok(after.tissue.tendon[0]>0&&after.tissue.tendon[1]===0)
    const d=reactionTiming(0,true)
    const near=frame('result',0,1,d-.001)
    const {p}=animate(rig,near)
    assert.equal(p.ruptured,0)
    assert.ok(p.tissue.cinch>.98&&p.tissue.pain>.9)
    const pos=rig.skin.geometry.attributes.position.array.slice()
    const active=rig.skin.geometry.attributes.compression
    assert.ok(Math.max(...active.array)>.69)
    const impact=animate(rig,frame('result',0,1,d)).p
    assert.equal(impact.ruptured,1<<stitch[0])
    assert.equal(impact.tissue.free[0],0)
    const soft=animate(rig,frame('result',0,1,d+.39)).p
    assert.ok(soft.tissue.free[0]>0&&soft.tissue.free[1]===0)
    animate(rig,actor('eye',5,63,.12))
    animate(rig,{...near,dt:0})
    assert.deepEqual(rig.skin.geometry.attributes.position.array,pos)
    const b=reactionTiming(3,false)
    const c=(dt:number)=>facePose(frame('result',3,0,b+dt)).tissue.cinch
    assert.ok(c(.246)>.54&&c(.15)<c(.246))
    assert.ok(facePose(actor('bite',2,7,0)).tissue.bite===0)
    assert.ok(facePose(actor('bite',2,7,.13)).tissue.bite>.97)
  }finally{rig.release()}
})

test('Filo continuo al distacco, due capi dopo il rilascio, assottigliamento prima della rottura',()=>{
  const free=(top:boolean,t:number)=>tornThread([0,.12,0],[0,-.12,0],[.01,0,.12],top,t,[0,-1,0],
    [0,top?.071:-.19,.027],false)
  assert.deepEqual(free(true,0)(1),free(false,0)(1))
  assert.deepEqual(free(true,.11)(0),[0,.12,0])
  assert.deepEqual(free(false,.11)(0),[0,-.12,0])
  assert.ok(free(true,.32)(1)[1]>free(false,.32)(1)[1]+.18)
  const before=ligament(.194,.19,false,0,-1,false)
  const after=ligament(.38,.19,false,0,-1,false)
  assert.ok(before.tension>.7&&before.neck>0)
  assert.ok(after.tear===1&&after.neck===0)
  assert.equal(ligament(.222,.19,true,.016,-.07,false).tear,0)
  assert.ok(ligament(.062,.19,true,.016,.093,false).tear>.5)
  assert.equal(ligament(.062,.19,true,.077,.066,false).tear,0)
  assert.ok(archLoad(.32,.021)[0]<archLoad(.32,.17)[0])
  assert.equal(archLoad(.32,.15,true)[1],0)
})

test('I materiali usano la stessa sorgente per la grata e gli stessi margini mobili per tutto il globo',async()=>{
  const rig=await makeFace(2),surfaces=new FacialMaterials(512)
  try{
    animate(rig,actor('eye',5,63,.08))
    surfaces.illumination(rig,actor('eye',5,63,.08))
    let origin:unknown
    for(const tag of ['Maschera','Bulbi','Pupille','Iridi','Cornee','filo']){
      const mat=tag==='filo'?surfaces.details:surfaces.parts[tag]
      const shader={...ShaderLib.physical,uniforms:{}} as WebGLProgramParametersWithUniforms
      mat.onBeforeCompile(shader,{} as WebGLRenderer)
      assert.ok(shader.vertexShader.includes('vLampRay='))
      assert.ok(shader.fragmentShader.includes('float obscured='))
      assert.ok(shader.uniforms.uRods.value.x>.95)
      origin??=shader.uniforms.uRods
      assert.equal(origin,shader.uniforms.uRods)
      if(tag==='Maschera')assert.ok(shader.fragmentShader.includes('float blanch='))
      else if(tag!=='filo'){
        const lid=shader.uniforms.uLidR.value
        assert.ok(lid.x>lid.y)
        assert.ok(shader.fragmentShader.includes('float exposed='))
      }
    }
    surfaces.illumination(rig,frame('play',0,0,3))
    assert.equal((origin as {value:Vector3}).value.x,0)
  }finally{surfaces.dispose();rig.release()}
})

test('La saliva sul labbro cede una volta e rimane ritratta a mandibola mobile',()=>{
  for(const soft of [true,false])for(const delay of [.016,.044,.077]){
    let torn=0
    for(let i=-150;i<600;i++){
      const t=i/120
      const {tear,size,neck}=ligament(.28+.14*Math.sin(t*21),.214,false,delay,t,soft,t)
      assert.ok(tear>=torn&&tear<=1&&size>=0&&neck>=0)
      if(t<0)assert.equal(tear,0)
      if(t>=1.4)assert.deepEqual([tear,size,neck],[1,0,0])
      torn=tear
    }
  }
})
