import {
 BufferAttribute,BufferGeometry,DoubleSide,DynamicDrawUsage,Mesh,MeshStandardMaterial,ShaderMaterial
} from 'three'
import {cross,lerp,mix,plus,smooth,sub,unit,type P} from './ink'
import {reachAlma} from './kinematics'
import {performance as acting,type Frame} from './almaPose'

// The glass camera uses a unit-height near field at z=0. Orthographic glove
// coordinates are mapped to that field on the actual plane of the grip.
const gripDepth=3.09
export function cuffLoad(t:number){
  return smooth((t-8.35)/1.15)*(1-smooth((t-11.2)/1.7))
}
type SleeveTargets=readonly P[]
const scale=3.92,{sin,cos,sqrt,PI,min,max,abs,exp}=Math
const TAU=2*PI,sq=(x:number)=>x*x,bell=(x:number)=>exp(-x*x)
const roots=[-.0216,-.0067,.0086,.0223],radii=[.00776,.00818,.00741,.00655]
const length=[.055,.061,.057,.044],spread=[-.014,-.002,.013,.024]
const knuckle=[.025,.027,.025,.02]
const ease=(a:number,b:number,q:number)=>smooth((q-a)/(b-a))

// Articulation is in hand coordinates. Palm heels contact first on the left,
// then the right. The distal pads rotate into contact over the following 90ms.
export function palm(c:Frame,d:number,glove:P=[d*.19,.027,.004]){
  const t=c.t-.029*d
  const down=ease(.31,3.54,t)
  const freed=ease(2.42,3.88,t-.16*d)
  const curl=ease(1.39,4.55,t+.11*d)
  const end=1-c.glassZ+.31
  const x=mix(d*min(.441,c.aspect*.5-.164)+.014*d*down,c.faceX+d*.107*end,c.settle)
  const recoil=1-ease(c.calm?-.92:-.118,d<0?(c.calm?-.046:-.018):0,c.t)
  const lift=(c.recoil-recoil)*(c.calm?1.39:1.55)
  const y=mix(d*.018-.01-.212*down-.192*freed,-.11*end,c.settle)+lift
  const z=c.glassZ-.044-.225*freed-1.086*recoil-(d>0?.004*(1-ease(0,.035,c.t)):0)
  const angle=.066-.03*d+.166*curl-2.27*c.settle
  const k=scale*(1-.36*c.settle)
  const load=cuffLoad(c.t)
  const contact=ease(.835,.998,load)
  const squeeze=ease(.947,1,load)
  const target=lerp([d*.19,.027,.004],glove,ease(.9,1,load))
  // At maximum reach, the four distal pads wrap over the outside edge
  // of the linen cuff. The thumb opposes them underneath. All five follow
  // the displayed glove, not the next sample from the camera.
  function grip(u:number,v:number,h:number,thumb:boolean):P{
    const rolled=(v+.004)*17.3
    const a=thumb?-Math.max(.09,.34+(v+.012)*19):rolled
    const radius=.068-h+.012*(1-contact)-.002*squeeze
    const bend=thumb?.051:Math.cos(a)*radius
    const x=target[0]+d*(thumb?bend-.031*ease(-.009,.043,v):bend)
    const span=thumb?.029+1.25*(u+.016+.033*(v+.015)/.047):1.55*u
    const y=target[1]-.019+span-.007*contact
    const z=target[2]+(.066-h)*sin(a)-.11*(1-contact)
    const travel=gripDepth*(1-z)
    return [x*travel,y*travel,1-travel]
  }
  const point=(u:number,v:number,h:number,thumb=false):P=>{
    const free:P=[
    x+d*k*(u*cos(angle)+v*sin(angle)),y+k*(v*cos(angle)-u*sin(angle)),z+h*k
    ]
    if(load===0)return free
    const lock=grip(u,v,h,thumb)
    return lerp(free,lock,load)
  }
  function finger(i:number,u:number){
    const shift=.009*((i+2)%3)+.014*d
    const press=ease(.015+shift,.091+shift,c.t)
    const bend=(1-press)*.23+curl*(.37+.1*i)*(1-load*.91)
    const thumb=i<0
    const fan=thumb?-.043:spread[i]
    const long=thumb?.048:length[i]
    const a=thumb?-.719:Math.atan2(fan*(1-.84*curl),long)
    const tip=ease(.72,.94,u)
    const flex=bend*(.23*u+1.78*max(0,u-.4)+.94*max(0,u-.71))
    const localX=thumb?-.016-.033*u+.008*curl*u:roots[i]+fan*u*(1-.84*curl)+.0015*sin(u*PI)*d
    const localY=thumb?-.015+.047*u-.006*sin(u*PI):
      knuckle[i]+long*u*(1-.16*flex)
    const localZ=(thumb?-.0021:.002)+.0017*press+.0026*tip-.0016*sin(PI*u)-long*flex*.67-.0039*ease(.08,-.14,u)
    return {localX,localY,localZ,a,press,p:point(localX,localY,localZ)}
  }
  return {point,finger,curl,k,x,y,z,load,target}
}

