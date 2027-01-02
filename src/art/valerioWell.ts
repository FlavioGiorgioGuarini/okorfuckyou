import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
  type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {WorldState} from '../world'
import type {P} from './ink'
import {measures,ramp,span,type Player,type Pose} from './castMotion'

const {sin,cos,PI,min,max}=Math
export const well={cx:2.69,front:-5.27,half:.84,depth:1.66}
const {cx,front,half,depth}=well
const rise=.381,sill=.456,bed=sill-rise,head=3.294
const level0=2.252,markX=.409,markY=level0-bed
const ringZ=-.009661,h=.014
const tip=new Vector3(-.033488,-.106625,ringZ)
const palm=new Vector3(-.03889,-.080997,.002)
const outward=new Quaternion().setFromEuler(new Euler(-PI/2,0,0))
const axis=new Vector3(0,0,1)
const push=new Vector3(.02671,-.15762,.03461)
const reach=new Quaternion(),bend=new Quaternion().setFromEuler(new Euler(0,PI,PI/2,'ZXY'))
const lift=(u:number)=>ramp(u,.02,.68)
const cross=(u:number)=>ramp(u,.59,1.31)
const scratch=(u:number)=>ramp(u,.025,.386)
const drop=(u:number)=>ramp(u,.393,1.064)
const wear=(u:number)=>ramp(u,.891,1.215)
const ringTurn=(v:number)=>.96*v
const centre=(p:Vector3,v:number)=>p.set(
  tip.x+.0225*sin(ringTurn(v)),
  tip.y+.0225*(1-cos(ringTurn(v))),ringZ)
const scarX=(a:number)=>markX+.164*a+.021*sin(15*a)-.01*sin(4*a)
const scarY=(a:number)=>markY+.478*a
export const wellLevel=(u:number)=>level0+.805*ramp(u,-.047,.486)

// The scratch is traced by the ridge of the ring. At rescue the index
// finger pushes it home along the curved phalanx rather than teleporting it.
const point=new Vector3(),q=new Quaternion()
const brace=new Vector3(.088,1.241,.218)
export function valerioHand(u:number,goal:Vector3,hand:Quaternion,pole:P){
  const k=span(u,.413,.891,1.215,1.646)
  if(!k)return
  const v=wear(u)
  reach.setFromAxisAngle(up,.71+.664*v).multiply(bend)
  centre(point,v)
  q.setFromAxisAngle(axis,ringTurn(v))
  point.add(new Vector3(-.00353+.00051*v,-.01339-.00018*v,0).applyQuaternion(q))
    .applyQuaternion(outward).add(brace)
  point.z+=(1-k)*(.134+.26*k)
  // Retract roughly normal to the bezel before pronating the wrist.
  point.x-=.576*(1-k)*k**4
  point.sub(push.clone().applyQuaternion(reach))
  goal.lerp(point,k)
  hand.slerp(reach,k)
  pole[0]-=.12*k
  pole[2]+=.51*k
}

