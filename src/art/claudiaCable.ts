import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  Quaternion, Vector3, type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'
import type {WorldState} from '../world'

const {PI,max,min,cos,sin,abs}=Math
const cx=2.572,cz=-6.082,ledge=2.496,drumHeight=2.039,radius=.333
const front=1.236,rear=-1.145
const cut=-.69,hang=2.666,flight=.69,velocity=9.81*flight,brake=.068
// A slack wrist follows the end of the broken wire for a fraction of a
// second. Then the handle is carried outboard by the unravelling cable.
const give=(u:number,dead:boolean)=>dead?ramp(u,-.585,-.122):ramp(u,.213,.804)
const arc=(u:number,dead:boolean)=>dead?0:.393*span(u,.243,.482,.684,.81)
const swing=(t:number)=>.067*sin(1.81*t)
const seat=(u:number)=>ramp(u,-.067,.19)
function bladeZ(t:number){
  return front-.411*ramp(t,-.266,-.064)+.151*span(t,.188,.297,.368,.621)-.178*ramp(t,.394,.621)
}

// A different tooth catches each pulse. Resolve at contact time, including on seeks.
export function bladeContact(p:Vector3,t:number,deck:number){
  return p.set(cx+.199*sin(t*24),deck+drumHeight+radius,cz+bladeZ(t))
}

function drop(u:number){
  const t=min(flight,max(0,u-cut))
  const decel=max(0,min(brake,u))
  return 4.905*t*t+velocity*decel*(1-.5*decel/brake)
}

export function claudiaPose(p:Pose,u:number,result:boolean,dead:boolean){
  const calm=p.quiet??1
  const descend=dead?ramp(u,cut,-.032):0
  const touch=result&&!dead?seat(u):0
  const settle=result&&!dead?span(u,.044,.194,.232,.536):0
  const reach=result&&!dead?ramp(u,.206,.858):0
  const recoil=dead?span(u,.013,.076,.084,.269)*calm:0
  const jerk=dead?span(u,.123,.192,.208,.31)*calm:0
  const slump=dead?ramp(u,.038,.872):0
  const pendulum=swing(p.t)*calm*(1-ramp(u,-.689,-.177))
  const relax=give(u,dead)
  p.x=cx+pendulum-.073*reach
  p.z=cz
  p.floor+=hang-(dead?drop(u):(hang-ledge)*touch)
  p.yaw=0
  p.pace=p.travel=0
  p.aerial=(1-touch)*(1-descend)
  p.brace=.42+.41*touch
  p.hold=1-relax
  p.target=new Vector3(p.x+.382,p.floor+3.455-.309*settle,p.z+.202+arc(u,dead))
  p.grasp=new Quaternion().setFromEuler(new Euler(0,0,-3.1))
  p.collapse=.02+.156*settle+.074*recoil+.418*slump+.043*jerk
  p.lean=.005+.129*settle+.176*reach-.135*recoil+.423*slump
  p.look=-.47-.108*reach+.37*descend-.216*slump+.072*pendulum
  p.dip=.32+.09*sin(p.t*1.52)*calm*(1-relax)-.509*descend-.22*recoil+.212*jerk+.823*slump-.129*reach
  p.tilt=.088-.22*recoil+.265*slump
  p.roll=.081*(1-relax)+.152*recoil-.218*slump
  p.shift=.223*(1-relax)-.19*reach+.331*slump
  p.torsion=.167*reach-.26*slump+.11*jerk
  p.flinch=.43*recoil+.31*jerk
  p.exhausted=slump
  p.breath=(.89+.068*sin(p.t*2)+.84*settle+.79*recoil)*(1-slump)
  // The gilding is on the free hand. The glance follows it up, long
  // after the other shoulder has yielded the weight of the body.
  p.lateral=-1
  p.gesture=.579+.12*span(u,-.416,-.182,-.104,.057)+.368*reach-.31*slump
  p.extend=.217-.276*descend+.266*reach-.112*slump
  p.spare=.556+.43*descend-.713*slump-.29*reach
}

