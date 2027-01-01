import {DoubleSide,Group,Mesh,PlaneGeometry,ShaderMaterial,Vector4,type Texture} from 'three'
import {Ink,clamp,mix,lerp,plus,rng,smooth,type P} from './ink'
import type {WorldState} from '../world'
import {joint,reachAlma} from './kinematics'

const {abs,sin,cos,sqrt,exp,PI,max,min}=Math
const falloff=(x:number)=>exp(-x*x)
const scale=3.92
const height=.187
const dist=scale-1-.311
const pulse=(t:number,a:number,w:number)=>falloff((t-a)/w)
const fingerBase=[-.021,-.006,.009,.023]
const fingerLength=[.056,.063,.058,.044]
const fan=[-.015,-.004,.012,.025]
const root=(i:number)=>.024-(i===3?.008:i===2?.003:.0)
const radius=[.0079,.0085,.0076,.0065]
const tones=[.74,.81,.76,.67]

// Coordinates in the camera layer. The glass travels with the camera dolly,
// the hands are articulated in metric space behind it. Their prints are
// independent of the joints once the first contact takes place.
export function rescueLane(t:number,edge:number){
  const front=smooth((t-6.64)/1.31)
  const exit=smooth((t-11.52)/1.48)
  return mix(min(.43,edge-.159)*(1-front),edge+.27,exit)
}

export function glassPose(t:number,aspect:number,calm:boolean){
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const approach=ramp(calm?-.92:-.118,0)
  const unlock=ramp(6.7,8.35)
  const recoil=1-approach
  const recognition=ramp(.72,3.54)
  const retreat=ramp(1.05,6.42)
  const settle=ramp(4.5,6.5)
  const load=t<0?0:calm?0:sin(t*69)*exp(-17*t)
  const body=rescueLane(t,.5*aspect)*settle
  const glassZ=-dist*retreat
  const half=.5*aspect*3.95
  const glassX=-(half+(aspect*.5+.11)*(1-glassZ))*unlock
  const faceX=body*(1-glassZ+.31)-.043*(1-settle)*sin(t*2.39)
  const close=1-.63*ramp(.54,1.24)-.37*ramp(1.17,2.88)
  const breath=.94*pulse(t,.24,.135)+.73*pulse(t,.72,.139)+.54*pulse(t,1.37,.22)
  const cry=clamp(close-.17*pulse(t,.424,.115)+.11*breath)
  const faceY=height*(1-glassZ+.31)+.032*(1-settle)-.167*(1-retreat)+.021*breath-.061*ramp(8.35,9.5)*(1-ramp(11.25,12.41))
  return {t,calm,aspect,body,settle,recognition,cry,breath,half,approach,
    glassX,glassZ,load,faceX,faceY,retreat,recoil}
}
type Frame=ReturnType<typeof glassPose>
function arm(c:Frame,d:number) {
  const sink=smooth((c.t-.28-.127*d)/3.18)
  const freed=smooth((c.t-2.53-.194*d)/1.28)
  const bend=smooth((c.t-1.42+.21*d)/2.95)
  const end=1-c.glassZ+.31
  const select=min(.389,c.aspect*.5-.158)
  const x=mix(d*select+.019*d*sink,c.faceX+d*.107*end,c.settle)
  const y=mix(d*.018-.011-.221*sink-.192*freed,-.11*end,c.settle)
  const z=c.glassZ-.044-.225*freed-.766*c.recoil
  const tilt=.107+.174*bend-2.38*c.settle
  return {x,y,z,freed,bend,tilt,point:(u:number,v:number,h:number):P=>[
    x+d*scale*(u*cos(tilt)+v*sin(tilt))*(1-.41*c.settle),y+scale*(v*cos(tilt)-u*sin(tilt))*(1-.41*c.settle),z+h*scale
  ]}
}
function pad(h:ReturnType<typeof arm>,i:number,u:number):P {
  const knot=sin(PI*u)
  return h.point(fingerBase[i]+fan[i]*u*(1-.91*h.bend),
    root(i)+fingerLength[i]*u*(1-.19*h.bend),.0042-.002*knot-.024*h.bend*u*u)
}

