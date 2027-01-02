import {test,after} from 'node:test'
import {mkdirSync,writeFileSync} from 'node:fs'
import {Trestles,shellPoint} from '../src/art/trestles'
import {lanes,RailTravel} from '../src/art/placePlan'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Matrix4,Vector3,type BufferGeometry} from 'three'
import {Corridor} from '../src/art/corridor'
import {atDoor,roomAt,slotOf} from '../src/art/route'
import {Machinery,servicePose} from '../src/art/places'
import {lampShade,places,recallItem,roomPose,wardMask} from '../src/art/placePlan'
import {Chains,mounts} from '../src/art/chains'
import {attackAt} from '../src/art/attack'
import {shot} from '../src/art/cinema'
import {grainTexture,type P} from '../src/art/ink'
import {frame} from '../tools/face-scan'
import {scanRig,rigFrames} from '../tools/rail-scan'
import {plan} from '../src/events'
import {activate,draw} from '../src/campaign'
import {people,resolve} from '../src/story'

const count=15
const all=32767
const noise=grainTexture()

test('il conteggio dei cartellini conserva la singola vittima e l’ultimo nome',()=>{
  const ids=new Set<string>()
  for(let mask=0;mask<=all;mask++){
    const torn:number[]=[]
    for(let i=0;i<count;i++)if(mask&(1<<i))torn.push(i)
    assert.equal(wardMask(torn),mask)
    const s={phase:'ending' as const,torn,deaths:torn.length,time:9}
    const expected=mask===0||mask===all?-1:31-Math.clz32(mask)
    assert.equal(recallItem(s),expected)
    assert.equal(recallItem({...s,time:5.99}),-1)
    assert.equal(recallItem({...s,time:12}),-1)
    if(expected>=0)ids.add(atDoor(expected)?'tunnel':places[roomAt(expected)].prop)
  }
  assert.equal(ids.size,count)
  assert.equal(new Set(places.map(p=>p.lamp.join(','))).size,14)
})
const rig=()=>{
  const corridor=new Corridor(noise)
  const machinery=corridor.children.find(p=>p instanceof Machinery)
  const row=corridor.children.find(p=>p instanceof InstancedMesh)
  assert.ok(machinery instanceof Machinery&&row instanceof InstancedMesh)
  return {corridor,machinery,row}
}

test('volumi reali delle piastre inclinate, ruote e due profili a T dentro le quattro corsie riservate',()=>{
  const c=new Chains(),head=new Group()
  const roots:P[]=[[-2,1,1],[2,1,1],[-2,-1,.95],[2,-1,.95]]
  const history=people.slice(0,12).map((p,i)=>resolve(i,p.yesSaves?'no':'yes'))
  const plate=plan(history,'passage',false).queue.find(e=>e.event?.kind==='plate')!.event!
  const m=new Matrix4(),v=new Vector3(),travel=new RailTravel()
  const clear=lanes.map(()=>({gap:Infinity,time:0,z:0,pose:0,id:0}))
  let samples=0
  for(let i=0;i<=36;i++){
    const age=i*plate.duration/36,s=frame('result',11,all,age)
    s.phase='scare'
    s.event={...plate,age}
    head.position.set(0,0,-13)
    travel.advance(i===0?0:plate.duration/36,6.34,1,1)
    c.update(head,roots,attackAt(s),s.time,s,travel)
    const seated=[false,false,false,false]
    for(const obj of c.children.slice(1) as InstancedMesh[]){
      const p=obj.geometry.attributes.position
      for(let j=0;j<obj.count;j++){
        obj.getMatrixAt(j,m)
        for(let vertex=0;vertex<p.count;vertex++){
          v.fromBufferAttribute(p,vertex).applyMatrix4(m)
          const x=Math.abs(v.x)
          assert.ok(x>=3.76&&x<=5.4)
          assert.ok(v.y>=1.85&&v.y<=3.56||v.y>=-2.5&&v.y<=-.81)
          const cart=(v.y>0?0:2)+(v.x>0?1:0)
          const {bearing,up}=lanes[cart]
          const axial=up*(bearing-v.y)
          // Rail shoulder fishplates reach the bearing plane alongside the
          // narrow shoe. Test their inner edge as a distinct separating axis.
          const lateral=obj===c.children[3]?Math.abs(m.elements[12]-lanes[cart].x)-Math.abs(m.elements[0])*.5-.248:-Infinity
          const gap=Math.max(axial,Math.min(lateral,axial+.097))
          if(obj===c.children[3]&&m.elements[10]>30&&m.elements[0]>.53){
            if(Math.abs(gap)<2e-6)seated[cart]=true
            assert.ok(gap>=-2e-6)
          }else if(gap<clear[cart].gap){
            clear[cart]={gap,time:age,z:v.z,pose:travel.distance,id:vertex+1000*j+1000000*c.children.indexOf(obj)}
          }
          samples++
        }
      }
    }
    assert.ok(seated.every(Boolean))
  }
  for(const [cart,data] of clear.entries()){
    assert.ok(data.gap>.002,JSON.stringify({cart,data}))
    // All four rigid tracks have the same section for all fourteen bays.
    for(let i=0;i<count;i++)measure(i,cart,'carrello-appoggio',data.time,data.z,data.gap,data.pose,data.id)
  }
  assert.equal(mounts.length,4)
  assert.ok(samples>50000)
  c.release()
})

