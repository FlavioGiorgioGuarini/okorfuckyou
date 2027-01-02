import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {Mesh,MeshStandardMaterial,Vector3} from 'three'
import {RamiWax} from '../src/art/ramiWax'

test('Rami · la ceralacca cede sul pavimento, resta intera prima del colpo e al salvataggio',()=>{
  const material=new MeshStandardMaterial(),packet=new Mesh(undefined,material),wax=new RamiWax(material)
  packet.add(wax)
  const deck=-3.584,scale=1.98
  const p=new Vector3()
  function pose(t:number,quiet:number){
    packet.position.set(-2.87,deck+2.7,-5.7)
    packet.rotation.set(-.16,.33,.2)
    wax.draw(t,deck,packet,-1,quiet,scale)
    packet.updateMatrixWorld(true)
  }
  try{
    for(const quiet of [1,.32]){
      let broken=false
      for(let i=0;i<240;i++){
        pose(i/210,quiet)
        const air=packet.position.y>deck+.00801
        const hasCrack=wax.children.some(c=>c.position.length()>0)
        if(air)assert.ok(!hasCrack)
        if(hasCrack)broken=true
        for(const x of [-.132,.132])for(const y of [-.0775,.0775]){
          packet.localToWorld(p.set(x*1.37,y*1.37,-.007))
          assert.ok(p.y>=deck)
        }
      }
      assert.ok(broken)
      assert.ok(wax.children.every(c=>c.position.z===0&&c.position.length()>.009))
      pose(-1,quiet)
      assert.ok(wax.children.every(c=>c.position.length()===0&&c.rotation.z===0))
    }
  }finally{wax.dispose();material.dispose();packet.geometry.dispose()}
})