export function valerioPose(p:Pose,u:number,result:boolean,dead:boolean){
  const [height,breadth,,,,,,stride]=measures(1)
  const q=p.quiet??1
  const saved=result&&!dead
  const step=saved?cross(u):0
  const climb=saved?lift(u):0
  const struggle=dead?span(u,.015,.25,.365,.592):0
  const sink=dead?drop(u):0
  const recoil=span(u,-.021,.067,.12,.324)
  const breath=span(u,.42,.604,.642,1.044)
  const tug=saved?span(u,-.035,.119,.216,.65):0
  const survey=1-ramp(u,-.419,-.141)
  p.x=cx
  p.z=front-.818+.5*stride*height*step
  p.floor+=bed+rise*climb
  p.yaw=0
  p.brace=0
  p.stop=.5*stride
  p.travel=.5*stride*step
  p.pace=saved?.84*span(u,.571,.791,1.117,1.32):0
  p.hold=1
  p.touch=0
  p.collapse=.026+.341*sink+.084*tug
  p.lean=.023+.051*struggle-.088*recoil*q+.171*sink+.182*step+.048*tug
  p.roll=.064*recoil*q-.136*sink+.059*struggle
  p.dip=.097+.034*sin(3.43*p.t)*survey-.298*struggle-.189*breath+.292*sink
    -.382*tug+.225*wear(u)*(saved?1:0)
  p.shift=.042-.137*struggle+.289*sink+.115*tug
  p.tilt=.091*recoil+.255*sink-.094*breath
  p.look=.217-.36*tug+.164*struggle-.472*sink-.416*step
  p.gesture=.251+.558*struggle+.242*tug+.084*step
  p.spare=.1
  p.extend=.058+.29*struggle
  p.lateral=-1
  p.flinch=q*(.84*recoil+.44*struggle)
  p.exhausted=dead?ramp(u,.54,1.14):0
  p.breath=(.79+.61*breath)*(1-p.exhausted)
  p.surveyor=saved?u:undefined
  // Re-run the short level stroke while he waits, then align it with the
  // zero mark before the lift engages or the last stroke turns upwards.
  const a=(p.t%4.6+4.6)%4.6
  const wait=survey*(1-ramp(a,.2,1.41))
  const s=dead?scratch(u):0
  const x=scarX(s)-.183*wait*ramp(a,.01,.198)
  const y=scarY(s)
  const release=saved?ramp(u,.012,.384):sink
  const stroke=.139*survey*span(a,1.55,2.38,3.54,4.59)
  const turn=outward.clone()
  if(dead)turn.multiply(new Quaternion().setFromEuler(new Euler(1.054*sink,.34*sink,-.16*sink)))
  const w=new Vector3((x/(height*breadth))-tip.x,
    y/height-ringZ,(.818-stroke-.000012)/height+tip.y-h)
  if(saved){
    const shift=ramp(u,.007,.249)
    w.z-=.16*shift
    w.lerp(brace,release)
  }
  if(dead)w.lerp(new Vector3(.289,.832,.281),sink)
  p.grasp=turn
  p.target=w.add(palm.clone().applyQuaternion(turn))
    .multiply(new Vector3(height*breadth,height,height)).add(new Vector3(p.x,p.floor,p.z))
}

const aim=new Vector3(),offset=new Vector3()
export function valerioLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const sinking=dead?ramp(u,.388,1.134):0
  const hands=dead?0:span(u,.54,.897,1.195,1.548)
  actor.joints.head.bone.localToWorld(aim.set(0,.1,.047))
  if(actor.focusItem)aim.lerp(actor.focusItem,.297+.657*hands-.185*sinking)
  // The head sinks but the camera stops at the last legible measurement.
  if(dead){
    const home=actor.frame.position.y-bed
    aim.lerp(offset.set(cx+.258,home+level0+.109,front-.168),.537*sinking)
  }
  camera.position.copy(offset.set(-.316+.813*hands,.123-.031*sinking+.648*hands,1.918-1.228*hands)).add(aim)
  camera.lookAt(aim)
  camera.rotateZ(.019+.082*sinking-.058*hands)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  e[0]*=1.86+.68*hands-.272*sinking;e[5]*=1.86+.68*hands-.272*sinking
  e[8]=.014;e[9]=-.164+.063*hands-.128*sinking
}

// Separate the cast iron from the turned parts by vertex luminance,
// allowing the cage, motor and riveted rule to share one draw.
function grey(g:BufferGeometry,l:number){
  g.setAttribute('color',new BufferAttribute(new Float32Array(
    3*g.getAttribute('position').count).fill(l),3))
  return g
}
function join(parts:BufferGeometry[]){
  const g=mergeGeometries(parts)
  parts.forEach(p=>p.dispose())
  return g
}
const box=(x:number,y:number,z:number,a:number,b:number,c:number,l:number)=>
  grey(new BoxGeometry(a,b,c).translate(x,y,z),l)
const pin=(x:number,y:number,z:number,r:number,d:number,l:number,n=16)=>
  grey(new CylinderGeometry(r,r,d,n).rotateX(PI/2).translate(x,y,z),l)

