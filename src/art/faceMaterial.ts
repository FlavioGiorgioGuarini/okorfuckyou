import {
  BufferAttribute, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, type SkinnedMesh,
  MeshPhysicalMaterial, MeshStandardMaterial, NearestFilter, RGBAFormat, Vector2,
} from 'three'
import { clamp, rng, smooth } from './ink'
import { stitch } from './verdict'

const {sin,cos,hypot,exp,abs,pow,min,max}=Math
const fall=(x:number)=>exp(-x*x)
const patch=(x:number,y:number,a:number,b:number,w:number,h:number)=>fall((abs(x)-a)/w)*fall((y-b)/h)
const W=384
function surfaceMaps(){
  const rand=rng(843215)
  const base=new Uint8Array(W*W*4)
  const grain=new Uint8Array(W*W*4)
  const cells=Float32Array.from({length:W*W},rand)
  // Correlated fields in rest coordinates. Both the pores and the deep marks
  // follow the deforming dermis, including when the brow or jaw is pulled.
  function noise(x:number,y:number,scale:number){
    x=x/scale+45.13
    y=y/scale+71.33
    const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b)
    const n=(a+W*b)%(cells.length-W-1)
    return (cells[n]*(1-u)+cells[n+1]*u)*(1-v)+(cells[n+W]*(1-u)+cells[n+1+W]*u)*v-.5
  }
  const cavities=new Float32Array(W*W),margin=new Float32Array(W*W),bruise=new Float32Array(W*W)
  function deposit(layer:Float32Array,x:number,y:number,r:number,strength:number){
    const p=(.5+.5*x)*W,q=(.5+(y-.07)/2.4)*W,d=max(.84,r*.5*W)
    for(let b=max(0,Math.floor(q-d));b<=min(W-1,q+d);b++){
      for(let a=max(0,Math.floor(p-d));a<=min(W-1,p+d);a++){
        const k=1-((a-p)**2+1.44*(b-q)**2)/(d*d)
        if(k>0)layer[a+b*W]=max(layer[a+b*W],strength*k*k)
      }
    }
  }
  type XY=[number,number]
  // Trace the edges separately. An old incision has one raised, pale edge
  // and a wider zone of collapsed tissue on the opposite side.
  function lesion(path:XY[],width:number,depth:number,raised=0){
    for(let j=1;j<path.length;j++){
      const [x0,y0]=path[j-1],dx=path[j][0]-x0,dy=path[j][1]-y0
      const length=hypot(dx,dy),nx=-dy/length,ny=dx/length,count=Math.ceil(length/.0035)
      for(let a=0;a<count;a++){
        const u=a/count,t=(u+j-1)/(path.length-1)
        const edge=min(1,.06+5*t,6*(1-t))
        const warp=width*(.72*noise(87*t,56*j,7)+.39*(rand()-.5))*4*u*(1-u)
        const x=x0+u*dx+nx*warp,y=y0+u*dy+ny*warp
        const d=width*(.72+.54*rand())*edge
        const v=depth*edge*(.68+.42*rand())
        deposit(bruise,x-d*nx,y-d*ny,d*3.71,v*.56)
        deposit(cavities,x,y,d,v)
        if(raised>0)deposit(margin,x+.96*nx*d,y+.96*ny*d,d*1.35,raised*v)
      }
    }
  }
  // Old damage runs counter to the cleaner surgical closure on the forehead.
  lesion([[-.69,.67],[-.595,.563],[-.539,.52],[-.471,.393],[-.479,.34]],.029,.98,.79)
  lesion([[-.59,.563],[-.533,.611],[-.511,.674]],.013,.61,.54)
  lesion([[-.663,.607],[-.62,.527],[-.572,.486]],.011,.68,.45)
  lesion([[.727,.152],[.637,.047],[.609,.019],[.556,-.097],[.55,-.149],[.488,-.247],[.435,-.375]],.031,.99,.92)
  lesion([[.623,.031],[.646,-.073],[.609,-.146]],.017,.76,.62)
  lesion([[.553,-.102],[.468,-.174],[.41,-.263]],.012,.56,.38)
  lesion([[-.456,-.329],[-.551,-.372],[-.582,-.443],[-.611,-.576]],.027,.85,.61)
  lesion([[-.302,-.655],[-.208,-.727],[-.133,-.75],[-.045,-.841]],.017,.69,.66)
  lesion([[.073,.942],[.06,.877],[.096,.796],[.109,.738],[.179,.665]],.018,.62,.68)
  // Subcutaneous vessels fork, thin out and break up around contusions.
  function vessel(x:number,y:number,angle:number,length:number,width:number,level:number){
    const path:XY[]=[[x,y]]
    for(let j=0;j<7;j++){
      angle+=.97*(rand()-.5)
      x+=cos(angle)*length/7
      y+=sin(angle)*length/7
      path.push([x,y])
      if(level>0&&(j===2||j===4))vessel(x,y,angle+(j===2?.79:-.92),length*.52,width*.66,level-1)
    }
    lesion(path,width,.17+.084*level)
  }
  vessel(.794,.602,3.54,.41,.014,2)
  vessel(-.731,.336,-1.37,.415,.013,2)
  vessel(-.446,.856,-.62,.44,.011,2)
  vessel(.352,-.749,1.28,.222,.013,2)
  vessel(-.309,-.09,-2.36,.237,.01,2)
  vessel(.161,.075,-1.72,.173,.008,1)
  for(let n=0;n<76;n++){
    const x=(rand()-.5)*1.48,y=(rand()-.45)*1.76
    const span=.011+.095*rand()**2
    deposit(bruise,x,y,span,.17+.51*rand())
    for(let k=0;k<8;k++){
      const xx=x+span*(rand()-.5),yy=y+span*(rand()-.5)
      const radius=.004+.018*rand()**3
      deposit(cavities,xx,yy,radius,.12+.59*rand())
      deposit(margin,xx+.77*radius,yy-.32*radius,radius,.18)
    }
  }
  for(let j=0;j<W;j++)for(let i=0;i<W;i++){
    const n=j*W+i,x=(i/W-.5)*2,y=(j/W-.5)*2.4+.07
    const a=abs(x),side=x<0?-1:1,pore=cells[n]
    const broad=noise(i,j,39),mottling=noise(i,j,14),coarse=noise(i,j,5)
    const fine=noise(i,j,2),soot=.42*broad+.36*mottling+.22*coarse
    const warp=.019*mottling+.012*coarse+.007*fine
    const u=a+.027*broad+.013*coarse
    const v=y+warp+.011*side
    // Creases collect under the lower lid and retreat towards the temple.
    const dx=u-.338,dy=v-.193-.065*dx
    const orbit=hypot(dx/.259,dy/(dy>0?.193:.162))
    const socket=1-.988*exp(-((orbit/(1.26+.27*soot))**5))
    const trough=.021+1.56*dx*dx+.15*dx+.012*side
    const bag=fall(dx/.224)*fall((v-trough)/.091)
    const fold=fall(dx/.224)*fall((v-trough+.041)/(.014+.008*coarse))
    const blackEye=patch(x,y,side<0?.423:.317,side<0?-.026:.023,.178,.133)
    const ridge=.441+.111*dx-.74*dx*dx+warp
    const brow=fall(dx/.233)*fall((v-ridge)/(.081+.024*mottling))
    const tearDuct=patch(x,v,.144,.129,.072,.118)
    const orbitShade=socket*(1-.83*brow)*(1-.68*bag)*(1-.63*fold)*(1-.57*tearDuct)
      *(1-(side<0?.66:.43)*blackEye)
    const furrow=fall((u-.061-.15*(v-.39))/.016)*fall((v-.483)/.124)
    const creased=fall((v-.637+.32*x*x-.018*x)/.018)*fall((x+.08)/.491)
      +.64*fall((v-.736+.21*x*x+.063*x)/.011)*fall((x-.19)/.292)
    // The alar rim catches light. Nostrils taper into the crease of the cheek.
    const wing=(u-.113)/.067
    const rim=-.169+.018*wing-.016*wing*wing+.005*side
    const nostril=exp(-(wing**4)-((y-rim+.27*warp)/.021)**2)
    const ala=patch(x,y,.131,-.139,.083,.061)
    const alarFold=fall((u-.186+.98*(v+.116)**2)/.022)*fall((v+.141)/.065)
    const bridge=patch(x,v,.102,.056,.053,.155)
    const philtrum=patch(x,v,.012,-.266,.036,.076)
    const noseShade=(1-.992*nostril)*(1-.68*alarFold)*(1-.57*bridge)*(1-.36*philtrum)
    const hollow=patch(x,v,.558,-.235+.31*(a-.51),.174,.14)
    const cheekFold=fall((u-.208+.81*(v+.16)+.41*(v+.16)**2)/.033)*fall((v+.266)/.139)
    const orbitRim=patch(x,v,.472,-.052+.42*(a-.453),.173,.066)
    const mandible=patch(x,v,.444,-.598,.175,.174)
    const lip=v+.447-.12*u*u
    const mouth=fall(lip/.068)*fall((a/.555)**2)
    const dry=abs(noise(i,j*.23,2))*.75+abs(fine)*.49
    const fissure=clamp(cavities[n]+.38*Number(pore<.034+.026*soot))
    const trauma=clamp(bruise[n]+max(0,-soot-.063)*1.74+.12*abs(coarse))
    const weather=clamp(1-.84*fissure-.59*trauma-.23*creased-.49*furrow)
    const pigment=.59+.28*broad+.23*mottling+.138*coarse+.086*fine+.076*(pore-.5)
    const cheek=(1-.81*hollow)*(1-.67*cheekFold)*(1-.39*mandible)
    const clampScar=patch(u,v,.69,.348,.09,.123)+patch(u,v,.641,-.243,.099,.098)
    const crushed=fall((u-.657-.025*side-.018*coarse)/.042)*fall((v+.3)/.32)
    const l=clamp((pigment+.19*orbitRim+.29*margin[n]+.07*ala)*weather*orbitShade*noseShade
      *cheek*(1-mouth*(.41+.36*dry))*(1-.89*clampScar)*(1-.66*crushed))
    const height=clamp(.492+.107*coarse+.115*fine+.126*(pore-.5)-.38*fissure+.39*margin[n]
      -.16*fold-.097*creased-.22*furrow-.17*nostril-.12*cheekFold-.09*dry*mouth)
    const rough=clamp(.72-.18*soot+.105*fine-.22*bag-.24*ala-.17*mouth+.11*trauma-.16*fissure)
    base[n*4]=base[n*4+1]=base[n*4+2]=Math.round(255*l)
    grain[n*4]=Math.round(255*height)
    grain[n*4+1]=Math.round(255*rough)
    grain[n*4+2]=0
    base[n*4+3]=grain[n*4+3]=255
  }
  function map(data:Uint8Array){
    const tex=new DataTexture(data,W,W,RGBAFormat)
    tex.generateMipmaps=true
    tex.magFilter=LinearFilter
    tex.minFilter=LinearMipmapLinearFilter
    tex.needsUpdate=true
    return tex
  }
  const albedo=map(base)
  albedo.magFilter=NearestFilter
  const tissue=map(grain)
  const clean=grain.slice()
  let key=0
  // The same texture carries height, roughness, coagulation and saturation.
  // Rest-space scars move with the skin. Repaint only when a verdict changes.
  function wounds(cuts:number,fresh:number,level:number){
    const mask=cuts+(fresh+1)*16384
    if(mask===key)return
    key=mask
    grain.set(clean)
    const stamp=(x:number,y:number,d:number,wet:number,force:number)=>{
      const x0=W*(.5+.5*x),y0=W*(.5+(y-.07)/2.4),r=d*W/2
      for(let j=Math.floor(y0-r);j<=y0+r;j++)for(let i=Math.floor(x0-r);i<=x0+r;i++){
        const q=((i-x0)**2+1.44*(j-y0)**2)/(r*r)
        if(q>1)continue
        const n=(j*W+i)*4
        const density=clamp(force*(1-q*q)*(.64+.59*cells[n/4]))
        if(density<grain[n+2]/255)continue
        grain[n]=Math.round(clean[n]*(1-.55*density))
        grain[n+1]=Math.round(clean[n+1]*(1-.71*wet*density))
        grain[n+2]=Math.round(density*255)
        grain[n+3]=Math.round(255*wet)
      }
    }
    for(let i=0;i<14;i++){
      if(!(cuts&(1<<i)))continue
      const rand=rng(3117+i*72)
      const wet=i===fresh?1:.16+.03*level
      const f=(i-6.5)/7
      const ox=.492*f,oy=-.448+.096*f*f
      for(let j=0;j<20+6*level;j++){
        const theta=rand()*6.283
        const rad=rand()*(.094+.026*level)
        stamp(ox+cos(theta)*rad,oy+sin(theta)*rad,.003+.011*rand()**3,wet,.52+rand()*.63)
      }
      for(const dir of [-1,1]){
        const x=ox+.014*dir
        const stream=.132+(dir<0?.065+.041*level:.019)*rand()
        for(let j=0;j<36;j++){
          const t=j/35
          const y=oy+dir*t*stream
          const w=.009+(.026+.0044*level)*(1-t)
          const delta=.006*rand()+.005*sin(i*7+t*16)+f*t*.037
          stamp(x+delta,y,w*(.69+.49*rand()),wet,.86+.41*rand())
        }
      }
      if(level>=4 && (i%2===0||level===5)){
        const end=-.722-.175*rand()
        for(let k=0;k<57;k++){
          const t=k/56
          stamp(ox*(1-.39*t)+.013*sin(t*16+i),oy+(end-oy)*t,.008+.01*rand()*(1-t),wet,.87)
        }
      }
    }
    if(level>2)for(const side of [-1,1]){
      const x=side*.294
      for(let k=0;k<29;k++){
        const t=k/28
        const y=.074-.064*(level-1)*t
        stamp(x+side*(.041*t+.006*cos(t*25)),y,.004+.017*(1-t),.81,.94)
      }
    }
    tissue.needsUpdate=true
  }
  return {albedo,grain:tissue,wounds}
}

