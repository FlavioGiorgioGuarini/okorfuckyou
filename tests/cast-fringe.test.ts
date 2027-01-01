import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {BufferGeometry,MeshBasicMaterial,SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {role,tailored} from '../src/art/castIdentity'

// Project the real bind-pose triangles onto a 2 mm grid in front of the
// forehead. Clip to the nearer surface so hidden locks don't fool the test.
const width=51,height=62
function project(g:BufferGeometry){
  const out=new Float32Array(width*height)
  const {position:p,_cloth}=g.attributes
  const idx=g.index!
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
    if(_cloth.getX(a)!==5&&_cloth.getX(a)!==1)continue
    const x=(k:number)=>25+p.getX(k)*500
    const y=(k:number)=>(p.getY(k)-1.646)*500
    const x0=x(a),x1=x(b),x2=x(c),y0=y(a),y1=y(b),y2=y(c)
    const lo=Math.max(0,Math.ceil(Math.min(y0,y1,y2)))
    const hi=Math.min(height-1,Math.floor(Math.max(y0,y1,y2)))
    if(lo>hi)continue
    const dx=x1-x0,dy=y1-y0,sx=x2-x0,sy=y2-y0
    const area=dx*sy-dy*sx
    if(Math.abs(area)<1e-6)continue
    for(let row=lo;row<=hi;row++)for(let col=0;col<width;col++){
      const u=((col-x0)*sy-(row-y0)*sx)/area,v=((row-y0)*dx-(col-x0)*dy)/area
      if(u<0||v<0||u+v>1)continue
      const k=row*width+col
      out[k]=Math.max(out[k],p.getZ(a)*(1-u-v)+p.getZ(b)*u+p.getZ(c)*v)
    }
  }
  return out
}

test('Frange · bordo visibile dei capelli e occhi liberi sul cranio v9',async t=>{
  const data=await readFile(new URL('../public/art/v9/cast.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const body=scene.getObjectByName('Ward')
  assert.ok(body instanceof SkinnedMesh)
  const skin=project(body.geometry),mat=new MeshBasicMaterial()
  for(const id of [0,2,13]){
    const g=tailored(id,body.skeleton,mat,body.bindMatrix).geometry
    const hair=project(g)
    const edge=Array.from({length:width},(_,col)=>{
      for(let k=col;k<hair.length;k+=width){
        if(hair[k]>skin[k]+.0002)return 1646+2*Math.floor(k/width)
      }
      return 1770
    })
    const centre=edge.slice(9,42)
    const extent=Math.max(...centre)-Math.min(...centre)
    const left=Math.min(...edge.slice(4,17)),right=Math.min(...edge.slice(34,47))
    t.diagnostic(JSON.stringify({name:role[id][0],extent,left,right,centre:Math.min(...centre)}))
    assert.ok(Math.max(...centre)<1764,'Radici fuori dalla fronte')
    assert.ok(Math.min(...centre)>=1694&&Math.min(left,right)>=1690,'Ciuffo sull’occhio')
    assert.ok(extent>=28,'Attaccatura centrale troppo uniforme')
    if(id===0)assert.ok(right-left>10,'Lea · riga verso la tempia sinistra')
    if(id===13)assert.ok(left-right>10,'Alma · ciuffo opposto al fermaglio')
    g.dispose()
  }
  mat.dispose()
})
