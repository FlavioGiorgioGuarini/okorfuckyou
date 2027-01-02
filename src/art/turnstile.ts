import {
  BoxGeometry, BufferAttribute, CylinderGeometry, Group, Mesh, ShaderMaterial,
  Vector3, type BufferGeometry
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ramp,span,type Player} from './castMotion'
import {reactionTiming} from '../reactions'
import type {WorldState} from '../world'

const {abs,sin,min,max,exp,PI}=Math
const post=.742
const socket=.523
const shoe=.157
const travel=.221

/** Local time is zero at the same cervical accent as the first drop. A damped
 * recoil takes up play in the driving piston without crossing the skin. */
export function travelAt(u:number,dead:boolean,reduced:boolean){
  if(!dead)return .117+.113*ramp(u,-.04,.64)+.013*span(u,.28,.59,.63,.94)*(reduced?0:1)
  const preload=ramp(u,-.61,-.29)
  const slam=ramp(u,reduced?-.42:-.136,0)
  const ring=reduced||u<0?0:.012*abs(sin(u*42))*exp(-19*u)
  return (.117-.043*preload)*(1-slam)+ring+travel*ramp(u,.387,.673)
}

// The bed, saddle, bare piston and sleeve are four rigid parts. Their local
// origin lies on the horizontal line of thrust, +X towards the guide.
function assemble(build:(box:(x:number,y:number,z:number,w:number,h:number,l:number,c:number)=>void,
  pin:(x:number,y:number,z:number,r:number,len:number,c:number,axis?:'x'|'y'|'z',n?:number)=>void)=>void){
  const pieces:BufferGeometry[]=[]
  function append(g:BufferGeometry,c:number){
    g.setAttribute('tone',new BufferAttribute(new Float32Array(g.attributes.position.count).fill(c),1))
    pieces.push(g)
  }
  build((x,y,z,w,h,l,c)=>append(new BoxGeometry(w,h,l).translate(x,y,z),c),
    (x,y,z,r,len,c,axis='x',n=20)=>{
      const g=new CylinderGeometry(r,r,len,n)
      if(axis==='x')g.rotateZ(PI/2)
      if(axis==='z')g.rotateX(PI/2)
      append(g.translate(x,y,z),c)
    })
  const geometry=mergeGeometries(pieces)
  for(const g of pieces)g.dispose()
  return geometry
}

function forgedSteel(){
  return new ShaderMaterial({
    uniforms:{stain:{value:0},visibleFraction:{value:1}},
    vertexShader:`
      attribute float tone;
      varying float alloy;
      varying vec3 grain,norm,point;
      void main(){
        alloy=tone;
        grain=position;
        norm=normalMatrix*normal;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        point=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying float alloy;
      varying vec3 grain,norm,point;
      uniform float stain,visibleFraction;
      float dust(vec3 p){
        vec3 a=fract(p*vec3(.1031,.103,.0973));
        a+=dot(a,a.yxz+33.33);
        return fract((a.x+a.y)*a.z);
      }
      void main(){
        if(visibleFraction<1.&&dust(vec3(floor(gl_FragCoord.xy),1.))>visibleFraction)discard;
        vec3 n=normalize(norm),v=normalize(point);
        float fine=dust(floor(grain*573.));
        float score=dust(floor(grain*vec3(453.,12.,31.)));
        float wear=.66+.24*fine+.23*score;
        float soft=max(0.,dot(n,normalize(vec3(-.2,.65,.79))));
        float white=pow(max(0.,dot(n,normalize(v+vec3(.23,.94,.13)))),41.);
        float rim=1.-abs(dot(v,n));
        float strip=pow(max(0.,dot(n,normalize(vec3(-.38,.13,.92)))),22.);
        float steel=alloy*wear*(.12+.32*soft+.39*strip)+.083*rim*rim+.74*white;
        float blood=step(1.,alloy)*(1.-smoothstep(.007,.017,grain.x-stain*(.045+.049*score)))*stain;
        vec3 iron=vec3(steel*mix(1.,.51,step(1.,alloy)));
        gl_FragColor=vec4(mix(iron,vec3(.16+.48*iron.r,.014,.009)+white*.13,blood),1.);
      }`
  })
}

function frame(){
  return assemble((box,pin)=>{
    for(const d of [-1,1]){
      const x=d*post
      box(x,.034,-.22,.274,.068,.356,.16)
      box(x,.115,-.22,.174,.094,.223,.32)
      box(x,1.58,-.275,.115,2.836,.121,.113)
      box(x,1.578,-.204,.056,2.83,.022,.49)
      for(const j of [-1,1]){
        pin(x+.094*j,.084,-.217,.026,.032,.29,'y',6)
        pin(x+.052*j,2.038,-.185,.014,1.87,.6,'y')
      }
      for(let i=0;i<24;i++)box(x,1.437+.061*i,-.192,.042,.013,.006,i%5?.22:.62)
      box(x,3.019,-.245,.194,.079,.186,.265)
      box(x,3.077,-.245,.166,.037,.103,.096)
    }
  })
}

function sleeve(){
  return assemble((box,pin)=>{
    box(post,0,-.009,.121,.144,.198,.12)
    box(post,0,.108,.13,.147,.036,.34)
    for(const s of [-1,1]){
      pin(post+.035*s,.039,.136,.013,.02,.71,'z',6)
      pin(post+.035*s,-.039,.136,.013,.02,.5,'z',6)
    }
    pin(.602,0,0,.052,.158,.272)
    pin(.516,0,0,.056,.014,.543)
    pin(.506,0,0,.045,.006,.071)
    for(let i=0;i<4;i++)pin(.649-i*.024,0,0,.055,.006,.131)
    pin(.827,0,0,.038,.049,.153)
    pin(.856,0,0,.027,.009,.482,'x',8)
  })
}

