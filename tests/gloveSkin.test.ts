import test from 'node:test'
import assert from 'node:assert/strict'
import {Gloves,glovePose,rigGlove} from '../src/art/gloves'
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
      for(let deaths=0;deaths<=14;deaths++){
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