type Vertex={p:P,value:number}
const capacity=24576
// One indexed surface per moving actor. Each strip shares its own ring of
// vertices around the seam. Central differences keep normals smooth down the
// length of the fingers and across the sleeve's spiral folds.
export class AlmaBody extends Mesh<BufferGeometry,MeshStandardMaterial>{
  private xyz=new Float32Array(capacity*3)
  private normals=new Float32Array(capacity*3)
  private colors=new Float32Array(capacity*3)
  private index=new Uint16Array(capacity*6)
  private n=0
  private written=0
  constructor(){
    super(new BufferGeometry(),new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.65}))
    this.grip.visible=false
    this.grip.frustumCulled=false
    this.name='AlmaBody'
    this.frustumCulled=false
    const make=()=>new BufferAttribute(new Float32Array(capacity*18),3).setUsage(DynamicDrawUsage)
    this.geometry.setAttribute('position',make())
    this.geometry.setAttribute('normal',make())
    this.geometry.setAttribute('color',make())
  }
  private ring(cols:number,rows:number,fn:(a:number,v:number)=>Vertex){
    const offset=this.n
    for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
      const {p,value}=fn(j*TAU/cols,i/rows)
      const k=this.n++
      this.xyz.set(p,3*k)
      this.colors.fill(value,3*k,3*k+3)
      if(!i)continue
      const d=j+1===cols?k+1-cols:k+1,b=d-cols,a=k-cols
      const ii=this.index
      ii[this.written++]=a;ii[this.written++]=b;ii[this.written++]=k
      ii[this.written++]=b;ii[this.written++]=d;ii[this.written++]=k
    }
    const p=this.xyz
    for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
      const k=offset+i*cols+j,m=k*3
      const left=m+(j===0?cols-1:-1)*3,right=m+(j===cols-1?1-cols:1)*3
      const bottom=m-(i?cols*3:0),top=m+(i===rows?0:cols*3)
      const a=p[right]-p[left],b=p[right+1]-p[left+1],c=p[right+2]-p[left+2]
      const x=p[top]-p[bottom],y=p[top+1]-p[bottom+1],z=p[top+2]-p[bottom+2]
      const nx=b*z-c*y,ny=c*x-a*z,nz=a*y-b*x,len=Math.hypot(nx,ny,nz)||1
      this.normals[m]=nx/len;this.normals[m+1]=ny/len;this.normals[m+2]=nz/len
    }
  }
  private sleeve(a:P,b:P,w1:number,w2:number,side:number,finish?:(a:number)=>P){
    const axis=unit(sub(b,a)),u=unit(cross([0,0,1],axis)),v=cross(axis,u)
    this.ring(finish?46:22,21,(s,t)=>{
      const middle=lerp(a,b,t),fold=sin(t*19.7+3.41*sin(s)+.8*side)
      const pressure=bell((t-(finish?.23:.77))/.22)
      const cuff=finish&&t>.68
      const radius=mix(w1,w2,t)*(1+.046*fold+.059*pressure*sin(t*34+1.74*sin(s*3))+.05*sin(s*5+t*2))
      const q=plus(plus(middle,u,radius*cos(s)),v,radius*sin(s))
      const wet=.5+.5*sin(7*s+2.7*t+2.1*sin(s*3-t*4))
      const value=cuff?t>.91?.187:t>.81?.205:.062:(.23+.065*fold-.049*pressure-.079*wet)
      if(!finish)return {p:q,value}
      // Match the exact ring of the heel instead of crossing two tubes.
      const theta=(s-.5*PI)*side
      const rim=finish(theta)
      const at=ease(.63,1,t)
      return {p:lerp(q,rim,at),value:t>.96?.242:t>.89?.18:value}
    })
  }
  private hand(c:Frame,d:number,shoulder:P,glove?:P){
    const h=palm(c,d,glove)
    const wrist=h.point(0,-.038,-.012)
    const target=reachAlma(d,c.body,h.load,h.target)
    const z=wrist[2]-.42-.14*c.settle-.31*h.load
    const elbow=lerp([wrist[0]+d*.171,wrist[1]-.339,z],
      [target.hinge[0]*(1-z),target.hinge[1]*(1-z),z],c.settle)
    this.sleeve(shoulder,elbow,.157,.121,d)
    this.sleeve(elbow,h.point(0,-.046,-.013),.112,.065,d,a=>{
      const u=sin(a)
      return h.point(.017*u,-.046-.0026*u-.0011*sq(u),-.013+.0115*cos(a))
    })
    const press=ease(-.012,.079,c.t-.015*d)
    const touch=(p:P,value:number):Vertex=>{
      if(c.t>=8.35)return {p,value:value*(1-.05*h.load)}
      const load=ease(c.glassZ-.005,c.glassZ+.005,p[2])
      p[2]=min(p[2],c.glassZ-.00023)
      return {p,value:value*(1-.19*load)+.32*load}
    }
    this.ring(46,45,(a,v)=>{
      const u=sin(a),f=cos(a),y=-.046+.077*v
      const w=.017+.0136*ease(.08,.56,v)-.002*ease(.89,1,v)
      const x=w*u
      const mount=.0054*bell((u+.52)/.38)*bell((y+.015)/.018)+.0038*bell((u-.59)/.35)*bell((y+.007)/.026)
      const crease=.81*bell((y-.011-.0028*u-.003*u*u)/.0011)
        +.73*bell((y-.002+.009*u+.004*u*u)/.00136)
        +.89*bell((x+.006+.6*sq(v-.51)*.1)/.00155)*bell((v-.52)/.24)
      const level=-.013+.011*ease(0,.28,v)-.001*ease(.85,1,v)
      const r=(.0113+mount+.0012*press-.0024*bell((v-.59)/.162)-.0007*crease)*(1-.9*ease(.88,1,v))
      const thenar=.0032*bell((u+.71)/.32)*bell((v-.43)/.227)
      const z=level+f*(r+thenar)
      const p=h.point(x,y-.0026*u-.0011*sq(u)-.0017*ease(.79,1,v),z)
      return touch(p,(.248+.041*v-.113*crease+.022*mount/.0054+.012*sin(15*u+22*v)*sin(29*v-7*u))*(1-.26*ease(.91,1,v)))
    })
    for(let i=-1;i<4;i++){
      const thumb=i===-1
      this.ring(18,36,(a,phase)=>{
        const v=1.19*phase-.19
        const local=h.finger(i,v)
        const crease=bell((v-.363)/.026)+bell((v-.67)/.028)+.53*bell((v-.127)/.03)
        const taper=sqrt(max(.0003,1-sq(max(0,(v-.852)/.148,(-v-.028)/.162))))
        const pad=bell((v-.871)/.123)
        const r=(thumb?.00965+.0028*bell((v-.077)/.28):radii[i])*taper*(1-.18*v+.053*cos(v*5.7*PI)-.055*crease+.054*pad)
        const w=r*sin(a)*(1+.09*local.press*pad)
        const x=local.localX+w*cos(local.a),y=local.localY-w*sin(local.a)
        const z=local.localZ+r*cos(a)*(1+.13*pad)-(thumb?.0049*bell(v/.29):0)
        const nail=ease(.73,.82,v)*(1-ease(.93,.975,v))*ease(-.68,-.87,cos(a))
        return touch(h.point(x,y,z,thumb),.262+.024*cos(v*12)-.154*crease+.074*nail-.081*bell(v/.134)+.017*sin(a*7+v*22))
      })
    }
  }
  // Only the portions that pass the near surface of the glove need the
  // second depth comparison. Both passes read exactly the same vertices.
  readonly grip=new Mesh(this.geometry,new ShaderMaterial({
    side:DoubleSide,vertexColors:true,
    vertexShader:`
      varying vec3 norm;
      varying float front,tone;
      void main(){
        front=1.-(1.-position.z)/${gripDepth.toFixed(5)};
        norm=normal;
        tone=color.r;
        vec3 p=vec3(position.xy/(1.-position.z),front);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 norm;
      varying float front,tone;
      void main(){
        if(front<-.042)discard;
        vec3 n=normalize(norm)*(gl_FrontFacing?1.:-1.);
        float key=max(0.,dot(n,normalize(vec3(-.97,.49,.5))));
        float rim=max(0.,dot(n,normalize(vec3(.7,.41,-.54))));
        float luma=tone*(.097+.94*key+.56*rim)+.026;
        gl_FragColor=vec4(vec3(luma),1.);
        #include <colorspace_fragment>
      }`
  }))
  draw(c:Frame,cuffs?:SleeveTargets){
    this.visible=c.approach>0&&c.t<13
    if(!this.visible)return
    this.written=this.n=0
    const a=acting(c)
    const origin:P=[c.faceX,c.faceY-.017*a.recoil,c.glassZ-.72-.046*a.recoil-.32*c.recoil]
    const p=(u:number,v:number,z:number):P=>plus(origin,[u,v,z],scale)
    const heave=c.breath*.004+.002*sin(c.t*2)
    this.ring(44,23,(angle,u)=>{
      const y=mix(-.205,-.038,u)+heave
      const w=.035+.016*ease(.59,1,u)+.028*ease(.5,0,u)
      const tendon=bell((abs(sin(angle))-.6+.39*(1-u))/.162)
      return {p:p(w*sin(angle),y,.021*u+cos(angle)*(.044+.003*tendon)),value:.128+.041*tendon-.071*u-.035*bell((u-.35)/.09)}
    })
    this.ring(128,58,(s,v)=>{
      const y=mix(-.775,-.11,v)+heave-.026*ease(.819,1,v)*cos(s)
      const w=.141-.018*bell((v-.55)/.18)+.021*bell((v-.92)/.093)-.101*ease(.933,1,v)
      const x=w*sin(s),front=cos(s)
      const collar=abs(x)+.59*(y+.202)
      const pleat=(1-.79*ease(.899,1,v))*.003*(sin(11*s+6*v)+.27*sin(s*19+5*v)+.7*sin(s*7-4*v))
      const strain=abs(x)*13+(y+.23)*26+.15*sin(s*6+.43)
      const ridge=sin(7.4*strain)*bell((y+.22)/.126)*.00235*ease(.026,.11,abs(x))
      const lapel=front>0?.004*bell(collar/.017):0
      const seam=front>0?bell((x-.006)/.008):0
      const z=front*(.066+.023*bell((v-.757)/.144)+pleat-.018*ease(.94,1,v))+.004*seam+lapel+ridge
      let value=.244+.024*sin(s*24+8*v)-.092*seam
      if(front>0&&y>-.242&&abs(x)<.068)value=.173+.061*ease(.003,.018,abs(collar))
      // A changing waterline and capillary streaks in the fibres.
      const dirt=sin(s*16+v*5)*sin(s*37+v*27)
      const tide=.51+.064*sin(7*s)+.034*sin(19*s+11*v)+.023*dirt
      const stain=1-.69*ease(tide+.13,tide-.018,v)-.22*bell((v-tide)/.028)
      const throat=front>0?.44*bell((y+.143)/.067)*bell(x/.062):0
      const drip=bell((x+.087+.003*sin(y*86))/.016)*bell((y+.247)/.115)
      value*=max(.15,.83-.19*dirt-throat-.36*drip)*stain
      return {p:p(x,y,z),value}
    })
    // A bound linen neckline follows the collarbones underneath the throat.
    this.ring(12,82,(a,v)=>{
      const s=TAU*v
      const x=(.052+.0047*cos(a))*sin(s)
      const y=-.112-.026*cos(s)+heave+.0051*sin(a)
      const z=(.054+.0051*cos(a))*cos(s)+.006
      return {p:p(x,y,z),value:.129-.061*cos(a*3)}
    })
    for(let i=0;i<6;i++){
      const y=-.179-i*.065+heave
      const v=(y-heave+.775)/.665
      this.ring(14,7,(a,u)=>{
        const r=.0049*sin(PI*u)
        return {p:p(.006+r*cos(a),y+r*sin(a),.073+.024*bell((v-.757)/.144)+.002*cos(PI*u)),value:.061}
      })
    }
    for(const d of [-1,1])this.hand(c,d,p(.115*d,-.165+heave,.006),cuffs?.[d<0?0:1])
    this.grip.visible=cuffLoad(c.t)>.82
    if(this.n>capacity)throw Error('Geometria di Alma oltre il limite')
    const g=this.geometry
    g.setDrawRange(0,this.written)
    // The contact inspector consumes the exact submitted triangle list.
    for(const [name,source] of [['position',this.xyz],['normal',this.normals],['color',this.colors]] as const){
      const attr=g.attributes[name] as BufferAttribute
      const dest=attr.array
      for(let j=0;j<this.written;j++){
        const k=this.index[j]*3
        dest[j*3]=source[k];dest[j*3+1]=source[k+1];dest[j*3+2]=source[k+2]
      }
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,3*this.written)
      attr.needsUpdate=true
    }
  }
}
