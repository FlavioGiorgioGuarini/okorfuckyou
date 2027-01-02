import {
  BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,ExtrudeGeometry,Group,Mesh,
  MeshStandardMaterial,Quaternion,Shape,TorusGeometry,Vector3,type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'
import type {WorldState} from '../world'
import type {P} from './ink'
import {servicePose} from './places'
import {filterKnocks,wrenchImpact,wrenchRelease} from '../sound/witness'

const {sin,PI}=Math
const lip=-.841,depth=-4.471,rise=.176
const [first,second]=filterKnocks
const reach=(u:number)=>ramp(u,.023,.672)
const haul=(u:number)=>ramp(u,.414,.826)
const climb=(u:number)=>ramp(u,.026,.419)
const knock=(u:number,at:number)=>span(u,at-.186,at,at,at+.167)
const grip=new Vector3(.03889,-.080997,.002)
const wrist=new Quaternion(),offset=new Vector3(),tip=new Vector3()
const rotation=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),PI/2)
const yawAxis=new Vector3(0,1,0)

const inverse=rotation.clone().invert()

export function darioPose(p:Pose,u:number,result:boolean,dead:boolean){
  if(!result)return
  if(dead){p.spill=u;return}
  const lift=haul(u),push=knock(u,first)+knock(u,second)
  p.sump=u
  p.z+=.155*lift+.074*ramp(u,.226,.442)
  p.floor+=(rise-.057)*lift
  p.lean!+=.108*span(u,-.07,.23,.32,.6)-.089*push
  p.torsion=(p.torsion??0)-.245*reach(u)
  p.look+=.41*span(u,.133,.454,1.22,1.443)
  p.dip-=.086*push
  p.shift!-=.325*span(u,.074,.22,.335,.638)
}

// His right boot clears the flooded lip before he transfers weight.
// Keep the rear heel in its original lane while the pelvis moves forward.
export function darioStep(u:number,d:number,foot:Vector3,height:number){
  const lifted=d<0?climb(u):ramp(u,.435,.832)
  const forward=(d<0?.649*ramp(u,.145,.431):1.012*ramp(u,.49,.812))-.155*haul(u)-.074*ramp(u,.226,.442)
  foot.z+=Math.cos(.06)*forward/height
  foot.x-=sin(.06)*forward/(height*1.06)
  foot.y+=(lifted*rise+(d<0?.137*span(u,.024,.168,.294,.432):.162*span(u,.43,.564,.649,.832))-(rise-.057)*haul(u))/height
}

// Put the two jaws on the underside of the tongue. Use the actual wrist in
// the prop draw, even when the IK chain has to shorten its reach.
export function darioHand(u:number,actor:Player,goal:Vector3,hand:Quaternion,pole:P){
  const at=knock(u,first)+knock(u,second)
  const {frame:f}=actor
  const weight=reach(u)*(1-ramp(u,1.348,1.92))
  const thrust=.182*(1-at)
  wrist.copy(f.quaternion).invert().multiply(inverse)
  tip.set(2.482+.031*ramp(u,.88,1.065),lip-.312001-thrust,depth-.071*(1-at))
  tip.sub(f.position).applyAxisAngle(yawAxis,-f.rotation.y).divide(f.scale)
  tip.sub(offset.copy(grip).applyQuaternion(wrist))
  goal.lerp(tip,weight)
  hand.slerp(wrist,weight)
  pole[0]-=.278*weight
  pole[1]-=.087*weight
}

// Turn the palm towards the jet before the spanner leaves it. Release
// across the fingers, perpendicular to the shaft, so the open jaw never
// slides lengthways through the metacarpals on the way down.
const flick=new Quaternion().setFromAxisAngle(yawAxis,-.38)
const shaft=new Vector3(0,0,1),tilt=new Quaternion(),spin=2.6
export function darioSlip(u:number,actor:Player,goal:Vector3,hand:Quaternion){
  const turn=span(u,-.151,.055,.174,.391)
  const retract=ramp(u,wrenchRelease,.216)
  const f=actor.frame
  const swing=.51+spin*Math.min(0,u-wrenchRelease)+.19*retract
  wrist.copy(f.quaternion).invert().multiply(flick).multiply(tilt.setFromAxisAngle(shaft,swing)).multiply(inverse)
  tip.set(1.812-.16*retract,-1.421+.17*retract,-4.792-.067*retract)
  tip.sub(f.position).applyAxisAngle(yawAxis,-f.rotation.y).divide(f.scale)
  tip.sub(offset.copy(grip).applyQuaternion(wrist))
  goal.lerp(tip,turn)
  hand.slerp(wrist,turn)
}

function join(list:Array<[BufferGeometry,number]>){
  const parts=list.map(([g,albedo])=>{
    const mesh=g.index?g.toNonIndexed():g
    if(mesh!==g)g.dispose()
    mesh.setAttribute('color',new BufferAttribute(new Float32Array(mesh.attributes.position.count*3).fill(albedo),3))
    return mesh
  })
  const merged=mergeGeometries(parts)
  parts.forEach(g=>g.dispose())
  merged.computeBoundingBox()
  return merged
}

