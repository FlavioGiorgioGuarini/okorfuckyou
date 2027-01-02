import {assetBytes} from '../asset'
import {
  BufferAttribute, DataTexture, DoubleSide, FrontSide, LinearFilter, LinearMipmapLinearFilter, type SkinnedMesh,
  MeshPhysicalMaterial, MeshStandardMaterial, RGBAFormat, Vector2, Vector4, Texture, NoColorSpace,
} from 'three'
import { clamp, rng, smooth } from './ink'
import { sclera } from './sclera'
import { stitch } from './verdict'
import type { ScarFocus } from './faceScore'
import type { WorldState } from '../world'
import type { FacialRig } from './faceRig'
import { approach } from './attack'
import { eyelight,intercept } from './faceLight'

const {sin,cos,hypot,exp,abs,pow,min,max}=Math
const fall=(x:number)=>exp(-x*x)
const patch=(x:number,y:number,a:number,b:number,w:number,h:number)=>fall((abs(x)-a)/w)*fall((y-b)/h)
// Static map generated offline by tools/face-maps.ts. The tiny live texture
// records height, roughness, blood and wetness in the same rest-space UVs.
const W=256
function surfaceMaps(){
  const grain=new Uint8Array(W*W*4)
  const rand=rng(843215),cells=Float32Array.from({length:W*W},rand)
  for(let i=0;i<grain.length;i+=4){grain[i]=127;grain[i+1]=255}
  const clean=grain.slice()
  const tissue=new DataTexture(grain,W,W,RGBAFormat)
  tissue.generateMipmaps=true
  tissue.magFilter=LinearFilter
  tissue.minFilter=LinearMipmapLinearFilter
  tissue.needsUpdate=true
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
    for(let i=0;i<15;i++){
      if(!(cuts&(1<<i)))continue
      const rand=rng(3117+i*72)
      const wet=i===fresh?1:.16+.03*level
      const f=(i-7)/7.5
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
  return {grain:tissue,wounds}
}

function skinResolution(){
  if(typeof window==='undefined')return 512
  return Math.min(window.innerWidth,window.innerHeight)<470||navigator.hardwareConcurrency<=4?512:navigator.maxTouchPoints>1?1024:2048
}
// The reflection has independent facial animation but identical immutable skin.
// Decode one bitmap, upload it once, and retain it until both rigs release it.
const skins=new Map<number,{texture:ReturnType<typeof loadSkin>,users:number}>()
function dermis(size:number){
  let entry=skins.get(size)
  if(!entry)skins.set(size,entry={texture:loadSkin(size),users:0})
  const shared=entry
  shared.users++
  let released=false
  return {...shared.texture,dispose(){
    if(released)return
    released=true
    if(!--shared.users){skins.delete(size);shared.texture.dispose()}
  }}
}
function loadSkin(size:number){
  const legacy=new DataTexture(new Uint8Array([128,193,128,128]),1,1,RGBAFormat)
  legacy.needsUpdate=true
  const uniform:{value:Texture}={value:legacy}
  let closed=false
  const ready=(async()=>{
    if(typeof window==='undefined')return
    const bytes=await assetBytes(import.meta.env.BASE_URL+(size===2048?'art/v5/':'art/v4/')+'derma-'+size+'.png')
    const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
    if(closed){image.close();return}
    const tex=new Texture(image)
    tex.flipY=false
    tex.colorSpace=NoColorSpace
    tex.generateMipmaps=true
    tex.magFilter=LinearFilter
    tex.minFilter=LinearMipmapLinearFilter
    tex.needsUpdate=true
    uniform.value=tex
  })()
  return {uniform,ready,dispose(){
    closed=true
    if(uniform.value!==legacy){
      uniform.value.dispose()
      ;(uniform.value.image as ImageBitmap).close()
    }
    legacy.dispose()
  }}
}

export function paintSurface(mesh:SkinnedMesh){
  const pos=mesh.geometry.getAttribute('position')
  const color=new BufferAttribute(new Float32Array(pos.count*3),3)
  const uv=new BufferAttribute(new Float32Array(pos.count*2),2)
  const posterior=mesh.name==='Denti'?new BufferAttribute(new Float32Array(pos.count),1):null
  const fracture=posterior?new BufferAttribute(new Float32Array(pos.count),1):null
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
      uv.setXY(i,a/.048,b/.048)
      l=(.64+.31*rand())*clamp((.975-radius)*4.2)
    } else if(mesh.name==='Denti'){
      const radial=(x/.506)**2
      const lower=joints.getX(i)===jaw
      const root=abs(y+(lower?.458:.47)-(lower?.019:.102)*radial)
      const recede=lower?.91*smooth((abs(x)-.186)/.164):.68*smooth((abs(x)-.298)/.19)
      posterior!.setX(i,(1-recede)*(lower?.63:1))
      // Upper central incisor. Keep a jagged oblique wedge missing after S3.
      if(!lower&&x>.001&&x<.061&&y<-.388)
        fracture!.setX(i,smooth((-.388-y)/.083)*(.014+.056*smooth((x-.013)/.03)))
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
    const mouth=mesh.userData.anchors
    const outer=new Set<number>([...mouth.LipTop,...mouth.LipBottom,...mouth.Upper,...mouth.Lower])
    // The exported lips include an inward roll behind the red margin.
    // Keep an independent depth field as the jaw changes the colour map.
    const lining=new BufferAttribute(new Float32Array(pos.count),1)
    for(const i of z.cavity){
      color.setXYZ(i,.004,.004,.004)
      lining.setX(i,1)
    }
    for(const i of z.lips){
      const visible=outer.has(i)
      const l=visible?.232:.124
      color.setXYZ(i,l,l,l)
      lining.setX(i,visible?.193:1)
    }
    mesh.geometry.setAttribute('lining',lining)
    for(const i of z.rim)color.setXYZ(i,.026,.026,.026)
  }
  if(posterior&&fracture){mesh.geometry.setAttribute('posterior',posterior);mesh.geometry.setAttribute('fracture',fracture)}
  mesh.geometry.setAttribute('color',color)
  mesh.geometry.setAttribute('uv',uv)
}