const focus=new Vector3()
export function claudiaLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const punch=dead?ramp(u,-.349,.163):ramp(u,.255,.959)
  const late=dead?ramp(u,.263,.863):0
  const deck=actor.frame.position.y-hang+(dead?drop(u):(hang-ledge)*seat(u))
  focus.set(cx,deck+(dead?4.033:4.268),cz+.061)
  if(dead){
    focus.y-=1.274*punch+.594*late
    focus.z+=.193*punch+.767*late
  }else{
    focus.lerp(actor.joints.head.bone.localToWorld(new Vector3(0,.068,.071)),.565*punch)
    if(actor.focusItem)focus.lerp(actor.focusItem,.71*punch)
  }
  camera.position.set(cx-1.032+(dead?.774:1.824)*punch-.393*late,
    deck+4.404+.087*punch-.841*late,cz+4.421-(dead?1.071:2.159)*punch)
  camera.lookAt(focus)
  camera.rotateZ(-.046+.079*punch)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  const zoom=(1.009+.731*punch+.511*late)*(dead?1:1+.11*punch)
  e[0]*=zoom
  e[5]*=zoom
  e[8]=.084-.066*punch
  e[9]=dead?.072-.176*punch:-.06-.039*punch
}

// Baked monochrome steel. No per-blade or per-rivet draw calls.
type Piece=(g:BufferGeometry,light:number)=>void
function assembly(build:(piece:Piece,bar:(x:number,y:number,z:number,w:number,h:number,d:number,t:number)=>void)=>void){
  const pieces:BufferGeometry[]=[]
  const piece:Piece=(g,light)=>{
    const a=g.attributes.position
    const rgb=new BufferAttribute(new Float32Array(3*a.count),3)
    for(let i=0;i<a.count;i++){
      const steel=light*(.91+.095*cos(14*a.getX(i)+38*a.getY(i))+.122*sin(269*a.getZ(i)))
      rgb.setXYZ(i,steel,steel,steel)
    }
    g.setAttribute('color',rgb)
    pieces.push(g)
  }
  build(piece,(x,y,z,w,h,d,m)=>piece(new BoxGeometry(w,h,d).translate(x,y,z),m))
  const g=mergeGeometries(pieces)
  for(const s of pieces)s.dispose()
  g.computeBoundingSphere()
  return g
}

function housing(){
  return assembly((piece,bar)=>{
    for(const d of [-1,1]){
      const x=d*.931
      for(const z of [front,rear]){
        bar(x,1.05,z,.104,2.1,.14,.088)
        bar(x,.046,z,.178,.092,.271,.155)
        bar(x,2.074,z,.125,.404,.521,.092)
        piece(new CylinderGeometry(.136,.17,.052,16).rotateZ(-PI/2).translate(x+.086*d,drumHeight,z),.32)
        piece(new CylinderGeometry(.072,.072,.062,6).rotateZ(-PI/2).translate(x+.143*d,drumHeight,z),.15)
      }
      bar(x,.903,0,.063,1.761,2.221,.056)
      bar(x,2.073,.022,.069,.347,1.862,.117)
      bar(d*.893,2.039,.044,.04,.147,2.161,.33)
      bar(x,2.359,.022,.084,.085,2.661,.338)
      for(let j=0;j<7;j++){
        const z=-.96+j*.32
        piece(new CylinderGeometry(.022,.022,.022,6).rotateZ(-PI/2).translate(1.006*d,2.358,z),.34)
      }
    }
    // A saddle catches the handle outside the swept radius of the blades.
    bar(.833,2.36,-.163,.118,.17,.406,.089)
    bar(.823,2.439,-.163,.133,.026,.376,.297)
    for(const z of [-.314,-.012])bar(.803,2.46,z,.073,.016,.038,.158)
    for(const z of [rear-.378,front+.378]){
      bar(0,.814,z,1.966,1.558,.063,.071)
      for(let i=0;i<5;i++)bar(0,.251+.287*i,z+.032,1.942,.054,.072,.098)
      bar(0,1.641,z,1.982,.097,.083,.161)
    }
  })
}
function shield(){
  return assembly((piece,bar)=>{
    bar(0,1.15,.027,1.728,1.061,.056,.098)
    bar(0,1.641,.052,1.728,.048,.088,.224)
    for(let i=0;i<5;i++)bar(0,.808+i*.156,.061,1.699,.015,.022,.168)
    for(const d of [-1,1])for(let i=0;i<5;i++){
      piece(new CylinderGeometry(.018,.018,.017,6).rotateX(PI/2).translate(d*.792,.75+i*.207,.063),.274)
    }
  })
}
function bridge(){
  return assembly((piece,bar)=>{
    bar(0,-.061,.193,1.713,.047,1.609,.096)
    for(let i=0;i<15;i++)bar(0,-.017,-.559+.107*i,1.719,.034,.105,i%2?.2:.31)
    for(const d of [-1,1]){
      bar(.866*d,-.036,.19,.014,.072,1.654,.366)
      for(let i=0;i<7;i++)piece(new CylinderGeometry(.014,.014,.006,6)
        .translate(.818*d,.002,-.492+i*.234),.056)
    }
  })
}
function handle(){
  return assembly((piece)=>{
    piece(new CylinderGeometry(.0199,.0199,.338,16).rotateX(PI/2),.192)
    for(const d of [-1,1]){
      piece(new CylinderGeometry(.039,.039,.025,12).rotateX(PI/2).translate(0,0,.151*d),.415)
      piece(new CylinderGeometry(.012,.017,.23,9).translate(0,.115,.151*d),.144)
      piece(new CylinderGeometry(.012,.012,.17,9).rotateX(-1.11*d).translate(0,.267,.075*d),.213)
    }
    piece(new CylinderGeometry(.019,.032,.081,9).translate(0,.333,0),.46)
  })
}

