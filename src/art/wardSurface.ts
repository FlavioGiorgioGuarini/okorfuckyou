import {roomAt} from './route'
import {DoubleSide, ShaderMaterial,Vector3,Vector4,type DataTexture} from 'three'
import {places,gallery,type RoomPose} from './placePlan'
import type {WorldState} from '../world'

/** One shared surface program, separate translucent glass and water passes.
 * New geometry uses physical local coordinates even during a camera pan.
 * Scale and angle of the fittings are passed by the actual instance matrix. */
export const finish:Record<string,number>={
  concrete:0,tile:1,steel:2,rubber:3,ceramic:4,linen:5,glass:6,tissue:7,
  paint:8,water:9,blood:10,lamp:11,brine:12,mist:13,puddle:14
}
const v=`
  varying vec3 room,normalWorld,local,finish;
  varying vec4 cell;
  void main(){
    room=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    local=position*scale;
    cell=vec4((modelMatrix*instanceMatrix[3]).xyz,min(min(scale.x,scale.z),scale.y)*.5);
    normalWorld=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*(normal/(scale*scale)));
    finish=instanceColor;
    if(finish.b<0.&&abs(normal.y)<.9)finish.b=0.;
    gl_Position=projectionMatrix*viewMatrix*vec4(room,1.);
  }`
