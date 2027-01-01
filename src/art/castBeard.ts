import {
  BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,Uint8BufferAttribute,
  Vector3,type SkinnedMesh
} from 'three'

const {PI,sin,cos,abs,min,max,floor,exp}=Math
const fall=(x:number)=>exp(-x*x)
const saturate=(x:number)=>max(0,min(1,x))

/** One shared shell for the two bearded actors. Follow the actual triangles
 * of the bind pose, including the underside of the chin. The crest rolls back
 * into the skin at each margin so the profile also holds in three quarters. */
export function fitBeard(face:SkinnedMesh,token:SkinnedMesh){
  const {position,normal}=face.geometry.attributes
  const head=token.geometry.getAttribute('skinIndex').getX(0)
  const dense=position.getY(22*61)<1.70
  const arc=(col:number)=>{
    const a=col*PI/30
    return dense?a-.34*sin(a):a
  }
  const pos:number[]=[],uv:number[]=[],cloth:number[]=[],tri:number[]=[]
  const joints:number[]=[],weights:number[]=[]
  const point=new Vector3(),n=new Vector3(),scratch=new Vector3()
  function base(col:number,y:number){
    const i=floor(col),u=col-i
    let row=0
    while(position.getY((row+1)*61)<y)row++
    const h=position.getY(row*61)
    const v=saturate((y-h)/(position.getY((row+1)*61)-h))
    const a=row*61+(i+60)%60,b=a+62,c=a+(u>v?1:61)
    const wa=1-max(u,v),wb=min(u,v),wc=abs(u-v)
    point.fromBufferAttribute(position,a).multiplyScalar(wa)
      .addScaledVector(scratch.fromBufferAttribute(position,b),wb)
      .addScaledVector(scratch.fromBufferAttribute(position,c),wc)
    n.fromBufferAttribute(normal,a).multiplyScalar(wa)
      .addScaledVector(scratch.fromBufferAttribute(normal,b),wb)
      .addScaledVector(scratch.fromBufferAttribute(normal,c),wc).normalize()
  }
  function patch(cols:number,rows:number,style:(s:number,v:number)=>void){
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const index=pos.length/3
      style(i*2/cols-1,j/rows)
      pos.push(point.x,point.y,point.z)
      joints.push(head,0,0,0)
      weights.push(1,0,0,0)
      if(i&&j)tri.push(index-cols-2,index-cols-1,index,index-cols-2,index,index-1)
    }
  }

  // The left and right whiskers part under the lower lip. Increase the
  // density below the mental crease, then taper back towards the ear.
  patch(56,14,(s,v)=>{
    const col=s*(dense?17.7:14.94),a=arc(col),d=abs(a)
    const low=1.5506+.023*d**3/3.85
    const fuzz=.71*sin(a*51+v*1.6)+.29*sin(77*a-1.6*v)
    const high=1.5802+.009*fall(a/.163)+.034*saturate((d-.259)/.95)
      +.031*saturate((d-1.12)/.35)+.0045*fall((d-.54)/.101)
      +.010*fall((d-1.48)/.12)+.0016*fuzz+.0009*sin(a*7)
    base(col,low+(high-low)*v)
    const roll=saturate(v*8)*saturate((1-v)*6.7)*saturate((1-abs(s))*12)
    const depth=roll*(.0047+.0031*fall(d/.76)+.00092*fuzz)*(.91+.14*cos((v-.36)*PI*2))
    point.addScaledVector(n,depth-.00074)
    point.y-=roll*(1-v)*(.0014+.0023*fall(d/.65))
    const stripe=.91+.13*fuzz+.18*sin(38*a+.76*v)+.19*v**5
    cloth.push(5,Math.round(127*stripe*(.75+.27*v)))
    uv.push(.5+.48*s+.011*(v-.5)*sin(11*a),.07+.789*v)
  })

  const beardCount=tri.length
  // Bent fan over the vermilion, with separate UVs to control the silver
  // whiskers independently of the beard. Each end sweeps down into the jaw.
  patch(34,6,(s,v)=>{
    const d=abs(s),split=fall(s/.107)
    const col=(dense?8.21:5.54)*s*(.981+.022*v)
    const low=1.6065-.012*d*d-.0052*d**6-.0008*split
    const high=1.6191-.011*d*d-.014*d**6-.0038*split+.00067*s
    const fuzz=sin(43*s-2*v)*.62+sin(62*s+v)*.38
    base(col,low+v*(high-low)+.00052*fuzz)
    const roll=sin(PI*v)**.62*saturate(6.6*(1-d))
    point.z+=roll*(.0047-.0023*split+.00063*fuzz)-.00058
    point.y-=roll*(.0011+.0012*d)
    cloth.push(5,Math.round(127*(.96+.16*fuzz-.21*(1-v))))
    uv.push(2.2+.185*s*(.965+.062*v),.092+.756*v)
  })
  const g=new BufferGeometry()
  g.setIndex(tri)
  g.userData.beardCount=beardCount
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setAttribute('_cloth',new Uint8BufferAttribute(cloth,2))
  g.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  token.geometry.dispose()
  token.geometry=g
}

/** Bruno shares Dario's buffers. Restrict his draw to the mandibular
 * surface, including in material overrides, without a second index upload. */
export function trimMoustache(bruno:SkinnedMesh){
  const source=bruno.geometry,g=new BufferGeometry()
  for(const [name,attribute] of Object.entries(source.attributes))g.setAttribute(name,attribute)
  g.setIndex(source.index)
  g.setDrawRange(0,source.userData.beardCount)
  g.boundingSphere=source.boundingSphere
  bruno.geometry=g
}
