import test from 'node:test'
import assert from 'node:assert/strict'
import {SkinnedMesh,Vector3} from 'three'
import {animate,frame,makeFace,testSurface} from '../tools/face-scan.ts'
import {facePose,facialActions,microExpressions,woundStage} from '../src/art/faceMotion.ts'
import {attachment,personAtStitch,sewnCount,Tissues} from '../src/art/faceDetails.ts'
import {FacialMaterials} from '../src/art/faceMaterial.ts'
import {faceLod} from '../src/art/mask.ts'
import {grainTexture} from '../src/art/ink.ts'
import {stitch} from '../src/art/verdict.ts'
import {ledger,resolve,type Verdict} from '../src/story.ts'
import type {WorldState} from '../src/world.ts'

test('Tre GLB con pelle, articolazioni, 60 morph attivi e 15 punti sulle labbra',async()=>{
  let complexity=Infinity
  const matrices:number[][]=[]
  const states=[
    frame('entry',0,0,6.6),frame('intro',7,0,5),frame('result',14,0,1.09),
    frame('result',14,32767,.97),frame('result',3,32767,.69),
    frame('result',14,32767,.69),frame('play',14,16383,3),
    frame('ending',14,32767,6.8),frame('ending',14,0,13),
  ]
  for(const lod of [0,1,2]){
    const rig=await makeFace(lod)
    try{
      const mesh=rig.skin,dict=mesh.morphTargetDictionary!
      assert.equal(mesh.userData.lod,lod)
      assert.equal(mesh.skeleton.bones.length,8)
      for(const name of ['Maschera','Bulbi','Pupille','Iridi','Denti','Gengive','Lingua'])
        assert.ok(rig.root.getObjectByName(name) instanceof SkinnedMesh)
      let n=0
      rig.root.traverse(node=>{if(node instanceof SkinnedMesh)n+=node.geometry.getIndex()!.count/3})
      assert.ok(n<complexity&&n>5000)
      complexity=n
      assert.equal(Object.keys(dict).length,60)
      const signatures=new Set<string>()
      for(const action of mesh.geometry.morphAttributes.position!){
        let max=0,i=0
        for(let j=0;j<action.array.length;j++){
          const x=Math.abs(action.array[j])
          assert.ok(Number.isFinite(x))
          if(x>max){max=x;i=j}
        }
        assert.ok(max>.001&&max<.32)
        signatures.add(i+'/'+max)
      }
      assert.equal(signatures.size,60)
      let tick=0
      for(const state of states){
        animate(rig,state)
        assert.deepEqual(testSurface(rig),{})
        for(const [top,bottom] of [['Upper','Lower'],['EyeHighL','EyeLowL'],['EyeHighR','EyeLowR']]){
          const high=rig.curve(top),low=rig.curve(bottom)
          for(let j=1;j<low.length-1;j++)assert.ok(high[j][1]>=low[j][1])
        }
        for(let j=0;j<15;j++){
          assert.equal(personAtStitch[stitch[j]],j)
          const a=attachment(rig,j,true),b=attachment(rig,j,false)
          assert.ok(a[1]>b[1])
          for(const pt of [a,b]){
            if(lod===0)matrices.push(pt)
            const displacement=new Vector3(...pt).distanceTo(new Vector3(...matrices[tick++]))
            assert.ok(displacement<.051,'Salto al cambio LOD '+displacement)
          }
        }
      }
    }finally{rig.release()}
  }
})

test('30 reazioni guidate dal suono, 15 intro, 20 microespressioni, 6 livelli di ferita',()=>{
  const keys=new Map<string,number>(),poses=new Set<string>()
  assert.equal(new Set(microExpressions.map(m=>m[0])).size,20)
  assert.deepEqual(Array.from({length:16},(_,i)=>woundStage(i)),[0,1,1,2,2,2,3,3,3,3,4,4,4,4,4,5])
  for(let i=0;i<15;i++){
    const intro=frame('intro',i,215,5.25)
    assert.equal(facePose(intro).intro,i)
    assert.equal(sewnCount(intro),15*5.25/14)
    assert.equal(faceLod(intro),0)
    for(const dead of [false,true]){
      const sequence:number[]=[]
      for(let n=0;n<106;n++){
        const s=frame('result',i,dead?32767:0,n/30)
        const p=facePose(s),drives=facialActions(s,p)
        assert.equal(p.voice,s.reaction!.voice)
        assert.equal(p.tearGlitch,s.reaction!.glitch)
        assert.equal(facePose({...s,reduced:true}).tearGlitch,0)
        sequence.push(p.smile,p.jaw,p.frown,p.yaw)
        for(const [key,value] of Object.entries(drives)){
          assert.ok(value>=0&&value<=1,key)
          keys.set(key,Math.max(value,keys.get(key)??0))
        }
      }
      poses.add(sequence.map(x=>Math.round(x*100)).join(','))
    }
  }
  assert.equal(poses.size,30)
  assert.equal(keys.size,60)
  for(const [name,value] of keys)assert.ok(value>.005,name)
})

