import {
 BufferAttribute,BufferGeometry,DoubleSide,DynamicDrawUsage,Mesh,MeshStandardMaterial,ShaderMaterial
} from 'three'
import {cross,lerp,mix,plus,smooth,sub,unit,type P} from './ink'
import {reachAlma} from './kinematics'
import {PalmarJoin} from './almaJoin'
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
const roots=[-.0215,-.0068,.0087,.0223],radii=[.00751,.00785,.00718,.00635]
const length=[.0564,.062,.057,.042],spread=[-.0141,-.0027,.0123,.0233]
const knuckle=[.025,.027,.024,.0182]
const jointP=[.438,.454,.434,.414],jointD=[.735,.723,.707,.69]
const ease=(a:number,b:number,q:number)=>smooth((q-a)/(b-a))

// Four 18-sided proximal rings. The three valleys share five edges each,
// leaving precisely 42 segments on the palm. The final 12 points run down
// the four interior vertices of each valley. All are in palm space.
const rimCount=42
const webPoints:P[]=Array.from({length:rimCount+12},(_,k)=>{
  if(k>=rimCount){
    const gap=Math.floor((k-rimCount)/4),v=(1+(k-rimCount)%4)/5
    return [mix(roots[gap],roots[gap+1],.5),
      mix(knuckle[gap],knuckle[gap+1],.5)-.007+.0036*sin(PI*v),.0089*cos(PI*v)-.0005]
  }
  if(k>=12&&k<=21||k>=33){
    const tip=k<33?3:0,d=tip?1:-1,a=PI*(k-(tip?12:33))/9
    return [roots[tip]+d*radii[tip]*sin(a),knuckle[tip]-.007,.0089*d*cos(a)-.0005]
  }
  const f=(k<12?k:33-k)/4,lo=Math.floor(f)
  return [mix(roots[lo],roots[lo+1],f-lo),mix(knuckle[lo],knuckle[lo+1],f-lo)-.007,
    (k<12?.0089:-.0089)-.0005]
})
function webIndex(i:number,j:number){
  if(i===0&&j>=12)return 24+j
  if(i===3&&j<=7)return 12+j
  if(j<=2||j>=16)return 4*i+(j<=2?j:j-18)
  if(j>=7&&j<=11)return 31-4*i+(j-7)
  if(j<7)return rimCount+4*i+j-3
  return rimCount+4*(i-1)+15-j
}
const thumbRim=Array.from({length:28},(_,i)=>{
  const column=i<=4||i>=24?35:i<=10?39-i:i<=18?29:i+11
  const row=i<=4?17+i:i<=10?21:i<=18?31-i:i<=24?13:i-11
  return row*rimCount+column
})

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
    const thumb=i<0
    const fan=thumb?-.043:spread[i]
    const long=thumb?.048:length[i]
    const branch=thumb?.497:jointP[i],last=thumb?.76:jointD[i]
    const holding=1-load,opposed=thumb?-1:i-1.6
    // A palm at rest retains a gentle cascade. The proximal and distal
    // joints unload at different rates before the wrist leaves the pane.
    const recoil=1-press
    const relax=holding*(1-.5*curl)
    const bend=recoil*.214+curl*(thumb?.52:.39+.086*i)*(1-.91*load)
    const flex=bend*(.21*u+1.79*max(0,u-branch)+1.08*max(0,u-last))
    const lean=opposed*relax*(.00091*sin(PI*u)-.00115*ease(last,1,u))
    const outward=thumb?-.037:fan*(1-.84*curl)
    const slide=thumb?mix(.0085*bell((u-.344)/.269),.0051*bell((u-.29)/.28),load):.00081*sin(PI*u)*d
    const localX=thumb?-.019+outward*u+.008*curl*u-slide:
      roots[i]+outward*u+slide+lean
    const localY=thumb?-.013+.045*u-.0033*sin(PI*u):knuckle[i]+long*u*(1-.146*flex)
    const distal=thumb?.86:.852+.009*i
    const pressPad=ease(.066+.29*shift,.108+.09*shift,c.t)
    const contact=pressPad*bell((u-distal)/.144)*holding
    const dip=relax*(.00069*bell((u-branch)/.079)+.00044*bell((u-last)/.075))
    const localZ=(thumb?-.00091:.002)+.00158*press+.00253*ease(.72,.94,u)
      +.00178*contact-.00119*sin(PI*u)-long*flex*.688-.0039*ease(.08,-.14,u)-dip
    const a=thumb?-.785+.12*sin(PI*u):Math.atan2(outward-.0015*opposed*u,long)
    return {localX,localY,localZ,a,press,p:point(localX,localY,localZ,thumb)}
  }
  return {point,finger,curl,k,x,y,z,load,target}
}

