import {Group,Mesh,PlaneGeometry,ShaderMaterial,Vector4,type Texture} from 'three'
import type {P} from './ink'
import type {WorldState} from '../world'
import {AlmaRig} from './almaRig'
import {AlmaBody,palm} from './almaBody'
import {glassPose} from './almaPose'
export {glassPose,rescueLane} from './almaPose'

function windowpane(noise:Texture){
  const fingers=Array.from({length:8},()=>new Vector4())
  return new ShaderMaterial({
    uniforms:{
      t:{value:0},calm:{value:0},noise:{value:noise},breath:{value:0},
      fingers:{value:fingers},heels:{value:[new Vector4(),new Vector4()]},thumbs:{value:[new Vector4(),new Vector4()]}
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
      uniform vec4 heels[2],thumbs[2];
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
        f=max(f,smoothstep(.04,.087,t)*(1.-smoothstep(.022,.038,segment(p,thumbs[hand]))));
        for(int i=0;i<4;i++){
          vec4 bone=fingers[hand*4+i];
          float q=segment(p,bone);
          float press=smoothstep(.057,.111,t-.018*float(hand));
          f=max(f,press*(1.-smoothstep(.018,.031,q)));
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
        float contact=smoothstep(-.017,0.,t);
        float burst=contact*exp(-sq((r-.071-1.76*e)/.126))*(1.-calm);
        float fogged=mt*(.019+.077*smoothstep(.19,.91,r))*(.59+.14*l+.39*g);
        float wet=0.;
        if(contact>0.&&r<.84){
          int hand=p.x>0.?1:0;
          wet=mark(p,hand);
          float drag=mark(vec2(p.x+.003*(d-.5),p.y+.15*smoothstep(.35,2.1,t)),hand);
          wet=wet*(1.-.72*drag)+drag*.28;
        }
        float vapor=contact*smoothstep(.116,.38,t)*(1.-smoothstep(2.42,5.62,t));
        float mist=exp(-sq(length((p-vec2(-.031,-.186+.051*e))*vec2(.84,1.))/(.117+.045*e)));
        float surface=.071*wet*(g+.31+smoothstep(.032,.12,e));
        float alpha=fogged+.29*ring*(1.-contact)+surface
          +mist*vapor*(.16+.14*breath)*(.53+.22*d+.26*g+.22*l)
          +burst*(.057+.144*step(.96,g));
        float rim=smoothstep(.99,1.,2.*abs(0.5-fract(p.x*.343)));
        gl_FragColor=vec4(vec3(.44+.25*g+.08*rim),clamp(alpha,0.,.68));
        #include <colorspace_fragment>
      }`
  })
}

export class Alma extends Group{
  private sister=new AlmaBody()
  private rig=new AlmaRig()
  readonly grip=this.sister.grip
  readonly ready=this.rig.ready
  get dermis(){return this.rig.dermis}
  private glass:Mesh<PlaneGeometry,ShaderMaterial>
  constructor(noise:Texture){
    super()
    this.glass=new Mesh(new PlaneGeometry(1,1),windowpane(noise))
    this.add(this.sister,this.rig,this.glass)
    this.visible=false
  }

  dispose(){this.rig.dispose()}

  draw(s:WorldState,aspect:number,cuffs?:readonly P[]){
    this.grip.visible=false
    const hit=s.phase==='scare'&&s.event?.kind==='palms'?s.event:undefined
    const t=hit?hit.age-hit.impact:s.phase==='ending'&&s.deaths===0?s.progress*24:Infinity
    this.visible=t<13
    if(!this.visible)return
    const c=glassPose(t,aspect,s.reduced)
    this.sister.position.set(0,-c.recoil*(c.calm?1.39:1.55),0)
    this.rig.position.copy(this.sister.position)
    this.rig.position.z=-.32*c.recoil
    this.rig.visible=c.approach>0
    this.sister.draw(c,cuffs)
    if(this.rig.visible)this.rig.draw(c)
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
      const h=palm(glassPose(.124,aspect,false),side*2-1)
      const a=h.point(0,-.017,0),b=h.point(0,.014,0)
      u.heels.value[side].set(a[0],a[1],b[0],b[1])
      const lower=h.finger(-1,.11).p,tip=h.finger(-1,.93).p
      u.thumbs.value[side].set(lower[0],lower[1],tip[0],tip[1])
      for(let i=0;i<4;i++){
        const a=h.finger(i,.045).p,b=h.finger(i,.926).p
        u.fingers.value[side*4+i].set(a[0],a[1],b[0],b[1])
      }
    }
  }
}
