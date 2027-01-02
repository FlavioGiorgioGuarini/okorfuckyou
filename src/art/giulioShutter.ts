import {
  BoxGeometry, BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, CylinderGeometry, Group, Mesh,
  MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3, type SkinnedMesh
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'
import {mix} from './ink'

const {sin,cos,min,max,sqrt,PI,exp,abs}=Math
const center=-2.918
const lip=-5.83
const radius=.044
const tag=new Vector3(.018,.215,.15035)
const axis=new Vector3(0,0,1)
const up=new Vector3(0,1,0)
const direction=new Vector3(1,0,0)

// The blow arrives at zero. He ducks with both knees a fraction too
// late. The opposing hip slips first and his right hand goes slack.
// When spared he pulls himself through and turns towards the intercom.
export function giulioPose(p:Pose,u:number,dead:boolean,result:boolean){
  const keep=dead&&result
  const settle=ramp(u,-.41,-.09),hit=keep?span(u,-.025,.055,.094,.269)*(p.quiet??1):0
  const kneel=keep?ramp(u,.016,.41):0
  const save=!dead&&result?ramp(u,.006,.876):0
  const duck=keep?ramp(u,-.19,-.009):result?span(u,-.014,.226,.44,1.15):0
  const release=keep?ramp(u,.124,.733):0
  const wait=.018*Math.sin(p.t*2.85)
  p.lean=.21+wait*(1-settle)+.23*duck+.17*kneel+.11*hit+.12*save
  p.z=-5.704+.22*kneel+.37*save+.31*(keep?0:duck)
  p.yaw=.13-.064*settle+.041*release+.24*save
  p.shift=-.11-.19*duck+.38*hit+.26*release+.31*save
  p.look=mix(p.look,.173+.21*hit+.204*release+.6*save,settle)
  p.dip=mix(p.dip,.037+.134*duck-.193*hit+.65*release-.108*save,settle)
  p.tilt=mix(p.tilt??0,.044-.34*hit+.13*release,settle)
  p.roll=.084*release-.07*hit
  p.torsion=.07*hit-.063*release
  p.collapse=.094+duck*(keep?.111:.34)+kneel*.247+hit*.027-.071*save
  p.gesture=.26+(keep?.38:-.11)*duck+.213*hit-.51*release
  p.spare=.17+.32*duck-.39*release+.54*save
  p.extend=.14+(keep?.46:1.04)*duck-.43*release
  p.flinch=.54*hit
  p.brace=.8
  if(keep){
    p.exhausted=release
    p.breath=(1-release)*.74
  }
}

function metal(build:(add:(g:BufferGeometry,t:number)=>void,
  box:(x:number,y:number,z:number,w:number,h:number,d:number,t:number)=>void,
  rivet:(x:number,y:number,z:number,r:number,d:number,t:number)=>void)=>void){
  const parts:BufferGeometry[]=[]
  const add=(g:BufferGeometry,t:number)=>{
    const a=g.attributes.position
    const rgb=new BufferAttribute(new Float32Array(a.count*3),3)
    for(let i=0;i<a.count;i++){
      const m=t*(.96+.084*sin(67*a.getY(i)+1.2*sin(28*a.getX(i)))+.057*cos(137*a.getX(i)))
      rgb.setXYZ(i,m,m,m)
    }
    g.setAttribute('color',rgb)
    parts.push(g)
  }
  build(add,(x,y,z,w,h,d,t)=>add(new BoxGeometry(w,h,d).translate(x,y,z),t),
    (x,y,z,r,d,t)=>add(new CylinderGeometry(r,r,d,12).rotateX(PI/2).translate(x,y,z),t))
  const geo=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  geo.computeBoundingBox()
  return geo
}


// Abrasions belong to the enamel, independent of both camera and light.
// Dark brush marks run with the rolled steel. Short bright cuts expose
// the metal under chipped paint around the visor and at the lip.
function enamel(){
  const n=128
  const pixels=new Uint8Array(n*n*4)
  let seed=3009
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function mark(x:number,y:number,tone:number){
    const i=4*((y&(n-1))*n+(x&(n-1)))
    pixels[i]=pixels[i+1]=pixels[i+2]=max(9,min(255,tone))
    pixels[i+3]=255
  }
  for(let y=0;y<n;y++){
    const grain=20*noise()
    for(let x=0;x<n;x++){
      const wear=sin(PI*(x+3*y)/64)*cos(PI*(4*x-y)/64)
      const pit=noise()<.023
      mark(x,y,grain+129+94*noise()+31*wear-(pit?82:0))
    }
  }
  for(let i=0;i<75;i++){
    const u=n*noise(),v=n*noise(),a=PI*noise()
    const length=3+18*noise()**2
    for(let j=0;j<length;j++){
      const x=u+cos(a)*j,y=v+sin(a)*j
      mark(x,y,75+50*noise())
      if(noise()>.52)mark(x,y+1,254)
    }
  }
  const map=new DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

function rails(){
  return metal((add,box,rivet)=>{
    for(const d of [-1,1]){
      const x=d*.708
      box(x,2.77,-.064,.079,5.54,.18,.146)
      box(x,.033,-.064,.085,.066,.235,.093)
      box(x,2.81,.031,.048,5.46,.01,.46)
      for(let j=0;j<10;j++) rivet(x,.176+.539*j,.041,.013,.01,.7)
    }
    box(0,5.31,-.258,1.33,.36,.19,.076)
    // The broken call box hangs inside the right jamb. A seam behind
    // the front cover and the two empty screw seats stay on the post.
    box(.696,1.94,.054,.096,.337,.038,.102)
    for(const y of [1.804,2.076])rivet(.696,y,.081,.013,.016,.32)
    for(let i=0;i<2;i++){
      add(new CylinderGeometry(.005,.005,.176,6).translate(.688+.022*i,1.971,.108),.052)
    }
  })
}
function intercom(){
  return metal((add,box,rivet)=>{
    box(0,-.139,0,.187,.278,.091,.13)
    box(0,-.144,.049,.17,.252,.007,.41)
    for(const d of [-1,1])for(const y of [-.032,-.248])rivet(d*.068,y,.055,.006,.005,.072)
    for(let j=0;j<8;j++){
      const half=.064*sqrt(1-((j-3.5)/4.3)**2)
      box(0,-.045-.014*j,.054,2*half,.007,.002,.017)
    }
    rivet(0,-.205,.059,.03,.013,.064)
    rivet(0,-.205,.069,.023,.009,.65)
  })
}
function shutter(){
  return metal((add,box,rivet)=>{
    // The rubber shoe reaches the upper back first. The sheet metal
    // above it sits further back, leaving room for the helmet.
    box(0,.026,-.058,1.328,.052,.116,.024)
    box(0,.099,-.078,1.328,.094,.1,.13)
    box(0,.123,-.026,1.314,.019,.004,.52)
    for(const d of [-1,1])for(let i=0;i<4;i++)rivet(d*(.092+.165*i),.08,-.021,.014,.014,.65)
    const pitch=.182
    for(let i=0;i<11;i++){
      const y=.146+pitch*i
      box(0,y+.087,-.098,1.322,.174,.022,.184+.013*sin(9*i))
      box(0,y+.026,-.079,1.32,.031,.016,.335)
      box(0,y+.061,-.085,1.319,.008,.004,.06)
      box(0,y+.178,-.098,1.324,.008,.035,.038)
      for(const d of [-1,1])rivet(d*.612,y+.089,-.082,.012,.01,.361)
    }
    box(.367,.237,-.079,.311,.11,.015,.028)
    for(let j=0;j<4;j++)add(new BoxGeometry(.034,.091,.002).rotateZ(-.45).translate(.253+j*.074,.237,-.07),.51)
  })
}

function helmet(){
  return metal((add,box,rivet)=>{
    // Existing knit cap remains as a lining. Shallow pressed dome,
    // raised crown seam, folded visor, and an empty coin saddle.
    add(new SphereGeometry(1,28,12,0,2*PI,0,PI/2).scale(.116,.126,.15).translate(0,.148,-.007),.19)
    const seam=new TorusGeometry(.127,.0036,6,18,PI).scale(1.17,1,1).rotateY(PI/2)
    add(seam.translate(0,.148,-.007),.272)
    const rim=new TorusGeometry(.116,.004,6,30).scale(1,1.29,1).rotateX(PI/2)
    add(rim.translate(0,.148,-.007),.254)
    add(new SphereGeometry(1,20,7).scale(.111,.006,.085).translate(0,.15,.092),.053)
    for(const d of [-1,1]){
      rivet(d*.084,.159,.094,.006,.009,.475)
      box(tag.x+d*.027,.21,.115,.005,.037,.061,.092)
      box(tag.x+d*.027,.21,.146,.006,.031,.002,.622)
    }
    rivet(tag.x,.215,.126,.023,.042,.074)
  })
}
function coin(){
  return metal((add,box,rivet)=>{
    add(new CylinderGeometry(radius,radius,.007,36).rotateX(PI/2),.88)
    for(const d of [-1,1]){
      add(new TorusGeometry(.039,.002,5,36).translate(0,0,d*.0035),.94)
      for(let k=0;k<12;k++)rivet(.031*sin(k*PI/6),.031*cos(k*PI/6),d*.004,.002,.001,.017)
      // Embossed ward number, readable from either side in the tumble.
      for(let j=-1;j<2;j++)box(0,j*.019,d*.004,.021,.005,.001,.023)
      box(d*.013,0,d*.004,.005,.041,.001,.023)
    }
  })
}

// For a moving sleeve or back fold the highest vertex behind a blade
// need not be the point of contact. The blade can cross an edge between
// two vertices. Keep only the upper back neighbourhood in bind space.
type Profile={indices:number[],points:Vector3[],edges:number[]}
const profiles=new WeakMap<BufferGeometry,Profile>()
function profile(geometry:BufferGeometry){
  const found=profiles.get(geometry)
  if(found)return found
  const indices:number[]=[],points:Vector3[]=[],edges:number[]=[]
  const ids=new Map<number,number>()
  const key=(i:number)=>{
    const at=ids.get(i)
    if(at!==undefined)return at
    ids.set(i,indices.length)
    points.push(new Vector3())
    return indices.push(i)-1
  }
  const pos=geometry.attributes.position
  const selected=(i:number)=>pos.getY(i)>1.24&&pos.getY(i)<1.522&&pos.getZ(i)<-.067
  const ix=geometry.index
  const n=ix?ix.count:pos.count
  for(let i=0;i<n;i+=3){
    const a=ix?ix.getX(i):i,b=ix?ix.getX(i+1):i+1,c=ix?ix.getX(i+2):i+2
    if(selected(a)||selected(b)||selected(c))edges.push(key(a),key(b),key(b),key(c),key(c),key(a))
  }
  const result={indices,points,edges}
  profiles.set(geometry,result)
  return result
}
function restOn(mesh:SkinnedMesh,base:number){
  const {indices,points,edges}=profile(mesh.geometry)
  for(let i=0;i<points.length;i++){
    const v=mesh.getVertexPosition(indices[i],points[i]).applyMatrix4(mesh.matrixWorld)
    if(v.z<=lip)base=max(base,v.y)
  }
  for(let i=0;i<edges.length;i+=2){
    const a=points[edges[i]],b=points[edges[i+1]]
    if((a.z>lip)!==(b.z>lip))base=max(base,mix(a.y,b.y,(lip-a.z)/(b.z-a.z)))
  }
  return base
}

export class GiulioShutter extends Group{
  private readonly plate:MeshStandardMaterial
  readonly leaf:Mesh
  readonly cap:Mesh
  readonly guides:Mesh
  readonly receiver:Mesh
  private readonly die=coin()
  private readonly origin=new Vector3()
  private readonly launch=new Quaternion()
  private readonly heading=new Quaternion().setFromAxisAngle(up,-.58)
  private readonly spin=new Quaternion()
  private readonly wobble=new Quaternion()
  private releaseTime=NaN
  private quiet=0
  constructor(steel:MeshStandardMaterial){
    super()
    this.name='Giulio · serranda dei corrieri'
    this.plate=steel.clone()
    this.plate.map=enamel()
    this.plate.roughness=.635
    this.leaf=new Mesh(shutter(),this.plate)
    this.cap=new Mesh(helmet(),this.plate)
    this.guides=new Mesh(rails(),this.plate)
    this.receiver=new Mesh(intercom(),this.plate)
    this.add(this.leaf,this.cap,this.guides,this.receiver)
    this.visible=false
  }
  private wear(actor:Player){
    const {head}=actor.joints,f=actor.frame
    this.cap.position.copy(head.p).multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    this.cap.quaternion.copy(f.quaternion).multiply(head.q)
    this.cap.scale.setScalar(actor.height)
  }
  private seat(item:Mesh){
    item.quaternion.copy(this.cap.quaternion)
    item.position.copy(tag).multiply(this.cap.scale).applyQuaternion(item.quaternion).add(this.cap.position)
  }
  draw(actor:Player,p:Pose,deck:number,u:number,dead:boolean,item:Mesh){
    this.visible=true
    this.plate.opacity=p.opacity
    const quiet=p.quiet??1
    this.guides.position.set(center,deck,lip)
    this.receiver.position.set(center+.701,deck+1.94,lip+.112)
    const shiver=dead&&u>0?sin(11*u)*exp(-2.87*u)*quiet:0
    this.receiver.rotation.set(-.22-.102*shiver,0,.24+.31*shiver)
    let bottom=deck+3.212
    if(dead&&u>-.323){
      actor.frame.updateMatrixWorld(true)
      let support=restOn(actor.body,deck+.71)
      for(const cloth of actor.outfit)support=restOn(cloth,support)
      const close=ramp(u,-.323,0)
      const retort=u<0?0:abs(sin(29*u))*exp(-14*u)*.027*quiet
      bottom=mix(bottom,support+.006,close*close)+retort
    }
    this.leaf.position.set(center,bottom,lip)
    item.geometry=this.die
    item.scale.setScalar(1)
    const eject=.084
    if(!dead||u<=eject){
      this.wear(actor)
      this.seat(item)
      this.releaseTime=NaN
      return
    }

    // Reconstruct take-off even when a seek skips the impact. The
    // release point is cached relative to the deck, never to the neck.
    u-=eject
    const release=p.t-u
    if(abs(this.releaseTime-release)>.32||this.quiet!==quiet||!Number.isFinite(this.releaseTime)){
      const hold={...p,t:release}
      giulioPose(hold,eject,true,true)
      try{
        actor.pose(hold)
        this.wear(actor)
        this.seat(item)
        this.origin.copy(item.position)
        this.origin.y-=deck
        this.launch.copy(item.quaternion)
        this.quiet=quiet
        this.releaseTime=release
      }finally{actor.pose(p)}
    }
    this.wear(actor)
    const g=9.81
    const drop=1.54
    const flight=(sqrt(drop*drop+2*g*(this.origin.y-radius))-drop)/g
    const roll=max(0,u-flight)
    const t=min(u,flight)
    const bounce=min(roll,.152)
    const run=min(roll,.96)
    const distance=.896*run*(1-.5*run/.96)
    // A lean about the direction of travel lowers the centre onto the
    // raised rim. At rest the coin touches the deck on the beaded face.
    const fall=PI/2*ramp(roll,.47,.924)
    const wobble=.077*sin(29*roll)*span(roll,.04,.32,.49,.79)*quiet
    const tilt=fall+wobble
    const seat=max(radius*cos(tilt),.039*cos(tilt)+.002)+.0035*abs(sin(tilt))
    item.position.set(this.origin.x+1.102*t+.836*distance,
      deck+max(seat,this.origin.y-drop*u-.5*g*u*u)+.5*g*bounce*(.152-bounce),
      this.origin.z+1.204*t+.548*distance)
    item.quaternion.copy(this.launch).slerp(this.heading,ramp(u,.018,.412))
      .multiply(this.wobble.setFromAxisAngle(direction,tilt))
      .multiply(this.spin.setFromAxisAngle(axis,-(8.7*t+distance/radius)))
  }
  dispose(){
    this.leaf.geometry.dispose()
    this.cap.geometry.dispose()
    this.guides.geometry.dispose()
    this.receiver.geometry.dispose()
    this.plate.map?.dispose()
    this.plate.dispose()
    this.die.dispose()
  }
}