// Per-vertex luminance, material code and two local coordinates travel in
// the existing colour stream. The separate grip pass consumes luminance
// only. The body shader restores monochrome before lighting.
type Vertex={p:P,value:number,u?:number,v?:number}
const cloth=1,placket=2,neck=3,palmSkin=4,phalanx=5,button=6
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
  private joins?:PalmarJoin
  private readonly web=new Int32Array(12)
  constructor(){
    super(new BufferGeometry(),new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.65}))
    this.material.customProgramCacheKey=()=> 'alma-camice-150'
    this.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>',`#include <common>
          float almaLine(float d,float w){return exp(-d*d/(w*w));}
          float almaCell(vec2 p){
            vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
            q+=dot(q,q.yzx+19.19);
            return fract((q.x+q.y)*q.z);
          }
          float almaGrain(vec2 p){
            vec2 i=floor(p),f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(almaCell(i),almaCell(i+vec2(1.,0.)),f.x),
              mix(almaCell(i+vec2(0.,1.)),almaCell(i+1.),f.x),f.y)-.5;
          }`)
        .replace('#include <color_fragment>',`
          float part=floor(vColor.g);
          vec2 clothUV=vec2((fract(vColor.g)-.5)/.472,vColor.b);
          float ax=clothUV.x,ay=clothUV.y;
          float stock=vColor.r;
          float mm=length(fwidth(clothUV));
          float fine=1.-smoothstep(.007,.032,mm);
          float dust=almaGrain(clothUV*vec2(67.,98.));
          float wear=almaGrain(clothUV*vec2(8.,13.));
          float fabric=1.-step(2.5,part);
          float pressFilm=0.;
          if(part<2.5){
            float yarn=sin(391.*ax+2.*wear)*sin(832.*ay+2.6*wear);
            float holes=almaLine(sin(147.*ax+2.*wear),.19);
            float damp=smoothstep(.22,.45,wear+.27*dust);
            stock*=.95+.19*wear+.086*dust+.079*yarn*fine-.37*damp;
            if(part>1.5)stock*=1.-.52*holes*fine*almaLine(ay-.741,.097);
          }else if(part<5.5){
            float line=0.;
            if(part>3.5&&part<4.5){
              float head=ay-.571+.108*ax-.104*ax*ax+.008*wear;
              float heart=ay-.732+.093*ax-.065*ax*ax-.011*wear;
              float life=ax+.17+2.65*(ay-.49)*(ay-.49)-.127*(ay-.5)+.011*wear;
              line=almaLine(head,.0082)*almaLine(ax+.12,.66)+
                .67*almaLine(head-.028,.0052)*almaLine(ax+.3,.28)+
                .82*almaLine(heart,.0092)*almaLine(ax-.19,.76)+
                .79*almaLine(life,.021)*almaLine(ay-.55,.192)+
                .57*almaLine(life+.081,.011)*almaLine(ay-.38,.124)+
                .36*almaLine(ay-.205-.038*ax,.0062)*almaLine(ax,.76);
            }
            float pad=length(vec2(ax*.54,(ay-.831)*3.3));
            float whorl=sin(148.*pad+.83*wear)*almaLine(pad,.292)*fine;
            pressFilm=smoothstep(.262,.384,stock);
            stock*=1.-.198*line+.117*wear+.074*dust+.043*whorl;
          }
          diffuseColor.rgb*=vec3(max(.006,stock));
        `)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(.65+.19*fabric+.043*dust-.119*pressFilm,.36,.91);
          if(part>5.5)roughnessFactor=.39;`)
    }
    this.grip.visible=false
    this.grip.frustumCulled=false
    this.name='AlmaBody'
    this.frustumCulled=false
    const make=()=>new BufferAttribute(new Float32Array(capacity*18),3).setUsage(DynamicDrawUsage)
    this.geometry.setAttribute('position',make())
    this.geometry.setAttribute('normal',make())
    this.geometry.setAttribute('color',make())
    // Both passes share the exact same GPU vertex buffers. The optional
    // foreground pass uploads only a compact list of surviving triangles.
    const skin=this.grip.geometry
    for(const name of ['position','normal','color'])
      skin.setAttribute(name,this.geometry.getAttribute(name))
    skin.setIndex(new BufferAttribute(new Uint32Array(capacity*6),1).setUsage(DynamicDrawUsage))
    skin.setDrawRange(0,0)
    this.geometry.addEventListener('dispose',()=>skin.dispose())
  }
  private ring(cols:number,rows:number,fn:(a:number,v:number)=>Vertex,thumbOpening=false,zone=cloth){
    const offset=this.n
    for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
      const angle=j*TAU/cols
      const {p,value,u=sin(angle),v=i/rows}=fn(angle,i/rows)
      const k=this.n++
      this.xyz.set(p,3*k)
      this.colors[k*3]=value
      this.colors[k*3+1]=zone+.5+.472*u
      this.colors[k*3+2]=v
      if(!i||thumbOpening&&i>13&&i<=21&&j>=29&&j<35)continue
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
  private fingertip(width:number){
    const tip=this.n++,start=tip-width
    const avg=(buffer:Float32Array,axis:number)=>{
      let total=0
      for(let k=start;k<tip;k++)total+=buffer[3*k+axis]
      return total/width
    }
    for(let d=0;d<3;d++){
      this.xyz[3*tip+d]=avg(this.xyz,d)
      this.colors[3*tip+d]=avg(this.colors,d)
    }
    const x=avg(this.normals,0),y=avg(this.normals,1),z=avg(this.normals,2)
    const length=Math.hypot(x,y,z)||1
    this.normals.set([x/length,y/length,z/length],tip*3)
    for(let j=0;j<width;j++){
      this.index[this.written++]=start+j
      this.index[this.written++]=start+(j+1)%width
      this.index[this.written++]=tip
    }
  }
  private sleeve(a:P,b:P,w1:number,w2:number,side:number,joint:(s:number)=>P,finish?:(a:number)=>P){
    const axis=unit(sub(b,a))
    // Transport the elbow section onto each half of the sleeve. Independent
    // "up" vectors could reverse the seam when Alma reached around a cuff.
    const ref=unit(sub(joint(0),joint(PI)))
    const v=cross(axis,ref),u=unit(cross(v,axis)),across=cross(axis,u)
    this.ring(rimCount,21,(s,t)=>{
      const middle=lerp(a,b,t),fore=!!finish
      const pressure=bell((t-(fore?.143:.802))/.184)
      const fold=sin((fore?22:14)*t+2.17*sin(s+.72*side)+sin(4*s+3.78*t))
      const inner=bell((sin(s)-.31)/.62),turn=cos(3*s+1.6*t)
      const seam=bell((cos(s)-.15)/.122)*ease(-.37,.13,sin(s))
      const gathers=sin(t*39+turn+1.37*side)*pressure*(.4+.6*inner)
      const shoulder=fore?0:bell((t-.24)/.311)
      const seamBand=fore?bell((t-.742)/.046):bell((t-.215)/.075)
      const roll=fore?.097*bell((t-.782)/.047)-.081*bell((t-.68)/.041):0
      const shape=.032*fold+.078*gathers+.034*turn-.034*seam+roll+.055*seamBand
      const radius=mix(w1,w2,t)*(1+shape+shoulder*.078)
      const section=plus(plus(middle,u,radius*cos(s)),across,radius*sin(s)*(1-.112*shoulder))
      section[1]+=.024*shoulder-.034*sin(PI*t)*(fore?.31:1)
      const blend=fore?ease(.225,0,t):ease(.738,1,t)
      const q=blend?lerp(section,joint(s),blend):section
      const dark=bell((t-.21)/.15)*(.5+.5*turn)
      const wet=.5+.5*sin(7*s+2.7*t+2.1*sin(s*3-t*4))
      const value=.194+.033*fold-.024*pressure-.039*wet-.053*seam-.071*dark-.039*seamBand
      if(!finish)return {p:q,value}
      const theta=(s-11*TAU/rimCount)*side
      const rim=finish(theta)
      const cuff=t>.693?.091+.044*bell((t-.755)/.063)-.031*seam:value
      const wrist=.224-.061*bell((t-.88)/.037)-.033*wet
      return {p:lerp(q,rim,ease(.645,1,t)),value:t>.81?wrist:cuff}
    })
  }
  private hand(c:Frame,d:number,shoulder:P,glove?:P){
    const h=palm(c,d,glove)
    const wrist=h.point(0,-.038,-.012)
    const target=reachAlma(d,c.body,h.load,h.target)
    const z=wrist[2]-.42-.14*c.settle-.31*h.load
    const elbow=lerp([wrist[0]+d*.171,wrist[1]-.339,z],
      [target.hinge[0]*(1-z),target.hinge[1]*(1-z),z],c.settle)
    const axis=unit(plus(unit(sub(elbow,shoulder)),unit(sub(wrist,elbow))))
    const width=sub(h.point(-.017*d,-.046,-.013),h.point(.017*d,-.046,-.013))
    const crease=unit(cross(axis,width)),side=cross(crease,axis)
    const fold=(s:number)=>plus(plus(elbow,side,.122*cos(s)),crease,.108*sin(s))
    this.sleeve(shoulder,elbow,.171,.124,d,fold)
    this.sleeve(elbow,h.point(0,-.046,-.013),.112,.065,d,fold,a=>{
      const u=sin(a)
      return h.point(.017*u,-.046-.0026*u-.0011*sq(u),-.013+.0115*cos(a))
    })
    const press=ease(-.012,.079,c.t-.015*d)
    const seated=d<0?ease(-.022,-.018,c.t):ease(-.005,0,c.t)
    const touch=(p:P,value:number,u:number,v:number):Vertex=>{
      if(c.t>=8.35)return {p,value:value*(1-.05*h.load),u,v}
      // Compress the last two millimetres progressively. Flatter pads
      // blanch, but the palmar hollow and creases retain their relief.
      const ceiling=c.glassZ-.00023-.0016*(1-seated)
      const depth=p[2]-ceiling
      const contact=ease(-.005,.003,depth)
      if(depth>-.0023)p[2]=ceiling-.0023*exp(-(depth+.0023)/.0023)
      return {p,value:value*(1-.11*contact)+.093*contact,u,v}
    }
    const heel=this.n,rim=this.n+45*rimCount,begin=this.written
    const copies=this.joins?undefined:[] as number[]
    this.ring(rimCount,45,(a,v)=>{
      // Open the thenar socket into the palm. The front rim sits on
      // the ball of the thumb instead of folding back upon itself.
      const ra=(a*rimCount/TAU-32)/3,rv=(45*v-17)/4
      const across=max(1,abs(ra),abs(rv))
      const weight=(1-h.load)*ease(2.35,1,across)
      const opening=a-3*TAU/rimCount*weight*ra*(1-sqrt(1-.5*sq(rv/across)))
      v-=4/45*weight*rv*(1-sqrt(1-.5*sq(ra/across)))
      const offset=opening-1.5*PI
      // Compact support keeps the periodic chart monotone at j=41→0.
      // A Gaussian alone can cross that meridian and invert a triangle.
      const fanOut=.81*offset*sq(max(0,1-sq(offset/(.5*PI))))
      const socket=opening+fanOut*bell((v-.386)/.224)*ease(0,.18,v)*(1-h.load)
      const u=sin(socket),f=cos(socket),inside=max(0,f)
      const y=-.046+.0648*v+.0027*sin(PI*v)
      const w=.017+.0141*ease(.091,.51,v)-.0018*ease(.81,1,v)
      const metacarpal=bell((v-.81)/.129)
      const x=u*w+ease(0,.1,v)*(-.00205*bell((u+.83)/.334)*bell((v-.428)/.197)+.00126*metacarpal*u)
      const life=bell((x+.0051+.02*sq((v-.5)*2.1)-.0047*(v-.5))/.00197)*bell((v-.552)/.236)
      const head=bell((y+.002+.0053*u-.0067*u*u)/.00112)*bell((u+.15)/.78)
      const heart=bell((y-.007+.0049*u-.003*u*u)/.00124)*bell((u-.24)/.78)
      const wristLine=bell((y+.0343-.003*u)/.00118)*bell(u/.86)
      const crease=(life+.92*head+.97*heart+.746*wristLine)*inside
      // Thenar and hypothenar eminences join at the heel, leaving a deep
      // hollow under the fan of metacarpals and a pad at each finger root.
      const thenar=bell((u+.456+.37*(v-.431))/.387)*bell((y+.016)/.0173)
      const outside=bell((u-.513)/.341)*bell((y+.011)/.021)
      const hollow=bell((u+.012)/.303)*bell((y+.0052)/.0129)
      const fan=.5+.5*cos((x+.0067+.0042*u)*406.)
      const heelPad=bell((y+.0246)/.0087)*bell((u-.066)/.627)
      const level=-.013+.011*ease(0,.248,v)-.001*ease(.873,1,v)
      const ridge=.0031*metacarpal*(.45+.55*fan)
      const relief=.0062*thenar+.0054*outside+.0023*heelPad-.00196*hollow+ridge-.0007*crease
      const back=.00116*fan*bell((v-.613)/.344)
      const r=.01049+.00049*press+(f>0?relief:back)
      const z=level+f*mix(.0115,r,ease(0,.097,v))
      const joint=ease(.693,.986,v)
      const root=webPoints[(Math.round(a*rimCount/TAU)+5)%rimCount]
      // Ensure the terminal tangent continues into each knuckle. A direct
      // interpolation to the web overshoots the shorter little finger.
      const surface:P=[root[0],root[1]-.061*(1-v),root[2]]
      const upper=lerp([x,y-.0026*u-.0011*sq(u),z],surface,joint)
      const value=.224+.034*v-.046*crease+.024*(thenar+outside)-.022*hollow+.009*sin(18*u+19*v)
      return touch(h.point(...upper),mix(value,.221+.023*fan,joint),u,v)
    },true,palmSkin)
    const web=this.web
    if(copies)web.fill(0)
    for(let i=-1;i<4;i++){
      const thumb=i===-1
      const start=this.n
      const width=thumb?28:18
      // The centreline is shared by every vertex in a transverse section.
      let local:ReturnType<typeof h.finger>
      this.ring(width,36,(a,phase)=>{
        const tip=phase>.769?.769+.231*sin((phase-.769)*.5*PI/.231):phase
        const v=thumb?.11+.89*max(.36*(1-h.load),tip):tip-.061*ease(.31,0,tip)
        if(a===0)local=h.finger(i,v)
        const nx=sin(a),nf=cos(a)
        const branch=thumb?.494:jointP[i],last=thumb?.744:jointD[i]
        const dimple=(pos:number,w:number)=>bell((v-pos)/w)
        const fold=thumb?.488:branch+.016*nx-.012*nx*nx
        const lip=last-.013*nx
        const crease=dimple(fold,.017)+.45*dimple(fold-.038,.013)+.77*dimple(lip,.016)+
          .4*dimple(.129+.015*nx,.019)
        const joint=dimple(branch,.079)+.72*dimple(last,.064)
        const pad=dimple(.852,.119)
        const knuckle=dimple(.109,.13)
        const end=thumb?.821:.856
        const taper=sqrt(max(.0003,1-sq(max(0,(v-end)/(1-end),(-v-.028)/.162))))
        const base=thumb?.00961+.0031*dimple(.13,.25):radii[i]
        const r=base*taper*(1-.216*v+.064*knuckle+.079*joint+.049*pad-.076*dimple(.58,.116))
        const palmWeb=thumb?.0048*dimple(.214,.142)*ease(-.58,.81,nx):0
        const wide=1+.088*local.press*pad-.057*dimple(0,.15)-.054*max(0,nf)*crease
        const w=r*nx*wide+palmWeb
        const nail=ease(.739,.817,v)*(1-ease(.943,.982,v))*ease(-.62,-.851,nf)
        const arc=nf>0?.928+.138*pad+.034*knuckle-.126*crease:1-.147*nail+.092*joint
        // Follow the inclination of the two joints as the fingers curl
        // away from the glass. Keeping the sections parallel at full
        // flexion would flatten the pads on the dorsal side.
        const tilt=h.curl*(1-h.load)*(thumb?.21:.42+.059*i)*(ease(branch-.081,branch+.087,v)+
          .474*ease(last-.048,last+.079,v))
        const lift=r*nf*arc
        const reach=lift*sin(tilt)
        const x=local.localX+w*cos(local.a)+reach*sin(local.a)
        const y=local.localY-w*sin(local.a)+reach*cos(local.a)
        const z=local.localZ+lift*cos(tilt)-(thumb?.0032*dimple(.154,.187):0)
        const contact=crease*max(0,nf)
        const pressure=local.press*pad*max(0,nf)
        const shade=.235+.022*joint+.031*pad-.115*contact+.081*nail+.013*pressure-.024*knuckle
        if(thumb){
          const k=3*(heel+thumbRim[Math.round(a*28/TAU)])
          const root:P=[this.xyz[k],this.xyz[k+1],this.xyz[k+2]]
          const tip=h.point(x,y,z,true)
          const at=touch(tip,shade-.031*knuckle,nx,v)
          const part=mix(min(1,phase/.36),ease(0,.341,phase),h.load)
          return {p:lerp(root,at.p,part),value:mix(this.colors[k],at.value,part),u:nx,v}
        }
        const root=webPoints[webIndex(i,Math.round(a*18/TAU))]
        const link=1-sq(1-ease(-.052,.219,phase))*(1-ease(0,.125,phase))
        const connect=phase<=0?0:link
        return touch(h.point(...lerp(root,[x,y,z],connect)),mix(.218,shade,connect),nx,v)
      },false,phalanx)
      this.fingertip(width)
      if(copies)for(let j=0;j<width;j++){
        const index=thumb?0:webIndex(i,j)
        const other=thumb?heel+thumbRim[j]:index<rimCount?rim+(index+rimCount-5)%rimCount:web[index-rimCount]
        if(!other){web[index-rimCount]=start+j;continue}
        copies.push(start+j-heel,other-heel)
      }
    }
    this.joins??=new PalmarJoin(this.n-heel,this.index,begin,this.written,heel,copies!)
    this.joins.fit(heel,this.xyz,this.normals,1-h.load)
  }
  // Only the portions that pass the near surface of the glove need the
  // second depth comparison. Both passes read exactly the same vertices.
  readonly grip=new Mesh(new BufferGeometry(),new ShaderMaterial({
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
    const rest=c.calm?.21:1
    const heave=c.breath*.0043+.0017*rest*sin(c.t*1.72)
    const inhaled=ease(.03,.78,c.breath),weight=cuffLoad(c.t)
    const twist=.025*rest*a.roll+.0044*inhaled-.002*weight
    this.ring(44,23,(angle,u)=>{
      const x=sin(angle),face=cos(angle)
      const y=mix(-.198,-.036,u)+heave
      const w=.034+.0157*ease(.576,1,u)+.033*ease(.546,0,u)
      const tendon=bell((abs(x)-.54-.319*(u-.64))/.127)
      const hollow=bell(x/.227)*bell((u-.35)/.223)
      const pit=bell((u-.242-.153*abs(x))/.041)
      const larynx=bell((u-.627+.028*inhaled)/.099)*bell(x/.24)
      const relief=.0026*tendon-.003*hollow+.0022*larynx-.0026*pit
      const z=.012*u+face*(.041+.009*ease(.552,.149,u)-.006*ease(.32,0,u)+relief)
      const dirt=.013*sin(9*angle+4*u)-.015*bell((u-.614)/.016)
      return {p:p(w*x,y+x*twist,z),value:.152+.041*tendon-.042*hollow-.073*u-.038*pit+dirt}
    },false,neck)

    // The gown, its open facing and each fastener are sampled from one
    // pattern. The free edge dips over the sternum, never above the neck.
    const bodice=(s:number,v:number):Vertex=>{
      const side=sin(s),front=cos(s),f=max(0,front)
      const notch=f*sq(max(0,1-abs(side+.061)/.834))
      const neckLine=ease(.846,1,v)
      const armhole=bell((v-.909)/.072)
      const shoulder=armhole*sq(side)
      const upper=ease(.893,.989,v)
      const y=mix(-.775,-.113,v)+heave-(.015*front+.046*notch)*neckLine+
        side*twist-.016*shoulder+.008*inhaled*armhole
      const w=.147-.019*bell((v-.511)/.14)+.018*armhole-.103*ease(.922,1,v)
      const x=w*side
      const centre=.005+.0021*sin(v*13-.3)
      const seam=f>0?bell((x-centre)/.0071):0
      const stitched=f>0?bell((abs(x-centre)-.0083)/.0019):0
      const curve=y+.212-.47*abs(x)+.082*x*x
      const tension=bell((y+.22)/.126)*ease(.029,.121,abs(x))
      const flap=.0036*bell((curve-.031)/.021)-.0021*bell((curve-.048)/.009)
      const ridge=(.0032*sin(133*curve+.82*sin(74*x))+.0026*sin(211*curve+2.7*x))*tension
      const wave=sin(16*s+4*v+sin(s*3+6*v))+.53*sin(s*24+1.2*v)+.62*sin(s*9-6*v)
      const pleat=(.0033+.0026*bell((v-.389)/.34))*wave*(1-upper*.83)
      const edge=bell((abs(x)-.139+.044*upper)/.011)*armhole
      const z=front*(.067+.023*bell((v-.738)/.144)+pleat-.015*upper)+
        f*(.0058*seam-.0015*stitched+flap+ridge+.0042*inhaled*armhole-.002*edge)
      const dart=bell((abs(x)-.094+.097*(v-.69))/.0032)*bell((v-.722)/.177)
      const dirt=sin(s*16+v*5)*sin(s*37+v*27)
      const tide=.51+.064*sin(7*s)+.034*sin(19*s+11*v)+.023*dirt
      const stain=1-.69*ease(tide+.13,tide-.018,v)-.22*bell((v-tide)/.028)
      const throat=f*.31*bell((y+.141)/.051)*bell(x/.061)
      const drip=bell((x+.087+.003*sin(y*86))/.016)*bell((y+.247)/.115)
      const value=(.249+.019*wave-.047*seam-.054*stitched-.042*dart-.035*edge)*
        max(.15,.83-.17*dirt-throat-.33*drip)*stain
      return {p:p(x,y,z),value,u:side,v}
    }
    this.ring(128,51,bodice)
    // Doubled linen: narrow in back, broader over each clavicle. The
    // turned edge and outside row of stitching follow the cut of the V.
    this.ring(12,82,(a,v)=>{
      const s=TAU*v,f=cos(s),x=sin(s)
      const roll=.5-.5*cos(a)
      const breadth=.012+.024*max(0,f)*(.54+.46*abs(x))
      const panel=bodice(s,1-breadth*roll)
      const turn=.0016+.0017*sin(a)+.002*bell((roll-.09)/.18)
      const q=plus(panel.p,[x,.42,f],scale*turn)
      const wrinkle=.019*cos(v*76+.51*sin(v*12))
      return {p:q,value:.144+.038*sin(a)+wrinkle-.063*bell((roll-.761)/.171),u:x,v:roll}
    },false,placket)
    for(let i=0;i<6;i++){
      const v=.868-i*.09,s=.034+.013*sin(13*v-.3)
      const base=bodice(s,v).p
      this.ring(14,7,(a,u)=>{
        const r=.0043*sin(PI*u)
        const hole=bell((abs(r*cos(a))-.00135)/.00078)*bell(r*sin(a)/.00091)
        return {p:plus(base,[r*cos(a),r*sin(a),.0014+.0018*cos(PI*u)],scale),value:.074-.051*hole}
      },false,button)
    }
    for(const d of [-1,1]){
      const shoulder=p(.131*d,-.171+heave+.007*inhaled+d*twist,.016+.004*weight)
      this.hand(c,d,shoulder,cuffs?.[d<0?0:1])
    }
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
    const overlay=this.grip.geometry
    let count=0
    if(this.grip.visible){
      const ids=overlay.index!,elements=ids.array
      const position=g.attributes.position.array
      // front = 1 - (1-z)/gripDepth. Leave room for single-precision
      // roundoff and retain the whole triangle at a crossing edge.
      const threshold=1-gripDepth*1.042-.000002
      for(let j=0,k=2;j<this.written;j+=3,k+=9){
        if(position[k]<threshold&&position[k+3]<threshold&&position[k+6]<threshold)continue
        elements[count++]=j
        elements[count++]=j+1
        elements[count++]=j+2
      }
      ids.clearUpdateRanges()
      if(count>0){
        ids.addUpdateRange(0,count)
        ids.needsUpdate=true
      }
    }
    overlay.setDrawRange(0,count)
  }
}