const solid=()=>new ShaderMaterial({
  side:DoubleSide,
  vertexShader:`
    attribute vec2 paint;
    varying float tone;
    varying vec3 eye;
    void main(){
      tone=paint.x;
      eye=(modelViewMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*vec4(eye,1.);
    }`,
  fragmentShader:`
    varying vec3 eye;
    varying float tone;
    void main(){
      vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
      vec3 l=normalize(vec3(-.43,.68,.77));
      vec3 v=normalize(-eye);
      float rim=pow(1.-clamp(dot(n,v),0.,1.),2.);
      float wet=pow(max(0.,dot(n,normalize(l+v))),25.);
      float value=tone>1. ? tone-1. : tone*(.56+.51*dot(n,l)+.15*rim+.16*wet);
      gl_FragColor=vec4(vec3(pow(clamp(value,0.,1.),2.2)),1.);
    }`
})

class Sister extends Ink{
  constructor(){super(solid(),57900)}
  private head(c:Frame,nurse=false){
    const {t,cry,recognition:k,breath}=c
    const random=rng(nurse?84132:269439)
    const look=(1-k)
    const yaw=nurse?.36-.157*pulse(t,7.63,.66):.095*look-.224*c.settle*(1-smooth((t-7.5)/1.28))+.21*smooth((t-10.54)/1.83)
    const tilt=nurse?-.08-.143*pulse(t,7.91,.598):.094*look-.091*pulse(t,1.19,.47)+.014*k+.016*pulse(t,9.67,.43)
    const nod=nurse?.097+.179*pulse(t,8.094,.612):.083*look+.115*pulse(t,1.51,.419)+.098*pulse(t,8.941,.224)
    const p=(u:number,v:number,w:number):P=>{
      const a=u*cos(yaw)+(w-.051)*sin(yaw)
      const b=v*cos(nod)-(w-.061)*sin(nod)
      const z=w*cos(yaw)-u*sin(yaw)+v*sin(nod)
      return [c.faceX+scale*(1+.11*look)*(a*cos(tilt)-b*sin(tilt)),
        c.faceY+scale*(1+.082*look)*(b*cos(tilt)+a*sin(tilt)),
        c.glassZ+scale*(z-(nurse?.211:.147))+.083*(1-c.settle)+.018*breath]
    }
    const half=(v:number)=>(nurse?.073:.067)*sqrt(max(.015,1-((v-.011)/.103)**2))*(1-.13*smooth((-v-.008)/.056))
    const smoothSkin=(u:number,v:number)=>{
      const x=abs(u),q=x/half(v)
      const bridge=.015*falloff(x/.009)*falloff((v+.012)/.027)
      const alar=.012*falloff(x/.014)*falloff((v+.024)/.007)
      const eye=.016*falloff((x-.027)/.019)*falloff((v-.008)/.012)
      const cheek=.011*falloff((x-.041)/.016)*falloff((v+.014)/.016)
      const chin=.009*falloff(x/.023)*falloff((v+.068)/.015)
      return .031+.043*sqrt(max(0,1-q*q))-.022*((v+.002)/.094)**2+bridge+alar-eye+cheek+chin
    }
    const skin=(u:number,v:number,dz=0)=>p(u,v,smoothSkin(u,v)+dz)
    const mouth=(u:number,upper:boolean)=>{
      const a=abs(u)
      const lift=sqrt(max(0,1-a*a))*(upper?.007:.030)
      const lip=upper?.002*falloff((a-.34)/.29):-.002*(1-a)
      return -.047+.0023*cry-.004*a*a*(1-k)+(upper?1:-1)*lift*cry+lip
    }
    const mouthWidth=.025-.005*cry
    const at=(u:number,up:boolean,v:number)=>{
      const alt=mouth(u,up)
      const y=mix(alt,up?.082:-.087,v)+(up?0:-.014*cry*v)
      const x=u*mix(mouthWidth,half(y)*.53,min(1,v*3))
      return {x,y}
    }
    for(const d of [-1,1]){
      // Build the two halves of the jaw from the lip edges outwards. Leave a
      // physical aperture to the inside of the mouth through the entire cry.
      for(const up of [false,true]){
        const rows=up?28:10
        const face=(j:number,i:number)=>{
          const u=j/9,v=i/rows
          const {x,y}=at(min(1,u),up,v)
          const aa=d*(u<=1?at(u,up,v).x:mix(x,half(y),u-1))
          const yy=at(min(1,u),up,v).y
          const s=(nurse?.592:.666)-.462*falloff((abs(aa)-.028)/.027)*falloff((yy-.004)/.018)
            -.21*falloff((yy+.029)/.004)*falloff(aa/.017)
            -.19*falloff((abs(aa)-.038)/.014)*falloff((yy+.036)/.017)
            -.054*falloff((abs(aa)-.008)/.0027)*falloff((yy-.024)/.018)*look
            -.18*Math.pow(u*.5,4)-.05*abs(yy)/.08
          return {q:skin(aa,yy,.003*falloff(i/.89)*(1-min(1,u)**4)),s}
        }
        let row=Array.from({length:19},(_,j)=>face(j,0))
        for(let i=1;i<=rows;i++){
          const next=Array.from({length:19},(_,j)=>face(j,i))
          for(let j=0;j<18;j++)this.quad(row[j].q,next[j].q,next[j+1].q,row[j+1].q,
            row[j].s*(.95+.072*random()))
          row=next
        }
      }
      this.disc(skin(d*.0074,-.0254,.001),.017,.006,.056,8)
      this.line(skin(d*.002,-.027,.0015),skin(d*.009,-.026,.002),.002,.12,.004)
      this.line(skin(d*.01,-.027,.001),skin(d*.015,-.023,.0012),.0023,.22,.0007)
      const blink=.98*max(pulse(t,1.246+d*.028,.075),pulse(t,2.98+d*.01,.102),pulse(t,5.17,.094),pulse(t,8.712+d*.014,.115),pulse(t,11.029,.11))
      const lid=(1-blink)*(.58+.42*look)
      const eye=(j:number,up:number,height=1)=>{
        const u=(j-10)/10
        const y=.006+.001*u+(.001-.005*blink)
          +up*(up>0?.009:.0063)*lid*(1-.09*d*look)*sqrt(max(0,1-u*u))*height
        return p(d*(.028+.016*u),y,.08-.004*u-.007*u*u-.002*abs(up)*height)
      }
      for(let j=0;j<20;j++){
        for(const up of [-1,1]){
          const a=eye(j,up),b=eye(j+1,up)
          this.quad(a,b,eye(j+1,0),eye(j,0),.663-.198*abs((j-10)/10))
          this.line(a,b,up>0?.0048:.0028,.021)
          this.line(eye(j,up,1.35),eye(j+1,up,1.35),.0032,.154)
          if(up<0&&j>6&&j<13&&blink<.6)this.line(a,b,.0011,1.56)
          if(up>0&&j>12)this.line(a,plus(b,[d*.009,.005+.006*random(),.002]),.0024,.031,.0003)
        }
      }
      const irisX=.028*d+.0019*look-.0023*d*look-.0011*d*k+(nurse?-.001:0)
      const iris=p(irisX,.0069+.002*look-.004*blink,.082-.0008*d*look)
      this.disc(iris,.026,.025*min(1,lid*1.16),.042,15)
      this.disc(plus(iris,[0,0,.001]),.018,.021*lid,.208,12)
      this.disc(plus(iris,[0,0,.002]),.014,.016*lid,.021,10)
      if(blink<.62)this.disc(plus(iris,[-.008,.009*lid,.0025]),.004,.0038,1.96,6)
      const eyebrow=(i:number)=>{
        const u=i*.1
        const x=d*(.009+.044*u)
        const y=.019+(.013-.002*d)*look+.004*sin(u*PI)-.009*u-.002*k*u
        return skin(x,y,.002)
      }
      for(let i=0;i<10;i++)this.line(eyebrow(i),eyebrow(i+1),.008-.00053*i,.077,.007-.00047*i)
      for(let i=0;i<(nurse?0:2);i++){
        const point=(j:number)=>skin(d*(.027+i*.011+.0013*sin(j*.92)+.0005*j),
          -.001-j*.004,.002)
        for(let j=0;j<9-i*3;j++){
          this.line(point(j),point(j+1),.0028,.22,.0021)
          if(i===0&&j%3===0)this.line(plus(point(j),[.002,0,.001]),point(j+1),.0014,1.72,.0002)
        }
      }
    }
    // Tongue and teeth sit behind the curved lip rims.
    const edge=(u:number,up:boolean,z:number)=>skin(u*mouthWidth,mouth(u,up),z)
    this.disc(p(0,-.055,.045),.113,.13,.009,20)
    for(let i=0;i<24;i++){
      const u=i/12-1,v=(i+1)/12-1
      for(const up of [true,false]){
        const a=edge(u,up,.003),b=edge(v,up,.003)
        this.line(a,b,(1-u*u)*(up?.009:.013)+.002,up?.197:.296)
        this.quad(a,b,edge(v,up,-.018),edge(u,up,-.018),up?.093:.136)
        if(!up&&i>=9&&i<14)this.line(plus(a,[0,-.004,.001]),plus(b,[0,-.004,.001]),.0015,1.75)
      }
    }
    if(cry>.03){
      for(const up of [false,true])for(let i=0;i<8;i++){
        const tooth=(u:number,v:number)=>{
          const arch=1-u*u
          return plus(edge(u,up,-.005),[0,(up?-1:1)*(.004+v*(.015+.009*arch)*cry),-.002])
        }
        const u=(i-4)*.218
        this.quad(tooth(u,0),tooth(u+.208,0),tooth(u+.197,1),tooth(u+.021,1),up?.59:.31)
      }
      this.disc(plus(edge(.09,false,-.017),[0,.021*cry,0]),.054,.024*cry,.138,12)
    }
    if(nurse){
      this.disc(p(0,.01,-.026),.316,.337,.076,18)
      const band=(u:number,v:number)=>p(u,.033+v-.014*(u/.081)**4,.084-.051*(u/.081)**2)
      for(let i=0;i<14;i++){
        const a=i/87-.08,b=(i+1)/87-.08
        this.quad(band(a,0),band(b,0),band(b,.061),band(a,.061),.133+.042*cos(i))
        this.line(band(a,0),band(b,0),.009,.47)
      }
      const lamp=p(.014,.059,.096)
      this.disc(lamp,.074,.074,.499,11)
      this.disc(plus(lamp,[0,0,.008]),.053,.053,.106,10)
      this.disc(plus(lamp,[0,0,.011]),.027,.027,1.874,9)
      for(const d of [-1,1]){
        for(let i=0;i<11;i++){
          const a=p(d*(.053+.001*i),.031,.076-.002*i)
          this.line(a,p(d*(.069+.01*random()),-.09*random(),.027),.014,.086,.003)
        }
        for(const y of [.022,.026])this.line(skin(.009*d,y,.002),skin(.035*d,y-.003,.001),.002,.224,.0007)
      }
      return
    }
    // A black twist high behind her right ear matches the distant silhouette.
    this.disc(p(.045,.089,-.025),.149,.159,.073,14)
    this.disc(p(0,.01,-.026),.313,.401,.038,18)
    for(const d of [-1,1])for(let i=0;i<43;i++){
      const u=random(),veil=i<7,wet=.021+random()*.084
      const width=(veil?.003:.018)*(.51+random())
      const tip=.114+random()*.087
      const part=.016-.011*u
      const hair=(j:number)=>{
        const v=j/14
        const x=mix(part,d*(.052+.034*u),1-(1-v)**3)
        const w=.074-.027*u+.011*sin(v*PI*2)
        const drop=.096-tip*v*v-.037*v
        const arc=.003*sin(14*v+u*5)+.003*breath*v
        const line=veil?.029*(1-u)*sin(v*PI):0
        return p(x+arc-line*d,drop,w+(veil?.023:0))
      }
      let a=hair(0)
      for(let j=1;j<=14;j++){
        const b=hair(j)
        this.line(a,b,width*(1-(j-1)/15),wet,width*(1-j/15))
        if(i%5===1&&j>3&&j<10)this.line(plus(a,[.004,0,.0007]),plus(b,[.004,0,.0007]),.0017,.22,.0012)
        a=b
      }
    }
  }