function band(){
  return join([
    grey(new TorusGeometry(.00948,.00103,8,36).rotateY(PI/2).scale(4.09,1,1),.749),
    ...[-1,1].map(d=>grey(new TorusGeometry(.00973,.00056,8,36)
      .rotateY(PI/2).translate(d*.00372,0,0),.948)),
    grey(new CylinderGeometry(.00288,.00237,.0048,10).translate(0,-h+.0024,0),.98)
  ])
}
const wheelY=3.176,wheelX=.958,wheelZ=-.137
const radius=.167,cableZ=wheelZ+.036
function frame(){
  const parts:BufferGeometry[]=[
    box(0,head/2,-depth-.067,1.698,head,.089,.073),
    box(0,head+.054,-depth/2,1.98,.108,depth+.111,.072),
    box(0,head+.028,.075,1.98,.022,.035,.68),
    box(0,(bed-.026)/2,-depth/2,1.68,bed-.026,depth,.129),
    box(0,sill/2,.132,1.834,sill,.264,.063),
    box(0,sill-.078,1.056,1.516,.112,1.584,.176),
    box(0,.162,1.837,1.516,.324,.044,.094)
  ]
  for(let i=0;i<19;i++)parts.push(box(-.819+.091*i,head/2,-depth-.015,.042,head,.014,.134))
  for(let i=0;i<24;i++)parts.push(box(0,sill-.011,.299+i*.066,1.513,.022,.053,.35))
  for(const d of [-1,1]){
    for(const z of [.002,-depth]){
      const x=d*(half+.037)
      parts.push(box(x,head/2,z,.074,head,.094,.133),
        box(x,head/2,z+.053,.026,head,.012,.531))
      for(let i=0;i<11;i++)parts.push(pin(x,.126+.29*i,z+.068,.019,.018,.613,6))
    }
    parts.push(box(.757*d,1.052,-depth-.037,.06,2.104,.094,.137),
      box(.781*d,1.3,-depth+.047,.022,2.6,.022,.489),
      box(.744*d,1.2,-depth+.022,.028,2.4,.022,.327))
    parts.push(box(.747*d,sill/2,1.03,.026,sill,1.51,.158))
    for(let i=0;i<5;i++)parts.push(pin(.692*d,i*.044+.148,.278,.011,.022,.618,6))
  }
  // Motor, two bearing housings, oil seal, fixed guard and ratchet.
  parts.push(pin(wheelX,wheelY,wheelZ-.16,.196,.231,.109,24),
    pin(wheelX,wheelY,wheelZ,.072,.149,.061),
    pin(wheelX,wheelY,wheelZ+.089,.037,.039,.452,8),
    box(wheelX+.179,wheelY-.071,wheelZ,.021,.55,.102,.127),
    box(0,sill-.095,.267,1.514,.031,.006,.492))
  // Graduation is engraved into the outer face of the gate, with a
  // second bright edge catching the light below each notch.
  return join(parts)
}
function wheel(){
  const parts:BufferGeometry[]=[
    grey(new TorusGeometry(.143,.021,8,40),.531),
    grey(new TorusGeometry(.119,.007,8,40),.24),
    grey(new TorusGeometry(.143,.012,8,40).translate(0,0,.036),.31)
  ]
  for(let i=0;i<8;i++)parts.push(box(0,.084,0,.026,.097,.022,.313).rotateZ(i*PI/4))
  for(let i=0;i<20;i++)parts.push(box(0,.165,0,.014,.014,.023,.399).rotateZ(i*PI/10))
  return join(parts)
}
function floor(){
  const parts:BufferGeometry[]=[
    box(0,-.017,-depth/2,1.547,.018,depth-.026,.128),
    box(.781,.037,cableZ,.024,.113,.057,.379)
  ]
  for(let i=0;i<18;i++)parts.push(box(.038,-.004,-.074-.089*i,1.422,.008,.038,.387))
  return join(parts)
}
function panel(){
  const parts:BufferGeometry[]=[
    box(.731,1.658,.014,.096,2.987,.028,.089),
    box(.782,1.658,.016,.006,2.987,.032,.64)
  ]
  for(let i=0;i<57;i++){
    const y=.274+.05*i
    const width=i%10===0?.073:i%2===0?.047:.022
    parts.push(box(.685+.5*width,y,.029,width,i%10===0?.008:.004,.002,.831))
  }
  return join(parts)
}

