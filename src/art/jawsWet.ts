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

// A single periodic field for both actors. A carries diffuse stains, B rounded
// papillae and RG the signed relief slopes. The mip chain averages slopes to
// flat, so a distant crown loses texture without glittering as the jaw turns.
let tissuePixels: Uint8Array<ArrayBuffer> | undefined
const size=256
function tissueTile(){
  const cells=new Uint8Array(size*size*4), rand=rng(391723)
  const stains=new Float32Array(size*size), bumps=new Float32Array(size*size)
  function dab(count:number,lo:number,span:number,amount:number){
    for(let i=0;i<count;i++){
      const u=rand()*size,v=rand()*size,r=lo+rand()*span
      const gain=amount?(2*rand()-1)*amount:.58+rand()*.42
      for(let y=Math.ceil(v-r);y<v+r;y++){
        const dy=(y-v)/r, row=(y&255)*size
        for(let x=Math.ceil(u-r);x<u+r;x++){
          const dx=(x-u)/r,d=1-dy*dy-dx*dx
          if(d<=0)continue
          const index=row+(x&255)
          if(amount)stains[index]+=gain*d*d*d
          else bumps[index]=Math.max(bumps[index],gain*d*d)
        }
      }
    }
  }
  dab(540,5,12,.34)
  dab(2700,2,5,.22)
  dab(5200,1.8,1.8,0)
  for(let i=0;i<bumps.length;i++){
    const x=i&255,row=i-x
    const l=row+((x-1)&255),r=row+((x+1)&255),u=(i-256)&65535,d=(i+256)&65535
    cells[4*i]=Math.round(255*clamp(.5+.53*(bumps[l]-bumps[r])+.46*(stains[l]-stains[r])))
    cells[4*i+1]=Math.round(255*clamp(.5+.53*(bumps[u]-bumps[d])+.46*(stains[u]-stains[d])))
    cells[4*i+2]=Math.round(255*bumps[i])
    cells[4*i+3]=Math.round(255*clamp(.5+stains[i]))
  }
  return cells
}
function tile(){
  const map=new DataTexture(tissuePixels??=tissueTile(),size,size,RGBAFormat)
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
      float polish=1., strip=1.;
      if(type<4.5||type>5.5){
        if(type>5.5&&(shard<0.||shard>.41))discard;
        float c=tissue.y, h=tissue.z, seed=tissue.w;
        // Anatomical charts. The wrap direction has an integer period on
        // closed surfaces. Use the actual labial span on the capped crowns.
        vec2 uv=atlas*vec2(1.,.79);
        if(type<.5||type>5.5){
          // Radial depth keeps the occlusal texture perpendicular to the
          // arch even where the molars turn ninety degrees into the cheek.
          float radial=length(rest.xz-vec2(0.,.136));
          uv=vec2(.107*c+.017*h,.212*h+2.18*radial-.437)+seed;
        }else if(type<1.5)uv=atlas*vec2(3.21,1.)+seed*.13;
        else if(type<2.5)uv=atlas*(h<-.5?vec2(3.21,.31):vec2(4.,1.77));
        // A dorsal projection avoids the pole of the tongue's closed tip.
        else if(type<3.5)uv=vec2(2.46*rest.x,2.38*rest.z-2.06*rest.y);
        uv+=.21*rest.xy+.14*rest.zy;
        vec4 field=texture2D(pores,uv);
        // Rotate the fine relief relative to the stain field. Integer
        // coefficients preserve the period, also at the palatal midline.
        vec4 detail=texture2D(pores,mat2(3.,-2.,2.,3.)*uv+.043*field.aa+.011*field.rg);
        float stain=field.a-.5, fleck=detail.a-.5;
        float top=field.b+.45*detail.b;
        vec2 slope=(field.rg-.5)+.165*vec2(3.*detail.r-2.*detail.g-.5,2.*detail.r+3.*detail.g-2.5);
        // Transport the slope into the posed surface frame, including the
        // tongue as it retracts, without adding tangents or skin attributes.
        vec3 a=cross(dFdy(live),n),b=cross(n,dFdx(live));
        vec2 dx=dFdx(uv),dy=dFdy(uv);
        vec3 U=a*dx.x+b*dy.x,V=a*dx.y+b*dy.y;
        vec3 relief=(U*slope.x+V*slope.y)*inversesqrt(max(1.e-20,max(dot(U,U),dot(V,V))));
        float bump=.36;
        if(type<.5||type>5.5){
          float thin=1.-smoothstep(.0,.39,h);
          float side=smoothstep(.57,1.,abs(c));
          float edge=h+.24*side+.26*stain+.097*fleck;
          float root=smoothstep(.49,1.05,edge);
          // Curved rods over the dentine. Labial lobes peter out by
          // the neck. Cooler, worn incisal rims transmit more light.
          float drift=c+.063*sin(5.*h+seed*9.)+.078*stain+.023*fleck;
          vec4 rods=texture2D(pores,vec2(.165*drift+seed,.049*h+.31*seed));
          float lobe=bell((abs(drift)-.39)/.14)*bell((h-.27)/.32);
          float silt=smoothstep(.59,.83,rods.a+.45*stain+.12*top);
          float pit=silt*(.16+.84*sat(side+root+.76*thin));
          float notch=0.;
          if(seed>1.){
            float fault=abs(c-.075-h*.219-sin(17.*h)*.087-.051*stain);
            notch=chip*(1.-smoothstep(.007,.017+fwidth(c),fault))*(1.-smoothstep(.24,.71,h));
            notch+=chip*thin*.41*smoothstep(-.18,.21,c);
          }
          float ivory=.424+.051*clamp(seed,-.5,.5)+.19*stain+.072*fleck+.074*(rods.a-.5);
          albedo=ivory*(1.-.52*root-.24*side)*(1.-.16*lobe-.31*pit-.17*thin)*(1.-.91*sat(notch));
          bump=.119+.135*root+.21*pit;
          n=normalize(n+vec3(.049*rods.r-.0245,.019*fleck,0.));
          polish=sat(.64+.93*stain+.39*fleck-.39*root-.41*pit);
          wet=(.088+.238*polish+.093*fres)*(1.-.5*sat(notch));
          strip=.16+.36*polish;
          scatter=(.093*thin+.03*fres)*(.46+.54*sat(-n.z))*(1.-.68*side);
          // Fluid stays in interdental pockets and along the chipped edge.
          pigment=blood*sat(.89*root-.23+.54*stain+.47*pit+.46*side*root+notch*.72);
          fresh=.51*notch;
          light*=.37+.63*sat(.89+fleck*.17-abs(live.x)*1.47);
        }else{
          // Vessels branch with the mottled tissue. Fade the narrow
          // channels as soon as the footprint exceeds their width.
          float vessel=stain+.097*fleck+.021*top;
          float span=fwidth(vessel);
          float capillary=bell((vessel-.09)/(.021+.33*span))*sat(.095+.94*fleck-.67*span+.149*top);
          float mucosa=.76+.54*stain+.33*fleck+.11*top-.21*capillary;
          float occlusion=1.;
          polish=sat(.49+1.31*stain+.56*fleck+.28*top);
          strip=.22+.4*polish;
          wet=.157+.202*polish;
          if(type<1.5){
            float valley=1.-c;
            float cuff=bell((h-.72-.22*stain)/.23);
            occlusion=.48+.45*c+.17*abs(h)-.14*cuff;
            pigment=blood*sat(.42+.51*stain+.39*capillary+.23*valley+.21*cuff);
            albedo=.186;
            fresh=sat(.51+.57*fleck+.29*cuff);
            scatter+=.013;
            wet+=.18*cuff;
          }else if(type<2.5&&h<-.5){
            float fold=smoothstep(.22,1.,c);
            albedo=.139;
            pigment=blood*sat(.57+.37*stain+capillary);
            occlusion=1.-.86*fold;
            wet=.17*(1.-fold);
            scatter=.005*(1.-fold);
          }else if(type<2.5){
            float fold=.29*bell((rest.z-.1)/.11)*c;
            albedo=.169+.035*h;
            pigment=blood*sat(.23+.35*stain+capillary);
            occlusion=.61+.37*seed-fold;
          }else if(type<3.5){
            float sulcus=bell((rest.x+.005*sin(12.*h)+.009*stain)/.018)*c;
            float papilla=c*sat(top-.13*stain+.17*(detail.b-.34));
            albedo=.181+.063*papilla+.032*fleck;
            occlusion=.76-.31*sulcus;
            pigment=blood*sat(.34+.29*stain+.18*fleck+.27*sulcus-.122*papilla);
            fresh=.62;
            wet=.19+.26*papilla+.16*sulcus;
            bump=.28+.38*c;
            scatter+=.013*papilla;
          }else{
            albedo=.17;
            wet=.21+.28*polish;
            pigment=blood*.42;
          }
          albedo*=max(.15,mucosa)*occlusion;
          wet*=occlusion;
          scatter+=.006+.012*fres;
          light*=.39+.61*gape+.17*exposure;
        }
        n=normalize(n+bump*relief);
      }else{
        float strand=tissue.w;
        // The last films retract onto the molars as the tongue lifts, before
        // the eye travels between them. Do not cut them with the near plane.
        float retract=smoothstep(.04,.79,exposure-.17*sin(strand*3.84));
        float cut=max(smoothstep(.33,.61,drag.x+.21*cos(strand*3.1)),2.29*retract);
        if(max(gape,drag.y)<.035||abs(tissue.z-.41-.08*sin(strand*4.))<.31*cut)discard;
        float meniscus=1.-smoothstep(.41,.999,tissue.y);
        film=.025+.11*meniscus+fres*.57;
        wet=1.1;
        albedo=.023;
      }
      float glossy=shine(n,v,source,47.)*.32+shine(n,v,sidelight,91.)*.63;
      glossy+=shine(n,v,bounce,68.)*.54+shine(n,v,source,81.+177.*polish)*(.39+1.34*polish);
      glossy+=shine(n,v,normalize(vec3(.33,.51,-.85)),134.)*.67;
      // Wet film picks up an oblong fluorescent strip in the corridor.
      vec3 refl=reflect(-v,n);
      glossy+=bell((refl.y-.13)/.048)*bell((refl.x+.34)/.57)*sat(refl.z)*1.18*strip;
      float diffuseValue=albedo*diffuse+scatter;
      vec3 base=mix(vec3(diffuseValue),vec3(.124+.186*fresh,.014,.014)*(.21+.83*irr),sat(pigment));
      vec3 val=base*light+(film+wet*glossy)*(.13+.87*light);
      gl_FragColor=vec4(val,1.);
    }`
  })
}