// Move the local tissue directly, before perspective and depth testing. The
// previous and current outlines are interpolated analytically, without a stale
// framebuffer surviving a resize, camera cut or context restoration.
const vertexHead=`
uniform vec2 uScar;
uniform vec4 uPatch,uAct;
varying float vRepair;
`
const tissueMotion=`
  vRepair=0.;
  if(uScar.x>0.001||uAct.y>0.001){
    vec2 loc=(mix(position.xy,transformed.xy,.59)-uPatch.xy)/uPatch.zw;
    float zone=(1.-smoothstep(.48,1.,dot(loc,loc)))*smoothstep(.04,.31,position.z);
    float style=uAct.x;
    float strain=clamp(2.7*uAct.w,0.,1.);
    float x=loc.x,y=loc.y;
    float bands=floor((y+1.)*7.);
    float ghost=sin(bands*1.72+uScar.y*.38);
    vec2 delta=vec2(0.);
    if(style<.5) delta.x=sign(cos(x*6.3))*(.089+.025*ghost);
    else if(style<1.5) delta.y=.163*(1.-smoothstep(.29,.83,abs(x-y*.32)));
    else if(style<2.5) delta.y=-.183*smoothstep(-.71,.76,-y);
    else if(style<3.5) delta.y=-sign(y)*.089*(1.-strain*.7);
    else if(style<4.5) delta.x=.083*sin(8.*y-uScar.y*.27);
    else if(style<5.5) delta=vec2(.073*ghost,.066)*step(.21,abs(ghost))*smoothstep(strain-.21,strain+.16,abs(x));
    else if(style<6.5)delta=vec2(.068*sign(ghost),-.062);
    else if(style<7.5)delta.y=.088*sign(y)*(.57+.43*ghost);
    else if(style<8.5)delta=vec2(.099,-.041*sign(ghost))*smoothstep(strain-.41,strain+.19,x+.36);
    else if(style<9.5)delta.x=.115*(step(x,0.)-smoothstep(.24,.73,strain));
    else if(style<10.5)delta.y=.178*smoothstep(.69,.93,1.-x*x);
    else if(style<11.5)delta.x=-.14*step(abs(y),.54);
    else if(style<12.5)delta.x=.113*sign(cos(8.*x))*smoothstep(-.97,.087,abs(x)-.29);
    else delta.y=.148*sign(y)*step(abs(x),.87)*(1.-.55*strain);
    transformed.xy+=.68*zone*uScar.x*uAct.z*delta;
    float fine=1.-smoothstep(.013,.082,abs(x+.049*sin(24.*y)));
    vRepair=zone*(uAct.y*(.22+.78*fine)+uScar.x*(.52+.42*ghost));
  }
`
function disturb(shader:import('three').WebGLProgramParametersWithUniforms,
                 patch:{value:Vector4},act:{value:Vector4},scar:{value:Vector2}){
  shader.uniforms.uScar=scar
  shader.uniforms.uPatch=patch
  shader.uniforms.uAct=act
  shader.vertexShader=vertexHead+shader.vertexShader.replace('#include <project_vertex>',tissueMotion+'\n#include <project_vertex>')
  shader.fragmentShader='varying float vRepair;\n'+shader.fragmentShader
    .replace('#include <dithering_fragment>', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.41),.41*vRepair);\n#include <dithering_fragment>')
}