// A shared analytic waterline in metres on the water volume and the rippled
// surface. The gate retracts into the sill, leaving the scored ruler in place.
function glazing(){
  return new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,
    uniforms:{level:{value:0},clock:{value:0},wave:{value:0},alpha:{value:0},recede:{value:0}},
    vertexShader:`
      uniform float clock,level,wave;
      varying vec3 pos;
      float crest(vec2 a){
        return wave*(.023*sin(a.x*9.+clock*3.4+a.y*5.)
          +.018*cos(a.x*13.-a.y*6.-clock*4.2)
          +.011*sin(21.*a.x+clock*5.+3.*sin(a.y*5.)));
      }
      void main(){
        vec3 p=position;
        if(normal.y>.8)p.y=level+crest(p.xz);
        pos=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float clock,level,wave,alpha,recede;
      varying vec3 pos;
      float hash(vec2 p){return fract(sin(dot(p,vec2(841.88,6.17)))*6784.27);}
      void main(){
        vec2 a=pos.xz;
        float slope=9.*a.x+clock*3.4+a.y*5.;
        float chop=13.*a.x-a.y*6.-clock*4.2;
        float small=21.*a.x+clock*5.+3.*sin(a.y*5.);
        float d=level+wave*(.023*sin(slope)+.018*cos(chop)+.011*sin(small))-pos.y;
        float depth=smoothstep(-.003,.021,d);
        vec2 uv=vec2(pos.x-.61*pos.z,pos.y);
        vec2 grain=floor(uv*vec2(176.,1.83));
        float grit=hash(grain);
        float drops=length((fract(uv*vec2(176.,1.83))-vec2(.5,.32+.33*grit))*vec2(.21,2.8));
        float wet=step(.876,grit)*(1.-smoothstep(.043,.106,drops));
        float shine=pow(abs(.452*cos(slope)+.23*sin(chop)-.293*cos(small)),8.);
        float rim=1.-smoothstep(.003,.016,abs(d));
        float frost=.037*hash(floor(uv*115.));
        float film=(1.-recede)*(.031+.018*grit+wet*.31);
        float silver=.019+.39*wet+frost+rim*(.175+.28*shine)+shine*.12;
        float amt=film+depth*(.127+.18*smoothstep(0.,2.8,d))+rim*.34;
        gl_FragColor=vec4(vec3(silver),min(.68,amt)*alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

const chainN=34
const hash=(k:number)=>{const a=sin(21.3*k)*923.74;return a-Math.floor(a)}
const up=new Vector3(0,1,0)
const chainRotation=new Quaternion(),size=new Vector3(1,1,1)
function metal(geometry:BufferGeometry){
  return new Mesh(geometry,new MeshStandardMaterial({
    metalness:.49,roughness:.394,transparent:true,vertexColors:true
  }))
}

function etch(){
  // Fine crest above the groove catches the white light from the flood.
  const positions=[],colors=[],index=[]
  let n=0
  for(let i=0;i<=64;i++){
    const t=i/64,x=scarX(t),y=bed+scarY(t)
    const w=i===64?.001:.009+.004*hash(i+89)
    for(let j=0;j<3;j++){
      positions.push(x+w*(j-1),y,.00091)
      const l=j===1?2.36:.011
      colors.push(l,l,l)
    }
    if(i>0)for(let k=n;k<n+2;k++)index.push(k-3,k-2,k,k,k-2,k+1)
    n+=3
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export class ValerioWell extends Group{
  private readonly band=band()
  private readonly wall=metal(frame())
  private readonly rule=metal(panel())
  private readonly drum=metal(wheel())
  private readonly cage=metal(floor())
  private readonly score=metal(etch())
  private readonly datum=metal(join(Array.from({length:5},(_,i)=>
    box(.317-.028*i,level0-i*.153,.00091,.184+.013*i,.0032,.00052,i===0?.81:.338))))
  private readonly links=new InstancedMesh(new TorusGeometry(.032,.009,6,14).scale(.77,1.55,1),
    new MeshStandardMaterial({metalness:.58,roughness:.381,color:0xbbbbbb,transparent:true}),chainN)
  private readonly air=new InstancedMesh(new SphereGeometry(1,9,7),new MeshStandardMaterial(
    {color:0xcacaca,transparent:true,depthWrite:false,roughness:.27,metalness:.63}),49)
  private readonly plate=new Mesh(join([
    new PlaneGeometry(half*2,head).translate(0,head/2,0),
    new PlaneGeometry(half*2,depth,48,20).rotateX(-PI/2).translate(0,0,-depth/2),
    ...[-1,1].map(d=>new PlaneGeometry(depth,head).rotateY(PI/2*d).translate(half*d,head/2,-depth/2))
  ]),glazing())
  private readonly instanceTransform=new Matrix4()
  private readonly lip=new Vector3()
  private readonly stem=new Vector3()
  constructor(){
    super()
    this.name='Valerio · pozzetto'
    this.visible=false
    this.drum.position.set(wheelX,wheelY,wheelZ)
    this.drum.name='Valerio · verricello'
    this.cage.name='Valerio · pedana'
    this.score.name='Valerio · ultima incisione'
    this.plate.name='Valerio · acqua'
    this.air.name='Valerio · ultime bolle'
    for(const a of [this.links,this.air]){
      a.frustumCulled=false
      a.instanceMatrix.setUsage(DynamicDrawUsage)
    }
    this.score.material.side=DoubleSide
    this.plate.renderOrder=3
    this.score.renderOrder=this.datum.renderOrder=4
    this.add(this.wall,this.rule,this.drum,this.cage,this.plate,this.links,this.air,this.score,this.datum)
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    this.visible=true
    this.position.set(cx,deck,front)
    const {frame:f,joints:{wristL:w,head:skull}}=actor
    const v=dead?0:wear(u)
    item.geometry=this.band
    centre(item.position,v).applyQuaternion(w.q).add(w.p).multiply(f.scale).add(f.position)
    item.quaternion.setFromAxisAngle(axis,ringTurn(v)).premultiply(w.q)
    item.scale.setScalar(f.scale.y)
    actor.focusItem=item.position
    const k=s.reduced?.32:1
    const travel=dead?0:rise*lift(u)
    const descend=dead?0:ramp(u,.02,.57)
    const level=dead?wellLevel(u):level0-(level0-.191)*descend
    this.cage.position.y=bed+travel
    this.drum.rotation.z=-travel/radius
    this.wall.material.opacity=this.cage.material.opacity=this.rule.material.opacity=
      this.links.material.opacity=this.drum.material.opacity=p.opacity
    this.datum.material.opacity=p.opacity*(1-descend)
    this.datum.visible=this.datum.material.opacity>.001
    this.score.visible=dead&&u>.025
    this.score.material.opacity=p.opacity
    this.score.geometry.setDrawRange(0,12*Math.floor(64*scratch(u)))
    this.links.count=0
    for(let i=0;i<chainN;i++){
      const y=bed+travel+.148+.088*i
      if(y>wheelY+.011)break
      this.stem.set(wheelX-radius,y,cableZ)
      chainRotation.setFromAxisAngle(up,i%2?PI*.125:PI*.625)
      this.links.setMatrixAt(this.links.count++,this.instanceTransform.compose(this.stem,chainRotation,size))
    }
    this.links.instanceMatrix.needsUpdate=true
    const m=this.plate.material.uniforms
    m.level.value=level
    m.clock.value=p.t
    m.wave.value=k*(.39+.61*span(u,-.064,.047,.61,1.113))
    m.alpha.value=p.opacity
    m.recede.value=descend
    this.plate.visible=descend<1
    this.lip.set(0,.068,.134).applyQuaternion(skull.q).add(skull.p)
      .multiply(f.scale).add(f.position).sub(this.position)
    this.air.count=0
    this.air.material.opacity=.67*p.opacity*k
    if(dead)for(let i=0;i<49;i++){
      // Gas leaves the lip in two short pulses. Denser air at the end.
      const dt=u-.347-.159*hash(i+2)-(i>35?.344:0)
      if(dt<=0)continue
      const x=this.lip.x+sin(11*dt+7*hash(i+650))*(.016+.098*dt)
      const y=this.lip.y+dt*(1.564+hash(308+i))
      const z=this.lip.z+.029+.064*hash(i+212)+.132*dt
      const r=(.007+.017*hash(75+i))*ramp(dt,0,.039)*(1-ramp(dt,.729,1.118))
      if(r<.001||y+r>level-.061||z+r>-.006)continue
      this.stem.set(x,y,z)
      this.air.setMatrixAt(this.air.count++,this.instanceTransform.makeScale(r,r*.726,r).setPosition(this.stem))
    }
    this.air.visible=this.air.count>0
    if(this.air.visible)this.air.instanceMatrix.needsUpdate=true
  }
  dispose(){
    this.band.dispose()
    for(const a of [this.wall,this.cage,this.rule,this.drum,this.plate,this.score,this.datum,this.air,this.links]){
      a.geometry.dispose()
      a.material.dispose()
    }
    this.air.dispose()
    this.links.dispose()
  }
}