  private hands(c:Frame,d:number,shoulder:P){
    const h=arm(c,d)
    const p=h.point
    const wrist=p(0,-.031,-.004)
    const pose=reachAlma(d,c.body,0,[0,0,0])
    const elbowDepth=-(c.settle*.172)+wrist[2]-.26
    const elbow=lerp([wrist[0]+d*.147,wrist[1]-.277,elbowDepth],
      [pose.hinge[0]*(1-elbowDepth),pose.hinge[1]*(1-elbowDepth),elbowDepth],c.settle)
    this.tube(shoulder,elbow,.151,.49,.108,10)
    this.tube(elbow,wrist,.106,.57,.073,10)
    this.tube(lerp(elbow,wrist,.63),lerp(elbow,wrist,.78),.106,.18,.094,10)
    this.tube(lerp(elbow,wrist,.68),lerp(elbow,wrist,.74),.105,.91,.099,10)
    const palm=[
      [-.042,.016,-.016],[-.031,.02,-.009],[-.022,.026,-.003],[-.012,.03,.005],
      [.001,.031,.007],[.013,.032,.006],[.023,.031,.005],[.028,.026,.004]
    ]
    const cushion=(j:number,i:number)=>{
      const [y,w,z]=palm[i],u=j/8
      const x=w*u
      const mound=falloff((u+.58)/.27)*falloff((y+.011)/.017)
      const ridge=falloff((u-.61)/.36)*falloff((y+.006)/.021)
      const desk=z+.005*mound+.003*ridge-.008*u**6
      return p(x,y-.004*u,min(.0111,desk))
    }
    for(let i=0;i<7;i++)for(let j=-8;j<8;j++){
      const tone=.754+.045*sin(i+j*.51)-.071*abs(j)/8
      this.quad(cushion(j,i),cushion(j+1,i),cushion(j+1,i+1),cushion(j,i+1),tone)
    }
    const crease=(x:number,y:number,u:number,v:number,dx:number,dy:number)=>{
      const a=p(x,y,.0112),b=p(u,v,.0112),m=lerp(a,b,.5)
      const mid=plus(m,[d*dx*.71,dy,0])
      this.line(a,mid,.0008,.473,.0017)
      this.line(mid,b,.0017,.478,.0006)
    }
    crease(-.012,-.021,-.004,.012,.026,.002)
    crease(-.011,.011,.021,.015,.007,-.008)
    crease(-.018,.017,.022,.018,.009,.006)
    crease(-.005,-.004,.016,.005,-.005,-.004)
    for(let i=-1;i<4;i++){
      const thumb=i<0
      const center=(v:number)=>{
        if(!thumb)return pad(h,i,v)
        return p(-.014-.04*v+.008*h.bend*v,-.017+.042*v-.004*sin(v*PI),
          -.001+.003*v-.009*h.bend*v)
      }
      const r=thumb?.0122:radius[i]
      const tip=thumb?.0088:radius[i]*.93
      const bulb=(v:number)=>v===1?.06:v>.9?sqrt(max(.01,1-((v-.9)/.1)**2)):.98+.082*cos(v*5.7*PI)
      const axis=thumb?-.813:Math.atan2(fan[i]*(1-.91*h.bend),fingerLength[i])
      const angle=axis+h.tilt
      const finger=(j:number,v:number):P=>{
        const q=center(v)
        const rad=scale*bulb(v)*mix(r,tip,v)
        const a=j*PI*.25
        const local=rad*sin(a)
        return [q[0]+d*local*cos(angle),q[1]-local*sin(angle),min(c.glassZ-.0003,q[2]+rad*cos(a))]
      }
      let level=Array.from({length:8},(_,j)=>finger(j,0))
      for(const v of [.17,.33,.41,.53,.635,.72,.825,.9,.958,.984,1]){
        const next=Array.from({length:8},(_,j)=>finger(j,v))
        for(let j=0;j<8;j++){
          const a=(j+1)%8
          const pad=next[j][2]>c.glassZ-.002
          this.quad(level[j],level[a],next[a],next[j],(thumb?.769:tones[i])+
            (pad?.11:0)-(v===.41||v===.72?.08:0))
        }
        level=next
      }
      for(const v of [.34,.65]){
        const a=finger(-1,v),m=finger(0,v+.023),b=finger(1,v)
        this.line(a,m,.0008,.433,.0015)
        this.line(m,b,.0015,.429,.0006)
      }
    }
  }