type Guard={stage:number,room:string,cart:number,part:string,time:number,z:number,margin:number,penetration:number,pose:number,vertex:number}
const records=new Map<string, Guard>()
function measure(stage:number,cart:number,part:string,time:number,z:number,margin:number,pose:number,vertex:number){
  const key=stage+'/'+cart+'/'+part
  const was=records.get(key)
  if(!was||margin<was.margin)records.set(key,{stage,room:people[stage].place,cart,part,time,z,margin,penetration:Math.max(0,-margin),pose,vertex})
}
type Inspect={wrong:number,label:string,triangles:number,stage?:number,time?:number,position?:number,part?:string}
function inspect(g:BufferGeometry,transform:Matrix4,modular:boolean,stats:Inspect){
  const pos=g.attributes.position
  const p=new Vector3()
  const gaps=[Infinity,Infinity,Infinity,Infinity],ids=[0,0,0,0],depths=[0,0,0,0]
  // Swept volume over every longitudinal placement of a repeating module.
  // Non-repeating instruments are measured at their actual projected depth.
  for(let i=0;i<g.drawRange.count;i+=3){
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,maxDepth=-Infinity
    for(let j=0;j<3;j++){
      p.fromBufferAttribute(pos,i+j).applyMatrix4(transform)
      x0=Math.min(x0,p.x);x1=Math.max(x1,p.x)
      y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)
      maxDepth=Math.max(maxDepth,-p.z)
    }
    for(let n=0;n<lanes.length;n++){
      const l=lanes[n],gap=Math.max(x0-l.hiX,l.loX-x1,y0-l.hiY,l.loY-y1)
      if(gap<gaps[n]){gaps[n]=gap;ids[n]=i;depths[n]=-maxDepth}
    }
    const a=Math.max(0,x0,-x1),b=Math.max(-x0,x1)
    const track=a<=5.4&&b>=3.76&&(y1>=1.85&&y0<=3.56||y1>=-2.5&&y0<=-.81)
    const d=modular?11:maxDepth
    const blocked=a<=.5*d&&y0<.328*d&&y1> -.239*d
    // Continuous corridor reserved for all 28 links. S9 first becomes
    // reachable in the ninth room. Side instruments stay in front of it.
    const crown=roomAt(stats.stage??0)<8?3.5:3.85
    const chain=modular?a<5.12&&y1> -2.97&&y0<crown:maxDepth>7.5
    if(track||blocked||chain||![x0,x1,y0,y1,maxDepth].every(Number.isFinite)){
      stats.wrong++
      if(!stats.label)stats.label=JSON.stringify({track,blocked,chain,a,b,y0,y1,maxDepth,i})
    }
    stats.triangles++
  }
  if(stats.stage!==undefined)for(let k=0;k<4;k++){
    measure(stats.stage,k,stats.part??'pareti',stats.time??0,depths[k],gaps[k],stats.position??0,ids[k])
  }
}

test('gallerie e parapetti liberi davanti ai quattro carrelli anche alla massima compressione',()=>{
  const {corridor,row}=rig()
  const stats:Inspect={wrong:0,label:'',triangles:0}
  const matrix=new Matrix4()
  for(let i=0;i<count;i++){
    const s=frame('play',i,0,2)
    corridor.draw(s,720)
    // All intervals scale monotonically outwards from the origin. At these
    // lower bounds the centre lane is narrowest over the whole passage.
    stats.stage=i
    inspect(row.geometry,matrix.makeScale(.746,.887,1),true,stats)
    assert.equal(stats.wrong,0,people[i].place+' '+stats.label)
  }
  assert.ok(stats.triangles>25000)
  corridor.release()
})

