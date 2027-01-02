import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry,
  DoubleSide, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial,
  SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type PerspectiveCamera
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {WorldState} from '../world'
import {pipeBeats} from '../sound/witness'
import {ramp,span,type Player,type Pose} from './castMotion'

const {sin,cos,PI,max,min}=Math
const TAU=2*PI
export const tapeBounds={cx:2.543,front:-5.22,half:.877,depth:1.75}
const {cx,front,half,depth}=tapeBounds
const origin=.806,top=3.221
export const pipe={x:.588,z:-.339,r:.069}
export const tapeLevel=(u:number)=>2.594+.065*ramp(u,.062,.28)
const shutter=(u:number)=>ramp(u,.01,.405)
const emerge=(u:number)=>ramp(u,.047,.414)
const drift=(u:number)=>ramp(u,.431,.868)
const give=(u:number)=>ramp(u,.192,.914)
const tick=(u:number,hit:number)=>span(u,hit-.145,hit,hit+.009,hit+.178)
const yAxis=new Vector3(0,1,0),zAxis=new Vector3(0,0,1)
const fist=new Quaternion().setFromEuler(new Euler(-PI/2,0,0))
  .multiply(new Quaternion().setFromAxisAngle(yAxis,-.55))

export function giadaPose(p:Pose,u:number,result:boolean,dead:boolean){
  const saved=result&&!dead,q=p.quiet??1
  const lift=saved?emerge(u):0
  const sink=dead?give(u):0
  const turn=saved?ramp(u,.074,.498):0
  const choke=dead?span(u,-.047,.098,.169,.429):0
  const inhale=saved?span(u,.009,.237,.361,.688):0
  const strikes=saved?tick(u,pipeBeats[0])+tick(u,pipeBeats[1]):0
  const pulse=dead?span(u,.383,.505,.527,.76):0
  const signal=dead?tick(u,.044):result?0:tick(p.t%3.59,.32)+tick(p.t%3.59,.32+TAU/10.7)
  const listen=span(u,.697,.917,.962,1.187)
  const silent=saved?ramp(u,1.123,1.383):0
  p.x=cx
  p.z=front-origin
  p.yaw=0
  p.hold=1;p.touch=0;p.brace=.15
  p.pace=p.travel=0
  p.collapse=.118-.11*lift+.385*sink-.042*choke
  p.lean=.097+.158*sink-.148*choke*q-.17*inhale+.057*strikes
  p.shift=-.086+.196*sink+.147*turn+.13*choke
  p.roll=.07-.21*sink-.083*turn-.067*signal+.098*pulse*q
  p.look=-.224-.123*choke+.707*turn-.913*silent-.248*listen+.291*sink
  p.dip=-.092-.24*choke-.367*inhale+.161*lift+.37*sink+.166*silent+.138*strikes+.097*turn
  p.tilt=.086-.129*choke+.318*sink-.211*listen-.146*turn+.109*silent
  // The hand starts rising before the larynx contracts. Let the elbow
  // follow through while the neck snaps back against the pressure.
  const guard=dead?span(u,-.108,.129,.169,.429):0
  p.gesture=.248+.691*guard+.368*inhale+.256*pulse
  p.spare=.17;p.extend=.085+.143*guard
  p.lateral=-1;p.exhausted=dead?ramp(u,.343,.9):0
  p.flinch=q*(.492*choke+.439*pulse)
  p.breath=(.437+.483*inhale)*(1-p.exhausted)
  // Two targets along the same wrist arc. The knuckle that raps on
  // the glass further out gives way to the side of the curled index.
  const strike=pipe.x-pipe.r-.08959
  const x=.208+.04*signal+turn*(strike-.208-.19*(1-strikes))+.113*sink
  const y=2.081+.062*signal-.065*choke-.76*sink-.044*pulse-.115*turn+.091*listen
  const z=-.19+.1328*signal-.192*sink+turn*(pipe.z+.00344+.19)
  p.grasp=new Quaternion().setFromAxisAngle(yAxis,.74*turn-.46*sink).multiply(fist)
  if(sink)p.grasp.premultiply(new Quaternion().setFromEuler(new Euler(1.467*sink,0,-.339*sink)))
  p.target=new Vector3(cx+x,p.floor+y,front+z)
}