  private attendant(c:Frame){
    const t=c.t
    const reveal=smooth((t-4.5)/2.1)*(1-smooth((t-11.5)/1.5))
    if(reveal<.001)return
    const pull=smooth((t-6.82)/1.28)*(1-smooth((t-8.32)/.88))
    const turn=smooth((t-6.7)/1.65)
    const lane=min(.464,c.aspect*.5-.173)+(c.aspect*.5+.19)*(1-reveal)
    // Keep Lea on the opposite side of the glass. The lever, shoulder and
    // elbow share the same 3D space. The left arm braces the body on the jamb.
    const x=-lane+.041*pull
    const y=.178-.069*pull+.003*sin(t*3.48)
    const sh=scale
    const q=(a:number,b:number,z:number):P=>[sh*a,sh*b,c.glassZ+sh*(z-.211)]
    const p=(a:number,b:number,z:number)=>q(x+a,y+b,z)
    const face={...c,faceX:x*sh,faceY:y*sh,cry:.04+.082*pull,breath:0}
    this.head(face,true)
    this.tube(p(0,-.116,.016),p(0,-.037,.016),.121,.39,.093,9)
    for(const d of [-1,1]){
      const coat=(j:number,i:number)=>{
        const w=[.038,.106,.106,.08,.134],v=[-.069,-.11,-.22,-.32,-.874]
        return p(d*w[i]*j/6-.023*pull*i/4,v[i],.028-.034*(j/6)**2+.006*sin(2.4*j+i))
      }
      for(let j=0;j<6;j++)for(let i=0;i<4;i++){
        this.quad(coat(j,i),coat(j+1,i),coat(j+1,i+1),coat(j,i+1),.262-.019*j+.032*sin(3*j+i))
      }
      this.tri(p(0,-.176,.063),p(d*.06,-.096,.036),p(d*.022,-.061,.049),.369)
      this.line(p(d*.045,-.081,.061),p(.003,-.195,.078),.008,.819)
    }
    const card=(a:number,b:number)=>p(a,b,.078)
    this.quad(card(-.028,-.191),card(.032,-.19),card(.034,-.226),card(-.027,-.227),.763)
    for(let i=0;i<4;i++)this.line(card(-.021,-.197-.006*i),p(.025,-.199-.006*i,.08),.004,.151)
    const left=p(-.072,-.106,.013)
    const brace=q(-lane-.115,-.069,.109)
    const arm=joint(left,brace,[-.84,-.93,.36],.136*sh,.138*sh)
    this.tube(left,arm.hinge,.157,.232,.111,10)
    this.tube(arm.hinge,arm.end,.108,.263,.071,10)
    this.tube(q(-lane-.115,-.388,.076),q(-lane-.115,.039,.076),.059,.44,.063,10)
    this.disc(arm.end,.098,.119,.613,10)
    for(let i=0;i<4;i++){
      const a=plus(arm.end,[-.028,.051-.043*i,.019])
      this.tube(a,plus(a,[.099,-.01,-.014]),.025,.61,.018)
    }
    const pivot=q(-lane+.187,.071,.104)
    const faceplate=(a:number,b:number,z:number)=>plus(pivot,[a*sh,b*sh,z*sh])
    this.tube(faceplate(0,-.099,-.026),faceplate(0,-.558,-.018),.137,.209,.154,8)
    this.tube(faceplate(0,-.103,-.026),faceplate(0,-.133,-.026),.176,.352,.176,8)
    for(const j of [0,1]){
      const w=j?.047:.054
      this.quad(faceplate(-w,-.113,.009*j),faceplate(w,-.113,.009*j),
        faceplate(w,.078,.009*j),faceplate(-w,.078,.009*j),j?.091:.46)
    }
    const socket=faceplate(0,0,.026)
    this.tube(pivot,socket,.151,.397,.148,12)
    this.disc(socket,.142,.142,.069,14)
    for(const d of [-1,1])for(const v of [-1,1])
      this.disc(faceplate(d*.037,v*.054,.011),.016,.016,.687,6)
    const bar=.101*sh
    const lever=plus(socket,[bar*sin(2.38*turn-.25),bar*cos(2.38*turn-.25),.037])
    this.tube(socket,lever,.031,.78,.026,10)
    this.disc(plus(socket,[0,0,.027]),.041,.041,.65,9)
    const shoulder=p(.078,-.097,.018)
    const target=plus(lever,[-.041,-.015,.043])
    const grip=joint(shoulder,target,[-.16,-.76,.66],.149*sh,.143*sh)
    this.tube(shoulder,grip.hinge,.153,.213,.117,10)
    this.tube(grip.hinge,grip.end,.109,.276,.067,10)
    this.tube(lerp(grip.hinge,grip.end,.592),lerp(grip.hinge,grip.end,.779),.093,.439,.087,10)
    this.tube(lever,plus(lever,[0,0,.105]),.057,.196,.079,10)
    this.disc(plus(lever,[0,0,.109]),.078,.078,.169,10)
    this.tube(grip.end,plus(lever,[-.023,.041,.11]),.081,.583,.073,8)
    for(let i=0;i<4;i++){
      const a=plus(grip.end,[-.012,.075-.047*i,.05])
      const b=plus(lever,[.024,.075-.047*i,.138])
      const tip=plus(b,[.064-.008*i,.009,-.071])
      this.tube(a,b,.025,.621,.024,8)
      this.tube(b,tip,.024,.72,.017,8)
      this.disc(b,.022,.021,.684,6)
    }
    this.tube(plus(grip.end,[-.029,.064,.033]),plus(lever,[.047,.098,.066]),.029,.661,.022,8)
  }

