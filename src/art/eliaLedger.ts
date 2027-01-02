import {
  BoxGeometry,BufferGeometry,CatmullRomCurve3,CylinderGeometry,ExtrudeGeometry,Float32BufferAttribute,
  Group,Mesh,MeshStandardMaterial,Path,Shape,SphereGeometry,TubeGeometry,Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp} from './castMotion'

const {sin,cos,PI}=Math
const segments=96,sides=8
const lip=new Vector3(.009,-.113,.00645)
const partAt=.307,wetted=.209
const length=(reduced:boolean)=>reduced?.026:.056

// Millimetres in the book's own coordinates. Each side of the spine has
// a sewn block with a stepped fore-edge. The back is the hand contact plane.
function register(turning:boolean){
  const pieces:BufferGeometry[]=[]
  function add(shape:BufferGeometry,tone:number){
    const g=shape.index?shape.toNonIndexed():shape
    if(g!==shape)shape.dispose()
    g.setAttribute('color',new Float32BufferAttribute(new Float32Array(3*g.attributes.position.count).fill(tone),3))
    pieces.push(g)
  }
  function box(x:number,y:number,z:number,w:number,h:number,b:number,tone:number,angle=0){
    const steps=turning?Math.ceil(w/8):1
    add(new BoxGeometry(w,h,b,steps).rotateZ(angle).translate(x,y,z),tone)
  }
  function rules(x:number,z:number){
    box(x,90,z,91,2,.25,.135)
    box(x,84,z,66,2,.25,.23)
    box(x-32,54,z,1.4,48,.25,.29)
    for(let i=0;i<4;i++){
      box(x,74-11*i,z,91,.99,.2,.29)
      box(x-21,79-11*i,z,.3+5*i,1.7,.3,.125)
    }
    for(let i=0;i<7;i++){
      const y=-24-i*11
      box(x,y,z,91,1,.21,.23)
      box(x-38,y+5,z,8,2,.25,.18)
      box(x-16,y+5,z,19+7*sin(13*i),1.6,.24,.14,.08*sin(i))
      box(x+19,y+6,z,34+12*cos(5*i),1.2,.25,.16,-.058*cos(i))
    }
  }
  if(turning){
    box(56,0,0,112,212,1,.84)
    rules(56,.53)
    // The verso shows an earlier admissions table and two rubbed signatures.
    for(let i=0;i<11;i++)box(55,84-i*13,-.55,86,.95,.18,.38)
    for(const x of [12,35,83,98])box(x,19,-.55,.9,130,.18,.32)
    for(let i=0;i<9;i++){
      box(53+2*sin(7*i),78-i*13,-.56,19+13*cos(3*i),1.6,.19,.16,.08*sin(i))
      box(23,78-i*13,-.56,9+4*sin(5*i),1.5,.19,.15)
    }
    box(50,-77,-.55,77,1,.18,.4)
    for(let i=0;i<8;i++)box(30+i*6,-70+2*sin(i),-.56,12+7*sin(4*i),1.4,.19,.08,cos(i)*1.01)
    // The ink bars conceal the pressure impression on the next leaf.
    for(let i=0;i<4;i++)box(55+sin(7*i)*3,9+i*7,.67,91+8*cos(i),7.3,.4,.018+.012*i,.015*sin(i))
  }else{
    box(0,0,-23,246,227,11,.029)
    for(const d of [-1,1]){
      for(let j=0;j<5;j++)box(59*d,0,-15.25+4.5*j,116-j,218-j*1.5,4.5,j===4?.94:.29+.045*j)
      box(119*d,0,-15,2,220,1,.22)
      for(const sy of [-1,1])box(119*d,sy*103,-14,5,14,2,.35)
      rules(58*d,5.04)
    }
    for(let j=-4;j<=4;j++)box(0,j*23,2,1.8,12,2,.19)
    for(let j=0;j<3;j++)box(-65,9+8*j,5.1,70+14*sin(j),2.3,.25,.21)
    // Embossed type, including the open counters, has a bevel that catches
    // the raking light when Elia turns the book towards the player.
    function letter(x:number,outline:number[],counter?:number[]){
      const path=(p:Path,points:number[])=>{
        p.moveTo(points[0],points[1])
        for(let i=2;i<points.length;i+=2)p.lineTo(points[i],points[i+1])
        p.closePath()
      }
      const face=new Shape()
      path(face,outline)
      if(counter){const hole=new Path();path(hole,counter);face.holes.push(hole)}
      const stamp=new ExtrudeGeometry(face,{depth:.8,bevelThickness:.55,bevelSize:.6,bevelSegments:1})
      add(stamp.translate(x,5,5.55),.24)
    }
    const a=[0,0,8,34,15,34,23,0,17,0,15,8,8,8,6,0],hole=[9,14,14,14,11.5,25]
    letter(9,a,hole)
    letter(35,[0,0,0,34,6,34,6,6,17,6,17,0])
    letter(55,[0,0,0,34,6,34,12,19,18,34,24,34,24,0,18,0,18,19,12,8,6,19,6,0])
    letter(82,a,hole)
  }
  const g=mergeGeometries(pieces)
  for(const piece of pieces)piece.dispose()
  g.scale(.001,.001,.001)
  g.computeBoundingBox()
  return g
}