const f=`
  varying vec3 room,normalWorld,local,finish;
  varying vec4 cell;
  uniform sampler2D noiseMap;
  uniform vec4 cue,climate,impact;
  uniform vec3 lamp;
  float grain(vec2 q){
    return texture2D(noiseMap,(floor(q)+.5)/256.).r;
  }
  float ring(vec2 p,float age){
    float d=length(p)-age*1.94;
    return exp(-10.*d*d)*cos(24.*d)*smoothstep(0.,.095,age)*(1.-smoothstep(.58,1.67,age));
  }
  void main(){
    vec3 V=normalize(cameraPosition-room),N=normalize(normalWorld);
    if(!gl_FrontFacing)N=-N;
    vec3 L=normalize(lamp-room);
    vec3 rim=normalize(vec3(-room.x*.83,2.-room.y,-16.-room.z));
    float material=finish.r;
    float brightness=finish.g;
    float damage=finish.b;
    // Open the end caps only to the fitted bore. The flange lip remains solid.
    if(damage<0.&&length(local.xz)<-damage)discard;
    vec2 tex=vec2(local.x+.891*local.z,local.y+.164*local.z);
    if(abs(N.y)>.75)tex=local.xz;
    float n=grain(tex*17.+material);
    float fine=grain(tex*89.);
    float prox=1.-smoothstep(.009,.064,length(fwidth(tex)));
    float crumb=mix(.5,fine,prox);
    float damp=(1.-smoothstep(.0,.68,abs(room.y-climate.x)-.27*n))*climate.y;
    float reflectivity=.082,roughness=.83,alpha=1.;
    float shade=.331;
    if(material>12.5&&material<13.5){
      if(!gl_FrontFacing)discard;
      // Analytic optical depth through a moving sphere inside the instance.
      // Noise is tied to the plume, never to the screen or the view angle.
      vec3 rel=room-cell.xyz;
      vec3 q=(rel-V*dot(rel,V))/max(.0001,cell.w);
      float cloud=max(0.,1.-dot(q,q));
      float vapor=grain((q.xy+.719*q.z)*5.31);
      float scatter=.43+.23*max(0.,dot(-V,L));
      gl_FragColor=vec4(vec3(scatter),damage*cloud*cloud*(.34+.42*vapor));
      return;
    }else if(material<.5){
      shade=.309+.13*n+.058*crumb;
      shade*=.83+.17*smoothstep(.011,.026,abs(fract(tex.y*.85+.5)-.5));
    }else if(material<1.5){
      vec2 tile=abs(fract(tex*vec2(2.84,3.8))-.5);
      shade=.76*(1.-.62*smoothstep(.452,.483,max(tile.x,tile.y)));
      roughness=.27;reflectivity=.25;
    }else if(material<2.5){
      shade=.435+.141*crumb;
      roughness=.163;reflectivity=.79;
    }else if(material<3.5){
      shade=.132+.032*n;roughness=.62;reflectivity=.088;
    }else if(material<4.5){
      shade=.83;roughness=.31;reflectivity=.56;
    }else if(material<5.5){
      shade=.654+.112*n+.042*crumb;reflectivity=.044;
    }else if(material<6.5){
      float trace=grain(vec2(tex.x*43.,floor(tex.y*.92)));
      float run=smoothstep(.78,.97,trace)*(1.-smoothstep(-.09,.091,local.y+damage*2.76-.733));
      shade=.415+.33*run;roughness=.183;reflectivity=.72;
      alpha=.17+.31*run+.31*pow(1.-abs(dot(N,V)),3.);
    }else if(material<7.5){
      shade=.354+.128*sin(tex.x*15.+tex.y*6.4+n*1.4);
      roughness=.37;reflectivity=.43;
    }else if(material<8.5){
      float chip=smoothstep(.757,.97,n*.76+crumb*.24);
      shade=.36-.161*chip;roughness=.463;reflectivity=.344;
    }else if(material<9.5||material>11.5){
      vec2 p=room.xz-impact.xy;
      float age=impact.z;
      float swell=impact.w*(ring(p,age)+.56*ring(p-vec2(.043,.08),age-.23));
      // The specular reference is the rear aperture, not a screen-space sprite.
      vec2 drift=normalize(vec2(.112,.92))*cue.x*.29;
      float run=grain((room.xz+drift)*vec2(18.,72.))-.5;
      float field=sin(room.z*18.+1.81*cue.x+sin(11.*room.x))*.058;
      vec3 ripple=normalize(vec3(.166*run+.081*swell,1.,field+.096*run+.114*swell));
      vec3 reflection=reflect(-V,ripple);
      vec3 exitRay=normalize(vec3(-room.x,.711-room.y,-16.-room.z));
      float bloom=pow(max(0.,dot(reflection,exitRay)),8.);
      float spark=pow(max(0.,dot(reflection,L)),12.);
      float bed=.108*grain((tex+refract(-V,ripple,.746).xz*.26)*12.);
      float water=.039+bed+.61*bloom+.725*spark+.29*abs(swell);
      vec3 stain=material>11.5&&material<12.5?vec3(.39,.009,.013)*damage:vec3(0.);
      if(material>13.5){
        float shape=length(local.xz*vec2(1.34,.99))+.083*(n-.5)+.063*sin(12.*local.z);
        float edge=1.-smoothstep(.691,.84,shape);
        float meniscus=1.-smoothstep(.006,.041,abs(shape-.725));
        float fres=.03+.97*pow(1.-clamp(dot(V,ripple),0.,1.),5.);
        alpha=damage*edge;
        water=water*(.114+.692*fres+.37*abs(swell))+.14*meniscus*(.37+spark);
      }
      gl_FragColor=vec4((vec3(water)+stain)*brightness,.892*alpha);
      return;
    }else if(material<10.5){
      shade=.461;roughness=.149;reflectivity=.38;
    }else{
      gl_FragColor=vec4(vec3(.612+.641*brightness),1.);return;
    }
    float fresnel=pow(1.-clamp(dot(N,V),0.,1.),4.);
    float coat=mix(roughness,.19,damp*.743);
    float spec=pow(max(0.,dot(normalize(L+V),N)),mix(97.,5.,coat));
    float key=clamp(dot(N,L),0.,1.);
    float returnLight=.119+.091*max(0.,-N.y);
    float contrast=.616*key+.411*max(0.,dot(N,rim))+.217*fresnel;
    float fog=smoothstep(7.,20.,length(cameraPosition-room))*climate.z;
    float lum=shade*brightness*(returnLight+contrast)*(.932+.134*crumb)*(1.-.26*damp)
      +spec*(reflectivity+.236*damp)+.11*fresnel;
    vec3 rgb=vec3(lum);
    if(material>9.5&&material<10.5)rgb=vec3(lum,.029*lum,.035*lum);
    gl_FragColor=vec4(mix(rgb,vec3(.503),fog*.58)*(1.-.53*cue.w),alpha);
  }`

export class WardSurface {
  private uniforms={
    noiseMap:{value:null as DataTexture|null},cue:{value:new Vector4()},climate:{value:new Vector4()},
    impact:{value:new Vector4()},lamp:{value:new Vector3()}
  }
  readonly solid=new ShaderMaterial({uniforms:this.uniforms,vertexShader:v,fragmentShader:f,side:DoubleSide})
  readonly thin=new ShaderMaterial({uniforms:this.uniforms,vertexShader:v,fragmentShader:f,
    transparent:true,depthWrite:false,forceSinglePass:true,side:DoubleSide})
  constructor(noise:DataTexture){this.uniforms.noiseMap.value=noise}
  update(s:WorldState,c:RoomPose,deck:number,age:number,origin:readonly number[]){
    const u=this.uniforms,ward=places[roomAt(s.stage)],[x,y,z]=ward.lamp
    u.lamp.value.set(x+Math.sign(x)*gallery,y+.716*s.kick*c.motion,z-4.9)
    u.climate.value.set(deck-.136,ward.water,ward.mist,c.pressure)
    u.cue.value.set(s.time*c.motion,c.age,s.high,c.shade)
    u.impact.value.set(origin[0],origin[2],age,c.motion)
  }
}