  draw(c:Frame){
    this.visible=c.approach>0&&c.t<13
    if(!this.visible)return
    this.clearInk()
    // She lunges up from below. Both hands touch first. The wash of breath
    // starts in the following shot, with the jaw still at full stretch.
    this.position.set(0,-c.recoil*(c.calm?1.39:1.55),-.32*c.recoil)
    const {faceX:x,faceY:y}=c
    const z=c.glassZ-.643
    const p=(u:number,v:number,w:number):P=>[x+scale*u,y+scale*v,z+w*scale]
    this.tube(p(0,-.15,-.009),p(0,-.035,.004),.128,.33,.109,12)
    for(const d of [-1,1]){
      const shoulder=p(.079*d,-.094,.008)
      if(c.t<6.5)this.hands(c,d,shoulder)
      const widths=[.034,.11,.102,.083,.132]
      const rows=[-.069,-.11,-.21,-.33,-.81]
      const cloth=(j:number,i:number)=>p(d*widths[i]*j/6,rows[i],.023-.041*(j/6)**2+.006*sin(2.4*j+i))
      for(let j=0;j<6;j++)for(let i=0;i<4;i++){
        this.quad(cloth(j,i),cloth(j+1,i),cloth(j+1,i+1),cloth(j,i+1),.581-.027*j+.056*sin(3*j+i))
      }
      this.tri(p(0,-.19,.041),p(d*.06,-.085,.024),p(d*.026,-.056,.031),.249)
    }
    this.line(p(.006,-.178,.045),p(.006,-.77,.061),.007,.242)
    for(let i=0;i<5;i++)this.disc(p(.015,-.189-i*.051,.048),.016,.016,.119,6)
    this.line(p(-.068,-.104,.043),p(-.046,-.139,.04),.011,.084)
    this.line(p(-.069,-.111,.048),p(-.054,-.14,.049),.005,1.93)
    this.head(c)
    this.attendant(c)
    this.finish()
  }
}