function ink(){
  const line=new CatmullRomCurve3([
    new Vector3(.112,-.004,0),new Vector3(.069,-.004,0),new Vector3(.041,-.005,0),
    new Vector3(.026,-.012,0),new Vector3(.016,-.031,0),new Vector3(.012,-.056,0),
    new Vector3(.013,-.074,0),new Vector3(.009,-.091,0),new Vector3(lip.x,lip.y,0)
  ])
  const g=new TubeGeometry(line,segments,.0047,sides,false)
  const p=g.attributes.position
  for(let i=0;i<=segments;i++){
    const u=i/segments,c=line.getPointAt(u)
    const radius=1-.6*ramp(u,.23,.58)+.08*sin(u*39)+.16*ramp(u,.89,1)
    for(let j=0;j<=sides;j++){
      const k=i*(sides+1)+j
      p.setXY(k,c.x+radius*(p.getX(k)-c.x),c.y+radius*(p.getY(k)-c.y))
    }
  }
  g.scale(1,1,.3)
  g.translate(0,0,lip.z)
  g.computeVertexNormals()
  return g
}

/** Everything is a child of the rigid, falling register. The leaf bends
 * around the binding at constant arc length, with the upper corner leading. */
export class EliaLedger extends Group{
  readonly cover=register(false)
  private readonly leaf:Mesh<BufferGeometry,MeshStandardMaterial>
  private readonly wet=new MeshStandardMaterial({color:0xb80000,roughness:.16,metalness:.06,transparent:true})
  private readonly rule=new Mesh(ink(),this.wet)
  private readonly bead=new Mesh(new SphereGeometry(1,10,9),this.wet)
  private readonly stream=new Mesh(new CylinderGeometry(1,.54,1,7,1),this.wet)
  private readonly rest:Float32Array
  private readonly gravity=new Vector3()
  private readonly start=new Vector3()
  private readonly velocity=new Vector3()
  private last=-1
  constructor(stock:MeshStandardMaterial){
    super()
    this.name='Elia · registro dei ricoveri'
    this.leaf=new Mesh(register(true),stock)
    this.leaf.name='Foglio censurato'
    this.rule.name='Sottolineatura'
    this.bead.name='Goccia sul taglio'
    this.stream.name='Filo sul taglio'
    const p=this.bead.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const taper=1-.57*ramp(p.getY(i),-.42,1)
      p.setXYZ(i,taper*p.getX(i),p.getY(i),taper*p.getZ(i))
    }
    this.bead.geometry.computeVertexNormals()
    this.rest=new Float32Array(this.leaf.geometry.attributes.position.array)
    this.leaf.frustumCulled=false
    this.add(this.leaf,this.rule,this.stream,this.bead)
    this.visible=false
  }
  private turn(f:number){
    if(f===this.last)return
    this.last=f
    const wave=sin(PI*f),bend=-.93*wave
    const g=this.leaf.geometry,p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=this.rest[3*i],y=this.rest[3*i+1],z=this.rest[3*i+2]
      const root=PI*f-.5*bend+1.65*y*wave,angle=root+bend*x/.112
      const dx=Math.abs(bend)<1e-6?x*cos(root):.112*(sin(angle)-sin(root))/bend
      const dz=Math.abs(bend)<1e-6?x*sin(root):.112*(cos(root)-cos(angle))/bend
      p.setXYZ(i,dx-z*sin(angle),y,.0084+dz+z*cos(angle))
    }
    p.needsUpdate=true
    g.computeVertexNormals()
  }
  prime(release:number,reduced:boolean,poseAt:(t:number)=>Mesh){
    // The lip already has angular and linear velocity. Transfer both to
    // the bead once, adding just the speed of the stretching filament.
    const at=partAt-release,step=.0005
    const previous=poseAt(at-step)
    this.velocity.copy(lip).applyQuaternion(previous.quaternion).add(previous.position)
    const edge=poseAt(at)
    this.start.copy(lip).applyQuaternion(edge.quaternion).add(edge.position)
    this.velocity.sub(this.start).multiplyScalar(-1/step)
    this.start.y-=length(reduced)
    this.velocity.y-=2*length(reduced)/(partAt-wetted)
  }
  draw(t:number,dead:boolean,reduced:boolean,deck:number){
    this.visible=true
    this.turn(dead?ramp(t,-.013,.11):ramp(t,.51,.925))
    this.wet.opacity=this.leaf.material.opacity
    this.rule.visible=dead&&t>.069
    this.bead.visible=this.stream.visible=false
    if(!this.rule.visible)return
    const stain=ramp(t,.069,wetted)
    this.rule.geometry.setDrawRange(0,Math.floor(stain*segments)*6*sides)
    if(t<=wetted||t>.95)return
    this.bead.visible=true
    const drop=this.bead,thread=this.stream
    const dt=t-partAt,stretch=Math.min(1,(t-wetted)/(partAt-wetted))
    const size=.0086*ramp(stretch,0,.57),height=size*(1.5-.53*ramp(dt,0,.06))
    drop.scale.set(size,height,size)
    drop.quaternion.copy(this.parent!.quaternion).invert()
    this.gravity.set(0,-1,0).applyQuaternion(drop.quaternion)
    const reach=length(reduced)*stretch*stretch
    const tail=reach*(1-ramp(dt,0,.045))
    if(tail>.0001){
      thread.visible=true
      thread.quaternion.copy(drop.quaternion)
      const radius=.0033-.0022*ramp(stretch,.27,1)
      thread.scale.set(radius,tail,radius)
      thread.position.copy(lip).addScaledVector(this.gravity,tail*.5)
    }
    if(dt<0)drop.position.copy(lip).addScaledVector(this.gravity,reach)
    else{
      drop.position.copy(this.start).addScaledVector(this.velocity,dt)
      drop.position.y-=4.905*dt*dt
      if(drop.position.y<=height){drop.visible=false;return}
      drop.position.y+=deck
      drop.position.sub(this.parent!.position).applyQuaternion(drop.quaternion)
    }
  }
  dispose(){
    this.cover.dispose()
    this.leaf.geometry.dispose()
    this.rule.geometry.dispose()
    this.stream.geometry.dispose()
    this.bead.geometry.dispose()
    this.wet.dispose()
  }
}
