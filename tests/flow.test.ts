import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {Flow,sides,stations} from '../src/art/flow'

test('Getti · seguono il corpo solo alla sorgente, si separano e si esauriscono a 30/60/120 Hz',()=>{
  const flow=new Flow(),g=flow.geometry,site=new Vector3(),avg=new Vector3(),v=new Vector3()
  const ring=(first:number)=>{
    avg.setScalar(0)
    for(let i=first;i<first+sides;i++)avg.add(v.fromBufferAttribute(g.attributes.position,i))
    return avg.divideScalar(sides)
  }
  try{
    for(const hz of [30,60,120]){
      flow.clearHistory()
      assert.equal(g.drawRange.count,0)
      for(let i=0;i<=1.5*hz;i++){
        const t=i/hz
        site.set(hz/100+t,1.7-t*.5,.33-t)
        flow.draw(t,site,0,1,1,false,0)
        const count:number=g.drawRange.count
        assert.ok(count>=0&&count<=g.index!.count)
        if(t===.1){
          assert.ok(count>0)
          assert.ok(ring(0).distanceTo(site)<.00001)
          const head=ring((stations-1)*sides),angle=1
          assert.ok(Math.abs(head.x-(hz/100+.38*Math.sin(angle)))<.00001)
          assert.ok(Math.abs(head.z-(.33+.38*Math.cos(angle)))<.00001)
        }
      }
      assert.equal(g.drawRange.count,0)
      for(const attr of [g.attributes.position,g.attributes.normal])assert.ok(attr.array.every(Number.isFinite))
    }
  }finally{flow.dispose()}
})

test('Un cambio di direzione dopo il distacco modifica solo il getto nuovo',()=>{
  const moving=new Flow(),fixed=new Flow(),origin=new Vector3(1,1.3,1)
  try{
    for(const f of [moving,fixed])f.draw(0,origin,0,1,1,false,0)
    moving.draw(.1,origin,1.5,1,1,false,0,.38)
    fixed.draw(.1,origin,0,1,1,false,0)
    const a=new Vector3(),b=new Vector3()
    const delta=(i:number)=>a.fromBufferAttribute(moving.geometry.attributes.position,i)
      .distanceTo(b.fromBufferAttribute(fixed.geometry.attributes.position,i))
    assert.ok(delta((stations-1)*sides)<.00001)
    assert.ok(delta(Math.floor(stations*.4)*sides)>.024)
  }finally{moving.dispose();fixed.dispose()}
})

test('Il profilo resta ortogonale alla traiettoria anche se la ferita cambia direzione',()=>{
  const flow=new Flow(),g=flow.geometry,site=new Vector3()
  const centres=Array.from({length:stations},()=>new Vector3())
  const v=new Vector3(),tangent=new Vector3()
  const {position,normal}=g.attributes
  try{
    for(const hz of [30,60,120]){
      flow.clearHistory()
      for(let f=0;f<=hz*.1;f++){
        const t=f/hz
        site.set(.4+.05*Math.sin(t*35),1.27-t,.83-.72*t)
        flow.draw(t,site,.34*Math.sin(t*31),1,1,false,0)
      }
      for(const [j,p] of centres.entries()){
        p.setScalar(0)
        for(let i=0;i<sides;i++)p.add(v.fromBufferAttribute(position,j*sides+i))
        p.divideScalar(sides)
      }
      for(let j=1;j<stations-1;j++){
        tangent.subVectors(centres[j+1],centres[j-1]).normalize()
        for(let i=0;i<sides;i++){
          const index=j*sides+i
          v.fromBufferAttribute(position,index).sub(centres[j])
          assert.ok(Math.abs(tangent.dot(v))<.000003)
          assert.ok(Math.abs(v.fromBufferAttribute(normal,index).length()-1)<.00001)
        }
      }
    }
  }finally{flow.dispose()}
})

test('Il filamento rispetta il pavimento e rallenta nelle tre sale allagate',()=>{
  const flow=new Flow(),g=flow.geometry,site=new Vector3(0,.01,0)
  const {position}=g.attributes
  try{
    const reach=(water:boolean)=>{
      flow.clearHistory()
      for(let f=0;f<=12;f++){
        flow.draw(f/60,site,0,1,1,false,0,-.8,1,undefined,water)
        const n=g.drawRange.count/6/(stations-1)*stations
        for(let i=0;i<n;i++)assert.ok(position.getY(i)>.0005)
      }
      return position.getX((stations-1)*sides)
    }
    const dry=reach(false),flooded=reach(true)
    assert.ok(flooded>0&&flooded<dry*.78)
  }finally{flow.dispose()}
})