const eye=new Vector3(),target=new Vector3(),offset=new Vector3()
export function giadaLens(camera:PerspectiveCamera,actor:Player,u:number,dead:boolean){
  const release=dead?ramp(u,.22,.85):0
  const closer=dead?ramp(u,.773,1.18):0
  const listen=dead?0:span(u,.145,.49,1.064,1.296)
  const cut=dead?0:ramp(u,1.079,1.441)
  const deck=actor.frame.position.y
  actor.joints.head.bone.localToWorld(eye.set(0,.097,.083))
  target.copy(eye)
  if(dead&&actor.focusItem)target.lerp(actor.focusItem,.183+.604*release+.228*closer)
  if(!dead){
    target.lerp(offset.set(cx+.472,deck+1.975,front+pipe.z),.472*listen)
    target.lerp(offset.set(cx-.567,deck+2.172,front+.075),.574*cut)
  }
  camera.position.copy(offset.set(-.37+.262*release+.167*listen+.482*cut,
    .034+.337*release+.119*listen+.087*cut,1.99+.113*release-.621*closer+.087*listen-.246*cut)).add(target)
  camera.lookAt(target)
  camera.rotateZ(-.04+.117*release+.014*listen+.073*cut)
  camera.updateProjectionMatrix()
  const e=camera.projectionMatrix.elements
  const mag=1.647-.076*release+.28*closer+.033*listen+.088*cut
  e[0]*=mag;e[5]*=mag;e[8]=.026-.045*listen;e[9]=-.103-.043*listen+.055*cut+.021*release+.114*closer
}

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
const ring=(x:number,y:number,z:number,r:number,w:number,l:number)=>
  grey(new TorusGeometry(r,w,8,32).translate(x,y,z),l)
const skin=(geometry:BufferGeometry,metalness=.383,roughness=.38)=>new Mesh(
  geometry,new MeshStandardMaterial({metalness,roughness,transparent:true,vertexColors:true}))

// Independent shells pivot around the hinge. Both open foam cushions
// come to rest facing down the tunnel after the head sinks out of frame.
function ear(){
  const parts:BufferGeometry[]=[
    pin(0,0,-.017,.053,.025,.048,32),
    pin(0,0,-.032,.046,.006,.234,32),
    pin(0,0,-.036,.039,.004,.087,32),
    ring(0,0,-.031,.045,.002,.599),
    ring(0,0,-.004,.051,.003,.43),
    ring(0,0,.021,.039,.017,.021),
    ring(0,0,.028,.026,.004,.043),
    pin(0,0,.001,.031,.011,.078,32),
    box(0,.054,-.011,.019,.012,.015,.361)
  ]
  for(let i=-4;i<=4;i++){
    parts.push(box(0,i*.006,.007,.048*cos(.274*i),.003,.001,.021))
    parts.push(box(0,i*.0065,-.039,.042*cos(.211*i),.002,.002,.39))
  }
  return join(parts)
}
function bow(){
  const parts:BufferGeometry[]=[]
  for(const z of [-.012,.012]){
    const path=new CatmullRomCurve3(Array.from({length:15},(_,j)=>{
      const a=PI*j/14
      return new Vector3(.132*cos(a),.058+.121*sin(a),z)
    }))
    parts.push(grey(new TubeGeometry(path,34,.0035,6,false),.52))
  }
  for(const d of [-1,1]){
    parts.push(box(.132*d,.067,0,.013,.027,.039,.084))
    parts.push(pin(.132*d,.065,.022,.005,.006,.752,8))
  }
  const pad=new CatmullRomCurve3(Array.from({length:13},(_,j)=>{
    const a=PI*(j+3)/18
    return new Vector3(.132*cos(a),.058+.12*sin(a),0)
  }))
  parts.push(grey(new TubeGeometry(pad,24,.009,9,false).scale(1,1,2.52),.033))
  return join(parts)
}

