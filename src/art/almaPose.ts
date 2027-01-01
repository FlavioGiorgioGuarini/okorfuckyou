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
  const fixation=ramp(.42,.64)
  const alert=1-ramp(.39,1.37)
  const swallow=p(1.47,.31)
  const blink=(lag:number)=>clamp(.65*p(.49+lag,.10)+.91*p(1.1+lag,.098)+.87*p(2.94+lag,.109)+.77*p(6.31+lag,.14)+.73*p(9.42+lag,.111))
  const left=blink(0),right=blink(.041)
  const word=.74*p(1.77,.16)+.64*p(2.26,.19)+.21*p(3.9,.38)
  const recoil=calm*p(.23,.18)
  const hair=calm*(.092*p(.083,.084)-.048*p(.25,.111)+.023*p(.43,.121))
  const pitch=.071-.044*alert+.128*swallow+.046*p(1.82,.18)+.081*p(8.99,.43)
  const yaw=.043*alert-.057*p(1.31,.72)-.247*settle*(1-ramp(7.5,8.78))+.19*ramp(10.54,12.37)
  const roll=.061*alert-.096*p(1.27,.53)-.04*k+.034*p(9.72,.34)
  const gazeX=.221*(1-fixation)-.021*p(.68,.16)-.046*p(1.98,.12)
  const gazeY=.146*(1-fixation)+.014-.059*swallow-.094*p(2.41,.22)-.18*p(8.91,.73)
  return {
    pitch,yaw,roll,hair,gazeX,gazeY,recoil,
    jaw:.271*cry+.038*word+.012*p(1.34,.12)+.035*p(2.32,.1)+.004*breath,
    forms:{Terror:(1-Math.max(left,right))*alert,Blink_L:left,Blink_R:right,
      Recognise:(1-Math.max(left,right))*(.48*k+.29*p(3.71,.68)),Speak:word}
  }
}
