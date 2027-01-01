import {
  Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, PlaneGeometry, Quaternion,
  ShaderMaterial,Vector3
} from 'three'
import {wardrobe,type Player} from './castMotion'

const grain=`
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    a+=dot(a,a.yzx+19.19);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
`
const vertex=`
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  attribute vec2 _cloth;
  varying vec2 layer;
  varying vec2 tex;
  varying vec3 norm,world,rest;
  void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    layer=_cloth;
    tex=uv;
    rest=position;
    norm=inverseTransformDirection(transformedNormal,viewMatrix);
    vec4 p=modelMatrix*vec4(transformed,1.);
    world=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`
const fragment=`
  uniform vec3 albedo;
  uniform float focus,reveal,flip,identity;
  varying vec2 layer;
  varying vec2 tex;
  varying vec3 norm,world,rest;
  ${grain}
  float material(float n){return 1.-step(.3,abs(layer.x-n));}
  void main(){
    vec3 N=normalize(norm), V=normalize(cameraPosition-world);
    if(dot(N,V)<-.002) N=-N;
    vec3 L=normalize(vec3(-5.4-world.x,.56-world.y,-7.41-world.z));
    vec3 back=normalize(vec3(-.6-world.x,2.2-world.y,-flip*18.-world.z));
    float face=material(1.),leather=material(4.),steel=material(6.),hair=material(5.);
    float eye=material(7.),skin=face+material(10.);
    float textile=material(2.)+material(3.)+material(8.)+material(9.);
    float diffuse=face*.63+material(2.)*albedo.x+material(3.)*albedo.y+leather*.125+
      hair*albedo.z+steel*.365+eye*.88+material(8.)*(1.-albedo.x*.83)+material(9.)*.8+material(10.)*.33;
    float occlusion=layer.y/127.;
    vec2 local=vec2(tex.x,rest.y);
    float wet=1.-smoothstep(.05,.35,rest.y-.08*noise(local*vec2(7.,18.)));
    float fleck=noise(64.*local+identity);
    float fiber=sin(1196.*local.x)*cos(1340.*local.y);
    float detail=1.-smoothstep(.45,1.5,length(fwidth(local))*197.);
    float crease=.96+.13*noise(local*vec2(23.,8.));
    float stain=smoothstep(.57,.84,noise(local*vec2(18.,5.)+identity));
    diffuse*=mix(1.,(.97-.14*stain+.066*(fleck-.5)+.058*fiber*detail)*crease,textile);
    diffuse*=1.-.33*wet;
    float specular=.045*textile+.086*skin+eye*.52+material(10.)*.29+leather*.26+
      hair*.17+steel*.96+wet*.242;
    float enamel=1.+steel*2.+eye;
    float broad=clamp(.17+.86*dot(N,L),0.,1.);
    float rim=pow(max(0.,1.-max(0.,dot(N,V))),2.1);
    float lamp=pow(max(0.,dot(normalize(L+V),N)),enamel*24.);
    float nape=pow(max(0.,dot(normalize(back+V),N)),enamel*15.);
    float bounce=.046+.069*max(0.,-N.y);
    float key=broad*(.45+focus*.27);
    float faceLamp=skin*(.062+.144*abs(N.x))*(1.-smoothstep(.0,.32,abs(rest.y-1.68)));
    float headlight=smoothstep(.06,.97,max(0.,dot(N,normalize(vec3(.71,.32,flip)))));
    key+=faceLamp+.065*headlight;
    float exitLight=max(0.,dot(N,back));
    float edgeLight=exitLight*(.131+.44*rim);
    // Cloth in the shade keeps a weak floor return and light from the exit.
    float lit=occlusion*diffuse*(bounce+key+edgeLight+.12)+specular*(lamp+nape*.75)+
      rim*(.023+.35*exitLight)*(.32+.68*occlusion);
    lit+=.146*headlight*eye*occlusion+.057*skin*pow(max(0.,N.y),2.);
    float fog=smoothstep(8.,23.,distance(cameraPosition,world));
    lit=mix(lit,.278,fog*.58);
    gl_FragColor=vec4(vec3(clamp(lit,.008,1.25)),reveal);
  }
`
export function robe(id:number){
  const [, ,shirt,trousers,hair]=wardrobe[id]
  return new ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,side:DoubleSide,transparent:true,forceSinglePass:true,
    uniforms:{albedo:{value:new Vector3(shirt,trousers,hair)},focus:{value:0},flip:{value:1},reveal:{value:1},identity:{value:id*.773}}
  })
}

/** Two moving contact patches per person, depth-tested against the actual deck.
 * The radial wake runs beyond the push-off, even for the trailing foot. */
export class Footfalls extends InstancedMesh<PlaneGeometry,ShaderMaterial>{
  private readonly basis=new Matrix4()
  private readonly position3=new Vector3()
  private readonly spin=new Quaternion()
  private readonly size=new Vector3()
  private readonly axis=new Vector3(0,1,0)
  private readonly code=new Color()
  constructor(){
    super(new PlaneGeometry(1,1).rotateX(-Math.PI/2),new ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      vertexShader:`
        varying vec2 tex;
        varying vec3 gait;
        void main(){
          tex=uv-.5;
          gait=instanceColor;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 tex;
        varying vec3 gait;
        ${grain}
        void main(){
          float load=gait.r*gait.b;
          float d=length(tex*vec2(1.,1.76));
          float occlusion=exp(-95.*d*d)+.57*exp(-19.*dot(tex,tex));
          float thrown=exp(-89.*pow(abs(tex.x-.234*tex.y),2.))*smoothstep(-.095,.02,-tex.y)*(1.-smoothstep(.31,.49,-tex.y));
          float wet=exp(-39.*pow(abs(tex.x-.21*tex.y),2.))*smoothstep(.071,.23,-tex.y)*(1.-smoothstep(.32,.44,-tex.y));
          float smear=wet*noise(tex*vec2(17.,139.))*.21;
          float ring=gait.g;
          float r=length(tex*vec2(.93,1.7))+.014*noise(tex*39.);
          float glint=1.-smoothstep(.0,.017,abs(r-.06-.36*ring));
          glint*=gait.b*(1.-ring)*smoothstep(.0,.08,ring);
          gl_FragColor=vec4(vec3(glint*.512+smear),clamp((occlusion*.69+thrown*.55)*load+.32*glint+smear,0.,.9));
        }`
    }),32)
    // Allocate before first compilation, including an empty pre-roll.
    this.setColorAt(0,this.code.setRGB(0,0,0))
    this.instanceColor!.setUsage(DynamicDrawUsage)
    this.instanceMatrix.setUsage(DynamicDrawUsage)
    this.frustumCulled=false
    this.renderOrder=-2
    this.count=0
  }
  addSteps(actor:Player,opacity:number,runner:boolean){
    const base=actor.frame
    for(let i=0;i<2;i++){
      this.position3.copy(actor.feet[i]).multiply(base.scale).applyQuaternion(base.quaternion).add(base.position)
      this.position3.y=base.position.y+.013
      this.size.set(actor.height*.69,1,actor.height*1.12)
      this.spin.setFromAxisAngle(this.axis,runner?Math.PI:0)
      this.basis.compose(this.position3,this.spin,this.size)
      this.setMatrixAt(this.count,this.basis)
      this.setColorAt(this.count++,this.code.setRGB(actor.pressure[i],actor.cycles[i],opacity))
    }
    this.instanceMatrix.needsUpdate=true
    this.instanceColor!.needsUpdate=true
  }
}
