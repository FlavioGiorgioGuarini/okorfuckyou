import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Box3,DataTexture,Mesh,Vector3} from 'three'
import {Contacts} from '../src/art/contacts'
import {DrownedGrip} from '../src/art/drownedGrip'
import {Gloves} from '../src/art/gloves'
import {LastPane,SunkenHand} from '../src/art/lastPane'
import {recoilDuration} from '../src/events'
import {shot} from '../src/art/cinema'
import type {WorldState} from '../src/world'

function setup(){
  const grain=new DataTexture()
  const gloves=new Gloves(grain),layer=new Contacts(grain)
  const grip=layer.children.find(o=>o instanceof DrownedGrip)!
  const draw=(t:number,reduced=false,aspect=16/9,almaAlive=false)=>{
    const s:WorldState={
      phase:t<0?'scare':'ending',time:t+2.42,progress:Math.max(t,0)/24,stage:14,
      shotAge:t,dt:1/60,reduced,hands:[],deaths:7,saves:8,cruelty:7,torn:[0,2,4,6,8,10,almaAlive?13:14],
      kick:0,bass:0,high:0,beat:0,quality:1,
      event:t>=6?undefined:{kind:'double',almaAlive,age:2.42+t,impact:2.42,rush:.145,duration:2.42,final:true,
        stage:14,reduced,seed:1,direction:1,deaths:7,key:'neutral'},
    }
    gloves.draw(s,aspect,shot(s))
    layer.draw(s,aspect,gloves)
    return s
  }
  const dispose=()=>{
    for(const root of [gloves,layer])root.traverse(m=>{
      if(m instanceof Mesh){m.geometry.dispose();m.material.dispose()}
    })
    grain.dispose()
  }
  return {draw,grip,gloves,layer,dispose}
}

test('Neutral · due mani chiuse e indicizzate, stessa topologia in avvicinamento, presa e distacco',()=>{
  const {draw,grip,layer,dispose}=setup()
  try{
    const g=grip.geometry,index=g.index!,coords=g.attributes.position
    assert.ok(coords.count<5000&&index.count/3<10000)
    const edges=new Map<number,number>()
    for(let i=0;i<index.count;i+=3)for(let k=0;k<3;k++){
      const a=index.getX(i+k),b=index.getX(i+(k+1)%3)
      assert.ok(a!==b&&Math.floor(2*a/coords.count)===Math.floor(2*b/coords.count))
      const key=Math.min(a,b)*coords.count+Math.max(a,b)
      const prev=edges.get(key)
      if(prev===undefined)edges.set(key,a)
      else{
        assert.equal(prev,b)
        edges.set(key,-1)
      }
    }
    assert.ok([...edges.values()].every(v=>v===-1))
    assert.equal(coords.count-edges.size+index.count/3,4)
    for(const reduced of [false,true]){
      for(const t of [-.105,0,.08,.28,.74,1.4,1.73,2.32,2.61,3.12]){
        draw(t,reduced)
        assert.ok(layer.visible&&grip.visible)
        assert.equal(g.index,index)
        assert.equal(g.attributes.position,coords)
        const n=g.attributes.normal
        for(let i=0;i<n.count;i++){
          if(!Number.isFinite(coords.getX(i)+coords.getY(i)+coords.getZ(i)))assert.fail('Posizione non finita')
          if(!(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.999))assert.fail('Normale nulla')
        }
      }
      draw(3.9,reduced)
      assert.equal(grip.visible,false)
    }
  }finally{dispose()}
})

test('La conta · ritardo della seconda mano in 7A, riflesso e ritiro dell’impronta in 7B',()=>{
  const {draw,grip,layer,dispose}=setup()
  try{
    const trace=layer.children.find(o=>o instanceof LastPane)!
    const sunken=layer.children.find(o=>o instanceof SunkenHand)!
    for(const reduced of [true,false]){
      draw(-1.25,reduced)
      assert.ok(sunken.visible&&layer.visible&&!grip.visible)
      assert.ok(!trace.visible)
      draw(-1.25,reduced,16/9,true)
      assert.ok(!sunken.visible&&!grip.visible)
      draw(0,reduced,16/9,true)
      const p=grip.geometry.attributes.position
      const first=p.array.slice()
      draw(0,reduced)
      assert.deepEqual(p.array.slice(0,first.length/2),first.slice(0,first.length/2))
      assert.notDeepEqual(p.array.slice(first.length/2),first.slice(first.length/2))
      draw(19.9,reduced,16/9,true)
      assert.ok(!trace.visible)
      draw(19.9,reduced)
      assert.ok(trace.visible&&layer.visible&&trace.material.uniforms.handTrace.value===1)
      draw(22,reduced)
      const fading=trace.material.uniforms.handTrace.value
      assert.ok(fading>0&&fading<1)
      draw(23.98,reduced)
      assert.equal(trace.material.uniforms.handTrace.value,0)
    }
  }finally{dispose()}
})

