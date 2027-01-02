import test from 'node:test'
import assert from 'node:assert/strict'
import { cameraHands, Gate, recognize, type Hand, type Point } from '../src/gesture'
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

// Mirror the actual palm geometry along with the model's label. Keep a
// constant physical aspect ratio before cameraHands mirrors the 640×480 feed.
function filmed(gesture:'yes'|'open',...labels:('Left'|'Right')[]) {
  const raw=labels.map((label,i)=>pose(gesture).points.map(p=>({
    x:(i?.42:.58)+(p.x-.26)*.65*(label==='Left'?1:-1),y:p.y*.65*4/3,z:p.z*.65,
  })))
  const hands=cameraHands(raw,640,480,labels.map(categoryName=>[{categoryName,score:.99}]))
  assert.deepEqual(hands.map(h=>[h.side,h.anatomy,h.face,h.gesture]),
    labels.map((label,i)=>[i?'right':'left',label,'palm',gesture]))
  return hands
}

test('nello stesso lato la mano opposta non eredita i 400 ms di conferma',()=>{
  const gate=new Gate(),first=filmed('yes','Left'),other=filmed('yes','Right')
  until(gate,first,0,400)
  const swapped=gate.update(other,450,false)
  assert.equal(swapped.choice,undefined)
  assert.equal(swapped.progress,0)
  assert.equal(until(gate,other,500,400).choice,'yes')
})

test('il palmo opposto sullo stesso lato non sblocca il voto, quello di ritorno sì',()=>{
  const gate=new Gate(),first=filmed('yes','Left')
  assert.equal(until(gate,first,0,450).choice,'yes')
  until(gate,filmed('open','Right'),500,150)
  assert.equal(until(gate,first,700,450).choice,undefined)
  until(gate,filmed('open','Left'),1200,150)
  assert.equal(until(gate,first,1400,450).choice,'yes')
})

