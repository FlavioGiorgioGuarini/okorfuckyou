import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Group,InstancedMesh,Matrix4,Vector3} from 'three'
import {animate,frame,makeFace,testSurface} from '../tools/face-scan.ts'
import {attackAt,reflectionAt} from '../src/art/attack.ts'
import {Chains,hang,travelLimit,shackle} from '../src/art/chains.ts'
import {ReflectedChain} from '../src/art/reflectedChain.ts'
import type {P,Ink} from '../src/art/ink.ts'

const menu=(t:number)=>frame('entry',0,0,t)
test('menu, attesa e verdetti non generano mai un impatto a 30 o 60 fps',()=>{
  for(const fps of [30,60]){
    for(const phase of ['entry','play','result'] as const){
      const s=frame(phase,3,32767,0)
      for(let i=0;i<60*fps;i++){
        const pose=attackAt({...s,shotAge:i/fps})
        assert.equal(pose.strength,0)
        assert.equal(pose.rattle,0)
        assert.ok(pose.taut<.4&&pose.bite<.1&&Math.abs(pose.drive)<.12)
      }
    }
  }
  assert.ok(attackAt(menu(8.22)).drive<0)
  assert.equal(attackAt(menu(11)).drive,0)
})
test('il peso abbassa la catena, i punti di fissaggio non slittano',()=>{
  const from=new Vector3(-2,1,-9),to=new Vector3(-5,3,-11)
  const points=Array.from({length:33},()=>new Vector3())
  for(const drop of [1.25,0]){
    hang(points,from,to,drop,.3)
    assert.ok(points[0].distanceTo(from)<1e-8)
    assert.ok(points[32].distanceTo(to)<1e-8)
    assert.ok(Math.abs(points[16].y-(2-drop))<1e-8)
  }
})
test('la testa non supera il primo fine corsa, le maglie non si allungano',()=>{
  const chains=new Chains(),head=new Group()
  const pins:P[]=[[-2,1,1],[2,1,1],[-2,-1,.95],[2,-1,.95]]
  const links=chains.children[0] as InstancedMesh
  const transform=new Matrix4()
  for(const t of [0,8.22,8.3,9]){
    head.position.z=t===0?-13:12
    chains.update(head,pins,attackAt(menu(t)),t)
    const margin=pins.map((pin,i)=>{
      const p=new Vector3(...pin).applyMatrix4(head.matrixWorld)
      return travelLimit(p,i,chains.stops[i])-p.z
    })
    assert.ok(Math.min(...margin)>=-1e-6)
    if(t)assert.ok(Math.min(...margin)<1e-6)
    assert.ok(links.count>=4&&links.count<=38)
    for(let i=0;i<links.count;i++){
      links.getMatrixAt(i,transform)
      assert.ok(transform.elements.every(Number.isFinite))
      for(let j=0;j<3;j++)
        assert.ok(Math.abs(new Vector3().setFromMatrixColumn(transform,j).length()-.525)<1e-6)
    }
  }
  head.visible=false
  chains.update(head,pins,attackAt(menu(0)),0)
  assert.equal(chains.visible,false)
  chains.release()
})
test('occhi e denti rimangono dietro la pelle a ogni livello di dettaglio durante la minaccia incompiuta',async()=>{
  for(const level of [0,1,2]){
    const rig=await makeFace(level)
    for(const t of [7.89,8.15,8.22,8.35,8.7,9.4]){
      animate(rig,menu(t))
      assert.deepEqual(testSurface(rig),{})
    }
  }
})

import {lanes,RailTravel} from '../src/art/placePlan.ts'
import {trolley,latch,railEvents,offsets,radius,gauge,jointOrigin,jointSpacing} from '../src/art/rail.ts'
import {actor,actorViews} from '../tools/face-scan.ts'
import {inspectRods,segment} from '../tools/rail-contact.ts'
import {scanRig} from '../tools/rail-scan.ts'

