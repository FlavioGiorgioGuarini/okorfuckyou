import test from 'node:test'
import {Box3,BufferAttribute,Vector3} from 'three'
import assert from 'node:assert/strict'
import {Gloves,glovePose,rigGlove,contactPose,gloveSlots,gloveScale} from '../src/art/gloves'
import {shot} from '../src/art/cinema'
import {grainTexture,sub} from '../src/art/ink'
import type {Hand} from '../src/gesture'

function pose(gesture:Hand["gesture"],side:Hand["side"]):Hand{
  const x=side==='left'?.22:.78
  const p=(dx:number,y:number)=>({x:x+dx*(side==='left'?1:-1),y,z:0})
  const points=[p(0,.84),p(-.08,.77),p(-.12,.70),p(-.15,.62),p(-.18,.54)]
  for(const [i,dx] of [-.09,-.03,.03,.09].entries()){
    const y=.53+Math.abs(i-1)*.025
    points.push(p(dx,y),p(dx,y-.12),p(dx,y-.21),p(dx,y-.28))
    if(gesture==='no'&&i!==1)points.splice(points.length-2,2,p(dx,y),p(dx,y+.08))
  }
  if(gesture==='yes')points.splice(5,4,p(-.09,.55),p(-.11,.42),p(-.16,.45),p(-.18,.54))
  if(gesture==='no')points[4]=p(-.04,.60)
  return {gesture,side,points}
}

function fist(side:Hand['side'],face:'palm'|'back'):Hand{
  const hand=pose('no',side)
  hand.face=face
  hand.gesture='none'
  hand.fist=true
  const p=hand.points
  p[11]={...p[9]}
  p[12]={...p[9],y:p[9].y+.08}
  if(face==='palm')for(const point of p)point.x=2*p[0].x-point.x
  return hand
}

test('pugno e medio separati, il pollice si appoggia sul lato del palmo anche mostrando il dorso',()=>{
  for(const side of ['left','right'] as const)for(const face of ['palm','back'] as const){
    const dir=side==='left'?-1:1
    const raw=glovePose(fist(side,face),16/9,dir,0)
    const rig=rigGlove(raw,16/9,-dir,'fist')
    const depth=face==='palm'?1:-1
    for(const i of [5,9,13,17]){
      assert.ok(depth*(rig[i+1][2]-rig[i][2])>.02)
      assert.ok(rig[i+3][1]<rig[i+1][1])
    }
    assert.ok(depth*(rig[4][2]-rig[8][2])>.028)
    assert.ok(rig[4][1]>rig[8][1]&&rig[4][1]<rig[6][1])
    assert.ok(Math.abs(rig[4][0]-rig[8][0])<.018)
    assert.ok(rig[12][1]<rig[9][1]-.02)
    // Occluded tips still contribute to the flexion of their own ray.
    raw[12][1]=raw[9][1]-.012
    const moved=rigGlove(raw,16/9,-dir,'fist')
    assert.notDeepEqual(moved[12],rig[12])
    for(const i of [4,8,16,20])assert.deepEqual(moved[i],rig[i])
  }
})

