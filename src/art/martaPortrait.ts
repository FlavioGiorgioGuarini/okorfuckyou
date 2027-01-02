import {
  BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,Euler,Group,Matrix4,Mesh,
  MeshStandardMaterial,Quaternion,Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'
import type {Player,Pose} from './castMotion'
import {mix,smooth,type P} from './ink'
import {deck as walkway} from './trestles'

const {PI,sin,cos,min,max,abs}=Math
const hinge=.051,half=.088,edge=.064
const ramp=(t:number,a:number,b:number)=>smooth((t-a)/(b-a))
const span=(t:number,a:number,b:number,c:number,d:number)=>ramp(t,a,b)*(1-ramp(t,c,d))
const turn=(x:number,y:number,z:number)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const grasp=turn(0,-.52,0).multiply(turn(PI/2,PI/2,0))
const fingertip=new Vector3(.047,-.143,.029)
const palm=new Vector3(.43,.2,.9).normalize()
const across=new Vector3(.81,-.43,-.675)
const down=across.clone().cross(palm).normalize()
const indicate=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(palm,down,palm.clone().cross(down)))
const tip=new Vector3(),pivot=new Vector3(),orient=new Quaternion(),tmp=new Vector3(),tmpQ=new Quaternion()
const euler=new Euler(0,0,0,'YXZ')

// The print starts at the labial seam. A distinct swipe across the collar
// precedes showing the other bride. Wait and loss leave the hands free.
export function martaPose(p:Pose,u:number,result:boolean,dead:boolean){
  if(result&&!dead)p.photo=u
  const lift=dead?ramp(u,.05,.39):ramp(u,.086,.37)
  const save=result&&!dead
  const follow=save?span(u,.066,.3,.85,1.3):0
  p.look=mix(.26+.07*sin(p.t*1.1),save?.34-.21*follow:p.look,lift)
  p.dip=mix(.075+.028*sin(p.t*1.7),save?.065+.37*follow:p.dip,lift)
  p.tilt=mix(-.045,save?-.08+.16*follow:p.tilt??0,lift)
  p.gesture=mix(.44,save?.39:p.gesture??0,lift)
  p.spare=mix(.29,save?.23:p.spare??.34,lift)
  p.extend=mix(.17,save?.11:p.extend??0,lift)
}

// Solve the contact once in skeleton space. Both IK chains and the mesh
// use the identical frame, including seeks and a fluctuating breath.
function position(actor:Player,u:number){
  const {head,ribcage}=actor.joints
  orient.copy(head.q).multiply(tmpQ.setFromEuler(euler.set(-.654,.016,-.026,'YXZ')))
  pivot.set(-.003,.036,.085).applyQuaternion(head.q).add(head.p)
    .sub(tmp.set(0,edge,-.00265).applyQuaternion(orient))
  if(u<=.054)return
  const drop=ramp(u,.054,.36),stroke=ramp(u,.315,.582)
  const offer=ramp(u,.548,.957),close=ramp(u,1.53,2.1)
  const lift=.034*sin(PI*drop)
  tmp.set(.032-.057*stroke,.174+.038*stroke,.156-.011*stroke)
    .applyQuaternion(ribcage.q).add(ribcage.p)
  pivot.lerp(tmp,drop)
  pivot.z+=lift
  orient.slerp(tmpQ.setFromEuler(euler.set(.044,.12,-.22+.32*stroke,'YXZ')),drop)
  pivot.lerp(tmp.set(.03,1.365+.014*sin(PI*offer),.414),offer)
  orient.slerp(tmpQ.setFromEuler(euler.set(-.192,.243,.073,'YXZ')),offer)
  pivot.lerp(tmp.set(.037,1.29,.257),close)
  orient.slerp(tmpQ.setFromEuler(euler.set(-.18,.21,-.076,'YXZ')),close)
}

export function martaHand(actor:Player,u:number,d:number,goal:Vector3,hand:Quaternion,pole:P){
  position(actor,u)
  if(d===1){
    const acquire=ramp(u,-.41,-.065)
    const target=tmp.set(half+.078,-.024,.01185).applyQuaternion(orient).add(pivot)
    // Approach the edge from the outside so the opened thumb clears it.
    target.x+=.097*span(u,-.42,-.22,-.19,-.065)
    goal.lerp(target,acquire)
    hand.slerp(tmpQ.copy(orient).multiply(grasp),acquire)
    pole[0]=mix(pole[0],.85,acquire)
    pole[1]=mix(pole[1],-.63,acquire)
  }else{
    const point=span(u,.591,1.045,1.419,1.747)
    hand.slerp(tmpQ.copy(orient).multiply(indicate),point)
    goal.lerp(tmp.set(-.032,-.004+.005*span(u,1.07,1.17,1.22,1.39),.039+.046*ramp(1-point,0,.074))
      .applyQuaternion(orient).add(pivot)
      .sub(tip.copy(fingertip).applyQuaternion(tmpQ)),point)
    pole[0]=mix(pole[0],-.9,point)
    pole[1]=mix(pole[1],-.34,point)
  }
}

