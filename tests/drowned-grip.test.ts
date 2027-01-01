import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {DataTexture,Mesh,Ray,Vector3} from 'three'
import {Contacts} from '../src/art/contacts'
import {DrownedGrip} from '../src/art/drownedGrip'
import {Gloves} from '../src/art/gloves'
import {shot} from '../src/art/cinema'
import type {WorldState} from '../src/world'

function setup(){
  const grain=new DataTexture()
  const gloves=new Gloves(grain),layer=new Contacts(grain)
  const grip=layer.children.find(o=>o instanceof DrownedGrip)!
  const draw=(t:number,reduced=false,aspect=16/9)=>{
    const s:WorldState={
      phase:t<0?'scare':'ending',time:t+2.42,progress:Math.max(t,0)/24,stage:13,
      shotAge:t,dt:1/60,reduced,hands:[],deaths:7,saves:7,cruelty:7,torn:[0,2,4,6,8,10,12],
      kick:0,bass:0,high:0,beat:0,quality:1,
      event:{kind:'double',age:2.42+t,impact:2.42,rush:.145,duration:2.42,final:true,
        stage:13,reduced,seed:1,direction:1,deaths:7,key:'neutral'},
    }
    gloves.draw(s,aspect,shot(s))
    layer.draw(s,aspect,gloves)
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

// Shoot orthographic rays from actual pad vertices against the submitted
// glove triangles. The rendered hand may be tilted and the cuff is rolled.
test('Neutral · dieci polpastrelli contro il guanto reale nella posa di tenuta',t=>{
  const {draw,grip,gloves,dispose}=setup()
  try{
    const g=gloves.geometry
    draw(.28)
    const a=g.attributes.position,index=g.index!
    const point=(j:number)=>new Vector3().fromBufferAttribute(a,index.getX(j))
    const wrist=[]
    for(let j=0;j<index.count;j+=3){
      const p=point(j),q=point(j+1),r=point(j+2)
      const ymin=Math.min(p.y,q.y,r.y),ymax=Math.max(p.y,q.y,r.y)
      if(ymax<-.27||ymin>-.096)continue
      wrist.push({p,q,r,ymin,ymax,xmin:Math.min(p.x,q.x,r.x),xmax:Math.max(p.x,q.x,r.x)})
    }
    const ray=new Ray(new Vector3(),new Vector3(0,0,-1)),hit=new Vector3()
    const hand=grip.geometry.attributes.position
    const width=[14,14,14,14,18],rows=22
    const base=hand.count/2-width.reduce((n,w)=>n+rows*w+1,0)
    let worst=0,poses=0
    for(const reduced of [false,true])for(const u of [.22,.28,.74,1.4,2.2]){
      draw(u,reduced)
      assert.ok(Math.abs(gloves.cuffs[0][0]+.396)<1e-8)
      for(const side of [0,1]){
        let start=base+side*hand.count/2
        for(const n of width){
          let gap=Infinity
          for(let j=start+16*n;j<start+rows*n;j++){
            const x=hand.getX(j),y=hand.getY(j)
            ray.origin.set(x,y,1)
            for(const tri of wrist){
              if(x<tri.xmin||x>tri.xmax||y<tri.ymin||y>tri.ymax)continue
              if(ray.intersectTriangle(tri.p,tri.q,tri.r,false,hit))gap=Math.min(gap,hand.getZ(j)-hit.z)
            }
          }
          assert.ok(Math.abs(gap)<.0015,'Scarto al polsino '+gap+' a '+u)
          worst=Math.max(worst,Math.abs(gap))
          poses++
          start+=rows*n+1
        }
      }
    }
    t.diagnostic(JSON.stringify({poses,worstProjectedGap:worst}))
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