test('menu e gioco senza guanti fittizi, posa ferma e perdita del segnale immediata',()=>{
  const noise=grainTexture(),gloves=new Gloves(noise)
  const g=gloves.geometry
  const draw=(hands:Hand[],dt=1/60,phase:'menu'|'calibration'|'play'='menu')=>
    gloves.draw({deaths:0,phase,time:0,dt,reduced:false,hands,introId:0},16/9)
  const left=pose('open','left'),right=pose('open','right'),half=g.index!.count/2
  try{
    draw([],1/60,'calibration')
    assert.equal(gloves.visible,false)
    draw([right])
    assert.equal(gloves.visible,true)
    assert.deepEqual(g.drawRange,{start:half,count:half})
    const attribute=g.getAttribute('position')
    assert.ok(attribute instanceof BufferAttribute)
    const position=attribute.array.slice()
    const version=attribute.version
    for(let i=0;i<30;i++)draw([structuredClone(right)])
    draw([],1/30)
    assert.equal(gloves.visible,false)
    assert.deepEqual(gloves.cuffs,[[0,0,0],[0,0,0]])
    assert.deepEqual(g.getAttribute('position').array,position)
    assert.equal(attribute.version,version)
    draw([right])
    assert.equal(gloves.visible,true)
    draw([],.081)
    assert.equal(gloves.visible,false)
    draw([left])
    assert.deepEqual(g.drawRange,{start:0,count:half})
    draw([left,right])
    assert.deepEqual(g.drawRange,{start:0,count:2*half})
    draw([],0,'play')
    assert.equal(gloves.visible,false)
    draw([left],1/30,'play')
    assert.deepEqual(g.drawRange,{start:0,count:half})
    draw([],1/30,'play')
    assert.equal(gloves.visible,false)
    draw([],.06,'play')
    assert.equal(gloves.visible,false)
  }finally{g.dispose();gloves.material.dispose();noise.dispose()}
})

test('le mani incrociate conservano la propria mesh, nessun clone al passaggio al centro',()=>{
  const left=pose('open','right'),right=pose('open','left')
  left.anatomy='Left';right.anatomy='Right'
  const before=structuredClone([left,right])
  const slots=gloveSlots([right,left],[undefined,undefined])
  assert.deepEqual(slots,[left,right])
  assert.deepEqual(gloveSlots([left,right],slots),slots)
  assert.deepEqual(gloveSlots([left],slots),[left,undefined])
  assert.deepEqual(gloveSlots([left,left],slots),[left,undefined])
  const unlabeled={...left,anatomy:undefined}
  assert.deepEqual(gloveSlots([unlabeled],slots),[unlabeled,undefined])
  const lost=structuredClone(right)
  lost.points[16]={...lost.points[15]}
  assert.deepEqual(gloveSlots([left,lost],slots),[left,undefined])
  assert.deepEqual(gloveSlots([lost],slots),[undefined,undefined])
  assert.deepEqual([left,right],before)
  const noise=grainTexture(),gloves=new Gloves(noise)
  try{
    const draw=(hands:Hand[])=>gloves.draw({deaths:0,phase:'menu',time:0,dt:1/60,reduced:false,hands,introId:0},16/9)
    draw([right,left])
    assert.ok(gloves.cuffs[0][0]>0 && gloves.cuffs[1][0]<0)
    draw([left])
    assert.equal(gloves.geometry.drawRange.start,0)
    assert.equal(gloves.geometry.drawRange.count,gloves.geometry.index!.count/2)
    assert.deepEqual(gloves.cuffs[1],[0,0,0])
  }finally{gloves.geometry.dispose();gloves.material.dispose();noise.dispose()}
})

test('le dimensioni apparenti seguono il palmo, indipendenti dalla chiusura delle dita',()=>{
  const open=pose('open','left'),closed=fist('left','back')
  assert.equal(gloveScale(open),gloveScale(closed))
  const smaller=structuredClone(open)
  for(const p of smaller.points){p.x*=.4;p.y*=.4}
  assert.ok(gloveScale(smaller)<gloveScale(open))
})

test('le normali parziali e complete corrispondono al calcolo di Three.js',()=>{
  const noise=grainTexture(),gloves=new Gloves(noise)
  const g=gloves.geometry
  try{
    const left=pose('yes','left'),right=pose('no','right')
    for(const hands of [[left],[right],[pose('open','left'),pose('open','right')]]){
      gloves.draw({deaths:1,phase:'menu',time:0,dt:.1,reduced:true,hands,introId:0},16/9)
      const partial=g.getAttribute('normal').array.slice()
      g.computeVertexNormals()
      assert.deepEqual(partial,g.getAttribute('normal').array)
    }
  }finally{g.dispose();gloves.material.dispose();noise.dispose()}
})