test('lo scambio di posizione fra due OK interrompe la conferma simultanea',()=>{
  const gate=new Gate(),first=filmed('yes','Left','Right'),crossed=filmed('yes','Right','Left')
  until(gate,first,0,650,true)
  const swapped=gate.update(crossed,700,true)
  assert.equal(swapped.choice,undefined)
  assert.equal(swapped.progress,0)
  assert.equal(until(gate,crossed,750,650,true).choice,'yes')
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

test('dopo lo skip a due mani occorrono entrambi i palmi anche se si è entrati con un solo OK',()=>{
  for (const [menu,open,held] of [[yes,left,no2],[ok2,right,no]]) {
    const gate = new Gate()
    assert.equal(until(gate,[menu],0,450).choice,'yes')
    gate.resetAfterSkip()
    assert.equal(until(gate,[open],2000,200).hint,'Riapri entrambi i palmi')
    assert.equal(until(gate,[open,held],2250,500).progress,0)
    gate.reset(true) // Blocco del replay o pausa
    until(gate,[left,right],2800,100)
    gate.update([],2950,false)
    assert.equal(until(gate,[open,held],3000,500).progress,0)
    assert.equal(until(gate,[left,right],3550,130).hint,'Pronto')
    assert.equal(until(gate,[menu],3700,450).choice,'yes')
  }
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

test('calibrazione e cambio del formato non accreditano i fotogrammi della geometria precedente',()=>{
  const sensor = (h:Hand,aspect:number,factor=.5):Hand=>({
    ...h,aspect,points:h.points.map(({x,y,z})=>({
      x:.5+(x-.5)*factor,y:.5+(y-.5)*aspect*factor,z:z*factor,
    })),
  })
  const gate = new Gate()
  const wide = [sensor(left,16/9), sensor(right,16/9)]
  for(let t=0;t<=650;t+=50) assert.equal(gate.calibrate(wide,t).ready,t===650)
  const vertical = [sensor(yes,9/16)]
  // Same physical hand even though its measured height in normalized Y has shrunk.
  until(gate,vertical,700,400)
  const changed = [sensor(yes,16/9)]
  assert.equal(gate.update(changed,1150,false).progress,0)
  assert.equal(gate.update(vertical,1200,false).progress,0)
  assert.equal(until(gate,vertical,1250,400).choice,'yes')
  gate.reset()
  assert.equal(until(gate,[sensor(yes,16/9,.16)],2000,600).progress,0)
})

test('rigetta punti incompleti, non numerici o coincidenti anche con una classificazione dichiarata',()=>{
  for (const bad of [
    {...yes,points:yes.points.slice(1)},
    {...yes,points:yes.points.map(p=>({...p,z:NaN}))},
    {...yes,points:yes.points.map(()=>yes.points[0])},
    {...yes,aspect:0}, {...yes,aspect:Infinity},
  ]) {
    const gate = new Gate()
    until(gate,[yes],0,400)
    assert.equal(gate.update([bad],450,false).progress,0)
    assert.equal(gate.update([yes],500,false).progress,0)
    assert.equal(gate.calibrate([{...bad,gesture:'open'},right],550).progress,0)
  }
  const collapsed = pose('no')
  collapsed.points[16] = collapsed.points[15]
  assert.equal(recognize(collapsed.points),'none')
  assert.equal(until(new Gate(),[yes,{...yes,side:'right'}],0,850,true).progress,0)
})

test('né un gesto interrotto dalla pausa né una mano di rilascio che cambia lato possono confermare',()=>{
  const gate = new Gate()
  until(gate,[yes],0,400)
  gate.reset(true)
  assert.equal(until(gate,[yes],450,550).progress,0)
  gate.update([left],1050,false)
  gate.update([left],1150,false)
  gate.update([right],1200,false)
  assert.equal(until(gate,[yes],1250,500).progress,0)
  until(gate,[left],1800,150)
  assert.equal(until(gate,[no],2000,450).choice,'no')
})

test('un timestamp duplicato o in ritardo scarta la conferma in corso',()=>{
  const gate = new Gate()
  until(gate,[yes],100,400)
  for(const time of [500,420,430,480,500,550]) assert.equal(gate.update([yes],time,false).progress,0)
  assert.equal(until(gate,[yes],600,400).choice,'yes')
})

test('l’assenza prolungata della mano suggerisce luce frontale e non fa avanzare il voto',()=>{
  const gate = new Gate()
  assert.match(gate.calibrate([],0).hint,/luce/)
  until(gate,[yes],50,400)
  const missing=until(gate,[],500,2000)
  assert.equal(missing.progress,0)
  assert.match(missing.hint,/Illumina/)
  assert.equal(gate.update([yes],2550,false).progress,0)
  assert.equal(gate.update([],2600,false).hint,'Mani fuori campo')
})
test('un altro palmo non sblocca la scelta interrotta da una pausa',()=>{
  const gate=new Gate()
  until(gate,[yes],0,400)
  gate.reset(true)
  gate.reset(true)
  assert.notEqual(until(gate,[right],1200,150).hint,'Pronto')
  assert.equal(until(gate,[yes],1400,450).choice,undefined)
  until(gate,[left],1900,150)
  assert.equal(until(gate,[yes],2100,450).choice,'yes')
})

test('Palmo, dorso e pugno a entrambi i lati. Il pugno non vota e non sblocca un verdetto',()=>{
  const front=pose('open'),closed=pose('no')
  const base=closed.points[9]
  closed.points[11]={...base}
  closed.points[12]={...base,y:base.y+.08}
  for(const name of ['Left','Right']){
    const labels=[[{categoryName:name,score:.96}]]
    const [open]=cameraHands([front.points],1,1,labels)
    const [back]=cameraHands([front.points.map(p=>({...p,x:.52-p.x}))],1,1,labels)
    assert.equal(open.gesture,'open')
    assert.equal(back.gesture,'open')
    assert.equal(open.face,name==='Left'?'palm':'back')
    assert.notEqual(open.face,back.face)
    const [fist]=cameraHands([closed.points],1,1,labels)
    assert.equal(fist.fist,true)
    assert.equal(fist.gesture,'none')
    const gate=new Gate()
    assert.equal(until(gate,[fist],0,900).choice,undefined)
    assert.equal(until(gate,[open],1000,900).choice,undefined)
    assert.equal(until(gate,[no],2000,450).choice,'no')
    assert.equal(until(gate,[fist],2600,900).choice,undefined)
    assert.equal(until(gate,[no],3600,900).choice,undefined)
  }
})
