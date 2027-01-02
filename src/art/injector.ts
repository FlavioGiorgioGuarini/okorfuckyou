import {Group,LatheGeometry,Mesh,Scene,ShaderMaterial,Vector2} from 'three'
import profiles from './injector.json'

// The radial cross sections of the eight parts are sampled from the Blender
// assembly. Revolving them locally keeps the loader free of model requests.
const shade=`
  varying vec3 p,N;
  uniform float t,kind;
  float lobe(float x,float at,float s){float d=(x-at)/s;return exp(-d*d);}
  float noise(vec2 x){return fract(sin(dot(x,vec2(12.9898,78.233)))*43758.54);}
  void main(){
    vec3 n=normalize(N);
    float h=p.y;
    float angle=atan(p.x,p.z);
    float rim=1.-abs(n.z);
    float swing=.047*sin(t*1.6)+.012*sin(t*3.1);
    float x=angle+swing;
    float edge=abs(n.y);
    float grain=noise(floor(vec2(angle*350.,h*7.)))-.5;
    float brushed=.036*(noise(vec2(0.,floor(h*5.)))-.5);
    float key=lobe(x,-.48,.21)+.52*lobe(x,1.03,.22);
    float soft=lobe(x,.32,.5);
    float strip=.84*lobe(x,-.65,.042)+.96*lobe(x,.86,.036)+.66*lobe(x,-1.23,.061);
    float sheen=.045+.78*key+.15*soft+strip+.21*rim;
    float bounce=mix(sheen,.22+.66*abs(n.y),edge);
    float light=bounce*(.78+.22*n.y)+brushed+grain*.021;
    vec3 col=vec3(light);
    float alpha=1.;
    if(kind==0.){
      // Crimped cap with dark knurled teeth and polished chamfers.
      if(h < -11. && h > -59.){
        float tooth=sin(112.*angle);
        float mask=1.-smoothstep(.85,2.9,fwidth(angle)*112.);
        float roll=mix(.63,.18+.82*smoothstep(-.86,.8,tooth),mask);
        float wear=smoothstep(.57,.98,noise(floor(vec2(angle*90.,h*1.7))));
        col=vec3(.029+roll*(.069+.48*bounce)+wear*.12*key+grain*.038);
      }else{
        col=vec3(light*.71+.17*(lobe(h,-5.,.65)+lobe(h,-63.,.6)));
      }
    }else if(kind==1.){
      col=vec3(.026+.104*edge+.022*grain);
    }else if(kind==2.){
      if(h<81.)col=vec3(.09+sheen)+vec3(.42,.001,.005)*lobe(x,.12,.19);
      else if(h>136.)col*=.72;
    }else if(kind==3.||kind==4.){
      float ridges=sin((kind==4.?40.:24.)*angle);
      col=vec3(.025+(.17+.37*smoothstep(-.8,1.,ridges))*light+.08*edge);
    }else if(kind==5.){
      float ticks=(h-157.)/8.;
      float halfWidth=mod(floor(ticks+.5),5.)==0.?.72:.39;
      float ink=(1.-smoothstep(.038,.1,abs(fract(ticks+.5)-.5)))*
        smoothstep(-.04,.01,angle)*(1.-smoothstep(halfWidth-.04,halfWidth,angle))*step(155.,h);
      float halo=.23*key+strip*.66+.1*soft;
      alpha=clamp(.05+.72*pow(rim,2.)+halo+ink,0.,1.);
      col=mix(vec3(.086+.8*key+strip+.33*soft+.5*rim+grain*.032),vec3(.97),ink);
    }else if(kind==6.){
      col=vec3(.135,.001,.012)+vec3(.47,.009,.021)*lobe(angle,-.31,.69)+vec3(.15,.006,.008)*soft;
      col*=.58+.42*smoothstep(150.,179.,h);
    }else{
      col*=h<32.?(.14+.24*edge):.88;
    }
    gl_FragColor=vec4(col,alpha);
  }`
export function createInjector(scene:Scene){
  const rig=new Group(),cap=new Group(),t={value:0}
  scene.add(rig,cap)
  cap.position.y=90
  cap.rotation.x=.113
  rig.position.y=74
  const parts=Object.values(profiles).map((points,kind)=>{
    const mat=new ShaderMaterial({
      uniforms:{kind:{value:kind},t},
      transparent:kind===5,depthWrite:kind!==5,
      vertexShader:`
        varying vec3 p,N;
        void main(){
          p=position;N=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:shade
    })
    const mesh=new Mesh(new LatheGeometry(points.map(([r,y])=>new Vector2(r,y)),kind===0?192:80),mat)
    ;(kind<2?cap:rig).add(mesh)
    return mesh
  })
  const [, , , , , ,dose,plug]=parts
  return {
    set(progress:number,time:number){
      t.value=time
      // The needle pivots at the puncture. The piston and fluid share the
      // very same contact plane from the full state to the last drop.
      rig.rotation.z=.188+.014*Math.sin(time*1.73)+.003*Math.sin(time*3.26)
      const remaining=1-progress
      dose.scale.y=remaining
      dose.position.y=150*progress
      dose.visible=remaining>0
      plug.position.y=150+196*remaining
    },
    dispose(){
      parts.forEach(m=>{m.geometry.dispose();m.material.dispose()})
      scene.remove(rig,cap)
    }
  }
}