test('due guanti chiusi e orientati, senza bordi liberi o vertici isolati',()=>{
  const noise=grainTexture(),gloves=new Gloves(noise)
  const g=gloves.geometry
  try{
    const n=g.getAttribute('position').count
    const index=g.index!.array
    assert.ok(index.length/3<=11000)
    const parents=Array.from({length:n},(_,i)=>i)
    function root(v:number):number{
      return parents[v]===v?v:(parents[v]=root(parents[v]))
    }
    const edges=new Map<number,number>()
    for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
      const a=index[i+k],b=index[i+(k+1)%3]
      assert.ok(a<n&&a!==b)
      parents[root(a)]=root(b)
      const key=a*n+b
      assert.ok(!edges.has(key))
      edges.set(key,b*n+a)
    }
    const parts=new Map<number,number>()
    for(let i=0;i<n;i++)parts.set(root(i),(parts.get(root(i))??0)+6)
    for(const [key,back] of edges){
      assert.equal(edges.get(back),key)
      const id=root(key%n)
      parts.set(id,parts.get(id)!-1)
    }
    // Six times the Euler characteristic of each component, since 3F=2E.
    assert.deepEqual([...parts.values()],[12,12])
  }finally{g.dispose();gloves.material.dispose();noise.dispose()}
})

test('in movimento rimangono stabili cuciture, macchie e topologia',()=>{
  const noise=grainTexture(),gloves=new Gloves(noise)
  const g=gloves.geometry
  const bindings=[g.index!,...['restUV','paint','tailor'].map(k=>g.getAttribute(k))]
  const initial=bindings.map(a=>a.array.slice())
  try{
    for(const gesture of ['none','open','yes','no'] as const){
      const hands=gesture==='none'?[]:[pose(gesture,'left'),pose(gesture,'right')]
      const snapshot=structuredClone(hands)
      for(let deaths=0;deaths<=15;deaths++){
        gloves.draw({deaths,phase:'play',time:deaths,dt:1/30,reduced:false,hands,introId:0},16/9)
        const normal=g.getAttribute('normal')
        assert.ok(g.getAttribute('position').array.every(Number.isFinite))
        for(let i=0;i<normal.count;i++){
          const length=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))
          assert.ok(Math.abs(length-1)<1e-5,gesture+' '+i)
        }
      }
      assert.deepEqual(snapshot,hands)
      bindings.forEach((v,i)=>assert.deepEqual(v.array,initial[i]))
    }
  }finally{g.dispose();gloves.material.dispose();noise.dispose()}
})

test('il pollice chiude il cerchio solo con OK e appoggia sul pugno con il medio',()=>{
  for(const side of ['left','right'] as const)for(const aspect of [4/3,16/9,2.2]){
    const rig=(gesture:Hand['gesture'])=>rigGlove(glovePose(pose(gesture,side),aspect,side==='left'?-1:1,0),aspect)
    const ok=rig('yes'),no=rig('no')
    assert.ok(Math.abs(Math.hypot(...sub(ok[4],ok[8]))-.03)<.0005)
    assert.ok(no[4][2]-no[8][2]>.028)
    for(const i of [8,16,20])assert.ok(no[12][1]-no[i][1]>.145)
  }
})

// A single Vector3 per indexed vertex. Shared vertices (including edges)
// identify neighbours by reference, not by comparing deformed coordinates.
class Face {
  readonly box=new Box3()
  readonly normal=new Vector3()
  readonly edges=[new Vector3(),new Vector3(),new Vector3()]
  readonly vertices:Vector3[]
  readonly id:number
  constructor(id:number,a:Vector3,b:Vector3,c:Vector3){
    this.vertices=[a,b,c]
    this.id=id
  }
  update(){
    const v=this.vertices
    this.box.setFromPoints(v)
    for(let i=0;i<3;i++)this.edges[i].subVectors(v[(i+1)%3],v[i])
    this.normal.crossVectors(this.edges[0],this.edges[1])
    if(!(this.normal.lengthSq()>0))throw Error('Triangolo degenere '+this.id)
    return this
  }
}