test('Il posto vuoto · la condensa compare dopo l’urto e si richiude nella calma',()=>{
  const {draw,layer,dispose}=setup()
  try{
    const trace=layer.children.find(o=>o instanceof LastPane)!
    const s={...draw(-1),deaths:15,saves:0}
    const step=(u:number,calm=false)=>{
      trace.draw({...s,event:{...s.event!,kind:calm?'calm':'empty',age:calm?u:1.75+u,
        impact:calm?Infinity:1.75,duration:calm?1.35:1.75+recoilDuration}},16/9)
      return trace.material.uniforms.wet.value
    }
    assert.equal(step(0),0)
    assert.equal(step(.25),1)
    assert.equal(step(recoilDuration),step(0,true))
    assert.ok(step(.7,true)>0&&step(.7,true)<1)
    assert.equal(step(1.35,true),0)
    trace.draw({...s,event:undefined},16/9)
    assert.ok(!trace.visible)
  }finally{dispose()}
})

// The pulse of the wet cuff is smaller than the space between neighbouring
// samples. Compare projected triangle edges as well as both sets of vertices.
class Patch{
  readonly n=new Vector3()
  readonly edges=[new Vector3(),new Vector3(),new Vector3()]
  readonly box=new Box3()
  seen=-1
  constructor(readonly p:Vector3[],readonly pad=-1){}
  update(){
    this.box.setFromPoints(this.p)
    for(let i=0;i<3;i++)this.edges[i].subVectors(this.p[(i+1)%3],this.p[i])
    this.n.crossVectors(this.edges[0],this.edges[1])
    if(!(this.n.lengthSq()>0))assert.fail('Faccia degenere')
  }
}
function polygons(m:Mesh,pads=false){
  const g=m.geometry
  const p=Array.from({length:g.attributes.position.count},()=>new Vector3())
  const index=g.index!
  const tag=new Int8Array(p.length).fill(-1)
  if(pads){
    const digits=[14,14,14,14,18],rows=22
    const base=p.length/2-digits.reduce((n,w)=>n+rows*w+1,0)
    for(const side of [0,1]){
      let start=base+side*p.length/2
      digits.forEach((width,i)=>{
        const end=start+rows*width+1
        tag.fill(i+side*5,start+width*14,end)
        start=end
      })
    }
  }
  const faces=Array.from({length:index.count/3},(_,i)=>{
    const a=index.getX(3*i),b=index.getX(3*i+1),c=index.getX(3*i+2)
    return new Patch([p[a],p[b],p[c]],Math.min(tag[a],tag[b],tag[c]))
  })
  return ()=>{
    for(let i=0;i<p.length;i++)p[i].fromBufferAttribute(g.attributes.position,i)
    for(const f of faces)f.update()
    return faces
  }
}

// Test all separating axes, including the coplanar case. The meshes have
// disjoint indices so there is no shared-edge exemption between the two.
const axis=new Vector3()
function overlap(a:Patch,b:Patch){
  const separates=(d:Vector3)=>{
    const ax=a.p[0].dot(d),ay=a.p[1].dot(d),az=a.p[2].dot(d)
    const bx=b.p[0].dot(d),by=b.p[1].dot(d),bz=b.p[2].dot(d)
    return Math.max(ax,ay,az)<Math.min(bx,by,bz)||Math.max(bx,by,bz)<Math.min(ax,ay,az)
  }
  if(separates(a.n)||separates(b.n))return false
  for(const e of a.edges)for(const f of b.edges)if(separates(axis.crossVectors(e,f)))return false
  for(const e of a.edges)if(separates(axis.crossVectors(e,a.n)))return false
  for(const e of b.edges)if(separates(axis.crossVectors(e,b.n)))return false
  return true
}