// Luminance belongs to the paper itself. Twin profiles, a veil, a dark
// jacket, the little bouquet and the emulsion border all bend with it.
function emulsion(x:number,y:number){
  const grain=sin(167*x+31*y)*sin(19*x-88*y)
  const frame=max(abs(x),abs(y-.056)+.049)
  if(frame>.89)return .71+.042*grain
  if(frame>.864)return .125
  const side=x>0?1:-1
  const X=abs(x),a=X-.311
  const v=y-.216+(side>0?.047:0)
  const arch=(abs(x*4)%1)
  let c=.31+.23*y-.13*X-(arch<.075?.17:0)+.16*sin(x*11+y*.6)**6
  if(X>.46+.22*v&&X<.63-.33*v&&y<.56&&side<0)c=.56+.07*cos(128*x+18*y)
  if(a*a*2.7+(v-.15)**2<.15||side>0&&(a-.132)**2*2+(v+.016)**2<.094)
    c=.033+.09*(sin(41*a+12*v)**10)
  const cheek=a+.041-.102*v
  if(y<-.057&&X<.731&&y<-.11-.72*abs(a)){
    const neck=y>-.21&&abs(a)<.089
    const lapel=abs(a+.045)<-.21*(y+.123)
    c=neck?.175:side<0||lapel?.64+.12*cos(44*a-7*y):.047+.05*cos(19*a+6*y)
  }
  if(cheek**2*3.2+v*v<.084&&v<.196-.77*a||a<-.11&&a>-.24+abs(v+.023)*.63&&v>-.081&&v<.073){
    c=.395-.75*a-.195*abs(v)
    if(v>.052&&v<.098&&a<-.018||abs(v+.139)<.017&&a<-.084)c*=.37
  }
  if((x+.08)**2*1.6+(y+.561)**2<.047)c=.16+.55*sin(31*x+41*y)**2
  return max(.006,c+.052*grain)
}