const axis=new Vector3()
function separated(a:Face,b:Face,n:Vector3){
  const [p,q,r]=a.vertices,[s,t,u]=b.vertices
  const x=p.dot(n),y=q.dot(n),z=r.dot(n),i=s.dot(n),j=t.dot(n),k=u.dot(n)
  return Math.max(x,y,z)<Math.min(i,j,k)||Math.max(i,j,k)<Math.min(x,y,z)
}

// Separating axis test, including the in-plane edge normals for coplanar faces.
function intersects(a:Face,b:Face){
  for(const p of a.vertices)if(b.vertices.includes(p))return false
  if(separated(a,b,a.normal)||separated(a,b,b.normal))return false
  for(const e of a.edges)for(const f of b.edges)if(separated(a,b,axis.crossVectors(e,f)))return false
  for(const f of [a,b])for(const e of f.edges)if(separated(a,b,axis.crossVectors(f.normal,e)))return false
  return true
}

function collisions(faces:Face[]){
  for(const f of faces)f.update()
  faces.sort((a,b)=>a.box.min.y-b.box.min.y)
  const hits:number[][]=[]
  for(let i=0;i<faces.length;i++){
    const a=faces[i],bounds=a.box
    for(let j=i+1;j<faces.length;j++){
      const b=faces[j]
      if(b.box.min.y>bounds.max.y)break
      if(bounds.intersectsBox(b.box)&&intersects(a,b))hits.push([a.id,b.id])
    }
  }
  return hits
}

test('Il controllo riconosce attraversamenti e sovrapposizioni complanari, esclude adiacenze e falsi positivi dei volumi',()=>{
  const v=(x:number,y:number,z=0)=>new Vector3(x,y,z)
  const p=v(0,0),q=v(1,0),a=new Face(0,p,q,v(0,1))
  assert.equal(collisions([a,new Face(1,v(.2,.2,-1),v(.2,.2,1),v(.6,.2))]).length,1)
  assert.equal(collisions([a,new Face(1,v(.3,.1),v(.6,.1),v(.3,.5))]).length,1)
  assert.equal(collisions([a,new Face(1,q,p,v(0,-1))]).length,0)
  assert.equal(collisions([a,new Face(1,v(.9,.9),v(.9,.3),v(.3,.9))]).length,0)
})

