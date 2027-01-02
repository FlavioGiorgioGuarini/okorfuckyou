import {
  BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial
} from 'three'
import {smooth} from './ink'

const {abs,exp,sin,cos,PI,max,min,sqrt}=Math
const lump=(x:number,y:number)=>exp(-x*x-y*y)
const sides=40, rows=40
/** A hollow porcelain shell. Front and inside share both eye boundaries and
 * the rolled lip. Eye corners are eased in the mould before the wall closes. */
function shell(){
  const positions:number[]=[],colors:number[]=[],indices:number[]=[]
  const side=(sides+1)*(rows+1)
  const id=(i:number,j:number)=>i+(sides+1)*j
  const rim=(a:number,b:number)=>indices.push(a,b+side,b,a,a+side,b+side)
  const eye=(i:number,j:number)=>j>=23&&j<26&&((i>=7&&i<17)||(i>=23&&i<33))
  for(let layer=0;layer<=1;layer++){
    for(let j=0;j<=rows;j++)for(let i=0;i<=sides;i++){
      const u=i/20-1,v=j/20-1,sideX=abs(u)
      const tip=smooth((abs(v)-.85)/.15)
      const width=.083*(1-.35*smooth((-v-.31)/.62)-.115*smooth((v-.52)/.36))*(1-.78*tip)
      const x=u*width
      const eyeX=(sideX-.4)/.25
      const arch=abs(eyeX)<1?sqrt(1-eyeX*eyeX):0
      const orbit=exp(-((v-.225)**2)*42)
      const y=.111*v+orbit*((arch-.664)*.006*min(1,max(-1,(v-.225)/.075))+.009*sideX-.0036)
      const brow=lump(eyeX,(v-.349)/.073)
      const bridge=lump(u/.155,(v-.082)/.321)
      const tipNose=lump(u/.139,(v+.093)/.103)
      const lips=lump(u/.312,(v+.43)/.105)
      const crack=lump(u/.284,(v+.417+.027*cos(u*9))/.021)
      const fold=lump((sideX-.185+(v+.21)*.35)/.057,(v+.24)/.183)
      const depth=.042*sqrt(max(0,1-u*u))*(1-.49*v*v)
        +.014*bridge+.021*tipNose+.008*lips-.004*crack+.005*fold+.008*brow
        +.006*lump((sideX-.481)/.239,(v+.073)/.182)-.009*lump(eyeX,(v-.225)/.13)
      const z=depth-layer*.0036
      positions.push(x,y,z)
      const patina=.020*sin(28*i+j*14)+.017*cos(64*i-39*j)-.138*lump(eyeX,(v-.225)/.106)
      const c=(layer?.212:.652)+patina-.27*crack-.097*fold-.21*sideX**12
      colors.push(c,c,c)
      if(i===sides||j===rows||eye(i,j))continue
      const a=id(i,j)+layer*side,b=a+1,d=a+sides+1,c0=d+1
      if(layer)indices.push(a,d,b,b,d,c0)
      else{
        indices.push(a,b,d,b,c0,d)
        if(!j||eye(i,j-1))rim(a,b)
        if(!i||eye(i-1,j))rim(d,a)
        if(j===rows-1||eye(i,j+1))rim(c0,d)
        if(i===sides-1||eye(i+1,j))rim(b,c0)
      }
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  return geo
}

export class SiroMask extends Mesh<BufferGeometry,MeshStandardMaterial>{
  constructor(){
    super(shell(),new MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.065}))
    this.name='Siro · porcellana'
    this.receiveShadow=true
  }
  /** Side edge grazes the horizontal rail, then pivots towards the light.
   * Keep the whole shell on the near side of the fence, including rebound. */
  drop(t:number,deck:number,railX:number,railZ:number){
    const u=t-7.65
    this.visible=u>=-.96
    if(!this.visible)return
    const fall=max(0,u),flight=min(.64,fall)
    const rise=smooth((u+.96)/.92)
    const angle=smooth(fall/.62)
    const rest=max(0,fall-.64)
    const bounce=.036*abs(sin(rest*22))*exp(-rest*9)
    // The porcelain lands on the inner lip. Solve the support point as
    // the chin tips back and the mask rocks on its rim after the impact.
    const tip=-.5*PI*smooth((flight-.21)/.43)+bounce*1.63
    const vertical=cos(tip),depth=-sin(tip)
    const base=this.geometry.boundingBox!.min
    let support=-base.z
    if(tip===0)support=-base.y
    else if(tip>-.5*PI+1e-6){
      const p=this.geometry.getAttribute('position')
      for(let i=p.count/2;i<p.count;i++)support=max(support,-vertical*p.getY(i)-depth*p.getZ(i))
    }
    const clearance=.043+.083
    this.position.set(railX+clearance+.51*smooth(abs(u)/.86)+.068*angle,
      deck+support+(1.964-support)*rise*(1-(flight/.64)**2)+bounce,
      railZ-1.42+.4*(1-rise)+.25*angle)
    this.rotation.set(tip,.29*(1-rise)+1.4*angle,0,'YXZ')
  }
}