export class FacialMaterials {
  readonly glitch={value:new Vector2()}
  private readonly lidL={value:new Vector4()}
  private readonly lidR={value:new Vector4()}
  private readonly rods={value:new Vector4()}
  private readonly chip={value:0}
  private readonly patch={value:new Vector4(0,0,1,1)}
  private readonly gesture={value:new Vector4()}
  private readonly dermis:ReturnType<typeof dermis>
  get skinTexture(){return this.dermis.uniform.value}
  readonly ready:Promise<void>
  private maps=surfaceMaps()
  private eyes=sclera()
  readonly parts:Record<string,MeshStandardMaterial>={
    Maschera:new MeshStandardMaterial({normalMap:this.maps.grain,
      roughnessMap:this.maps.grain,roughness:.95,metalness:0,envMapIntensity:.22}),
    Bulbi:new MeshPhysicalMaterial({map:this.eyes,color:0x686868,roughness:.21,clearcoat:.33,
      clearcoatRoughness:.18,ior:1.19,envMapIntensity:.17}),
    Iridi:new MeshStandardMaterial({color:0xc2c2c2,emissive:0x333333,roughness:.59,envMapIntensity:.13}),
    Pupille:new MeshStandardMaterial({color:0x050505,roughness:.71,envMapIntensity:.025}),
    Cornee:new MeshPhysicalMaterial({color:0x101010,roughness:.128,ior:1.376,clearcoat:.32,
      clearcoatRoughness:.094,envMapIntensity:.36,transparent:true,opacity:.073,depthWrite:false}),
    Denti:new MeshStandardMaterial({color:0xc9c9c9,roughness:.481,emissive:0x161616,envMapIntensity:.42}),
    Gengive:new MeshStandardMaterial({color:0x525252,emissive:0x090909,roughness:.58,envMapIntensity:.19}),
    Lingua:new MeshStandardMaterial({color:0x383838,roughness:.53,envMapIntensity:.07,bumpMap:this.maps.grain,bumpScale:.0011}),
  }
  readonly details=new MeshStandardMaterial({side:DoubleSide,flatShading:true,roughness:.59})
  constructor(size=skinResolution()){
    this.dermis=dermis(size)
    this.ready=this.dermis.ready
    const fault=this.glitch
    for(const mat of Object.values(this.parts)){
      mat.side=DoubleSide
      mat.vertexColors=true
      mat.onBeforeCompile=shader=>disturb(shader,this.patch,this.gesture,fault)
    }
    // A convex refractive interface with angle-dependent reflectance.
    // Use the physical material's lamp and environment response. No fixed glint.
    const cap=this.parts.Cornee
    cap.side=FrontSide
    cap.vertexColors=false
    const baseCap=cap.onBeforeCompile.bind(cap)
    cap.onBeforeCompile=(shader,renderer)=>{
      baseCap(shader,renderer)
      shader.vertexShader='attribute float limbus; varying float vLimbus;\n'+shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLimbus=limbus;')
      shader.fragmentShader='varying float vLimbus;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>', `
          vec3 fromEye=normalize(vViewPosition);
          float angle=1.-clamp(dot(normal,fromEye),0.,1.);
          float rim=pow(angle,5.);
          float flux=dot(outgoingLight,vec3(.333333));
          float edgeFade=1.-smoothstep(.76,1.,vLimbus);
          diffuseColor.a=edgeFade*clamp(.05+.6*rim+.53*flux,.05,.79);
          outgoingLight=outgoingLight/(1.+.67*outgoingLight);
          #include <opaque_fragment>`)
    }
    const iris=this.parts.Iridi
    const cornea=iris.onBeforeCompile.bind(iris)
    iris.onBeforeCompile=(shader,renderer)=>{
      cornea(shader,renderer)
      shader.vertexShader='varying vec2 irisCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n irisCoord=uv;')
      shader.fragmentShader='varying vec2 irisCoord;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>', `
          float radius=length(irisCoord);
          float angle=atan(irisCoord.y,irisCoord.x);
          // Pigment breaks around the collarette, then fades into the limbus.
          // Keep the irregularity in iris space as the globe moves.
          float warp=sin(angle*7.+radius*2.7)+.42*cos(angle*15.-radius*4.);
          float split=sin(57.*angle+2.7*sin(angle*14.)+radius*7.+warp);
          float leaf=sin(angle*128.+split*2.+3.*sin(12.*radius));
          float fine=1.-smoothstep(.012,.036,length(fwidth(irisCoord)));
          float spokes=.78+.18*split+.14*warp+.127*leaf*fine;
          float band=radius-.533-.051*warp-.026*split;
          float collarette=.41*exp(-abs(band)*52.);
          float pits=smoothstep(.41,.89,sin(23.*angle+2.*warp+split));
          float crypt=exp(-92.*(band-.06)*(band-.06))*pits;
          float fibres=spokes+collarette-.36*crypt;
          outgoingLight*=vColor.r*max(.17,fibres)*(1.-.64*smoothstep(.69,.98,radius+.025*warp));
          #include <opaque_fragment>`)
    }
    // The lower arch disappears into the sides of the oral chamber. Shade
    // exposed enamel in the cheek's shadow, including rear-light highlights.
    const teeth=this.parts.Denti
    const enamel=teeth.onBeforeCompile.bind(teeth)
    teeth.onBeforeCompile=(shader,renderer)=>{
      enamel(shader,renderer)
      shader.uniforms.uChipped=this.chip
      shader.vertexShader='attribute float posterior; attribute float fracture; varying float density; uniform float uChipped;\n'+shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n density=posterior; transformed.y+=uChipped*fracture;')
      shader.fragmentShader='varying float density;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight*=density;\n#include <opaque_fragment>')
    }
    const skin=this.parts.Maschera
    const base=skin.onBeforeCompile.bind(skin)
    skin.onBeforeCompile=(shader,renderer)=>{
      base(shader,renderer)
      shader.uniforms.uSkinData=this.dermis.uniform
      shader.vertexShader='attribute float compression,lining; varying float vLoad,vFront,vLining;\n'+shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoad=compression; vLining=lining; vFront=smoothstep(.02,.23,position.z);')
      shader.fragmentShader='uniform sampler2D uSkinData; varying float vLoad,vFront,vLining;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          vec4 dermal=texture2D(uSkinData,vRoughnessMapUv);
          vec4 weeping=texture2D(roughnessMap,vRoughnessMapUv);
          float liveSkin=smoothstep(.22,.62,vColor.r);
          float pinching=smoothstep(.19,.93,vLoad)*liveSkin;
          float roughnessFactor=mix(roughness*dermal.g*weeping.g,.287,pinching);
          float blanch=dermal.r+pinching*(.33+.21*dermal.r);
          diffuseColor.rgb*=blanch;
          vec2 exudate=weeping.ba*vFront;
          float freshBlood=smoothstep(.34,.96,exudate.y);
          vec3 blood=vec3(.056+.33*freshBlood,.0006,.002);
          roughnessFactor=mix(roughnessFactor,mix(.765,.113,freshBlood),exudate.x);
          diffuseColor.rgb=mix(diffuseColor.rgb,blood,exudate.x);
          roughnessFactor=max(roughnessFactor,.54*vLining);`)
        .replace('#include <normal_fragment_maps>',`
          vec2 gradient=(dermal.ba*255.-128.)/127.;
          gradient*=mix(.67,1.,smoothstep(.1,.5,vColor.r))*(1.-.56*pinching);
          vec3 underLoad=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
          float forwardFace=dot(underLoad,normal)<0.?-1.:1.;
          normal=normalize(tbn*vec3(gradient,sqrt(max(.12,1.-dot(gradient,gradient)))));
          normal=normalize(mix(normal,forwardFace*underLoad,.44*pinching));`)
        .replace('#include <opaque_fragment>',`
          // Limit environment and rear-light leakage into the recessed oral lining.
          float liningDepth=smoothstep(.0,.21,vLining);
          float occlusion=.079+.921*smoothstep(.03,.52,vColor.r);
          outgoingLight*=occlusion*mix(.24,1.,smoothstep(.004,.124,vColor.r));
          // The far rim receives light from the service door. Keep the
          // grazing edge legible without reproducing a white bar over the teeth.
          outgoingLight=mix(outgoingLight/(1.+3.*outgoingLight),outgoingLight,smoothstep(.292,.6,vColor.r));
          vec3 shaded=outgoingLight/(1.+(gl_FrontFacing?28.:59.)*outgoingLight);
          float liningWet=weeping.g*.41+.71*dermal.r;
          outgoingLight=mix(outgoingLight,shaded*liningWet,liningDepth);
          #include <opaque_fragment>`)
    }
    this.details.onBeforeCompile=shader=>{
      disturb(shader,this.patch,this.gesture,fault)
      shader.vertexShader='attribute vec2 paint; varying vec2 coat;\n'+shader.vertexShader.replace(
        '#include <project_vertex>', 'coat=paint;\n#include <project_vertex>')
      shader.fragmentShader='varying vec2 coat;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          float tone=abs(coat.x);
          bool margin=coat.y>=8. && coat.y<10.;
          bool meniscus=coat.y>=10. && coat.y<11.;
          if(margin){
            // A shaded groove between skin and globe. Keep the two
            // corners recessed even when the head turns into the key.
            float u=coat.x, depth=fract(coat.y)/.875;
            float pocket=sin(3.141593*u);
            float ridge=depth-.62+.041*sin(39.*u)+.016*sin(128.*u);
            float line=exp(-ridge*ridge*46.);
            float crease=exp(-38.*(depth-.18)*(depth-.18));
            float glands=pow(.5+.5*cos(143.*u+1.6*sin(49.*u)),5.);
            tone=(coat.y>=9.?.024:.065)*(.28+.72*pocket)*
              (.66-.4*crease+line*(.66-.32*glands));
          }
          if(coat.y>=12.){
            float d=fract(coat.y)/.875;
            float depth=coat.y<13.?d:1.-d;
            float weight=sin(3.141593*coat.x);
            float crease=.44+.18*cos(coat.x*31.-.56*d);
            tone=.018+weight*depth*(.053+.021*crease);
          }
          diffuseColor.rgb=coat.x<0.?vec3(tone,.003* tone,.007*tone):vec3(tone);`)
        .replace('#include <roughnessmap_fragment>',`
          float roughnessFactor=coat.y>=12.?.66:margin?.58:meniscus?.243:coat.y>=11.?.39:coat.y<.5?.71:coat.y<1.5?.24:coat.y<2.5?.145:coat.y<3.5?.64:coat.y<5.5?.106:coat.y>6.5?.164:.43;`)
        .replace('#include <metalnessmap_fragment>',`
          float metalnessFactor=coat.y>.5&&coat.y<1.5?.79:0.;`)
        .replace('#include <emissivemap_fragment>',`
          if(coat.y>6.5 && coat.y<7.5){
            float wetEdge=1.-abs(dot(normal,normalize(vViewPosition)));
            totalEmissiveRadiance+=vec3(.078+.109*wetEdge*wetEdge);
          }
          if(coat.y>4.5&&coat.y<5.5)totalEmissiveRadiance+=vec3(.159);
          if(coat.y>1.5 && coat.y<2.5)totalEmissiveRadiance.r+=tone*.035;`)
        .replace('#include <opaque_fragment>',`
          if(margin || coat.y>=10.){
            float ceiling=meniscus?.51:margin?.078:coat.y>=12.?.042:.112;
            outgoingLight=outgoingLight/(1.+outgoingLight/ceiling);
          }
          #include <opaque_fragment>`)
    }
    for(const mat of [this.parts.Bulbi,this.parts.Pupille,iris,cap,this.details,skin]){
      const previous=mat.onBeforeCompile.bind(mat)
      const eye=mat!==this.details&&mat!==skin
      const program=mat.customProgramCacheKey()
      mat.customProgramCacheKey=()=>program+' / local-light / '+Number(eye)
      mat.onBeforeCompile=(shader,renderer)=>{
        previous(shader,renderer)
        if(eye)eyelight(shader,this.lidL,this.lidR)
        intercept(shader,this.rods)
      }
    }
  }
  illumination(rig:FacialRig,s:WorldState){
    const e=s.event
    if(e?.kind==='eye'){
      const {u,reach}=approach(e)
      this.rods.value.set(reach*(e.reduced?.56:1),reach*(e.reduced?.035:.092),1.3*smooth((u-.29)/.95),reach)
    }else this.rods.value.set(0,0,0,0)
    for(const tag of ['L','R']){
      const high=rig.at('EyeHigh'+tag,.5)
      const low=rig.at('EyeLow'+tag,.5)
      const edge=rig.curve('EyeLow'+tag)
      const left=tag==='L'
      const first=edge[0][1],last=edge[edge.length-1][1]
      ;(left?this.lidL:this.lidR).value.set(high[1],low[1],left?last:first,left?first:last)
    }
  }
  scarFocus(focus:ScarFocus){
    this.patch.value.fromArray(focus.region)
    this.gesture.value.set(focus.style,focus.heal,focus.traction,focus.age)
    this.chip.value=Number(focus.chip)
  }
  wounds(cuts:number,latest:number,level:number){
    this.maps.wounds(cuts,stitch[latest]??-1,level)
  }
  dispose(){
    this.dermis.dispose()
    this.maps.grain.dispose()
    this.eyes.dispose()
    for(const mat of Object.values(this.parts))mat.dispose()
    this.details.dispose()
  }
}