test('Il posto vuoto · quattro catene riflesse saldate agli occhielli, passo e piano vicino',async t=>{
  const links=new ReflectedChain(),rig=await makeFace(1)
  const noop=()=>{}
  const pins=[0,1,2,3].map(i=>shackle(rig,i,{tube:noop,disc:noop,line:noop} as unknown as Ink))
  const profile=Array.from({length:20},(_,i)=>{
    const a=Math.PI*((i%10)/9+(i<10?-.5:.5))
    return new Vector3((i<10?.322:-.322)+.41*Math.cos(a),.41*Math.sin(a),0)
  })
  const rods=Array.from({length:links.count},()=>profile.map(v=>v.clone()))
  const centres=rods.map(()=>new Vector3())
  const local=new Matrix4(),world=new Matrix4(),rotation=new Euler()
  const point=new Vector3(),scale=new Vector3()
  let gap=Infinity,air=Infinity
  const e=actor('empty',14,32767,0).event!
  for(const reduced of [true,false])for(const direction of [-1,1])for(let n=0;n<=124;n++){
    const age=e.duration*n/124
    const pose=reflectionAt({...e,age,reduced,direction})
    links.draw(pins,pose.load)
    world.makeRotationFromEuler(rotation.set(pose.pitch,pose.yaw,pose.roll,'YXZ'))
      .scale(scale.set(-.904*pose.radius,pose.radius,pose.radius)).setPosition(pose.x,pose.y,pose.z)
    for(let i=0;i<links.count;i++){
      links.getMatrixAt(i,local)
      const centre=centres[i].setFromMatrixPosition(local)
      if(i%18===0)assert.ok(centre.distanceTo(point.fromArray(pins[i/18]))<1e-6)
      else assert.ok(Math.abs(centre.distanceTo(centres[i-1])-.145)<1e-6)
      const c=point.copy(centre).applyMatrix4(world)
      const bound=.83*.145*pose.radius
      air=Math.min(air,-c.z-bound)
      if(!n||n===124)assert.ok(c.y+bound< -3.72)
      if(!reduced&&direction>0&&n%4===0){
        profile.forEach((v,j)=>rods[i][j].copy(v).applyMatrix4(local))
        for(let j=0;j<i;j++){
          if(centre.distanceTo(centres[j])>.25)continue
          const a=rods[i],b=rods[j]
          for(let k=0;k<20;k++)for(let l=0;l<20;l++)gap=Math.min(gap,
            Math.sqrt(segment(a[k],a[(k+1)%20],b[l],b[(l+1)%20]))-.186*.145)
        }
      }
    }
  }
  links.dispose()
  links.geometry.dispose()
  if(!Array.isArray(links.material))links.material.dispose()
  rig.release()
  t.diagnostic(JSON.stringify({gap,air}))
  assert.ok(gap>0&&air>.055)
})

test('Ascensore, a modulo zero il vecchio cavo era dentro la piastra. Oggi è fuori',()=>{
  const cable=new Vector3(-5.1,-2.52,-12)
  const local=cable.clone().sub(new Vector3(-4.84,-2.52,-11.86)).applyAxisAngle(new Vector3(0,0,1),-.72)
  assert.ok(Math.abs(local.x+.19547)<.0001&&Math.abs(local.y-.17144)<.0001)
  assert.ok(Math.min(.64-Math.abs(local.x),.485-Math.abs(local.y),.28-Math.abs(local.z))>.1399)
  const sim=new Chains(),plate=new Matrix4()
  ;(sim.children[1] as InstancedMesh).getMatrixAt(2,plate)
  assert.ok(Math.abs(cable.clone().applyMatrix4(plate.clone().invert()).y)>.5)
  assert.ok(lanes[2].loY>cable.y)
  sim.release()
})

