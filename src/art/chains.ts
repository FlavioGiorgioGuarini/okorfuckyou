import {
  Color, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Vector3, type Object3D,
} from 'three'
import { plus, type P, type Ink } from './ink'
import type { FacialRig } from './faceRig'
import type { attackAt } from './attack'
import type {WorldState} from '../world'
import {smooth} from './ink'
import {lanes,type RailTravel} from './placePlan'
import {radius,trolley,offsets,gauge,jointZ,jointSpacing,latch,railEvents,type RailMotion} from './rail'
const colour=new Color()
export function bendAngle(span:number,n:number){
  if(span>=pitch*n-1e-8)return 0
  let lo=0,hi=2*PI/n
  for(let i=0;i<24;i++){
    const a=(lo+hi)*.5
    if(pitch*sin(n*a*.5)>span*sin(a*.5))lo=a
    else hi=a
  }
  return (lo+hi)*.5
}

const {cos,sin,PI}=Math
const pitch=.525
const capacity=[6,6,6,6]
const sides=8,segments=20
/** A folded length of round bar with two straight sides and two half bends.
 * Neighbouring links overlap along the long axis by two bar diameters. */
export function forgedLink(){
  const geometry=new BufferGeometry()
  const v:number[]=[],normals:number[]=[],indices:number[]=[],colors:number[]=[]
  for(let i=0;i<segments;i++){
    const right=i<segments/2
    const a=PI*((right?i:i-segments/2)/(segments/2-1)+(right?-.5:.5))
    const x=(right?.322:-.322)+.41*cos(a),y=.41*sin(a)
    for(let j=0;j<sides;j++){
      const b=j*2*PI/sides
      const nx=cos(a)*cos(b),ny=sin(a)*cos(b),nz=sin(b)
      v.push(x+.093*nx,y+.093*ny,.093*nz)
      normals.push(nx,ny,nz)
      const value=.45+.21*cos(17*i+31*j)+.28*Math.max(0,nz)
      colors.push(value,value,value)
      const k=i*sides+j,n=((i+1)%segments)*sides+j
      const l=i*sides+(j+1)%sides,m=((i+1)%segments)*sides+(j+1)%sides
      indices.push(k,n,l,l,n,m)
    }
  }
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(v),3))
  geometry.setAttribute('normal',new BufferAttribute(new Float32Array(normals),3))
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
  geometry.setIndex(indices)
  return geometry
}

// The eyes of the shackles are part of the skin's moving frame. The other end
// is in tunnel space, independent of the skull, zoom and head roll.
export function shackle(g:FacialRig,slot:number,brush:Ink):P{
  const side=slot%2?1:-1, high=slot<2,up=high?1:-1
  const p=g.onSkin('iron'+slot,(high?.69:.641)*side,high?.348:-.243,.077)
  const attach=plus(p,[.225*side,.044*up,-.025])
  brush.stain=1
  brush.tube(plus(p,[-side*.043,0,-.071]),attach,.082,.19,.042,8)
  brush.tube(plus(p,[0,0,-.11]),p,.086,.34,.079,8)
  brush.disc(plus(p,[0,0,.002]),.079,.081,.43,8)
  brush.disc(plus(p,[0,0,.005]),.047,.048,.045,7)
  brush.disc(plus(p,[0,0,.009]),.028,.028,.51,6)
  brush.line(plus(p,[-.021,.009,.012]),plus(p,[.021,-.009,.012]),.005,.014)
  return attach
}

export const mounts=lanes.map(p=>new Vector3(p.x,p.y,p.z))
export {trolley} from './rail'

export function travelLimit(start:Vector3,k:number,anchor=mounts[k]){
  const length=capacity[k]*pitch
  const reach=length*length-(start.x-anchor.x)**2-(start.y-anchor.y)**2
  return anchor.z+Math.sqrt(Math.max(0,reach))
}

/** Sample a hanging curve in world space with the endpoints pinned. */
export function hang(points:Vector3[],start:Vector3,end:Vector3,drop:number,swing:number){
  const count=points.length-1
  for(let i=0;i<=count;i++){
    const u=i/count
    const p=points[i].lerpVectors(start,end,u)
    p.y-=drop*4*u*(1-u)
    p.z+=swing*sin(PI*u)
  }
}