/** A pair of independently branching capillary beds, anchored to the eyeballs. */
function sclera(){
  const side=128,texels=new Uint8Array(side*side*2*4)
  const rand=rng(391)
  const value=(j:number)=>clamp(Math.round(j),0,255)
  for(let n=0;n<side*side*2;n++){
    const x=(n%side-64)/64,y=(Math.floor(n/(2*side))-64)/64
    const radius=hypot(x,y)
    const v=value(262+rand()*12-radius**2*203)
    texels.set([v,v,v,255],n*4)
  }
  for(const eye of [0,1])for(let i=0;i<78;i++){
    let angle=rand()*6.283
    const limit=.39+.36*rand()
    for(let d=.96;d>limit;d-=.008){
      angle+=(rand()-.5)*.043
      const x=Math.floor(64+64*d*cos(angle))+side*eye
      const y=Math.floor(64+64*d*sin(angle))
      const q=4*(x+y*side*2)
      const v=value(texels[q]*(1-.47*(d-limit)))
      texels.set([v,v,v,255],q)
    }
  }
  const map=new DataTexture(texels,side*2,side,RGBAFormat)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function paintSurface(mesh:SkinnedMesh){
  const pos=mesh.geometry.getAttribute('position')
  const color=new BufferAttribute(new Float32Array(pos.count*3),3)
  const uv=new BufferAttribute(new Float32Array(pos.count*2),2)
  const posterior=mesh.name==='Denti'?new BufferAttribute(new Float32Array(pos.count),1):null
  const jaw=posterior?mesh.skeleton.bones.findIndex(b=>b.name==='Jaw'):-1
  const joints=mesh.geometry.getAttribute('skinIndex')
  const rand=rng(18654)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i)
    uv.setXY(i,.5+.5*x,.5+(y-.07)/2.4)
    let l=1
    if(mesh.name==='Maschera'){
      const temple=patch(x,y,.681,.294,.136,.218)
      l=clamp(.985-.35*temple-.13*rand()-.28*fall((y+.97)/.254))
      if(z<0)l*=.36
    } else if(mesh.name==='Iridi'){
      const a=abs(x)-.338, b=y-.203, radius=hypot(a,b)/.048
      l=(.47+.5*rand())*clamp((.864-radius)*3.4)
    } else if(mesh.name==='Denti'){
      const radial=(x/.506)**2
      const lower=joints.getX(i)===jaw
      const root=abs(y+(lower?.458:.47)-(lower?.019:.102)*radial)
      const recede=lower?.91*smooth((abs(x)-.186)/.164):.68*smooth((abs(x)-.298)/.19)
      posterior!.setX(i,(1-recede)*(lower?.69:1))
      l=clamp(.93-.55*clamp(root/.133)-.19*rand()-.29*abs(x))
    } else if(mesh.name==='Bulbi') {
      uv.setXY(i,(x<0?.25:.75)+.25*(x-Math.sign(x)*.338)/.216,.5+.5*(y-.203)/.216)
      l=.73+.26*clamp((z-.55)*6)
    } else if(mesh.name==='Lingua'){
      l=(.18+.41*clamp((z-.17)*3)+rand()*.19)*(1-.57*fall(x/.031))
    }
    color.setXYZ(i,l,l,l)
  }
  if(mesh.name==='Maschera'){
    const z=mesh.userData.zones
    for(const i of z.cavity)color.setXYZ(i,.004,.004,.004)
    for(const i of z.lips)color.setXYZ(i,.29,.29,.29)
    for(const i of z.rim)color.setXYZ(i,.026,.026,.026)
  }
  if(posterior)mesh.geometry.setAttribute('posterior',posterior)
  mesh.geometry.setAttribute('color',color)
  mesh.geometry.setAttribute('uv',uv)
}

