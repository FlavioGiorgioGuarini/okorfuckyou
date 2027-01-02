import {
  BufferAttribute,BufferGeometry,ExtrudeGeometry,Group,Mesh,MeshStandardMaterial,
  Shape,TorusGeometry,Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {cos,sin,PI,min,max}=Math
const up=new Vector3(0,1,0)
const angles=[-.37,.57,1.31,2.38,3.54,4.23,5.08,2*PI-.37]

// Sectors share the same broken interior edge. The impression in the
// centre is left on the flap, with a different bite missing on either side.
function piece(i:number){
  const lo=angles[i],hi=angles[i+1]
  const shape=new Shape()
  const at=(a:number,r:number)=>shape.lineTo(cos(a)*r,sin(a)*r)
  shape.moveTo(.016*cos(lo),.016*sin(lo))
  at(lo+.074,.021)
  at(lo-.042,.026)
  for(let j=0;j<=10;j++){
    const a=lo+(hi-lo)*j/10
    at(a,.032+.0023*cos(5*a)+.0012*sin(13*a))
  }
  at(hi-.042,.026)
  at(hi+.074,.021)
  for(let j=0;j<=6;j++)at(hi-(hi-lo)*j/6,.016)
  const slab=new ExtrudeGeometry(shape,{depth:.006,bevelSize:.00038,bevelThickness:.0005,bevelSegments:2})
  const lip=new TorusGeometry(.023,.0022,7,10,hi-lo-.024)
    .rotateZ(lo+.012).translate(0,0,.006).toNonIndexed()
  const geo=mergeGeometries([slab,lip])
  slab.dispose();lip.dispose()
  const pos=geo.attributes.position
  const shade=new BufferAttribute(new Float32Array(pos.count*3),3)
  for(let j=0;j<pos.count;j++){
    const v=(pos.getZ(j)>.0066?.23:.063)+.025*sin(536*pos.getX(j)+170*pos.getY(j))
    shade.setXYZ(j,v,v,v)
  }
  geo.setAttribute('color',shade)
  return geo
}

export class RamiWax extends Group{
  private readonly sectors:Mesh<BufferGeometry,MeshStandardMaterial>[]=[]
  private readonly normal=new Vector3()
  private readonly flat=this.quaternion.clone()
  constructor(material:MeshStandardMaterial){
    super()
    this.name='Rami · ceralacca'
    this.visible=false
    this.position.set(0,-.012,.0075)
    for(let i=0;i<angles.length-1;i++){
      const chip=new Mesh(piece(i),material)
      this.sectors.push(chip)
      this.add(chip)
    }
  }

  draw(t:number,deck:number,item:Mesh,d:number,quiet:number,scale:number){
    this.visible=true
    let age=0
    if(t>=0){
      // A stiff, heavy packet. Air rolls it flat before the underside
      // reaches the deck. Never carry the current wrist into the fall.
      const g=9.81*scale,speed=.47*scale
      const flight=(Math.sqrt(speed*speed+2*g*max(.001,item.position.y-deck-.008))-speed)/g
      const air=min(t,flight),k=air/flight
      age=t-air
      item.position.x+=d*.18*air
      item.position.z+=.58*air
      item.position.y-=air*(speed+.5*g*air)
      item.rotateZ(.43*d*k+.17*quiet*sin(k*PI))
      this.normal.set(0,0,1).applyQuaternion(item.quaternion)
      const u=min(1,max(0,(k-.19)/.69))
      item.quaternion.slerp(this.flat.setFromUnitVectors(this.normal,up)
        .multiply(item.quaternion),u*u*(3-2*u))
    }
    for(let i=0;i<this.sectors.length;i++){
      const chip=this.sectors[i],a=(angles[i]+angles[i+1])*.5
      const dt=min(.32,max(0,age-.003*i))
      const q=dt/.32,distance=(.031+.035*(.5+.5*cos(17*i)))*quiet*q*(2-q)
      const lift=max(0,dt*((.71+.28*sin(7*i))*quiet-4.905*dt))
      chip.position.set(distance*cos(a),distance*sin(a),lift)
      chip.rotation.z=.51*cos(9*i)*distance/.066
    }
  }
  dispose(){
    for(const chip of this.sectors)chip.geometry.dispose()
  }
}