test('28 azioni fisiche a pose campionate, distinte e senza compenetrazione delle guide di scorrimento',()=>{
  const {corridor,machinery}=rig()
  const stats:Inspect={wrong:0,label:'',triangles:0}
  const signatures=new Set<string>()
  for(let i=0;i<count;i++)for(const mask of [0,all]){
    if(atDoor(i))continue // The mobile station has its own articulated cart.
    const signature:number[]=[]
    for(let tick=-1;tick<=210;tick++){
      const t=tick<0?-1:tick/60
      const s=frame(t<0?'play':'result',i,mask,t<0?2:t)
      corridor.draw(s,720)
      assert.ok(machinery.visible)
      machinery.updateMatrixWorld()
      Object.assign(stats,{stage:i,time:t,position:corridor.travel,part:mask?'morte':'salvataggio'})
      inspect(machinery.geometry,machinery.matrixWorld,false,stats)
      assert.equal(stats.wrong,0,people[i].place+' '+t+' '+stats.label)
      const g=machinery.geometry
      if(!mask){
        for(let v=0;v<g.drawRange.count;v+=3)assert.ok(g.attributes.paint.getX(v)>=0)
      }
      let code=0
      for(const attr of [g.attributes.position,g.attributes.paint]){
        for(let j=0;j<g.drawRange.count*attr.itemSize;j++)code=Math.imul(code,31)+Math.round(attr.array[j]*1000)|0
      }
      signature.push(code)
    }
    signatures.add(signature.join(','))
  }
  assert.equal(signatures.size,28)
  corridor.release()
})

test('i quindici oggetti tornano in Neutral, riflesso invertito del nome e nessun oggetto in Pacifist',()=>{
  const {corridor,machinery}=rig()
  const stats:Inspect={wrong:0,label:'',triangles:0}
  for(let i=0;i<count;i++)for(const t of [6.15,7,10.93,11.58,18.86,21,23.7]){
    const s=frame('ending',14,1<<i,t)
    corridor.draw(s,720,shot(s))
    Object.assign(stats,{stage:i,time:t,position:corridor.travel,part:t<12?'oggetto Neutral':'nome Neutral'})
    machinery.updateMatrixWorld()
    inspect(machinery.geometry,machinery.matrixWorld,false,stats)
    assert.equal(stats.wrong,0,stats.label)
    assert.ok(machinery.visible&&machinery.geometry.drawRange.count>0)
    assert.equal(roomPose(s).last,i)
    if(t<12)assert.equal(servicePose(s).index,i)
    corridor.draw(frame('ending',14,0,t),720)
    assert.equal(machinery.visible,false)
  }
  corridor.release()
})

