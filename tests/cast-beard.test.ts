import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {SkinnedMesh,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {fitBeard,trimMoustache} from '../src/art/castBeard'

test('Dario e Bruno • bordi della barba ancorati al cranio, baffi solo per Dario',async()=>{
  const bytes=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  const face=scene.getObjectByName('Ward') as SkinnedMesh
  const dario=scene.getObjectByName('Token8') as SkinnedMesh
  fitBeard(face,dario)
  const g=dario.geometry, index=g.index!.array, pos=g.attributes.position
  const bruno=new SkinnedMesh(g,dario.material)
  trimMoustache(bruno)
  assert.equal(bruno.geometry.index,g.index)
  assert.equal(bruno.geometry.attributes.position,pos)
  const limit=bruno.geometry.drawRange.count
  assert.ok(limit>0&&limit<index.length&&limit%3===0)
  for(let i=0;i<index.length;i++)assert.equal(g.attributes.uv.getX(index[i])>1.5,i>=limit)

  // Cancel interior edges to find both contours without assuming row counts.
  const edges=new Set<number>(),rim=new Set<number>(),n=pos.count
  for(let i=0;i<index.length;i++){
    const a=index[i],b=index[i%3===2?i-2:i+1]
    if(!edges.delete(b*n+a))edges.add(a*n+b)
  }
  for(const key of edges){rim.add(Math.floor(key/n));rim.add(key%n)}
  assert.ok(rim.size>0&&rim.size<n)
  const skin=face.geometry.attributes.position,ids=face.geometry.index!.array
  const faces=[]
  // Iterate the whole skull up to the first non-skin patch. The v9 lip
  // meridians add rows below the ear without changing the fit tolerances.
  const layer=face.geometry.attributes._cloth
  for(let i=0;i<ids.length&&layer.getX(ids[i])===1;i+=3){
    const triangle=new Triangle().setFromAttributeAndIndices(skin,ids[i],ids[i+1],ids[i+2])
    const {a,b,c}=triangle
    if(Math.max(a.z,b.z,c.z)>=0)faces.push({triangle,lo:Math.min(a.y,b.y,c.y)-.013,hi:Math.max(a.y,b.y,c.y)+.013})
  }
  const p=new Vector3(),nearest=new Vector3(),normal=new Vector3()
  for(let i=0;i<n;i++){
    assert.equal(dario.skeleton.bones[g.attributes.skinIndex.getX(i)].name,'head')
    assert.equal(g.attributes.skinWeight.getX(i),1)
    p.fromBufferAttribute(pos,i)
    let best=Infinity,depth=NaN
    for(const {triangle,lo,hi} of faces){
      if(p.y<lo||p.y>hi)continue
      const d=triangle.closestPointToPoint(p,nearest).distanceToSquared(p)
      if(d>=best)continue
      best=d
      depth=Math.sqrt(d)*Math.sign(nearest.subVectors(p,nearest).dot(triangle.getNormal(normal)))
    }
    assert.ok(rim.has(i)?depth<0&&depth>-.001:depth>0&&depth<.011,
      'Distanza barba-pelle al vertice '+i+' pari a '+depth+' m')
  }
})
