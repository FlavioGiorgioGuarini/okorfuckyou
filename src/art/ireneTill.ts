import {coinDeparture,coinSpeed,coinFlight,coinHeight,grateHeight} from '../sound/witness'
import {
  BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,
  TorusGeometry,Vector3,type SkinnedMesh,type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player,type Pose} from './castMotion'

const {PI,sin,cos,min,max,abs}=Math
const cx=-2.83
const drumZ=-4.85
const axle=1.074
const radius=.331
const top=1.529
const slide=(u:number)=>ramp(u,-.417,-.128)
const tip=(u:number)=>ramp(u,-.127,.254)

export function irenePose(p:Pose,u:number,dead:boolean,result:boolean){
  const count=sin(5*p.t)*.5+.5,quiet=p.quiet??1
  const forward=dead?ramp(u,-.323,.017):0
  const lose=dead?ramp(u,.081,.728):0
  const pull=dead?span(u,-.054,.02,.092,.31)*quiet:0
  const reach=dead?span(u,-.31,-.101,.024,.314):0
  const twitch=dead?span(u,.157,.259,.29,.45)*quiet:0
  const jump=result&&!dead?ramp(u,.02,.54):0
  const recoil=result&&!dead?span(u,-.184,.02,.102,.41):0
  const land=result&&!dead?span(u,.445,.545,.61,.848):0
  const flight=jump>0&&jump<1?sin(PI*(u-.02)/.52):0
  const tense=1-ramp(u,-.49,-.25)
  p.x=cx+.026*count*tense+.33*jump
  p.z=-5.971+.356*forward-.76*jump
  p.floor=p.floor*(3.57/3.584)+.298*flight
  p.aerial=flight
  p.yaw=.041+.085*tense+.286*jump-.057*lose
  p.roll=.21*pull-.104*twitch-.113*lose
  p.torsion=.18*recoil-.085*forward
  p.lean=.14+.456*forward+.189*lose+.14*pull+.065*twitch+.2*recoil
  p.collapse=.052+.144*forward+.136*lose+.072*pull+.16*recoil+.153*land
  p.gesture=.26+.125*count*tense+.653*reach+.41*pull+.27*flight-.47*lose
  p.spare=.263+.62*reach+.25*flight+.21*twitch-.42*lose
  p.extend=.268+.087*count*tense-.286*reach+.249*flight-.32*lose-.435*forward*(1-lose)
  p.dip=.106+tense*.144-.32*pull-.25*twitch+.4*lose-.112*flight
  p.look=-.086-.38*jump+.077*tense-.195*pull+.161*lose
  p.tilt=.086*recoil-.294*pull-.194*lose+.198*twitch
  p.shift=-.097+.174*reach+.13*pull-.125*lose
  p.brace=.823
  p.flinch=.35*pull
  if(dead){p.exhausted=lose;p.breath=(1-lose)*(.836+pull)}
}

