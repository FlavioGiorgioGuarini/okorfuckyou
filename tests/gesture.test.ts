import test from 'node:test'
import assert from 'node:assert/strict'
import { Gate, recognize, type Hand, type Point } from '../src/gesture'
import { cameraError } from '../src/tracking'

const pose = (gesture: Hand['gesture'], side: Hand['side'] = 'left'): Hand => {
  const x = side === 'left' ? .26 : .74
  const p = (dx: number,y: number): Point => ({x: x+dx,y,z: 0})
  const points = [p(0,.84),p(-.08,.77),p(-.12,.70),p(-.15,.62),p(-.18,.54)]
  for (const [i,dx] of [-.09,-.03,.03,.09].entries()) {
    const y = .53 + Math.abs(i-1)*.025
    points.push(p(dx,y),p(dx,y-.12),p(dx,y-.21),p(dx,y-.28))
    if (gesture === 'no' && i !== 1) points.splice(points.length-2,2,p(dx,y),p(dx,y+.08))
  }
  if (gesture === 'yes') points.splice(5,4,p(-.09,.55),p(-.11,.42),p(-.16,.45),p(-.18,.54))
  if (gesture === 'no') points[4] = p(-.04,.60)
  if (gesture === 'none') points[12] = p(0,.72)
  return {gesture,side,points}
}

const yes = pose('yes'), ok2 = pose('yes','right')
const no = pose('no'), no2 = pose('no','right')
const left = pose('open'), right = pose('open','right'), uncertain = pose('none','right')
const until = (gate: Gate,hands: Hand[], start: number,ms: number,pair = false) => {
  for (let t=start;t<start+ms;t+=50) assert.equal(gate.update(hands,t,pair).choice,undefined)
  return gate.update(hands,start+ms,pair)
}

test('cerchio e medio isolato in entrambi i lati, proporzioni e scala',()=>{
  for (const gesture of ['yes','no','open','none'] as const) {
    for (const aspect of [1,4/3,16/9]) for (const mirror of [1,-1]) {
      const points = pose(gesture).points.map(p=>({x:.5+mirror*(p.x-.26)*.55,y:p.y*aspect*.55,z:0}))
      assert.equal(recognize(points,aspect),gesture)
    }
  }
})

test('rigetta medio con pollice esteso, indice sollevato, dito troncato e falso contatto in profondità',()=>{
  const thumb = pose('no')
  thumb.points[4].x = .001
  assert.equal(recognize(thumb.points),'none')
  const victory = pose('no')
  victory.points.splice(5,4,...left.points.slice(5,9))
  assert.equal(recognize(victory.points),'none')
  const overlap = pose('yes')
  overlap.points[8].z = -.23
  assert.equal(recognize(overlap.points),'none')
  assert.equal(recognize(yes.points.slice(1)),'none')
  assert.equal(recognize(yes.points.map(p=>({...p,x:NaN}))),'none')
  assert.equal(recognize(yes.points.map(p=>({...p,y:p.y+1}))),'none')
  assert.equal(recognize(yes.points.map(p=>({...p,y:1-p.y}))),'none')
})

test('450 ms su una mano, 700 ms su due, anche con ordine alternato',()=>{
  assert.equal(until(new Gate(),[yes],0,450).choice,'yes')
  assert.equal(until(new Gate(),[no,right],0,450).choice,'no')
  assert.equal(until(new Gate(),[no,no2],0,700,true).choice,'no')
  const gate = new Gate()
  for (let t=0;t<700;t+=50) assert.equal(gate.update(t%100?[ok2,yes]:[yes,ok2],t,true).choice,undefined)
  assert.equal(gate.update([ok2,yes],700,true).choice,'yes')
})

test('nessun voto da timeout, fotogramma duplicato, segnale perso, mano sostituita, gesti ambigui o discordanti',()=>{
  for (const bad of [[],[yes,uncertain],[yes,no2],[yes,yes],[left],[left,right],[yes,right,no2]]) {
    const gate = new Gate()
    until(gate,[yes],0,400)
    for (let t=450;t<2000;t+=50) assert.equal(gate.update(bad,t,false).progress,0)
    assert.equal(gate.update([yes],2000,false).progress,0)
  }
  for (const t of [NaN,Infinity,-1,400,581,9000]) {
    const gate = new Gate()
    until(gate,[yes],0,400)
    assert.equal(gate.update([yes],t,false).progress,0)
  }
  const gate = new Gate()
  until(gate,[yes],0,400)
  assert.equal(gate.update([ok2],450,false).progress,0)
  assert.equal(gate.update([no2],500,false).progress,0)
})

test('coppia simultanea senza credito parziale se una mano si apre o sparisce',()=>{
  for (const bad of [[],[yes],[yes,right],[yes,no2],[yes,uncertain]]) {
    const gate = new Gate()
    until(gate,[yes,ok2],0,650,true)
    assert.equal(gate.update(bad,700,true).progress,0)
    assert.equal(until(gate,[yes,ok2],750,700,true).choice,'yes')
  }
})

test('rilascio visibile, mai sbloccato da perdita del segnale o dall’altra mano',()=>{
  const gate = new Gate()
  assert.equal(until(gate,[no],0,450).choice,'no')
  for (const [i,hands] of [[],[right],[uncertain],[yes]].entries()) {
    assert.equal(until(gate,hands,500+i*550,500).choice,undefined)
  }
  until(gate,[left],2700,150)
  assert.equal(until(gate,[yes,ok2],2900,700,true).choice,'yes')
  gate.reset(true)
  until(gate,[left],3700,150)
  assert.equal(until(gate,[no],3900,500).choice,undefined)
  until(gate,[left,right],4500,150)
  assert.equal(until(gate,[no],4700,450).choice,'no')
})

test('calibrazione continua di entrambe le mani e soglia personale di distanza',()=>{
  const gate = new Gate()
  for (let t=0;t<650;t+=50) assert.ok(!gate.calibrate([left,right],t).ready)
  assert.equal(gate.calibrate([right],650).progress,0)
  for (let t=700;t<1350;t+=50) assert.ok(!gate.calibrate([left,right],t).ready)
  assert.equal(gate.calibrate([left,right],1350).ready,true)
  const tiny = pose('yes')
  tiny.points.forEach(p=>{p.y*=.2})
  assert.equal(until(gate,[tiny],1400,600).progress,0)
})

test('messaggi permessi e indisponibilità senza esporre diagnostica privata',()=>{
  assert.match(cameraError({name:'NotAllowedError'}),/Consenti/)
  assert.match(cameraError({name:'NotFoundError'}),/Nessuna/)
  assert.match(cameraError({name:'NotReadableError'}),/occupata/)
  assert.doesNotMatch(cameraError(new Error('private data')),/private data/)
})

test('il segnale di rilascio indica il lato corretto e richiede il palmo che ha votato',()=>{
  for (const [vote,wrong,correct,side] of [[yes,right,left,'sinistra'],[no2,left,right,'destra']] as const){
    const gate=new Gate()
    assert.ok(until(gate,[vote],0,450).choice)
    assert.ok(until(gate,[wrong],500,200).hint.endsWith(side))
    assert.equal(until(gate,[correct],750,150).hint,'Pronto')
  }
})