const recX=-.557,recY=2.108,recZ=.049
function recorder(){
  const parts:BufferGeometry[]=[
    box(0,0,0,.317,.451,.088,.071),
    box(0,.121,.046,.277,.167,.006,.274),
    box(0,.126,.05,.255,.142,.004,.03),
    box(0,-.013,.051,.275,.073,.015,.037),
    box(0,-.077,.046,.241,.027,.005,.28),
    box(0,-.077,.05,.216,.013,.004,.021)
  ]
  for(const d of [-1,1]){
    parts.push(pin(d*.067,.13,.06,.05,.013,.034,24),
      ring(d*.067,.13,.064,.043,.003,.441),
      pin(d*.067,.13,.069,.023,.005,.44,12),
      pin(d*.067,.13,.072,.013,.003,.062,8),
      box(d*.156,0,.046,.008,.446,.013,.54))
    for(const sy of [-1,1])parts.push(pin(d*.139,sy*.209,.047,.006,.007,.633,6))
    for(let i=0;i<5;i++)parts.push(box(d*.062,-.143+i*.011,.045,.112,.006,.002,.025))
  }
  for(let i=0;i<5;i++)parts.push(box((i-2)*.049,-.191,.062,.044,.036,.036,i===4?.811:.277))
  return join(parts)
}
function housing(){
  const parts:BufferGeometry[]=[
    box(0,top/2,-depth-.092,1.926,top,.158,.024),
    box(0,top+.04,-depth/2,1.984,.08,depth+.154,.08),
    box(0,-.018,-depth/2,1.854,.036,depth,.113),
    box(0,.057,.046,half*2,.114,.092,.063),
    box(recX,recY,.003,.286,.311,.006,.13),
    box(-.749,top/2,.016,.058,top,.019,.19),
    box(recX,recY,.017,.37,.09,.028,.221)
  ]
  for(let i=0;i<10;i++){
    parts.push(box(0,.171+i*.313,-depth-.007,1.89,.017,.012,.211))
  }
  for(const d of [-1,1]){
    parts.push(box(d*(half+.031),top/2,-.067,.062,top,.146,.094))
    for(let k=0;k<8;k++)parts.push(pin(d*(half+.031),.103+.427*k,.021,.018,.03,.45,6))
  }
  // Pipe inboard of the gate. The collars leave the strike area bare.
  const tube=(y:number,r:number,h:number,l:number)=>
    grey(new CylinderGeometry(r,r,h,32).translate(pipe.x,y,pipe.z),l)
  parts.push(tube(top/2,pipe.r,top,.431))
  for(const y of [.233,1.586,2.486,3.019]){
    parts.push(tube(y,.081,.082,.101))
    for(const d of [-1,1])parts.push(tube(y+.044*d,.094,.006,.64))
    parts.push(pin(pipe.x,y,pipe.z+.088,.017,.018,.379,6),
      box(.786,y,pipe.z,.214,.045,.048,.118))
  }
  return join(parts)
}
function gate(){
  const parts:BufferGeometry[]=[
    box(0,.079,-.054,half*2,.114,.08,.137),
    box(0,.024,-.054,half*2,.019,.105,.48),
    box(0,.151,-.054,half*2,.018,.084,.431),
    box(0,.827,-.036,half*2,.033,.052,.269)
  ]
  for(const d of [-1,1])parts.push(box(.817*d,.996,-.057,.069,1.678,.073,.083))
  for(let i=0;i<17;i++)parts.push(pin(-.799+.1*i,.081,-.009,.013,.011,.43,6))
  return join(parts)
}
const hash=(n:number)=>{const a=sin(27.54*n)*1362.9;return a-Math.floor(a)}
function water(){
  const pane=new PlaneGeometry(half*2,top).translate(0,top/2,0)
  const surface=new PlaneGeometry(half*2,depth,48,18).rotateX(-PI/2).translate(0,0,-depth/2)
  const g=join([pane,surface,...[-1,1].map(d=>new PlaneGeometry(depth,top)
    .rotateY(d*PI/2).translate(half*d,top/2,-depth/2))])
  const m=new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,
    uniforms:{level:{value:0},clock:{value:0},wave:{value:0},gate:{value:0},opacity:{value:1}},
    vertexShader:`
      uniform float level,clock,wave;
      varying vec3 p;
      varying float front;
      void main(){
        front=normal.z;
        p=position;
        if(normal.y>.8){
          p.y=level+wave*(.021*sin(14.*p.x+4.*p.z+5.*clock)
                  +.015*cos(8.*p.x-11.*p.z-4.*clock));
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float level,clock,wave,gate,opacity;
      varying vec3 p;
      varying float front;
      float rnd(vec2 p){return fract(sin(dot(p,vec2(12.,102.13)))*137.66);}
      void main(){
        float x=p.x+p.z*.633;
        float a=14.*p.x+4.*p.z+5.*clock;
        float b=8.*p.x-11.*p.z-4.*clock;
        float d=level+wave*(.021*sin(a)+.015*cos(b))-p.y;
        float air=1.-smoothstep(.0,.017,d);
        float steel=1.-smoothstep(.001,.012,abs(d));
        float spec=pow(abs(.45*cos(a)+.49*sin(b)),6.);
        vec2 st=vec2(116.*x,(p.y-gate)*2.57);
        float drops=rnd(floor(st));
        float wet=step(.867,drops)*(1.-smoothstep(.04,.137,
          length((fract(st)-vec2(.5,.4+.4*drops))*vec2(.45,3.9))));
        float glass=step(.5,front)*step(gate,p.y);
        float opacityHere=glass*(.022+.43*wet)+steel*.21+(1.-air)*(.11+.13*smoothstep(0.,2.2,d));
        float c=.028+.033*rnd(floor(vec2(x,p.y)*118.))+glass*wet*.38+
          steel*(.093+spec*.79)+spec*.084;
        gl_FragColor=vec4(vec3(c),min(.68,opacityHere)*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  return new Mesh(g,m)
}

export class GiadaTape extends Group{
  private readonly machine=recorder()
  private readonly shell=skin(housing())
  private readonly slide=skin(gate())
  private readonly tank=water()
  private readonly halo=skin(bow())
  private readonly pads=[skin(ear(),.187),skin(ear(),.187)]
  private readonly cans=new Group()
  private readonly power=new InstancedMesh(new BoxGeometry(.016,.043,.002),
    new MeshBasicMaterial({transparent:true,color:0xefefef}),12)
  private readonly air=new InstancedMesh(new SphereGeometry(1,8,6),
    new MeshStandardMaterial({transparent:true,metalness:.71,roughness:.27,depthWrite:false}),60)
  private readonly reels=new InstancedMesh(new BoxGeometry(.011,.013,.003),
    new MeshBasicMaterial({transparent:true,color:0xd9d9d9}),6)
  private readonly transform=new Matrix4()
  private readonly source=new Vector3()
  private readonly a=new Vector3()
  private readonly q=new Quaternion()
  private loose?:BufferGeometry
  constructor(){
    super()
    this.name='Giada · paratia'
    this.visible=false
    this.cans.name='Giada · cuffie'
    this.slide.name='Giada · saracinesca'
    this.tank.name='Giada · condotta'
    this.power.name='Giada · livello batteria'
    this.air.name='Giada · espirazione'
    this.tank.renderOrder=3
    for(const a of [this.power,this.air,this.reels]){
      a.frustumCulled=false
      a.instanceMatrix.setUsage(DynamicDrawUsage)
    }
    for(let i=0;i<12;i++)
      this.power.setMatrixAt(i,this.transform.makeTranslation(recX-.11+.02*i,recY-.013,recZ+.063))
    this.pads.forEach((pad,i)=>{
      pad.name='Giada · padiglione '+i
      pad.position.x=(2*i-1)*.132
    })
    this.cans.add(this.halo,...this.pads)
    this.add(this.cans,this.shell,this.slide,this.power,this.reels,this.tank,this.air)
  }
  // The cut shared with Teo includes a pair stitched into the wardrobe.
  // Keep the original buffers and replace only those faces on this actor.
  private unpin(actor:Player){
    const suit=actor.outfit[0]
    if(!this.loose){
      const g=suit.geometry,head=suit.skeleton.bones.indexOf(actor.joints.head.bone)
      const ix=g.index!,{skinIndex,_cloth}=g.attributes,indices=[]
      for(let i=0;i<ix.count;i+=3){
        const k=ix.getX(i)
        if(skinIndex.getX(k)===head&&(_cloth.getX(k)===6||_cloth.getX(k)===16))continue
        indices.push(k,ix.getX(i+1),ix.getX(i+2))
      }
      this.loose=g.clone().setIndex(indices)
    }
    suit.geometry=this.loose
  }
  draw(s:WorldState,actor:Player,p:Pose,deck:number,item:Mesh,u:number,dead:boolean){
    this.visible=true
    this.position.set(cx,deck,front)
    this.unpin(actor)
    const {joints:{head},frame:f}=actor
    const k=s.reduced?.33:1
    const gateTravel=dead?0:shutter(u)
    const surface=dead?tapeLevel(u):2.594-1.228*ramp(u,.074,.548)
    this.slide.position.y=2.963*gateTravel
    this.shell.material.opacity=this.slide.material.opacity=this.halo.material.opacity=
      this.reels.material.opacity=this.power.material.opacity=p.opacity
    item.geometry=this.machine
    item.position.set(recX,recY,recZ).add(this.position)
    item.scale.setScalar(1)
    item.quaternion.identity()
    const discharge=dead?0:ramp(u,.035,1.255)
    this.power.count=12-Math.floor(discharge*12)
    this.power.visible=this.power.count>0
    // The flywheels coast briefly after the power supply cuts out.
    for(let i=0;i<6;i++){
      const d=i>2?1:-1
      const a=TAU*i/3+3.1*(p.t-(dead?0:max(0,u-1.284)))
      this.reels.setMatrixAt(i,this.transform.makeRotationZ(a).setPosition(
        recX+d*.067+.033*cos(a),recY+.13+.033*sin(a),recZ+.069))
    }
    this.reels.instanceMatrix.needsUpdate=true
    const glide=dead?drift(u):0
    const turn=dead?ramp(u,.548,.872):0
    const roll=dead?ramp(u,.501,.898):0
    const bob=k*.019*sin((u-.868)*8.48)*turn
    const room=dead?ramp(u,.193,.601):0
    const {cans}=this
    this.source.set(0,.096,-.016).applyQuaternion(head.q).add(head.p)
      .multiply(f.scale).add(f.position)
    actor.focusItem=this.source
    cans.position.copy(this.a.set(0,.416*room,0).applyQuaternion(head.q))
      .add(this.source).sub(this.position)
      .lerp(this.a.set(-.143+.087*turn,surface-.012+bob,-.567+.147*turn),glide)
    this.source.copy(cans.position).add(this.position)
    cans.scale.setScalar(f.scale.y)
    this.q.setFromEuler(new Euler(.15+.23*turn,-.192,.18-.344*turn+.073*bob))
    cans.quaternion.copy(head.q).slerp(this.q,roll)
    for(let i=0;i<2;i++){
      const pad=this.pads[i]
      pad.material.opacity=p.opacity
      pad.rotation.y=(1-2*i)*PI/2*(1-turn)
    }
    const m=this.tank.material.uniforms
    m.level.value=surface
    m.wave.value=k*(.28+.72*span(u,-.055,.128,.454,.949))
    m.clock.value=p.t
    m.gate.value=this.slide.position.y
    m.opacity.value=p.opacity
    this.air.count=0
    this.a.set(0,.059,.136).applyQuaternion(head.q).add(head.p)
      .multiply(f.scale).add(f.position).sub(this.position)
    for(let i=0;i<60;i++){
      const dt=u-.026-.146*hash(i+6)-(i<35?0:.32)
      if(dt<=0)continue
      const y=this.a.y+dt*(1.576+hash(i+992))
      const x=this.a.x+(.057+.126*dt)*sin(11*dt+TAU*hash(i+936))
      const z=this.a.z+.021+.061*hash(i+342)+.176*dt
      const r=(.006+.012*hash(i+178))*ramp(dt,0,.041)
      if(y+r>surface-.047||z+r>-.008||r<.001)continue
      this.air.setMatrixAt(this.air.count++,this.transform.makeScale(r,.836*r,r).setPosition(x,y,z))
    }
    this.air.visible=this.air.count>0
    this.air.material.opacity=p.opacity*.79*k
    if(this.air.visible)this.air.instanceMatrix.needsUpdate=true
  }
  dispose(){
    this.machine.dispose()
    this.loose?.dispose()
    for(const m of [this.shell,this.slide,this.halo,...this.pads,this.reels,this.power,this.air,this.tank]){
      m.geometry.dispose()
      m.material.dispose()
    }
    this.air.dispose()
    this.reels.dispose()
    this.power.dispose()
  }
}