// Spiral feed. Each hardened disc has two bevels and seven hooked teeth.
// The teeth are part of the continuous disc, including its inside return.
const pitch=2*PI/7,offset=.146,width=.037
function cutter(){
  const profile=[[0,.219],[.067,.239],[.309,.284],[.477,.325],[.595,radius],[.619,.276],[.672,.226],[.743,.218]]
  const vertex:number[]=[],faces:number[]=[],uv:number[]=[]
  const n=7*profile.length
  for(let i=0;i<n;i++){
    const [phi,r]=profile[i%profile.length],a=phi+pitch*Math.floor(i/profile.length)
    const ring=[[-width,.131],[-width,r-.019],[-width+.013,r],[width-.013,r],[width,r-.019],[width,.131]]
    for(let j=0;j<6;j++){
      const [x,rad]=ring[j]
      vertex.push(x,rad*cos(a),rad*sin(a))
      uv.push(i/n,j/6)
      const A=6*i+j,B=6*i+(j+1)%6,C=6*((i+1)%n)+(j+1)%6,D=6*((i+1)%n)+j
      faces.push(A,B,C,A,C,D)
    }
  }
  const g=new BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position',new BufferAttribute(new Float32Array(vertex),3))
  g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  g.computeVertexNormals()
  return g
}
function axle(){
  return assembly(piece=>{
    const disc=cutter()
    piece(new CylinderGeometry(.131,.131,1.746,26).rotateZ(PI/2),.129)
    for(let j=-5;j<=5;j++){
      const x=j*offset
      piece(disc.clone().rotateX(j*.236).translate(x,0,0),.341+.09*cos(j*1.52))
      piece(new CylinderGeometry(.174,.174,offset-2*width,20).rotateZ(PI/2).translate(x+.5*offset,0,0),.074)
    }
    disc.dispose()
  })
}

const up=new Vector3(0,1,0)
const ribbonCount=12,flakes=39
const hash=(k:number)=>{const a=sin(k*49.73+37.84)*457.233;return a-Math.floor(a)}
const drift=Array.from({length:flakes},(_,i)=>[hash(i),hash(i+60),hash(i+120),hash(i+180)])
const released=(t:number)=>min(.405,max(0,t+.585))
const pendulumArm=(p:Pose,u:number)=>swing(p.t)*(p.quiet??1)*(1-ramp(u,cut,-.282))
const opening=(u:number,dead:boolean)=>dead?ramp(u,-.681,-.585):ramp(u,.096,.213)

export class ClaudiaCable extends Group{
  private readonly steel=new MeshStandardMaterial({
    vertexColors:true,metalness:.43,roughness:.43,transparent:true
  })
  private readonly frame=new Mesh(housing(),this.steel)
  private readonly plate=new Mesh(shield(),this.steel)
  readonly shelf=new Mesh(bridge(),this.steel)
  readonly yoke=new Mesh(handle(),this.steel)
  readonly blade=new Mesh(axle(),this.steel)
  readonly back=new Mesh(this.blade.geometry,this.steel)
  private readonly initial=this.blade.geometry.attributes.color.array.slice()
  private readonly coat=Float32Array.from({length:this.initial.length/3},(_,i)=>{
    const a=this.blade.geometry.attributes.position
    const x=a.getX(i),r=Math.hypot(a.getY(i),a.getZ(i))
    const grain=sin(27*x+12*a.getY(i))*.067+.09*cos(64*a.getZ(i))
    return min(.98,ramp(r+grain,.127,.271)*ramp(abs(x),.87,.21))
  })
  private wet=-1
  private readonly cable=new InstancedMesh(
    new CylinderGeometry(1,1,1,9),new MeshStandardMaterial({color:0x888888,roughness:.51,transparent:true}),12
  )
  private readonly leaf=new InstancedMesh(
    new BoxGeometry(1,1,1),new MeshStandardMaterial({
      color:0xfdfdfd,emissive:0x666666,metalness:.38,roughness:.18,transparent:true,side:DoubleSide
    }),ribbonCount+flakes
  )
  private readonly instanceTransform=new Matrix4()
  private readonly tip=new Vector3()
  private readonly line=new Vector3()
  private readonly point=new Vector3()
  private readonly size=new Vector3()
  private readonly turn=new Quaternion()
  private readonly plane=new Euler()
  private readonly stroke=new Vector3()
  private readonly focus=new Vector3()
  constructor(){
    super()
    this.name='Claudia · cavo del trituratore'
    this.shelf.name='Mensola estraibile'
    this.blade.name='Cesoie anteriori'
    this.back.name='Cesoie posteriori'
    this.leaf.name='Foglia battuta'
    this.yoke.name='Staffa di recupero'
    this.cable.frustumCulled=this.leaf.frustumCulled=false
    this.cable.instanceMatrix.setUsage(DynamicDrawUsage)
    this.leaf.instanceMatrix.setUsage(DynamicDrawUsage)
    ;(this.blade.geometry.attributes.color as BufferAttribute).setUsage(DynamicDrawUsage)
    this.add(this.frame,this.plate,this.shelf,this.blade,this.back,this.cable,this.yoke,this.leaf)
    this.visible=false
  }

