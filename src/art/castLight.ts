import {
  Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, PlaneGeometry, Quaternion,
  ShaderMaterial,Vector3,Vector4,BufferAttribute,SphereGeometry,type SkinnedMesh
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {wardrobe,type Player} from './castMotion'
import {fitWrists,fingerVolume} from './castWrists'
import {fitNape} from './castNape'
import {role,longCoat} from './castIdentity'
import {faceRelief,eyeFilm,orbitalSkin} from './castFeatures'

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
// Mandibular width, age of the folds, nasal bridge, exposed scalp.
// In skull space all attached hair, masks, spectacles and jaws deform together.
export const portraits=[
  [-.64,.33,-.18,0],[.46,.57,.45,0],[-.32,.42,.13,0],
  [-.66,.97,.76,1],[.29,.73,.01,0],[.27,.25,-.28,0],
  [.07,.86,.54,0],[-.47,.34,-.03,0],[-.36,.51,.31,0],
  [.47,.43,.28,0],[-.58,.27,-.23,0],[.64,.81,.72,1],
  [-.28,.49,-.13,0],[-.45,.29,.04,0],[.07,.2,-.25,0],[.28,.71,.58,0]
] as const

/** In the raised-arm poses the two influences on an upward-facing sleeve
 * can flatten it against the clavicle. Back the seam with a fitted gusset
 * and turn the open cuff hem under the wrist. Preserve the cloth volume
 * over the elbow in deep flexion. All six panels join the
 * existing shared buffer, skeleton and material at load time. */
export function tailorWard(ward:SkinnedMesh){
  const source=ward.geometry
  if(source.attributes.finger)return
  const cloth=[source]
  for(const d of [-1,1])for(const part of ['shoulder','elbow','cuff']){
    const cuff=part==='cuff',elbow=part==='elbow'
    const bone=(cuff||elbow?'elbow':'clavicle')+(d<0?'R':'L')
    const joint=ward.skeleton.bones.findIndex(b=>b.name===bone)
    if(joint<0)throw Error('Manca l’articolazione della manica '+bone)
    const panel=new SphereGeometry(1,16,cuff?6:10)
    const position=panel.attributes.position,count=position.count
    const layer=new BufferAttribute(new Uint8Array(count*2),2)
    const indices=new BufferAttribute(new Uint16Array(count*4),4)
    const weights=new BufferAttribute(new Uint8Array(count*4),4,true)
    for(let i=0;i<count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      const fold=Math.sin(4*y+9*x)*Math.cos(6*z+3*d)
      if(cuff)position.setXYZ(i,d*.232+x*.036,.857+y*.006,.014+z*.035)
      else if(elbow){
        // A dart gathered at the olecranon. The cuff and the elbow pad
        // rotate together. The opposing upper sleeve slides over the fold.
        const dart=Math.cos(19*y+3*x)*Math.sin(3*z+2*d)
        position.setXYZ(i,d*.232+x*(.055+.0021*fold),1.105+y*(.062+.002*fold),
          -.026+z*(.056+.0028*dart))
      }
      else position.setXYZ(i,d*(.171-.013*y)+x*(.065+.0023*fold),1.358+y*.058+fold*.002,z*(.056+.0031*fold))
      layer.setXY(i,cuff?8:2,cuff?28:(elbow?86:99)+17*fold+14*y)
      indices.setX(i,joint)
      weights.setX(i,1)
    }
    panel.computeVertexNormals()
    panel.setAttribute('_cloth',layer)
    panel.setAttribute('color',new BufferAttribute(new Float32Array(count*3),3))
    panel.setAttribute('skinIndex',indices)
    panel.setAttribute('skinWeight',weights)
    panel.morphTargetsRelative=true
    panel.morphAttributes.position=source.morphAttributes.position!.map(()=>new BufferAttribute(new Float32Array(count*3),3))
    cloth.push(panel)
  }
  const fitted=mergeGeometries(cloth)
  for(const g of cloth)g.dispose()
  ward.geometry=fitted
}

/** Additional per-digit coordinates recovered from the original separate
 * longitudinal loops. Zero on every non-hand surface and clothing piece. */
export function knuckles(mesh:SkinnedMesh){
  const g=mesh.geometry
  if(g.attributes.finger)return
  const src=g.attributes.skinIndex
  const fingers=new BufferAttribute(new Float32Array(src.count*2),2)
  if(mesh.name==='Token8')for(let i=0;i<src.count;i++)fingers.setX(i,-1)
  if(mesh.name==='Ward'){
    const neck=mesh.skeleton.bones.findIndex(b=>b.name==='cervical')
    for(let i=0;i<src.count;i++){
      if(g.attributes._cloth.getX(i)===5)fingers.setX(i,-2)
      if(src.getX(i)===neck&&g.attributes._cloth.getX(i)===1)fingers.setX(i,-3)
    }
  }
  if(mesh.name==='Ward')for(const side of ['L','R']){
    const wrist=mesh.skeleton.bones.findIndex(b=>b.name==='wrist'+side)
    const elbow=mesh.skeleton.bones.findIndex(b=>b.name==='elbow'+side)
    // Negative longitudinal coordinate marks the deforming sleeve. Keep
    // both layers on the same triangles across the elbow and cuff.
    for(let i=0;i<src.count;i++)if(src.getX(i)===elbow)fingers.setY(i,-1)
    const members=[]
    for(let i=0;i<src.count;i++)if(src.getX(i)===wrist)members.push(i)
    for(const [j,id] of members.slice(-500).entries()){
      fingers.setXY(id,1+Math.floor(j/100),Math.floor((j%100)/10)/9)
    }
  }
  g.setAttribute('finger',fingers)
  if(mesh.name==='Ward'){
    fitWrists(mesh)
    fitNape(mesh)
  }
}

const shared=`
  uniform vec4 form,expression,effort,features,finalReflex;
  uniform float letterGrip;
  uniform float thumbHold;
  uniform vec4 cutSite;
  uniform float stainAge,surge;
  uniform vec3 lamp;
  uniform vec4 silhouette;
  uniform float focus,reveal,flip,identity,deck,grille,gauntlet,portrait;
  varying vec2 layer,tex,digit;
  varying vec3 norm,world,rest;
  float falloff(float x){return exp(-x*x);}
`
const vertex=`
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  attribute vec2 _cloth,finger;
  ${shared}
  void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    layer=_cloth;
    // Avoid interpolating unrelated material numbers (including steel
    // and eyes) between the trim and the sleeve on one strip of faces.
    if(finger.y<-.5)layer.x=2.;
    tex=uv;
    digit=finger;
    rest=position;
    #ifdef USE_MORPHTARGETS
      // The thumb opposes first. Distal phalanges then wrap in staggered
      // order. At full contact use the exact calibrated morph, unmodified.
      if(finger.x>.5){
        int grip=position.x>0.?1:0;
        float f=morphTargetInfluences[grip];
        float offset=finger.x>4.5?-.14:.09-.027*finger.x;
        float advance=clamp(f+4.*f*(1.-f)*(-offset+.023-.056*finger.y),0.,1.);
        if(grip==0&&finger.x>4.5)advance=max(advance,thumbHold);
        transformed+=getMorph(gl_VertexID,grip,0).xyz*(advance-f);
        ${fingerVolume}
      }
    #endif
    if(finger.x< -2.5){
      // Raise the larynx with the intake of breath, while leaving the
      // nuchal attachment and both edges of the collar undisturbed.
      float lift=falloff((rest.y-1.521)/.022)*falloff(rest.x/.022)*smoothstep(.007,.032,rest.z);
      transformed.y+=lift*.006*effort.x;
      transformed.z+=lift*.0019*effort.z;
    }else if(position.y>1.536){
      float a=abs(rest.x),y=rest.y,z=rest.z;
      float side=smoothstep(-.009,.009,rest.x)*2.-1.;
      float sideAge=sin(identity*1.715+side*.77);
      float squint=clamp(expression.w,0.,1.);
      // The cornea stays put. Each eyelid follows the sagittal arc
      // through the blink and stops at the common tear line.
      float closed=clamp(expression.x+.12*squint+.059+.32*effort.y+.027*sideAge,0.,1.);
      closed=clamp(closed+.151*side*finalReflex.z,0.,1.);
      if(abs(_cloth.x-26.)<.1)transformed.z-=.00084*closed;
      if(abs(_cloth.x-17.5)<.51){
        float u=uv.x;
        float height=pow(max(0.,sin(3.14159265*u)),.76);
        float roll=closed*(1.-smoothstep(.0,1.,uv.y));
        float upperLid=float(_cloth.x<17.5);
        float distance=mix(-.00398,.0055,upperLid);
        float target=-.00104-.00046*sin(3.14159265*u);
        float travel=mix(distance,target,roll);
        float ratio=travel/(travel<0.?.00398:.0055);
        float glide=(.00126+.00054*falloff((a-.0305)/.00685))*(1.-ratio*ratio);
        transformed.y+=height*(travel-distance);
        transformed.z+=height*glide;
        y=transformed.y;
        z=transformed.z;
      }
      float face=smoothstep(.02,.083,z);
      // Vertices on opposite sides of the UV cut can differ by less
      // than a nanometre. A sign jump would tear the bridge of the nose.
      // The same demarcations are applied to skin, eyelashes, enamel,
      // spectacles and headwear so changes remain continuous at the UV cuts.
      float noseWing=falloff((a-.012)/.012)*falloff((y-1.638)/.016);
      float jaw=falloff((y-1.583)/.042);
      float cheek=falloff((y-1.632)/.019)*falloff((a-.049)/.022);
      float bridge=falloff(a/.02)*falloff((y-1.644)/.024);
      float mouth=falloff(a/.033)*falloff((y-1.6)/.016);
      float orbit=falloff((a-.03)/.018)*falloff((y-1.672)/.013);
      // The same analytic profile covers scalp, pinna, brows and jaw.
      float arch=sin(identity*.91),lengthOfFace=sin(identity*2.33+.31);
      transformed.x+=side*face*(.0042*arch*noseWing-.0024*lengthOfFace*orbit+.0028*cheek*lengthOfFace);
      transformed.y+=face*(.0038*lengthOfFace*jaw+.0019*arch*bridge);
      transformed.x*=1.+jaw*form.x*.11+.022*form.y*falloff((y-1.695)/.047)+.117*falloff((y-1.565)/.018);
      transformed.y-=(.006+.009*form.w)*smoothstep(1.698,1.79,y);
      transformed.x-=side*.0041*cheek*form.y;
      transformed.z+=face*(.008*bridge*form.z-.0049*cheek*form.y+.0031*jaw*form.x);
      transformed.y+=face*(.0017*side*sin(identity+1.)*orbit-.0024*mouth*form.y);
      // Opposed margins travel from the same curved seam. Let the
      // lower incisors move in one piece, rather than stretching enamel.
      float lx=clamp(rest.x/.025,-1.,1.);
      float aperture=pow(max(0.,cos(lx*1.57079633)),.78);
      float seam=1.598+.00125*aperture+.00069*falloff((abs(lx)-.27)/.22)-.00042*lx;
      float bite=clamp(effort.x,0.,1.16);
      float opening=.0138*bite;
      float under=1.-smoothstep(-.00092,.00092,y-seam);
      float lower=under*smoothstep(1.54,1.572,y)*face;
      float corner=.22+.78*aperture;
      float dental=float(abs(_cloth.x-23.5)<.51);
      float bottom=float(abs(_cloth.x-24.)<.1);
      float depress=mix(lower*mix(.59+.33*falloff(a/.034),corner,mouth),.096+.746*bottom,dental);
      float elevate=(1.-under)*aperture*falloff((y-seam)/.010)*face;
      transformed.y+=opening*(.237*elevate*(1.-dental)-.82*depress);
      transformed.z-=.21*opening*depress;
      transformed.x*=1.+mouth*(.122*form.x+.085*effort.w-.061*bite)*(1.-dental);
      transformed.z+=face*(.003*mouth*form.z+.0026*bridge*sin(identity));
      float nasal=falloff((a-.011)/.007)*falloff((y-1.635)/.015);
      transformed.x+=side*nasal*face*(.0017*effort.x+.0029*form.z);
      transformed.y+=.0031*form.z*nasal*face;
      float sideShape=sin(identity*2.383-.38);
      // A shared displacement field keeps brow, dome and margins in
      // register. The visible opening is covered from above first.
      float frown=falloff((a-.025)/.023)*falloff((y-1.691)/.01)*face;
      float orb=falloff((a-.032)/.029)*falloff((y-1.673)/.021)*face;
      float lip=falloff((a-.021)/.011)*falloff((y-1.6)/.008)*face;
      float chin=falloff((y-1.569)/.024)*face;
      transformed.x+=side*(orb*(.0028*sideShape-.0012*form.y)+.0023*lip*form.x);
      transformed.y+=orb*(.0011*sideAge+.0018*sideShape)
        +(.0042*sideAge-.0021*form.y+.0031*squint+.0052*effort.z)*frown
        -(.0015+.002*sideShape+.0048*squint)*lip+.0031*chin*sideShape;
      transformed.z+=face*(.0045*cheek*sideShape+.004*chin*form.z);
      // Raise the inner brow alone, then pull the lower lip in against
      // the teeth. Move both margins together near the corners.
      float appeal=finalReflex.x+.53*finalReflex.y;
      float inner=falloff((a-.014)/.016);
      transformed.y+=appeal*(.0038*inner-.0014)*frown;
      transformed.x-=side*.0019*inner*frown*appeal;
      float lastWord=finalReflex.w*(finalReflex.y+.74*side*finalReflex.z);
      transformed.y-=lastWord*.0035*lip*(1.-dental);
      transformed.z-=lastWord*.0017*mouth*(1.-dental);
      ${faceRelief}
    }
    // Upper-back curvature, a fuller thorax or a narrow waist change
    // both surfaces of the coat in bind space. Hands and ankles are exempt.
    float coat=step(.5,_cloth.x)*step(.808,rest.y)*(1.-step(1.502,rest.y));
    if(coat>.5&&abs(_cloth.x-1.)>.3){
      float girth=falloff((rest.y-1.144)/.21)*silhouette.x;
      float sleeve=smoothstep(.15,.256,abs(rest.x));
      float upper=falloff((rest.y-1.422)/.092);
      float fastening=step(abs(_cloth.x-6.),.1)*step(abs(rest.x),.008)*step(.08,rest.z);
      if(silhouette.y>.5&&(abs(_cloth.x-2.)<.1||fastening>.5)){
        float lining=falloff(rest.x/.179)*(1.-smoothstep(1.38,1.475,rest.y))*smoothstep(.85,.96,rest.y);
        transformed.z*=1.-.136*lining;
        transformed.x*=1.-.049*lining;
      }
      transformed.z+=rest.z*girth*.186;
      transformed.x*=1.+.069*girth;
      transformed.y-=sleeve*upper*(.012+.006*silhouette.x);
      float gather=sin(97.*rest.y+18.*rest.x+26.*rest.z+identity)*falloff((rest.y-1.082)/.107);
      float crease=sin(155.*rest.y+60.*rest.x-48.*rest.z)*falloff((rest.y-1.36)/.086);
      float wrinkle=.0048*gather+.0038*crease;
      if(gauntlet>.5&&gauntlet<3.5&&finger.y<-.5){
        float binding=falloff((rest.y-1.066)/.009)+falloff((rest.y-.889)/.005);
        wrinkle+=.0026*binding+.0015*(1.-smoothstep(1.058,1.076,rest.y));
      }
      float seam=(1.-smoothstep(.007,.026,abs(rest.x)))*step(.08,rest.z);
      transformed+=normal*wrinkle*(1.-seam);
    }
    if(abs(_cloth.x-11.)<.1||abs(_cloth.x-15.)<.1||abs(_cloth.x-4.)<.1){
      float tail=(1.-smoothstep(.59,.955,rest.y))*smoothstep(.27,.58,rest.y);
      transformed.z+=tail*(.022*silhouette.w+.017*silhouette.z*(2.*smoothstep(-.016,.016,rest.x)-1.));
      transformed.x+=.011*tail*silhouette.z;
    }
    #include <skinning_vertex>
    norm=inverseTransformDirection(transformedNormal,viewMatrix);
    vec4 p=modelMatrix*vec4(transformed,1.);
    world=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`
const fragment=`
  uniform vec3 albedo;
  uniform sampler2D derma;
  uniform float mapped;
  ${shared}
  ${grain}
  float material(float n){return 1.-step(.3,abs(layer.x-n));}
  float oval(vec2 p,vec2 span){vec2 q=p/span;return exp(-dot(q,q));}
  // Project the same .176 m rods and handrail used by Threshold.grate
  // onto the actor, with increasing penumbra away from the bars.
  float fence(vec3 source){
    float ray=(source.x-world.x);
    float k=(-3.282-world.x)/(abs(ray)<.001?-.001:ray);
    vec3 q=mix(world,source,k);
    float gate=step(.0,k)*step(k,1.)*step(abs(q.z+5.87),1.87)*step(.47,q.y-deck)*step(q.y-deck,3.125);
    float penumbra=.016+.033*clamp(k,0.,1.);
    float rod=abs(mod(q.z+5.87+.088,.176)-.088);
    float bar=1.-smoothstep(.006,.013+penumbra,rod);
    float rail=1.-smoothstep(.015,.043+penumbra,abs(q.y-deck-1.964));
    return 1.-grille*gate*max(bar,rail)*.71;
  }
  void main(){
    // The fitted Matilde sculpt includes the whole cranium, neck and
    // shoulder roots. Remove the underlying shared head in bind space.
    if(portrait>.5&&rest.y>(portrait>1.5?1.544:1.462)&&(material(1.)>.5||material(7.)>.5||layer.x>16.5))discard;
    // Ettore has a receding hairline sculpted into his scalp.
    if(portrait>2.5&&material(5.)>.5)discard;
    // The fitted coat carries its own collar, lining and buttons.
    if(portrait>.5&&portrait<1.5&&rest.y>1.44&&material(8.)>.5)discard;
    vec3 N=normalize(norm),V=normalize(cameraPosition-world);
    if(dot(N,V)<0.)N=-N;
    vec3 L=normalize(lamp-world);
    vec3 back=normalize(vec3(-.6-world.x,2.2-world.y,-flip*18.-world.z));
    float face=material(1.),leather=material(4.),steel=material(6.),hair=material(5.);
    float eye=material(7.),lid=material(17.)+material(18.),brows=material(19.);
    float labial=material(20.),skin=face+material(10.)+lid+brows+labial+material(21.)+material(22.);
    float wool=material(11.),harness=material(12.),lens=material(13.),grey=material(14.);
    float canvas=material(15.),gum=material(16.);
    float textile=material(2.)+material(3.)+material(8.)+material(9.);
    float diffuse=face*.487+material(2.)*albedo.x+material(3.)*albedo.y+leather*.166+
      hair*albedo.z+steel*.365+eye*.7+material(8.)*(1.-albedo.x*.83)+material(9.)*.8+material(10.)*.24;
    diffuse+=wool*(.165+.392*albedo.x)+harness*.213+lens*.034+grey*.37+canvas*.766+gum*.088;
    diffuse+=.473*lid+.302*labial+.124*material(21.)+.037*material(22.);
    float occlusion=layer.y/127.;
    vec2 local=vec2(tex.x,rest.y);
    float wet=1.-smoothstep(.05,.35,rest.y-.08*noise(local*vec2(7.,18.)));
    float fleck=noise(64.*local+identity);
    float detail=1.-smoothstep(.45,1.5,length(fwidth(local))*197.);
    float polish=.016*textile+.031*skin+eye*.41+material(10.)*.102+leather*.12+
      hair*.043+steel*.86+wet*.117;
    polish+=.011*wool+.132*harness+.871*lens+.049*grey+.025*canvas+.089*gum;
    if(harness+gum+wool+canvas+grey+lens>.5){
      // Abrasion at raised seams, old water darkening the lower cloth
      // and the heat-pitted leather of the working apron.
      vec2 patchUV=vec2(rest.x+.463*rest.z,rest.y-.27*rest.z);
      float lint=noise(patchUV*vec2(59.,75.)+identity);
      float stain=noise(patchUV*vec2(18.,7.)-.713*identity);
      float cut=falloff(sin(3.14159265*tex.x)/.16);
      float strand=noise(rest.xz*253.+19.*rest.y);
      float scorch=smoothstep(.734,.948,lint*.79+stain*.21);
      float stitch=cut*(.4+.6*smoothstep(-.19,.13,sin(379.*rest.y)));
      diffuse*=.79+.31*lint+.19*stain-.52*scorch+
        (.23*harness+.17*canvas-.13*wool)*stitch+grey*(.59*strand-.29);
      polish*=.53+.71*stain+.52*stitch;
      polish+=.088*scorch*harness;
    }
    float reflected=0.;
    if(material(23.)+material(24.)>.5){
      float crown=falloff((tex.y-.36)/.39);
      float margin=falloff((tex.y-.153)/.097);
      float groove=noise(vec2(tex.x*47.,tex.y*3.)+identity);
      float opening=smoothstep(.02,.79,effort.x);
      float wear=.66+.25*crown+.091*margin+.082*groove;
      diffuse=(.29+.17*opening)*wear;
      occlusion=clamp(.24+.54*opening-.41*tex.y,.068,.8);
      polish=.019*margin+.038*opening;
    }else if(material(25.)>.5){
      diffuse=.089+.044*noise(rest.xy*288.);
      polish=.013*tex.y;
    }else if(material(26.)>.5){
      diffuse=.193;
      polish=.095;
    }else if(digit.x< -2.5){
      float tendon=falloff((abs(rest.x)-.022-.27*(rest.y-1.5))/.006);
      float throat=falloff(rest.x/.013)*falloff((rest.y-1.524)/.018);
      float fold=falloff((rest.y-1.512+rest.x*rest.x*4.)/.002);
      float collar=smoothstep(1.452,1.49,rest.y)*(1.-smoothstep(1.532,1.585,rest.y));
      occlusion*=.72+.29*collar;
      diffuse*=.96+.38*tendon+.32*throat-.17*fold+.18*(noise(rest.xy*141.+identity)-.5);
      polish*=.28;
    }else if(skin+eye>.5&&rest.y>1.53){
      // Millimetres in the neutral head keep lid folds and pores anchored
      // to the face through eyelid closure, yaw and grimace.
      vec2 p=vec2(abs(rest.x),rest.y-1.673)*1000.;
      float x=p.x,y=p.y,side=smoothstep(-.006,.006,rest.x)*2.-1.,age=form.y;
      float front=smoothstep(.019,.084,rest.z);
      float left=side*sin(identity+.9);
      float stepMM=max(length(fwidth(rest))*1000.,.24);
      float soft=.65+.22*min(stepMM,5.);
      vec2 skull=vec2(atan(rest.x,rest.z-.012)*.146+.5,(rest.y-1.545)*3.58+.03);
      vec3 pores=texture2D(derma,clamp(skull,.01,.99)).rgb;
      float balance=mix(0.,pores.b-.5,mapped);
      // Measure surface distance around the cheeks. Projecting z onto both
      // planar axes stretches the high frequencies at three-quarter views.
      vec2 poreUV=vec2(atan(rest.x,rest.z-.012)*.084,rest.y);
      float ageSpot=noise(poreUV*vec2(138.,128.)+identity)-.5;
      float mottled=noise(poreUV*vec2(59.,47.)+identity)-.5;
      float mid=(noise(391.*poreUV+identity)-.5)*(1.-smoothstep(.85,3.8,stepMM));
      float grain=(noise(1451.*poreUV+identity)-.5)*(1.-smoothstep(.32,1.43,stepMM));
      float socket=oval(p-vec2(31.,-1.),vec2(25.,17.));
      float brow=oval(p-vec2(33.+left,15.),vec2(28.,6.));
      float fold=falloff((x-17.+.46*(y+42.)+mottled)/(.97*soft+age))*falloff((y+54.)/16.);
      float nose=oval(p-vec2(9.,-43.),vec2(9.,3.9));
      float cleft=falloff((x-4.-.18*(y-19.))/.98)*falloff((y-22.)/12.);
      float bag=falloff((y+11.-.012*(x-31.)*(x-31.)+.54*left+mottled)/soft)*falloff((x-29.)/14.);
      float hollow=oval(p-vec2(47.,-38.),vec2(15.,17.));
      float socketLip=falloff((y-7.+.015*(x-31.)*(x-31.)+.2*left)/soft)*falloff((x-30.)/14.);
      float crease=falloff((y+6.9-.009*(x-29.)*(x-29.)-.3*left)/soft)*falloff((x-29.)/16.);
      float stubble=smoothstep(1.696,1.778,rest.y+.027*(1.-front))*(1.-smoothstep(1.736,1.79,rest.y));
      float dent=falloff((x-19.-.17*(y-14.))/(soft+.89))*falloff((y-27.)/17.);
      float forehead=falloff(sin(y*.281-.38*sin(x*.084)+.17*ageSpot)/.32)*oval(p-vec2(23.,39.),vec2(38.,14.));
      float moustache=oval(p-vec2(11.,-62.),vec2(15.,5.));
      float temples=oval(p-vec2(63.,14.),vec2(14.,21.));
      float smudge=oval(p-vec2(28.+2.*left,-12.),vec2(15.,7.));
      float river=x-29.-side*4.4+.12*(y+9.)+1.6*sin(.129*y+side)+ageSpot;
      float trace=falloff(river/1.16)*falloff((y+22.)/12.5)*smoothstep(4.,8.,-y);
      float scalpAge=age*form.w*smoothstep(1.68,1.724,rest.y+.039*(1.-front))*
        (1.-smoothstep(1.75,1.788,rest.y-.021*(1.-front)));
      float vein=falloff((x-55.+5.2*sin(y*.116+identity)+ageSpot*2.)/1.04)*falloff((y-32.)/24.);
      float spots=max(0.,ageSpot-.134)*age;
      float shade=.67*socket+.28*bag+.29*socketLip+.24*crease+.38*nose+.22*smudge+.28*trace
        +age*(.49*fold+.36*cleft+.39*hollow+.32*forehead+.27*temples+.28*vein)+.22*moustache;
      float abrasion=age*form.w*dent*max(0.,side);
      float reflectance=1.+.27*balance+.18*ageSpot+.16*mottled+.22*mid+.26*grain-.68*spots-.19*stubble*form.w;
      reflectance*=1.-scalpAge*(.18+.47*grain+.28*mid);
      reflectance*=1.-min(.79,front*(shade+.41*abrasion));
      float glisten=front*(.38*nose+.66*crease+.16*brow+.46*abrasion+.91*trace);
      if(eye>.5){
        // The glint is a reflection from the curved tear film. The
        // projected iris moves independently under that reflection.
        vec2 look=vec2(30.35+side*(3.25*clamp(expression.y,-1.,1.)+.48*left),-.44-1.6*expression.z);
        vec2 pupil=p-look;
        float r=length(pupil);
        float iris=1.-smoothstep(5.41-.42*soft,5.81+.42*soft,r);
        float fibre=noise(vec2(atan(pupil.y,pupil.x)*19.,r*.79)+identity);
        float ring=falloff((r-3.98)/1.53);
        float white=.326+.034*mottled-.22*abs(tex.x-.47);
        float veinlet=falloff((y+.91+sin(x*.48+left)+.36*mid)/(.17+.16*soft));
        white*=1.-.23*veinlet*smoothstep(7.,14.,r);
        diffuse=mix(white,.024+ring*(.072+.094*fibre+.036*left),iris);
        diffuse*=mix(.08,1.,smoothstep(2.29,2.96,r));
        float edge=min(tex.y,1.-tex.y);
        float shade=.65+.22*smoothstep(.02,.31,edge)-.31*tex.y;
        occlusion=shade*(.85+.11*cos((tex.x-.5)*3.14));
        float cornea=pow(max(0.,dot(N,normalize(L+V))),272.);
        vec3 ray=reflect(-V,N);
        float strip=falloff((ray.y-.36+.2*ray.x)/.049)*smoothstep(.26,.86,abs(ray.z));
        reflected=(cornea*.56+strip*.037)*smoothstep(.015,.16,edge);
        polish=.047;
        ${eyeFilm}
      }else if(brows>.5){
        float along=tex.x,across=tex.y;
        float hairline=noise(vec2(96.*along-7.*across,across*4.2)+identity);
        float taper=smoothstep(.03,.21,along)*(1.-smoothstep(.72,.99,along));
        float tuft=smoothstep(.085,.29,min(across,1.-across)+.25*(hairline-.44))*taper;
        diffuse=.432*(1.-(.4+.38*hairline)*tuft-.24*taper);
        diffuse=max(diffuse,.043+.063*hairline);
        polish=.007;
      }else{
        diffuse*=max(.15,reflectance);
        vec3 dx=dFdx(world),dy=dFdy(world);
        vec2 tx=dFdx(skull),ty=dFdy(skull);
        vec3 U=normalize(dx*ty.y-dy*tx.y+vec3(.000000001,0.,0.));
        vec3 W=normalize(dy*tx.x-dx*ty.x+vec3(0.,.000000001,0.));
        N=normalize(N+mapped*.39*((pores.r-.5)*U-(pores.g-.5)*W)+.051*(grain*U-mid*W));
        polish=mix(.012,.19,glisten)+.055*material(10.);
        if(lid>.5){
          float rim=falloff(tex.y/.092);
          float meniscus=falloff((tex.y-.103)/.059);
          reflected+=.054*meniscus*smoothstep(.14,.72,dot(N,normalize(V+L)));
          diffuse=mix(diffuse,.086,rim*material(17.));
          diffuse*=1.-.23*falloff((tex.y-.62)/.12);
          polish+=.067*rim;
        }
        if(labial>.5){
          float furrow=noise(vec2(94.*tex.x,6.*tex.y)+identity);
          diffuse*=.77+.39*furrow;
          polish+=.062*falloff((tex.y-.36)/.27);
        }
        if(material(22.)>.5)polish=0.;
      }
      ${orbitalSkin}
    }else if(digit.x>.1||skin>.5){
      // Coordinates ride on the unposed hand. The thumb and four pads
      // meet the crease at individual heights, even on a flexed wrist.
      float hand=sign(rest.x);
      float grain=noise(rest.yz*286.+rest.x*151.);
      float marble=noise(rest.yz*89.+identity);
      if(digit.x>.1){
        float arc=sin(6.283185*tex.x)*hand;
        float bed=falloff((digit.y-.847)/.131)*smoothstep(.34,.83,arc);
        float phalanx=digit.y+.013*arc;
        float fold=falloff((phalanx-.346)/.026)+falloff((phalanx-.674)/.023);
        float pleat=falloff((phalanx-.301)/.018)+falloff((phalanx-.635)/.015);
        diffuse*=.79-.28*fold-.116*pleat+.18*bed+.102*grain-.127*marble;
        polish+=.119*bed;
      }else{
        vec2 p=vec2(rest.z-.015,.848-rest.y)*1000.;
        float back=smoothstep(-.012,.011,hand*rest.x-.232);
        float muscle=falloff((p.x-24.+.007*(p.y-41.)*(p.y-41.))/16.)*falloff((p.y-47.)/32.);
        float pad=falloff((p.y-81.+.004*p.x*p.x)/13.);
        float crest=cos(.307*p.x*(1.34-.004*p.y)+.43*sin(p.y*.067));
        float ridge=falloff((p.y-61.)/37.)*crest;
        float tendon=falloff((p.y-52.)/31.)*falloff((p.x-2.-.26*p.y-2.*marble)/2.4);
        float palm=falloff((p.y-72.+.11*p.x+2.7*sin(p.x*.122))/.97)
          +falloff((p.y-55.-.28*p.x+3.*marble)/1.4)
          +falloff((p.x-11.+.012*(p.y-41.)*(p.y-41.)+marble)/1.6)*falloff((p.y-38.)/24.);
        float joint=falloff((p.y-3.-.003*p.x*p.x)/1.52)+falloff((p.y-8.+.06*p.x)/.83);
        float age=.078*grain+.133*marble;
        diffuse*=.635+age+.11*muscle-.206*joint+.12*pad-.23*smoothstep(83.,103.,p.y)
          +mix(-.242*palm-.102*crest*pad,-.124*ridge-.096*tendon,back);
        polish+=.054*muscle+.053*pad*(.5-.5*crest);
      }
    }else if(textile+leather>.5){
      float fiber=sin(1196.*local.x)*cos(1340.*local.y);
      float seam=falloff((tex.x-.25)/.007)+falloff((tex.x-.75)/.007);
      float wear=noise(local*vec2(21.,66.)+identity);
      float crease=.96+.13*noise(local*vec2(23.,8.));
      float stain=smoothstep(.43,.88,noise(local*vec2(18.,5.)+identity));
      float button=falloff(sin(rest.y*58.)/.25)*falloff((rest.x-.022)/.007)*step(1.,rest.y)*step(.085,rest.z);
      float stitch=seam*(.66+.34*sin(426.*rest.y));
      float distress=.41*stain+.063*(fleck-.5)+.095*fiber*detail+.13*wear;
      diffuse*=clamp((1.12-distress-.32*stitch+.17*button)*crease,.36,1.21);
      if(leather>.5&&rest.y>.49){
        float burn=noise(rest.xy*61.+identity);
        float rubbed=smoothstep(.52,.96,burn)*smoothstep(.44,.82,fleck);
        diffuse*=1.17-.52*burn+.63*rubbed;
        polish+=.116*rubbed;
      }
      float hem=falloff((rest.y-.127)/.005)+falloff((rest.y-.896)/.005);
      diffuse*=1.-.27*hem;
      polish+=.028*hem+.051*button+.063*stitch;
      if(digit.y<-.5){
        float band=1.-smoothstep(.885,.89,rest.y);
        diffuse=mix(diffuse,(1.-albedo.x*.83)*(.79+.13*wear+.09*fiber*detail),band);
      }
      if(gauntlet>.5&&digit.y<-.5){
        // Welded binding on Bruno's rubber, topstitch on wool and leather.
        float edge=min(rest.y-.875,1.071-rest.y);
        if(gauntlet>3.5)edge=.0205-abs(abs(rest.y-.9595)-.029);
        float mask=smoothstep(-.0016,.0016,edge);
        float welt=falloff((edge-.004)/.0026);
        float line=falloff((edge-.009)/.0011);
        float rubber=float(abs(gauntlet-3.)<.1);
        float woolen=float(gauntlet<1.5);
        float tone=mix(.199,.165+.392*albedo.x,woolen);
        tone=mix(tone,.089,rubber);
        float scuff=noise(vec2(53.*local.x,81.*local.y)+identity);
        float nap=.84+.19*wear+.07*scuff+.09*fiber*detail*woolen;
        float thread=mix(.41+.51*cos(145.*tex.x),.43,rubber);
        diffuse=mix(diffuse,tone*(nap+.46*welt+thread*line-.31*seam),mask);
        polish+=mask*(.028+.095*rubber+.046*scuff+.083*welt)*(1.-.91*woolen);
      }
      if(leather>.5&&rest.y<.14){
        float welt=falloff((rest.y-.022)/.007);
        float creases=falloff((rest.z-.091)/.044)*pow(.5+.5*cos(rest.z*332.+sin(rest.x*81.)),7.);
        diffuse*=1.-.19*creases-.25*welt+.034*fleck;
        polish+=.21*welt-.07*creases;
      }
    }else if(hair>.5){
      float lock=noise(vec2(429.*rest.x,28.*rest.y)+rest.z*113.);
      diffuse*=.624+.72*lock;
      polish*=.4+lock;
      if(digit.x< -.5){
        float strand=noise(tex*vec2(317.,8.));
        float beard=smoothstep(-1.6,-.6,digit.x);
        float root=smoothstep(.72,.99,tex.y+strand*.17);
        diffuse*=.56+.73*strand+.54*beard*root;
        polish*=.14+.41*strand;
        if(beard>.5&&tex.y>.816+strand*.21)discard;
      }
    }
    // Cloth absorbs water unevenly. Vertical runs and contact shadows
    // under the throat and the inside sleeves stay in bind space.
    float fibres=clamp(textile+wool+harness+canvas+leather,0.,1.);
    if(fibres>.5){
      vec2 fibreUV=vec2(tex.x*1.14,rest.y);
      // Resolve the diagonal twill only while a thread spans enough pixels.
      vec2 warp=vec2(rest.x+.61*rest.z,rest.y-.29*rest.z);
      float weave=sin(935.*warp.x+409.*warp.y)*sin(803.*warp.y-345.*warp.x);
      float cover=1.-smoothstep(.0012,.0038,length(fwidth(warp)));
      diffuse*=1.+.179*weave*cover;
      if(portrait>.5&&portrait<1.5){
        // Dark navy translated to monochrome. The peak casts across the
        // crown liner and the light catches the rolled edge of the sling.
        diffuse*=mix(.48,.33,harness);
        if(digit.y>1.5&&digit.y<2.5&&wool>.5){
          float ridge=abs(rest.x)-clamp((rest.y-1.276)*.89,0.,.135);
          float seam=smoothstep(.096,.126,rest.z)*smoothstep(1.284,1.361,rest.y);
          diffuse*=1.+seam*(.47*falloff(ridge/.006)-.57*falloff((ridge-.012)/.009));
        }
      }
      if(digit.y>1.5){
        float selvedge=falloff((rest.x+.044)/.0038)*smoothstep(.07,.1,rest.z)*(1.-smoothstep(1.245,1.31,rest.y));
        float puncture=smoothstep(.04,.31,sin(546.*rest.y));
        float rib=sin(244.*tex.x);
        diffuse*=1.-.43*selvedge+.16*selvedge*puncture;
        if(digit.y>2.5)diffuse*=.94+.14*rib;
        if(harness>.5){
          float edge=falloff((abs(tex.x-.5)-.289)/.031);
          diffuse+=edge*(.013+.09*puncture);
        }
      }
      float streak=noise(fibreUV*vec2(80.,7.)+identity);
      float tide=1.-smoothstep(.97,1.39,rest.y-.16*streak);
      float pit=falloff((abs(rest.x)-.173)/.046)*falloff((rest.y-1.31)/.089);
      float under=falloff(rest.x/.11)*falloff((rest.y-1.463)/.067);
      diffuse*=.77-.17*tide-.17*pit-.32*under+.22*(streak-.5)+.086*fleck;
      polish*=.37+.79*tide;
    }
    diffuse*=1.-.31*wet;
    float enamel=1.+steel*2.+eye+lens*2.;
    float broad=clamp(.17+.86*dot(N,L),0.,1.);
    float rim=pow(max(0.,1.-max(0.,dot(N,V))),2.1);
    float lampGlow=pow(max(0.,dot(normalize(L+V),N)),enamel*32.);
    float nape=pow(max(0.,dot(normalize(back+V),N)),enamel*19.);
    float bounce=.071+.069*max(0.,-N.y)+.082*skin;
    float rear=clamp(dot(N,normalize(vec3(-.64,.52,-.43))),0.,1.);
    bounce+=.17*rear*(.28+focus);
    float headlight=smoothstep(.06,.97,max(0.,dot(N,normalize(vec3(.71,.32,flip)))));
    float key=broad*(.51+focus*.36)*fence(lamp);
    float exitLight=max(0.,dot(N,back));
    float edgeLight=exitLight*(.119+.36*rim)+.026*headlight;
    float floorShade=.52+.48*smoothstep(.012,.277,world.y-deck);
    float spill=.055*max(0.,dot(N,normalize(vec3(-.25,-.11,flip))))*skin;
    float lit=occlusion*diffuse*(bounce+key+edgeLight+.12+.069*headlight+spill);
    lit+=polish*(lampGlow+nape*.71)+reflected;
    if(lens>.5){
      // Dark welding glass picks up the strip light, with condensed
      // moisture at the gasket. Scratches stay in lens space as it turns.
      vec2 uv=vec2((abs(rest.x)-.044)/.03,(rest.y-1.725)/.021);
      float dirt=noise(uv*7.1+rest.x*349.);
      float frost=smoothstep(.57,1.08,length(uv)-.12*dirt+.059*uv.y);
      float drop=smoothstep(.71,.91,noise(uv*18.+identity));
      float scratch=falloff((uv.y+.31*uv.x+.114*uv.x*uv.x+.35)/.013)*
        smoothstep(.1,.77,uv.x)*detail;
      vec3 ray=reflect(-V,N);
      float neon=falloff((ray.y-.36+.11*ray.x)/.071)*smoothstep(.12,.95,abs(ray.z));
      float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
      lit*=.65+.35*dirt;
      lit+=.012+.053*dirt+.149*frost+.45*rim+.118*scratch;
      lit+=neon*(.48-.34*frost)+.128*drop*(.24+frost)+.061*max(0.,ray.y);
    }
    // Opposite bounce from the ward window, dimmer at ground level.
    float softbox=dot(N,normalize(vec3(-sign(lamp.x)*.78,.27,flip*.72)));
    lit+=occlusion*diffuse*(.105+.32*smoothstep(-.2,.92,softbox))*smoothstep(.42,1.54,rest.y)*(.41+.59*focus);
    lit+=.07*grey*rear;
    float tissue=clamp(skin+.56*eye+brows,0.,1.);
    float temple=falloff((rest.y-1.715)/.049)*smoothstep(.032,.09,abs(rest.x));
    float cheek=falloff((rest.y-1.625)/.026)*smoothstep(.033,.07,abs(rest.x));
    float pool=.5+.5*dot(N,normalize(vec3(.82,.05,.14)));
    float fill=clamp(dot(N,normalize(lamp-world)),0.,1.);
    // The occluded side of the face is lit mostly by the low water.
    // Preserve the key across the bridge, with a much darker falloff
    // under the cheekbones, the hairline and the collar.
    lit*=1.-tissue*(.5-.24*fill+.17*temple+.12*cheek);
    lit+=.017*pow(1.-clamp(dot(N,V),0.,1.),2.)*skin;
    lit*=1.-.19*fibres-.074*(1.-pool)*fibres;
    float shadeNeck=falloff((rest.y-1.476)/.045)*falloff(rest.x/.099);
    lit*=1.-.33*shadeNeck;
    lit*=1.-.21*falloff((rest.y-1.542)/.046)*skin;
    if(eye>.5)lit*=.91;
    if(gauntlet==4.&&rest.y>1.66&&lens+steel>.5)lit*=.32;
    lit+=rim*(.014+.29*exitLight)*(.25+.75*occlusion)*(1.-.86*eye);
    float fog=smoothstep(8.,23.,distance(cameraPosition,world));
    lit=mix(floorShade*lit,.278,fog*.58);
    vec3 surface=vec3(clamp(lit,.004,1.25));
    if(stainAge>=0.&&rest.y>.71&&rest.z>-.06){
      // Cross-grain absorption, a fresh central tear, satellite stains and
      // staggered rivulets. Bind coordinates keep them on the moving coat.
      float time=stainAge,force=cutSite.w;
      vec2 uv=rest.xy-cutSite.xy;
      float wetness=clamp(1.06-time*.53+.31*surge,.21,1.);
      float fibre=noise(rest.xy*94.+identity),n=noise(uv*34.-identity);
      float capillary=noise(uv*177.+n);
      float draw=clamp(time*8.,0.,1.);
      float bloom=1.-exp(-time*1.94);
      float radius=(.056+.052*force+.123*bloom)*sqrt(draw);
      // The jaw, collar and weave draw the flow down. Leave the eye line
      // clear through the gasp, with isolated spray on the cheekbones.
      float mouth=step(1.59,cutSite.y);
      float throat=step(1.48,cutSite.y)*(1.-mouth);
      float press=step(.97,force)*(1.-throat);
      float taper=mix(.92+.17*press+.13*throat,.62,mouth);
      float by=max(0.,-uv.y);
      float run=uv.y+.21*by+.051*bloom;
      float grainShift=n-.5;
      float skew=.19*sin(identity*2.7);
      vec2 displaced=vec2(uv.x+.025*grainShift+skew*by,run);
      float d=length(displaced*vec2(1./taper,mix(.92,1.32,mouth)));
      d+=.015*sin(atan(displaced.y,displaced.x+.0001)*7.+identity+3.*fibre)*draw;
      float shape=d+(.052*n+.038*fibre+.014*capillary)*draw;
      float poolMask=1.-smoothstep(radius*.78,radius+.009,shape);
      // Follow the weave at different scales. Break up the long trails as
      // the fabric drinks them in. A faster rivulet gathers a heavier tip.
      // Split the flow along the folds. Stagger the channels so that a
      // trail can bulge without painting parallel stripes down the coat.
      float col=uv.x+.006*grainShift+skew*by+.019*(noise(uv*16.+identity)-.5)
        +.013*(noise(uv*vec2(23.,7.)-identity)-.5)
        +.009*sin(18.*by+identity+uv.x*66.)*smoothstep(.06,.32,by);
      float width=.02+.004*press,slot=floor(col/width);
      float roll=hash(vec2(identity,slot));
      float barrel=abs(fract(col/width)-.26-.48*roll);
      float extent=(.173+.49*roll+.13*throat)*smoothstep(.0,.46+.32*(1.-roll),time);
      float head=1.-smoothstep(.0,.017,abs(by-extent));
      float channel=.062+.242*roll+.25*grainShift+.11*head+.11*(capillary-.5);
      channel=clamp(channel,.022,.395);
      float drip=(1.-smoothstep(channel*.32,channel+.038,barrel))*smoothstep(.24,.58,roll)*
        (.79+.21*capillary)*
        (1.-smoothstep(.72,1.0,abs(uv.x)/(.014+.077*draw)))*
        smoothstep(.0,.017,by)*(1.-smoothstep(extent,extent+.012,by))*draw;
      // Irregular satellite droplets. Keep each offset stable in bind
      // space through the recoil and the change of camera.
      vec2 cell=uv*59.+grainShift*.29;
      float scatter=hash(floor(cell)+identity);
      vec2 bead=fract(cell)-.5+.39*(vec2(hash(floor(cell)+.734),hash(floor(cell)-3.291))-.5);
      float spit=1.-smoothstep(.013,.064+.209*scatter,length(bead*vec2(1.12,.84)));
      spit*=step(.706,scatter)*(1.-smoothstep(.096,.31,d))*smoothstep(.0,.1,time);
      // A mouth injury wets the lip and runs under the chin. Separate
      // the broken spray on the cheek from the continuous stream below.
      float cheekMask=smoothstep(.012,.049,abs(rest.x))*
        smoothstep(1.572,1.608,rest.y+.012*grainShift);
      float bridge=smoothstep(1.608,1.633,rest.y+.008*grainShift);
      poolMask*=1.-mouth*max(cheekMask,bridge)*(1.-smoothstep(.59,.83,capillary));
      float cover=max(poolMask,max(drip,spit));
      cover*=smoothstep(-.037,.044,rest.z)*(1.-smoothstep(.11,.21,uv.y));
      float brow=smoothstep(1.62,1.659,rest.y+.024*grainShift);
      cover=mix(cover,.34*spit,brow);
      // A fitted jaw can extend a little below its cast neck. Carry
      // the transfer under that seam, right round the throat.
      if(portrait>1.5&&throat>.5){
        float band=smoothstep(1.472,1.505,rest.y)*(1.-smoothstep(1.546,1.581,rest.y+.013*grainShift));
        cover=max(cover,band*draw*(1.-smoothstep(.047,.075,abs(rest.x)))*(.48+.48*capillary));
      }
      // The fine fraction arrives later than the initial spill. Anchor
      // each fleck to the cheek or brow, and let the heaviest ones run.
      if(rest.y>1.515&&skin>.5&&rest.z>.01){
        float side=sign(cutSite.x);
        vec2 faceUV=vec2(side*rest.x+.33*rest.z,rest.y);
        vec2 grid=faceUV*vec2(91.,69.)+identity;
        vec2 square=floor(grid);
        float mass=hash(square);
        vec2 delta=fract(grid)-.5+.47*(vec2(hash(square+.732),hash(square-1.42))-.5);
        float arrival=.013+.18*max(0.,uv.y)+.066*hash(square+1.91);
        float wet=smoothstep(arrival,arrival+.029,time);
        float slide=.24*smoothstep(.91,1.,mass)*smoothstep(arrival+.02,arrival+.48,time);
        delta.y+=min(.19,slide);
        delta.x-=.42*delta.y;
        float hit=length(delta*vec2(1.08,.81));
        float splash=1.-smoothstep(.02,.067+mass*mass*mass*.16,hit);
        float halo=1.-smoothstep(.046,.133,abs(faceUV.x-.052+.26*(rest.y-1.62)));
        float arrivalMask=smoothstep(.018,.064,rest.z)*(1.-smoothstep(1.635,1.724,rest.y));
        float drops=step(.921-.244*halo-.051*throat,mass)*splash*wet*arrivalMask;
        cover=max(cover,drops);
      }
      cover*=1.-min(1.,eye+lid+brows);
      cover*=1.-.7*smoothstep(.15,.193,abs(rest.x))*(1.-smoothstep(1.19,1.44,rest.y));
      // A ragged crushed opening, a narrower transverse break, or
      // pooled blood at the lips. The torn edge darkens as the pulse fades.
      float bias=.33*sin(identity*2.9)*(1.-throat);
      float crossCut=uv.y+bias*uv.x+.019*grainShift+.008*(capillary-.5);
      float slash=abs(crossCut)+(.28-.13*throat+.12*mouth)*abs(uv.x);
      float depth=(.015+.009*press+.003*throat-.006*mouth)*draw*(1.+.32*surge);
      float deep=1.-smoothstep(.36*depth,depth+.003,slash);
      float lip=(1.-smoothstep(.0,.0055,abs(slash-depth)))*draw;
      float spec=pow(max(0.,dot(normalize(V+L),N)),15.);
      // The swollen lower lip takes a narrow highlight. As the seam
      // opens, darken the opposite bevel and keep the thread rough.
      float slope=sign(crossCut)*lip;
      float glint=max(0.,slope)*(.12+.68*fibre);
      float seep=(1.-smoothstep(.0,.072,slash))*(.48+.52*n)*surge;
      vec3 bent=normalize(N+vec3(bias,-1.,0.)*slope*.61);
      spec=mix(spec,pow(max(0.,dot(normalize(V+L),bent)),37.),lip);
      float fresh=clamp(.059+fibre*.122+.26*lampGlow+lit*.22+.102*rim,.03,.59);
      fresh*=.94-.32*poolMask+.23*drip+.15*capillary+.61*seep+.23*min(0.,slope);
      vec3 clot=vec3(fresh,.002,.006)*(.37+.63*wetness)*(1.-deep*.89);
      clot+=vec3(.27*spec+.052*rim+.037*smoothstep(.72,.94,capillary))*(1.-deep)*wetness;
      clot+=vec3(.27,.094,.069)*glint*wetness;
      // Preserve the weave through the soaked areas. Keep small droplets
      // glossy longer than the surrounding fabric.
      clot*=.68+.21*fibre+.21*capillary;
      clot+=vec3(.068,.028,.023)*smoothstep(.81,.98,n)*wetness*head;
      clot+=vec3(.124,.041,.035)*head*drip*wetness;
      surface=mix(surface,clot,clamp(1.37*cover,0.,1.));
    }
    // The hand behind the envelope is exposed as the fingers open.
    // Keep the transfer in bind coordinates when the arm gives way.
    if(stainAge>.063&&portrait>.5&&portrait<1.5&&rest.x>.156&&rest.y<.923&&
       (face>.5||digit.y<-.5)){
      vec2 pad=vec2(rest.z+.41*rest.x,rest.y+.13*rest.x);
      float absorb=noise(pad*82.+identity)+.28*noise(pad*411.);
      float trail=1.-smoothstep(.698,.857,rest.y+.021*sin(rest.z*114.)+.057*(absorb-.5));
      float splat=smoothstep(.83,.96,absorb);
      float contact=smoothstep(.063,.228,stainAge)*max(trail*.84,splat);
      float film=mix(.92,.5,smoothstep(.765,.921,rest.y));
      float spec=pow(max(0.,dot(normalize(V+L),N)),21.);
      surface=mix(surface,vec3(.118+.36*lit+.074*absorb,.002,.006)+.16*spec,film*contact);
    }
    gl_FragColor=vec4(surface,reveal);
  }
`
export function robe(id:number){
  const [, ,shirt,trousers,hair]=wardrobe[id]
  return new ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,side:DoubleSide,transparent:true,forceSinglePass:true,
    uniforms:{letterGrip:{value:0},thumbHold:{value:0},stainAge:{value:-1},finalReflex:{value:new Vector4(0,0,0,0)},surge:{value:0},cutSite:{value:new Vector4()},portrait:{value:0},albedo:{value:new Vector3(shirt,trousers,hair)},focus:{value:0},flip:{value:1},reveal:{value:1},identity:{value:id*.773},
      gauntlet:{value:id===1?1:id===4?2:id===11?3:id===6?4:0},
      form:{value:new Vector4(...portraits[id])},expression:{value:new Vector4()},effort:{value:new Vector4()},features:{value:new Vector4(0,0,0,0)},
      silhouette:{value:new Vector4(role[id][2],Number(longCoat(id)),0,0)},
      derma:{value:null},mapped:{value:0},lamp:{value:new Vector3(-5.4,.56,-7.41)},deck:{value:-3.584},grille:{value:0}}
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
          if(gait.g<0.){
            // The broad shadow recedes directly away from the active lamp.
            float t=tex.y+.5;
            float spread=.072+.103*t;
            float torso=exp(-pow(abs(tex.x)/spread,2.))*smoothstep(.0,.13,t)*(1.-smoothstep(.63,.97,t));
            float head=exp(-dot(vec2(tex.x,t-.778),vec2(tex.x,t-.778))/.018);
            gl_FragColor=vec4(vec3(.002),gait.b*(.31*torso+.19*head));
            return;
          }
          float load=gait.r*gait.b;
          float d=length(tex*vec2(1.,1.76));
          float occlusion=exp(-109.*d*d)+.69*exp(-22.*dot(tex,tex));
          float thrown=exp(-89.*pow(abs(tex.x-.234*tex.y),2.))*smoothstep(-.095,.02,-tex.y)*(1.-smoothstep(.31,.49,-tex.y));
          float wet=exp(-39.*pow(abs(tex.x-.21*tex.y),2.))*smoothstep(.071,.23,-tex.y)*(1.-smoothstep(.32,.44,-tex.y));
          float smear=wet*noise(tex*vec2(17.,139.))*.21;
          float ring=gait.g;
          float r=length(tex*vec2(.93,1.7))+.014*noise(tex*39.);
          float glint=1.-smoothstep(.0,.017,abs(r-.06-.36*ring));
          glint*=gait.b*(1.-ring)*smoothstep(.0,.08,ring);
          gl_FragColor=vec4(vec3(glint*.512+smear),clamp((occlusion*.69+thrown*.55)*load+.32*glint+smear,0.,.9));
        }`
    }),48)
    // Allocate before first compilation, including an empty pre-roll.
    this.setColorAt(0,this.code.setRGB(0,0,0))
    this.instanceColor!.setUsage(DynamicDrawUsage)
    this.instanceMatrix.setUsage(DynamicDrawUsage)
    this.frustumCulled=false
    this.renderOrder=-2
    this.count=0
  }
  addSteps(actor:Player,opacity:number,runner:boolean,lamp:Vector3){
    const base=actor.frame
    for(let i=0;i<2;i++){
      this.position3.copy(actor.feet[i]).multiply(base.scale).applyQuaternion(base.quaternion).add(base.position)
      this.position3.y=base.position.y+.013
      this.size.set(actor.height*.69,1,actor.height*1.12)
      this.spin.setFromAxisAngle(this.axis,runner?Math.PI:base.rotation.y)
      this.basis.compose(this.position3,this.spin,this.size)
      this.setMatrixAt(this.count,this.basis)
      this.setColorAt(this.count++,this.code.setRGB(actor.pressure[i],actor.cycles[i],opacity))
    }
    const theta=Math.atan2(lamp.x-base.position.x,lamp.z-base.position.z)
    this.spin.setFromAxisAngle(this.axis,theta)
    this.position3.copy(actor.feet[0]).lerp(actor.feet[1],.5).multiply(base.scale).applyQuaternion(base.quaternion).add(base.position)
    this.position3.x-=.55*actor.height*Math.sin(theta)
    this.position3.y=base.position.y+.009
    this.position3.z-=.55*actor.height*Math.cos(theta)
    this.size.set(actor.height*.913,1,1.177*actor.height)
    this.basis.compose(this.position3,this.spin,this.size)
    this.setMatrixAt(this.count,this.basis)
    this.setColorAt(this.count++,this.code.setRGB(1,-1,opacity))
    this.instanceMatrix.needsUpdate=true
    this.instanceColor!.needsUpdate=true
  }
}
