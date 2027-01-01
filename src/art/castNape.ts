import {Vector3,type BufferGeometry,type SkinnedMesh} from 'three'

const fitted=new WeakSet<BufferGeometry>()
const {abs,cos,sin,PI,exp,max,min,round}=Math
const fall=(x:number)=>exp(-x*x)

// The existing five loops in the v8 skin. The attachment to the occiput
// is higher at the back than the insertion beneath the mandible.
// height, lateral radius, depth radius, centre Z, obliquity, head weight
const sections=[
  [1.386,.085,.064,0,0,0],
  [1.481,.059,.055,-.007,.002,0],
  [1.524,.051,.052,-.003,.005,35],
  [1.568,.048,.051,.004,.010,155],
  [1.620,.044,.048,.009,.017,255],
] as const
const width=18
const point=(row:number,a:number,out:Vector3)=>{
  const [y,rx,rz,z,slope]=sections[row]
  const u=sin(a),v=cos(a),azimuth=abs(a)
  // Two narrow volumes turn from the sternum to the mastoid processes.
  // Leave the central depression at the clavicles and soften the nuchal
  // ligament between the two extensor columns.
  const band=fall((azimuth-[0,.4,.85,1.52,1.98][row])/.27)
  const larynx=fall(a/.34)
  const groove=fall((azimuth-PI)/.25)
  const spinal=fall((azimuth-2.67)/.34)
  const muscle=[0,.0036,.0048,.0039,.001][row]*band
  const back=[0,.0031,.0029,.0014,0][row]*(spinal-.53*groove)
  const throat=[0,-.002,.0032,.0007,0][row]*larynx
  out.set((rx+muscle+back)*u,y-slope*v,z+(rz+muscle+back+throat)*v)
  return [70,86,99,86,65][row]+round(9*band+6*spinal-6*groove-5*larynx)
}

/** Refit the cervical skin once before instancing the common body. Keep
 * the complete upper loop inside the head and on its joint in all poses.
 * All other surfaces, material ranges, indices and morphs are untouched. */
export function fitNape(mesh:SkinnedMesh){
  const g=mesh.geometry
  if(mesh.name!=='Ward'||fitted.has(g))return
  const {position,normal,skinIndex,skinWeight,_cloth,uv}=g.attributes
  const neck=mesh.skeleton.bones.findIndex(b=>b.name==='cervical')
  const head=mesh.skeleton.bones.findIndex(b=>b.name==='head')
  const ids:number[]=[]
  for(let i=0;i<position.count;i++)
    if(skinIndex.getX(i)===neck&&_cloth.getX(i)===1)ids.push(i)
  if(ids.length!==width*sections.length||ids.some((k,i)=>
    skinIndex.getY(k)!==head||abs(uv.getX(k)-(i%width)/(width-1))>1e-5||
    abs(uv.getY(k)-Math.floor(i/width)/(sections.length-1))>1e-5))
    throw Error('Sezioni cervicali incompatibili con il costume')

  const p=new Vector3(),radial=new Vector3(),tangent=new Vector3(),rise=new Vector3()
  for(let i=0;i<ids.length;i++){
    const k=ids[i],row=Math.floor(i/width)
    const col=i%width%(width-1)
    const a=2*PI*(col>8?col-17:col)/17
    // Derivatives on the continuous meridian also match at the UV cut.
    point(row,a+.016,tangent)
    point(row,a-.016,p)
    tangent.sub(p)
    point(min(row+1,4),a,rise)
    point(max(row-1,0),a,p)
    rise.sub(p)
    radial.crossVectors(tangent,rise).normalize()
    normal.setXYZ(k,radial.x,radial.y,radial.z)
    const tone=point(row,a,p)
    position.setXYZ(k,p.x,p.y,p.z)
    _cloth.setY(k,tone)
    const w=sections[row][5]/255
    skinWeight.setXYZW(k,1-w,w,0,0)
  }
  for(const a of [position,normal,skinWeight,_cloth])a.needsUpdate=true
  fitted.add(g)
}