test('Autointersezioni dei due guanti indicizzati, pugno, palmo e dorso, inversione del gesto, riacquisizione e presa sul labbro',()=>{
  const noise=grainTexture(),gloves=new Gloves(noise)
  const g=gloves.geometry,pos=g.getAttribute('position'),idx=g.index!.array
  try{
    const points=Array.from({length:pos.count},()=>new Vector3())
    const sides:Face[][]=[[],[]]
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2]
      const side=Number(a>=pos.count/2)
      assert.ok(Number(b>=pos.count/2)===side&&Number(c>=pos.count/2)===side)
      sides[side].push(new Face(i/3,points[a],points[b],points[c]))
    }
    assert.equal(sides[0].length,sides[1].length)
    assert.ok(sides[0].length>0)
    const failures:string[]=[]
    type Pose=Hand['gesture']|'palm'|'back'
    function inspect(gesture:Pose,frame=0,from?:Pose){
      const hands=gesture==='none'?[]:gesture==='palm'||gesture==='back'?[fist('left',gesture),fist('right',gesture)]:
        [pose(gesture,'left'),pose(gesture,'right')]
      gloves.draw({deaths:0,phase:'play',time:0,dt:frame?(gesture==='none'?1/90:1/60):.5,reduced:false,hands,introId:0},16/9)
      for(let j=0;j<points.length;j++)points[j].fromBufferAttribute(pos,j)
      for(const [side,faces] of sides.entries()){
        const hits=collisions(faces)
        if(hits.length)failures.push((frame?from+'→'+gesture+' '+frame:gesture)+' '+(side?'destra':'sinistra')+
          ' · '+hits.length+' coppie, prime facce '+JSON.stringify(hits.slice(0,4)))
      }
    }
    inspect('open')
    inspect('palm')
    inspect('back')
    for(const [from,to] of [['yes','no'],['no','yes'],['none','yes'],['yes','none'],
      ['palm','back'],['back','open'],['open','back'],['back','no']] as const){
      inspect(from)
      for(let frame=1;frame<=6;frame++)inspect(to,frame,from)
    }
    // Real mesh on both sides of the final pull, including departure.
    for(const t of [-2,-1.47,-1.09,-.42,-.01,.31,.89,1.48,1.79,2.4,3.3,4.2,5.17]){
      const age=t+2.28
      const event={key:'test',kind:'reverse',age,impact:2.28,duration:2.28,final:true,
        stage:14,deaths:15,seed:.42,rush:.138,direction:-1,reduced:false} as const
      gloves.draw({deaths:15,phase:t<0?'scare':'ending',time:age,dt:.5,reduced:false,hands:[],introId:0,event},16/9)
      for(let j=0;j<points.length;j++)points[j].fromBufferAttribute(pos,j)
      for(const [side,faces] of sides.entries()){
        const hits=collisions(faces)
        if(hits.length)failures.push('presa '+t+' lato '+side+' '+hits.length+' '+JSON.stringify(hits.slice(0,3)))
      }
    }
    // The projected order of the four fingers flips when the tracked
    // palm turns into the scripted grip. Inspect full triangles on the way
    // in and out, even when the last input still has a closed fist.
    for(const [kind,impact,rush,deaths,poses] of [
      ['palms',2.26,.118,0,[-.07,0,.61,1.3,1.65,2.2,8.9,12.1,18.9,20.2]],
      ['double',2.42,.145,7,[-.39,-.32,-.21,0,2.6,4.2,4.7,5.2]],
      ['reverse',2.28,.138,15,[-1.43,-1,-.48,.5,4.2,5.2,7.5,12.1]],
    ] as const)for(const gesture of ['open','yes','no'] as const){
      const hands=[pose(gesture,'left'),pose(gesture,'right')]
      for(const t of poses){
        const age=t+impact
        const event=t>=6?undefined:{key:'test',kind,age,impact,duration:impact,final:true,
          stage:14,deaths,seed:.42,rush,direction:-1,reduced:false}
        const s={deaths,phase:t<0?'scare':'ending',time:age,dt:.5,reduced:false,hands,introId:0,
          progress:Math.max(0,t)/24,event,torn:Array.from({length:deaths},(_,i)=>i)} as const
        gloves.draw(s,16/9,shot(s))
        for(let j=0;j<points.length;j++)points[j].fromBufferAttribute(pos,j)
        for(const [side,faces] of sides.entries()){
          const hits=collisions(faces)
          if(hits.length)failures.push([kind,t,gesture,side,hits.length].join(' '))
        }
      }
    }
    assert.deepEqual(failures,[])
  }finally{g.dispose();gloves.material.dispose();noise.dispose()}
})

test('Presa sul labbro · lunghezze e svincolo delle falangi su entrambi i lati',()=>{
  for(const soft of [true,false])for(const dir of [-1,1]){
    const measures=(t:number)=>{
      const p=contactPose(dir,t+2.28,t,soft)
      return p.flatMap((v,i)=>i%4===0?[]:[Math.hypot(...sub(v,p[i+1]))])
    }
    const before=measures(-2.28)
    assert.equal(before.length,15)
    for(let i=0;i<460;i++){
      const m=measures(i/60-2.28)
      assert.ok(m.every((v,j)=>Math.abs(v-before[j])<1e-6&&v>.02))
    }
  }
})
