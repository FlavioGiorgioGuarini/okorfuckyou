import {clamp,mix,smooth} from './ink'
const {sin,exp,min}=Math
const pulse=(t:number,a:number,w:number)=>exp(-((t-a)**2)/(w*w))
const scale=3.92
const height=.187
const dist=scale-1-.311
// Coordinates in the camera layer. The glass travels with the camera dolly,
// the hands are articulated in metric space behind it. Their prints are
// independent of the joints once the first contact takes place.
export function rescueLane(t:number,edge:number){
  const front=smooth((t-6.64)/1.31)
  const exit=smooth((t-11.52)/1.48)
  return mix(min(.43,edge-.159)*(1-front),edge+.27,exit)
}

export function glassPose(t:number,aspect:number,calm:boolean){
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const approach=ramp(calm?-.92:-.118,0)
  const unlock=ramp(6.7,8.35)
  const recoil=1-approach
  const recognition=ramp(.72,3.54)
  const retreat=ramp(1.05,6.42)
  const settle=ramp(4.5,6.5)
  const load=t<0?0:calm?0:sin(t*69)*exp(-17*t)
  const body=rescueLane(t,.5*aspect)*settle
  const glassZ=-dist*retreat
  const half=.5*aspect*3.95
  const glassX=-(half+(aspect*.5+.11)*(1-glassZ))*unlock
  const faceX=body*(1-glassZ+.31)-.043*(1-settle)*sin(t*2.39)
  const close=1-.63*ramp(.54,1.24)-.37*ramp(.92,2.44)
  const breath=.94*pulse(t,.24,.135)+.73*pulse(t,.72,.139)+.54*pulse(t,1.37,.22)
  const cry=clamp(close-.17*pulse(t,.424,.115)+.11*breath)
  const faceY=height*(1-glassZ+.31)+.032*(1-settle)-.167*(1-retreat)+.021*breath-.061*ramp(8.35,9.5)*(1-ramp(11.25,12.41))
  return {t,calm,aspect,body,settle,recognition,cry,breath,half,approach,
    glassX,glassZ,load,faceX,faceY,retreat,recoil}
}
export type Frame=ReturnType<typeof glassPose>

/** Facial action is expressed in the seconds of the shared palms / epilogue
 * clock. Eyes snap before the neck and the mandible drops only after a blink. */
export function performance(c:Frame){
  const {t,recognition:k,breath,settle,cry}=c
  const p=(a:number,w:number)=>pulse(t,a,w)
  const ramp=(a:number,b:number)=>smooth((t-a)/(b-a))
  const calm=c.calm?.32:1
  // The head only follows once the eye has found its target. A glance to
  // the player's wrists interrupts the second attempt to get the word out.
  const fixation=ramp(.422,.546)
  const alert=1-ramp(.39,1.37)
  const swallow=p(1.47,.31)
  const blink=(lag:number)=>{
    const shut=(at:number,amplitude:number,release:number)=>{
      const start=at+lag
      return amplitude*ramp(start-.074,start)*(1-ramp(start+.012,start+release))
    }
    return clamp(shut(.49,.74,.132)+shut(1.105,.994,.161)+shut(2.94,.968,.163)
      +shut(6.31,.882,.196)+shut(9.42,.84,.17)+shut(11.37,.78,.197))
  }
  const left=blink(0),right=blink(.032)
  const shiver=calm*p(1.61,.54)*sin(37*t-.76)
  const word=clamp(.163*p(1.305,.118)+.783*p(1.77,.135)+.64*p(2.26,.167)+.21*p(3.9,.38)+.031*shiver)
  const recoil=calm*p(.23,.18)
  const hair=calm*(.092*p(.083,.084)-.048*p(.25,.111)+.023*p(.43,.121))
  const pitch=.071-.044*alert+.094*swallow+.022*p(1.81,.17)+.029*p(2.497,.25)
    -.022*p(3.68,.64)+.081*p(8.99,.43)
  const yaw=.043*alert-.047*p(1.31,.72)-.049*p(2.45,.28)+.036*p(3.24,.47)
    -.247*settle*(1-ramp(7.5,8.78))+.19*ramp(10.54,12.37)
  const roll=.061*alert-.062*p(1.27,.53)-.04*k+.025*p(2.31,.27)+.034*p(9.72,.34)
  const glance=ramp(2.184,2.284)*(1-ramp(2.59,2.738))
  // Hold a near fixation point just above the player's eyes as the glass
  // recedes. Release it once the body turns towards the survivors.
  const hold=ramp(1.24,4.1)*(1-settle)
  const vergence=.009*fixation+.027*hold
  const gazeX=(.189-.063*ramp(.002,.184))*(1-fixation)-.028*p(.566,.069)-.017*p(1.83,.112)
    -.056*glance+.027*p(3.093,.102)-.038*p(7.22,.41)
  const gazeY=.079*(1-fixation)+.021-.012*swallow-.066*glance-.18*p(8.91,.73)+.059*hold
  // The inner brows stay raised as the mouth closes. Recognition reaches
  // the cheek before it softens the eyelid. Keep both away from a closed lid.
  const visible=1-Math.max(left,right)
  const distress=clamp(alert+.426*p(1.33,.291)+.193*p(2.185,.31)+.079*p(3.08,.246))
  const relief=.52*k+.3*p(3.71,.68)+.17*p(1.536,.31)+.092*p(5.42,.75)
  const tremble=.0072*shiver+.0062*p(2.267,.32)*sin(t*31)*calm
  const jaw=.271*cry+.047*word+.026*p(1.284,.146)+.032*p(2.302,.104)+.008*breath+tremble
  return {
    pitch,yaw,roll,hair,gazeX,gazeY,vergence,recoil,
    jaw:Math.max(0,jaw),
    moisture:clamp(.19+.23*p(.712,.28)+.65*ramp(.907,1.35)-.37*ramp(4.17,6.42)+.118*breath),
    pupil:1.215-.224*ramp(.568,2.81)+.059*p(1.31,.317)-.042*p(3.89,.71),
    forms:{Terror:visible*distress,Blink_L:left,Blink_R:right,
      Recognise:visible*relief,Speak:word}
  }
}
