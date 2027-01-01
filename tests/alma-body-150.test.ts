import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {AlmaBody} from '../src/art/almaBody'
import {glassPose} from '../src/art/almaPose'
import type {P} from '../src/art/ink'

function dispose(body:AlmaBody){
  body.geometry.dispose()
  body.material.dispose()
  body.grip.material.dispose()
}
const trunk=6*(44*23+128*51+12*82+6*14*7)
const sleeves=6*(42*21*2)
const palm=6*(42*45-6*8)

// Probe submitted vertices, never the projected centre of a finger.
test('Alma al vetro · dieci polpastrelli in pressione senza penetrazioni e stacco in entrambi i profili',()=>{
  const body=new AlmaBody()
  try{
    for(const reduced of [false,true])for(const t of [.057,.111,.124,1.3,3.8,8.35]){
      const pose=glassPose(t,16/9,reduced)
      body.draw(pose)
      const g=body.geometry,positions=g.attributes.position
      for(let j=0;j<g.drawRange.count;j++){
        const z=positions.getZ(j)
        if(z>pose.glassZ-.0002||!Number.isFinite(z))assert.fail('Oltre la lastra '+t)
      }
      for(const d of [0,1]){
        let start=trunk+(g.drawRange.count-trunk)*.5*d+sleeves+palm
        for(const n of [28,18,18,18,18]){
          const end=start+n*(36*6+3)
          let contact=0
          for(let j=start;j<end;j++){
            if(g.attributes.color.getZ(j)<.75)continue
            if(positions.getZ(j)>pose.glassZ-.0008)contact++
          }
          assert.equal(contact>0,t>=.111&&t<3.8)
          start=end
        }
      }
    }
  }finally{dispose(body)}
})

test('Alma · normali condivise fra palmo, pollice e quattro dita, anche nel rilascio',()=>{
  const body=new AlmaBody()
  try{
    for(const t of [0,.124,1.3,3.4,8.72,9.82,11.52]){
      body.draw(glassPose(t,16/9,false))
      const g=body.geometry,positions=g.attributes.position,normals=g.attributes.normal
      const key=(j:number)=>positions.getX(j)+','+positions.getY(j)+','+positions.getZ(j)
      for(const d of [0,1]){
        let start=trunk+(g.drawRange.count-trunk)*.5*d+sleeves
        const seen=new Map<string,number>()
        for(let j=start;j<start+palm;j++)seen.set(key(j),j)
        start+=palm
        let valid=0
        for(const n of [28,18,18,18,18]){
          for(let k=0;k<n;k++){
            const j=start+k*6
            const other=seen.get(key(j))
            if(other!==undefined){
              const match=normals.getX(j)*normals.getX(other)+normals.getY(j)*normals.getY(other)+normals.getZ(j)*normals.getZ(other)
              assert.ok(match>.99999)
              valid++
            }
            seen.set(key(j),j)
          }
          start+=n*(36*6+3)
        }
        // 28 around the thumb + 42 palm points + 12 between fingers.
        assert.ok(valid>=82)
      }
    }
  }finally{dispose(body)}
})

test('Alma al polso · indice persistente, tutti e soli i triangoli che superano il taglio di profondità',t=>{
  const body=new AlmaBody(),source=body.geometry,grip=body.grip.geometry
  const indices=grip.index!
  const cuffs:P[]=[[-.225,.032,.008],[.174,.013,.002]]
  let full=0,clipped=0
  try{
    for(const name of ['position','normal','color'])assert.equal(source.attributes[name],grip.attributes[name])
    for(const age of [8.35,9.16,9.31,9.82,11.28,11.46,11.55,11.75,12.85]){
      body.draw(glassPose(age,16/9,false),age===9.82?undefined:cuffs)
      assert.equal(grip.index,indices)
      if(!body.grip.visible){
        assert.equal(grip.drawRange.count,0)
        continue
      }
      const p=source.attributes.position
      let cursor=0
      for(let i=0;i<source.drawRange.count;i+=3){
        const z=Math.max(p.getZ(i),p.getZ(i+1),p.getZ(i+2))
        if(z<1-3.09*1.042-.000002)continue
        if(indices.getX(cursor)!==i||indices.getX(cursor+1)!==i+1||indices.getX(cursor+2)!==i+2)
          assert.fail('Triangolo perso alla presa '+age+' '+i)
        cursor+=3
      }
      assert.equal(cursor,grip.drawRange.count)
      if(age===9.82){
        full=source.drawRange.count/3
        clipped=cursor/3
        assert.ok(clipped>0&&clipped<full*.5)
      }
    }
    t.diagnostic(JSON.stringify({full,clipped,skipped:full-clipped}))
  }finally{dispose(body)}
})
test('Alma · la radice del pollice non inverte triangoli al centro del palmo',()=>{
  const body=new AlmaBody()
  try{
    for(const t of [.125,1.3,2.52,4.2,6.8]){
      body.draw(glassPose(t,16/9,false))
      const g=body.geometry,p=g.attributes.position
      for(const d of [0,1]){
        const start=trunk+(g.drawRange.count-trunk)*.5*d+sleeves
        // Four columns leading into the angular seam at 2π. Remove
        // the 6 × 8 aperture around the thumb from the submitted rows.
        for(let i=0;i<34;i++){
          const n=(i+1)*42-6*Math.min(8,Math.max(0,i-12))
          for(let j=start+(n-4)*6;j<start+n*6;j+=3){
            const dx=p.getX(j+1)-p.getX(j),dy=p.getY(j+1)-p.getY(j)
            const ex=p.getX(j+2)-p.getX(j),ey=p.getY(j+2)-p.getY(j)
            const area=(d?1:-1)*(dx*ey-dy*ex)
            if(!(area>1e-6))assert.fail('Piegatura al meridiano centrale '+t+' '+d+' '+i+' '+area)
          }
        }
      }
    }
  }finally{dispose(body)}
})
