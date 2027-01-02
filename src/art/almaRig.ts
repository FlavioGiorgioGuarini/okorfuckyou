import {sceneAsset,textureAsset} from '../asset'
import {decodeMap} from '../textureWarmup'
import {
 AmbientLight,DirectionalLight,Group,Mesh,MeshStandardMaterial,
 ShaderMaterial,TextureLoader,Texture,Vector3,Vector4,Matrix3,BufferAttribute,SphereGeometry,type Object3D,type SkinnedMesh
} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {performance as acting,type Frame} from './almaPose'
import {smooth} from './ink'
import {wetLocks,hairLight} from './almaLocks'

// The orbit is cut out of the cranium. Each sphere has its own optical axis.
// The iris sits behind the specular surface and is shaded by the upper lid.
function cornea(){
  return new ShaderMaterial({
    uniforms:{moisture:{value:0},pupil:{value:1},lid:{value:0},side:{value:1},
      socket:{value:new Matrix3()},alertness:{value:0},recognise:{value:0}},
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
      uniform float moisture,pupil,lid,side,alertness,recognise;
      uniform mat3 socket;
      float soft(float d,float w){return exp(-d*d/(w*w));}
      void main(){
        vec3 N=normalize(n),V=normalize(view),L=normalize(vec3(-.51,.25,.6));
        // Intersect the refracted view with the submerged iris.
        vec3 surface=normalize(local);
        vec3 ray=refract(-normalize(optical),surface,.751);
        float depth=clamp((surface.z-.906)/max(.18,-ray.z),0.,.175);
        vec2 st=surface.xy+depth*ray.xy;
        // A little pressure from the upper lid shades the rotating globe.
        // Evaluate the opening in *head space*: the corneal reflection must
        // travel under the lid even when the head turns away from the glass.
        vec3 globe=socket*surface;
        float u=clamp(side*globe.x*1.072224,-1.,1.);
        float wing=pow(max(0.,1.-u*u),.69);
        float eyeY=14.55*globe.y+.26*side-.65*u+.42;
        float top=wing*(4.25+1.41*(1.+side*.06)*alertness-.59*recognise-.71*u-5.844*lid);
        float bottom=wing*(-3.73-.52*alertness+.57*recognise-.34*u+2.074*lid);
        float edge=min(top-eyeY,eyeY-bottom);
        float shadeLid=.38+.62*smoothstep(-.55,3.54,top-eyeY);
        shadeLid*=.49+.51*smoothstep(-.68,1.78,eyeY-bottom);
        // Band-limit fibres, the limbus and the wet tear line as the dolly
        // pulls away. A radial pattern aliases long before the outline does.
        float px=max(1.e-5,max(length(dFdx(st)),length(dFdy(st))));
        float r=length(st),a=atan(st.y,st.x)+side*.37;
        float fold=.092*cos(7.*a+side)+.036*sin(14.*a+3.*r);
        float fibre=cos(11.*a+4.8*r+fold)+sin(27.*a+fold-9.6*r)*(1.-smoothstep(.012,.036,px));
        float iris=.018+.009*fibre*(1.-smoothstep(.024,.068,px))+.039*smoothstep(-.05,.34,-st.y);
        iris+=.013*soft(r-.25-.08*fold,.043);
        iris=mix(.0013,iris,smoothstep(.169*pupil-.39*px,.195*pupil+.39*px,r));
        iris*=1.-.74*smoothstep(.316,.398,r);
        float vessel=soft(sin(st.y*22.+1.8*sin(st.x*11.)+side),.23)*(1.-smoothstep(.014,.045,px));
        float sclera=(.14-.083*smoothstep(.411,.91,r)-.008*vessel)*(.59+.41*wing);
        float value=mix(iris,sclera,smoothstep(.372-.42*px,.449+.42*px,r));
        float shade=.45+.59*smoothstep(-.21,.83,dot(N,L));
        vec2 reflection=N.xy-V.xy;
        vec3 H=normalize(V+L);
        float sheen=pow(max(0.,dot(H,N)),97.);
        float source=pow(max(0.,dot(H,N)),566.);
        float catchlight=pow(max(0.,dot(N,normalize(V+vec3(.69,-.21,.87)))),468.);
        // The narrow inspection light reflects on the outer cornea,
        // independently of the refracted pupil and of its convergence.
        vec2 mark=reflection-vec2(-.133,.054);
        float footprint=min(.079,px*.62);
        float strip=soft(mark.y-.14*mark.x,.5*length(vec2(.032,footprint)))*soft(mark.x,.0715);
        float pin=soft(length(mark+vec2(.018,.0055)),.5*length(vec2(.053,footprint)));
        float glow=soft(length(mark),.0925)*(.012+.009*moisture);
        float coverage=1.-.53*smoothstep(.03,.095,px);
        float glint=(.268*strip+.694*pin+.026*catchlight+.042*source+glow)*(1.-lid)*coverage;
        float meniscus=soft(eyeY-bottom-.45,length(vec2(.28,6.*footprint)))*(.031+.049*moisture)*wing;
        float reflected=glint+(.009+.011*moisture)*sheen;
        float light=value*shade*shadeLid+meniscus;
        light+=reflected*smoothstep(-.35,.76,edge);
        gl_FragColor=vec4(vec3(light),1.);
        #include <colorspace_fragment>
      }`
  })
}
// Working in bind space (millimetres), so the lower-lid stains and
// expression lines follow the cheek as the jaw opens. Separate oil and
// pigment maps prevent a wet reflection from painting over the skin.
const skinDetail=`
  varying vec2 skinUV;
  varying vec2 tearAt;
  varying vec3 faceMM;
  uniform sampler2D almaSurface;
  uniform vec4 emotion,water;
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
// Build a small coordinate field on the bind mesh from the very same UV
// addresses that carry the moving bead. This keeps the wet track attached
// across the bent cheek, mouth shapes, delayed jaw and a resumed shot.
export function tearCourse(mesh:SkinnedMesh){
  const {position,uv}=mesh.geometry.attributes
  const channel=mesh.userData.channel as [number,number][]
  const course=new BufferAttribute(new Float32Array(position.count*2),2)
  for(let i=0;i<position.count;i++)course.setXY(i,39,2)
  for(let i=0;i<channel.length;i++){
    const [point,fraction]=channel[i]
    const y=uv.getY(point)
    const origin=position.getX(point)*(1-fraction)+position.getX(point+1)*fraction
    // Both sides of the lip seam have exactly the same UV row. Stop at
    // the column wrap before entering the other side of the moving seam.
    for(let k=point;k<position.count&&uv.getY(k)===y&&(k===point||uv.getX(k)>uv.getX(k-1));k++){
      if(position.getZ(k)>.018)course.setXY(k,1000*(position.getX(k)-origin),i/(channel.length-1))
    }
    for(let k=point-1;k>=0&&uv.getY(k)===y&&uv.getX(k)<uv.getX(k+1);k--){
      if(position.getZ(k)>.018)course.setXY(k,1000*(position.getX(k)-origin),i/(channel.length-1))
    }
  }
  mesh.geometry.setAttribute('course',course)
}

function pores(material:MeshStandardMaterial,derma:Texture,emotion:Vector4,water:Vector4){
  material.onBeforeCompile=shader=>{
    shader.uniforms.almaSurface={value:derma}
    shader.uniforms.emotion={value:emotion}
    shader.uniforms.water={value:water}
    shader.vertexShader='attribute vec2 course; varying vec2 tearAt,skinUV; varying vec3 faceMM;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n skinUV=uv; tearAt=course; faceMM=position*1000.;')
    shader.fragmentShader=skinDetail+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 grain=texture2D(almaSurface,skinUV).rgb;
        vec2 p=faceMM.xy;
        float x=abs(p.x),y=p.y;
        float asym=sign(p.x);
        float coarse=grainAt(p*.123);
        float mid=grainAt(p*.49);
        float fine=grainAt(p*2.13);
        float front=smoothstep(18.,52.,faceMM.z);
        vec2 side=vec2(x,y);
        float socket=facialPatch(side-vec2(30.,-.5),vec2(19.,11.3));
        float lineY=y+4.73-.012*(x-29.)*(x-29.)-.23*asym;
        float waterline=softLine(lineY,.85)*softLine(x-30.,13.5);
        float film=softLine(lineY+.19+.1*mid,.48)*softLine(x-29.,14.1)*front*water.x;
        float lower=softLine(y+9.4-.012*(x-31.)*(x-31.)+.54*asym+mid*.48,1.51)*softLine(x-31.,14.1);
        float upper=softLine(y-7.+.015*(x-31.)*(x-31.)+.31*asym,.65)*softLine(x-32.,14.8);
        float brow=y-14.4-3.1*softLine(x-36.,11.)+2.*softLine(x-51.,8.)-.6*asym;
        float hair=softLine(brow+.41*mid,2.1)*softLine(x-31.,17.)*
           (.78+.17*sin(7.*brow-3.5*x+3.*mid)+.2*fine);
        float furrow=softLine(x-3.76-.12*(y-19.)-coarse*.85,1.06)*softLine(y-18.,9.);
        float fold=softLine(x-15.+.44*(y+36.)+mid*.78,1.41)*softLine(y+46.,10.);
        float extent=pow(max(0.,1.-x*x/681.),.74);
        float seam=y+56.-.39*asym*softLine(x-18.,9.1);
        float bow=5.28+1.4*softLine(x-8.3,4.)-.53*softLine(x,3.);
        float lip=front*(1.-smoothstep(-.82,.81,abs(seam)-extent*(seam>0.?bow:8.33)+.45*mid))
          *(1.-smoothstep(24.,26.5,x));
        float stria=sin(p.x*2.85+1.61*sin(p.x*.62+asym)+.13*seam+1.67*mid+.21*fine);
        stria*=1.-smoothstep(.28,.92,fwidth(p.x));
        float fissure=softLine(stria-.96,.14)*softLine(seam+2.,6.8);
        float lowerLip=softLine(seam+3.46,2.06)*lip;
        float wet=lip*(.79+.18*stria-.24*fissure)*(.83+.17*emotion.z);
        float seal=lip*softLine(seam,.89);
        float philtrum=softLine(x-3.68+.13*(y+45.),1.33)*softLine(y+45.5,4.7);
        float trench=softLine(y+66.3+.038*x,2.18)*softLine(x-5.,12.8);
        float path=tearAt.x+.183*mid;
        float swept=water.z*(1.-smoothstep(water.y-.011,water.y+.007,tearAt.y));
        float run=softLine(path,1.01)*swept*front;
        float dropEdge=(softLine(path+.62,.34)-softLine(path-.51,.41))*swept*front;
        float smudge=facialPatch(vec2(x-30.-asym,y+11.),vec2(14.,8.5))*(.29+mid*.18);
        float delicate=smoothstep(.23,.73,socket);
        float pigment=.986+.172*coarse+(.201*mid+.11*fine+.29*(grain.b-.5))*(1.-.76*delicate);
        float trough=facialPatch(vec2(x-32.,y+13.-asym*.63),vec2(18.,10.4));
        float crows=softLine(y+4.1-.117*(x-49.)+.31*mid,.78)*softLine(x-49.,7.1);
        float scalp=softLine(y-58.+.012*x*x+asym*2.7+mid,9.4)*softLine(x-14.,36.);
        float hollow=facialPatch(side-vec2(45.,-39.),vec2(17.,15.));
        float cheek=facialPatch(side-vec2(37.,-18.),vec2(17.,7.));
        float sideLight=softLine(x-12.,10.1)*softLine(y+20.,15.);
        float nasal=softLine(y+37.+.21*(x-10.),1.68)*softLine(x-9.,5.8);
        float poreCluster=softLine(x-12.,9.)*softLine(y+32.,9.6);
        float stress=softLine(y-25.+.031*x,1.07)*softLine(x-7.,13.)*emotion.x;
        pigment*=1.-min(.82,.28*socket+.21*waterline+.19*lower+.33*upper+smudge+.18*trough+.23*crows);
        pigment*=1.-.45*scalp-.29*hollow-.29*nasal-.19*trench;
        pigment*=1.+.147*cheek*(.61+emotion.y)+.066*sideLight+.17*philtrum-.16*stress;
        pigment*=1.-min(.87,hair+(.27+.163*emotion.x)*furrow+(.33+.17*emotion.z)*fold+.196*run);
        pigment*=1.-lip*(.185+.19*fissure+.064*stria)-.31*seal;
        diffuseColor.rgb*=mix(1.,clamp(pigment,.044,1.45),front);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float damp=front*(.27*poreCluster+.17*cheek+.16*sideLight+.23*trough);
        roughnessFactor=clamp(.772-.16*grain.b-.332*wet-.31*damp-.476*run-.288*waterline-.18*film+.101*mid,.158,.891);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
        vec2 tx=dFdx(skinUV),ty=dFdy(skinUV);
        float parity=tx.x*ty.y-tx.y*ty.x<0.?-1.:1.;
        vec3 axisX=normalize(parity*(dx*ty.y-dy*tx.y)+vec3(1.e-10,0.,0.));
        vec3 axisY=normalize(parity*(dy*tx.x-dx*ty.x)+vec3(0.,1.e-10,0.));
        vec2 pores=(grain.rg-.5)*vec2(.46,-.49)+vec2(fine,mid)*.053;
        pores*=1.+.34*poreCluster-.48*lip-.78*delicate;
        pores.x+=.042*lip*stria+.123*dropEdge;
        pores.y+=.029*lip*stria-.044*film;
        normal=normalize(normal+axisX*pores.x+axisY*pores.y);`)
      .replace('#include <opaque_fragment>',`
        vec3 toEye=normalize(vViewPosition);
        vec3 skew=normalize(toEye+vec3(-.57,.338,.71));
        float grazing=pow(max(0.,dot(skew,normal)),18.);
        float shine=film*(.053+.091*grazing)*(.79+.16*mid);
        shine+=lowerLip*(.0075+.044*grazing)*(.83-.64*fissure+.25*stria);
        shine+=max(0.,dropEdge)*(.011+.038*grazing)*water.x;
        outgoingLight+=vec3(shine);
        #include <opaque_fragment>`)
  }
}

export class AlmaRig extends Group{
  readonly ready:Promise<void>
  private head?:Group
  private jaw?:Object3D
  private locks?:Object3D
  private wetHair?:ShaderMaterial
  private morphs:Mesh[]=[]
  private eyes:Mesh[]=[]
  private skin?:SkinnedMesh
  private readonly emotion=new Vector4()
  private readonly water=new Vector4()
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
      sceneAsset(new GLTFLoader(),import.meta.env.BASE_URL+'art/v7/alma.glb'),
      textureAsset(new TextureLoader(),base+'alma-derma.webp',decodeMap)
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
      if(n.name==='Alma_hair'){
        n.geometry.dispose()
        n.material.dispose()
        n.geometry=wetLocks()
        n.material=this.wetHair=hairLight()
      }
      if(n.name==='Alma_skin'){
        this.skin=n as SkinnedMesh
        tearCourse(this.skin)
        pores(n.material as MeshStandardMaterial,tex,this.emotion,this.water)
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
    if(this.wetHair){
      this.wetHair.uniforms.time.value=c.t
      this.wetHair.uniforms.calm.value=c.calm?.21:1
    }
    for(const n of this.morphs){
      for(const [name,v] of Object.entries(a.forms))n.morphTargetInfluences![n.morphTargetDictionary![name]]=v
    }
    const q=smooth((c.t-.59)/3.48)
    this.emotion.set(a.forms.Terror,a.forms.Recognise,a.forms.Speak,a.jaw)
    this.water.set(a.moisture,q,smooth((c.t-.56)/.29)*(1-smooth((c.t-4.35)/1.96)),c.breath)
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
    const counter=model.quaternion.clone().invert()
    for(const eye of this.eyes){
      const side=Math.sign(eye.position.x)
      const blink=side<0?a.forms.Blink_L:a.forms.Blink_R
      const look=this.direction.set(0,0,1).sub(model.position).applyQuaternion(counter)
      look.divideScalar(model.scale.x).sub(eye.position).normalize()
      eye.rotation.set(-Math.asin(look.y)-a.gazeY-.021*blink,Math.atan2(look.x,look.z)+a.gazeX-side*a.vergence,0,'YXZ')
      eye.updateMatrix()
      const u=(eye.material as ShaderMaterial).uniforms
      u.socket.value.setFromMatrix4(eye.matrix)
      u.alertness.value=a.forms.Terror
      u.recognise.value=a.forms.Recognise
      u.moisture.value=a.moisture
      u.pupil.value=a.pupil
      u.lid.value=blink
      u.side.value=side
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