function pad(){
  return assemble((box,pin)=>{
    // Rounded contact edge, protected cross pin and retaining washers.
    box(.019,0,0,.038,.029,.08,1.05)
    box(.048,0,0,.02,.04,.102,1.22)
    pin(.067,0,0,.026,.085,1.01,'z')
    for(const d of [-1,1]){
      pin(.067,0,.045*d,.019,.005,.18,'z')
      pin(.067,0,.054*d,.012,.013,.73,'z',6)
    }
    pin(.114,0,0,.024,.086,.249)
    pin(.098,0,0,.029,.014,.59)
    pin(.141,0,0,.031,.013,.41)
  })
}

function saddle(){
  return assemble((box,pin)=>{
    for(const d of [-1,1]){
      const x=post*d
      box(x,0,-.145,.162,.225,.052,.231)
      box(x,0,-.114,.149,.153,.01,.58)
      for(const sign of [-1,1])pin(x,.096*sign,-.111,.012,.016,.642,'z',6)
    }
  })
}
function runners(){
  return assemble((_,pin)=>{
    for(const d of [-1,1])for(const offset of [-1,1])
      pin(post*d+offset*.034,0,0,.017,1,.54,'z')
  })
}

class Slide extends Group {
  readonly head:Mesh
  readonly drive:Mesh
  constructor(readonly side:number,barrel:BufferGeometry,cap:BufferGeometry,rod:BufferGeometry,m:ShaderMaterial){
    super()
    this.head=new Mesh(cap,m)
    this.drive=new Mesh(rod,m)
    this.scale.x=side
    this.add(new Mesh(barrel,m),this.head,this.drive)
  }
  setTravel(x:number,y:number,z:number){
    this.position.set(0,y,z)
    const start=this.side*x
    this.head.position.x=start
    const front=start+shoe
    this.drive.scale.x=socket-.02-front
    this.drive.position.x=(front+socket-.02)*.5
  }
}

/** Only the collar ring has mixed head/cervical skin weights. Bind the two
 * shoes to its actual extremes after posing, not to an approximate head
 * centre. No frame-rate-dependent spring state survives a seek or replay. */
export class Turnstile extends Group {
  readonly left:Slide
  readonly right:Slide
  private readonly metal=forgedSteel()
  private readonly v=new Vector3()
  private readonly saddle=new Mesh(saddle(),this.metal)
  private readonly runners=new Mesh(runners(),this.metal)
  private geometry?:BufferGeometry
  private readonly ring:number[]=[]
  constructor(){
    super()
    const rail=sleeve(),tip=pad(),rod=assemble((_,pin)=>pin(0,0,0,.019,1,.65))
    this.left=new Slide(-1,rail,tip,rod,this.metal)
    this.right=new Slide(1,rail,tip,rod,this.metal)
    this.name='Tornelli · ganasce di Lea'
    this.add(new Mesh(frame(),this.metal),this.saddle,this.runners,this.left,this.right)
    this.visible=false
  }

  draw(actor:Player,s:WorldState,deck:number,opacity:number){
    const result=s.phase==='result'
    const dead=result&&s.torn.includes(s.stage)
    const u=result?(s.shotAge??3.5*s.progress)-reactionTiming(s.stage,dead):-1
    this.visible=true
    const {body,frame}=actor
    this.position.set(frame.position.x,deck,frame.position.z)
    this.quaternion.copy(frame.quaternion)
    if(this.geometry!==body.geometry){
      this.geometry=body.geometry
      this.ring.length=0
      const p=body.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        if(abs(p.getY(i)-1.524)<.007&&abs(p.getX(i))<.06&&abs(p.getZ(i))<.06)this.ring.push(i)
      }
    }
    frame.updateMatrixWorld(true)
    let lo=Infinity,hi=-Infinity,y=0,z=0
    for(const i of this.ring){
      const p=body.getVertexPosition(i,this.v).multiply(frame.scale)
      if(p.x<lo){lo=p.x;y=p.y;z=p.z}
      if(p.x>hi)hi=p.x
    }
    if(!Number.isFinite(lo+hi)){this.visible=false;return}
    // The plate spans a little below the sampled ring. Allow for the
    // widening toward the collar over its 14.5 mm lower half, including
    // Lea’s slight rightward tilt. Check the faces as well as their vertices.
    const gap=travelAt(u,dead,s.reduced)
    const back=dead?ramp(u,.41,.69):!result?0:ramp(u,.03,.69)
    const settle=dead?.163:.084
    const release=max(.014,.104+(z-.104)*(1-back))
    const h=y+(2.57-y-settle*Number(dead))*back
    this.saddle.position.y=h
    this.runners.position.set(0,h,(-.109+release-.108)*.5)
    this.runners.scale.z=.001+release
    this.left.setTravel(max(-.33,lo-.0036-gap),h,release)
    this.right.setTravel(min(.33,hi+.0045+gap),h,release)
    this.metal.uniforms.visibleFraction.value=opacity
    this.metal.uniforms.stain.value=dead&&!s.reduced?ramp(u,0,.185):0
  }
}
