import {
  DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat,
  ShaderMaterial,Vector2,Vector3
} from 'three'
import {clamp,rng,smooth} from './ink'

/** Inertia across S3. The arch closes before the most elastic bridges recoil.
 * There is no persisted frame sample to go stale after a pause or camera cut. */
export function archLoad(gape:number,age:number,soft=false){
  if(soft||age<-.195||age>.82)return [gape,0] as const
  const touch=smooth((age+.195)/.168)*(1-smooth((age-.37)/.45))
  const stretch=smooth((age-.027)/.23)
  const flex=smooth((age-.014)/.096)*(1-smooth((age-.161)/.254))
  return [clamp(gape*(1-touch)+touch*stretch),flex] as const
}

// One tile in material space. Mipmaps resolve fine enamel striae and tongue
// papillae into sheen at distance instead of flicker between consecutive pixels.
function tile(){
  const size=256
  const cells=new Uint8Array(size*size*4), rand=rng(391723)
  for(let i=0;i<cells.length;i++)cells[i]=Math.floor(rand()*256)
  const map=new DataTexture(cells,size,size,RGBAFormat)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

export function wax(){
  return new ShaderMaterial({
    side:DoubleSide,
    uniforms:{
      drag:{value:new Vector2()},gravity:{value:new Vector3(0,-1,0)},
      pores:{value:tile()},eye:{value:new Vector3()}, clock:{value:0}, gape:{value:0},
      blood:{value:0}, chip:{value:0}, shard:{value:-1}, exposure:{value:0},
    },
    vertexShader:`
    #include <morphtarget_pars_vertex>
    #include <skinning_pars_vertex>
    #include <clipping_planes_pars_vertex>
    attribute vec4 _surface;
    uniform float clock,gape,shard;
    uniform vec2 drag;
    uniform vec3 gravity;
    varying vec4 tissue;
    varying vec3 rest,live,N;
    varying vec2 atlas;
    void main(){
      #include <skinbase_vertex>
      #include <beginnormal_vertex>
      #include <morphnormal_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <morphtarget_vertex>
      #include <skinning_vertex>
      rest=position;
      N=objectNormal;
      atlas=uv;
      tissue=_surface;
      if(tissue.x>5.5){
        float t=clamp(shard,0.,.49);
        float a=t*24.;
        mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
        vec3 pivot=vec3(.069,-.444,.57);
        vec3 p=transformed-pivot;
        p.xy=r*p.xy;
        p.yz=r*p.yz;
        N.xy=r*N.xy;
        N.yz=r*N.yz;
        transformed=p+pivot+vec3(.35*t,.42*t-4.9*t*t,1.31*t);
      }
      if(tissue.x>4.5&&tissue.x<5.5){
        float film=tissue.w;
        float pull=smoothstep(.22,.6,drag.x+.21*cos(film*3.1));
        float axial=tissue.z-.41-.08*sin(film*4.);
        float core=1.-smoothstep(.0,.32,abs(axial));
        float rad=(.00046+.00027*cos(film*2.7))*(1.+9.*pow(1.-clamp(tissue.y,0.,1.),5.));
        // Reduce the cross-section before the break, then gather a meniscus
        // on the surviving ends. The embedded rings have zero displacement.
        float knot=1.-smoothstep(.0,.077,abs(abs(axial)-.31*pull));
        float squeezed=.84*pull*core;
        float bead=1.77*knot*smoothstep(.47,.95,pull);
        transformed+=normalize(objectNormal)*rad*(bead-squeezed)*tissue.y;
        transformed+=gravity*(.012*drag.x+.019*drag.y)*tissue.y;
        transformed.x+=(.004*sin(clock*2.7+film*6.+tissue.z*2.)+.012*drag.y)*tissue.y;
        transformed.z+=.017*drag.y*tissue.y;
      }
      if(tissue.x>3.5&&tissue.x<4.5){
        transformed.xy+=vec2(.004,.0015)*sin(clock*4.+atlas.y*6.)*atlas.y;
      }
      live=transformed;
      #include <project_vertex>
      #include <clipping_planes_vertex>
    }
    `,
    fragmentShader:`
    #include <clipping_planes_pars_fragment>
    varying vec3 rest,live,N;
    varying vec4 tissue;
    varying vec2 atlas;
    uniform sampler2D pores;
    uniform vec3 eye;
    uniform float clock,gape,blood,chip,shard,exposure;
    uniform vec2 drag;
    float sat(float a){return clamp(a,0.,1.);}
    float bell(float v){return exp(-v*v);}
    float shine(vec3 n,vec3 e,vec3 src,float power){
      return pow(sat(dot(normalize(src+e),n)),power);
    }
    void main(){
      #include <clipping_planes_fragment>
      float type=tissue.x;
      vec3 v=normalize(eye-live);
      vec3 n=normalize(N);
      if(dot(n,v)<0.)n=-n;
      vec2 uv=rest.xy+vec2(.73,.41)*rest.z;
      vec4 coarse=texture2D(pores,.22*uv)-.5;
      vec4 fine=texture2D(pores,2.1*uv+.006*coarse.rg)-.5;
      vec3 mottling=coarse.xyz+.52*fine.xyz;
      vec3 source=normalize(vec3(-.31,-.34,1.14)-live);
      vec3 sidelight=normalize(vec3(.79,-.67,.33));
      vec3 bounce=normalize(vec3(.51,-.47,-.74));
      float fres=pow(1.-sat(dot(n,v)),3.);
      float irr=sat(dot(n,source)*.77+.23);
      float rim=sat(dot(n,sidelight));
      float depth=smoothstep(-.28,.6,live.z);
      float diffuse=.044+.72*irr+.16*rim+.093*sat(dot(n,bounce));
      float light=.046+.95*depth*depth;
      float wet=.27;
      float pigment=0.;
      float fresh=0.;
      float film=0.;
      float albedo=.25;
      float scatter=.01;
      if(type<.5||type>5.5){
        if(type>5.5&&(shard<0.||shard>.41))discard;
        float c=tissue.y, h=tissue.z, seed=tissue.w;
        float thin=1.-smoothstep(.0,.54,h);
        float enamel=1.-smoothstep(.58,1.11,h+.21*abs(c));
        float lines=texture2D(pores,vec2(c*.221+seed,.032*h)).r;
        float calc=coarse.g*.43+.61+.20*lines+.19*fine.y;
        float age=.04+.48*smoothstep(.57,1.02,h+.36*abs(c)+.16*coarse.r);
        float notch=0.;
        if(seed>1.){
          float fault=abs(c-.075-h*.219-sin(17.*h)*.087-.051*coarse.b);
          notch=chip*(1.-smoothstep(.007,.017+fwidth(c),fault))*(1.-smoothstep(.24,.71,h));
          notch+=chip*thin*.41*smoothstep(-.18,.21,c);
        }
        albedo=(.374+.23*enamel+.057*seed)*calc*(1.-age)*(1.-.91*sat(notch));
        n=normalize(n+vec3(.033*(lines-.5),0.,0.)+.034*mottling);
        wet=.27+.078*coarse.y;
        scatter=(.093*thin+.03*fres)*(.46+.54*sat(-n.z));
        // Blood collects in the fissure and at the neck. Preserve the edge.
        pigment=blood*sat(age*1.72-.35+.48*mottling.x+notch*.72);
        fresh=.51*notch;
        light*=.37+.63*sat(.89+coarse.g*.17-abs(live.x)*1.47);
      }else if(type<4.5){
        float ridges=sin(rest.y*324.+sin(rest.x*77.)+coarse.r);
        float phase=58.*uv.x+8.*sin(13.*uv.y)+coarse.z*1.8;
        float vein=sin(phase)+.61*sin(37.*uv.y-23.*uv.x)+.31*cos(41.*uv.x);
        float capillary=bell(vein/.14)*sat(.11+coarse.b+.48*fine.x);
        float mucosa=.74+.48*coarse.r+.37*fine.z+.05*ridges-.21*capillary;
        float occlusion=1.;
        n=normalize(n+.17*fine.xyz+.10*coarse.xyz);
        if(type<1.5){
          occlusion=.49+.47*tissue.y+.21*abs(tissue.z);
          pigment=blood*sat(.57+.59*mottling.y+.39*capillary);
          albedo=.18;
          fresh=sat(.51+.57*coarse.w);
          scatter+=.013;
        }else if(type<2.5&&tissue.z<-.5){
          float fold=smoothstep(.22,1.,tissue.y);
          albedo=.139;
          pigment=blood*sat(.57+.37*mottling.x+capillary);
          occlusion=1.-.86*fold;
          wet=.17*(1.-fold);
          scatter=.005*(1.-fold);
        }else if(type<2.5){
          float fold=.29*bell((rest.z-.1)/.11)*tissue.y;
          albedo=.169+.035*tissue.z;
          pigment=blood*sat(.23+.35*mottling.y+capillary);
          occlusion=.61+.37*tissue.w-fold;
        }else if(type<3.5){
          float papilla=texture2D(pores,vec2(1.47,1.8)*rest.xz).b;
          float sulcus=bell((rest.x+.004*sin(21.*rest.z))/.017);
          albedo=.18+.007*ridges+.039*papilla;
          occlusion=.72-.27*sulcus;
          pigment=blood*sat(.34+.29*coarse.r+.33*coarse.z+.21*sulcus);
          fresh=.62;
          wet=.17+.28*papilla;
        }else{
          albedo=.17;
          wet=.38;
          pigment=blood*.42;
        }
        albedo*=max(.15,mucosa)*occlusion;
        wet*=occlusion;
        scatter+=.006+.012*fres;
        light*=.39+.61*gape+.17*exposure;
      }else{
        float strand=tissue.w;
        float cut=smoothstep(.33,.61,drag.x+.21*cos(strand*3.1));
        if(max(gape,drag.y)<.035||abs(tissue.z-.41-.08*sin(strand*4.))<.31*cut)discard;
        float meniscus=1.-smoothstep(.41,.999,tissue.y);
        film=.025+.11*meniscus+fres*.57;
        wet=1.1;
        albedo=.023;
      }
      float glossy=shine(n,v,source,47.)*.32+shine(n,v,sidelight,91.)*.63;
      glossy+=shine(n,v,bounce,68.)*.54+shine(n,v,source,258.)*1.73;
      glossy+=shine(n,v,normalize(vec3(.33,.51,-.85)),134.)*.67;
      // Wet film picks up an oblong fluorescent strip in the corridor.
      vec3 refl=reflect(-v,n);
      glossy+=bell((refl.y-.13)/.048)*bell((refl.x+.34)/.57)*sat(refl.z)*1.18;
      float diffuseValue=albedo*diffuse+scatter;
      vec3 base=mix(vec3(diffuseValue),vec3(.124+.186*fresh,.014,.014)*(.21+.83*irr),sat(pigment));
      vec3 val=base*light+(film+wet*glossy)*(.13+.87*light);
      gl_FragColor=vec4(val,1.);
    }`
  })
}
