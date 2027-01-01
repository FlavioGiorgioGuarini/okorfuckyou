import {
 AmbientLight,DirectionalLight,Group,Mesh,MeshStandardMaterial,
 ShaderMaterial,TextureLoader,Texture,Vector3,SphereGeometry,type Object3D,type SkinnedMesh
} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {performance as acting,type Frame} from './almaPose'
import {smooth} from './ink'

/** Fit the nape under the wet locks, leaving the skin and jaw morphs intact.
 * The existing 72 by 20 UV patch has its own weights on Alma_locks, so the
 * hair still trails the head in profile without exposing the rear of the cap. */
function nape(mesh:Mesh){
  const {uv,position:p,normal:n}=mesh.geometry.attributes
  const stride=73
  let base=-1
  for(let i=0;i<uv.count-stride*21;i++){
    if(uv.getX(i)===0&&uv.getY(i)===0&&Math.abs(uv.getX(i+1)*72-1)<.01&&Math.abs(uv.getY(i+stride)*20-1)<.01){
      base=i
      break
    }
  }
  if(base<0)return
  for(let j=0;j<=20;j++)for(let i=0;i<=72;i++){
    const k=base+j*stride+i,f=(i-36)/36,t=j/20
    const part=smooth((Math.abs(f)-.13)/.84)
    const sweep=smooth((f-.52)/.48)
    const lock=.0024*Math.sin(f*45-3*t)+.0018*Math.sin(f*71+4.4*t)
    const extra=part*(.0056*(1-t)+.0031+lock)
    const top=.009*smooth((.31-t)/.31)
    const edge=.018*smooth((t-.72)/.28)*Math.sin(17*f+2.56)
    p.setXYZ(k,p.getX(k)+Math.sign(f)*extra,p.getY(k)+top+edge,
      p.getZ(k)+.016*sweep*(1-.41*t)-.0047*(1-part))
  }
  const tangent=new Vector3(),slope=new Vector3(),a=new Vector3(),b=new Vector3()
  for(let j=0;j<=20;j++)for(let i=0;i<=72;i++){
    const k=base+j*stride+i
    tangent.subVectors(a.fromBufferAttribute(p,k+Number(i<72)),b.fromBufferAttribute(p,k-Number(i>0)))
    slope.subVectors(a.fromBufferAttribute(p,k+stride*Number(j<20)),b.fromBufferAttribute(p,k-stride*Number(j>0)))
    tangent.cross(slope).normalize()
    n.setXYZ(k,tangent.x,tangent.y,tangent.z)
  }
  p.needsUpdate=n.needsUpdate=true
  mesh.geometry.computeBoundingSphere()
}

