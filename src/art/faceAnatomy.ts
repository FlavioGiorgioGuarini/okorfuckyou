import {
  BufferGeometry,Float32BufferAttribute,SkinnedMesh,Uint16BufferAttribute,type Group,type Material,
} from 'three'
import {clamp,smooth,type P} from './ink'

// Same pivot and radius as the exported Eye_L/R bones. All distances in head space.
export const globe={x:.338,y:.203,z:.468,r:.215}
const {abs,cos,sin,hypot,sqrt,max}=Math
const center=(x:number)=>abs(x)-globe.x
const r2=globe.r*globe.r
const dome=(r:number)=>globe.z+sqrt(max(0,r2-r*r))+.0064*(1-smooth(r/.077))

/** Recess the stromal rings behind a convex, separately skinned cornea.
 * Pupil dilation scales only the dark cup. It never stretches the limbus. */
export function seatEyes(root:Group,level:number,material?:Material){
  const iris=root.getObjectByName('Iridi') as SkinnedMesh
  if(!iris||root.getObjectByName('Cornee'))return
  for(const name of ['Bulbi','Iridi','Pupille']){
    const mesh=root.getObjectByName(name) as SkinnedMesh
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const radius=hypot(center(p.getX(i)),p.getY(i)-globe.y)
      if(radius>.083||p.getZ(i)<globe.z)continue
      // Preserve the full eyeball behind the aperture, even at grazing angles.
      const z=name==='Bulbi'?p.getZ(i)-.023*(1-smooth(radius/.081)):
        name==='Iridi'?globe.z+.202+.010*smooth(radius/.045):
        globe.z+.206+.007*(radius/.016)**2
      p.setZ(i,z)
    }
    mesh.geometry.computeVertexNormals()
    p.needsUpdate=true
  }
  const geo=new BufferGeometry(),pos:number[]=[],axes:number[]=[],weights:number[]=[],indices:number[]=[],land:number[]=[]
  const spokes=[32,24,16][level],rings=[9,7,5][level]
  for(const sign of [-1,1]){
    const bone=iris.skeleton.bones.findIndex(b=>b.name===(sign<0?'Eye_L':'Eye_R'))
    const start=pos.length/3
    for(let j=0;j<=rings;j++){
      const r=.077*j/rings
      for(let k=0;k<(j?spokes:1);k++){
        const angle=2*Math.PI*k/spokes
        pos.push(sign*globe.x+r*cos(angle),globe.y+r*sin(angle),dome(r))
        axes.push(bone,0,0,0)
        weights.push(1,0,0,0)
        land.push(j/rings)
        if(!j)continue
        const base=start+1+(j-1)*spokes
        const a=base+k,b=base+(k+1)%spokes
        if(j===1)indices.push(start,a,b)
        else indices.push(a-spokes,a,b,a-spokes,b,b-spokes)
      }
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position',new Float32BufferAttribute(pos,3))
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(axes,4))
  geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
  geo.setAttribute('limbus',new Float32BufferAttribute(land,1))
  geo.computeVertexNormals()
  const cornea=new SkinnedMesh(geo,material??iris.material)
  cornea.name='Cornee'
  cornea.bind(iris.skeleton,iris.bindMatrix)
  cornea.frustumCulled=false
  cornea.receiveShadow=true
  iris.parent!.add(cornea)
}

/** The outside of a lid follows the expression. Its inside rests on the globe
 * with a narrow tear film, all the way to the canthi. No camera-facing strip. */
export function innerMargin(edge:P,upper:boolean,u:number,open:number):P{
  const arch=4*u*(1-u)
  const x=edge[0],y=edge[1]+(upper?-1:1)*.008*arch*open
  const radial=hypot(center(x),y-globe.y)
  const contact=globe.z+sqrt(max(0,.224**2-radial**2))
  const corner=clamp((radial-.165)/.054)
  return [x,y,Math.min(edge[2],contact+corner*corner*.008)]
}
