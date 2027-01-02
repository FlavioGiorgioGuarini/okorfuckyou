import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {actor,animate,frame,makeFace} from '../tools/face-scan.ts'
import {facePose} from '../src/art/faceMotion.ts'
import {stitch} from '../src/art/verdict.ts'
import {reactionFor,reactionPose,reactionTiming} from '../src/reactions.ts'
import {people,resolve} from '../src/story.ts'
import {Alma,glassPose} from '../src/art/alma.ts'
import {grainTexture} from '../src/art/ink.ts'

test('Ogni vita genera un unico intervallo di frattura. In modalità ridotta resta una cicatrice lenta',()=>{
  const poses=new Set<string>()
  for(const [index,person] of people.entries())for(const dead of [false,true]){
    const mask=dead?1<<index:0
    const history=people.slice(0,index+1).map((p,j)=>resolve(j,p.yesSaves!==Boolean(mask&1<<j)?'yes':'no'))
    const cue=reactionFor(index,dead,person.pair,history)
    const timing=reactionTiming(index,dead)
    for(const hz of [30,60]){
      let active=false,intervals=0,n=0
      for(let f=0;f<=3.5*hz;f++){
        const t=f/hz
        const glitch=reactionPose(cue,t,false).glitch
        assert.equal(reactionPose(cue,t,true).glitch,0)
        if(glitch>0&&!active)intervals++
        if(glitch>.54)n++
        active=glitch>0
      }
      assert.equal(intervals,Number(!dead))
      if(!dead)assert.ok(n/hz>=.19)
    }
    const before=facePose(frame('result',index,mask,timing-.002))
    const after=facePose(frame('result',index,mask,timing+.002))
    assert.equal(before.ruptured,0)
    assert.equal(after.ruptured,dead?1<<stitch[index]:0)
    const slow=(t:number)=>facePose({...frame('result',index,mask,t),reaction:reactionPose(cue,t,true),reduced:true})
    if(!dead){
      assert.equal(slow(.8).focus.heal,1)
      assert.ok(slow(1.33).focus.heal>.42)
      assert.equal(slow(3.2).focus.heal,0)
      assert.equal(after.focus.style,person.wardId===14?6:person.wardId)
    }
    const signature=[-.231,.066,.511,1.31].map(dt=>{
      const a=facePose(frame('result',index,mask,timing+dt)).act
      return [...a.lids,...a.brows,...a.cheeks,...a.corners,a.pitch,a.yaw,a.roll,a.jaw,a.chin,a.push,a.tip].map(v=>Math.round(v*10))
    })
    poses.add(JSON.stringify(signature))
  }
  assert.equal(poses.size,30)
})

test('Smalto, apertura unilaterale e richiamo oculare dopo i vincoli fisici',async()=>{
  for(const reduced of [false,true]){
    assert.equal(facePose(frame('result',2,7,3.47)).focus.chip,false)
    assert.equal(facePose(actor('bite',2,7,-.001,reduced)).focus.chip,false)
    assert.equal(facePose(actor('bite',2,7,0,reduced)).focus.chip,true)
    assert.equal(facePose(actor('bite',2,7,.6,reduced)).focus.chip,true)
    assert.equal(facePose(frame('result',3,7,.94)).focus.chip,true)
    assert.equal(facePose(frame('play',4,7,5)).focus.chip,true)
    assert.equal(facePose(frame('play',0,0,1)).focus.chip,false)
  }
  for(const age of [-.19,0,.49]){
    const a=facePose(actor('eye',5,63,age)).act
    assert.ok(a.open[1]>.99&&a.open[0]<.16)
    assert.ok(a.pupil[1]>.3)
  }
  const rig=await makeFace(1)
  try{
    animate(rig,actor('plate',11,4095,0))
    const eye=rig.skin.skeleton.getBoneByName('Eye_R')!
    const left=new Vector3(-1,.47,1.91)
    rig.retarget(left)
    const start=eye.quaternion.clone()
    rig.retarget(new Vector3(1,.17,1.33))
    assert.ok(eye.quaternion.angleTo(start)>.6)
    rig.retarget(left)
    assert.ok(eye.quaternion.angleTo(start)<1e-6)
  }finally{rig.release()}
})

test('I palmi arrivano al vetro, senza attraversarlo. Il raccordo con il finale coincide al vertice',()=>{
  const grain=grainTexture(),alma=new Alma(grain)
  const [sister]=alma.children
  assert.ok('geometry' in sister)
  for(const reduced of [false,true])for(const aspect of [4/3,16/9,2.1]){
    let contact:Float32Array|undefined
    const sequence=[-.12,-.11,-.06,-.01,0,0,.08,.54,1.3,2.3,3.3,4.2,5.6,6.45,6.5,6.95,7.53,7.95,8.35]
    for(const t of sequence){
      const state=t<0||t===0&&!contact?actor('palms',14,0,t,reduced):{...frame('ending',14,0,t),reduced}
      alma.draw(state,aspect)
      assert.equal(alma.visible,true)
      if(!sister.visible)continue
      const {geometry:g}=sister as import('three').Mesh
      const vertices=g.getAttribute('position')
      const {glassZ}=glassPose(t,aspect,reduced)
      let left=0,right=0
      const count=g.drawRange.count
      assert.ok(count>0&&count<=vertices.count)
      for(let j=0;j<count;j++){
        const z:number=vertices.getZ(j)+sister.position.z-glassZ
        assert.ok(z<.00005,'Attraversamento a '+t+' s, distanza '+z)
        if(z>-.0008){
          if(vertices.getX(j)<0)left++
          else right++
        }
      }
      if(t===0){
        assert.ok(left>4&&right>4)
        const now=vertices.array.slice(0,count*3) as Float32Array
        if(contact)assert.deepEqual(now,contact)
        contact=now
      }
    }
  }
  for(const mask of [1,32767]){
    alma.draw(frame('ending',14,mask,0),16/9)
    assert.equal(alma.visible,false)
  }
  alma.draw(frame('play',0,0,0),16/9)
  assert.equal(alma.visible,false)
  grain.dispose()
})
