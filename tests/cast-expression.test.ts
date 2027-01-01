import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {Box3, SkinnedMesh, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// Keep the measurements in millimetres. Read the actual binary used by the game.
const bytes=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
const body=scene.getObjectByName('Ward')
assert.ok(body instanceof SkinnedMesh)
const {position,uv,_cloth,skinIndex,skinWeight}=body.geometry.attributes
const head=body.skeleton.bones.findIndex(b=>b.name==='head')
assert.ok(head>=0)

// The UV origin is repeated once per patch, including individual crowns.
function surfaces(id:number,count:number){
  const patches:Vector3[][][]=[]
  for(let i=0;i<position.count;i++){
    if(_cloth.getX(i)!==id)continue
    assert.equal(skinIndex.getX(i),head)
    assert.equal(skinWeight.getX(i),1)
    if(!uv.getX(i)&&!uv.getY(i))patches.push([])
    const patch=patches.at(-1)!
    if(!uv.getX(i))patch.push([])
    patch.at(-1)!.push(new Vector3().fromBufferAttribute(position,i).multiplyScalar(1000))
  }
  assert.equal(patches.length,count,'Superfici del tessuto '+id)
  for(const rows of patches)assert.ok(rows.every(row=>row.length===rows[0].length))
  return patches
}

test('Battito locale · i due margini seguono la cornea fino alla stessa linea di chiusura',()=>{
  const eyes=surfaces(7,2),upper=surfaces(17,2),lower=surfaces(18,2),tear=surfaces(26,2)
  for(const [side,dome] of eyes.entries()){
    assert.ok(dome.length>=9&&dome.length%2===1)
    const middle=dome[(dome.length-1)/2]
    assert.ok(middle.length>=25)
    const lacrimal=new Box3().setFromPoints(tear[side].flat())
    const span=lacrimal.getSize(new Vector3())
    assert.ok(span.x>2&&span.y>1&&span.z>.1)
    assert.ok(lacrimal.min.x*middle[0].x>0)
    assert.ok(Math.max(Math.abs(lacrimal.min.x),Math.abs(lacrimal.max.x))<19)
    for(let i=1;i<middle.length-1;i++){
      const sine=Math.sin(Math.PI*i/(middle.length-1)),height=sine**.76
      const crest=middle[i],u=upper[side][0][i],l=lower[side][0][i]
      assert.ok(Math.abs(u.y-dome.at(-1)![i].y)<.001&&Math.abs(l.y-dome[0][i].y)<.001)
      assert.ok(Math.abs(u.x-crest.x)<.001&&Math.abs(l.x-crest.x)<.001)
      // Local stroke from castLight, before the portrait and skeletal transforms.
      // Compare against the interpolated exported surface, including its facets.
      const curvature=1.26+.54*Math.exp(-(((Math.abs(crest.x)-30.5)/6.85)**2))
      for(const blink of [0,.25,.5,.75,.9,1]){
        const rims=[l,u].map((p,k)=>{
          const rest=k?5.5:-3.98,target=-1.04-.46*sine
          const travel=rest+(target-rest)*blink
          const ratio=travel/(travel<0?3.98:5.5)
          const q=p.clone().add(new Vector3(0,height*(travel-rest),height*curvature*(1-ratio*ratio)))
          const row=(ratio+1)*(dome.length-1)/2
          const z=dome[Math.floor(row)][i].clone().lerp(dome[Math.ceil(row)][i],row%1).z
          assert.ok(q.z>z&&q.z-z<.4,'Contatto bordo palpebrale '+[side,i,blink])
          return q
        })
        if(blink===1)assert.ok(rims[0].distanceTo(rims[1])<.001)
        else assert.ok(rims[0].y<rims[1].y)
      }
    }
  }
})

test('Vestibolo · la mucosa si raccorda ai due lembi senza fessure fino alle commissure',()=>{
  const [oral]=surfaces(22,1),lining=surfaces(25,2),lips=surfaces(20,2)
  for(const [k,rows] of lining.entries()){
    const inner=k?oral.at(-1)!:oral[0],outer=lips[k][0]
    assert.equal(inner.length,rows[0].length)
    assert.equal(outer.length,rows[0].length)
    for(const [i,p] of inner.entries()){
      assert.ok(p.distanceTo(rows[0][i])<.001)
      assert.ok(outer[i].distanceTo(rows.at(-1)![i])<.001)
      if(i===0||i===inner.length-1)assert.ok(p.distanceTo(outer[i])<.001)
      else assert.ok(outer[i].z>p.z)
    }
    assert.ok(outer[(outer.length-1)/2].z-inner[(inner.length-1)/2].z>6)
  }
})

test('Arcate · dodici corone curve con spessore, separate in posa di riposo',()=>{
  const [top,bottom]=[23,24].map(id=>{
    const teeth=surfaces(id,6).map(rows=>{
      assert.ok(rows.length>=6&&rows[0].length>=9)
      for(const ring of rows)assert.ok(ring[0].distanceTo(ring.at(-1)!)<.001)
      const bounds=new Box3().setFromPoints(rows.flat())
      const size=bounds.getSize(new Vector3())
      assert.ok(size.x>4&&size.x<10&&size.y>5&&size.z>2)
      for(const rim of [rows[0],rows.at(-1)!]){
        const edge=new Box3().setFromPoints(rim).getSize(new Vector3())
        assert.ok(edge.x<size.x*.45&&edge.z<size.z*.45)
      }
      return bounds
    }).sort((a,b)=>a.min.x-b.min.x)
    for(let i=1;i<teeth.length;i++)assert.ok(teeth[i].min.x>teeth[i-1].max.x)
    assert.ok(teeth[0].max.z<teeth[2].max.z&&teeth[5].max.z<teeth[3].max.z)
    return teeth
  })
  for(const a of top)for(const b of bottom)assert.ok(a.min.y>b.max.y)
})
