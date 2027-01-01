import {
  BufferAttribute, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh,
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
  const noise=(x:number,y:number,scale:number)=>cells[Math.floor(x/scale)+W*Math.floor(y/scale)]
  for(let j=0;j<W;j++)for(let i=0;i<W;i++){
    const n=j*W+i,x=(i/W-.5)*2,y=(j/W-.5)*2.4+.07
    const a=abs(x), pore=cells[n],rift=sin(36*x+11*y)*sin(28*y-7*x)
    const soot=.22*noise(i,j,7)+.21*noise(i,j,3)+.29*noise(i,j,2)+.28*pore
    const field=sin(x*17+2*cos(y*14))*cos(y*8+.4*sin(x*22))
    const fold=pow(max(0,cos((y+.23*x*x+.014*rift)*83)),11)*patch(x,y,0,.688,.487,.157)
    const brow=patch(x,y,.346,.422+.19*(a-.341)+.016*cos(11*x),.245,.062+soot*.037)
    const nostril=patch(x,y,.114,-.168-.17*(a-.095),.071,.022)
    const orbit=hypot((a-.337)/.271,(y-.2)/.178)
    const lid=.023+.977*(1-exp(-((orbit/(1.37+.077*rift))**6)))
    const pit=patch(x,y,.359,.137-.071*sin(x*37),.173,.137)
    const crease=patch(x,y,.438,.026+.048*sin(a*13)+.017*rift,.142,.058)
    const hollow=patch(x,y,.562,-.227,.146,.114)
    const weather=1-.46*max(0,(.38-soot)*2)-.32*Number(pore<.047)-.44*fold
    const vein=pow(max(0,sin(x*13+y*6+sin(y*14)*.6+.033*rift)),111)
    const l=clamp((.69+.11*field+.16*soot-.082*vein)*weather*lid
      *(1-.69*hollow)*(1-.938*brow)*(1-.981*nostril)*(1-.58*pit)*(1-.81*crease))
    const height=clamp(.36+.26*soot+.08*pore-.11*fold-.21*Number(pore<.047)+.08*vein)
    const rough=clamp(.69+.19*(.5-soot)-.13*fall(orbit/.81)-.14*patch(x,y,0,-.116,.17,.137))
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

export function paintSurface(mesh:Mesh){
  const pos=mesh.geometry.getAttribute('position')
  const color=new BufferAttribute(new Float32Array(pos.count*3),3)
  const uv=new BufferAttribute(new Float32Array(pos.count*2),2)
  const posterior=mesh.name==='Denti'?new BufferAttribute(new Float32Array(pos.count),1):null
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
      const a=abs(x)-.338, b=y-.203, radius=hypot(a,b)/.076
      l=(.014+.108*rand())*clamp((1-radius)*2.12)
    } else if(mesh.name==='Denti'){
      const radial=(x/.506)**2
      const lower=y<-.455+.06*radial
      const root=abs(y+.455-(lower?.019:.102)*radial)
      posterior!.setX(i,lower?1-.996*smooth((abs(x)-.161)/.097):1)
      l=clamp(1.05-.5*clamp(root/.133)-.13*rand()-.29*abs(x))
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
    Maschera:new MeshStandardMaterial({map:this.maps.albedo,bumpMap:this.maps.grain,bumpScale:.0018,
      roughnessMap:this.maps.grain,roughness:.97,metalness:0,envMapIntensity:.35}),
    Bulbi:new MeshPhysicalMaterial({map:this.eyes,color:0xf9f9f9,roughness:.149,clearcoat:.37,
      clearcoatRoughness:.09,ior:1.376,emissive:0x232323,envMapIntensity:1.3}),
    Iridi:new MeshPhysicalMaterial({color:0xededed,clearcoat:.77,roughness:.3,ior:1.376,envMapIntensity:.72}),
    Pupille:new MeshStandardMaterial({color:0x030303,roughness:.143,envMapIntensity:.55}),
    Denti:new MeshStandardMaterial({color:0xf6f6f6,roughness:.34,emissive:0x303030,envMapIntensity:.79}),
    Gengive:new MeshStandardMaterial({color:0x686868,roughness:.31,envMapIntensity:.53}),
    Lingua:new MeshStandardMaterial({color:0x353535,roughness:.68,envMapIntensity:.22,bumpMap:this.maps.grain,bumpScale:.0011}),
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
          outgoingLight*=occlusion;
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
