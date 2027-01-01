import {DataTexture,DoubleSide,ShaderMaterial,Vector3,Vector4} from 'three'
import {gallery,places,type RoomPose} from './placePlan'
import type {WorldState} from '../world'

/** One shared program throughout the fourteen rooms. No screen read or
 * reflection pass. The door, light wells and floor are sampled in set space. */
export function wardPaint(grain:DataTexture){
  return new ShaderMaterial({
    side:DoubleSide,
    uniforms:{
      grain:{value:grain},keyWell:{value:new Vector3()},atmosphere:{value:new Vector4()},
      cue:{value:new Vector4()},history:{value:new Vector4()},surface:{value:new Vector4()},
      stage:{value:0},lost:{value:0},leggera:{value:0},
    },
    vertexShader:`
      attribute vec2 paint;
      varying vec2 mark;
      varying vec3 local, room, eye;
      void main(){
        local=position;
        mark=paint;
        vec4 p=vec4(local,1.);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        room=(modelMatrix*p).xyz;
        eye=(modelViewMatrix*p).xyz;
        gl_Position=projectionMatrix*vec4(eye,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D grain;
      uniform vec3 keyWell;
      uniform vec4 atmosphere,cue,history,surface;
      uniform float stage,lost,leggera;
      varying vec2 mark;
      varying vec3 local,room,eye;
      float n(vec2 p){return texture2D(grain,(floor(p)+.5)/256.).r;}
      vec3 blood(float l){return vec3(l,.025*l,.044*l);}
      float ring(vec2 p,float t){
        float r=length(p);
        float d=r-1.88*t;
        return (.5+.5*cos(d*19.))*(1.-smoothstep(.01,.65,abs(d)))
          *smoothstep(0.,.11,t)*(1.-smoothstep(.44,1.39,t));
      }
      vec3 pool(float depth){
        float time=cue.x;
        vec2 uv=room.xz;
        // The current lags behind the grating. Long lateral ripples break
        // into blocks where the surface catches the service exit.
        vec2 t=vec2(uv.x,uv.y-time*.72);
        vec2 q=floor(t*vec2(29.,42.));
        float chunk=n(q*vec2(.06,.72));
        float streak=n(q*vec2(.3,.86));
        float wave=sin(t.y*17.+sin(t.x*3.+time)*1.6)+sin(uv.y*9.3-time+uv.x*2.);
        wave+=.62*sin(t.x*7.+t.y*8.2-time*1.41);
        float ripple=0.;
        float before=surface.y;
        if(before>-1.72&&before<1.6){
          vec2 off=uv+vec2(0.,5.4);
          ripple=ring(off+vec2(.48,0.),before+1.72)+ring(off-vec2(.41,.1),before+.98)
            +ring(off,before);
        }
        float trace=0.;
        if(stage==0.&&lost>.5){
          vec2 drain=uv+vec2(2.99,5.06);
          ripple+=ring(drain,cue.z-.89)+.62*ring(drain,cue.z-1.22);
          trace=(1.-smoothstep(.05,.45,length(drain)))*smoothstep(1.19,1.8,cue.z);
        }
        float drift=wave*.082+.21*(chunk-.5)+.52*ripple;
        vec3 ray=reflect(normalize(eye),normalize(vec3(.24*drift,1.,drift)));
        float glimmer=smoothstep(.71,.95,-ray.z);
        float sill=1.-smoothstep(.18,.24,abs(ray.x));
        float exitLight=glimmer*(.1+.44*sill);
        float bank=1.-smoothstep(.028,.12,abs(abs(ray.x)-.42));
        float rim=1.-smoothstep(.7,1.31,abs(uv.x));
        float fade=smoothstep(1.4,11.8,depth);
        float v=.022+.078*chunk+fade*(exitLight+.65*bank)*(.32+.45*streak)
          +.51*smoothstep(1.52,2.38,wave)*(.49+.51*streak);
        float white=1.-smoothstep(.12,.48,abs(uv.x+.29*sin(t.y*6.8+uv.x*2.1)+drift));
        v+=.51*white*smoothstep(-.26,.9,wave)*fade;
        v*=.49+.51*smoothstep(-1.3,-.03,wave);
        v+=ripple*(.32+.36*rim);
        if(stage==10.&&cue.z>0.){
          vec2 f=uv-vec2(.04,-6.3);
          if(lost>.5){
            float d=length(f);
            float spiral=.5+.5*sin(28.*d+atan(f.y,f.x)*3.-time*9.);
            v=mix(v,.018+spiral*.46,smoothstep(0.,.61,cue.z)*(1.-smoothstep(.05,1.28,d)));
          }else{
            // The inverted face in the sump rises ahead of Lia's chin.
            vec2 p=vec2(f.x*.93+drift*.51,(f.y+1.59*smoothstep(.04,.55,cue.z))*.72+drift);
            float mask=(1.-smoothstep(.81,1.,length(p)))*smoothstep(.0,.13,cue.z)*(1.-smoothstep(.96,1.84,cue.z));
            float eyes=length((vec2(abs(p.x)-.36,p.y+.15))*vec2(.74,1.2));
            float z=.29+.18*chunk-.37*(1.-smoothstep(.11,.26,eyes))+.61*(1.-smoothstep(.02,.07,eyes));
            z-=.26*(1.-smoothstep(.02,.11,abs(p.y-.38)))*(1.-smoothstep(.36,.6,abs(p.x)));
            v=mix(v,z,mask);
          }
        }
        v*=.82+.18*rim;
        return mix(vec3(v),blood(.28+.4*streak),trace);
      }
      void main(){
        vec3 N=normalize(cross(dFdx(eye),dFdy(eye)));
        float depth=-eye.z;
        float tone=abs(mark.x),time=cue.x,slot=floor(mark.y+.5);
        float wetness=atmosphere.x,mist=atmosphere.y;
        float impulse=atmosphere.w;
        vec3 rgb;
        if(slot==1.){
          rgb=pool(depth);
        }else if(slot==17.){
          vec2 uv=vec2(local.x,local.z);
          float liquid=n(uv*vec2(3.2,6.))+sin(local.x*4.+sin(local.z*3.14159))*.37;
          float grid=1.-smoothstep(.22,.37,abs(sin((local.z+.1)*7.85398)));
          float film=.32+.65*smoothstep(.72-.36*wetness,1.15,liquid);
          vec3 floorLight=pool(depth);
          vec3 grate=vec3(.064+.12*n(uv*12.)+.12*grid);
          rgb=mix(grate,floorLight,film)+vec3(.041*grid);
        }else{
          vec2 uv=floor(vec2(local.x+local.y*.91,local.z)*21.);
          float fleck=n(uv);
          float stains=.34*fleck+.44*n(uv*.12)+.22*n(uv*.48);
          float metal=smoothstep(.55,.79,tone);
          vec3 V=normalize(-eye);
          float z=mod(keyWell.z-local.z+4.,8.)-4.;
          vec3 L=vec3(keyWell.xy-local.xy,z);
          float falloff=1./(1.+.091*dot(L,L));
          L=normalize(L);
          float rib=abs(sin(local.z*.785398));
          float occlusion=.57+.43*smoothstep(.04,.61,rib);
          float groove=smoothstep(.11,.17,abs(sin(3.141593*(local.y+local.x*.066))));
          float damp=wetness*smoothstep(.14,.83,stains);
          float bounce=(.08+.11*damp)*(1.-smoothstep(-2.,.83,local.y));
          float fill=.31+.23*max(0.,N.y)+.08*abs(N.x)+bounce;
          float key=clamp(dot(N,L),0.,1.);
          float v=tone*(.47+stains)*(fill+1.48*key*falloff)*occlusion;
          float gloss=0.;
          if(leggera<.5){
            vec2 bumps=vec2(n(uv+vec2(1.,0.)),n(uv+vec2(0.,1.)))-fleck;
            vec3 lacquer=normalize(N+vec3(bumps,-bumps.x)*.081);
            vec3 H=normalize(V+L);
            float nv=max(.012,dot(lacquer,V));
            float nl=max(0.,dot(lacquer,L)),nh=max(0.,dot(lacquer,H));
            float rough=clamp(.79-.21*metal-.39*damp,.205,.94);
            float a2=rough*rough*rough*rough;
            float k=(rough+1.)*(rough+1.)*.125;
            float den=nh*nh*(a2-1.)+1.;
            float D=a2/(3.141593*den*den);
            float G=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
            float F=mix(.046+.23*metal,1.,pow(1.-clamp(dot(V,H),0.,1.),5.));
            gloss=min(.8,2.1*falloff*nl*D*G*F);
          }
          // Strip banks run on opposite phases, one partially unpowered.
          float strip=.5+.5*cos((local.z+2.)*1.570796);
          float side=step(0.,keyWell.x*local.x);
          v*=.72+.35*strip*strip+.34*side;
          v+=gloss*(.29+.71*damp)+.11*metal*pow(max(0.,1.-abs(N.z)),3.);
          if(tone<.55){
            float drip=n(vec2(floor(local.z*13.),floor(local.x*17.)));
            v*=.83+.17*groove;
            v*=1.-.44*wetness*smoothstep(.93,.99,drip)*smoothstep(.1,2.2,2.5-local.y);
          }
          v*=atmosphere.z*(.97+.16*impulse);
          if(tone>1.)v=(tone-1.)*(.92+.08*impulse);
          if(slot==2.){
            float stripe=sin(local.z*7.85398);
            float snag=smoothstep(.24,.91,abs(sin(local.z*2.35619)));
            v+=wetness*(.077+.17*snag+.12*stripe)*(.41+.59*stains);
          }
          if(slot==18.){
            // Bearing shutter shadow projected into the elevator bay.
            float a=atan(local.y-.1,local.z+3.99)+surface.x;
            float r=length(vec2(local.y-.1,local.z+3.99));
            v*=1.-.78*step(.14,sin(a*5.+r*.66))*(1.-smoothstep(1.41,2.5,r));
          }
          rgb=mark.x<0.&&history.z>.5?blood(v):vec3(v);
          if(history.z>.5&&tone<.98&&tone>.21&&stains<history.z*.019)
            rgb=blood(.18+stains+gloss*.43);
          if(slot>=3.&&slot<=16.){
            // Patient register cast into the metal of both moving rails.
            float i=slot-3.;
            float killed=mod(floor(history.x/exp2(i)),2.);
            float dried=smoothstep(.2,.52,stains+1.48*(local.y+1.15));
            vec3 badge=mix(vec3(.48),blood(.28+.35*fleck),dried);
            rgb=i>=history.y ? vec3(.12) : killed>.5 ? badge : vec3(.85+.12*fleck);
          }
          if(stage==6.||stage==12.){
            float shadow=sin((local.z+.36*local.y)*6.283185);
            rgb*=.71+.29*smoothstep(-.83,0.,shadow);
          }
          rgb*=1.-.14*history.w;
        }
        float fog=mist*smoothstep(4.5,17.2,depth);
        rgb=mix(rgb,vec3(.69),fog)*(.4+.6*smoothstep(.18,2.6,depth));
        rgb*=1.-cue.w*.54;
        gl_FragColor=vec4(pow(max(rgb,vec3(0.)),vec3(2.2)),1.);
      }
    `,
  })
}

/** Only the running phase uses an unbounded impeller. Integrate an exponential
 * coast after the trip, by age, so pauses and seeks recover the same angle. */
export function fanAngle(time:number,age:number,trip:boolean,reduced:boolean) {
  const rpm=reduced?.28:2.27
  if(age<0||!trip)return time*rpm
  return (time-age+.54*(1-Math.exp(-age/.54)))*rpm
}

export function paintRoom(material:ShaderMaterial,s:WorldState,c:RoomPose,stage:number,travel:number){
  const u=material.uniforms, b=places[stage]
  u.keyWell.value.set(b.lamp[0]+Math.sign(b.lamp[0])*gallery,b.lamp[1],b.lamp[2])
  u.stage.value=stage
  u.lost.value=Number(c.lost)
  u.leggera.value=Number(s.quality<.69)
  u.atmosphere.value.set(b.water,b.mist,b.exposure,s.kick*c.motion)
  u.cue.value.set(s.time*c.motion,travel,c.age,c.shade)
  u.history.value.set(c.liveMask,c.count,s.deaths,c.pressure)
  u.surface.value.set(fanAngle(s.time,c.age,c.lost,s.reduced),c.first,0,0)
}
