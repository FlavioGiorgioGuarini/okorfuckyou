import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, Vector3, type Object3D,
} from 'three'
import { plus, type P, type Ink } from './ink'
import type { FacialRig } from './faceRig'
import type { attackAt } from './attack'

const {cos,sin,PI}=Math
const pitch=.525
const capacity=[10,10,9,9]
const sides=7,segments=16
/** A folded length of round bar with two straight sides and two half bends.
 * Neighbouring links overlap along the long axis by two bar diameters. */
function forgedLink(){
  const geometry=new BufferGeometry()
  const v:number[]=[],normals:number[]=[],indices:number[]=[],colors:number[]=[]
  for(let i=0;i<segments;i++){
    const right=i<segments/2
    const a=PI*((right?i:i-segments/2)/(segments/2-1)+(right?-.5:.5))
    const x=(right?.25:-.25)+.36*cos(a),y=.36*sin(a)
    for(let j=0;j<sides;j++){
      const b=j*2*PI/sides
      const nx=cos(a)*cos(b),ny=sin(a)*cos(b),nz=sin(b)
      v.push(x+.113*nx,y+.113*ny,.113*nz)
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
  const attach=plus(p,[.149*side,.044*up,-.025])
  brush.stain=1
  brush.tube(plus(p,[-side*.043,0,-.071]),attach,.082,.19,.042,8)
  brush.tube(plus(p,[0,0,-.11]),p,.086,.34,.079,8)
  brush.disc(plus(p,[0,0,.002]),.079,.081,.43,8)
  brush.disc(plus(p,[0,0,.005]),.047,.048,.045,7)
  brush.disc(plus(p,[0,0,.009]),.028,.028,.51,6)
  brush.line(plus(p,[-.021,.009,.012]),plus(p,[.021,-.009,.012]),.005,.014)
  return attach
}

const mounts=[
  new Vector3(-5.16,3.00,-11.41), new Vector3(4.95,3.45,-11.85),
  new Vector3(-4.84,-2.52,-11.54), new Vector3(5.01,-2.22,-11.23),
]

/** The outer links feed through ratchet plates. Once a chain has paid out
 * in full, even a new camera cue cannot move the corresponding pin further. */
export function travelLimit(start:Vector3,k:number){
  const anchor=mounts[k],length=capacity[k]*pitch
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
  }),capacity.reduce((a,b)=>a+b))
  private readonly plates=new InstancedMesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({
    color:0x494949,metalness:.64,roughness:.48,
  }),4)
  private readonly studs=new InstancedMesh(new CylinderGeometry(1,1.08,1,8).rotateX(PI/2),
    new MeshStandardMaterial({color:0xababab,metalness:.71,roughness:.36}),24)
  private readonly points=Array.from({length:33},()=>new Vector3())
  private readonly ends=Array.from({length:Math.max(...capacity)+1},()=>new Vector3())
  private readonly m=new Matrix4()
  private readonly x=new Vector3()
  private readonly y=new Vector3()
  private readonly z=new Vector3()
  private readonly centre=new Vector3()
  private readonly start=new Vector3()
  constructor(){
    super()
    this.links.instanceMatrix.setUsage(DynamicDrawUsage)
    this.links.castShadow=true
    this.links.receiveShadow=true
    this.links.frustumCulled=false
    for(const [i,p]of mounts.entries()){
      const a=(i%2?1:-1)*(i<2?.76:-.72)
      this.m.makeRotationZ(a)
      this.m.scale(this.x.set(1.28,.97,.56))
      this.m.setPosition(p.x,p.y,p.z-.32)
      this.plates.setMatrixAt(i,this.m)
      for(let j=0;j<6;j++){
        const x=j<4?(j%2?1:-1)*.49:0, y=j<4?(j<2?1:-1)*.34:0
        const radius=j===5?.119:j===4?.31:.081
        this.m.makeScale(radius,radius,j===5?.26:.14)
        this.m.setPosition(p.x+x*cos(a)-y*sin(a),p.y+x*sin(a)+y*cos(a),p.z+(j===5?.109:0))
        this.studs.setMatrixAt(i*6+j,this.m)
      }
    }
    this.add(this.links,this.plates,this.studs)
  }

  update(head:Object3D,roots:P[],strike:ReturnType<typeof attackAt>,t:number){
    const {x,y,z,m,centre,points,ends,start}=this
    this.visible=head.visible&&roots.length===4
    if(!this.visible)return
    head.updateMatrixWorld(true)
    let excess=0,count=0
    for(let k=0;k<4;k++){
      start.fromArray(roots[k]).applyMatrix4(head.matrixWorld)
      excess=Math.max(excess,start.z-travelLimit(start,k))
    }
    if(excess>0){
      head.position.z-=excess
      head.updateMatrixWorld(true)
    }
    for(let k=0;k<4;k++){
      start.fromArray(roots[k]).applyMatrix4(head.matrixWorld)
      const direction=k%2?1:-1
      const slack=1-strike.taut
      const drop=slack*([.87,.95,.94,1.04][k]+.053*sin(t*1.76+k))+.13*strike.rattle*direction
      hang(points,start,mounts[k],drop,(.132*sin(t*1.72+k)*slack+.38*strike.rattle)*direction)
      let total=0
      for(let j=1;j<points.length;j++)total+=points[j].distanceTo(points[j-1])
      // The final fraction of a link is hidden by the receiving hub. The
      // individual forged links keep the same dimensions through the rush.
      const pitchCount=Math.max(1,Math.min(capacity[k],Math.round(total/pitch)))
      let j=1,used=0
      ends[0].copy(start)
      for(let i=1;i<=pitchCount;i++){
        let gap=points[j].distanceTo(points[j-1])
        while(used+gap<i*pitch&&j<points.length-1){
          used+=gap
          j++
          gap=points[j].distanceTo(points[j-1])
        }
        ends[i].lerpVectors(points[j-1],points[j],(i*pitch-used)/gap)
      }
      for(let i=0;i<pitchCount;i++){
        const a=ends[i],b=ends[i+1]
        centre.lerpVectors(a,b,.5)
        x.subVectors(b,a).normalize()
        y.set(-x.y,x.x,0).normalize()
        // Alternate the plane of the link by a quarter turn.
        y.applyAxisAngle(x,direction*(.43+.13*sin(i*.67+k+t*.52)+.23*strike.rattle)+i*PI*.5)
        z.crossVectors(x,y)
        m.makeBasis(x,y,z).setPosition(centre)
        m.scale(x.set(pitch,pitch,pitch))
        this.links.setMatrixAt(count++,m)
      }
    }
    this.links.count=count
    this.links.instanceMatrix.needsUpdate=true
  }
  release(){
    this.links.dispose()
    this.plates.dispose()
    this.studs.dispose()
  }
}