test('la luce cala senza sovraesposizione, incluso il raccordo dell’ultimo colpo',()=>{
  const history=people.map((p,i)=>resolve(i,p.yesSaves?'yes':'no'))
  for(const reduced of [true,false]){
    const event=plan(history,'entry',reduced).queue.find(c=>c.event?.kind==='palms')!.event!
    assert.equal(lampShade(event),0)
    const hit=lampShade({...event,age:event.impact})
    assert.equal(hit,reduced?.23:1)
    assert.equal(lampShade({...event,age:event.impact+3}),0)
    assert.ok(lampShade({...event,age:event.impact+.012})>hit*.999)
  }
})
test('gli appoggi finiscono sulle facce reali delle rotaie e della volta, inclusa la corona inclinata',()=>{
  const rig=new Trestles(noise),travel=new RailTravel()
  const epsilon=2e-6
  let worst=0,minSpan=Infinity,anchors=0
  for(let stage=0;stage<14;stage++)for(const shrink of [.746,1,1.276]){
    const edge=Array.from({length:places[stage].sides},(_,j)=>shellPoint(stage,j,0))
    travel.distance=0
    travel.speed=8
    for(let i=0;i<32;i++){
      travel.advance(i===0?0:1/32,8,shrink,shrink)
      rig.draw(stage,travel)
      const g=rig.geometry,p=g.attributes.position
      assert.equal(g.drawRange.count%(36*5),0)
      for(let j=0;j<g.drawRange.count;j+=36*5){
        const lane=(p.getY(j)>0?0:2)+(p.getX(j)>0?1:0)
        const {x,y,up,bearing}=lanes[lane]
        const z=p.getZ(j)+.251
        // Every pedestal spans precisely the distance that separates the
        // shoe from the moving shell. No post ever enters a running channel.
        let error=0,clearance=Infinity
        for(let l=j;l<j+180;l++){
          const px=p.getX(l),py=p.getY(l)
          const gap=up*(py-bearing)
          clearance=Math.min(clearance,gap)
          if(l<j+36)assert.ok(Math.abs(px-x)<.27)
          if(l<j+36&&gap<.05)error=Math.max(error,Math.abs(py-(y+up*.831)))
          if(l>=j+174){
            let height=-3.584*travel.vertical
            if(up>0){
              height=-Infinity
              for(let a=0;a<edge.length;a++){
                const v=edge[a],w=edge[(a+1)%edge.length]
                const f=(px/travel.width-v[0])/(w[0]-v[0])
                if(f>=0&&f<=1)height=Math.max(height,(v[1]+(w[1]-v[1])*f)*travel.vertical)
              }
            }
            error=Math.max(error,Math.abs(height-py))
            minSpan=Math.min(minSpan,gap-.261)
          }
        }
        measure(stage,lane,'appoggio',i/32,z,epsilon-error,travel.distance,j)
        assert.ok(clearance> -epsilon)
        assert.ok(error<epsilon,JSON.stringify({error,stage,lane,shrink,z}))
        assert.ok(z+.298<=travel.module&&z-.298>=travel.module-32)
        anchors++;worst=Math.max(worst,error)
      }
    }
  }
  assert.ok(minSpan>.18&&anchors>30000)
  if(process.env.QA_PLACES_LOG)console.log({anchors,minSpan,worst})
  rig.geometry.dispose();rig.material.dispose()
})

test('unica corsa continua con pausa e inversione, indipendente dal passo anche durante il riciclo',()=>{
  const run=(steps:number[])=>{
    const rail=new RailTravel()
    let crossings=0
    for(const [target,interval] of [[6.4,6],[1.63,2],[0,2],[-8.23,11],[4.2,2]]){
      let t=0,j=0
      while(t<interval){
        const dt=Math.min(steps[j++%steps.length],interval-t)
        const from=rail.distance
        rail.advance(dt,target,.6,.81)
        assert.ok(rail.module>=0&&rail.module<8&&rail.previous===from)
        crossings+=Math.abs(Math.floor(from/8)-Math.floor(rail.distance/8))
        t+=dt
      }
      const {distance,speed,module}=rail
      rail.advance(0,0,1,1)
      assert.ok(rail.distance===distance&&rail.previous===distance&&rail.speed===speed&&rail.module===module)
    }
    assert.ok(crossings>12)
    return rail.distance
  }
  const exact=run([30])
  for(const dt of [[1/30],[1/60],[.12,.01,.2,.08,.173,.1,1/144]])
    assert.ok(Math.abs(run(dt)-exact)<2e-10)
})