  // Local to the axle, so the marks continue to circulate as the shaft coasts.
  private stain(wet:number){
    if(wet===this.wet)return
    this.wet=wet
    const rgb=this.blade.geometry.attributes.color
    for(let i=0;i<rgb.count;i++){
      const m=this.initial[3*i],a=this.coat[i]*wet
      rgb.setXYZ(i,m+(.239-m)*a,m*(1-a),m*(1-a))
    }
    rgb.needsUpdate=true
  }
  private cord(a:Vector3,b:Vector3,r:number){
    this.line.subVectors(b,a)
    this.point.addVectors(a,b).multiplyScalar(.5)
    this.size.set(r,this.line.length(),r)
    this.turn.setFromUnitVectors(up,this.line.normalize())
    this.cable.setMatrixAt(this.cable.count++,this.instanceTransform.compose(this.point,this.turn,this.size))
  }
  private strand(p:Pose,u:number,dead:boolean){
    const relax=give(u,dead)
    const flex=opening(u,dead)
    const top=this.yoke.position
    top.copy(p.target!).sub(this.position)
    top.z-=arc(u,dead)
    top.x+=-.0049+.123*flex**2.88*(1-relax)
    top.y+=.001+(.044*flex+.035*flex**2)*(1-relax)
    if(dead){
      const release=released(u)
      top.x+=.42*ramp(release,0,.33)
      // The short tail lands in the outboard pocket of the casing.
      top.z-=.365*ramp(release,0,.405)
      top.y-=1.0494*ramp(release,.127,.405)
    }else{
      top.x+=.13*relax
      top.y+=.478*ramp(u,.23,.724)
    }
    this.cable.count=0
    const curl=dead?ramp(u,cut,-.282):0
    const a=this.stroke.set(top.x,top.y+.373,top.z)
    const b=this.tip.set(.377,7.166,.202)
    if(!dead||u<=cut){
      this.cord(a,b,.016)
    }else{
      const k=(p.quiet??1)*curl
      // The two torn ends start at exactly the same point.
      const bend=-k*(.16+.052*sin(12*u))
      const q=this.focus.copy(a)
      for(let j=1;j<=6;j++){
        const f=j/6
        const reach=.362*f
        this.tip.set(a.x+bend*f*f-.46*pendulumArm(p,u)*f,a.y+reach*(1-.919*curl*f),a.z-.247*curl*f)
        this.cord(q,this.tip,.014)
        q.copy(this.tip)
      }
      this.tip.set(.377,7.166,.202)
      q.set(.377+.46*swing(p.t)*(1-curl)*(p.quiet??1)-.091*k,hang+3.455+.374+.362+.214*curl,.202+.101*k)
      this.cord(q,this.tip,.016)
      for(let j=0;j<3;j++){
        this.stroke.copy(q)
        this.stroke.x+=(j-1)*.059*k
        this.stroke.y-=.107*curl
        this.stroke.z+=.048*sin(8*u+j*2)*k
        this.cord(q,this.stroke,.0041)
      }
    }
    this.cable.instanceMatrix.needsUpdate=true
  }
  private decorate(actor:Player,u:number,dead:boolean,calm:number){
    this.leaf.count=0
    // A skinned sample on the distal right finger keeps the foil in place
    // through both the grip morph and the recoil of the wrist.
    actor.frame.updateMatrixWorld(true)
    actor.body.getVertexPosition(11067,this.focus).applyMatrix4(actor.body.matrixWorld)
    actor.focusItem=this.focus
    const glitter=dead?0:span(u,.646,.858,.926,1.183)
    this.leaf.material.emissive.setScalar(dead?.86:.258+.698*glitter*calm)
    const w=dead?1-ramp(u,.081,.224):1
    if(w>.001){
      const a=this.stroke.copy(this.focus).sub(this.position)
      const b=this.tip
      for(let i=1;i<=ribbonCount;i++){
        const f=i/ribbonCount
        b.copy(this.focus).sub(this.position)
        b.x-=.077*w*f
        b.y+=w*(.037*sin(f*PI)-.042*f+.018*f*calm*sin(4*f+u*7))
        b.z+=w*(.071*f+.004*sin(11*f))
        this.size.set(.012*(1-.76*f)*w,.00121,a.distanceTo(b)*1.12)
        this.turn.setFromUnitVectors(this.point.set(0,0,1),this.line.subVectors(b,a).normalize())
        this.point.addVectors(a,b).multiplyScalar(.5)
        this.leaf.setMatrixAt(this.leaf.count++,this.instanceTransform.compose(this.point,this.turn,this.size))
        a.copy(b)
      }
    }
    if(dead&&u>.047)for(let i=0;i<flakes;i++){
      const [r,t,h,k]=drift[i]
      const e=ramp(u,.047+.128*t,.437+.296*k)
      if(!e)continue
      // Surface coordinates on the bevel of an actual moving tooth.
      const j=(i%9)-4
      const x=j*offset+(i%2===0?1:-1)*.008
      const angle=this.blade.rotation.x+j*.236+pitch*Math.floor(7*h)+.539
      const m=1-e
      const l=.3294+.0006*t
      this.point.set(x+.009*m*sin(12*u+i),drumHeight+l*cos(angle),this.blade.position.z+l*sin(angle))
      this.line.copy(this.focus).sub(this.position)
      this.point.lerp(this.line,m)
      this.point.y+=calm*.49*sin(PI*e)
      this.point.x+=m*sin(23*u+k*PI)*.072*calm
      this.size.set(.014+.013*h,.0021,.017+.014*r)
      this.turn.setFromEuler(this.plane.set(angle-.237,m*(7*t+3.7*u),m*6.2*h))
      this.leaf.setMatrixAt(this.leaf.count++,this.instanceTransform.compose(this.point,this.turn,this.size))
    }
    this.leaf.instanceMatrix.needsUpdate=true
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    item.visible=false
    this.visible=p.opacity>.01
    this.position.set(cx,deck,cz)
    this.steel.opacity=this.leaf.material.opacity=this.cable.material.opacity=p.opacity
    const calm=s.reduced?.32:1
    const pull=dead?0:ramp(u,-.35,.04)
    this.shelf.position.set(-1.782*(1-pull),ledge,.046)
    const feed=dead?ramp(u,-.266,-.064):0
    this.blade.position.set(0,drumHeight,dead?bladeZ(u):front)
    this.back.position.set(0,drumHeight,rear+.306*feed)
    this.plate.position.z=this.blade.position.z
    const engage=dead?ramp(u,-.05,.13):0
    // Integrate the cubic brake, keeping angular velocity continuous.
    const a=dead?0:min(1,max(0,(u+.35)/.39))
    const slowed=dead?0:.39*a*a*a*(1-.5*a)+max(0,u-.04)
    const spin=calm*(4.029*s.time-2.617*slowed)
    const roll=dead?6.24*max(0,u)*calm*(1-.18*ramp(u,.36,.929)):0
    this.blade.rotation.x=-spin-roll
    this.back.rotation.x=spin+roll
    this.stain(engage)
    const open=opening(u,dead)
    if(open>0)actor.body.morphTargetInfluences![1]*=1-open*(1-ramp(give(u,dead),.32,1))
    this.strand(p,u,dead)
    this.decorate(actor,u,dead,calm)
  }
  dispose(){
    this.frame.geometry.dispose()
    this.plate.geometry.dispose()
    this.blade.geometry.dispose()
    this.shelf.geometry.dispose()
    this.yoke.geometry.dispose()
    this.steel.dispose()
    this.cable.dispose()
    this.cable.geometry.dispose()
    this.cable.material.dispose()
    this.leaf.dispose()
    this.leaf.geometry.dispose()
    this.leaf.material.dispose()
  }
}
