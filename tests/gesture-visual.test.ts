import test from 'node:test'
import assert from 'node:assert/strict'
import { cameraHands, type Point } from '../src/gesture'
import { Gloves, directedGlove, followGlove, glovePose, rigGlove } from '../src/art/gloves'
import { grainTexture, sub, type P } from '../src/art/ink'
import { shot } from '../src/art/cinema'
import { reachAlma } from '../src/art/kinematics'
import type { WorldState } from '../src/world'

function source(aspect:number,side:number):Point[]{
  const point = (x:number,y:number,z=0) => ({x:.5+side*(.24+x*.5),y:.5+y*.5*aspect,z:z*.5})
  const points = [point(0,.31),point(-.08,.24),point(-.12,.17),point(-.15,.09),point(-.18,.01)]
  for(const [i,x] of [-.09,-.03,.03,.09].entries()){
    const y = Math.abs(i-1)*.025
    points.push(point(x,y),point(x,y-.12,-.01),point(x,y-.21,-.03),point(x,y-.28,-.04))
  }
  return points
}

test('21 punti specchiati, lato schermo stabile anche se il modello scambia ordine',()=>{
  const a=source(16/9,1),b=source(16/9,-1)
  const hands=cameraHands([a,b],1280,720)
  assert.deepEqual(hands,cameraHands([b,a],1280,720))
  for (const [i,h] of hands.entries()) {
    assert.equal(h.aspect,16/9)
    assert.equal(h.side,i?'right':'left')
    assert.equal(h.gesture,'open')
    assert.equal(h.points.length,21)
    assert.ok(h.points.every((p,j)=>p.x===1-[a,b][i][j].x))
  }
  assert.deepEqual(cameraHands([a,b.slice(1)],1280,720),[])
  assert.deepEqual(cameraHands([a,b,a],1280,720),[])
  assert.deepEqual(cameraHands([a],640,0),[])
  assert.deepEqual(cameraHands([a,a],1280,720).map(h=>h.gesture),['none','none'])
})

test('la proporzione della webcam è distinta dal formato dello schermo, anche in profondità',()=>{
  let reference:P[]|undefined
  for(const ratio of [1,9/16,4/3,16/9,2]) {
    const [hand]=cameraHands([source(ratio,1)],ratio*720,720)
    assert.equal(hand.gesture,'open')
    for(const viewport of [16/9,4/3,19.5/9]) {
      const joints=glovePose(hand,viewport,-1,0)
      const relative=joints.map(p=>sub(p,joints[9]))
      reference??=relative
      assert.equal(relative.length,21)
      relative.forEach((v,i)=>assert.ok(Math.hypot(...sub(v,reference![i]))<1e-10))
    }
  }
})

test('filtro visivo adattivo, nessuna mutazione dei landmark o interpolazione nella logica',()=>{
  const [hand]=cameraHands([source(4/3,1)],640,480)
  const saved=structuredClone(hand)
  const original=glovePose(hand,16/9,-1,0)
  const shifted=(d:number):P[]=>original.map(([x,y,z])=>[x+d,y,z])
  const shift = (dx:number) => (followGlove(original,shifted(dx),1/60,true)[9][0]-original[9][0])/dx
  assert.ok(shift(.002)<.25)
  assert.ok(shift(.03)>.70)
  assert.ok(shift(.10)>.65 && shift(.10)<1)
  const from=shifted(.05)
  const at30=followGlove(from,original,1/30,false)
  const at60=followGlove(followGlove(from,original,1/60,false),original,1/60,false)
  assert.ok(Math.hypot(...sub(at30[12],at60[12]))<1e-12)
  assert.deepEqual(followGlove(from,original,0,true),original)
  assert.deepEqual(followGlove(from,original,1,true),original)
  assert.deepEqual(hand,saved)
})

test('filtro visivo del dito indipendente, risposta al primo fotogramma e tremolio a riposo',t=>{
  const [hand]=cameraHands([source(4/3,1)],640,480)
  const base=glovePose(hand,16/9,-1,0)
  const target=structuredClone(base)
  target[8][0]+=.06
  target[12][0]+=.002
  for(const hz of [30,60,120]){
    let p=followGlove(base,target,1/hz,true)
    const first=(p[8][0]-base[8][0])/.06
    assert.ok(first>.85&&first<=1)
    assert.ok((p[12][0]-base[12][0])/.002<.4)
    assert.deepEqual(p[9],base[9])
    let frames=1
    while(frames<20&&p[8][0]-base[8][0]<.054){p=followGlove(p,target,1/hz,true);frames++}
    assert.ok(frames/hz<=1/30)
    p=base
    let squared=0
    for(let i=0;i<120;i++){
      const sample=structuredClone(base)
      sample[8][0]+=(i%2?.002:-.002)
      p=followGlove(p,sample,1/hz,true)
      squared+=(p[8][0]-base[8][0])**2
    }
    const rms=Math.sqrt(squared/120)/.002
    assert.ok(rms<.26)
    t.diagnostic(JSON.stringify({hz,first,framesTo90:frames,rmsRatio:rms}))
  }
})

test('ogni dito può flettersi senza chiudere le altre quattro dita',()=>{
  const [hand]=cameraHands([source(16/9,1)],1280,720)
  const raw=glovePose(hand,16/9,-1,0)
  const rest=rigGlove(raw,16/9,1)
  for(const tip of [4,8,12,16,20]){
    const bent=structuredClone(raw)
    const [x,y,z]=bent[tip-2]
    bent[tip-1]=[x,y+.01,z+.04]
    bent[tip]=[x,y-.025,z+.06]
    const rig=rigGlove(bent,16/9,1)
    assert.ok(Math.hypot(...sub(rest[tip],rig[tip]))>.024)
    for(const i of [4,8,12,16,20])if(i!==tip)assert.deepEqual(rest[i],rig[i])
  }
})