// The counter slides towards the aisle before the latch lets the apron
// tip down. Its entire swept volume stays in front of the impeller.
function stock(build:(piece:(g:BufferGeometry,light:number,blood?:boolean)=>void,bar:(x:number,y:number,z:number,w:number,h:number,d:number,t:number)=>void)=>void){
  const parts:BufferGeometry[]=[]
  const piece=(g:BufferGeometry,light:number,blood=false)=>{
    const a=g.attributes.position
    const rgb=new BufferAttribute(new Float32Array(a.count*3),3)
    for(let i=0;i<a.count;i++){
      const m=light*(.91+.14*sin(82*a.getX(i)+3.42*sin(26*a.getY(i)))+.088*cos(295*a.getZ(i)))
      rgb.setXYZ(i,m,blood?.002:m,blood?.004:m)
    }
    g.setAttribute('color',rgb)
    parts.push(g)
  }
  build(piece,(x,y,z,w,h,d,t)=>piece(new BoxGeometry(w,h,d).translate(x,y,z),t))
  const g=mergeGeometries(parts)
  for(const p of parts)p.dispose()
  g.computeBoundingBox()
  return g
}
function bed(){
  return stock((piece,bar)=>{
    for(const d of [-1,1]){
      const x=d*.59
      bar(x,.71,.22,.077,1.42,.101,.092)
      bar(x,.033,.22,.184,.066,.234,.06)
      bar(x,1.408,.138,.087,.039,1.12,.148)
      bar(x,1.444,.138,.076,.033,1.11,.34)
      bar(x,axle,.158,.044,.127,.71,.17)
      bar(x,axle,.158,.047,.061,.686,.043)
      for(let j=0;j<4;j++)piece(new CylinderGeometry(.019,.019,.012,6).rotateZ(PI/2)
        .translate(x+d*.026,axle+(j%2?1:-1)*.042,.157+(j<2?1:-1)*.33),.62)
    }
    for(let k=-13;k<=13;k++){
      bar(.043*k,.484,1.099,.023,.032,.64,k%3?.18:.25)
      bar(.043*k,grateHeight-.005,1.099,.015,.01,.64,.43)
    }
    for(const z of [.798,1.399]){
      bar(0,.438,z,1.225,.06,.044,.118)
      for(const d of [-1,1])bar(.56*d,.204,z,.06,.408,.044,.091)
    }
  })
}
function bridge(){
  return stock((piece,bar)=>{
    bar(0,-.061,.446,1.2,.077,.892,.09)
    for(let k=0;k<8;k++)bar(0,-.01125,(k+.5)*.1115,1.178,.0225,.109,k%2?.36:.3)
    for(const d of [-1,1]){
      bar(d*.61,-.045,.446,.016,.097,.89,.16)
      piece(new CylinderGeometry(.05,.05,.024,18).rotateZ(PI/2).translate(d*.638,-.046,.048),.12)
      piece(new CylinderGeometry(.027,.027,.014,6).rotateZ(PI/2).translate(d*.657,-.046,.048),.52)
      for(let k=0;k<9;k++)piece(new CylinderGeometry(.008,.009,.005,7).translate(d*.561,.002,k*.099+.04),.064)
    }
  })
}
// Forged teeth with an undercut hook and a narrow ground edge. The hub
// takes the root up to 242 mm. Every tip stays inside the 331 mm envelope.
function tooth(){
  const profile=[
    [.236,.057],[.274,.053],[.307,.028],[.322,-.009],[.326,-.039],
    [.316,-.035],[.296,-.009],[.269,-.001],[.236,-.02]
  ]
  const g=new BufferGeometry()
  const vertices:number[]=[],uv:number[]=[],faces:number[]=[]
  const tri=(a:number[],b:number[],c:number[])=>{
    const at=vertices.length/3
    faces.push(at,at+1,at+2)
    vertices.push(...a,...b,...c)
    uv.push(0,0,1,0,1,1)
  }
  for(const d of [-1,1]){
    for(let i=0;i<profile.length;i++){
      const [y,z]=profile[i],[v,w]=profile[(i+1)%profile.length]
      const a=[d*.024,y,z],b=[d*.024,v,w],o=[d*.024,.273,.026]
      if(d<0)tri(o,a,b)
      else tri(o,b,a)
      if(d<0)tri([-.024,y,z],[.024,v,w],[-.024,v,w])
      else tri([-.024,y,z],[.024,y,z],[.024,v,w])
    }
  }
  g.setIndex(faces)
  g.setAttribute('position',new BufferAttribute(new Float32Array(vertices),3))
  g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  g.computeVertexNormals()
  return g
}
function impeller(){
  return stock((piece)=>{
    piece(new CylinderGeometry(.147,.147,1.116,32).rotateZ(PI/2),.052)
    for(const d of [-1,1]){
      piece(new CylinderGeometry(.059,.059,.11,20).rotateZ(PI/2).translate(d*.613,0,0),.21)
      piece(new TorusGeometry(.109,.015,8,26).rotateY(PI/2).translate(d*.56,0,0),.51)
    }
    const cutter=tooth()
    // Canted discharge blades between the two bearing cheeks.
    for(let j=-5;j<=5;j++){
      const x=j*.094,phase=j*.27
      piece(new CylinderGeometry(.242,.242,.051,26).rotateZ(PI/2).translate(x,0,0),j%2?.145:.08)
      piece(new CylinderGeometry(.253,.253,.017,26).rotateZ(PI/2).translate(x+.021,0,0),.48)
      for(let k=0;k<9;k++){
        const a=phase+2*k*PI/9
        piece(cutter.clone().translate(x,0,0).rotateX(a),.35+.08*sin(4.2*j+k))
      }
    }
    cutter.dispose()
  })
}