function windowpane(noise:Texture){
  const fingers=Array.from({length:8},()=>new Vector4())
  return new ShaderMaterial({
    uniforms:{
      t:{value:0},calm:{value:0},noise:{value:noise},breath:{value:0},
      fingers:{value:fingers},heels:{value:[new Vector4(),new Vector4()]}
    },
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 fog;
      void main(){
        fog=position.xy*vec2(modelMatrix[0][0],modelMatrix[1][1]);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D noise;
      uniform float t,calm,breath;
      uniform vec4 fingers[8];
      uniform vec4 heels[2];
      varying vec2 fog;
      float sq(float x){return x*x;}
      float film(vec2 p){return texture2D(noise,p).r;}
      float segment(vec2 p,vec4 axis){
        vec2 d=axis.zw-axis.xy;
        return length((p-axis.xy)-d*clamp(dot(p-axis.xy,d)/dot(d,d),0.,1.));
      }
      float mark(vec2 p,int hand){
        vec4 palm=heels[hand];
        float f=1.-smoothstep(.082,.112,segment(p,palm));
        vec2 thumb=palm.zw+vec2(-sign(p.x)*.207,.035);
        f=max(f,1.-smoothstep(.027,.047,segment(p,vec4(palm.xy,thumb))));
        for(int i=0;i<4;i++){
          vec4 bone=fingers[hand*4+i];
          float q=segment(p,bone);
          f=max(f,1.-smoothstep(.018,.034,q));
        }
        return f;
      }
      void main(){
        vec2 p=fog;
        float g=film(p*2.7),d=film(p*.42),l=film(p*.137);
        float mt=smoothstep(-2.26,-1.03,t);
        float r=length(p);
        float ring=0.;
        for(int i=0;i<2;i++){
          float s=float(i)*2.-1.;
          float rate=smoothstep(-1.89+.31*float(i),-1.64+.31*float(i),t);
          float rad=length(p-vec2(s*.052,.052+s*.018));
          ring+=rate*exp(-sq((rad-.014-.007*rate)/.0027));
        }
        float e=max(t,0.);
        float contact=smoothstep(-.003,0.,t);
        float burst=contact*exp(-sq((r-.071-1.76*e)/.126))*(1.-calm);
        float fogged=mt*(.031+.144*smoothstep(.19,.91,r))*(.59+.14*l+.39*g);
        float wet=0.;
        if(contact>0.&&r<.84){
          int hand=p.x>0.?1:0;
          wet=mark(p,hand);
          float drag=mark(vec2(p.x+.003*(d-.5),p.y+.15*smoothstep(.35,2.1,t)),hand);
          wet=wet*(1.-.72*drag)+drag*.28;
        }
        float vapor=contact*smoothstep(.116,.38,t)*(1.-smoothstep(2.42,5.62,t));
        float mist=exp(-sq(length((p-vec2(-.031,-.186+.051*e))*vec2(.84,1.))/(.117+.045*e)));
        float surface=.22*wet*(g+.31+smoothstep(.032,.12,e));
        float alpha=fogged+.29*ring*(1.-contact)+surface
          +mist*vapor*(.43+.19*breath)*(.53+.22*d+.26*g+.22*l)
          +burst*(.091+.25*step(.91,g));
        float rim=smoothstep(.99,1.,2.*abs(0.5-fract(p.x*.343)));
        gl_FragColor=vec4(vec3(.44+.25*g+.08*rim),clamp(alpha,0.,.68));
      }`
  })
}

export class Alma extends Group{
  private sister=new Sister()
  private glass:Mesh<PlaneGeometry,ShaderMaterial>
  constructor(noise:Texture){
    super()
    this.glass=new Mesh(new PlaneGeometry(1,1),windowpane(noise))
    this.add(this.sister,this.glass)
    this.visible=false
  }

  draw(s:WorldState,aspect:number){
    const hit=s.phase==='scare'&&s.event?.kind==='palms'?s.event:undefined
    const t=hit?hit.age-hit.impact:s.phase==='ending'&&s.deaths===0?s.progress*24:Infinity
    this.visible=t<13
    if(!this.visible)return
    const c=glassPose(t,aspect,s.reduced)
    this.sister.draw(c)
    const glass=this.glass
    glass.visible=t<8.35
    if(!glass.visible)return
    const u=glass.material.uniforms
    u.t.value=t
    u.calm.value=Number(s.reduced)
    u.breath.value=c.breath
    glass.position.set(c.glassX+.005*c.load,.003*c.load,c.glassZ+.002)
    glass.scale.set(c.half*2,4,1)
    for(const side of [0,1]){
      const h=arm(glassPose(0,aspect,false),side*2-1)
      const a=h.point(0,-.017,0),b=h.point(0,.014,0)
      u.heels.value[side].set(a[0],a[1],b[0],b[1])
      for(let i=0;i<4;i++){
        const a=pad(h,i,.045),b=pad(h,i,.926)
        u.fingers.value[side*4+i].set(a[0],a[1],b[0],b[1])
      }
    }
  }
}