export function forge(){
  const profile=new Shape()
  profile.moveTo(-.022,.172)
  profile.bezierCurveTo(-.03,.22,-.089,.209,-.065,.294)
  profile.lineTo(-.046,.309)
  profile.lineTo(-.032,.309)
  profile.lineTo(-.032,.263)
  profile.lineTo(-.009,.248)
  profile.lineTo(.031,.248)
  profile.lineTo(.038,.298)
  profile.quadraticCurveTo(.091,.278,.068,.229)
  profile.bezierCurveTo(.047,.208,.027,.207,.022,.172)
  profile.closePath()
  const parts:Array<[BufferGeometry,number]>=[
    [new ExtrudeGeometry(profile,{depth:.021,bevelSize:.003,bevelThickness:.004,bevelSegments:2,curveSegments:9}).translate(0,0,-.0105),.525],
    [new CylinderGeometry(.0223,.0203,.344,14).translate(0,.001,0),.24],
    [new TorusGeometry(.032,.012,8,18).translate(0,-.196,0),.397]
  ]
  for(const d of [-1,1]){
    parts.push([new BoxGeometry(.018,.28,.002).translate(0,0,d*.0204),.093])
    for(let i=0;i<5;i++)parts.push([new BoxGeometry(.017,.003,.001).translate(0,.096+i*.008,d*.0219),.59])
  }
  return join(parts)
}

export class DarioFilter extends Group{
  private readonly steel=new MeshStandardMaterial({vertexColors:true,metalness:.59,roughness:.43,transparent:true})
  readonly tongue:Mesh<BufferGeometry,MeshStandardMaterial>
  readonly sill:Mesh<BufferGeometry,MeshStandardMaterial>
  constructor(){
    super()
    // The tongue is bolted under the tray, forward of the cylindrical grip.
    const sheet:Array<[BufferGeometry,number]>=[
      [new BoxGeometry(.33,.042,.179).translate(2.542,lip+.021,0),.25],
      [new BoxGeometry(.25,.018,.107).translate(2.523,lip+.051,.034),.14]
    ]
    for(const x of [2.632,2.685])sheet.push([new CylinderGeometry(.015,.015,.013,6).translate(x,lip-.0065,-.074),.455])
    this.tongue=new Mesh(join(sheet),this.steel)
    const edge:Array<[BufferGeometry,number]>=[
      [new BoxGeometry(1.43,rise-.023,.648).translate(2.09,(rise-.023)/2,-4.258),.107]
    ]
    for(let i=0;i<13;i++)edge.push([new BoxGeometry(1.43,.023,.035).translate(2.09,rise-.0115,-4.558+.05*i),i===0?.512:.197])
    this.sill=new Mesh(join(edge),this.steel)
    this.add(this.sill,this.tongue)
    this.visible=false
  }
  draw(s:WorldState,p:Pose,deck:number){
    this.visible=p.opacity>.01
    this.steel.opacity=p.opacity
    this.tongue.position.z=servicePose(s).z-.039
    this.sill.position.y=deck
  }
  hold(actor:Player,item:Mesh){
    const j=actor.joints.wristR,f=actor.frame
    item.position.copy(grip).applyQuaternion(j.q).add(j.p).multiply(f.scale).applyQuaternion(f.quaternion).add(f.position)
    item.quaternion.copy(f.quaternion).multiply(j.q).multiply(rotation)
  }
  drop(item:Mesh,t:number,deck:number){
    const flight=wrenchImpact-wrenchRelease
    const air=Math.min(t,flight)
    const height=item.position.y-deck-.0224*item.scale.z
    const vy=4.905*flight-height/flight
    item.position.x-=.47*air
    item.position.z+=1.98*air
    item.position.y+=(vy-4.905*air)*air
    item.rotateZ(spin*air)
    // Set down with the jaws flat in the channel on the recorded impact.
    const normal=tip.copy(shaft).applyQuaternion(item.quaternion)
    tilt.setFromUnitVectors(normal,yawAxis).multiply(item.quaternion)
    item.quaternion.slerp(tilt,ramp(air,.224,flight))
  }
  dispose(){
    this.steel.dispose()
    this.sill.geometry.dispose()
    this.tongue.geometry.dispose()
  }
}

export function darioLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const d=dead?ramp(u,.31,1.14):ramp(u,.22,.77)
  const face=actor.joints.head
  tip.copy(face.p).multiply(actor.frame.scale).applyQuaternion(actor.frame.quaternion).add(actor.frame.position)
  tip.y-=dead?.194+.13*d:.117
  tip.x+=dead?.123:.154+.017*d
  camera.position.set(dead?1.26-.29*d:1.449-.08*d,dead?-1.4+.135*d:-1.116+.089*d,dead?-3.56+.105*d:-3.974-.033*d)
  camera.lookAt(tip)
  const m=camera.projectionMatrix.elements
  m[5]=dead?2.903-.67*d:1.705+.15*d
  m[0]=m[5]/camera.aspect
  m[8]=m[9]=0
}