const coinR=.044,coinD=.00651
function change(){
  return stock((piece,bar)=>{
    piece(new CylinderGeometry(.042,.042,.006,32).rotateX(PI/2),.36)
    piece(new TorusGeometry(.041,.003,6,40),.78)
    for(const side of [-1,1]){
      piece(new TorusGeometry(.029,.001,4,27).translate(0,0,side*.003),.64)
      const z=side*.004
      for(let i=0;i<12;i++){
        const a=i*PI/6
        piece(new CylinderGeometry(.0019,.0019,.0015,5).rotateX(PI/2)
          .translate(.035*sin(a),.035*cos(a),z),.78)
      }
      piece(new TorusGeometry(.009,.0023,6,16,PI*1.14).translate(0,.009,z),.9)
      piece(new BoxGeometry(.004,.027,.002).rotateZ(-.753*side).translate(0,-.006,z),.86)
      bar(.001*side,-.017,z,.022,.004,.002,.83)
    }
  })
}

// Spring carriage. The rotor follows the first surface it can reach.
// Project the skinned silhouette on the cross-section of the shaft.
const hit=new Vector3()
function limit(mesh:SkinnedMesh,deck:number,z:number){
  const n=mesh.geometry.attributes.position.count,r=radius+.013
  for(let i=0;i<n;i++){
    mesh.getVertexPosition(i,hit).applyMatrix4(mesh.matrixWorld)
    if(hit.z+r<z||abs(hit.x-cx)>.621)continue
    const h=hit.y-deck-axle
    if(abs(h)<r)z=max(z,hit.z+Math.sqrt(r*r-h*h))
  }
  return z
}
const base=drumZ-.351
const travel=1.044,angle=1.366
const bearings=new Vector3()

