import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,ShaderMaterial,type DataTexture} from 'three'
import {smooth,type Ink,type P} from './ink'
import type {WorldState} from '../world'

const {sin,cos,PI}=Math
function lids(){
  const geo=new BufferGeometry()
  const verts:number[]=[],triangles:number[]=[]
  const width=124,depth=25
  for(const d of [1,-1]){
    for(let i=0;i<=depth;i++)for(let j=0;j<=width;j++){
      const n=verts.length/3
      verts.push(2*j/width-1,(i/depth)**2,d)
      if(i*j)triangles.push(n-width-2,n-width-1,n-1,n-width-1,n,n-1)
    }
  }
  geo.setAttribute('position',new Float32BufferAttribute(verts,3))
  geo.setIndex(triangles)
  return geo
}

// View from one orbit. The upper fold leads the lower rim on the blink.
// Independent sides carry the temporal shackles through the first pull.
export class JawsLid extends Mesh<BufferGeometry,ShaderMaterial>{
  private primed=false
  constructor(noise:DataTexture){
    super(lids(),new ShaderMaterial({
      uniforms:{time:{value:0},gap:{value:0},aspect:{value:1},grit:{value:noise}},
      side:DoubleSide,
      vertexShader:`
      uniform float gap,time,aspect;
      varying vec3 fold;
      void main(){
        float x=position.x*1.04;
        float d=position.z;
        float r=position.y;
        float u=gap*(1.+.041*sin(2.04*time+4.*x)*d+.029*sin(x*17.+time)+.012*sin(x*35.));
        float angle=.031*x+.039*sin(x*3.1+.4)-.055;
        float arch=d>0.?.485-.19*x*x-.092*x:.429-.14*x*x+.025*x;
        float edge=u*arch-.003;
        float y=angle+d*(edge+r*.931);
        float bulge=.077*sin(r*6.28)*exp(-r*3.)+.061*sin(15.*sqrt(r))*exp(-r*10.);
        float z=.081+bulge+.064*x*x;
        fold=vec3(x,r,d);
        vec3 p=vec3((1.-z)*vec2(.5*aspect*x,y),z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:`
      varying vec3 fold;
      uniform float time;
      uniform sampler2D grit;
      float fall(float x){return exp(-x*x);}
      void main(){
        float x=fold.x,r=fold.y;
        float g=texture2D(grit,fold.xy*.72).r;
        float h=texture2D(grit,vec2(x*.11+.08*sin(r*16.),r*.17)).r;
        float vein=fall(sin(68.*x+7.*sin(r*9.)+h*.62)/.12);
        float line=fall((r-.005-.0013*h)/.003);
        float crease=fall((r-.018-.006*h)/.009);
        float strip=fall(sin(5.8*x+.71*fold.z+.26*sin(time*1.8))/.39);
        float tear=fall((r-.005)/.0019)*fall(sin(29.*x+.83*sin(22.*x))/.33);
        float wet=line*(strip+.12)*(.22+.39*g)*(.25+.52*h)+tear*.052*g;
        float rim=(.012+.023*crease)*(.42+.51*h+.29*g)*exp(-r*15.);
        rim*=.87+.13*sin(356.*r+6.*x+1.5*h);
        vec3 base=vec3(rim*(1.-vein*.71)+wet);
        base.r+=crease*vein*.007;
        gl_FragColor=vec4(base,1.);
      }`
    }))
    this.frustumCulled=false
  }
  draw(ink:Ink,s:WorldState,aspect:number){
    const t=s.progress*24
    const active=s.phase==='ending'&&s.deaths===15&&t>16.5
    this.visible=active||(!this.primed&&s.phase==='entry')
    if(!this.visible)return
    this.primed=true
    const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
    const pull=ramp(19.22,19.86)*(1-ramp(20.3,21.82))
    const blink=(s.reduced?.12:.35)*ramp(21.22,21.38)*(1-ramp(21.38,21.83))
    const gap=3.12*(1-ramp(16.59,17.42))+.997*ramp(17.51,18.79)-.074*pull-blink
    const uniforms=this.material.uniforms
    uniforms.gap.value=active?gap:4
    uniforms.time.value=s.reduced?0:t
    uniforms.aspect.value=aspect
    if(!active||t<17.45)return
    for(const d of [-1,1]){
      const twitch=s.reduced?0:pull*(.021+.007*sin(23*t+d))
      const x=d*(aspect*.492-.034-twitch)
      const y=.017+.104*d+.026*pull*d+.006*sin(2.21*t+d)
      const c:P=[x,y,-.066]
      const anchor:P=[x+d*.126,y+.038,-.012]
      ink.tube(anchor,c,.048,.123,.061,12)
      ink.tube(c,[x,y,-.009],.059,.31,.051,16)
      ink.tube([x,y,-.009],[x,y,-.006],.052,.56,.05,16)
      ink.tube([x,y,-.006],[x,y,.001],.05,.121,.037,16)
      ink.tube([x,y,.001],[x,y,.014],.037,.27,.034,6)
      ink.tube([x,y,.014],[x,y,.016],.034,.49,.032,6)
      ink.disc([x,y,.016],.032,.032,.17,6)
      ink.tube([x-.02,y-.009*d,.017],[x+.021,y+.011*d,.017],.003,.022,.003,5)
      const pivot:P=[x+.055*d,y-.029,-.039]
      let prev:P=[pivot[0]+.032*d,pivot[1]-.103,pivot[2]]
      // The first link rotates around the actual projecting temple stud.
      for(let j=1;j<=32;j++){
        const a=j*PI/16
        const next:P=[pivot[0]+sin(a)*.065+.032*d*cos(a),pivot[1]-.103*cos(a),pivot[2]+.071*d*sin(a)]
        const rim=.21*Math.max(0,cos(a*3.1+t*.22))**7
        ink.tube(prev,next,.014,.194+.071*cos(2*a)+rim,.014,8)
        prev=next
      }
    }
  }
}