export class Chains extends Group{
  private readonly links=new InstancedMesh(forgedLink(),new MeshStandardMaterial({
    color:0x979797,vertexColors:true,metalness:.79,roughness:.265,envMapIntensity:1.21,
  }),capacity.reduce((a,b)=>a+b)+4)
  private readonly plates=new InstancedMesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({
    color:0x494949,metalness:.64,roughness:.48,
  }),4)
  private readonly studs=new InstancedMesh(new CylinderGeometry(1,1.08,1,8).rotateX(PI/2),
    new MeshStandardMaterial({color:0xababab,metalness:.71,roughness:.36}),24)
  private readonly ends=Array.from({length:Math.max(...capacity)+1},()=>new Vector3())
  private readonly m=new Matrix4()
  private readonly x=new Vector3()
  private readonly y=new Vector3()
  private readonly z=new Vector3()
  private readonly centre=new Vector3()
  private readonly start=new Vector3()
  private readonly anchors=mounts.map(m=>m.clone())
  private readonly hinge=new Matrix4()
  private readonly bolt=new Matrix4()
  private distance=0
  private readonly jointAge=new Float64Array(4).fill(Infinity)
  private readonly rails=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial({
    color:0xaaaaaa,metalness:.71,roughness:.36,envMapIntensity:1.04,
  }),340)
  private readonly rollers=new InstancedMesh(new CylinderGeometry(radius,radius,.14,32).rotateZ(PI/2),
    new MeshStandardMaterial({color:0xbcbcbc,metalness:.73,roughness:.235}),16)
  private readonly hubs=new InstancedMesh(new CylinderGeometry(1,1,1,20).rotateZ(PI/2),
    new MeshStandardMaterial({color:0x555555,metalness:.61,roughness:.23}),72)
  private readonly rims=new InstancedMesh(new CylinderGeometry(1,1,1,20).rotateZ(PI/2),
    new MeshStandardMaterial({color:0xbebebe,metalness:.72,roughness:.28}),208)
  private readonly pivots=new InstancedMesh(new CylinderGeometry(1,1,1,10),
    new MeshStandardMaterial({color:0xbdbdbd,metalness:.78,roughness:.245}),20)
  private readonly levers=mounts.map(p=>p.clone())
  private readonly shafts=mounts.map(p=>p.clone())
  private lastLatch={bolt:false,stop:false}
  motion:RailMotion={speed:0,hits:[],strain:0,rattle:0,pan:0,stop:false,bolt:false}
  linkAt(index:number,out:Matrix4){this.links.getMatrixAt(index,out)}
  get stops(){return this.anchors}
  get travel(){return this.distance}
  constructor(){
    super()
    this.add(this.links,this.plates,this.studs,this.rails,this.rollers,this.hubs,this.rims,this.pivots)
    for(const obj of this.children as InstancedMesh[]){
      obj.frustumCulled=false
      obj.castShadow=true
      obj.receiveShadow=true
      obj.instanceMatrix.setUsage(DynamicDrawUsage)
    }
    this.bracket(0,0)
  }
  private bracket(give:number,twist:number,detail=false){
    let n=0,h=0,r=0,jack=0
    const box=(x:number,y:number,z:number,w:number,height:number,l:number,grey=.63,roll=0)=>{
      this.hinge.makeRotationX(roll).scale(this.x.set(w,height,l)).setPosition(x,y,z)
      this.rails.setColorAt(n,colour.setScalar(grey))
      this.rails.setMatrixAt(n++,this.hinge)
    }
    const drum=(x:number,y:number,z:number,radius:number,width:number,bright=false,angle=0)=>{
      this.hinge.makeRotationX(angle).scale(this.x.set(width,radius,radius)).setPosition(x,y,z)
      if(bright)this.rims.setMatrixAt(r++,this.hinge)
      else this.hubs.setMatrixAt(h++,this.hinge)
    }
    const origin=jointZ(this.distance,-Math.floor(this.distance/jointSpacing))
    for(const [i,p]of this.anchors.entries()){
      const a=trolley(i,this.distance),{up,side}=a
      const {x,y,z}=a
      // An inverted I profile. Only the two polished running strips meet
      // the wheels. Flanges project into the relief outside those strips.
      box(x,y+up*.798,-12,.54,.066,36,.29)
      box(x,y+up*.7225,-12,.078,.085,36,.45)
      box(x,y+up*.6475,-12,.47,.065,36,.4)
      for(const d of [-1,1]){
        box(x+d*gauge/2,y+up*.61,-12,.126,.01,36,.96)
        for(let seg=-2;seg<=2;seg++){
          const joint=origin+jointSpacing*seg
          // The dark line is the flush seam on the inside shoulder.
          box(x+d*.076,y+up*.61,joint,.064,.01,.074,.04)
          box(x+d*.288,y+up*.798,joint,.036,.066,.276,.145)
          for(const j of [-1,1])drum(x+d*.319,y+up*.798,joint+j*.084,.024,.026,true)
          box(x+d*.058,y+up*.7225,joint,.038,.085,.34,.23)
          for(const j of [-1,1])drum(x+d*.093,y+up*.7225,joint+j*.111,.028,.032,true)
        }
      }
      for(const [j,off]of offsets.entries()){
        const az=z+off
        drum(x,a.wheel,az,.061,.204,false,a.spin)
        for(const d of [-1,1]){
          const wx=x+d*gauge/2
          this.m.makeRotationX(a.spin).setPosition(wx,a.wheel,az)
          this.rollers.setMatrixAt(i*4+j*2+(d>0?1:0),this.m)
          // Raised cheek outside the rail with .007 axial clearance.
          drum(x+d*.26,a.wheel,az,.235,.036,false,a.spin)
          drum(x+d*.292,a.wheel,az,.08,.028,true,a.spin)
          drum(x+d*.335,a.wheel,az,.109,.058)
          drum(x+d*.385,a.wheel,az,.061,.042,true,a.spin)
          box(x+d*.335,y+up*.207,az,.058,.174,.098,.36)
          const b=a.spin+j*1.17
          box(x+d*.282,a.wheel+.157*cos(b),az+.157*sin(b),.008,.097,.03,1,b)
        }
      }
      box(x,y+up*.06,z-.213,.744,.12,1.07,.26)
      const move=i===1?give:0
      // The seam excites the captive stud first. Clearance in the eye
      // takes up a little later, before solving the rigid chain.
      const age=this.jointAge[i]
      const tap=detail&&age<.22?Math.sin(72*age)*Math.exp(-15*age)*smooth(1-age/.22):0
      const seat=detail&&age<.26?smooth((age-.013)/.05)*smooth((.26-age)/.18):0
      const angle=.315*move
      const pivot=this.centre.set(x+.41,y,z-.32)
      this.hinge.makeRotationZ(angle).setPosition(pivot)
      const local=(u:number,v:number,w:number)=>this.z.set(u-.41,up*v,w).applyMatrix4(this.hinge)
      this.m.copy(this.hinge).scale(this.x.set(.82,.45,.32)).setPosition(local(0,-.225,.16))
      this.plates.setMatrixAt(i,this.m)
      for(let j=0;j<5;j++){
        const loose=i===1&&j===0
        const u=j===4?-side*.23:j%2?.315:-.315
        const v=j===4?-.226:j<2?-.077:-.373
        const radius=j===4?.082:loose?.061:.049
        const len=j===4?.33:loose?.07+twist*.18+.009*seat:.07
        this.m.copy(this.hinge).multiply(this.bolt.makeRotationZ(loose?twist*4.6+.26*tap:0))
        this.m.scale(this.x.set(radius,radius,len))
        this.m.setPosition(local(u,v,.32+len*.5))
        this.studs.setMatrixAt(jack++,this.m)
      }
      // Captive washer, then the back of the secondary pivot. A welded lip
      // limits rotation even after the primary stud has backed out.
      const loose=i===1?twist:0
      this.m.copy(this.hinge).multiply(this.bolt.makeRotationZ(loose*3.48+(i===1?.37*tap:0)))
      this.m.scale(this.x.set(.058,.058,.022)).setPosition(local(-.315,-.077,.401+.18*loose+(i===1?.009*seat:0)))
      this.studs.setMatrixAt(jack++,this.m)
      // The yielding upper-right yoke uses a longer throw so that a full
      // drop cannot swing a slack link beyond the edge of its lane.
      // The drop-forged elbow seats behind the swivel. Resolve it while
      // the hinge is still live (the following frame boxes reuse the matrix).
      p.copy(local(-side*(i===1?.64:.50),-.226,1.08-.012*seat))
      this.levers[i].copy(local(-side*.23,-.226,.65))
      const neck=local(-side*.23,-.226,.74)
      this.shafts[i].copy(neck)
      if(i===1){
        // Butt joints. The upright starts at the outboard chassis face,
        // and the weld reaches the stop post exactly at full travel.
        box(x+.391,y-.052,z-.37,.038,.344,.10,.41)
        const gap=.45*Math.sin(.315)
        box(x+.41+gap+.022,y-.45*Math.cos(.315)+.011,z-.16,.044,.022,.32,.62)
        box(x+.41+gap+.022,y-.202,z-.37,.044,.452,.10,.34)
        box(x+.41+gap/2,y+.044,z-.37,gap,.075,.10,.48)
      }

    }
    this.rails.count=n;this.hubs.count=h;this.rims.count=r
    this.rails.instanceColor!.needsUpdate=true
    for(const obj of [this.rails,this.rollers,this.hubs,this.rims,this.plates,this.studs])obj.instanceMatrix.needsUpdate=true
  }
  // Swivel pin carried in the open throat of the last link. The rear
  // socket follows the plate, while the trunnion follows the ring normal.
  private clevis(k:number,eye:Vector3,normal:Vector3){
    const mount=this.levers[k]
    const axis=normal.clone()
    if(k===0||k===3)axis.negate()
    const offset=axis.dot(this.shafts[k].subVectors(mount,eye))
    const bearing=eye.clone().addScaledVector(axis,.167)
    const inner=eye.clone().addScaledVector(axis,.068)
    const outer=eye.clone().addScaledVector(axis,-.092)
    const post=outer.clone().addScaledVector(axis,-.028)
    const rod=(i:number,a:Vector3,b:Vector3,r:number)=>{
      const d=new Vector3().subVectors(b,a),height=d.length()
      d.normalize()
      const v=new Vector3(0,0,1)
      if(Math.abs(d.z)>.94)v.set(1,0,0)
      const u=new Vector3().crossVectors(d,v).normalize()
      v.crossVectors(u,d)
      this.m.makeBasis(u,d,v).scale(u.set(r,height,r))
      this.m.setPosition(v.lerpVectors(a,b,.5))
      this.pivots.setMatrixAt(k*5+i,this.m)
    }
    const root=this.shafts[k].copy(mount).addScaledVector(axis,.134+Math.max(0,-offset))
    rod(0,mount,root,.042)
    rod(1,root,bearing,.039)
    rod(2,bearing,inner,.075)
    rod(3,inner,outer,.047)
    rod(4,outer,post,.072)
    this.pivots.instanceMatrix.needsUpdate=true
  }
  private readonly pins=mounts.map(()=>new Vector3())
  private readonly bend=new Vector3()
  private readonly axis=new Vector3()
  private readonly prev=mounts.map(()=>new Vector3())
  private fresh=true
  update(head:Object3D,roots:P[],strike:ReturnType<typeof attackAt>,t:number,s?:WorldState,rail?:RailTravel){
    const {x,y,z,m,start,bend,axis,ends}=this
    this.visible=head.visible&&roots.length===4
    if(rail)this.distance=rail.distance
    const action=latch(s)
    const motion=this.motion=railEvents(rail??{dt:0,previous:0,distance:0,speed:0})
    motion.phase=s?.phase
    motion.contactIn=s?.event?s.event.impact-s.event.age:Infinity
    motion.seed=s?.variation
    motion.stop=action.stop&&!this.lastLatch.stop
    motion.bolt=action.bolt&&!this.lastLatch.bolt
    this.lastLatch=action
    if(rail&&rail.dt>0){
      for(let i=0;i<4;i++)this.jointAge[i]+=rail.dt
      for(const h of motion.hits)this.jointAge[h.cart]=h.ago
    }
    this.bracket(action.give,action.twist,s?.phase==='entry'&&!s.reduced&&(s.shotAge??t)<5)
    if(!this.visible){this.fresh=true;return}
    head.updateMatrixWorld(true)
    const pins=this.pins
    for(let i=0;i<4;i++)pins[i].fromArray(roots[i]).applyMatrix4(head.matrixWorld)
    // Project the whole skull into the intersection of the four reach
    // spheres. Clamp lateral motion before solving the common Z interval.
    const offset=this.centre.set(0,0,0)
    // Do not let the suspension fold back through its terminal link.
    // Keep an open throat even at the crest of a bass pulse, before the
    // vertical and longitudinal constraints. Leave the forged links rigid.
    let left=-Infinity,right=Infinity
    for(let i=0;i<4;i++){
      const a=this.anchors[i],dy=a.y-pins[i].y
      const bound=Math.min(3.38,Math.abs(a.x)-Math.sqrt(Math.max(0,.87**2-dy*dy)))
      if(i%2)right=Math.min(right,bound-pins[i].x)
      else left=Math.max(left,-bound-pins[i].x)
    }
    offset.x=left>right?(left+right)*.5:Math.max(left,Math.min(0,right))
    let front=Infinity,back=-Infinity
    for(let pass=0;pass<24;pass++){
      front=Infinity;back=-Infinity
      let deficit=0
      for(let i=0;i<4;i++){
        start.copy(pins[i]).add(offset)
        const a=this.anchors[i],d=x.subVectors(start,a)
        const length=capacity[i]*pitch
        const reach=Math.hypot(d.x,d.y),max=length-.018
        if(reach>max){
          const c=max/reach-1
          offset.x+=c*d.x;offset.y+=c*d.y
          deficit=Math.max(deficit,reach-max)
        }
        const half=Math.sqrt(Math.max(0,length**2-reach**2))
        front=Math.min(front,a.z+half-start.z)
        back=Math.max(back,a.z-half-start.z)
      }
      if(deficit<1e-7&&back<=front)break
      if(back>front){
        for(let i=0;i<4;i++){
          x.copy(pins[i]).add(offset).sub(this.anchors[i])
          x.z+=(front+back)*.5
          if(x.length()>capacity[i]*pitch)offset.addScaledVector(x,capacity[i]*pitch/x.length()-1)
        }
      }
    }
    // Reserve the near end of the lane for the leading arc of the ring.
    if(s)for(const p of pins)front=Math.max(back,Math.min(front,-7.96-p.z-offset.z))
    for(let i=2;i<4;i++){
      const deltaX=Math.abs(this.anchors[i].x-pins[i].x-offset.x)
      const minZ=this.anchors[i].z-deltaX*.68
      back=Math.min(front,Math.max(back,minZ-pins[i].z-offset.z))
    }
    offset.z+=Math.max(back,Math.min(0,front))
    head.position.add(offset)
    head.updateMatrixWorld(true)
    let count=0
    for(let k=0;k<4;k++){
      start.fromArray(roots[k]).applyMatrix4(head.matrixWorld)
      const end=this.anchors[k],n=capacity[k],side=k%2?1:-1
      axis.subVectors(end,start)
      const length=axis.length()
      axis.normalize()
      const stress=smooth((length/(pitch*n)-.86)/.14)
      if(stress>motion.strain){motion.strain=stress;motion.pan=side}
      // A discrete suspension arc. Its N chords are exactly the pitch of
      // the links, including the last one. No payout, clipping or re-scaling.
      const sway=.087*sin(1.7*t+k)+strike.rattle*.18
      bend.set(-side*.36,k<2?-1:.05,k<2?1.13+sway:1.63+sway)
      bend.addScaledVector(axis,-bend.dot(axis)).normalize()
      const turn=bendAngle(length,n)
      ends[0].copy(start)
      for(let j=0;j<n;j++){
        const a=((n-1)*.5-j)*turn
        ends[j+1].copy(ends[j]).addScaledVector(axis,cos(a)*pitch).addScaledVector(bend,sin(a)*pitch)
      }
      // Alternating clevises, parallel-transported in the plane of the
      // suspended chain. The two terminal eyes pivot on the actual pins.
      for(let j=0;j<=n;j++){
        const a=(n*.5-j)*turn
        x.copy(axis).multiplyScalar(cos(a)).addScaledVector(bend,sin(a))
        if(j%2)y.crossVectors(axis,bend)
        else y.copy(bend).multiplyScalar(cos(a)).addScaledVector(axis,-sin(a))
        z.crossVectors(x,y)
        m.makeBasis(x,y,z).setPosition(ends[j]).scale(x.setScalar(pitch))
        this.links.setMatrixAt(count++,m)
        if(j===n)this.clevis(k,end,z)
      }
      if(!this.fresh&&rail&&rail.dt>0){
        const relative=this.prev[k].distanceTo(ends[1])/rail.dt
        const amount=1-Math.exp(-relative*.17)
        if(amount>motion.rattle){
          motion.rattle=amount
          if(!motion.strain)motion.pan=side
        }
      }
      this.prev[k].copy(ends[1])
    }
    this.fresh=false
    this.links.count=count
    this.links.instanceMatrix.needsUpdate=true
  }
  release(){
    for(const obj of this.children as InstancedMesh[])obj.dispose()
  }
}