function print(){
  const p:number[]=[],col:number[]=[],idx:number[]=[]
  const nx=80,ny=52
  function dot(x:number,y:number,face:boolean){
    // Three unequal impressions cut into the bitten margin. A displaced
    // fold makes the damage legible even with the print in shadow.
    const near=1-ramp(abs(x),.094,.253)
    const teeth=max(0,cos(51*x-.34))**.45*near
    const tuck=near*ramp(y,.68,.993)
    const z=-.00265*tuck-.00057*x*x+.00045*x*y+.00073*teeth*ramp(y,.71,.99)
    const crease=teeth*ramp(y,.765,.95)
    p.push(x*half,y*edge-.0029*crease,z+(face?.00048:-.00048))
    const tone=face?emulsion(x,y):.415+.029*cos(4*x-1.42*y)
    const blood=crease*.92
    col.push(mix(tone,.146,blood),mix(tone,.002,blood),mix(tone,.004,blood))
    return p.length/3-1
  }
  const offset=(nx+1)*(ny+1)
  for(const face of [true,false]){
    for(let y=0;y<=ny;y++){
      for(let x=0;x<=nx;x++){
        const i=dot(2*x/nx-1,2*y/ny-1,face)
        if(y&&x){
          if(face)idx.push(i-nx-2,i-nx-1,i,i-nx-2,i,i-1)
          else idx.push(i,i-nx-1,i-nx-2,i-1,i,i-nx-2)
        }
      }
    }
  }
  function wall(i:number,j:number){idx.push(i,i+offset,j+offset,i,j+offset,j)}
  for(let j=0;j<nx;j++){
    wall(j,j+1)
    wall(ny*(nx+1)+j+1,ny*(nx+1)+j)
  }
  for(let j=0;j<ny;j++){
    wall(j*(nx+1)+nx,(j+1)*(nx+1)+nx)
    wall((j+1)*(nx+1),j*(nx+1))
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(col),3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

const floorTurn=turn(-PI*.5,.373,0)
const stopZ=-4.53
// The wet apron below the guard's door in corridor.carve sits 14 mm
// above the main walkway. Both planes compress with RailTravel.vertical.
const apronRise=-3.57-walkway

type Machine=(block:(x:number,y:number,z:number,w:number,h:number,l:number,c:number)=>void,
  stud:(x:number,y:number,z:number,r:number,c:number)=>void)=>void
function forge(machine:Machine){
  const sections:BufferGeometry[]=[]
  const add=(g:BufferGeometry,c:number)=>{
    g.setAttribute('color',new BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(c),3))
    sections.push(g)
  }
  machine((x,y,z,w,h,l,c)=>add(new BoxGeometry(w,h,l).translate(x,y,z),c),
    (x,y,z,r,c)=>add(new CylinderGeometry(r,r,.017,8).rotateX(PI/2).translate(x,y,z),c))
  const g=mergeGeometries(sections)
  sections.forEach(p=>p.dispose())
  return g
}

export class MartaPortrait extends Group{
  private readonly print=print()
  private readonly steel=new MeshStandardMaterial({vertexColors:true,metalness:.44,roughness:.48,transparent:true})
  private readonly press=new Mesh(forge((box,stud)=>{
    box(0,.068,0,1.386,.136,.704,.074)
    box(0,.013,.361,1.385,.026,.018,.39)
    box(0,.123,.36,1.385,.026,.016,.26)
    for(const d of [-1,1]){
      box(d*.592,.202,-.025,.105,.132,.468,.13)
      box(d*.592,.279,-.025,.172,.022,.508,.254)
    }
    for(let i=-5;i<=5;i++)stud(i*.124,.072,.36,.017,.32)
    for(let i=-2;i<=2;i++)box(i*.107,.006,-.364,.086,.012,.024,.173)
  }),this.steel)
  private readonly door=new Mesh(forge((box,stud)=>{
    // A real slot under a moving steel door. The plate never covers the
    // gap the photograph must cross, even at its most curled corner.
    const bottom=.075
    box(0,bottom+.127,0,1.82,.254,.067,.117)
    box(0,bottom+.012,.042,1.82,.024,.017,.34)
    box(0,bottom+.235,.04,1.82,.038,.013,.27)
    for(let i=-6;i<=6;i++)stud(i*.126,bottom+.127,.042,.019,.34)
    for(const d of [-1,1]){
      box(d*.874,1.716,0,.072,2.774,.074,.115)
      box(d*.874,1.716,.046,.026,2.774,.018,.338)
      for(let j=0;j<9;j++)stud(d*.874,.473+j*.297,.063,.013,.254)
    }
    box(.808,1.24,.006,.06,.22,.059,.18)
    stud(.807,1.226,.044,.026,.67)
  }),this.steel)
  private readonly origin=new Vector3()
  private readonly start=new Quaternion()
  private readonly scaleAtRelease=new Vector3()
  private rest=0
  private ready=false
  private take?:number
  private reduced=false

  constructor(){
    super()
    this.name='Guardiola di Marta'
    this.press.name='Controsoffitto mobile'
    this.door.name='Porta della guardiola'
    this.add(this.press,this.door)
    this.visible=false
  }

  private seated(a:Player,u:number,item:Mesh){
    const f=a.frame
    position(a,u)
    item.position.copy(pivot).multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    item.quaternion.copy(f.quaternion).multiply(orient)
    item.scale.setScalar(f.scale.y)
  }

  draw(s:WorldState,a:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean,solve:(s:WorldState,deck:number)=>Pose){
    this.visible=true
    this.steel.opacity=p.opacity
    item.geometry=this.print
    const f=a.frame,head=a.joints.head
    const top=tmp.set(0,.248,-.014).applyQuaternion(head.q).add(head.p)
    const cap=(top.y+.074*(1-cos(p.dip))+.046*(1-cos(p.tilt??0)))*f.scale.y
    const close=dead?ramp(u,-.41,.006):0
    this.press.position.set(-2.919,deck+mix(3.21,cap,close),-5.69)
    this.door.position.set(-2.919-(dead?0:1.88*ramp(u,-.3,.52)),deck,stopZ)
    if(!dead||u<hinge){
      this.ready=false
      this.seated(a,dead?-1:u,item)
      return
    }
    const dt=u-hinge
    if(!this.ready||this.take!==s.introId||this.reduced!==s.reduced){
      const at={...s,time:s.time-dt,shotAge:reactionTiming(s.stage,true)+hinge}
      try{
        a.pose(solve(at,deck))
        this.seated(a,-1,item)
        this.origin.copy(item.position)
        this.origin.y-=deck
        this.start.copy(item.quaternion)
        this.scaleAtRelease.copy(item.scale)
        this.rest=-this.print.boundingBox!.min.z*item.scale.z
      }finally{a.pose(p)}
      this.take=s.introId
      this.reduced=s.reduced
      this.ready=true
    }

    // The downstroke drives air under the shutter. Let the fold flatten
    // before contact, then spend the remaining speed sliding on tile.
    // Keep elapsed slide distance independent of the current kick. Only
    // the support plane follows the vertical motion of the platform.
    const flight=Math.sqrt((this.origin.y-this.rest-apronRise)/4.905)
    const t=min(dt,flight),k=t/flight,slip=min(1,(dt-t)/.586)
    const air=sin(PI*k)*(s.reduced?.19:1)
    const run=slip*(2-slip)
    item.scale.copy(this.scaleAtRelease)
    item.quaternion.copy(this.start).slerp(floorTurn,ramp(k,.005,.881))
    if(k<.88){
      const tremor=air*(1-ramp(k,.72,.88))
      item.rotateZ(.43*tremor*sin(k*7.7))
      item.rotateX(.21*tremor*cos(k*8.46))
    }
    item.position.copy(this.origin)
    item.position.x+=.198*k+.101*air*sin(k*5)+.113*run
    item.position.z+=(-4.784-this.origin.z)*k+.619*run+.097*air
    item.position.y=deck+max(this.rest+apronRise*deck/walkway,this.origin.y-4.905*dt*dt)
  }

  dispose(){
    this.print.dispose()
    this.door.geometry.dispose()
    this.press.geometry.dispose()
    this.steel.dispose()
  }
}
