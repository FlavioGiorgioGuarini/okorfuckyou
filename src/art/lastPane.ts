import {Mesh,PlaneGeometry,ShaderMaterial,type DataTexture} from 'three'
import {GloveSkin} from './gloveSkin'
import {contactPose} from './gloves'
import {pigment,smooth} from './ink'
import {gloveMask} from './verdict'
import {recoilDuration} from '../events'
import type {WorldState} from '../world'

/** One hand IN the water, separated in depth from the two live cuffs.
 * Its pose is evaluated before the surface breaks. No hand is injected
 * into tracking, the game state or the vote. */
export class SunkenHand extends Mesh<GloveSkin,ShaderMaterial>{
  constructor(noise:DataTexture){
    super(new GloveSkin(),pigment(noise,'GLOVE'))
    this.name='La conta · oltre la superficie'
    this.material.uniforms.palmSides={value:[1,-1]}
    this.frustumCulled=false
    for(const dir of [-1,1])this.geometry.hand(contactPose(dir,0,0),dir)
    this.geometry.end(1)
    this.visible=false
  }
  draw(s:WorldState){
    const e=s.event
    const u=e?e.age-e.impact:0
    this.visible=e?.kind==='double'&&e.almaAlive===false&&u<-.14
    if(!this.visible)return
    const rise=smooth((u+2.42)/.73)*(1-smooth((u+1.01)/.86))
    const fold=smooth((u+1.89)/.81)
    this.scale.set(-1.06,1.06,1.06)
    this.rotation.set(.24+.27*fold,.152,.19-.44*fold)
    this.position.set(-.03+.048*rise,-.95+.84*rise,-.39-.072*fold)
    this.material.uniforms.gore.value=gloveMask(s.deaths)
    this.geometry.begin()
    this.geometry.hand(contactPose(-1,.58+1.48*fold,-1,true),-1)
    this.geometry.skipHand()
    this.geometry.end(1)
  }
}

/** Condensation is a material on the pane in the close camera. The head,
 * the shackle pins and the chains remain lit geometry behind this surface.
 * 'calm' has its own clock. Carry the last droplet age over the cut. */
export class LastPane extends Mesh<PlaneGeometry,ShaderMaterial>{
  constructor(noise:DataTexture){
    super(new PlaneGeometry(1,1),new ShaderMaterial({
      uniforms:{noise:{value:noise},wet:{value:0},fogAge:{value:0},seal:{value:0},handTrace:{value:0},light:{value:0}},
      depthWrite:false,transparent:true,
      vertexShader:`
        varying vec2 uvGlass;
        void main(){
          uvGlass=position.xy*vec2(modelMatrix[0][0],modelMatrix[1][1]);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 uvGlass;
        uniform sampler2D noise;
        uniform float wet, fogAge, seal, handTrace, light;
        float grain(vec2 p){return texture2D(noise,p).r;}
        float interval(vec2 p,vec2 a,vec2 d,float r){
          return smoothstep(.71*r,r,length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)));
        }
        void main(){
          vec2 uv=uvGlass;
          float grit=grain(uv*1.871),mist=grain(uv*.384),old=grain(uv*.061);
          float uneven=(grit-.5)*.117+(mist-.5)*.145+(old-.5)*.128;
          vec2 centre=uv+vec2(.014,.183);
          float dst=length(centre*vec2(2.92,5.2))+uneven;
          float edge=1.-smoothstep(.48,1.,dst);
          float halo=smoothstep(.15,.43,dst)*edge;
          float air=1.-smoothstep(.05,.4,dst);
          float alpha=wet*(.21*edge+.37*halo-.093*air)*(1.+uneven);
          vec2 beadUV=uv*vec2(195.,158.);
          float seed=grain(floor(beadUV)/256.);
          vec2 bead=fract(beadUV)-.5;
          bead.y+=.21*sin(seed*76.+fogAge*1.33);
          float fleck=(1.-smoothstep(.047,.23,length(bead)))*smoothstep(.76,.97,seed);
          float vein=abs(uv.x+.012-.039*sin(uv.y*9.+uneven*.32));
          float dry=(1.-smoothstep(0.,.005+.056*(1.-seal),vein))*wet;
          alpha=alpha*(1.-.84*dry)+.54*fleck*wet*edge;
          float reflection=light*(.036+.071*old+.041*grit+.18*smoothstep(.965,.99,cos((uv.x-.151*uv.y)*11.)));
          if(handTrace>.0){
            vec2 p=(uv-vec2(.116,-.094))/max(.01,handTrace);
            float palm=interval(p,vec2(0.,.004),vec2(.008,.069),.074);
            palm=min(palm,interval(p,vec2(-.054,.031),vec2(-.057,.072),.026));
            for(int i=0;i<4;i++){
              float k=float(i)-1.5;
              palm=min(palm,interval(p,vec2(.036*k,.101),vec2(.022*k,.129-.021*abs(k)),.019));
            }
            alpha+=handTrace*(1.-palm)*(.35+uneven);
          }
          gl_FragColor=vec4(vec3(.71+uneven+.27*fleck),clamp(alpha+reflection,0.,.69));
        }`,
    }))
    this.position.z=-.064
    this.visible=false
    this.name='Il posto vuoto · condensa'
  }
  draw(s:WorldState,aspect:number){
    const e=s.event
    const after=e?.kind==='calm'&&s.deaths===15
    const handTrace=s.phase==='ending'&&s.deaths<15&&s.deaths>0&&s.torn.includes(14)&&s.progress>=.76
    this.visible=e?.kind==='empty'||after||handTrace
    if(!this.visible||!e&&!handTrace)return
    const u=after?recoilDuration+e!.age:e?e.age-e.impact:0
    const seal=after?smooth(e!.age/e!.duration):0
    const humid=smooth((u-.021)/.218)*(1-seal)
    const uniforms=this.material.uniforms
    uniforms.wet.value=handTrace?0:humid*(s.reduced?.6:1)
    uniforms.seal.value=seal
    uniforms.fogAge.value=u
    uniforms.light.value=handTrace?0:(1-seal)*smooth(e!.age/.39+Number(after))*(s.reduced?.39:1)
    uniforms.handTrace.value=handTrace?smooth((s.progress*24-18.24)/1.16)*(1-smooth((s.progress*24-20.73)/2.98)):0
    this.scale.set(aspect*1.07,1.07,1)
  }
}