function overVertex(p:Vector3,f:Patch,sign:number){
  const a=f.p[0],u=f.edges[0],v=f.edges[2]
  const x=p.x-a.x,y=p.y-a.y
  const det=-f.n.z
  const s=(x*v.y-y*v.x)/det,t=(y*u.x-x*u.y)/det
  if(!(s>=0&&t<=0&&s-t<=1))return Infinity
  return sign*(p.z-a.z-s*u.z-t*v.z)
}
// The difference in Z is affine on the intersection polygon, so the
// minimum is attained at a vertex of either face or an edge crossing.
function clearance(a:Patch,b:Patch){
  let low=Infinity
  for(let i=0;i<3;i++){
    low=Math.min(low,overVertex(a.p[i],b,1),overVertex(b.p[i],a,-1))
    const p=a.p[i],u=a.edges[i]
    for(let j=0;j<3;j++){
      const q=b.p[j],v=b.edges[j],x=q.x-p.x,y=q.y-p.y
      const det=u.x*v.y-u.y*v.x
      if(det===0)continue
      const s=(x*v.y-y*v.x)/det,t=(x*u.y-y*u.x)/det
      if(s>=0&&s<=1&&t>=0&&t<=1)low=Math.min(low,p.z+s*u.z-q.z-t*v.z)
    }
  }
  return low
}

test('Neutral · braccia e guanti separati per tutta la presa e dieci polpastrelli aderenti al tessuto',t=>{
  const {draw,grip,gloves,dispose}=setup()
  try{
    const hands=polygons(grip,true),sleeve=polygons(gloves)
    const grid=new Map<number,Patch[]>()
    const tile=(x:number)=>Math.floor(x*43)
    let low=Infinity,high=-Infinity,poses=0,touches=0,stamp=0
    for(const reduced of [false,true])for(const almaAlive of [false,true]){
      const lead=reduced?[-.55,-.33,-.18]:[-.14,-.095,-.056]
      for(const u of [...lead,-.018,0,.07,.12,.17,.22,.28,.325,.396,.5,.74,1.4,2.2,2.35,2.42,2.65,2.91,3.21,3.65]){
        draw(u,reduced,16/9,almaAlive)
        const hold=u>=(almaAlive?.5:.17)&&u<=2.2
        const gaps=new Float64Array(10).fill(Infinity)
        for(const v of grid.values())v.length=0
        for(const f of sleeve()){
          const {min,max}=f.box
          for(let x=tile(min.x);x<=tile(max.x);x++)for(let y=tile(min.y);y<=tile(max.y);y++){
            const id=x+256*y
            if(!grid.has(id))grid.set(id,[])
            grid.get(id)!.push(f)
          }
        }
        for(const p of hands()){
          const {min,max}=p.box
          stamp++
          for(let x=tile(min.x);x<=tile(max.x);x++)for(let y=tile(min.y);y<=tile(max.y);y++){
            const candidates=grid.get(x+256*y)
            if(!candidates)continue
            for(const q of candidates){
              if(q.seen===stamp)continue
              q.seen=stamp
              const box=q.box
              if(min.x>box.max.x||max.x<box.min.x||min.y>box.max.y||max.y<box.min.y)continue
              if(min.z<=box.max.z&&max.z>=box.min.z&&overlap(p,q))
                assert.fail('Intersezione guanto e braccio a '+u+' s')
              if(hold&&p.pad>=0&&min.z-box.max.z<gaps[p.pad])
                gaps[p.pad]=Math.min(gaps[p.pad],clearance(p,q))
            }
          }
        }
        poses++
        if(hold)for(const gap of gaps){
          assert.ok(gap>0&&gap<.001,'Scarto al polsino '+gap+' a '+u)
          high=Math.max(high,gap);low=Math.min(low,gap);touches++
        }
      }
    }
    t.diagnostic(JSON.stringify({poses,touches,minProjectedGap:low,maxProjectedGap:high}))
  }finally{dispose()}
})

test('Neutral · la presa non accumula una seconda interpolazione dopo pausa, cambio di formato o replay',()=>{
  const {draw,grip,dispose}=setup()
  try{
    const p=grip.geometry.attributes.position
    draw(.28,true)
    const still=p.array.slice()
    draw(1.63,true)
    assert.deepEqual(p.array,still)
    draw(3.9)
    draw(.28,true,1.03)
    const offset=.396-.37*1.03
    for(let j=0;j<p.count;j++){
      const dx=j<p.count/2?offset:-offset
      if(Math.abs(p.getX(j)-still[3*j]-dx)>2e-6)assert.fail('Traslazione del polso incoerente')
    }
    draw(.28,true)
    assert.deepEqual(p.array,still)
  }finally{dispose()}
})