test('16 ruote in presa, sosta, rotazione inversa e istanti di attraversamento anche a frame irregolari',()=>{
  for(const period of [[1/60],[1/30],[.013,.028,.1,.2,.043]]){
    const train=new Chains(),rail=new RailTravel(),head=new Group()
    const wheels=train.children[4] as InstancedMesh
    const pins:P[]=[[-2.8,1,1],[2.8,1,1],[-2.8,-1,1],[2.8,-1,1]]
    const m=new Matrix4(),q=new Vector3()
    let count=0,time=0
    const spin0=lanes.map((_,k)=>trolley(k,0).spin)
    const crossed=new Array(8).fill(0)
    for(const direction of [1,-1]){
      for(let i=0;i<15;i++){
        const s=frame('play',i,i%2?7:0,time)
        let remaining=8
        while(remaining>1e-8){
          const step=Math.min(remaining,period[count++%period.length]*8)
          const dt=step/8
          time+=dt
          rail.speed=direction*8
          rail.advance(dt,rail.speed,1,1)
          remaining-=step
          head.position.set(0,0,-13)
          train.update(head,pins,attackAt(s),time,s,rail)
          assert.equal(wheels.count,16)
          for(let k=0;k<4;k++){
            const a=trolley(k,rail.distance),last=trolley(k,rail.previous)
            const ds=direction*step-(a.z-last.z)
            assert.ok(Math.abs(radius*a.up*(a.spin-last.spin)-ds)<1e-10)
            assert.equal(Math.sign(a.spin-last.spin),a.up*direction)
            for(let j=0;j<4;j++){
              wheels.getMatrixAt(k*4+j,m);q.setFromMatrixPosition(m)
              assert.ok(Math.abs(Math.abs(q.x-a.x)-gauge/2)<1e-6)
              assert.ok(Math.abs(q.z-a.z-offsets[j>>1])<1e-6)
              assert.ok(Math.abs(a.rail-q.y-a.up*(radius+.044))<1e-6)
              assert.ok(Math.abs(m.elements[6]-Math.sin(a.spin))<1e-6)
            }
          }
          for(const h of train.motion.hits){
            crossed[2*h.cart+h.axle]++
            const d=rail.distance-h.ago*rail.speed
            const f=(trolley(h.cart,d).z+offsets[h.axle]-jointOrigin-d)/jointSpacing
            assert.ok(Math.abs(f-Math.round(f))<.00001)
          }
        }
        rail.advance(0,15,.78,.85)
        const rest=railEvents(rail)
        assert.ok(!rest.speed&&!rest.hits.length)
      }
    }
    assert.deepEqual(crossed,new Array(8).fill(30))
    assert.ok(spin0.every((n,i)=>Math.abs(n-trolley(i,rail.distance).spin)<1e-8))
    train.release()
  }
})

test('la reazione alla dodicesima morte non sgancia la piastra, poi fermo unico persistente e ritorno',()=>{
  const s=frame('result',11,4095,3.49)
  assert.equal(latch(s).give,0)
  assert.equal(latch(actor('plate',11,4095,-.001)).stop,false)
  assert.equal(latch(actor('plate',11,4095,0)).give,1)
  assert.equal(latch(frame('play',12,4095,1)).give,1)
  assert.equal(latch(frame('ending',14,4095,23)).give,1)
  assert.equal(latch(frame('replay',14,4095,4)).give,0)
  const sim=new Chains(),head=new Group()
  const pins:P[]=[[-2.8,1,1],[2.8,1,1],[-2.8,-1,1],[2.8,-1,1]]
  const cues:string[]=[]
  for(let i=-16;i<=15;i++){
    const state=actor('plate',11,4095,i*.1)
    head.position.set(0,0,-13)
    sim.update(head,pins,attackAt(state),i*.1,state)
    if(sim.motion.bolt)cues.push('bullone')
    if(sim.motion.stop)cues.push('fermo')
  }
  assert.deepEqual(cues,['bullone','fermo'])
  sim.release()
})

test('il fermo S12 è saldato da faccia a faccia senza invadere il telaio o la piastra',()=>{
  const rig=new Chains(),head=new Group(),m=new Matrix4()
  const solids=rig.children[3] as InstancedMesh
  function box(id:number){
    solids.getMatrixAt(id,m)
    const p=new Vector3().setFromMatrixPosition(m)
    const r=new Vector3().setFromMatrixScale(m).multiplyScalar(.5)
    return {min:p.clone().sub(r),max:p.clone().add(r)}
  }
  for(let n=-480;n<=12;n++){
    const s=actor('plate',11,4095,n/240)
    rig.update(head,[],attackAt(s),n/240,s)
    const parts=[87,88,91,90,89].map(box)
    for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
      const a=parts[i],b=parts[j]
      const overlap=a.max.clone().min(b.max).sub(a.min.clone().max(b.min)).toArray().sort((x,y)=>x-y)
      assert.ok(overlap[0]<2e-6)
      if(j===i+1)assert.ok(overlap[0]>-2e-6&&overlap[1]>.01)
    }
    ;(rig.children[1] as InstancedMesh).getMatrixAt(1,m)
    const corner=new Vector3(.5,-.5,.5).applyMatrix4(m)
    const pad=parts[4]
    assert.ok(corner.x<=pad.min.x+2e-6)
    if(s.event!.age>=s.event!.impact)assert.ok(Math.abs(corner.x-pad.min.x)<2e-6&&Math.abs(corner.y-pad.min.y)<2e-6)
  }
  rig.release()
})