export class FacialMaterials {
  readonly glitch={value:new Vector2()}
  private maps=surfaceMaps()
  private eyes=sclera()
  readonly parts:Record<string,MeshStandardMaterial>={
    Maschera:new MeshStandardMaterial({map:this.maps.albedo,bumpMap:this.maps.grain,bumpScale:.0046,
      roughnessMap:this.maps.grain,roughness:.95,metalness:0,envMapIntensity:.22}),
    Bulbi:new MeshPhysicalMaterial({map:this.eyes,color:0x171717,roughness:.31,clearcoat:.06,
      clearcoatRoughness:.18,ior:1.19,envMapIntensity:.15}),
    Iridi:new MeshStandardMaterial({color:0xaaaaaa,emissive:0xd9d9d9,roughness:.37,envMapIntensity:.13}),
    Pupille:new MeshStandardMaterial({color:0x030303,roughness:.34,envMapIntensity:.22}),
    Denti:new MeshStandardMaterial({color:0xd9d9d9,roughness:.42,emissive:0x171717,envMapIntensity:.54}),
    Gengive:new MeshStandardMaterial({color:0x434343,roughness:.64,envMapIntensity:.16}),
    Lingua:new MeshStandardMaterial({color:0x252525,roughness:.81,envMapIntensity:.07,bumpMap:this.maps.grain,bumpScale:.0011}),
  }
  readonly details=new MeshStandardMaterial({side:DoubleSide,flatShading:true,roughness:.59})
  constructor(){
    const fault=this.glitch
    for(const mat of Object.values(this.parts)){
      mat.side=DoubleSide
      mat.vertexColors=true
      mat.onBeforeCompile=shader=>{
        shader.uniforms.uScar=fault
        shader.vertexShader='uniform vec2 uScar;\n'+shader.vertexShader.replace(
          '#include <project_vertex>',`#include <project_vertex>
          float gate=sin(mvPosition.y*13.+uScar.y)+sin(mvPosition.y*3.1-uScar.y*2.);
          gl_Position.x+=gl_Position.w*.024*uScar.x*step(.91,abs(gate))*sign(gate);`)
      }
    }
    const iris=this.parts.Iridi
    const cornea=iris.onBeforeCompile.bind(iris)
    iris.onBeforeCompile=(shader,renderer)=>{
      cornea(shader,renderer)
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight*=vColor.r*vColor.r;\n#include <opaque_fragment>')
    }
    // The lower arch disappears into the sides of the oral chamber. Shade
    // exposed enamel in the cheek's shadow, including rear-light highlights.
    const teeth=this.parts.Denti
    const enamel=teeth.onBeforeCompile.bind(teeth)
    teeth.onBeforeCompile=(shader,renderer)=>{
      enamel(shader,renderer)
      shader.vertexShader='attribute float posterior; varying float density;\n'+shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n density=posterior;')
      shader.fragmentShader='varying float density;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight*=density;\n#include <opaque_fragment>')
    }
    const skin=this.parts.Maschera
    const base=skin.onBeforeCompile.bind(skin)
    skin.onBeforeCompile=(shader,renderer)=>{
      base(shader,renderer)
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          vec2 exudate=texture2D(roughnessMap,vRoughnessMapUv).ba;
          vec3 blood=vec3(.079+.40*exudate.y,.001,.005);
          diffuseColor.rgb=mix(diffuseColor.rgb,blood,exudate.x);`)
        .replace('#include <opaque_fragment>',`
          // Limit environment and rear-light leakage into the recessed oral lining.
          float occlusion=.079+.921*smoothstep(.03,.52,vColor.r);
          outgoingLight*=occlusion*mix(.24,1.,smoothstep(.004,.124,vColor.r));
          #include <opaque_fragment>`)
    }
    this.details.onBeforeCompile=shader=>{
      shader.uniforms.uScar=fault
      shader.vertexShader='attribute vec2 paint; varying vec2 coat; uniform vec2 uScar;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',`#include <project_vertex>
          coat=paint;
          float gate=sin(mvPosition.y*13.+uScar.y)+sin(mvPosition.y*3.1-uScar.y*2.);
          gl_Position.x+=gl_Position.w*.024*uScar.x*step(.91,abs(gate))*sign(gate);`)
      shader.fragmentShader='varying vec2 coat;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          float tone=abs(coat.x);
          diffuseColor.rgb=coat.x<0.?vec3(tone,.003* tone,.007*tone):vec3(tone);`)
        .replace('#include <roughnessmap_fragment>',`
          float roughnessFactor=coat.y<.5?.71:coat.y<1.5?.24:coat.y<2.5?.145:coat.y<3.5?.64:.106;`)
        .replace('#include <metalnessmap_fragment>',`
          float metalnessFactor=coat.y>.5&&coat.y<1.5?.79:0.;`)
        .replace('#include <emissivemap_fragment>',`
          if(coat.y>4.5)totalEmissiveRadiance+=vec3(.82);
          if(coat.y>1.5 && coat.y<2.5)totalEmissiveRadiance.r+=tone*.035;`)
    }
  }
  wounds(cuts:number,latest:number,level:number){
    this.maps.wounds(cuts,stitch[latest]??-1,level)
  }
  dispose(){
    this.maps.albedo.dispose()
    this.maps.grain.dispose()
    this.eyes.dispose()
    for(const mat of Object.values(this.parts))mat.dispose()
    this.details.dispose()
  }
}
