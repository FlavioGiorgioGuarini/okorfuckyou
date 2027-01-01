import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Matrix4,Vector3} from 'three'
import {animate,frame,makeFace,testSurface} from '../tools/face-scan.ts'
import {attackAt,StrikeClock} from '../src/art/attack.ts'
import {Chains,hang,travelLimit} from '../src/art/chains.ts'
import type {P} from '../src/art/ink.ts'

const menu=(t:number)=>frame('entry',0,0,t)
test('rincorsa, urto e ritorno nel menu a 30 e 60 fps',()=>{
  for(const fps of [30,60]){
    const clock=new StrikeClock(),hits:number[]=[]
    for(let i=0;i<30*fps;i++){
      const s=menu(i/fps)
      const {impact,pose}=clock.sample(s)
      if(impact)hits.push(i/fps)
      assert.equal(clock.sample(s).impact,0)
      assert.ok(pose.taut>=0&&pose.taut<=1&&pose.drive<=1)
    }
    assert.equal(hits.length,2)
    for(const [i,t] of hits.entries())assert.ok(Math.abs(t-(8.22+16.73*i))<=1/fps)
  }
  assert.ok(attackAt(menu(7.7)).drive<0)
  assert.equal(attackAt(menu(8.22)).taut,1)
  assert.equal(attackAt(menu(10.5)).drive,0)
})
test('un salto del clock, il cambio di scena e gli effetti ridotti non generano colpi tardivi',()=>{
  const clock=new StrikeClock()
  clock.sample(menu(7.89))
  assert.equal(clock.sample(menu(8.25)).impact,0)
  clock.sample(frame('play',0,0,9.49))
  const verdict=clock.sample(frame('result',0,0,0))
  assert.equal(verdict.impact,0)
  assert.ok(verdict.pose.drive>.5)
  assert.equal(clock.sample(frame('result',0,0,.49)).pose.drive,0)
  for(const t of [8.2,8.22,8.25]){
    const {pose,impact}=clock.sample({...menu(t),reduced:true})
    assert.equal(impact,0)
    assert.equal(pose.drive,0)
    assert.equal(pose.bite,0)
  }
})
test('la condanna a due mani è più violenta, il salvataggio non avvia un attacco',()=>{
  const single=attackAt(frame('result',0,1,1.04))
  const pair=attackAt(frame('result',3,16383,.69))
  assert.ok(pair.taut>single.taut&&single.taut>0)
  assert.equal(attackAt(frame('result',3,0,.69)).taut,0)
  assert.equal(attackAt(frame('intro',0,0,8.22)).strength,0)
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
      return travelLimit(p,i)-p.z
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
test('occhi e denti rimangono dietro la pelle a ogni livello di dettaglio durante lo scatto',async()=>{
  for(const level of [0,1,2]){
    const rig=await makeFace(level)
    for(const t of [7.89,8.15,8.22,8.35,8.7,9.4]){
      animate(rig,menu(t))
      assert.deepEqual(testSurface(rig),{})
    }
  }
})