test('Controllo della direzione emotiva effettiva su ciascun ramo dei 32.768 percorsi',()=>{
  const base=frame('play',0,0,2.4)
  const signal=(history:Verdict[])=>{
    const p=facePose({...base,...ledger(history),stage:Math.min(14,history.length)})
    return p.smile-p.frown
  }
  const history:Verdict[]=[]
  let paths=0
  function visit(score:number){
    if(history.length===15){paths++;return}
    for(const a of ['yes','no'] as const){
      const choice=resolve(history.length,a)
      history.push(choice)
      const next=signal(history)
      assert.ok(choice.dead?next>score:next<score)
      visit(next)
      history.pop()
    }
  }
  visit(signal(history))
  assert.equal(paths,32768)
})

test('Batch tessuti finito e contenuto anche su strappi, lacrime, ago, metamorfosi e replay',async()=>{
  const noise=grainTexture(),materials=new FacialMaterials()
  const details=new Tissues(noise,materials)
  const rig=await makeFace(1)
  try{
    const cases:WorldState[]=[frame('entry',0,0,7),frame('ending',14,32767,6.8),frame('replay',14,8755,0)]
    for(let i=0;i<15;i++){
      cases.push(frame('intro',i,5718,14*(i+.49)/15),frame('result',i,0,1.29),
        frame('result',i,32767,.41),frame('result',i,8571,.65))
    }
    for(const state of cases){
      const {p}=animate(rig,state)
      materials.wounds(p.emotion.cuts,state.deaths+state.saves-1,p.level)
      details.draw(rig,state,p,new Vector3(0,-1,0))
      const geom=details.mesh.geometry,n=geom.drawRange.count
      assert.ok(n>0&&n<=geom.attributes.position.count)
      for(let j=0;j<n*3;j++)assert.ok(Number.isFinite(geom.attributes.position.array[j]))
    }
  }finally{rig.release();details.release();materials.dispose();noise.dispose()}
})

test('La piega della palpebra ha profondità continua e il velo lacrimale si ritrae a occhi chiusi',async()=>{
  const noise=grainTexture(),materials=new FacialMaterials(512)
  const details=new Tissues(noise,materials)
  try {
    for(const level of [0,1,2]){
      const rig=await makeFace(level)
      try {
        const s=frame('play',1,1,1.55)
        const {p}=animate(rig,s)
        for(const blink of [0,.45,1]){
          for(const tag of ['L','R'])rig.skin.morphTargetInfluences![rig.skin.morphTargetDictionary!['AU43_Blink_'+tag]]=blink
          details.draw(rig,s,p,new Vector3(0,-1,0))
          const geom=details.mesh.geometry,paint=geom.attributes.paint
          let tears=0,pad=0
          const lengths=[0,0]
          for(let j=0;j<geom.drawRange.count;j+=3){
            const tag=Math.floor(paint.getY(j))
            if(tag<8 || tag>=12)continue
            for(let k=j;k<j+3;k++)assert.equal(Math.floor(paint.getY(k)),tag)
            if(tag===10){tears++;continue}
            if(tag===11){
              pad++
              const pos=geom.attributes.position
              for(let k=j;k<j+3;k++){
                const r=Math.hypot(Math.abs(pos.getX(k))-.338,pos.getY(k)-.203,pos.getZ(k)-.468)
                assert.ok(r>.215,'Dotto dentro il bulbo '+r)
              }
              continue
            }
            // The first triangle of a fold covers the outside of each arc
            // exactly once. Its third corner sits against the eyeball.
            if(paint.getY(j+1)!==tag)continue
            assert.equal(paint.getY(j+2),tag+.875)
            const a=paint.getX(j),b=paint.getX(j+1)
            assert.ok(a>=0&&a<=1&&b>=0&&b<=1)
            assert.equal(paint.getX(j+2),b)
            lengths[tag-8]+=Math.abs(b-a)
          }
          for(const length of lengths)assert.ok(Math.abs(length-2)<1e-5)
          assert.equal(tears>0,blink<1)
          assert.equal(pad,blink<1?360:0)
        }
      }finally{rig.release()}
    }
  }finally{details.release();materials.dispose();noise.dispose()}
})

test('Sguardo binoculare verso la camera, pausa intenzionale e memoria delle persone',async()=>{
  const rig=await makeFace(1)
  try {
    const s=frame('intro',5,0,4)
    const p=facePose(s),actions=facialActions(s,p)
    assert.equal(p.freeze,1)
    assert.equal(p.eyeX,0)
    assert.equal(p.eyeY,0)
    for(const target of [new Vector3(.3,-.17,3.54),new Vector3(-.25,.04,2.4)]){
      rig.apply(s,p,actions,target)
      for(const side of ['L','R']){
        const eye=rig.skin.skeleton.getBoneByName('Eye_'+side)!
        const direction=target.clone().sub(eye.position).normalize()
        const actual=new Vector3(0,0,1).applyQuaternion(eye.quaternion)
        assert.ok(actual.angleTo(direction)<.001)
      }
    }
    const a=facePose(frame('play',6,7,1.3)),b=facePose(frame('play',6,56,1.3))
    assert.notEqual(a.memory,b.memory)
    const first=frame('intro',3,32767,3)
    const pastViolence=facePose({...first,lastWin:'Genocide'})
    const pastCompassion=facePose({...first,lastWin:'Pacifist'})
    assert.ok(pastViolence.smile>pastCompassion.smile)
    assert.ok(pastCompassion.frown>pastViolence.frown)
  }finally{rig.release()}
})
