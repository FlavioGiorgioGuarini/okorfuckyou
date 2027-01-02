import type {Vector4} from 'three'
import {part,signature} from './castScore'

// Relative aperture, inclination of the outer canthus, brow mass and
// cheek projection. Keep the principal cast recognizable in later runs.
const principals:Record<string,[number,number,number,number]>={
  V008:[1.03,-.74,.94,.52],
  V015:[1.14,.36,.38,-.36],
  V022:[.93,-.62,.45,-.81],
  V029:[1.07,.73,.6,.77],
  V036:[.89,-.11,.8,-.4],
  V043:[1.01,-.87,.67,-.64],
  V050:[.98,.49,.43,.38],
  V057:[1.12,-.51,.58,-.54],
  V064:[1.04,.67,.91,-.76],
  V071:[.92,-.38,.29,.88],
  V078:[.96,.14,.82,.67],
  V085:[1.06,-.83,.72,-.68],
}

/** Once per wardrobe swap. Zero keeps the separately directed portraits
 * and the anonymous runner out of this pass, including on replay. */
export function fitFeatures(out:Vector4,id?:string){
  if(!id||id==='V001'||id==='V092'||id==='V100')return out.setScalar(0)
  const profile=principals[id]
  if(profile)return out.set(...profile)
  const [,age,build]=part(id)
  return out.set(
    .99+.21*signature(id,45)-.0018*(age-18),
    1.86*signature(id,46)-.93,
    .21+.73*signature(id,47),
    .33*build+1.35*(signature(id,48)-.5)
  )
}

// Same smooth map on the corneal dome, lids, brow and adjacent skin.
// Closed eyelid margins must map to exactly the same point during a blink.
export const faceRelief=`
  if(features.x>0.){
    float alarm=clamp(.17+.71*effort.z+.28*squint+.29*bite-.58*effort.y,0.,1.);
    float archPull=falloff((a-.017)/.017)*falloff((y-1.691)/.010)*face;
    float cornerLift=(a-.0305)*.107*features.y;
    float blinkHeight=features.x+.12*alarm-.09*clamp(effort.y,0.,1.);
    transformed.y+=orb*(cornerLift+(y-1.6724)*(blinkHeight-1.));
    // Let the medial brow contract without adding a second lift on
    // top of the startled pose already carried by the skull.
    transformed.y+=archPull*(.0017*alarm+.0006*sideAge-.0015*effort.y)
      +frown*(.0012*features.y-.0028*features.z-.0011-.0038*effort.z-.0022*sideAge-.0016*squint);
    transformed.x-=side*archPull*(.0028*alarm+.0014*features.z);
    transformed.z+=.0031*features.z*(frown-.67*orb);
    // Let the zygoma, outer jaw and lip corners react separately. Keep
    // the centreline seated against mouthpieces and the lower dentition.
    float malar=falloff((a-.047)/.019)*falloff((y-1.647)/.023)*face;
    float masseter=falloff((a-.052)/.02)*falloff((y-1.598)/.03)*face;
    transformed.x+=side*(.0047*malar+.0062*masseter)*features.w;
    transformed.z+=.0077*malar*features.w-.0031*masseter*alarm;
    transformed.y+=.0036*malar*(effort.y+features.w)+.0023*lip*alarm;
  }
`