after(()=>{
  if(!process.env.QA_PLACES_LOG)return
  const path='test-results/120'
  mkdirSync(path,{recursive:true})
  const data=Array.from(records.values()).sort((a,b)=>a.margin-b.margin)
  writeFileSync(path+'/rail-clearance.json',JSON.stringify(data,null,2))
  for(const part of new Set(data.map(d=>d.part))){
    const rows=data.filter(d=>d.part===part)
    const {room,cart,margin}=rows[0]
    console.log(JSON.stringify({part,rows:rows.length,room,cart,margin}))
  }
})
test('la campata intera lascia liberi i tiranti e i piedritti, anche con la sezione schiacciata',()=>{
  const {corridor,row}=rig()
  for(let stage=0;stage<count;stage++){
    corridor.draw(frame('play',stage,0,2),720)
    const p=row.geometry.attributes.position
    let clearance=Infinity
    // First and second support in a bay. They are locked to the same phase
    // as all scene geometry. Sweep the entire range of possible wall widths.
    for(let i=0;i<row.geometry.drawRange.count;i+=3){
      const x0=Math.min(p.getX(i),p.getX(i+1),p.getX(i+2))
      const x1=Math.max(p.getX(i),p.getX(i+1),p.getX(i+2))
      const min=Math.max(0,x0,-x1),max=Math.max(-x0,x1)
      const y0=Math.min(p.getY(i),p.getY(i+1),p.getY(i+2))
      const y1=Math.max(p.getY(i),p.getY(i+1),p.getY(i+2))
      const z0=Math.min(p.getZ(i),p.getZ(i+1),p.getZ(i+2))
      const z1=Math.max(p.getZ(i),p.getZ(i+1),p.getZ(i+2))
      // Longitudinal wall faces are the supports' intentional bearing planes.
      if(z1-z0>7.99995&&((y1<=-3.58399)||(y0>3&&min===0)))continue
      if(y1<=-3.584||y0>=-1.87&&y1<=2.75)continue
      if(min*.746>5.032||max*1.276<4.308)continue
      if(z1-z0>7.99995&&y0>3)continue
      const gap=Math.min(...[-2,-6].map(z=>Math.max(z0-z-.298,z-z1-.298)))
      clearance=Math.min(clearance,gap)
      assert.ok(gap>0,JSON.stringify({stage,i,x0,x1,y0,y1,z0,z1}))
    }
    assert.ok(clearance>0)
  }
  corridor.release()
})
test('maglie e occhielli nel volume libero e lontani da ogni piedritto anche negli assalti',async()=>{
  const rig=await scanRig()
  let frames=0,worst=Infinity
  try{
    for(const s of rigFrames(60)){
      const rendered=rig.pose(s)
      frames++
      for(let j=0;j<rendered.length;j++){
        let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z=-Infinity
        for(const v of rig.samples[j]){
          x0=Math.min(x0,v.x);x1=Math.max(x1,v.x)
          y0=Math.min(y0,v.y);y1=Math.max(y1,v.y)
          z=Math.max(z,v.z)
        }
        const limit=roomAt(s.stage)<8?3.5:3.85
        assert.ok(x0>=-5.12&&x1<=5.12&&y0>=-2.97&&y1<=limit&&z< -7.5)
        for(let i=0;i<4;i++){
          const {x,bearing,up}=lanes[i]
          const gap=Math.max(x0-x-.362,x-.362-x1,up>0?bearing-y1:y0-bearing)
          const time=s.shotAge??s.time
          measure(s.stage,i,'maglia-appoggio',time,z,gap,rig.rail.distance,j)
          worst=Math.min(worst,gap)
          assert.ok(gap>.002)
        }
      }
    }
    assert.ok(frames>1000)
    if(process.env.QA_PLACES_LOG)console.log({frames,worst})
  }finally{rig.release()}
})
test('pompa · il cartellino del rotore resta nella corrente solo quando Lia non porta già il proprio',t=>{
  const original=draw(0,0n)
  t.after(()=>activate(original))
  for(const lia of [false,true]){
    const ids=original.map(id=>id==='V071'&&!lia?'V072':id)
    activate(ids)
    const {corridor,machinery}=rig()
    const p=new Vector3()
    for(const reduced of [true,false])for(const t of [2.4,2.95,3.2,3.48]){
      const s=frame('result',slotOf(10),1<<slotOf(10),t)
      s.reduced=reduced
      corridor.draw(s,720)
      machinery.updateMatrixWorld()
      const g=machinery.geometry
      const water=-3.72*corridor.rail.vertical
      let low=Infinity,high=-Infinity
      for(let i=0;i<g.drawRange.count;i++){
        p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(machinery.matrixWorld)
        if(Math.abs(p.x-.04)>.155||Math.abs(p.z+6.3)>.129)continue
        low=Math.min(low,p.y);high=Math.max(high,p.y)
      }
      if(lia)assert.equal(low,Infinity,'secondo cartellino nella pompa')
      else assert.ok(low<water&&high>water)
      const previous=corridor.travel
      s.dt=0
      const buffer=g.attributes.position.array.slice(0,g.drawRange.count*3)
      corridor.draw(s,720)
      assert.equal(corridor.travel,previous)
      assert.deepEqual(g.attributes.position.array.slice(0,g.drawRange.count*3),buffer)
    }
    corridor.release()
  }
})

test('Le tre camere del primo reparto lasciano libero il volume dei loro macchinari',t=>{
  const original=draw(0,0n)
  t.after(()=>activate(original))
  const {corridor,machinery}=rig()
  t.after(()=>corridor.release())
  for(const id of ['V001','V004','V005','V006','V001']){
    const ids=original.slice()
    ids[0]=id
    activate(ids)
    for(const phase of ['play','result'] as const)for(const dead of [0,1]){
      const s=frame(phase,0,dead,1.21)
      corridor.draw(s,720)
      assert.equal(machinery.visible,id==='V001',id)
    }
  }
})