// The orbit is cut out of the cranium. Each sphere has its own optical axis.
// The iris sits behind the specular surface and is shaded by the upper lid.
function cornea(){
  return new ShaderMaterial({
    uniforms:{moisture:{value:0},pupil:{value:1}},
    vertexShader:`
      varying vec3 local,n,view,optical;
      void main(){
        local=normal; n=normalMatrix*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        view=-p.xyz;
        optical=vec3(dot(view,modelViewMatrix[0].xyz),dot(view,modelViewMatrix[1].xyz),dot(view,modelViewMatrix[2].xyz));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 local,n,view,optical;
      uniform float moisture,pupil;
      void main(){
        vec3 N=normalize(n),V=normalize(view),L=normalize(vec3(-.51,.25,.6));
        // Intersect the refracted view with the submerged iris.
        vec3 surface=normalize(local);
        vec3 ray=refract(-normalize(optical),surface,.751);
        float depth=clamp((surface.z-.906)/max(.18,-ray.z),0.,.175);
        vec2 st=surface.xy+depth*ray.xy;
        float r=length(st)*1.038,a=atan(st.y,st.x);
        float fibre=sin(a*39.+4.8*r)*sin(a*92.-9.6*r)+.65*cos(a*71.);
        float iris=.074+.019*fibre+.041*smoothstep(-.21,.23,-st.y);
        iris=mix(.003,iris,smoothstep(.156*pupil,.18*pupil,r));
        iris*=1.-.84*smoothstep(.32,.377,r);
        float vein=sin(st.x*42.+sin(st.y*13.)*2.+3.*sin(st.y*5.));
        float sclera=.187-.126*smoothstep(.39,.91,r)-.016*max(0.,vein);
        float value=mix(iris,sclera,smoothstep(.365,.396,r));
        float shade=.43+.57*smoothstep(-.21,.83,dot(N,L));
        float shadow=1.-.79*smoothstep(-.044,.23,N.y)-.27*smoothstep(.104,.32,-N.y);
        vec3 H=normalize(V+L);
        float sheen=pow(max(0.,dot(H,N)),97.);
        float source=pow(max(0.,dot(H,N)),566.);
        float catchlight=pow(max(0.,dot(N,normalize(V+vec3(.69,-.21,.87)))),468.);
        gl_FragColor=vec4(vec3(value*shade*shadow+(.051+.058*moisture)*sheen+.61*source+.071*catchlight),1.);
        #include <colorspace_fragment>
      }`
  })
}
// Working in bind space (millimetres), so the lower-lid stains and
// expression lines follow the cheek as the jaw opens. Separate oil and
// pigment maps prevent a wet reflection from painting over the skin.
const skinDetail=`
  varying vec2 skinUV;
  varying vec3 faceMM;
  uniform sampler2D almaSurface;
  float softLine(float x,float w){return exp(-x*x/(w*w));}
  float facialPatch(vec2 p,vec2 size){vec2 q=p/size;return exp(-dot(q,q));}
  float cell(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float grainAt(vec2 p){
    vec2 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(cell(i),cell(i+vec2(1.,0.)),u.x),
      mix(cell(i+vec2(0.,1.)),cell(i+1.),u.x),u.y)-.5;
  }
`
function pores(material:MeshStandardMaterial,derma:Texture){
  material.onBeforeCompile=shader=>{
    shader.uniforms.almaSurface={value:derma}
    shader.vertexShader='varying vec2 skinUV; varying vec3 faceMM;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n skinUV=uv; faceMM=position*1000.;')
    shader.fragmentShader=skinDetail+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 grain=texture2D(almaSurface,skinUV).rgb;
        float wet=1.-smoothstep(.062,.092,length((skinUV-vec2(.5,.2))*vec2(.97,2.1)));
        vec2 p=faceMM.xy;
        float x=abs(p.x),y=p.y;
        float asym=sign(p.x);
        float coarse=grainAt(p*.123);
        float mid=grainAt(p*.49);
        float fine=grainAt(p*2.13);
        float front=smoothstep(18.,52.,faceMM.z);
        vec2 side=vec2(x,y);
        float socket=facialPatch(side-vec2(30.,-.5),vec2(19.,11.3));
        float waterline=softLine(y+5.9-.008*(x-28.)*(x-28.)-.23*asym,.72)*softLine(x-30.,16.);
        float lower=softLine(y+9.4-.012*(x-31.)*(x-31.)+.54*asym+mid*.48,1.51)*softLine(x-31.,14.1);
        float upper=softLine(y-7.+.015*(x-31.)*(x-31.)+.31*asym,.65)*softLine(x-32.,14.8);
        float brow=y-14.4-3.1*softLine(x-36.,11.)+2.*softLine(x-51.,8.)-.6*asym;
        float hair=softLine(brow+.41*mid,2.1)*softLine(x-31.,17.)*
           (.78+.17*sin(7.*brow-3.5*x+3.*mid)+.2*fine);
        float furrow=softLine(x-3.76-.12*(y-19.)-coarse*.85,1.06)*softLine(y-18.,9.);
        float fold=softLine(x-15.+.44*(y+36.)+mid*.78,1.41)*softLine(y+46.,10.);
        float lip=facialPatch(side-vec2(0.,-56.),vec2(22.,6.4));
        float rivulet=x-25.6-asym*4.4+.12*(y+9.)+1.6*sin(.129*y+asym)+coarse;
        float run=softLine(rivulet,1.04)*softLine(y+18.7,12.5)*smoothstep(4.,8.,-y);
        float smudge=facialPatch(vec2(x-30.-asym,y+11.),vec2(14.,8.5))*(.29+mid*.18);
        float pigment=.95+.26*coarse+.26*mid+.19*fine+.27*(grain.b-.5);
        pigment*=1.-min(.82,.48*socket+.54*waterline+.26*lower+.54*upper+smudge);
        pigment*=1.-min(.88,hair+.35*furrow+.39*fold+.32*lip+.28*run);
        diffuseColor.rgb*=mix(1.,clamp(pigment,.044,1.45),front);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float damp=1.-smoothstep(.067,.126,length((skinUV-vec2(.5,.46))*vec2(.84,.72)));roughnessFactor=clamp(.78-.15*grain.b-.26*wet-.135*damp-.37*run-.18*waterline+.092*mid,.196,.87);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 pore=vec3((grain.rg-.5)*vec2(.46,-.49)+vec2(fine,mid)*.059,1.);
        normal=normalize(normal+vec3(pore.xy,0.));`)
  }
}

export class AlmaRig extends Group{
  readonly ready:Promise<void>
  private head?:Group
  private jaw?:Object3D
  private locks?:Object3D
  private morphs:Mesh[]=[]
  private eyes:Mesh[]=[]
  private skin?:SkinnedMesh
  private drop=new Mesh(new SphereGeometry(1,12,10),new MeshStandardMaterial({
    roughness:.122,metalness:.13,color:0xc2c2c2,transparent:true,opacity:.56,depthWrite:false
  }))
  dermis?:Texture
  private direction=new Vector3()
  private sampleA=new Vector3()
  private sampleB=new Vector3()
  private sampleC=new Vector3()
  private disposed=false
  constructor(){
    super()
    const light=(power:number,x:number,y:number,z:number)=>{
      const l=new DirectionalLight(0xffffff,power)
      l.position.set(x,y,z)
      this.add(l)
    }
    light(3.16,-.87,.71,.46)
    light(.226,.34,-.81,.42)
    light(2.23,.7,.41,-.54)
    this.add(new AmbientLight(0xffffff,.148))
    this.ready=typeof window==='undefined'?Promise.resolve():this.load()
  }
  private async load(){
    const base=import.meta.env.BASE_URL+'art/alma/'
    const [gltf,tex]=await Promise.all([
      new GLTFLoader().loadAsync(base+'alma.glb'),
      new TextureLoader().loadAsync(base+'alma-derma.webp')
    ])
    if(this.disposed){
      tex.dispose()
      gltf.scene.traverse(node=>{const n=node as Mesh;if(n.isMesh){n.geometry.dispose();for(const m of Array.isArray(n.material)?n.material:[n.material])m.dispose()}})
      return
    }
    this.dermis=tex;tex.flipY=false
    const model=this.head=gltf.scene
    this.jaw=model.getObjectByName('Alma_jaw')
    this.locks=model.getObjectByName('Alma_locks')
    model.traverse(node=>{
      const n=node as Mesh
      if(!n.isMesh||Array.isArray(n.material))return
      n.frustumCulled=false
      if(n.morphTargetDictionary)this.morphs.push(n)
      if(n.name==='Alma_hair')nape(n)
      if(n.name==='Alma_skin'){
        this.skin=n as SkinnedMesh
        pores(n.material as MeshStandardMaterial,tex)
      }
      if(n.name.startsWith('Alma_eye_')){
        n.material.dispose()
        n.material=cornea()
        this.eyes.push(n)
      }
    })
    model.scale.setScalar(3.92)
    model.add(this.drop)
    this.add(model)
  }
  draw(c:Frame){
    const model=this.head
    if(!model||!this.jaw||!this.locks)return
    const a=acting(c)
    model.position.set(c.faceX,c.faceY+.014*(1-c.settle)-.017*a.recoil,
      c.glassZ-.563-.104*a.recoil-.052*smooth((c.t-.79)/1.73)+.01*c.breath)
    model.rotation.set(a.pitch,a.yaw,a.roll,'YXZ')
    this.jaw.rotation.x=a.jaw
    this.locks.rotation.set(-a.hair,.47*a.hair,.64*a.hair)
    for(const n of this.morphs){
      for(const [name,v] of Object.entries(a.forms))n.morphTargetInfluences![n.morphTargetDictionary![name]]=v
    }
    const q=smooth((c.t-.59)/3.48)
    this.drop.visible=c.t>.6&&c.t<4.2
    if(this.drop.visible&&this.skin){
      const skin=this.skin
      this.updateWorldMatrix(true,false)
      model.updateMatrixWorld(true)
      const path=skin.userData.channel
      const x=q*(path.length-1)
      const i=Math.min(Math.floor(x),path.length-2)
      const sample=([idx,k]:[number,number],out:Vector3)=>skin.getVertexPosition(idx,out)
        .lerp(skin.getVertexPosition(idx+1,this.sampleC),k)
      this.drop.position.copy(sample(path[i],this.sampleA)).lerp(sample(path[i+1],this.sampleB),x-i)
      this.drop.position.z+=.00063
      const r=.00131*smooth((c.t-.59)/.53)*(1-smooth((c.t-3.89)/.32))
      this.drop.scale.set(r,r*2.35,.76*r)
    }
    for(const eye of this.eyes){
      const look=this.direction.set(0,0,1).sub(model.position).applyQuaternion(model.quaternion.clone().invert())
      look.divideScalar(model.scale.x).sub(eye.position).normalize()
      eye.rotation.set(-Math.asin(look.y)-a.gazeY,Math.atan2(look.x,look.z)+a.gazeX,0,'YXZ')
      const u=(eye.material as ShaderMaterial).uniforms
      u.moisture.value=c.recognition
      u.pupil.value=1.17-.26*c.recognition
    }
  }
  dispose(){
    this.disposed=true
    if(!this.head){
      this.drop.geometry.dispose()
      this.drop.material.dispose()
    }
    this.skin?.skeleton.dispose()
    this.dermis?.dispose()
  }
}