export const eyeFilm=`
  if(features.x>0.){
    // Measure both irises in matching skull coordinates. A small inward
    // bias keeps the two sight lines together when the patient looks up.
    float unfocused=clamp(-3.85*effort.w,0.,1.);
    vec2 irisPos=vec2(30.19+side*3.94*clamp(expression.y,-1.,1.),
      -.44-1.92*clamp(expression.z,-1.,1.)+.31*features.y+2.2*unfocused);
    vec2 d=p-irisPos;
    float dist=length(d),rimR=6.06+.33*features.w;
    float pupilR=2.58+.46*features.z+.32*expression.w;
    float mask=1.-smoothstep(rimR-.54*soft,rimR+.54*soft,dist);
    float inner=smoothstep(pupilR-.43*soft,pupilR+.43*soft,dist);
    float stria=sin(atan(d.y,d.x+.0001)*41.+identity+dist*.32);
    float body=falloff((dist-.72*rimR)/1.44)*(.053+.054*fibre+.028*features.y+.022*stria);
    float ink=.003+inner*(.009+body);
    float tearShade=smoothstep(.03,.31,edge);
    float lidShadow=1.-.56*smoothstep(.43,.98,tex.y);
    diffuse=mix((white+.104)*(.65+.35*tearShade),ink,mask);
    occlusion=(.6+.38*tearShade)*lidShadow;
    // A long reflected luminaire and a shorter glint sit on the tear
    // film. Their shift is independent from the iris under the cornea.
    vec2 nick=vec2((x-30.5)*side+1.64+.88*ray.x, y-1.03-.88*ray.y);
    float glint=oval(nick,vec2(.91,.62)*soft);
    float pane=falloff((nick.y+.48+.12*nick.x)/(.43*soft))*falloff((nick.x-1.49)/3.43);
    float clarity=(1.-.58*clamp(effort.y,0.,1.)-.31*unfocused)*smoothstep(.015,.22,edge);
    reflected=(.61*cornea+.043*strip+mask*(.46*glint+.071*pane))*clarity;
    polish=.014;
  }
`

export const orbitalSkin=`
  if(features.x>0.){
    // The hollow follows the infraorbital rim. Light catches the raised
    // skin just under it and the outward fan of creases during a wince.
    float rimY=y+13.2+.92*left-.014*(x-28.)*(x-28.)-.11*features.y*(x-31.);
    float arc=falloff((x-29.)/17.);
    float fatigue=front*arc*falloff((rimY+.85*mottled)/(4.4+3.1*age));
    float trench=arc*falloff((rimY+1.7+.61*ageSpot)/(1.11*soft));
    float canthus=oval(p-vec2(51.,.43),vec2(9.,6.));
    float wrinkle=falloff(sin(.74*y+.087*(x-48.)+.56*ageSpot)/(.37*soft));
    float strain=clamp(.3+age*.63+expression.w*.33+.28*effort.y,0.,1.);
    float browRoot=oval(p-vec2(18.,12.),vec2(15.,10.));
    float ridge=oval(p-vec2(46.,-25.+6.*features.w),vec2(18.,7.));
    diffuse*=1.-(.19+.23*strain)*fatigue-.22*trench*front
      -.34*canthus*front*strain*wrinkle-.35*browRoot*front*features.z;
    diffuse*=1.+front*(.18*ridge+.26*arc*falloff((rimY-2.)/(1.68*soft))+.18*trace);
    float ala=oval(p-vec2(15.,-41.),vec2(6.7,5.));
    float sneer=falloff((x-19.1+.25*(y+43.)+.46*mottled)/(1.65*soft))*falloff((y+50.)/10.);
    diffuse*=1.+front*(.18*ala-(.21+.11*strain)*sneer);
    if(material(21.)>.5){
      // Round the aperture against the alar rim instead of revealing
      // the polygon boundary at the two ends of the nasal patch.
      float nostril=oval(tex-vec2(.48,.43),vec2(.43,.45));
      float rim=1.-smoothstep(.29,.64,nostril);
      diffuse=mix(diffuse,.32,rim);
      occlusion=mix(occlusion,.81,rim);
    }
    if(brows>.5){
      float tuft=noise(vec2(57.*tex.x-3.1*tex.y,tex.y*2.7)+identity);
      float density=smoothstep(.04,.19,min(tex.x,1.-tex.x));
      density*=smoothstep(.01,.24,min(tex.y,1.-tex.y)+.23*(tuft-.53));
      diffuse*=1.-(.18+.51*features.z)*density;
      diffuse=mix(.317,diffuse,.38+.62*density);
    }
    if(lid>.5){
      float lashes=falloff(tex.y/(.084+.071*features.z));
      diffuse*=1.-.66*lashes*material(17.);
      reflected+=.038*material(18.)*falloff((tex.y-.063)/.048)*falloff((x-29.)/9.);
    }
  }
`
