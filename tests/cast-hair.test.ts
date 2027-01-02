import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshBasicMaterial,Ray,SkinnedMesh,Vector3} from 'three'
import {role,tailored} from '../src/art/castIdentity'

test('Acconciature · volumi, innesto sul capo, ingombro della cuffia e due strati della fasciatura',async t=>{
  const data=await readFile(new URL('../public/art/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const body=scene.getObjectByName('Ward')
  assert.ok(body instanceof SkinnedMesh)
  const mat=new MeshBasicMaterial()
  const bone=body.skeleton.bones.findIndex(b=>b.name==='head')
  const locks:number[]=[]
  let surface=0,above=0,gap=Infinity,ears=0
  for(let id=0;id<role.length;id++){
    const layer=tailored(id,body.skeleton,mat,body.bindMatrix)
    const g=layer.geometry,index=g.index!
    const {position:p,_cloth,skinIndex,skinWeight,uv}=g.attributes
    if(id===15){
      // Matilde's mail coat and cap, beyond the fifteen original blocks.
      // The second pass added a fitted neck, piping and peak trim.
      assert.ok(index.count/3<=10_000)
    }else surface+=index.count/3
    assert.equal(layer.material,mat)
    assert.equal(layer.skeleton,body.skeleton)
    assert.equal(g.groups.length,0)
    const wraps:number[][]=[]
    let count=0
    // Each lock starts a new UV island. Its transverse section has
    // real depth and its distal tip is narrower than its widest part.
    for(let i=0;i<p.count;){
      const start=i
      do{i++}while(i<p.count&&(uv.getX(i)!==0||uv.getY(i)!==0))
      if(skinIndex.getX(start)!==bone)continue
      const material=_cloth.getX(start)
      if(id===3&&material===15){
        const radius:number[]=[]
        for(let j=start;j<i;j++)radius.push(Math.hypot(p.getX(j)/.084,(p.getZ(j)-.009)/.106))
        wraps.push(radius)
      }
      if(material!==5&&material!==14)continue
      for(let j=start;j<i;j++){
        assert.equal(skinIndex.getX(j),bone)
        assert.equal(skinWeight.getX(j),1)
      }
      if(uv.getX(start+4)!==1)continue
      const sample=(j:number)=>new Vector3().fromBufferAttribute(p,j)
      let width=0,thick=0
      for(let j=start;j<i;j+=5){
        width=Math.max(width,sample(j+1).distanceTo(sample(j+3)))
        thick=Math.max(thick,sample(j).distanceTo(sample(j+2)))
        assert.ok(sample(j).distanceTo(sample(j+4))<1e-6)
      }
      if(sample(i-4).distanceTo(sample(i-2))<width*.25){
        assert.ok(thick>width*.098)
        count++
      }
      for(let j=start;j<i;j++)if(p.getY(j)>1.75){
        const r=Math.hypot(p.getX(j)/.085,(p.getY(j)-1.687)/.117,(p.getZ(j)-.009)/.106)
        above=Math.max(above,r)
        assert.ok(r<1.068,'Ciocca fuori profilo '+role[id][0])
      }
    }
    locks.push(count)
    if(id===3){
      assert.equal(wraps.length,2)
      // Account for chord sag, not just the two radii at shared angles.
      assert.ok(Math.min(...wraps[1])*Math.cos(Math.PI/32)>Math.max(...wraps[0]))
    }
    if(id===10){
      // Probe the actual skull and ear samples against the hood's surface.
      const cloth=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i))
      const q=body.geometry.attributes
      const ray=new Ray(),hit=new Vector3()
      for(let i=0;i<q.position.count;i++){
        if(q.skinIndex.getX(i)!==bone||q._cloth.getX(i)!==1)continue
        const base=new Vector3().fromBufferAttribute(q.position,i)
        if(base.y<1.73&&!(Math.abs(base.x)>.075&&base.z<.028&&base.y>1.623))continue
        ray.origin.copy(base)
        // Bias by three microradians so duplicated UV edge vertices
        // at sin(2π) do not cast the ray down the meridian itself.
        ray.direction.set(base.x,0,base.z-.006).normalize()
        ray.direction.x+=.000003*ray.direction.z
        ray.direction.normalize()
        let depth=Infinity
        for(let j=0;j<index.count;j+=3){
          const a=index.getX(j)
          if(_cloth.getX(a)!==16||skinIndex.getX(a)!==bone)continue
          if(ray.intersectTriangle(cloth[a],cloth[index.getX(j+1)],cloth[index.getX(j+2)],false,hit))
            depth=Math.min(depth,hit.distanceTo(base))
        }
        assert.ok(Number.isFinite(depth),'Cranio fuori dalla cuffia')
        gap=Math.min(gap,depth)
        ears++
      }
    }
    g.dispose()
  }
  assert.ok(ears>100&&gap>.002)
  for(const id of [0,2,7,13])assert.ok(locks[id]>=17)
  assert.ok(surface<50000)
  mat.dispose()
  t.diagnostic(JSON.stringify({locks,surface,above,ears,gap}))
})