test('in apertura la ruota scuote il bullone e poi recupera il gioco, senza avanzare in pausa',()=>{
  const sim=new Chains(),rail=new RailTravel(),head=new Group(),m=new Matrix4()
  const stud=sim.children[2] as InstancedMesh
  const pose=(dt:number,reduced=false)=>{
    rail.advance(dt,1.8,1,1)
    const state={...menu(2.4),reduced}
    sim.update(head,[],attackAt(state),2.4,state,rail)
    stud.getMatrixAt(6,m)
    const home=trolley(1,rail.distance).z+.76
    return {spin:Math.atan2(m.elements[1],m.elements[0]),play:home-sim.stops[1].z}
  }
  let hit=false
  for(let i=0;i<240&&!hit;i++){
    pose(1/60)
    hit=sim.motion.hits.some(h=>h.cart===1)
  }
  assert.ok(hit)
  const first=pose(.008)
  assert.ok(first.spin>.095)
  assert.deepEqual(pose(0),first)
  assert.equal(sim.motion.hits.length,0)
  const second=pose(.05)
  assert.ok(second.play>.011&&second.play>first.play)
  assert.deepEqual(pose(0),second)
  assert.ok(Math.abs(pose(0,true).play)<1e-6)
  pose(.12)
  const quiet=pose(.1)
  assert.ok(quiet.spin===0&&Math.abs(quiet.play)<1e-6)
  sim.release()
})

test('nove contatti, centro degli occhielli vincolato e sei passi costanti anche durante la corsa obliqua',async()=>{
  const sim=await scanRig()
  for(const [kind,id,mask]of actorViews)for(const reduced of [true,false]){
    // Subdivision of the 200 ms interval at the steepest part of the attack.
    for(let i=-48;i<=48;i++){
      const s=actor(kind,id,mask,i/240,reduced)
      s.dt=1/240
      const points=sim.pose(s)
      for(let k=0;k<4;k++){
        assert.ok(points[k*7+6].distanceTo(sim.chains.stops[k])<.000005)
        for(let j=0;j<6;j++){
          const index=k*7+j
          assert.ok(Math.abs(points[index].distanceTo(points[index+1])-.525)<.000003)
        }
      }
    }
  }
  sim.release()
})

test('capsule del tondino, forcelle, perni e anelli adiacenti conservano un margine positivo',async()=>{
  const {frames,rows}=await inspectRods(60)
  assert.ok(frames>1400)
  assert.ok(rows.every(v=>v.margin>.002),JSON.stringify(rows[0]))
})

test('bassi al limite, catena sinistra di Bruno e caduta alla scelta di Alma senza ripiegamenti',async()=>{
  const rig=await scanRig()
  try{
    for(let i=0;i<120;i++){
      const delta=i/120
      for(const s of [frame('result',11,(29*2389)%32768,1+delta),actor('fall',14,511<<6,delta-.48)]){
        s.bass=1
        s.dt=[.1,.2,1/30,1/60][i%4]
        if(s.event)s.event={...s.event,direction:i%2?1:-1}
        const c=rig.pose(s)
        for(let k=0;k<4;k++){
          assert.ok(c[k*7].distanceTo(c[k*7+6])>.83)
          for(const row of rig.samples.slice(7*k,7*k+7))for(const p of row)
            assert.ok(Math.abs(p.x)<5.12&&p.z< -7.5&&p.y> -2.97&&p.y<3.85)
        }
      }
    }
  }finally{rig.release()}
})