export class IreneTill extends Group{
  private readonly plate=new MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.48,transparent:true})
  private readonly bed=new Mesh(bed(),this.plate)
  readonly shutter=new Mesh(bridge(),this.plate)
  private readonly wet={value:0}
  readonly rotor=new Mesh(impeller(),this.plate.clone())
  private readonly token=change()
  readonly loose=Array.from({length:4},()=>new Mesh(this.token,this.plate))
  constructor(){
    super()
    this.name='Irene · banco ribaltabile'
    this.rotor.name='Irene · scarico'
    this.shutter.name='Irene · ponte'
    const wet=this.wet
    this.rotor.material.onBeforeCompile=shader=>{
      shader.uniforms.contact=wet
      shader.vertexShader='varying vec3 steel;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n steel=position;')
      shader.fragmentShader='varying vec3 steel;uniform float contact;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        float depth=length(steel.yz);
        float angle=atan(steel.y,steel.z+.00001);
        float dir=steel.x*68.+angle*1.14;
        float veil=sin(dir*3.+1.7*sin(angle*6.))+sin(steel.x*564.+depth*106.);
        float stain=smoothstep(.12,.32,depth)*(1.-smoothstep(.21,.5,abs(steel.x+.026)));
        float smear=stain*(.65+.26*veil)+.24*sin(angle*9.+dir)*stain;
        float wetness=contact*smoothstep(.1,.77,smear);
        diffuseColor.rgb*=1.+.69*smoothstep(.319,.329,depth);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17+.08*sin(steel.x*137.),.001,.002),wetness);
        `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor-=.235*wetness;')
    }
    this.add(this.bed,this.shutter,this.rotor,...this.loose)
  }
  private coin(mesh:Mesh,i:number,u:number,dead:boolean,deck:number){
    const x=(i-2)*.184
    const eject=dead?u-coinDeparture(i):-1
    const loss=dead?ramp(eject,-.146,0):0
    const lean=dead?0:.386*sin(19*u)*span(u,-.064,.067,.153,.65)
    const toss=max(0,eject),v=coinSpeed(i)
    const high=coinHeight
    const duration=coinFlight(i)
    const t=min(duration,toss)
    const bounce=min(.157,toss-t)
    const tail=ramp(toss-duration,0,.306)
    const w=i===2?1:.75
    const start=top+(high-top)*loss
    const tip=i===2?0:PI/2
    const spin=t/duration
    const tilt=tip+lean+deadSpin(spin,i)+tail*(PI/2-tip)
    const pad=w*(coinR*abs(cos(tilt))+coinD*abs(sin(tilt)))
    const y=start+v*t-4.905*t*t+.029*sin(bounce*PI/.157)
    mesh.scale.setScalar(w)
    mesh.position.set(cx+x+.059*sin(i*3.1)*spin,deck+y+pad,drumZ+.134*(1-loss)+(.947+.048*i)*(1-(1-spin)**1.68)+.068*tail)
    mesh.rotation.set(tilt,.236-.34*(i-2)+t*7+.12*tail,.053+t*(19+i),'YXZ')
  }
  draw(actor:Player,p:Pose,deck:number,u:number,dead:boolean,item:Mesh){
    this.visible=true
    deck*=3.57/3.584
    this.plate.opacity=this.rotor.material.opacity=p.opacity
    this.wet.value=dead?ramp(u,.003,.198):0
    this.bed.position.set(cx,deck,drumZ)
    this.shutter.position.set(cx,deck+top,base+(dead?travel*slide(u):0))
    this.shutter.rotation.x=dead?angle*tip(u):0
    let z=drumZ
    const wind=dead?ramp(u,-.184,-.034):0
    if(wind){
      actor.frame.updateMatrixWorld(true)
      z=limit(actor.body,deck,z)
      for(const cloth of actor.outfit)z=limit(cloth,deck,z)
    }
    this.rotor.position.set(cx,deck+axle,z)
    const drive=dead?max(0,u+.37):0
    this.rotor.rotation.x=-(p.t*1.13+8.77*drive-6.02*max(0,drive-.47))
    item.geometry=this.token
    this.coin(item,2,u,dead,deck)
    this.loose.forEach((m,k)=>this.coin(m,k>1?k+1:k,u,dead,deck))
    actor.focusItem=item.position
  }
  dispose(){
    this.token.dispose()
    this.shutter.geometry.dispose()
    this.rotor.geometry.dispose()
    this.rotor.material.dispose()
    this.bed.geometry.dispose()
    this.plate.dispose()
  }
}

function deadSpin(fraction:number,i:number){
  return fraction*(i%2?4:6)*PI
}
export function ireneLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  if(!actor.focusItem)return
  const p=camera.projectionMatrix.elements
  const accent=dead?.557:.721
  if(u<accent){
    bearings.set(0,.086,.061)
    actor.joints.head.bone.localToWorld(bearings)
    camera.position.copy(bearings)
    camera.position.x+=1.43
    camera.position.z+=2.26
    camera.position.y+=.39
    bearings.y-=dead?.452:.55
    bearings.z+=.14
    camera.lookAt(bearings)
    const ratio=dead?.698:.62
    p[0]*=ratio;p[5]*=ratio
    p[8]=.06;p[9]=-.09
  }else{
    const ease=ramp(u,accent,accent+.563)
    bearings.copy(actor.focusItem)
    camera.position.copy(bearings)
    camera.position.x+=.145
    camera.position.y+=dead?.26+.18*(1-ease):.125
    camera.position.z+=.403+.147*(1-ease)
    camera.lookAt(bearings)
    camera.rotateZ(-.097+.048*ease)
    camera.updateProjectionMatrix()
    p[0]*=1.87;p[5]*=1.87
    p[8]=-.09;p[9]=-.182
  }
}