test('il pollice vicino al bordo non taglia la punta del guanto',()=>{
  const [hand]=cameraHands([source(16/9,1)],1280,720)
  hand.points[4].x=.003
  for(const viewport of [9/16,1,16/9]) {
    const joints=glovePose(hand,viewport,-1,0)
    for(const [x,y,z] of joints) {
      assert.ok(Math.abs(x)<viewport*.5-.045 && Math.abs(y)<.455)
      assert.ok(Number.isFinite(z))
    }
  }
})

test('falangi e arco del palmo stabili durante torsioni e scarti dei landmark',()=>{
  const length=(p:P[],i:number,j:number)=>Math.hypot(...sub(p[i],p[j]))
  for(const side of [1,-1]) {
    const [hand]=cameraHands([source(16/9,side)],1280,720)
    const pose=glovePose(hand,16/9,side,0)
    const base=rigGlove(pose,16/9)
    const reference=structuredClone(pose)
    for(let s=0;s<60;s++){
      const drift=pose.map<P>((p,i)=>[
        p[0]+.01*Math.cos(i+s/8),
        p[1]+.018*Math.sin(i+s/5),
        p[2]+.012*Math.sin(i+s/7),
      ])
      const q=rigGlove(drift,16/9)
      assert.ok(Math.abs(length(q,0,9)-.147)<1e-10)
      assert.ok(Math.abs(length(q,5,17)-length(base,5,17))<1e-10)
      for(let i=1;i<=20;i++) if(i%4!==1)
        assert.ok(Math.abs(length(q,i,i-1)-length(base,i,i-1))<1e-10)
    }
    assert.deepEqual(pose,reference)
  }
})

test('avvicinamento delle punte senza snaturare la lunghezza delle falangi',()=>{
  const [hand]=cameraHands([source(4/3,1)],640,480)
  const pose=glovePose(hand,16/9,-1,0)
  const rest=rigGlove(pose,16/9)
  pose[6]=[pose[5][0]-.025,pose[5][1]+.055,.01]
  pose[7]=[pose[5][0]-.058,pose[5][1]+.041,.025]
  pose[8]=[...pose[4]]
  const target=rigGlove(pose,16/9)
  const gap=Math.hypot(...sub(target[4],target[8]))
  assert.ok(gap>=.015 && gap<.045,String(gap))
  for(const i of [2,3,4,6,7,8])
    assert.ok(Math.abs(Math.hypot(...sub(target[i],target[i-1]))-Math.hypot(...sub(rest[i],rest[i-1])))<1e-10)
})

test('solo Il giudizio mostra i guanti durante le 14 introduzioni, senza modificare il rilevamento',()=>{
  const noise=grainTexture(), gloves=new Gloves(noise)
  const hands=cameraHands([source(16/9,1),source(16/9,-1)],1280,720)
  const original=structuredClone(hands)
  try {
    for(let introId=0;introId<14;introId++){
      gloves.draw({deaths:0,phase:'intro',time:4,dt:1/60,reduced:false,hands,introId},16/9)
      assert.equal(gloves.visible,introId===10)
      assert.deepEqual(hands,original)
    }
  } finally { gloves.geometry.dispose();gloves.material.dispose();noise.dispose() }
})

test('Alma segue i polsi disegnati anche quando la mano entra ed esce dal video durante la presa',()=>{
  const noise=grainTexture(), gloves=new Gloves(noise)
  const hands=cameraHands([source(16/9,1),source(16/9,-1)],1280,720)
  const copy=structuredClone(hands)
  try {
    const refs=[...gloves.cuffs]
    for(let i=0;i<60;i++){
      const s={phase:'ending',progress:(9.65+i/60)/24,time:10+i/60,dt:1/60,deaths:0,torn:[] as number[],reduced:false,
        hands:i<15?[]:i<30?[hands[0]]:i<45?hands:[hands[1]]} as WorldState
      const cut=shot(s)!
      assert.equal(cut.hold,1)
      gloves.draw(s,16/9,cut)
      for(const [index,d] of [-1,1].entries()){
        const wrist=gloves.cuffs[index]
        assert.equal(wrist,refs[index])
        assert.ok(Math.hypot(...sub(wrist,[d*.19,.027,.004]))<1e-8)
        const {end}=reachAlma(d,0,cut.hold,wrist)
        assert.ok(Math.hypot(...sub(end,[d*.232,.018,.037]))<1e-8)
      }
    }
    assert.deepEqual(hands,copy)
  } finally { gloves.geometry.dispose();gloves.material.dispose();noise.dispose() }
})

test('le tre regie preservano ogni falange anche durante le transizioni e separano i pollici nella bocca',()=>{
  const length=(q:P[],i:number)=>Math.hypot(...sub(q[i],q[i-1]))
  for(const deaths of [0,7,14,15])for(let f=0;f<1440;f++){
    const cut=shot({phase:'ending',progress:f/1440,deaths,torn:Array.from({length:deaths},(_,i)=>i),hands:[],reduced:false,recall:0})!
    for(const dir of [-1,1]){
      const p=rigGlove(glovePose(undefined,16/9,dir,f/60),16/9)
      const q=directedGlove(p,dir,cut)
      for(let j=2;j<=20;j++)if(j%4!==1)
        assert.ok(Math.abs(length(q,j)-length(p,j))<1e-8)
      if(cut.inside)assert.ok(q[4][0]*dir>.016,'pollice oltre la mezzeria a '+cut.t)
    }
  }
})
